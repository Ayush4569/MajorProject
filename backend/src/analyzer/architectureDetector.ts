import fs from 'fs';
import path from 'path';

export type ProjectTopology =
  | 'FRONTEND_ONLY'
  | 'BACKEND_ONLY'
  | 'FULLSTACK'
  | 'MONOLITH'
  | 'MICROSERVICES'
  | 'HYBRID';

export type WorkspaceRole =
  | 'frontend'
  | 'backend'
  | 'fullstack'
  | 'service'
  | 'shared'
  | 'unknown';

export interface WorkspaceUnit {
  id: string;
  name: string;
  rootPath: string;
  role: WorkspaceRole;
  frameworks: string[];
  languages: string[];
  hasPackageJson: boolean;
  tsconfigPath?: string;
}

export interface ArchitectureDetectionResult {
  architectureType: 'MONOLITH' | 'MICROSERVICES';
  topology?: ProjectTopology;
  confidence: number;
  reasons: string[];
  monolithTiersDetected: string[];
  detectedFrameworks?: string[];
  detectedLanguages?: string[];
  workspaces?: WorkspaceUnit[];
}

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.next',
  '.turbo',
  '.vscode',
  '.idea',
  'coverage',
  '__pycache__',
  'venv',
  '.venv'
]);

const MONOLITH_TIER_FOLDERS = [
  'routes',
  'router',
  'controllers',
  'controller',
  'services',
  'service',
  'models',
  'model',
  'entities',
  'entity',
  'repositories',
  'middleware',
  'middlewares',
  'modules',
  'views',
  'api',
  'components',
  'hooks',
  'pages',
  'app'
];

const MICROSERVICE_CONTAINER_FOLDERS = new Set(['services', 'apps', 'packages', 'microservices']);

const EXT_TO_LANG: Record<string, string> = {
  '.ts': 'TypeScript',
  '.tsx': 'TypeScript',
  '.js': 'JavaScript',
  '.jsx': 'JavaScript',
  '.mjs': 'JavaScript',
  '.cjs': 'JavaScript',
  '.py': 'Python',
  '.go': 'Go',
  '.java': 'Java',
  '.kt': 'Kotlin',
  '.rs': 'Rust',
  '.rb': 'Ruby',
  '.php': 'PHP',
  '.cs': 'C#'
};

const FRONTEND_DEPS = new Set([
  'react',
  'react-dom',
  'vue',
  'svelte',
  '@angular/core',
  'solid-js',
  'vite',
  '@tanstack/react-query',
  'swr',
  'tailwindcss'
]);

const BACKEND_DEPS = new Set([
  'express',
  'fastify',
  '@nestjs/core',
  'koa',
  '@hapi/hapi',
  'hono',
  'mongoose',
  'prisma',
  '@prisma/client',
  'drizzle-orm',
  'typeorm',
  'sequelize'
]);

function readPackageJson(dir: string): Record<string, any> | null {
  const pkgPath = path.join(dir, 'package.json');
  if (!fs.existsSync(pkgPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
  } catch {
    return null;
  }
}

function detectFrameworksFromPkg(pkg: Record<string, any> | null): string[] {
  if (!pkg) return [];
  const allDeps = {
    ...(pkg.dependencies || {}),
    ...(pkg.devDependencies || {})
  };
  const found: string[] = [];
  const known = [
    'next', 'react', 'vue', 'svelte', '@angular/core', 'vite',
    'express', 'fastify', '@nestjs/core', 'koa', 'hono',
    'axios', '@tanstack/react-query', 'swr', 'zod',
    'prisma', '@prisma/client', 'mongoose', 'drizzle-orm', 'typeorm'
  ];
  for (const dep of known) {
    if (allDeps[dep]) found.push(dep);
  }
  return found;
}

function detectNonJsManifests(dir: string, frameworks: Set<string>, languages: Set<string>) {
  if (fs.existsSync(path.join(dir, 'requirements.txt')) || fs.existsSync(path.join(dir, 'pyproject.toml'))) {
    languages.add('Python');
    const reqPath = path.join(dir, 'requirements.txt');
    if (fs.existsSync(reqPath)) {
      const content = fs.readFileSync(reqPath, 'utf-8').toLowerCase();
      if (content.includes('fastapi')) frameworks.add('fastapi');
      if (content.includes('flask')) frameworks.add('flask');
      if (content.includes('django')) frameworks.add('django');
    }
  }
  if (fs.existsSync(path.join(dir, 'go.mod'))) {
    languages.add('Go');
  }
  if (fs.existsSync(path.join(dir, 'pom.xml')) || fs.existsSync(path.join(dir, 'build.gradle'))) {
    languages.add('Java');
  }
  if (fs.existsSync(path.join(dir, 'Cargo.toml'))) {
    languages.add('Rust');
  }
}

function collectLanguagesShallow(dir: string, maxDepth = 3): Set<string> {
  const langs = new Set<string>();
  function walk(current: string, depth: number) {
    if (depth > maxDepth || !fs.existsSync(current)) return;
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      if (IGNORED_DIRS.has(entry.name)) continue;
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        walk(full, depth + 1);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (EXT_TO_LANG[ext]) langs.add(EXT_TO_LANG[ext]);
      }
    }
  }
  walk(dir, 0);
  return langs;
}

