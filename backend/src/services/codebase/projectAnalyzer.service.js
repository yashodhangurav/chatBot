import path from 'node:path';

const EXT_TO_LANGUAGE = new Map([
  ['.js', 'JavaScript'],
  ['.mjs', 'JavaScript'],
  ['.cjs', 'JavaScript'],
  ['.jsx', 'JavaScript (React)'],
  ['.ts', 'TypeScript'],
  ['.mts', 'TypeScript'],
  ['.cts', 'TypeScript'],
  ['.tsx', 'TypeScript (React)'],
  ['.py', 'Python'],
  ['.java', 'Java'],
  ['.c', 'C'],
  ['.h', 'C/C++ Header'],
  ['.cc', 'C++'],
  ['.cpp', 'C++'],
  ['.cxx', 'C++'],
  ['.hpp', 'C++'],
  ['.cs', 'C#'],
  ['.go', 'Go'],
  ['.rs', 'Rust'],
  ['.rb', 'Ruby'],
  ['.php', 'PHP'],
  ['.swift', 'Swift'],
  ['.kt', 'Kotlin'],
  ['.kts', 'Kotlin'],
  ['.scala', 'Scala'],
  ['.html', 'HTML'],
  ['.htm', 'HTML'],
  ['.css', 'CSS'],
  ['.scss', 'SCSS'],
  ['.sass', 'SASS'],
  ['.less', 'LESS'],
  ['.json', 'JSON'],
  ['.jsonc', 'JSON'],
  ['.md', 'Markdown'],
  ['.mdx', 'Markdown'],
  ['.markdown', 'Markdown'],
  ['.sql', 'SQL'],
  ['.prisma', 'Prisma'],
  ['.graphql', 'GraphQL'],
  ['.gql', 'GraphQL'],
  ['.yaml', 'YAML'],
  ['.yml', 'YAML'],
  ['.toml', 'TOML'],
  ['.xml', 'XML'],
  ['.sh', 'Shell'],
  ['.bash', 'Shell'],
  ['.zsh', 'Shell'],
  ['.vue', 'Vue'],
  ['.svelte', 'Svelte'],
  ['.astro', 'Astro'],
  ['.txt', 'Text'],
]);

const CONFIG_BASENAMES = new Set([
  'package.json',
  'tsconfig.json',
  'next.config.js',
  'next.config.mjs',
  'next.config.ts',
  'vite.config.js',
  'vite.config.ts',
  'tailwind.config.js',
  'tailwind.config.ts',
  'postcss.config.js',
  'postcss.config.mjs',
  'eslint.config.mjs',
  'requirements.txt',
  'pyproject.toml',
  'pom.xml',
  'build.gradle',
  'go.mod',
  'cargo.toml',
  'dockerfile',
  'docker-compose.yml',
  'docker-compose.yaml',
  '.env.example',
]);

const ENTRY_POINT_BASENAMES = new Set([
  'server.js',
  'server.ts',
  'app.js',
  'app.ts',
  'index.js',
  'index.ts',
  'main.js',
  'main.ts',
  'main.tsx',
  'app.tsx',
  'page.tsx',
  'main.py',
  'app.py',
  'manage.py',
  'main.go',
  'main.rs',
  'main.java',
]);

export function detectLanguageFromPath(filePath) {
  const lower = path.posix.basename(filePath).toLowerCase();
  if (lower === 'dockerfile') return 'Dockerfile';
  if (lower === 'makefile') return 'Makefile';
  if (lower === '.env.example' || lower === '.env.sample') return 'Env Config';
  const ext = path.posix.extname(lower);
  return EXT_TO_LANGUAGE.get(ext) || 'Text';
}

