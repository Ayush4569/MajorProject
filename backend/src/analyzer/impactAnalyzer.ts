import {
  ArchitectureGraph,
  GraphNode,
  GraphEdge
} from './graphBuilder.js';

import { inMemStore } from '../db/index.js';

export interface ProposedChangePayload {
  projectId: string;

  apiId: string;

  changeType:
    | 'FIELD_RENAMED'
    | 'FIELD_REMOVED'
    | 'ENDPOINT_REMOVED'
    | 'FIELD_TYPE_CHANGED';

  targetField?: string;
  newField?: string;
  newType?: string;
}

export type ImpactConfidence = 'CONFIRMED' | 'PROBABLE' | 'UNCERTAIN';

export interface CodeEvidence {
  serviceId: string;
  serviceName: string;

  filePath: string;
  lineNumber: number;

  snippet: string;

  dependencyType: string;

  provenance?: string;

  confidence: ImpactConfidence;

  confidenceReason: string;

  description: string;

  isDirect: boolean;

  isUncertain?: boolean;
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

  architectureType:
    | 'MONOLITH'
    | 'MICROSERVICES';

  proposedChange:
    ProposedChangePayload & {
      apiEndpoint?: string;
      apiMethod?: string;
    };

  severity:
    | 'CRITICAL'
    | 'HIGH'
    | 'MEDIUM'
    | 'LOW';

  summary: string;

  affectedServices: string[];

  affectedFiles: string[];

  directlyAffectedFiles: string[];

  indirectlyAffectedFiles: string[];

  uncertainFiles?: string[];

  confidenceBreakdown: {
    confirmed: number;
    probable: number;
    uncertain: number;
  };

  dependencyPath: DependencyPathStep[];

  evidence: CodeEvidence[];

  createdAt: string;
}

