import { desc, eq, inArray } from 'drizzle-orm';
import { db, isDbConnected, inMemStore } from './index.js';
import {
  projects,
  services,
  apis,
  dependencies,
  codeReferences,
  proposedChanges,
  impactResults
} from './schema.js';
import type { ArchitectureGraph, GraphNode, GraphEdge } from '../analyzer/graphBuilder.js';
import type { ProposedChangePayload, ImpactAnalysisResult } from '../analyzer/impactAnalyzer.js';

export const activeGraphs = new Map<string, ArchitectureGraph>();

export async function findProjectIdByPath(projectPath: string): Promise<string | null> {
  if (isDbConnected() && db) {
    try {
      const [existing] = await db
        .select({ id: projects.id })
        .from(projects)
        .where(eq(projects.path, projectPath));
      if (existing) return existing.id;
    } catch {
      // Fallback
    }
  }

  for (const [id, proj] of inMemStore.projects.entries()) {
    if (proj.path === projectPath) return id;
  }
  return null;
}

export async function saveProjectAnalysis(projectRecord: any, graph: ArchitectureGraph): Promise<void> {
  inMemStore.projects.set(projectRecord.id, projectRecord);
  activeGraphs.set(projectRecord.id, graph);

  if (!isDbConnected() || !db) return;

  try {
    // Delete previous children for this projectId so re-scanning updates cleanly without duplicate rows
    await db.delete(services).where(eq(services.projectId, projectRecord.id));
    await db.delete(dependencies).where(eq(dependencies.projectId, projectRecord.id));
    await db.delete(codeReferences).where(eq(codeReferences.projectId, projectRecord.id));

    await db
      .insert(projects)
      .values({
        id: projectRecord.id,
        name: projectRecord.name,
        path: projectRecord.path,
        isGitHub: Boolean(projectRecord.isGitHub),
        githubOwner: projectRecord.githubOwner || null,
        githubRepo: projectRecord.githubRepo || null,
        githubBranch: projectRecord.githubBranch || null,
        architectureType: projectRecord.architectureType || 'MONOLITH',
        topology: projectRecord.topology || 'MONOLITH',
        architectureReasons: projectRecord.architectureReasons || [],
        detectedFrameworks: projectRecord.detectedFrameworks || [],
        detectedLanguages: projectRecord.detectedLanguages || [],
        analysisCoverage: projectRecord.analysisCoverage || null,
        servicesCount: projectRecord.servicesCount || 0,
        apisCount: projectRecord.apisCount || 0,
        referencesCount: projectRecord.referencesCount || 0
      })
      .onConflictDoUpdate({
        target: projects.id,
        set: {
          name: projectRecord.name,
          isGitHub: Boolean(projectRecord.isGitHub),
          githubOwner: projectRecord.githubOwner || null,
          githubRepo: projectRecord.githubRepo || null,
          githubBranch: projectRecord.githubBranch || null,
          architectureType: projectRecord.architectureType || 'MONOLITH',
          topology: projectRecord.topology || 'MONOLITH',
          architectureReasons: projectRecord.architectureReasons || [],
          detectedFrameworks: projectRecord.detectedFrameworks || [],
          detectedLanguages: projectRecord.detectedLanguages || [],
          analysisCoverage: projectRecord.analysisCoverage || null,
          servicesCount: projectRecord.servicesCount || 0,
          apisCount: projectRecord.apisCount || 0,
          referencesCount: projectRecord.referencesCount || 0,
          updatedAt: new Date()
        }
      });

    if (graph.services.length > 0) {
      await db
        .insert(services)
        .values(
          graph.services.map((s: any) => ({
            id: s.id,
            projectId: projectRecord.id,
            name: s.name,
            rootPath: s.rootPath,
            type: s.type || 'express'
          }))
        )
        .onConflictDoNothing();
    }

    if (graph.apis.length > 0) {
      await db
        .insert(apis)
        .values(
          graph.apis.map((a: any) => ({
            id: a.id,
            serviceId: a.serviceId,
            endpoint: a.endpoint,
            method: a.method,
            reqSchema: {},
            resSchema: a.resSchema || {},
            responseFields: a.responseFields || [],
            responseType: a.responseType || 'json',
            framework: a.framework || 'express',
            contractSource: a.contractSource || 'AST_LITERAL',
            snippet: a.snippet || '',
            filePath: a.filePath,
            lineNumber: a.lineNumber || 1
          }))
        )
        .onConflictDoNothing();
    }

    // Store graph edges in dependencies table so ArchitectureGraph can be reconstructed after restart
    if (graph.edges.length > 0) {
      const edgeRows = graph.edges.map((e) => ({
        id: `${projectRecord.id}::${e.id}`,
        projectId: projectRecord.id,
        sourceServiceId: e.source,
        sourceFilePath: e.source,
        targetServiceId: e.target,
        targetApiId: e.relationship === 'CALLS_API' || e.relationship === 'EXPOSES' ? e.target : null,
        type: e.relationship,
        details: e.metadata || {}
      }));

      for (let i = 0; i < edgeRows.length; i += 200) {
        await db
          .insert(dependencies)
          .values(edgeRows.slice(i, i + 200))
          .onConflictDoNothing();
      }
    }

    if (graph.codeReferences.length > 0) {
      const refRows = graph.codeReferences.map((r: any) => ({
        id: r.id,
        projectId: projectRecord.id,
        serviceId: r.serviceId || null,
        filePath: r.filePath,
        lineNumber: r.lineNumber || 1,
        codeSnippet: r.codeSnippet || '',
        dependencyType: r.dependencyType || 'USES_FIELD',
        provenance: r.provenance || null,
        targetApiId: r.targetApiId || null,
        targetField: r.targetField || null
      }));

      for (let i = 0; i < refRows.length; i += 200) {
        await db
          .insert(codeReferences)
          .values(refRows.slice(i, i + 200))
          .onConflictDoNothing();
      }
    }
  } catch (err: any) {
    console.warn('⚠️ Failed to persist project analysis to PostgreSQL (in-memory active):', err.message || err);
  }
}