export function extractSymbolsFromSource(content, language) {
  const symbols = [];
  const lines = content.split('\n');
  const maxLines = Math.min(lines.length, 4000);

  const isJsLike = language.includes('JavaScript') || language.includes('TypeScript');
  const isPython = language === 'Python';
  const isJavaOrCSharpOrGo = ['Java', 'C#', 'Go', 'Rust', 'C++', 'C'].includes(language);

  for (let i = 0; i < maxLines; i++) {
    const lineNum = i + 1;
    const trimmed = lines[i].trim();
    if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('#') || trimmed.startsWith('*')) {
      continue;
    }

    if (isJsLike) {
      let m = trimmed.match(/^(?:export\s+(?:default\s+)?)?(?:async\s+)?function\*?\s+([A-Za-z_$][\w$]*)/);
      if (m) {
        symbols.push({ kind: 'function', name: m[1], line: lineNum });
        continue;
      }
      m = trimmed.match(/^(?:export\s+(?:default\s+)?)?class\s+([A-Za-z_$][\w$]*)/);
      if (m) {
        symbols.push({ kind: 'class', name: m[1], line: lineNum });
        continue;
      }
      m = trimmed.match(/^(?:export\s+)?interface\s+([A-Za-z_$][\w$]*)/);
      if (m) {
        symbols.push({ kind: 'interface', name: m[1], line: lineNum });
        continue;
      }
      m = trimmed.match(/^(?:export\s+)?type\s+([A-Za-z_$][\w$]*)\s*=/);
      if (m) {
        symbols.push({ kind: 'type', name: m[1], line: lineNum });
        continue;
      }
      m = trimmed.match(/^(?:export\s+)?const\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/);
      if (m) {
        symbols.push({ kind: 'function', name: m[1], line: lineNum });
        continue;
      }
      m = trimmed.match(/^(?:router|app)\.(get|post|put|patch|delete|use)\s*\(\s*['"`]([^'"`]+)['"`]/);
      if (m) {
        symbols.push({ kind: 'route', name: `${m[1].toUpperCase()} ${m[2]}`, line: lineNum });
      }
    } else if (isPython) {
      let m = trimmed.match(/^(?:async\s+)?def\s+([A-Za-z_][\w]*)\s*\(/);
      if (m) {
        symbols.push({ kind: 'function', name: m[1], line: lineNum });
        continue;
      }
      m = trimmed.match(/^class\s+([A-Za-z_][\w]*)/);
      if (m) {
        symbols.push({ kind: 'class', name: m[1], line: lineNum });
      }
    } else if (isJavaOrCSharpOrGo) {
      let m = trimmed.match(/^(?:public|private|protected)?\s*(?:class|struct|interface|enum)\s+([A-Za-z_][\w]*)/);
      if (m) {
        symbols.push({ kind: 'type', name: m[1], line: lineNum });
        continue;
      }
      m = trimmed.match(/^(?:func|fn)\s+(?:\([^)]+\)\s*)?([A-Za-z_][\w]*)\s*\(/);
      if (m) {
        symbols.push({ kind: 'function', name: m[1], line: lineNum });
      }
    }

    if (symbols.length >= 120) break;
  }

  return symbols;
}

export function extractImportsFromSource(content, language) {
  const imports = new Set();
  const isJsLike = language.includes('JavaScript') || language.includes('TypeScript');

  if (isJsLike) {
    const esmRegex = /\bimport\s+(?:[\s\S]*?\s+from\s+)?['"]([^'"\n]+)['"]/g;
    const cjsRegex = /\brequire\s*\(\s*['"]([^'"\n]+)['"]\s*\)/g;
    let match;
    while ((match = esmRegex.exec(content)) !== null) {
      imports.add(match[1].trim());
    }
    while ((match = cjsRegex.exec(content)) !== null) {
      imports.add(match[1].trim());
    }
  } else if (language === 'Python') {
    const pyFrom = /^\s*from\s+([A-Za-z0-9_.]+)\s+import\b/gm;
    const pyImport = /^\s*import\s+([A-Za-z0-9_., ]+)/gm;
    let match;
    while ((match = pyFrom.exec(content)) !== null) {
      imports.add(match[1].trim());
    }
    while ((match = pyImport.exec(content)) !== null) {
      for (const pkg of match[1].split(',')) {
        const clean = pkg.trim().split(/\s+/)[0];
        if (clean) imports.add(clean);
      }
    }
  }

  return Array.from(imports).slice(0, 80);
}

export function buildFileTree(files) {
  const root = [];
  const dirMap = new Map();

  function getOrCreateDir(dirPath) {
    if (!dirPath) return root;
    if (dirMap.has(dirPath)) return dirMap.get(dirPath).children;

    const parts = dirPath.split('/');
    const name = parts[parts.length - 1];
    const parentPath = parts.slice(0, -1).join('/');
    const parentChildren = getOrCreateDir(parentPath);

    const node = {
      name,
      path: dirPath,
      type: 'directory',
      children: [],
    };
    parentChildren.push(node);
    dirMap.set(dirPath, node);
    return node.children;
  }

  for (const file of files) {
    const cleanPath = String(file.filePath || '').trim();
    if (!cleanPath) continue;
    const parts = cleanPath.split('/');
    const fileName = parts[parts.length - 1];
    const parentPath = parts.slice(0, -1).join('/');
    const parentChildren = getOrCreateDir(parentPath);

    parentChildren.push({
      name: fileName,
      path: cleanPath,
      type: 'file',
      language: file.language,
      sizeBytes: file.sizeBytes,
      lineCount: file.lineCount,
    });
  }

  function sortNodes(nodes) {
    nodes.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'directory' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    for (const node of nodes) {
      if (node.type === 'directory' && Array.isArray(node.children)) {
        sortNodes(node.children);
      }
    }
  }

  sortNodes(root);
  return root;
}

export function analyzeExtractedProject({ projectName, extractedFiles }) {
  const languageCounts = new Map();
  const frameworksSet = new Set();
  const dependenciesSet = new Set();
  const configFiles = [];
  const entryPoints = [];
  const analyzedFiles = [];

  const packageJsonFiles = [];

  for (const raw of extractedFiles) {
    const language = detectLanguageFromPath(raw.filePath);
    const directory = path.posix.dirname(raw.filePath) === '.' ? '' : path.posix.dirname(raw.filePath);
    const baseLower = path.posix.basename(raw.filePath).toLowerCase();
    const lineCount = raw.content ? raw.content.split('\n').length : 0;

    if (!['Text', 'JSON', 'Markdown', 'YAML', 'Env Config', 'TOML', 'XML'].includes(language)) {
      languageCounts.set(language, (languageCounts.get(language) || 0) + 1);
    } else if (language === 'Markdown' || language === 'SQL' || language === 'HTML' || language === 'CSS') {
      languageCounts.set(language, (languageCounts.get(language) || 0) + 1);
    }

    if (CONFIG_BASENAMES.has(baseLower)) {
      configFiles.push(raw.filePath);
    }

    if (ENTRY_POINT_BASENAMES.has(baseLower) && !raw.filePath.includes('/test')) {
      entryPoints.push(raw.filePath);
    }

    if (baseLower === 'package.json') {
      packageJsonFiles.push({ filePath: raw.filePath, content: raw.content });
    } else if (baseLower === 'requirements.txt') {
      const reqLines = raw.content
        .split('\n')
        .map((l) => l.trim().split(/[<>=!~[]/)[0].trim())
        .filter((l) => l && !l.startsWith('#'));
      for (const dep of reqLines) {
        dependenciesSet.add(dep);
        const low = dep.toLowerCase();
        if (low === 'fastapi') frameworksSet.add('FastAPI');
        if (low === 'django') frameworksSet.add('Django');
        if (low === 'flask') frameworksSet.add('Flask');
        if (low === 'pymongo' || low === 'motor') frameworksSet.add('MongoDB');
        if (low === 'sqlalchemy') frameworksSet.add('SQLAlchemy');
      }
    } else if (baseLower === 'go.mod') {
      frameworksSet.add('Go Modules');
    } else if (baseLower === 'cargo.toml') {
      frameworksSet.add('Cargo / Rust');
    } else if (baseLower === 'pom.xml') {
      if (raw.content.includes('spring-boot')) frameworksSet.add('Spring Boot');
    }

    const symbols = extractSymbolsFromSource(raw.content, language);
    const imports = extractImportsFromSource(raw.content, language);

    analyzedFiles.push({
      filePath: raw.filePath,
      directory,
      language,
      sizeBytes: raw.sizeBytes,
      lineCount,
      contentHash: raw.contentHash,
      content: raw.content,
      symbols,
      imports,
    });
  }

  // Inspect package.json files accurately (pure JSON parsing, zero execution)
  for (const pkgFile of packageJsonFiles) {
    try {
      const pkg = JSON.parse(pkgFile.content);
      const allDeps = {
        ...(pkg.dependencies || {}),
        ...(pkg.devDependencies || {}),
      };
      for (const depName of Object.keys(allDeps)) {
        dependenciesSet.add(depName);
        if (depName === 'next') frameworksSet.add('Next.js');
        if (depName === 'react' || depName === 'react-dom') frameworksSet.add('React');
        if (depName === 'express') frameworksSet.add('Express.js');
        if (depName === 'mongoose' || depName === 'mongodb') frameworksSet.add('MongoDB / Mongoose');
        if (depName === '@nestjs/core') frameworksSet.add('NestJS');
        if (depName === 'vite') frameworksSet.add('Vite');
        if (depName === 'tailwindcss') frameworksSet.add('Tailwind CSS');
        if (depName === 'typescript') frameworksSet.add('TypeScript');
        if (depName === 'prisma' || depName === '@prisma/client') frameworksSet.add('Prisma');
        if (depName === 'vue') frameworksSet.add('Vue');
        if (depName === 'svelte') frameworksSet.add('Svelte');
      }
    } catch {
      // Ignore malformed JSON gracefully
    }
  }

  // Also ensure SQL/HTML/CSS/JSON count if project has no other dominant code files
  if (languageCounts.size === 0) {
    for (const f of analyzedFiles) {
      languageCounts.set(f.language, (languageCounts.get(f.language) || 0) + 1);
    }
  }

  const languages = Array.from(languageCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([lang]) => lang);

  const frameworks = Array.from(frameworksSet);
  const dependencies = Array.from(dependenciesSet).slice(0, 80);

  // Build concise factual summary grounded strictly in inspected files
  const summaryParts = [];
  const isMern =
    (frameworksSet.has('React') || frameworksSet.has('Next.js')) &&
    frameworksSet.has('Express.js') &&
    frameworksSet.has('MongoDB / Mongoose');

  if (isMern) {
    summaryParts.push(
      `This project ("${projectName}") is a MERN stack application combining ${
        frameworksSet.has('Next.js') ? 'Next.js / React' : 'React'
      } on the frontend, Express.js on the backend, and MongoDB / Mongoose for persistence.`
    );
  } else if (frameworks.length > 0) {
    summaryParts.push(
      `"${projectName}" uses ${frameworks.join(', ')} across ${analyzedFiles.length} analyzed source files.`
    );
  } else if (languages.length > 0) {
    summaryParts.push(
      `"${projectName}" is a ${languages.slice(0, 3).join(', ')} codebase containing ${analyzedFiles.length} source files.`
    );
  } else {
    summaryParts.push(`"${projectName}" contains ${analyzedFiles.length} analyzed files.`);
  }

  if (languages.length > 0) {
    summaryParts.push(`Detected languages: ${languages.join(', ')}.`);
  }
  if (entryPoints.length > 0) {
    summaryParts.push(`Entry points: ${entryPoints.slice(0, 5).join(', ')}.`);
  }

  return {
    languages,
    frameworks,
    dependencies,
    configFiles: configFiles.slice(0, 30),
    entryPoints: entryPoints.slice(0, 20),
    projectSummary: summaryParts.join(' '),
    analyzedFiles,
  };
}
