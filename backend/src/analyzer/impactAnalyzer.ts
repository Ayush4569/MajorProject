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

export interface CodeEvidence {
  serviceId: string;
  serviceName: string;

  filePath: string;
  lineNumber: number;

  snippet: string;

  dependencyType: string;

  description: string;

  isDirect: boolean;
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

  const affectedServicesSet =
    new Set<string>();

  const evidenceList: CodeEvidence[] = [];

  const dependencyPath:
    DependencyPathStep[] = [];

  // -------------------------------------------------------
  // Helper
  // -------------------------------------------------------

  function fieldMatches(
    referencedField?: string
  ): boolean {

    if (!targetField) {
      return true;
    }

    if (!referencedField) {
      return false;
    }

    // Exact:
    // user.name
    if (
      referencedField === targetField
    ) {
      return true;
    }

    // Nested:
    // user.name.first
    if (
      referencedField.startsWith(
        `${targetField}.`
      )
    ) {
      return true;
    }

    // Wildcard:
    //
    // user.*
    //
    // matches:
    // user.name
    // user.email
    // user.picture
    if (
      referencedField.endsWith('.*')
    ) {

      const wildcardBase =
        referencedField.slice(0, -2);

      return (
        targetField === wildcardBase ||
        targetField.startsWith(
          `${wildcardBase}.`
        )
      );
    }

    return false;
  }

  // -------------------------------------------------------
  // 1. Find direct API references
  // -------------------------------------------------------

  const references =
    graph.codeReferences.filter(
      ref => {

        if (
          ref.targetApiId !== apiId
        ) {
          return false;
        }

        if (
          changeType ===
          'ENDPOINT_REMOVED'
        ) {
          return true;
        }

        return fieldMatches(
          ref.targetField
        );
      }
    );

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

    evidenceList.push({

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
  // 4. API implementation file
  //
  // The detected API currently points to the route file.
  // That means the route itself must be considered directly
  // affected.
  // -------------------------------------------------------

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

      evidenceList.push({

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

        description:
          `API implementation may need modification because its response contract changed.`,

        isDirect: true
      });
    }
  }

  // -------------------------------------------------------
  // 5. IMPORTANT:
  //
  // Follow outgoing imports.
  //
  // route
  //   -> controller
  //      -> service
  //         -> repository/model
  //
  // This is the structural dependency chain we want.
  // -------------------------------------------------------

  const fileQueue =
    Array.from(
      directlyAffectedFilesSet
    );

  const visitedFiles =
    new Set<string>(
      directlyAffectedFilesSet
    );

  while (
    fileQueue.length > 0
  ) {

    const currentFileRel =
      fileQueue.shift()!;

    const currentFileNodeId =
      `file:${currentFileRel}`;

    // OUTGOING IMPORTS
    //
    // current file -> imported file
    const importedEdges =
      graph.edges.filter(
        edge =>
          edge.relationship ===
            'IMPORTS' &&
          edge.source ===
            currentFileNodeId
      );

    for (
      const edge of importedEdges
    ) {

      const importedFileRel =
        edge.target.replace(
          /^file:/,
          ''
        );

      if (
        visitedFiles.has(
          importedFileRel
        )
      ) {
        continue;
      }

      visitedFiles.add(
        importedFileRel
      );

      indirectlyAffectedFilesSet.add(
        importedFileRel
      );

      fileQueue.push(
        importedFileRel
      );

      const targetNode =
        graph.nodes.find(
          node =>
            node.id ===
            edge.target
        );

      const serviceId =
        targetNode?.metadata?.serviceId ||
        'app';

      const serviceName =
        serviceId
          .split(':')
          .pop() ||
        'app';

      affectedServicesSet.add(
        serviceName
      );

      evidenceList.push({

        serviceId,

        serviceName,

        filePath:
          importedFileRel,

        lineNumber:
          edge.metadata?.lineNumber ||
          1,

        snippet:
          edge.metadata?.snippet ||
          `imports ${importedFileRel}`,

        dependencyType:
          'IMPORTS',

        description:
          `Indirect impact: '${currentFileRel}' imports '${importedFileRel}'.`,

        isDirect: false
      });

      dependencyPath.push({

        step:
          stepCounter++,

        from:
          `File: ${currentFileRel}`,

        to:
          `Indirect File: ${importedFileRel}`,

        relationship:
          'IMPORTS',

        description:
          `${currentFileRel} depends on ${importedFileRel}.`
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