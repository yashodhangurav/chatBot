import fs from 'node:fs';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { z } from 'zod';
import { createTwoFilesPatch } from 'diff';
import {
  getScrubbedChildEnv,
  getWorkspaceRoot,
  IGNORED_DIRECTORIES,
  isSensitivePath,
  readDirectoryTreeLines,
  resolveSafeWorkspacePath,
} from './workspace.service.js';

const execFileAsync = promisify(execFile);

function zodToCleanJsonSchema(schema) {
  const raw = z.toJSONSchema(schema);
  const cleaned = { ...raw };
  delete cleaned.$schema;
  delete cleaned.additionalProperties;
  return cleaned;
}

const createPlanSchema = z.object({
  steps: z
    .array(
      z.object({
        id: z.string().describe('Short unique step id such as step-1'),
        title: z.string().describe('Short imperative step title (2-8 words)'),
        status: z
          .enum(['pending', 'in_progress', 'done', 'failed', 'skipped'])
          .optional()
          .describe('Initial status; usually in_progress for step 1 and pending for others'),
      })
    )
    .min(1)
    .max(10)
    .describe('Ordered list of tasks to execute'),
});

const updatePlanStepSchema = z.object({
  stepId: z.string().describe('Step ID from create_plan'),
  status: z.enum(['pending', 'in_progress', 'done', 'failed', 'skipped']).describe('New status for this step'),
});

const listFilesSchema = z.object({
  directory: z.string().optional().describe('Relative directory inside workspace; omit or "." for root'),
  maxDepth: z.number().int().min(1).max(5).optional().describe('Traversal depth from directory (default 2)'),
});

const readFileSchema = z.object({
  path: z.string().describe('Relative path to file inside workspace'),
  startLine: z.number().int().min(1).optional().describe('1-based starting line number'),
  endLine: z.number().int().min(1).optional().describe('1-based inclusive end line number'),
});

const searchCodeSchema = z.object({
  query: z.string().min(1).describe('Text or regex pattern to search for across workspace files'),
  directory: z.string().optional().describe('Optional relative subdirectory to narrow search'),
  isRegex: z.boolean().optional().describe('Set true to treat query as a regular expression'),
});

const gitInfoSchema = z.object({
  includeDiff: z.boolean().optional().describe('If true, also include working tree git diff output'),
  path: z.string().optional().describe('Optional file path filter for git diff'),
});

const writeFileSchema = z.object({
  path: z.string().describe('Relative file path inside workspace to create or overwrite'),
  content: z.string().describe('Complete file contents to write'),
});

const editFileSchema = z.object({
  path: z.string().describe('Relative path to an existing file in workspace'),
  target: z.string().min(1).describe('Exact existing text block to replace (including whitespace)'),
  replacement: z.string().describe('Replacement text block'),
});

const runCommandSchema = z.object({
  command: z
    .string()
    .min(1)
    .describe('Shell command to run inside the workspace root (e.g., npm run lint, npx tsc --noEmit)'),
});

const DANGEROUS_COMMAND_PATTERNS = [
  /\brm\s+-rf\s+\/(\s|$)/i,
  /\bsudo\b/i,
  /\bmkfs\b/i,
  /\bdd\s+if=/i,
  /:\(\)\{\s*:\|:&\s*\};:/,
];

function validateCommandSafety(command) {
  for (const pattern of DANGEROUS_COMMAND_PATTERNS) {
    if (pattern.test(command)) {
      throw new Error('Security policy blocked potentially destructive system command.');
    }
  }
}

export class ToolRegistry {
  constructor() {
    this.tools = new Map();
  }

  register(tool) {
    this.tools.set(tool.name, tool);
  }

  get(name) {
    return this.tools.get(name);
  }

  listSpecs() {
    return Array.from(this.tools.values()).map((t) => ({
      name: t.name,
      description: t.description,
      parametersJsonSchema: zodToCleanJsonSchema(t.schema),
    }));
  }

  listToolNames() {
    return Array.from(this.tools.keys());
  }
}

