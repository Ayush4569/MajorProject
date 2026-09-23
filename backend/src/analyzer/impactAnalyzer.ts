import { ArchitectureGraph, GraphNode, GraphEdge } from './graphBuilder.js';
import { inMemStore } from '../db/index.js';

export interface ProposedChangePayload {
  projectId: string;
  apiId: string;
  changeType: 'FIELD_RENAMED' | 'FIELD_REMOVED' | 'ENDPOINT_REMOVED' | 'FIELD_TYPE_CHANGED';
  targetField?: string;
  newField?: string;
  newType?: string;
}

export interface CodeEvidence {
  serviceId: string;
  serviceName: string;
  filePath: string;
  lineNumber: number;
  snippet: string;
  dependencyType: string;
  description: string;
}

export interface DependencyPathStep {
  step: number;
  from: string;
  to: string;
  relationship: string;
  description: string;
}

export interface ImpactAnalysisResult {
  id: string;
  proposedChange: ProposedChangePayload & { apiEndpoint?: string; apiMethod?: string };
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  summary: string;
  affectedServices: string[];
  affectedFiles: string[];
  dependencyPath: DependencyPathStep[];
  evidence: CodeEvidence[];
  createdAt: string;
}

export function runImpactAnalysis(
  graph: ArchitectureGraph,
  changePayload: ProposedChangePayload
): ImpactAnalysisResult {
  const { apiId, changeType, targetField, newField } = changePayload;

  const targetApi = graph.apis.find(a => a.id === apiId);
  const apiEndpoint = targetApi ? `${targetApi.method} ${targetApi.endpoint}` : apiId;
  const targetServiceId = targetApi ? targetApi.serviceId : '';

  const affectedFilesSet = new Set<string>();
  const affectedServicesSet = new Set<string>();
  const evidenceList: CodeEvidence[] = [];
  const dependencyPath: DependencyPathStep[] = [];

  // BFS / DFS Traversal: Find code references matching API & target field
  const references = graph.codeReferences.filter(ref => {
    if (ref.targetApiId !== apiId) return false;
    if (changeType === 'ENDPOINT_REMOVED') return true;
    if (targetField && ref.targetField !== targetField) return false;
    return true;
  });

  // Step 1: Record API & Field Node
  dependencyPath.push({
    step: 1,
    from: `API: ${apiEndpoint}`,
    to: targetField ? `Field: ${targetField}` : `Endpoint: ${apiEndpoint}`,
    relationship: 'EXPOSES',
    description: `Proposed Change [${changeType}]: ${targetField || apiEndpoint} ${newField ? `-> ${newField}` : ''}`
  });

  let stepCounter = 2;

  // Step 2: Process code references
  for (const ref of references) {
    affectedFilesSet.add(ref.filePath);
    if (ref.serviceId) {
      affectedServicesSet.add(ref.serviceId.split(':').pop() || ref.serviceId);
    }

    const serviceName = ref.serviceId ? ref.serviceId.split(':').pop() || ref.serviceId : 'unknown-service';

    let desc = `File ${ref.filePath}:${ref.lineNumber} relies on ${ref.targetField || 'endpoint'}`;
    if (changeType === 'FIELD_RENAMED') {
      desc = `Field '${targetField}' renamed to '${newField}'. Reference at ${ref.filePath}:${ref.lineNumber} will break.`;
    } else if (changeType === 'FIELD_REMOVED') {
      desc = `Field '${targetField}' removed. Reference at ${ref.filePath}:${ref.lineNumber} will encounter undefined property.`;
    } else if (changeType === 'ENDPOINT_REMOVED') {
      desc = `Endpoint '${apiEndpoint}' removed. Call at ${ref.filePath}:${ref.lineNumber} will fail with 404.`;
    }

    evidenceList.push({
      serviceId: ref.serviceId || 'unknown',
      serviceName,
      filePath: ref.filePath,
      lineNumber: ref.lineNumber,
      snippet: ref.codeSnippet,
      dependencyType: ref.dependencyType,
      description: desc
    });

    dependencyPath.push({
      step: stepCounter++,
      from: `Field: ${ref.targetField || 'API'}`,
      to: `File: ${ref.filePath}:${ref.lineNumber}`,
      relationship: 'USES_FIELD',
      description: `Usage line ${ref.lineNumber}: ${ref.codeSnippet.trim()}`
    });
  }

  // Step 3: Traverse graph upstream for Indirectly Affected Services via CALLS edges
  const queue: string[] = Array.from(affectedServicesSet);
  const visitedServices = new Set<string>(affectedServicesSet);

  while (queue.length > 0) {
    const currentService = queue.shift()!;
    // Find services that call currentService
    const callingEdges = graph.edges.filter(
      e => e.relationship === 'CALLS' && (e.target.endsWith(currentService) || e.target === currentService)
    );

    for (const edge of callingEdges) {
      const callerService = edge.source.split(':').pop() || edge.source;
      if (!visitedServices.has(callerService)) {
        visitedServices.add(callerService);
        affectedServicesSet.add(callerService);
        queue.push(callerService);

        dependencyPath.push({
          step: stepCounter++,
          from: `Service: ${currentService}`,
          to: `Service: ${callerService}`,
          relationship: 'CALLS',
          description: `Upstream service ${callerService} depends on ${currentService}`
        });
      }
    }
  }

  // Determine Severity
  let severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' = 'LOW';

  if (changeType === 'ENDPOINT_REMOVED' || affectedFilesSet.size > 5) {
    severity = 'CRITICAL';
  } else if ((changeType === 'FIELD_RENAMED' || changeType === 'FIELD_REMOVED') && affectedFilesSet.size > 0) {
    severity = 'HIGH';
  } else if (changeType === 'FIELD_TYPE_CHANGED' && affectedFilesSet.size > 0) {
    severity = 'MEDIUM';
  } else {
    severity = 'LOW';
  }

  const affectedServices = Array.from(affectedServicesSet);
  const affectedFiles = Array.from(affectedFilesSet);

  const summary = `Changing ${targetField || 'API'} in ${apiEndpoint} affects ${affectedServices.length} service(s) and ${affectedFiles.length} file(s) across ${evidenceList.length} code reference(s).`;

  const reportId = `impact_${Date.now()}`;
  const result: ImpactAnalysisResult = {
    id: reportId,
    proposedChange: {
      ...changePayload,
      apiEndpoint,
      apiMethod: targetApi ? targetApi.method : 'GET'
    },
    severity,
    summary,
    affectedServices,
    affectedFiles,
    dependencyPath,
    evidence: evidenceList,
    createdAt: new Date().toISOString()
  };

  inMemStore.impactResults.set(reportId, result);

  return result;
}