export async function listProjects(): Promise<any[]> {
  if (!isDbConnected() || !db) {
    return Array.from(inMemStore.projects.values());
  }

  try {
    const rows = await db.select().from(projects).orderBy(desc(projects.createdAt));
    return rows;
  } catch {
    return Array.from(inMemStore.projects.values());
  }
}

export async function getProjectDetails(projectId: string): Promise<{
  project: any;
  services: any[];
  apis: any[];
  codeReferences: any[];
} | null> {
  if (isDbConnected() && db) {
    try {
      const [proj] = await db.select().from(projects).where(eq(projects.id, projectId));
      if (proj) {
        const svcRows = await db.select().from(services).where(eq(services.projectId, projectId));
        const svcIds = svcRows.map((s) => s.id);
        const apiRows =
          svcIds.length > 0 ? await db.select().from(apis).where(inArray(apis.serviceId, svcIds)) : [];
        const refRows = await db.select().from(codeReferences).where(eq(codeReferences.projectId, projectId));
        return {
          project: proj,
          services: svcRows,
          apis: apiRows,
          codeReferences: refRows
        };
      }
    } catch {
      // Fallback to inMemStore below
    }
  }

  const memProj = inMemStore.projects.get(projectId);
  if (!memProj) return null;

  const graph = activeGraphs.get(projectId);
  return {
    project: memProj,
    services: graph
      ? graph.services
      : Array.from(inMemStore.services.values()).filter((s) => s.projectId === projectId),
    apis: graph
      ? graph.apis
      : Array.from(inMemStore.apis.values()).filter((a) => a.serviceId?.startsWith(projectId)),
    codeReferences: graph
      ? graph.codeReferences
      : Array.from(inMemStore.codeReferences.values()).filter((r) => r.projectId === projectId)
  };
}

export async function getProjectApis(projectId: string): Promise<any[]> {
  const cached = activeGraphs.get(projectId);
  if (cached) return cached.apis;

  if (isDbConnected() && db) {
    try {
      const svcRows = await db.select().from(services).where(eq(services.projectId, projectId));
      const svcIds = svcRows.map((s) => s.id);
      if (svcIds.length > 0) {
        return await db.select().from(apis).where(inArray(apis.serviceId, svcIds));
      }
    } catch {
      // Fallback
    }
  }

  return Array.from(inMemStore.apis.values()).filter((a) => a.serviceId?.startsWith(projectId));
}

