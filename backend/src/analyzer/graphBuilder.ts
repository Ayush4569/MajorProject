import { ScanResult, AnalysisCoverage } from './scanner.js';
import {
  detectAPIsInFile,
  DetectedAPI,
  createWorkspaceProgram,
  buildRouterMountMap
} from './apiDetector.js';
import {
  extractDependenciesFromFile,
  FileAnalysisResult,
  ExportedApiBinding,
  ForwardedSetterCall,
  ForwardedPropBinding,
  TypeToApiBinding
} from './dependencyExtractor.js';
import { ingestOpenApiContracts } from './contractIngestor.js';
import { mergeSchemas, flattenSchemaToDotPaths } from './schemaInference.js';
import { inMemStore } from '../db/index.js';
import path from 'path';
import fs from 'fs';
import ts from 'typescript';

export interface GraphNode {
  id: string;
  label: string;
  type: 'SERVICE' | 'API' | 'FILE' | 'FIELD';
  metadata: Record<string, any>;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;

  relationship:
    | 'EXPOSES'
    | 'HAS_FIELD'
    | 'CALLS'
    | 'CALLS_API'
    | 'USES_FIELD'
    | 'BELONGS_TO'
    | 'IMPORTS';

  metadata: Record<string, any>;
}

export interface ArchitectureGraph {
  architecture: {
    architectureType: 'MONOLITH' | 'MICROSERVICES';
    topology?: string;
    confidence: number;
    reasons: string[];
    monolithTiersDetected: string[];
    detectedFrameworks?: string[];
    detectedLanguages?: string[];
  };
  analysisCoverage?: AnalysisCoverage;
  nodes: GraphNode[];
  edges: GraphEdge[];
  services: any[];
  apis: DetectedAPI[];
  codeReferences: any[];
}

