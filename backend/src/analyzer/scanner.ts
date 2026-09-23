import fs from 'fs';
import path from 'path';

export interface ScannedFile {
  relativePath: string;
  absolutePath: string;
  serviceName: string;
  serviceRoot: string;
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

export function scanRepository(rootPath: string): ScanResult {
  if (!fs.existsSync(rootPath)) {
    throw new Error(`Repository directory does not exist: ${rootPath}`);
  }

  const allFiles: ScannedFile[] = [];
  const servicesMap = new Map<string, DiscoveredService>();

  // Determine services by checking subdirectories with package.json or source folders
  const entries = fs.readdirSync(rootPath, { withFileTypes: true });
  
  let hasSubServices = false;
  for (const entry of entries) {
    if (entry.isDirectory() && !IGNORED_DIRS.has(entry.name)) {
      const subPath = path.join(rootPath, entry.name);
      const pkgPath = path.join(subPath, 'package.json');
      const hasSrc = fs.existsSync(path.join(subPath, 'src')) || fs.readdirSync(subPath).some(f => SUPPORTED_EXTENSIONS.has(path.extname(f)));
      
      if (fs.existsSync(pkgPath) || hasSrc) {
        hasSubServices = true;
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

  // If no separate sub-services detected, treat root as single service
  if (!hasSubServices) {
    const rootName = path.basename(path.resolve(rootPath)) || 'root-service';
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
            serviceRoot: currentService.rootPath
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
    services: Array.from(servicesMap.values()),
    allFiles
  };
}