export function runImpactAnalysis(
  graph: ArchitectureGraph,
  changePayload: ProposedChangePayload
): ImpactAnalysisResult {

  const {
    apiId,
    changeType,
    targetField,
    newField
  } = changePayload;

  const targetApi =
    graph.apis.find(
      api => api.id === apiId
    );

  const apiEndpoint =
    targetApi
      ? `${targetApi.method} ${targetApi.endpoint}`
      : apiId;

  const architectureType =
    graph.architecture?.architectureType ||
    'MONOLITH';

  const directlyAffectedFilesSet =
    new Set<string>();

  const indirectlyAffectedFilesSet =
    new Set<string>();

  const uncertainFilesSet =
    new Set<string>();

  const affectedServicesSet =
    new Set<string>();

  const evidenceList: CodeEvidence[] = [];
  const seenEvidence = new Set<string>();

  function pushEvidence(item: CodeEvidence) {
    const key = `${item.filePath}::${item.lineNumber}::${item.dependencyType}::${item.description}`;
    if (!seenEvidence.has(key)) {
      seenEvidence.add(key);
      evidenceList.push(item);
    }
  }

  const dependencyPath:
    DependencyPathStep[] = [];

  // -------------------------------------------------------
  // Helper: distinguish confirmed vs uncertain (wildcard) field matches
  // -------------------------------------------------------

  function classifyFieldMatch(
    referencedField?: string
  ): 'confirmed' | 'uncertain' | 'none' {

    if (!targetField) {
      return 'confirmed';
    }

    if (!referencedField) {
      return 'none';
    }

    const norm = (f: string) => f.replace(/\[\]/g, '').replace(/\[\d+\]/g, '');
    const normTarget = norm(targetField);
    const normRef = norm(referencedField);

    // Exact: user.name or items[].name
    if (
      referencedField === targetField ||
      normRef === normTarget
    ) {
      return 'confirmed';
    }

    // Nested: user.name.first
    if (
      referencedField.startsWith(`${targetField}.`) ||
      normRef.startsWith(`${normTarget}.`)
    ) {
      return 'confirmed';
    }

    // Wildcard / Spread forwarding: user.*
    // Treated as uncertain/manual-verification unless specific fields are traced
    if (referencedField.endsWith('.*')) {
      const wildcardBase = norm(referencedField.slice(0, -2));
      if (
        normTarget === wildcardBase ||
        normTarget.startsWith(`${wildcardBase}.`)
      ) {
        return 'uncertain';
      }
    }

    return 'none';
  }

  // -------------------------------------------------------
  // 1. Find direct API references (confirmed vs uncertain)
  // -------------------------------------------------------

  const confirmedReferences: typeof graph.codeReferences = [];
  const uncertainReferences: typeof graph.codeReferences = [];

  for (const ref of graph.codeReferences) {
    if (ref.targetApiId !== apiId) continue;

    if (changeType === 'ENDPOINT_REMOVED') {
      confirmedReferences.push(ref);
      continue;
    }

    const matchKind = classifyFieldMatch(ref.targetField);
    if (matchKind === 'confirmed') {
      confirmedReferences.push(ref);
    } else if (matchKind === 'uncertain') {
      uncertainReferences.push(ref);
    }
  }

  const references = confirmedReferences;

  // -------------------------------------------------------
  // 1b. Direct API callers via CALLS_API edges (catches
  //     ENDPOINT_REMOVED callers without field usages)
  // -------------------------------------------------------

  const callApiEdges = graph.edges.filter(
    edge => edge.relationship === 'CALLS_API' && edge.target === apiId
  );

  for (const edge of callApiEdges) {
    const callerFileRel = edge.source.replace(/^file:/, '');
    const callerNode = graph.nodes.find(n => n.id === edge.source);
    const serviceId = callerNode?.metadata?.serviceId || 'app';
    const serviceName = serviceId.split(':').pop() || serviceId;

    if (changeType === 'ENDPOINT_REMOVED') {
      directlyAffectedFilesSet.add(callerFileRel);
      affectedServicesSet.add(serviceName);

      const alreadyHasRef = references.some(r => r.filePath === callerFileRel);
      if (!alreadyHasRef) {
        pushEvidence({
          serviceId,
          serviceName,
          filePath: callerFileRel,
          lineNumber: edge.metadata?.lineNumber || 1,
          snippet: edge.metadata?.snippet || `calls ${apiEndpoint}`,
          dependencyType: 'CALLS_API',
          confidence: 'CONFIRMED',
          confidenceReason: 'Direct HTTP call site matched to removed endpoint.',
          description: `Endpoint '${apiEndpoint}' is removed. This API call will fail.`,
          isDirect: true
        });
      }
    }
  }

  // -------------------------------------------------------
  // 2. Proposed change
  // -------------------------------------------------------

  dependencyPath.push({
    step: 1,

    from:
      `API: ${apiEndpoint}`,

    to:
      targetField
        ? `Field: ${targetField}`
        : `Endpoint: ${apiEndpoint}`,

    relationship:
      'EXPOSES',

    description:
      `Proposed Change [${changeType}]: ${
        targetField || apiEndpoint
      } ${
        newField
          ? `-> ${newField}`
          : ''
      }`
  });

  let stepCounter = 2;

  // -------------------------------------------------------
  // 3. Direct field consumers
  // -------------------------------------------------------

  for (const ref of references) {

    directlyAffectedFilesSet.add(
      ref.filePath
    );

    if (ref.serviceId) {

      affectedServicesSet.add(
        ref.serviceId
          .split(':')
          .pop() ||
        ref.serviceId
      );
    }

    const serviceName =
      ref.serviceId
        ? (
            ref.serviceId
              .split(':')
              .pop() ||
            ref.serviceId
          )
        : 'app';

    let description =
      `File ${ref.filePath}:${ref.lineNumber} relies directly on '${ref.targetField || apiEndpoint}'`;

    if (
      changeType ===
      'FIELD_RENAMED'
    ) {

      description =
        `Field '${targetField}' is renamed to '${newField}'. This reference depends on the old field.`;

    }
    else if (
      changeType ===
      'FIELD_REMOVED'
    ) {

      description =
        `Field '${targetField}' is removed. This reference consumes that response data.`;

    }
    else if (
      changeType ===
      'FIELD_TYPE_CHANGED'
    ) {

      description =
        `Field '${targetField}' changes type. This reference consumes the affected response data.`;

    }
    else if (
      changeType ===
      'ENDPOINT_REMOVED'
    ) {

      description =
        `Endpoint '${apiEndpoint}' is removed. This API dependency will fail.`;
    }

    const prov = ref.provenance || 'DIRECT_CALL';
    const refConfidence: ImpactConfidence =
      prov === 'DIRECT_CALL' || prov === 'TYPE_ANCHOR' ? 'CONFIRMED' : 'PROBABLE';
    const refReason =
      prov === 'TYPE_ANCHOR'
        ? 'Proven via TypeScript domain type anchor and field access.'
        : prov === 'DIRECT_CALL'
          ? 'Direct API call and field access in the same module.'
          : `Traced via cross-file ${prov.toLowerCase().replace('_', ' ')} dataflow.`;

    pushEvidence({
      serviceId:
        ref.serviceId ||
        'app',

      serviceName,

      filePath:
        ref.filePath,

      lineNumber:
        ref.lineNumber,

      snippet:
        ref.codeSnippet,

      dependencyType:
        ref.dependencyType,

      provenance: prov,

      confidence: refConfidence,

      confidenceReason: refReason,

      description,

      isDirect: true
    });

    dependencyPath.push({

      step:
        stepCounter++,

      from:
        `Field: ${
          ref.targetField ||
          'API'
        }`,

      to:
        `Direct File: ${
          ref.filePath
        }:${ref.lineNumber}`,

      relationship:
        ref.dependencyType,

      description:
        `Direct usage at line ${
          ref.lineNumber
        }: ${
          ref.codeSnippet.trim()
        }`
    });
  }

  // -------------------------------------------------------
  // 3b. Uncertain / Wildcard forwarding references (e.g. ...data.user)
  // -------------------------------------------------------

  for (const ref of uncertainReferences) {
    if (directlyAffectedFilesSet.has(ref.filePath)) continue;
    uncertainFilesSet.add(ref.filePath);

    const serviceName = ref.serviceId
      ? ref.serviceId.split(':').pop() || ref.serviceId
      : 'app';

    pushEvidence({
      serviceId: ref.serviceId || 'app',
      serviceName,
      filePath: ref.filePath,
      lineNumber: ref.lineNumber,
      snippet: ref.codeSnippet,
      dependencyType: 'WILDCARD_FORWARDING',
      provenance: ref.provenance,
      confidence: 'UNCERTAIN',
      confidenceReason: 'Object spread or wildcard forwarding; downstream field reads not statically proven.',
      description: `Uncertain impact: forwards/spreads '${ref.targetField}' — manual verification recommended if downstream consumers are dynamic.`,
      isDirect: false,
      isUncertain: true
    });
  }

  // -------------------------------------------------------
  // 4. API implementation file
  //
  // Record the API route implementation as evidence, and only add it to
  // directlyAffectedFilesSet when ENDPOINT_REMOVED (or for outgoing controller
  // checks) without fanning out into unrelated shared middleware.
  // -------------------------------------------------------

  const consumerDirectFiles = Array.from(directlyAffectedFilesSet);

  if (targetApi) {

    const implementationNode =
      graph.nodes.find(
        node =>
          node.type === 'FILE' &&
          node.metadata?.absolutePath ===
            targetApi.filePath
      );

    if (implementationNode) {

      const relativePath =
        implementationNode.id
          .replace(/^file:/, '');

      directlyAffectedFilesSet.add(
        relativePath
      );

      dependencyPath.push({

        step:
          stepCounter++,

        from:
          `API: ${apiEndpoint}`,

        to:
          `Implementation: ${relativePath}`,

        relationship:
          'EXPOSES',

        description:
          `The API route defines or exposes the changed API contract.`
      });

      pushEvidence({

        serviceId:
          targetApi.serviceId,

        serviceName:
          targetApi.serviceId
            .split(':')
            .pop() ||
          'app',

        filePath:
          relativePath,

        lineNumber:
          targetApi.lineNumber,

        snippet:
          targetApi.snippet,

        dependencyType:
          'API_IMPLEMENTATION',

        confidence: 'CONFIRMED',

        confidenceReason: 'Source file defining the modified API endpoint.',

        description:
          `API implementation may need modification because its response contract changed.`,

        isDirect: true
      });
    }
  }

  // -------------------------------------------------------
  // 5. Scoped import traversal
  //
  //    Traverse INCOMING IMPORTS starting ONLY from confirmed consumer
  //    files (e.g. paymentService.ts -> paymentController.ts -> payment.ts).
  //    Do NOT fan out from the API route's shared middleware into unrelated routes.
  // -------------------------------------------------------

  const fileQueue = Array.from(consumerDirectFiles);
  const visitedFiles = new Set<string>(directlyAffectedFilesSet);

  while (fileQueue.length > 0) {
    const currentFileRel = fileQueue.shift()!;
    const currentFileNodeId = `file:${currentFileRel}`;

    const incomingEdges = graph.edges.filter(
      edge => edge.relationship === 'IMPORTS' && edge.target === currentFileNodeId
    );

    for (const edge of incomingEdges) {
      const neighborFileRel = edge.source.replace(/^file:/, '');

      if (visitedFiles.has(neighborFileRel)) {
        continue;
      }

      visitedFiles.add(neighborFileRel);
      indirectlyAffectedFilesSet.add(neighborFileRel);
      fileQueue.push(neighborFileRel);

      const neighborNode = graph.nodes.find(node => node.id === edge.source);
      const serviceId = neighborNode?.metadata?.serviceId || 'app';
      const serviceName = serviceId.split(':').pop() || 'app';

      affectedServicesSet.add(serviceName);

      pushEvidence({
        serviceId,
        serviceName,
        filePath: neighborFileRel,
        lineNumber: edge.metadata?.lineNumber || 1,
        snippet: edge.metadata?.snippet || `imports ${currentFileRel}`,
        dependencyType: 'IMPORTS',
        confidence: 'PROBABLE',
        confidenceReason: `Module imports '${currentFileRel}' which consumes the affected field.`,
        description: `Indirect impact: '${neighborFileRel}' imports '${currentFileRel}'.`,
        isDirect: false
      });

      dependencyPath.push({
        step: stepCounter++,
        from: `File: ${currentFileRel}`,
        to: `Indirect File: ${neighborFileRel}`,
        relationship: 'IMPORTS',
        description: `${neighborFileRel} imports ${currentFileRel}.`
      });
    }
  }

  // -------------------------------------------------------
  // 6. Microservice caller traversal
  // -------------------------------------------------------

  const serviceQueue =
    Array.from(
      affectedServicesSet
    );

  const visitedServices =
    new Set<string>(
      affectedServicesSet
    );

  while (
    serviceQueue.length > 0
  ) {

    const currentService =
      serviceQueue.shift()!;

    const callingEdges =
      graph.edges.filter(
        edge =>
          edge.relationship ===
            'CALLS' &&
          (
            edge.target.endsWith(
              currentService
            ) ||
            edge.target ===
              currentService
          )
      );

    for (
      const edge of callingEdges
    ) {

      const callerService =
        edge.source
          .split(':')
          .pop() ||
        edge.source;

      if (
        visitedServices.has(
          callerService
        )
      ) {
        continue;
      }

      visitedServices.add(
        callerService
      );

      affectedServicesSet.add(
        callerService
      );

      serviceQueue.push(
        callerService
      );

      dependencyPath.push({

        step:
          stepCounter++,

        from:
          `Service: ${currentService}`,

        to:
          `Service: ${callerService}`,

        relationship:
          'CALLS',

        description:
          `Service '${callerService}' depends on service '${currentService}'.`
      });
    }
  }

  // -------------------------------------------------------
  // 7. Results
  // -------------------------------------------------------

  const directlyAffectedFiles =
    Array.from(
      directlyAffectedFilesSet
    );

  const indirectlyAffectedFiles =
    Array.from(
      indirectlyAffectedFilesSet
    );

  const uncertainFiles =
    Array.from(
      uncertainFilesSet
    );

  const allAffectedFiles =
    Array.from(
      new Set([
        ...directlyAffectedFiles,
        ...indirectlyAffectedFiles
      ])
    );

  const affectedServices =
    Array.from(
      affectedServicesSet
    );

  // -------------------------------------------------------
  // 8. Severity
  // -------------------------------------------------------

  let severity:
    | 'CRITICAL'
    | 'HIGH'
    | 'MEDIUM'
    | 'LOW' =
      'LOW';

  if (
    changeType ===
      'ENDPOINT_REMOVED' ||
    allAffectedFiles.length > 5
  ) {

    severity = 'CRITICAL';

  }
  else if (
    (
      changeType ===
        'FIELD_RENAMED' ||
      changeType ===
        'FIELD_REMOVED'
    ) &&
    allAffectedFiles.length > 0
  ) {

    severity = 'HIGH';

  }
  else if (
    changeType ===
      'FIELD_TYPE_CHANGED' &&
    allAffectedFiles.length > 0
  ) {

    severity = 'MEDIUM';
  }

  const summary =
    `Changing ${
      targetField ||
      'API'
    } in ${
      apiEndpoint
    } directly affects ${
      directlyAffectedFiles.length
    } file(s) and indirectly impacts ${
      indirectlyAffectedFiles.length
    } file(s) across ${
      affectedServices.length
    } service(s).`;

  const reportId =
    `impact_${Date.now()}`;

  const confidenceBreakdown = {
    confirmed: evidenceList.filter(e => e.confidence === 'CONFIRMED').length,
    probable: evidenceList.filter(e => e.confidence === 'PROBABLE').length,
    uncertain: evidenceList.filter(e => e.confidence === 'UNCERTAIN').length
  };

  const result:
    ImpactAnalysisResult = {

    id:
      reportId,

    architectureType,

    proposedChange: {
      ...changePayload,

      apiEndpoint,

      apiMethod:
        targetApi
          ? targetApi.method
          : 'GET'
    },

    severity,

    summary,

    affectedServices,

    affectedFiles:
      allAffectedFiles,

    directlyAffectedFiles,

    indirectlyAffectedFiles,

    uncertainFiles,

    confidenceBreakdown,

    dependencyPath,

    evidence:
      evidenceList,

    createdAt:
      new Date().toISOString()
  };

  inMemStore.impactResults.set(
    reportId,
    result
  );

  return result;
}