export function buildArchitectureGraph(scan: ScanResult, projectId: string): ArchitectureGraph {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const allAPIs: DetectedAPI[] = [];
  const allCodeReferences: any[] = [];
  const serviceList: any[] = [];

  // Clear previous project data in memory cache
  for (const service of scan.services) {
    const serviceRecord = {
      id: `${projectId}:${service.name}`,
      projectId,
      name: service.name,
      rootPath: service.rootPath,
      type: service.type,
      createdAt: new Date()
    };
    serviceList.push(serviceRecord);
    inMemStore.services.set(serviceRecord.id, serviceRecord);

    // Node: Service
    nodes.push({
      id: serviceRecord.id,
      label: service.name,
      type: 'SERVICE',
      metadata: { rootPath: service.rootPath, architectureType: scan.architecture.architectureType }
    });
  }

  // 1. Detect APIs per Service (with TS Program + cross-file router mount prefixes)
  const servicePrograms = new Map<string, ts.Program | null>();
  for (const service of scan.services) {
    const serviceId = `${projectId}:${service.name}`;
    const filePaths = service.files.map(f => f.absolutePath);
    const program = createWorkspaceProgram(filePaths, service.tsconfigPath);
    servicePrograms.set(service.name, program);
    const mountMap = buildRouterMountMap(filePaths, program);

    for (const file of service.files) {
      const prefixes = mountMap.get(file.absolutePath);
      const effectivePrefixes = prefixes && prefixes.length > 0 ? prefixes : [''];

      for (const prefix of effectivePrefixes) {
        const detected = detectAPIsInFile(
          file.absolutePath,
          serviceId,
          prefix,
          file.absolutePath,
          program
        );
        for (const api of detected) {
          if (allAPIs.some(existing => existing.id === api.id)) continue;
          allAPIs.push(api);
          inMemStore.apis.set(api.id, api);

          // Node: API
          nodes.push({
            id: api.id,
            label: `${api.method} ${api.endpoint}`,
            type: 'API',
            metadata: {
              endpoint: api.endpoint,
              method: api.method,
              responseFields: api.responseFields,
              resSchema: api.resSchema,
              responseType: api.responseType,
              framework: api.framework,
              filePath: api.filePath,
              lineNumber: api.lineNumber,
              snippet: api.snippet
            }
          });

          // Edge: Service -> EXPOSES -> API
          edges.push({
            id: `edge:${serviceId}:EXPOSES:${api.id}`,
            source: serviceId,
            target: api.id,
            relationship: 'EXPOSES',
            metadata: {}
          });

          // Nodes for Response Field Paths
          for (const fieldPath of api.responseFields) {
            const fieldNodeId = `${api.id}#${fieldPath}`;
            if (!nodes.some(n => n.id === fieldNodeId)) {
              nodes.push({
                id: fieldNodeId,
                label: `Field: ${fieldPath}`,
                type: 'FIELD',
                metadata: { apiId: api.id, fieldName: fieldPath }
              });
            }

            const fieldEdgeId = `edge:${api.id}:HAS_FIELD:${fieldPath}`;
            if (!edges.some(e => e.id === fieldEdgeId)) {
              edges.push({
                id: fieldEdgeId,
                source: api.id,
                target: fieldNodeId,
                relationship: 'HAS_FIELD',
                metadata: {}
              });
            }
          }
        }
      }
    }
  }

  // 1b. Ingest Explicit OpenAPI / Swagger Contracts and merge/register endpoints
  const openApiContracts = ingestOpenApiContracts([
    scan.rootPath,
    ...scan.services.map(s => s.rootPath)
  ]);

  for (const contract of openApiContracts) {
    const norm = (v: string) =>
      v.toLowerCase().replace(/:[a-zA-Z0-9_]+/g, ':id').replace(/\/+$/, '') || '/';
    const existing = allAPIs.find(
      a => a.method.toUpperCase() === contract.method && norm(a.endpoint) === norm(contract.endpoint)
    );

    if (existing) {
      const merged = existing.resSchema
        ? mergeSchemas([existing.resSchema, contract.resSchema])
        : contract.resSchema;
      existing.resSchema = merged;
      existing.responseFields = Array.from(
        new Set([...existing.responseFields, ...flattenSchemaToDotPaths(merged)])
      );
      existing.contractSource = 'OPENAPI';

      for (const fieldPath of existing.responseFields) {
        const fieldNodeId = `${existing.id}#${fieldPath}`;
        if (!nodes.some(n => n.id === fieldNodeId)) {
          nodes.push({
            id: fieldNodeId,
            label: `Field: ${fieldPath}`,
            type: 'FIELD',
            metadata: { apiId: existing.id, fieldName: fieldPath }
          });
        }
        const fieldEdgeId = `edge:${existing.id}:HAS_FIELD:${fieldPath}`;
        if (!edges.some(e => e.id === fieldEdgeId)) {
          edges.push({
            id: fieldEdgeId,
            source: existing.id,
            target: fieldNodeId,
            relationship: 'HAS_FIELD',
            metadata: {}
          });
        }
      }
    } else {
      const targetService =
        scan.services.find(s => contract.sourceRoot === s.rootPath) || scan.services[0];
      if (!targetService) continue;
      const serviceId = `${projectId}:${targetService.name}`;
      const apiId = `${serviceId}:${contract.method}:${contract.endpoint}:${contract.filePath}:1`;
      const newApi = {
        id: apiId,
        serviceId,
        endpoint: contract.endpoint,
        method: contract.method,
        responseFields: contract.responseFields,
        resSchema: contract.resSchema,
        responseType: contract.resSchema.type === 'empty' ? ('empty' as const) : ('json' as const),
        framework: 'generic' as const,
        contractSource: 'OPENAPI' as const,
        filePath: contract.filePath,
        lineNumber: 1,
        snippet: `OpenAPI ${contract.method} ${contract.endpoint}`
      };
      allAPIs.push(newApi);
      inMemStore.apis.set(apiId, newApi);
      nodes.push({
        id: apiId,
        label: `${newApi.method} ${newApi.endpoint}`,
        type: 'API',
        metadata: {
          endpoint: newApi.endpoint,
          method: newApi.method,
          responseFields: newApi.responseFields,
          resSchema: newApi.resSchema,
          contractSource: 'OPENAPI',
          filePath: newApi.filePath,
          lineNumber: 1,
          snippet: newApi.snippet
        }
      });
      edges.push({
        id: `edge:${serviceId}:EXPOSES:${apiId}`,
        source: serviceId,
        target: apiId,
        relationship: 'EXPOSES',
        metadata: {}
      });
    }
  }

  // Match a consumer URL to an exposed API. Prefer exact normalized endpoint
  // matches; only use parameter-normalized matching as a fallback.
  function findMatchingAPI(
    urlCandidate: string,
    httpMethod?: string
  ): DetectedAPI | null {

    const normalize = (value: string) =>
      value
        .toLowerCase()
        .replace(/^https?:\/\/[^\/]+/, '')
        .replace(/:[a-zA-Z0-9_]+/g, ':id')
        .replace(/:param\d*/g, ':id')
        .split('?')[0]
        .replace(/\/+$/, '') || '/';

    const candidate = normalize(urlCandidate);
    const method = httpMethod?.toUpperCase();

    const candidates = allAPIs.filter(
      api =>
        !method ||
        api.method.toUpperCase() === method
    );

    // -------------------------------------------------------
    // 1. Exact match
    // -------------------------------------------------------

    const exact = candidates.find(
      api => normalize(api.endpoint) === candidate
    );

    if (exact) {
      return exact;
    }

    // -------------------------------------------------------
    // 2. Suffix match
    //
    // Frontend:
    // /auth
    //
    // Backend:
    // /api/auth
    //
    // -------------------------------------------------------

    const suffixMatches = candidates
      .filter(api => {
        const endpoint = normalize(api.endpoint);
        const stripApiPrefix = (p: string) => p.replace(/^\/api(?=\/|$)/, '') || '/';

        return (
          candidate === endpoint ||
          candidate.endsWith(endpoint) ||
          endpoint.endsWith(candidate) ||
          stripApiPrefix(endpoint) === stripApiPrefix(candidate)
        );
      })
      .sort(
        (a, b) =>
          normalize(b.endpoint).length -
          normalize(a.endpoint).length
      );

    if (suffixMatches.length > 0) {
      return suffixMatches[0];
    }

    return null;
  }

  // Map of relativePath -> ScannedFile for resolving intra-file imports
  const allFilesMap = new Map<string, string>();
  for (const f of scan.allFiles) {
    allFilesMap.set(f.relativePath, f.absolutePath);
  }

  // Helper to resolve relative or alias (@/, ~/) imports to an absolute file path
  const allAbsFilesSet = new Set(scan.allFiles.map(f => f.absolutePath));
  const absToRelMap = new Map<string, string>();
  for (const f of scan.allFiles) {
    absToRelMap.set(f.absolutePath, f.relativePath);
  }

  function resolveModuleImport(fromFileAbs: string, specifier: string, serviceRoot: string): string | null {
    const clean = specifier.replace(/\.(js|mjs|cjs)$/, '');
    const candidateBases: string[] = [];

    if (specifier.startsWith('.')) {
      const dir = path.dirname(fromFileAbs);
      candidateBases.push(path.resolve(dir, specifier), path.resolve(dir, clean));
    } else if (specifier.startsWith('@/') || specifier.startsWith('~/')) {
      const sub = clean.slice(2);
      candidateBases.push(
        path.resolve(serviceRoot, sub),
        path.resolve(serviceRoot, 'src', sub)
      );
    } else {
      return null;
    }

    for (const base of candidateBases) {
      for (const ext of ['', '.ts', '.tsx', '.js', '.jsx', '/index.ts', '/index.tsx', '/index.js', '/index.jsx']) {
        const full = base + ext;
        if (allAbsFilesSet.has(full) || (fs.existsSync(full) && fs.statSync(full).isFile())) {
          return full;
        }
      }
    }
    return null;
  }

  // Iterative convergence loop (up to 4 passes) for multi-hop wrappers,
  // Context setters, JSX prop drilling, and TypeChecker domain-type anchors
  const crossFileBindings = new Map<string, ExportedApiBinding>();
  const propBindingsMap = new Map<string, ForwardedPropBinding>();
  const typeBindingsMap = new Map<string, TypeToApiBinding>();
  const finalAnalysisByFile = new Map<string, FileAnalysisResult>();

  const MAX_CONVERGENCE_PASSES = 4;
  for (let pass = 0; pass < MAX_CONVERGENCE_PASSES; pass++) {
    const prevCount = crossFileBindings.size + propBindingsMap.size + typeBindingsMap.size;
    const passSetters: ForwardedSetterCall[] = [];

    for (const service of scan.services) {
      const sourceServiceId = `${projectId}:${service.name}`;
      const program = servicePrograms.get(service.name);

      for (const file of service.files) {
        const result = extractDependenciesFromFile(
          file.absolutePath,
          sourceServiceId,
          crossFileBindings,
          (fromFile, spec) => resolveModuleImport(fromFile, spec, service.rootPath),
          {
            program,
            propBindings: propBindingsMap,
            typeBindings: typeBindingsMap
          }
        );

        finalAnalysisByFile.set(file.absolutePath, result);

        for (const b of result.exportedBindings) {
          const key = `${file.absolutePath}::${b.exportName}`;
          if (!crossFileBindings.has(key)) {
            crossFileBindings.set(key, { ...b, provenance: b.provenance || 'HOOK_RETURN' });
          }
        }

        for (const p of result.forwardedPropBindings) {
          const specificKey = `${p.targetFile}::${p.componentName}.${p.propName}`;
          const genericKey = `${p.targetFile}::${p.propName}`;
          if (!propBindingsMap.has(specificKey)) propBindingsMap.set(specificKey, p);
          if (!propBindingsMap.has(genericKey)) propBindingsMap.set(genericKey, p);
        }

        for (const t of result.discoveredTypeBindings) {
          if (!typeBindingsMap.has(t.typeKey)) {
            typeBindingsMap.set(t.typeKey, t);
          }
        }

        passSetters.push(...result.forwardedSetterCalls);
      }
    }

    // Propagate forwarded setter calls (e.g. login(data.user)) into Context/Hook providers
    for (const call of passSetters) {
      if (!fs.existsSync(call.targetFile)) continue;
      try {
        const sf = ts.createSourceFile(
          call.targetFile,
          fs.readFileSync(call.targetFile, 'utf-8'),
          ts.ScriptTarget.Latest,
          true
        );
        const exportedHooks: string[] = [];
        const statePropNames = new Set<string>();
        const leafProp = call.subPath.split('.').pop();
        if (leafProp) statePropNames.add(leafProp);

        function inspectContextFile(n: ts.Node) {
          const isExported =
            ts.canHaveModifiers(n) &&
            ts.getModifiers(n)?.some(m => m.kind === ts.SyntaxKind.ExportKeyword);
          if (isExported && ts.isFunctionDeclaration(n) && n.name) {
            exportedHooks.push(n.name.text);
          } else if (isExported && ts.isVariableStatement(n)) {
            for (const decl of n.declarationList.declarations) {
              if (ts.isIdentifier(decl.name)) {
                exportedHooks.push(decl.name.text);
              }
            }
          }
          if (
            ts.isVariableDeclaration(n) &&
            ts.isIdentifier(n.name) &&
            n.name.text === call.hookOrSetterName &&
            n.initializer &&
            (ts.isArrowFunction(n.initializer) || ts.isFunctionExpression(n.initializer))
          ) {
            for (const param of n.initializer.parameters) {
              if (ts.isIdentifier(param.name)) {
                statePropNames.add(param.name.text);
              }
            }
          }
          ts.forEachChild(n, inspectContextFile);
        }
        inspectContextFile(sf);

        for (const hookName of exportedHooks) {
          for (const propName of statePropNames) {
            const key = `${call.targetFile}::${hookName}.${propName}`;
            if (!crossFileBindings.has(key)) {
              crossFileBindings.set(key, {
                exportName: `${hookName}.${propName}`,
                targetEndpointCandidate: call.targetEndpointCandidate,
                httpMethod: call.httpMethod,
                subPath: call.subPath,
                provenance: 'CONTEXT_PROP'
              });
            }
          }
        }
      } catch {
        // Ignore unparseable context file
      }
    }

    const nextCount = crossFileBindings.size + propBindingsMap.size + typeBindingsMap.size;
    if (pass > 0 && nextCount === prevCount) {
      break;
    }
  }

  // Build Graph Nodes, Edges & CodeReferences from converged FileAnalysisResults
  for (const service of scan.services) {
    const sourceServiceId = `${projectId}:${service.name}`;

    for (const file of service.files) {
      const analysis: FileAnalysisResult =
        finalAnalysisByFile.get(file.absolutePath) ||
        extractDependenciesFromFile(file.absolutePath, sourceServiceId);

      const fileNodeId = `file:${file.relativePath}`;
      if (!nodes.some(n => n.id === fileNodeId)) {
        nodes.push({
          id: fileNodeId,
          label: file.relativePath,
          type: 'FILE',
          metadata: { absolutePath: file.absolutePath, serviceId: sourceServiceId, layerRole: file.layerRole }
        });

        // Edge: File BELONGS_TO Service
        edges.push({
          id: `edge:${fileNodeId}:BELONGS_TO:${sourceServiceId}`,
          source: fileNodeId,
          target: sourceServiceId,
          relationship: 'BELONGS_TO',
          metadata: {}
        });
      }

      // Link Internal File Imports (relative + @/ + ~/ aliases)
      if (analysis.imports) {
        for (const imp of analysis.imports) {
          const resolvedAbs = resolveModuleImport(file.absolutePath, imp.importedPath, service.rootPath);
          const targetFileRel = resolvedAbs ? absToRelMap.get(resolvedAbs) || null : null;

          if (targetFileRel) {
            const targetNodeId = `file:${targetFileRel}`;
            const edgeId = `edge:${fileNodeId}:IMPORTS:${targetNodeId}`;
            if (!edges.some(e => e.id === edgeId)) {
              edges.push({
                id: edgeId,
                source: fileNodeId,
                target: targetNodeId,
                relationship: 'IMPORTS',
                metadata: { importedSymbols: imp.importedSymbols, snippet: imp.snippet }
              });
            }
          }
        }
      }

      // Link concrete call sites to the API. This is important for monoliths:
      // a same-service API call still has a concrete affected file.
      for (const call of analysis.calls) {
        const matchedAPI = findMatchingAPI(call.targetEndpointCandidate, call.httpMethod);
        if (matchedAPI) {
          const callEdgeId = `edge:${fileNodeId}:CALLS_API:${matchedAPI.id}:${call.lineNumber}`;
          if (!edges.some(e => e.id === callEdgeId)) {
            edges.push({
              id: callEdgeId,
              source: fileNodeId,
              target: matchedAPI.id,
              relationship: 'CALLS_API',
              metadata: {
                endpoint: matchedAPI.endpoint,
                httpMethod: call.httpMethod,
                lineNumber: call.lineNumber,
                snippet: call.snippet
              }
            });
          }

          if (matchedAPI.serviceId !== sourceServiceId) {
            const edgeId = `edge:${sourceServiceId}:CALLS:${matchedAPI.serviceId}`;
            if (!edges.some(e => e.id === edgeId)) {
              edges.push({
                id: edgeId,
                source: sourceServiceId,
                target: matchedAPI.serviceId,
                relationship: 'CALLS',
                metadata: { endpoint: matchedAPI.endpoint, httpMethod: call.httpMethod }
              });
            }
          }
        }
      }

      // Link API Context-Bound Field Usages Strictly
      for (const fieldUsage of analysis.fieldUsages) {

        if (
          fieldUsage.isBoundToApi &&
          fieldUsage.targetEndpointCandidate
        ) {

          const matchedAPI =
            findMatchingAPI(
              fieldUsage.targetEndpointCandidate,
              fieldUsage.targetHttpMethod
            );

          if (!matchedAPI) {
            continue;
          }

          const targetFieldPath =
            fieldUsage.fieldPath ||
            fieldUsage.fieldName;

          const fieldNodeId =
            `${matchedAPI.id}#${targetFieldPath}`;

          const refId =
            `ref:${projectId}:${matchedAPI.id}:${file.relativePath}:${fieldUsage.lineNumber}:${targetFieldPath}`;

          const refRecord = {
            id: refId,
            projectId,
            serviceId: sourceServiceId,
            filePath: file.relativePath,
            lineNumber: fieldUsage.lineNumber,
            codeSnippet: fieldUsage.snippet,
            dependencyType: 'USES_FIELD',
            provenance: fieldUsage.provenance || 'DIRECT_CALL',
            targetApiId: matchedAPI.id,
            targetField: targetFieldPath
          };

          if (
            !allCodeReferences.some(
              r => r.id === refId
            )
          ) {

            allCodeReferences.push(refRecord);

            inMemStore.codeReferences.set(
              refId,
              refRecord
            );
          }

          if (
            !nodes.some(
              n => n.id === fieldNodeId
            )
          ) {

            nodes.push({
              id: fieldNodeId,
              label: `Field: ${targetFieldPath}`,
              type: 'FIELD',
              metadata: {
                apiId: matchedAPI.id,
                fieldName: targetFieldPath
              }
            });
          }

          const edgeId =
            `edge:${fileNodeId}:USES_FIELD:${fieldNodeId}`;

          if (
            !edges.some(
              e => e.id === edgeId
            )
          ) {

            edges.push({
              id: edgeId,
              source: fileNodeId,
              target: fieldNodeId,
              relationship: 'USES_FIELD',
              metadata: {
                lineNumber:
                  fieldUsage.lineNumber,
                snippet:
                  fieldUsage.snippet
              }
            });
          }
        }
      }
    }
  }

  return {
    architecture: scan.architecture,
    analysisCoverage: scan.analysisCoverage,
    nodes,
    edges,
    services: serviceList,
    apis: allAPIs,
    codeReferences: allCodeReferences
  };
}
