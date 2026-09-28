import fs from 'fs';
import path from 'path';
import { detectArchitecture, ArchitectureDetectionResult } from './architectureDetector.js';

export type MonolithLayerRole = 'ROUTE' | 'CONTROLLER' | 'SERVICE' | 'MODEL' | 'UTILITY';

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
  type: 'express' | 'fastify' | 'generic';
}

export interface ScanResult {
  rootPath: string;
  architecture: ArchitectureDetectionResult;
  services: DiscoveredService[];
  allFiles: ScannedFile[];
}

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  '.next',
  'dist',
  'build',
  'coverage',
  '.vscode',
  '.idea'
]);

const SUPPORTED_EXTENSIONS = new Set(['.ts', '.js', '.tsx', '.jsx', '.mjs', '.cjs']);

function inferLayerRole(relativePath: string): MonolithLayerRole {
  const lower = relativePath.toLowerCase();
  if (lower.includes('route') || lower.includes('api') || lower.includes('endpoint')) return 'ROUTE';
  if (lower.includes('controller')) return 'CONTROLLER';
  if (lower.includes('service') || lower.includes('logic')) return 'SERVICE';
  if (lower.includes('model') || lower.includes('entity') || lower.includes('schema') || lower.includes('db')) return 'MODEL';
  return 'UTILITY';
}

export function scanRepository(rootPath: string): ScanResult {
  if (!fs.existsSync(rootPath)) {
    throw new Error(`Repository directory does not exist: ${rootPath}`);
  }

  // 1. Detect Architecture (MONOLITH vs MICROSERVICES)
  const archResult = detectArchitecture(rootPath);

  const allFiles: ScannedFile[] = [];
  const servicesMap = new Map<string, DiscoveredService>();

  const entries = fs.readdirSync(rootPath, { withFileTypes: true });

  if (archResult.architectureType === 'MICROSERVICES') {
    for (const entry of entries) {
      if (entry.isDirectory() && !IGNORED_DIRS.has(entry.name)) {
        const subPath = path.join(rootPath, entry.name);
        const pkgPath = path.join(subPath, 'package.json');
        const hasSrc = fs.existsSync(path.join(subPath, 'src')) || fs.readdirSync(subPath).some(f => SUPPORTED_EXTENSIONS.has(path.extname(f)));
        
        if (fs.existsSync(pkgPath) || hasSrc) {
          const serviceName = entry.name;
          servicesMap.set(serviceName, {
            id: serviceName,
            name: serviceName,
            rootPath: subPath,
            files: [],
            type: 'express'
          });
        }
      }
    }
  }

  // Fallback for MONOLITH or single service repository
  if (servicesMap.size === 0) {
    const rootName = path.basename(path.resolve(rootPath)) || 'app';
    servicesMap.set(rootName, {
      id: rootName,
      name: rootName,
      rootPath,
      files: [],
      type: 'express'
    });
  }

  function crawl(currentDir: string, currentService: DiscoveredService) {
    const dirEntries = fs.readdirSync(currentDir, { withFileTypes: true });

    for (const entry of dirEntries) {
      if (IGNORED_DIRS.has(entry.name)) continue;

      const fullPath = path.join(currentDir, entry.name);

      if (entry.isDirectory()) {
        crawl(fullPath, currentService);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (SUPPORTED_EXTENSIONS.has(ext)) {
          const relativePath = path.relative(rootPath, fullPath);
          const scannedFile: ScannedFile = {
            relativePath,
            absolutePath: fullPath,
            serviceName: currentService.name,
            serviceRoot: currentService.rootPath,
            layerRole: inferLayerRole(relativePath)
          };
          currentService.files.push(scannedFile);
          allFiles.push(scannedFile);
        }
      }
    }
  }

  for (const service of servicesMap.values()) {
    crawl(service.rootPath, service);
  }

  return {
    rootPath,
    architecture: archResult,
    services: Array.from(servicesMap.values()),
    allFiles
  };
}

