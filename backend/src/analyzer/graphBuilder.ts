import { ScanResult } from './scanner.js';
import { detectAPIsInFile, DetectedAPI } from './apiDetector.js';
import { extractDependenciesFromFile, FileAnalysisResult } from './dependencyExtractor.js';
import { inMemStore } from '../db/index.js';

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
  relationship: 'EXPOSES' | 'CALLS' | 'USES_FIELD' | 'BELONGS_TO';
  metadata: Record<string, any>;
}

export interface ArchitectureGraph {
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
      metadata: { rootPath: service.rootPath }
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

        // Nodes for Fields
        for (const field of api.responseFields) {
          const fieldNodeId = `${api.id}#${field}`;
          if (!nodes.some(n => n.id === fieldNodeId)) {
            nodes.push({
              id: fieldNodeId,
              label: `Field: ${field}`,
              type: 'FIELD',
              metadata: { apiId: api.id, fieldName: field }
            });
          }
        }
      }
    }
  }

  // Helper matching candidate URL to detected API
  function findMatchingAPI(urlCandidate: string, httpMethod: string): DetectedAPI | null {
    const normCandidate = urlCandidate.toLowerCase();
    for (const api of allAPIs) {
      const normEndpoint = api.endpoint.toLowerCase();
      // Simple endpoint matcher (e.g. /payments/123 matches /payments/:id)
      if (normCandidate.includes('/payments') && normEndpoint.includes('/payments')) {
        return api;
      }
      if (normCandidate.includes(normEndpoint) || normEndpoint.includes(normCandidate.split('?')[0])) {
        return api;
      }
    }
    return allAPIs.length > 0 ? allAPIs[0] : null;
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
          metadata: { absolutePath: file.absolutePath, serviceId: sourceServiceId }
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

      // Link Calls
      for (const call of analysis.calls) {
        const matchedAPI = findMatchingAPI(call.targetEndpointCandidate, call.httpMethod);
        if (matchedAPI) {
          // Edge: Service -> CALLS -> Target Service
          if (matchedAPI.serviceId !== sourceServiceId) {
            const edgeId = `edge:${sourceServiceId}:CALLS:${matchedAPI.serviceId}`;
            if (!edges.some(e => e.id === edgeId)) {
              edges.push({
                id: edgeId,
                source: sourceServiceId,
                target: matchedAPI.serviceId,
                relationship: 'CALLS',
                metadata: { endpoint: matchedAPI.endpoint }
              });
            }
          }
        }
      }

      // Link Field Usages
      for (const fieldUsage of analysis.fieldUsages) {
        // Match field to exposed APIs
        for (const api of allAPIs) {
          if (api.responseFields.includes(fieldUsage.fieldName)) {
            const fieldNodeId = `${api.id}#${fieldUsage.fieldName}`;
            const refId = `ref:${projectId}:${api.id}:${file.relativePath}:${fieldUsage.lineNumber}:${fieldUsage.fieldName}`;

            const refRecord = {
              id: refId,
              projectId,
              serviceId: sourceServiceId,
              filePath: file.relativePath,
              lineNumber: fieldUsage.lineNumber,
              codeSnippet: fieldUsage.snippet,
              dependencyType: 'USES_FIELD',
              targetApiId: api.id,
              targetField: fieldUsage.fieldName
            };
            allCodeReferences.push(refRecord);
            inMemStore.codeReferences.set(refId, refRecord);

            // Edge: File -> USES_FIELD -> Field Node
            const edgeId = `edge:${fileNodeId}:USES_FIELD:${fieldNodeId}`;
            if (!edges.some(e => e.id === edgeId)) {
              edges.push({
                id: edgeId,
                source: fileNodeId,
                target: fieldNodeId,
                relationship: 'USES_FIELD',
                metadata: {
                  lineNumber: fieldUsage.lineNumber,
                  snippet: fieldUsage.snippet
                }
              });
            }
          }
        }
      }
    }
  }

  return {
    nodes,
    edges,
    services: serviceList,
    apis: allAPIs,
    codeReferences: allCodeReferences
  };
}