function inferWorkspaceRole(dir: string, name: string, pkg: Record<string, any> | null, frameworks: string[]): WorkspaceRole {
  const deps = new Set([
    ...Object.keys(pkg?.dependencies || {}),
    ...Object.keys(pkg?.devDependencies || {})
  ]);

  const hasNext = deps.has('next');
  const hasFrontend = frameworks.some(f => FRONTEND_DEPS.has(f)) || hasNext;
  const hasBackend = frameworks.some(f => BACKEND_DEPS.has(f));

  if (hasNext) {
    const hasApiDir =
      fs.existsSync(path.join(dir, 'app', 'api')) ||
      fs.existsSync(path.join(dir, 'src', 'app', 'api')) ||
      fs.existsSync(path.join(dir, 'pages', 'api')) ||
      fs.existsSync(path.join(dir, 'src', 'pages', 'api'));
    if (hasApiDir || hasBackend) return 'fullstack';
    return 'frontend';
  }

  if (hasFrontend && hasBackend) return 'fullstack';
  if (hasBackend) return 'backend';
  if (hasFrontend) return 'frontend';

  const lower = name.toLowerCase();
  if (lower.includes('shared') || lower.includes('common') || lower.includes('types')) return 'shared';
  if (lower.endsWith('-service') || lower.endsWith('service')) return 'service';

  return 'unknown';
}

function buildWorkspaceUnit(dir: string, name: string): WorkspaceUnit {
  const pkg = readPackageJson(dir);
  const frameworks = new Set<string>(detectFrameworksFromPkg(pkg));
  const languages = collectLanguagesShallow(dir, 3);
  detectNonJsManifests(dir, frameworks, languages);

  if (pkg) {
    if (fs.existsSync(path.join(dir, 'tsconfig.json'))) languages.add('TypeScript');
    else if (languages.size === 0) languages.add('JavaScript');
  }

  const fwList = Array.from(frameworks);
  const tsconfigCandidate = path.join(dir, 'tsconfig.json');

  return {
    id: name,
    name,
    rootPath: dir,
    role: inferWorkspaceRole(dir, name, pkg, fwList),
    frameworks: fwList,
    languages: Array.from(languages),
    hasPackageJson: !!pkg,
    tsconfigPath: fs.existsSync(tsconfigCandidate) ? tsconfigCandidate : undefined
  };
}

