import fs from 'fs';
import path from 'path';
import {
  detectArchitecture,
  ArchitectureDetectionResult,
  WorkspaceRole
} from './architectureDetector.js';

export type MonolithLayerRole = 'ROUTE' | 'CONTROLLER' | 'SERVICE' | 'MODEL' | 'UI' | 'HOOK' | 'UTILITY';

export interface ScannedFile {
  relativePath: string;
  absolutePath: string;
  serviceName: string;
  serviceRoot: string;
  layerRole?: MonolithLayerRole;
}

export interface DiscoveredService {
  id: string;
  name: string;
  rootPath: string;
  files: ScannedFile[];
  type: 'express' | 'fastify' | 'nextjs' | 'react' | 'generic';
  role?: WorkspaceRole;
  frameworks?: string[];
  languages?: string[];
  tsconfigPath?: string;
}

export interface UnsupportedFileInfo {
  relativePath: string;
  extension: string;
  language: string;
  reason: string;
}

export interface AnalysisCoverage {
  totalSourceFiles: number;
  supportedFiles: number;
  unsupportedFiles: UnsupportedFileInfo[];
  unsupportedLanguages: string[];
  warnings: string[];
}

export interface ScanResult {
  rootPath: string;
  architecture: ArchitectureDetectionResult;
  services: DiscoveredService[];
  allFiles: ScannedFile[];
  analysisCoverage?: AnalysisCoverage;
}

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  '.next',
  'dist',
  'build',
  'coverage',
  '.vscode',
  '.idea',
  '__pycache__',
  'venv',
  '.venv',
  '.turbo'
]);

const SUPPORTED_EXTENSIONS = new Set(['.ts', '.js', '.tsx', '.jsx', '.mjs', '.cjs']);

const KNOWN_UNSUPPORTED_LANGS: Record<string, string> = {
  '.py': 'Python',
  '.go': 'Go',
  '.java': 'Java',
  '.kt': 'Kotlin',
  '.rs': 'Rust',
  '.rb': 'Ruby',
  '.php': 'PHP',
  '.cs': 'C#',
  '.graphql': 'GraphQL',
  '.gql': 'GraphQL',
  '.proto': 'Protocol Buffers'
};

function inferLayerRole(relativePath: string): MonolithLayerRole {
  const lower = relativePath.toLowerCase();
  if (lower.includes('route') || lower.includes('/api/') || lower.includes('endpoint')) return 'ROUTE';
  if (lower.includes('controller')) return 'CONTROLLER';
  if (lower.includes('hook') || /use[A-Z]/.test(path.basename(relativePath))) return 'HOOK';
  if (lower.includes('component') || lower.includes('pages/') || lower.includes('app/')) return 'UI';
  if (lower.includes('service') || lower.includes('logic')) return 'SERVICE';
  if (lower.includes('model') || lower.includes('entity') || lower.includes('schema') || lower.includes('db')) return 'MODEL';
  return 'UTILITY';
}

function inferServiceType(frameworks: string[]): DiscoveredService['type'] {
  if (frameworks.includes('next')) return 'nextjs';
  if (frameworks.includes('fastify')) return 'fastify';
  if (frameworks.includes('express')) return 'express';
  if (frameworks.includes('react') || frameworks.includes('vue') || frameworks.includes('svelte')) return 'react';
  return 'generic';
}

export function scanRepository(rootPath: string): ScanResult {
  if (!fs.existsSync(rootPath)) {
    throw new Error(`Repository directory does not exist: ${rootPath}`);
  }

  const archResult = detectArchitecture(rootPath);

  const allFiles: ScannedFile[] = [];
  const servicesMap = new Map<string, DiscoveredService>();
  const unsupportedFiles: UnsupportedFileInfo[] = [];
  const unsupportedLangsSet = new Set<string>();
  let totalSourceFiles = 0;

  for (const ws of archResult.workspaces || []) {
    servicesMap.set(ws.id, {
      id: ws.id,
      name: ws.name,
      rootPath: ws.rootPath,
      files: [],
      type: inferServiceType(ws.frameworks),
      role: ws.role,
      frameworks: ws.frameworks,
      languages: ws.languages,
      tsconfigPath: ws.tsconfigPath
    });
  }

  if (servicesMap.size === 0) {
    const rootName = path.basename(path.resolve(rootPath)) || 'app';
    servicesMap.set(rootName, {
      id: rootName,
      name: rootName,
      rootPath,
      files: [],
      type: 'generic',
      role: 'unknown',
      frameworks: archResult.detectedFrameworks || [],
      languages: archResult.detectedLanguages || []
    });
  }

  const seenAbsolutePaths = new Set<string>();

  function crawl(currentDir: string, currentService: DiscoveredService) {
    const dirEntries = fs.readdirSync(currentDir, { withFileTypes: true });

    for (const entry of dirEntries) {
      if (IGNORED_DIRS.has(entry.name)) continue;

      const fullPath = path.join(currentDir, entry.name);

      if (entry.isDirectory()) {
        crawl(fullPath, currentService);
      } else if (entry.isFile()) {
        if (seenAbsolutePaths.has(fullPath)) continue;
        seenAbsolutePaths.add(fullPath);

        const ext = path.extname(entry.name).toLowerCase();
        const relativePath = path.relative(rootPath, fullPath).replace(/\\/g, '/');

        if (SUPPORTED_EXTENSIONS.has(ext)) {
          totalSourceFiles++;
          const scannedFile: ScannedFile = {
            relativePath,
            absolutePath: fullPath,
            serviceName: currentService.name,
            serviceRoot: currentService.rootPath,
            layerRole: inferLayerRole(relativePath)
          };
          currentService.files.push(scannedFile);
          allFiles.push(scannedFile);
        } else if (KNOWN_UNSUPPORTED_LANGS[ext]) {
          totalSourceFiles++;
          const language = KNOWN_UNSUPPORTED_LANGS[ext];
          unsupportedLangsSet.add(language);
          unsupportedFiles.push({
            relativePath,
            extension: ext,
            language,
            reason: `AST analysis not yet supported for ${language} (${ext})`
          });
        }
      }
    }
  }

  for (const service of servicesMap.values()) {
    crawl(service.rootPath, service);
  }

  const warnings: string[] = [];
  if (unsupportedFiles.length > 0) {
    warnings.push(
      `${unsupportedFiles.length} source file(s) in [${Array.from(unsupportedLangsSet).join(', ')}] cannot be AST-parsed and are reported under unsupported coverage.`
    );
  }

  return {
    rootPath,
    architecture: archResult,
    services: Array.from(servicesMap.values()),
    allFiles,
    analysisCoverage: {
      totalSourceFiles,
      supportedFiles: allFiles.length,
      unsupportedFiles,
      unsupportedLanguages: Array.from(unsupportedLangsSet),
      warnings
    }
  };
}