export function createDefaultToolRegistry() {
  const registry = new ToolRegistry();

  registry.register({
    name: 'create_plan',
    description:
      'Create an ordered checklist of engineering steps to decompose the user request before taking action.',
    schema: createPlanSchema,
    requiresApproval: false,
    summarizeArgs: (args) => `${args.steps.length} step(s)`,
    execute: async (args, ctx) => {
      const steps = args.steps.map((s, idx) => ({
        id: s.id || `step-${idx + 1}`,
        title: s.title,
        status: s.status || (idx === 0 ? 'in_progress' : 'pending'),
      }));
      ctx.planSteps.splice(0, ctx.planSteps.length, ...steps);
      ctx.onPlanUpdate([...ctx.planSteps]);
      return {
        output: `Plan created with ${steps.length} step(s):\n${steps
          .map((s) => `- [${s.status}] ${s.id}: ${s.title}`)
          .join('\n')}`,
      };
    },
  });

  registry.register({
    name: 'update_plan_step',
    description: 'Update the completion status of an existing plan step.',
    schema: updatePlanStepSchema,
    requiresApproval: false,
    summarizeArgs: (args) => `${args.stepId} -> ${args.status}`,
    execute: async (args, ctx) => {
      const step = ctx.planSteps.find((s) => s.id === args.stepId);
      if (!step) {
        return { output: `Step "${args.stepId}" not found in current plan.`, isError: true };
      }
      step.status = args.status;
      ctx.onPlanUpdate([...ctx.planSteps]);
      return { output: `Updated step ${step.id} (${step.title}) to "${step.status}".` };
    },
  });

  registry.register({
    name: 'list_files',
    description: 'List files and directories inside the workspace safely.',
    schema: listFilesSchema,
    requiresApproval: false,
    summarizeArgs: (args) => args.directory || '.',
    execute: async (args) => {
      const { absolutePath, relativePath } = resolveSafeWorkspacePath(args.directory || '.', {
        allowRoot: true,
      });
      if (!fs.existsSync(absolutePath)) {
        return { output: `Directory "${relativePath}" does not exist.`, isError: true };
      }
      if (!fs.statSync(absolutePath).isDirectory()) {
        return { output: `"${relativePath}" is not a directory.`, isError: true };
      }
      const lines = readDirectoryTreeLines(absolutePath, args.maxDepth ?? 2, 120);
      return { output: lines.length > 0 ? lines.join('\n') : `Directory "${relativePath}" is empty.` };
    },
  });

  registry.register({
    name: 'read_file',
    description: 'Read contents of a source or config file inside the workspace with line numbers.',
    schema: readFileSchema,
    requiresApproval: false,
    summarizeArgs: (args) =>
      args.startLine ? `${args.path} (${args.startLine}-${args.endLine || 'end'})` : args.path,
    execute: async (args) => {
      const { absolutePath, relativePath } = resolveSafeWorkspacePath(args.path);
      if (!fs.existsSync(absolutePath)) {
        return { output: `File "${relativePath}" does not exist.`, isError: true };
      }
      const stat = fs.statSync(absolutePath);
      if (stat.isDirectory()) {
        return { output: `"${relativePath}" is a directory, not a file.`, isError: true };
      }
      const raw = fs.readFileSync(absolutePath, 'utf8');
      const allLines = raw.split('\n');
      const start = Math.max(1, args.startLine ?? 1);
      const end = Math.min(allLines.length, args.endLine ?? start + 199);

      const sliced = allLines.slice(start - 1, end);
      const numbered = sliced.map((line, i) => `${start + i}: ${line}`).join('\n');
      const truncationNote =
        end < allLines.length ? `\n... [showing lines ${start}-${end} of ${allLines.length}]` : '';

      return { output: `File: ${relativePath} (${allLines.length} lines)\n${numbered}${truncationNote}` };
    },
  });

  registry.register({
    name: 'search_code',
    description: 'Search workspace source files for a string or regular expression match.',
    schema: searchCodeSchema,
    requiresApproval: false,
    summarizeArgs: (args) => `"${args.query}"`,
    execute: async (args) => {
      const { absolutePath, relativePath } = resolveSafeWorkspacePath(args.directory || '.', {
        allowRoot: true,
      });
      if (!fs.existsSync(absolutePath)) {
        return { output: `Search directory "${relativePath}" does not exist.`, isError: true };
      }

      let matcher;
      try {
        matcher = args.isRegex
          ? new RegExp(args.query, 'i')
          : new RegExp(args.query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      } catch (err) {
        return {
          output: `Invalid regex pattern: ${err instanceof Error ? err.message : String(err)}`,
          isError: true,
        };
      }

      const root = getWorkspaceRoot();
      const hits = [];
      const MAX_HITS = 40;

      function scanDir(dir) {
        if (hits.length >= MAX_HITS) return;
        let entries;
        try {
          entries = fs.readdirSync(dir, { withFileTypes: true });
        } catch {
          return;
        }
        for (const entry of entries) {
          if (hits.length >= MAX_HITS) return;
          if (IGNORED_DIRECTORIES.has(entry.name)) continue;
          const full = path.join(dir, entry.name);
          if (isSensitivePath(full)) continue;

          if (entry.isDirectory()) {
            scanDir(full);
          } else if (entry.isFile()) {
            try {
              const stat = fs.statSync(full);
              if (stat.size > 512_000) continue;
              const text = fs.readFileSync(full, 'utf8');
              if (text.includes('\u0000')) continue;
              const lines = text.split('\n');
              const rel = path.relative(root, full);
              for (let idx = 0; idx < lines.length; idx++) {
                if (matcher.test(lines[idx])) {
                  hits.push(`${rel}:${idx + 1}: ${lines[idx].trim().slice(0, 180)}`);
                  if (hits.length >= MAX_HITS) break;
                }
              }
            } catch {
              // Skip unreadable file
            }
          }
        }
      }

      scanDir(absolutePath);

      return {
        output:
          hits.length > 0
            ? `Found ${hits.length} match(es):\n${hits.join('\n')}`
            : `No matches found for "${args.query}" in ${relativePath}.`,
      };
    },
  });

  registry.register({
    name: 'git_info',
    description: 'Inspect current git working tree status, branch, and optional working diff.',
    schema: gitInfoSchema,
    requiresApproval: false,
    summarizeArgs: (args) => (args.includeDiff ? 'status + diff' : 'status'),
    execute: async (args) => {
      const root = getWorkspaceRoot();
      try {
        const [{ stdout: branchOut }, { stdout: statusOut }] = await Promise.all([
          execFileAsync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: root, timeout: 3000 }),
          execFileAsync('git', ['status', '--short'], { cwd: root, timeout: 3000 }),
        ]);

        let output = `Branch: ${branchOut.trim()}\nStatus:\n${statusOut.trim() || '(clean working tree)'}`;
        if (args.includeDiff) {
          const diffArgs = ['diff'];
          if (args.path) {
            const { relativePath } = resolveSafeWorkspacePath(args.path);
            diffArgs.push('--', relativePath);
          }
          const { stdout: diffOut } = await execFileAsync('git', diffArgs, { cwd: root, timeout: 4000 });
          const trimmedDiff = diffOut.trim();
          output += `\n\nDiff:\n${trimmedDiff ? trimmedDiff.slice(0, 6000) : '(no unstaged diff)'}`;
        }
        return { output };
      } catch (err) {
        return {
          output: `Git command failed: ${err instanceof Error ? err.message : String(err)}`,
          isError: true,
        };
      }
    },
  });

  registry.register({
    name: 'write_file',
    description:
      'Create a new file or replace an existing file in the workspace. Requires user approval before execution.',
    schema: writeFileSchema,
    requiresApproval: true,
    summarizeArgs: (args) => args.path,
    preview: async (args) => {
      const { absolutePath, relativePath } = resolveSafeWorkspacePath(args.path);
      const exists = fs.existsSync(absolutePath);
      const previousContent = exists ? fs.readFileSync(absolutePath, 'utf8') : '';
      const patch = createTwoFilesPatch(
        exists ? `a/${relativePath}` : '/dev/null',
        `b/${relativePath}`,
        previousContent,
        args.content,
        '',
        '',
        { context: 3 }
      );
      return { summary: `${exists ? 'Overwrite' : 'Create'} file ${relativePath}`, diff: patch };
    },
    execute: async (args) => {
      const { absolutePath, relativePath } = resolveSafeWorkspacePath(args.path);
      const exists = fs.existsSync(absolutePath);
      const previousContent = exists ? fs.readFileSync(absolutePath, 'utf8') : '';
      const patch = createTwoFilesPatch(
        exists ? `a/${relativePath}` : '/dev/null',
        `b/${relativePath}`,
        previousContent,
        args.content,
        '',
        '',
        { context: 3 }
      );
      fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
      fs.writeFileSync(absolutePath, args.content, 'utf8');
      return {
        output: `Successfully ${exists ? 'updated' : 'created'} ${relativePath} (${args.content.split('\n').length} lines).`,
        diff: patch,
      };
    },
  });

  registry.register({
    name: 'edit_file',
    description:
      'Replace an exact target text block inside an existing file. Requires user approval before modifying the file.',
    schema: editFileSchema,
    requiresApproval: true,
    summarizeArgs: (args) => args.path,
    preview: async (args) => {
      const { absolutePath, relativePath } = resolveSafeWorkspacePath(args.path);
      if (!fs.existsSync(absolutePath)) {
        throw new Error(`Cannot edit "${relativePath}": file does not exist.`);
      }
      const existing = fs.readFileSync(absolutePath, 'utf8');
      if (!existing.includes(args.target)) {
        throw new Error(
          `Target snippet not found in "${relativePath}". Read the file again and provide an exact match.`
        );
      }
      const nextContent = existing.replaceAll(args.target, args.replacement);
      const patch = createTwoFilesPatch(`a/${relativePath}`, `b/${relativePath}`, existing, nextContent, '', '', {
        context: 3,
      });
      return { summary: `Edit ${relativePath}`, diff: patch };
    },
    execute: async (args) => {
      const { absolutePath, relativePath } = resolveSafeWorkspacePath(args.path);
      if (!fs.existsSync(absolutePath)) {
        return { output: `File "${relativePath}" does not exist.`, isError: true };
      }
      const existing = fs.readFileSync(absolutePath, 'utf8');
      if (!existing.includes(args.target)) {
        return { output: `Target snippet no longer matches content in "${relativePath}".`, isError: true };
      }
      const nextContent = existing.replaceAll(args.target, args.replacement);
      const patch = createTwoFilesPatch(`a/${relativePath}`, `b/${relativePath}`, existing, nextContent, '', '', {
        context: 3,
      });
      fs.writeFileSync(absolutePath, nextContent, 'utf8');
      return { output: `Applied edit to ${relativePath}.`, diff: patch };
    },
  });

  registry.register({
    name: 'run_command',
    description:
      'Execute a shell command in the workspace root (e.g. npm run lint, npx tsc --noEmit, git status). Requires user approval.',
    schema: runCommandSchema,
    requiresApproval: true,
    summarizeArgs: (args) => args.command,
    preview: async (args) => {
      validateCommandSafety(args.command);
      return { summary: `Run command: ${args.command}`, command: args.command };
    },
    execute: async (args) => {
      validateCommandSafety(args.command);
      const root = getWorkspaceRoot();

      return await new Promise((resolve) => {
        const child = spawn(args.command, { cwd: root, shell: true, env: getScrubbedChildEnv() });
        let stdout = '';
        let stderr = '';
        const MAX_OUT = 10000;
        let finished = false;

        const timer = setTimeout(() => {
          if (!finished) {
            finished = true;
            child.kill('SIGTERM');
            resolve({
              output: `Command timed out after 30s.\nStdout:\n${stdout}\nStderr:\n${stderr}`.trim(),
              isError: true,
            });
          }
        }, 30000);

        child.stdout.on('data', (chunk) => {
          if (stdout.length < MAX_OUT) stdout += chunk.toString('utf8');
        });
        child.stderr.on('data', (chunk) => {
          if (stderr.length < MAX_OUT) stderr += chunk.toString('utf8');
        });
        child.on('error', (err) => {
          if (!finished) {
            finished = true;
            clearTimeout(timer);
            resolve({ output: `Failed to spawn command: ${err.message}`, isError: true });
          }
        });
        child.on('close', (code) => {
          if (!finished) {
            finished = true;
            clearTimeout(timer);
            const combined = [
              `Exit code: ${code ?? 0}`,
              stdout.trim() ? `Stdout:\n${stdout.slice(0, MAX_OUT)}` : '',
              stderr.trim() ? `Stderr:\n${stderr.slice(0, MAX_OUT)}` : '',
            ]
              .filter(Boolean)
              .join('\n\n');
            resolve({ output: combined, isError: code !== 0 });
          }
        });
      });
    },
  });

  return registry;
}