export async function getOrLoadGraph(projectId: string): Promise<ArchitectureGraph | null> {
  const cached = activeGraphs.get(projectId);
  if (cached) return cached;

  if (!isDbConnected() || !db) return null;

  try {
    const details = await getProjectDetails(projectId);
    if (!details) return null;

    const depRows = await db.select().from(dependencies).where(eq(dependencies.projectId, projectId));

    const nodes: GraphNode[] = [];
    const nodeIds = new Set<string>();
    const addNode = (node: GraphNode) => {
      if (!nodeIds.has(node.id)) {
        nodeIds.add(node.id);
        nodes.push(node);
      }
    };

    for (const s of details.services) {
      addNode({
        id: s.id,
        label: s.name,
        type: 'SERVICE',
        metadata: { rootPath: s.rootPath, architectureType: details.project.architectureType }
      });
    }

    for (const a of details.apis) {
      addNode({
        id: a.id,
        label: `${a.method} ${a.endpoint}`,
        type: 'API',
        metadata: {
          endpoint: a.endpoint,
          method: a.method,
          responseFields: a.responseFields || [],
          resSchema: a.resSchema,
          filePath: a.filePath,
          lineNumber: a.lineNumber,
          snippet: a.snippet
        }
      });
      for (const f of a.responseFields || []) {
        addNode({
          id: `${a.id}#${f}`,
          label: `Field: ${f}`,
          type: 'FIELD',
          metadata: { apiId: a.id, fieldName: f }
        });
      }
    }

    const edges: GraphEdge[] = depRows.map((d) => {
      const src = d.sourceServiceId || d.sourceFilePath;
      const tgt = d.targetServiceId || d.targetApiId || '';
      if (src.startsWith('file:')) {
        addNode({
          id: src,
          label: src.replace(/^file:/, ''),
          type: 'FILE',
          metadata: { serviceId: details.services[0]?.id || 'app' }
        });
      }
      if (tgt.startsWith('file:')) {
        addNode({
          id: tgt,
          label: tgt.replace(/^file:/, ''),
          type: 'FILE',
          metadata: { serviceId: details.services[0]?.id || 'app' }
        });
      }
      return {
        id: d.id.replace(`${projectId}::`, ''),
        source: src,
        target: tgt,
        relationship: d.type as GraphEdge['relationship'],
        metadata: (d.details as Record<string, any>) || {}
      };
    });

    const reconstructed: ArchitectureGraph = {
      architecture: {
        architectureType: details.project.architectureType || 'MONOLITH',
        topology: details.project.topology,
        confidence: 0.9,
        reasons: details.project.architectureReasons || [],
        monolithTiersDetected: [],
        detectedFrameworks: details.project.detectedFrameworks || [],
        detectedLanguages: details.project.detectedLanguages || []
      },
      analysisCoverage: details.project.analysisCoverage || undefined,
      nodes,
      edges,
      services: details.services,
      apis: details.apis as any[],
      codeReferences: details.codeReferences
    };

    activeGraphs.set(projectId, reconstructed);
    return reconstructed;
  } catch (err: any) {
    console.warn('⚠️ Failed to reconstruct graph from PostgreSQL:', err.message || err);
    return null;
  }
}

export async function saveImpactReport(
  payload: ProposedChangePayload,
  report: ImpactAnalysisResult
): Promise<void> {
  inMemStore.impactResults.set(report.id, report);

  if (!isDbConnected() || !db) return;

  try {
    const changeId = `chg_${report.id}`;
    await db
      .insert(proposedChanges)
      .values({
        id: changeId,
        projectId: payload.projectId,
        apiId: payload.apiId,
        changeType: payload.changeType,
        targetField: payload.targetField || null,
        newField: payload.newField || null,
        newType: payload.newType || null
      })
      .onConflictDoNothing();

    await db
      .insert(impactResults)
      .values({
        id: report.id,
        proposedChangeId: changeId,
        projectId: payload.projectId,
        apiId: payload.apiId,
        architectureType: report.architectureType,
        severity: report.severity,
        summary: report.summary,
        proposedChange: report.proposedChange,
        affectedServices: report.affectedServices,
        affectedFiles: report.affectedFiles,
        directlyAffectedFiles: report.directlyAffectedFiles,
        indirectlyAffectedFiles: report.indirectlyAffectedFiles,
        uncertainFiles: report.uncertainFiles || [],
        confidenceBreakdown: (report as any).confidenceBreakdown || {},
        dependencyPath: report.dependencyPath,
        evidence: report.evidence
      })
      .onConflictDoNothing();
  } catch (err: any) {
    console.warn('⚠️ Failed to persist impact report to PostgreSQL:', err.message || err);
  }
}

export async function listImpactReports(): Promise<any[]> {
  if (!isDbConnected() || !db) {
    return Array.from(inMemStore.impactResults.values());
  }

  try {
    return await db.select().from(impactResults).orderBy(desc(impactResults.createdAt));
  } catch {
    return Array.from(inMemStore.impactResults.values());
  }
}

export async function getImpactReportById(reportId: string): Promise<any | null> {
  if (isDbConnected() && db) {
    try {
      const [row] = await db.select().from(impactResults).where(eq(impactResults.id, reportId));
      if (row) return row;
    } catch {
      // Fallback
    }
  }
  return inMemStore.impactResults.get(reportId) || null;
}

