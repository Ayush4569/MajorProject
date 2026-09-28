import fs from 'fs';
import path from 'path';

export interface ArchitectureDetectionResult {
  architectureType: 'MONOLITH' | 'MICROSERVICES';
  confidence: number;
  reasons: string[];
  monolithTiersDetected: string[];
}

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
  'modules',
  'views',
  'api'
];

const MICROSERVICE_CONTAINER_FOLDERS = ['services', 'apps', 'packages', 'microservices'];

export function detectArchitecture(rootPath: string): ArchitectureDetectionResult {
  if (!fs.existsSync(rootPath)) {
    return {
      architectureType: 'MONOLITH',
      confidence: 0.5,
      reasons: ['Directory does not exist, defaulting to MONOLITH'],
      monolithTiersDetected: []
    };
  }

  const reasons: string[] = [];
  const monolithTiersDetected: string[] = [];

  const rootEntries = fs.readdirSync(rootPath, { withFileTypes: true });

  let nestedPackageJsonCount = 0;
  let microserviceSubdirsCount = 0;

  for (const entry of rootEntries) {
    if (!entry.isDirectory()) continue;
    if (['node_modules', '.git', 'dist', 'build', '.next', '.vscode', '.idea'].includes(entry.name)) continue;

    const subPath = path.join(rootPath, entry.name);

    // Check if folder ends with '-service' or 'service' or contains package.json or src/
    const isNamedService = entry.name.toLowerCase().endsWith('-service') || entry.name.toLowerCase().endsWith('service');
    const hasPkg = fs.existsSync(path.join(subPath, 'package.json'));
    const hasSrcOrIndex = fs.existsSync(path.join(subPath, 'src')) ||
      fs.readdirSync(subPath).some(f => ['.ts', '.js', '.jsx', '.tsx'].includes(path.extname(f)));

    if (hasPkg) {
      nestedPackageJsonCount++;
    }

    if (isNamedService || (hasPkg && hasSrcOrIndex)) {
      microserviceSubdirsCount++;
    }

    // Check container folders (services/, apps/, packages/)
    if (MICROSERVICE_CONTAINER_FOLDERS.includes(entry.name.toLowerCase())) {
      const subEntries = fs.readdirSync(subPath, { withFileTypes: true });
      let subPkgCount = 0;
      for (const sub of subEntries) {
        if (sub.isDirectory() && !['node_modules', '.git'].includes(sub.name)) {
          subPkgCount++;
        }
      }
      if (subPkgCount > 1) {
        microserviceSubdirsCount += subPkgCount;
        reasons.push(`Found container directory '${entry.name}' with ${subPkgCount} sub-services`);
      }
    }
  }

  // Check for monolithic tier directories (routes, controllers, services, models, modules, etc.)
  const dirsToCheck = [rootPath];
  if (fs.existsSync(path.join(rootPath, 'src'))) {
    dirsToCheck.push(path.join(rootPath, 'src'));
  }

  for (const dir of dirsToCheck) {
    if (!fs.existsSync(dir)) continue;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const lowerName = entry.name.toLowerCase();
      if (MONOLITH_TIER_FOLDERS.includes(lowerName)) {
        if (!monolithTiersDetected.includes(lowerName)) {
          monolithTiersDetected.push(lowerName);
        }
      }
    }
  }

  // Decision logic
  if (microserviceSubdirsCount > 1 || nestedPackageJsonCount > 1) {
    reasons.push(`Detected ${microserviceSubdirsCount} distinct microservice directories`);
    return {
      architectureType: 'MICROSERVICES',
      confidence: 0.9,
      reasons,
      monolithTiersDetected
    };
  }

  if (monolithTiersDetected.length > 0) {
    reasons.push(`Detected monolithic tier folders: ${monolithTiersDetected.join(', ')}`);
  }

  reasons.push('Single application repository structure detected');

  return {
    architectureType: 'MONOLITH',
    confidence: monolithTiersDetected.length > 1 ? 0.95 : 0.8,
    reasons,
    monolithTiersDetected
  };
}

