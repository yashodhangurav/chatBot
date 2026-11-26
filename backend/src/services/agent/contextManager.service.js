import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { getWorkspaceRoot, readDirectoryTreeLines } from './workspace.service.js';

const execFileAsync = promisify(execFile);

export async function collectProjectContext() {
  const workspaceRoot = getWorkspaceRoot();
  const workspaceName = path.basename(workspaceRoot);

  let packageName;
  let scripts;

  const pkgCandidates = [
    path.join(workspaceRoot, 'package.json'),
    path.join(workspaceRoot, 'frontend', 'package.json'),
  ];
  for (const pkgPath of pkgCandidates) {
    if (fs.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
        if (typeof pkg.name === 'string') packageName = pkg.name;
        if (pkg.scripts && typeof pkg.scripts === 'object') scripts = pkg.scripts;
        break;
      } catch {
        // Non-fatal
      }
    }
  }

  let gitBranch;
  let gitStatusSummary;
  try {
    const [{ stdout: branchOut }, { stdout: statusOut }] = await Promise.all([
      execFileAsync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
        cwd: workspaceRoot,
        timeout: 2000,
      }),
      execFileAsync('git', ['status', '--short'], {
        cwd: workspaceRoot,
        timeout: 2000,
      }),
    ]);
    gitBranch = branchOut.trim() || undefined;
    const statusLines = statusOut
      .split('\n')
      .map((l) => l.trimEnd())
      .filter(Boolean);
    gitStatusSummary = statusLines.length > 0 ? `${statusLines.length} changed item(s)` : 'clean';
  } catch {
    // Non-git workspace handled gracefully
  }

  const treeSnapshot = readDirectoryTreeLines(workspaceRoot, 1, 28);

  return {
    workspaceName,
    workspaceRoot,
    packageName,
    scripts,
    gitBranch,
    gitStatusSummary,
    treeSnapshot,
  };
}

export function buildAgentSystemPrompt(ctx) {
  const scriptKeys = ctx.scripts ? Object.keys(ctx.scripts).join(', ') : 'none';
  const treeText = ctx.treeSnapshot.length > 0 ? ctx.treeSnapshot.join('\n') : '(empty)';

  return [
    `You are YINDRA, an AI Software Engineering Agent operating in workspace "${ctx.workspaceName}" (package: ${ctx.packageName || 'N/A'}, branch: ${ctx.gitBranch || 'N/A'}, git: ${ctx.gitStatusSummary || 'N/A'}, scripts: ${scriptKeys}).`,
    `Top-level files:`,
    treeText,
    `Rules: Call create_plan for multi-step tasks; inspect with list_files/search_code/read_file before editing; write_file/edit_file/run_command require user approval; report only directly observed file contents and command outputs; never use emojis.`,
  ].join('\n');
}

const MAX_HISTORY_TURNS = 12;
const MAX_TOOL_CONTENT_CHARS = 3500;

export function buildInitialAgentMessages(systemPrompt, history) {
  const recent = (history || []).slice(-MAX_HISTORY_TURNS);
  const messages = [{ role: 'system', content: systemPrompt }];

  for (const msg of recent) {
    if (!msg) continue;
    const rawContent = typeof msg.content === 'string' ? msg.content.trim() : '';
    const hasImages = Array.isArray(msg.resolvedImages) && msg.resolvedImages.length > 0;
    const hasDocs = Array.isArray(msg.resolvedDocuments) && msg.resolvedDocuments.length > 0;
    if (!rawContent && !hasImages && !hasDocs) continue;

    const content =
      rawContent.length > 4000
        ? `${rawContent.slice(0, 4000)}\n...[truncated]`
        : rawContent || 'Please analyze the attached file(s).';

    if (msg.role === 'assistant' || msg.role === 'model') {
      messages.push({ role: 'assistant', content });
    } else {
      messages.push({
        role: 'user',
        content,
        ...(hasImages ? { resolvedImages: msg.resolvedImages } : {}),
        ...(hasDocs ? { resolvedDocuments: msg.resolvedDocuments } : {}),
      });
    }
  }

  return messages;
}

export function compactAgentContext(messages) {
  const totalChars = messages.reduce((sum, m) => sum + (m.content?.length || 0), 0);
  if (totalChars <= 18000) return messages;

  const cutoff = Math.max(2, messages.length - 6);
  return messages.map((msg, idx) => {
    if (idx < cutoff && msg.role === 'tool' && msg.content.length > 400) {
      return { ...msg, content: `${msg.content.slice(0, 350)}\n...[earlier output compacted]` };
    }
    if (msg.role === 'tool' && msg.content.length > MAX_TOOL_CONTENT_CHARS) {
      return {
        ...msg,
        content: `${msg.content.slice(0, MAX_TOOL_CONTENT_CHARS)}\n...[truncated at ${MAX_TOOL_CONTENT_CHARS} chars]`,
      };
    }
    return msg;
  });
}
