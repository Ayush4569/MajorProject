import { ScanResult } from './scanner.js';
import { detectAPIsInFile, DetectedAPI } from './apiDetector.js';
import { extractDependenciesFromFile, FileAnalysisResult } from './dependencyExtractor.js';
import { inMemStore } from '../db/index.js';
import path from 'path';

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
    confidence: number;
    reasons: string[];
    monolithTiersDetected: string[];
  };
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

  // 1. Detect APIs per Service
  for (const service of scan.services) {
    const serviceId = `${projectId}:${service.name}`;
    for (const file of service.files) {
      const detected = detectAPIsInFile(file.absolutePath, serviceId);
      for (const api of detected) {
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

        const endpoint =
          normalize(api.endpoint);

        return (
          candidate === endpoint ||
          candidate.endsWith(endpoint) ||
          endpoint.endsWith(candidate)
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

  // 2. Extract Dependencies & Field Usages per File
  for (const service of scan.services) {
    const sourceServiceId = `${projectId}:${service.name}`;

    for (const file of service.files) {
      const analysis: FileAnalysisResult = extractDependenciesFromFile(file.absolutePath, sourceServiceId);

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

      // Link Internal File Imports
      if (analysis.imports) {
        for (const imp of analysis.imports) {
          if (imp.importedPath.startsWith('.')) {
            const dir = path.dirname(file.relativePath);
            const resolvedRel = path.normalize(path.join(dir, imp.importedPath)).replace(/\\/g, '/');

            let targetFileRel: string | null = null;
            for (const ext of ['', '.ts', '.js', '.tsx', '.jsx', '/index.ts', '/index.js']) {
              const candidate = resolvedRel + ext;
              if (allFilesMap.has(candidate)) {
                targetFileRel = candidate;
                break;
              }
            }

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
    nodes,
    edges,
    services: serviceList,
    apis: allAPIs,
    codeReferences: allCodeReferences
  };
}