export function detectArchitecture(rootPath: string): ArchitectureDetectionResult {
  if (!fs.existsSync(rootPath)) {
    return {
      architectureType: 'MONOLITH',
      topology: 'MONOLITH',
      confidence: 0.5,
      reasons: ['Directory does not exist, defaulting to MONOLITH'],
      monolithTiersDetected: [],
      detectedFrameworks: [],
      detectedLanguages: [],
      workspaces: []
    };
  }

  const reasons: string[] = [];
  const monolithTiersDetected: string[] = [];
  const workspaces: WorkspaceUnit[] = [];

  const rootEntries = fs.readdirSync(rootPath, { withFileTypes: true });
  const rootPkg = readPackageJson(rootPath);

  for (const entry of rootEntries) {
    if (!entry.isDirectory() || IGNORED_DIRS.has(entry.name)) continue;

    const subPath = path.join(rootPath, entry.name);
    const lowerName = entry.name.toLowerCase();

    if (MICROSERVICE_CONTAINER_FOLDERS.has(lowerName)) {
      const subEntries = fs.readdirSync(subPath, { withFileTypes: true });
      const nestedUnits: WorkspaceUnit[] = [];
      for (const sub of subEntries) {
        if (!sub.isDirectory() || IGNORED_DIRS.has(sub.name)) continue;
        const unitDir = path.join(subPath, sub.name);
        const hasPkg = fs.existsSync(path.join(unitDir, 'package.json'));
        const hasSrc =
          fs.existsSync(path.join(unitDir, 'src')) ||
          fs.readdirSync(unitDir).some(f => Boolean(EXT_TO_LANG[path.extname(f).toLowerCase()]));
        if (hasPkg || hasSrc) {
          nestedUnits.push(buildWorkspaceUnit(unitDir, `${entry.name}/${sub.name}`));
        }
      }
      if (nestedUnits.length > 1) {
        workspaces.push(...nestedUnits);
        reasons.push(`Found container directory '${entry.name}' with ${nestedUnits.length} sub-units`);
        continue;
      }
    }

    const isNamedService = lowerName.endsWith('-service') || lowerName.endsWith('service');
    const hasManifest =
      fs.existsSync(path.join(subPath, 'package.json')) ||
      fs.existsSync(path.join(subPath, 'requirements.txt')) ||
      fs.existsSync(path.join(subPath, 'pyproject.toml')) ||
      fs.existsSync(path.join(subPath, 'go.mod')) ||
      fs.existsSync(path.join(subPath, 'pom.xml'));
    const hasSrcOrIndex =
      fs.existsSync(path.join(subPath, 'src')) ||
      fs.readdirSync(subPath).some(f => Boolean(EXT_TO_LANG[path.extname(f).toLowerCase()]));

    if (hasManifest || (isNamedService && hasSrcOrIndex)) {
      workspaces.push(buildWorkspaceUnit(subPath, entry.name));
    }
  }

  // Fallback to single root workspace if < 2 sub-workspaces were found
  // (e.g. a single app that happens to have one helper subfolder)
  if (workspaces.length <= 1 && (rootPkg || workspaces.length === 0)) {
    const rootName = path.basename(path.resolve(rootPath)) || 'app';
    workspaces.length = 0;
    workspaces.push(buildWorkspaceUnit(rootPath, rootName));
  }

  // Check for tier directories (routes, controllers, services, models, components, etc.)
  const dirsToCheck = [rootPath, path.join(rootPath, 'src')];
  for (const ws of workspaces) {
    dirsToCheck.push(ws.rootPath, path.join(ws.rootPath, 'src'));
  }

  for (const dir of new Set(dirsToCheck)) {
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const lower = entry.name.toLowerCase();
      if (MONOLITH_TIER_FOLDERS.includes(lower) && !monolithTiersDetected.includes(lower)) {
        monolithTiersDetected.push(lower);
      }
    }
  }

  const allFrameworks = Array.from(new Set(workspaces.flatMap(w => w.frameworks)));
  const allLanguages = Array.from(new Set(workspaces.flatMap(w => w.languages)));

  const frontendUnits = workspaces.filter(w => w.role === 'frontend');
  const backendUnits = workspaces.filter(w => w.role === 'backend' || w.role === 'service');
  const fullstackUnits = workspaces.filter(w => w.role === 'fullstack');

  let topology: ProjectTopology = 'MONOLITH';
  let architectureType: 'MONOLITH' | 'MICROSERVICES' = 'MONOLITH';
  let confidence = 0.85;

  if (workspaces.length > 1) {
    if (frontendUnits.length >= 1 && backendUnits.length === 1) {
      topology = 'FULLSTACK';
      architectureType = 'MONOLITH';
      confidence = 0.92;
      reasons.push(`Detected Full-Stack architecture (${frontendUnits.map(u => u.name).join(', ')} + ${backendUnits[0].name})`);
    } else if (frontendUnits.length >= 1 && backendUnits.length > 1) {
      topology = 'HYBRID';
      architectureType = 'MICROSERVICES';
      confidence = 0.9;
      reasons.push(`Detected Hybrid Full-Stack + ${backendUnits.length} backend services`);
    } else {
      topology = 'MICROSERVICES';
      architectureType = 'MICROSERVICES';
      confidence = 0.9;
      reasons.push(`Detected ${workspaces.length} distinct service/workspace units`);
    }
  } else {
    const single = workspaces[0];
    if (single?.role === 'frontend') {
      topology = 'FRONTEND_ONLY';
      reasons.push('Detected Frontend-Only application');
    } else if (single?.role === 'fullstack') {
      topology = 'FULLSTACK';
      reasons.push('Detected unified Full-Stack application (e.g. Next.js with API routes)');
    } else if (single?.role === 'backend') {
      topology = monolithTiersDetected.length >= 2 ? 'MONOLITH' : 'BACKEND_ONLY';
      reasons.push(
        monolithTiersDetected.length >= 2
          ? `Detected Backend Monolith with tiers: ${monolithTiersDetected.join(', ')}`
          : 'Detected Backend-Only service'
      );
    } else {
      topology = 'MONOLITH';
      reasons.push('Single application repository structure detected');
    }
  }

  if (allFrameworks.length > 0) {
    reasons.push(`Frameworks detected: ${allFrameworks.join(', ')}`);
  }

  return {
    architectureType,
    topology,
    confidence,
    reasons,
    monolithTiersDetected,
    detectedFrameworks: allFrameworks,
    detectedLanguages: allLanguages,
    workspaces
  };
}


