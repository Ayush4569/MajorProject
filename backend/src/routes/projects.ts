import { Router } from 'express';
import path from 'path';
import fs from 'fs';
import { scanRepository } from '../analyzer/scanner.js';
import { buildArchitectureGraph } from '../analyzer/graphBuilder.js';
import {
  activeGraphs,
  findProjectIdByPath,
  saveProjectAnalysis,
  listProjects,
  getProjectDetails,
  getProjectApis,
  getOrLoadGraph
} from '../db/repository.js';

export const projectsRouter = Router();

// POST /api/projects/scan
projectsRouter.post('/scan', async (req, res) => {
  try {
    const { repoPath } = req.body;

    let targetPath = repoPath;
    if (!targetPath || targetPath === 'sample') {
      targetPath = path.resolve(process.cwd(), '../samples/payment-system');
    }

    if (!fs.existsSync(targetPath)) {
      return res.status(400).json({ error: `Directory not found at path: ${targetPath}` });
    }

    const existingId = await findProjectIdByPath(targetPath);
    const projectId = existingId || `proj_${Date.now()}`;
    const projectName = path.basename(path.resolve(targetPath));

    const scanResult = scanRepository(targetPath);
    const graph = buildArchitectureGraph(scanResult, projectId);

    const projectRecord = {
      id: projectId,
      name: projectName,
      path: targetPath,
      architectureType: graph.architecture.architectureType,
      topology: graph.architecture.topology,
      architectureReasons: graph.architecture.reasons,
      detectedFrameworks: graph.architecture.detectedFrameworks || [],
      detectedLanguages: graph.architecture.detectedLanguages || [],
      analysisCoverage: graph.analysisCoverage,
      servicesCount: graph.services.length,
      apisCount: graph.apis.length,
      referencesCount: graph.codeReferences.length,
      createdAt: new Date().toISOString()
    };

    await saveProjectAnalysis(projectRecord, graph);

    return res.status(201).json({
      success: true,
      project: projectRecord,
      architecture: graph.architecture,
      analysisCoverage: graph.analysisCoverage,
      services: graph.services,
      apis: graph.apis,
      graph: {
        nodeCount: graph.nodes.length,
        edgeCount: graph.edges.length
      }
    });
  } catch (error: any) {
    console.error('Scan error:', error);
    return res.status(500).json({ error: error.message || 'Scan failed' });
  }
});

// GET /api/projects
projectsRouter.get('/', async (_req, res) => {
  const rows = await listProjects();
  res.json({ success: true, projects: rows });
});

// GET /api/projects/:id
projectsRouter.get('/:id', async (req, res) => {
  const details = await getProjectDetails(req.params.id);
  if (!details) {
    return res.status(404).json({ error: 'Project not found' });
  }

  const graph = await getOrLoadGraph(req.params.id);

  res.json({
    success: true,
    project: details.project,
    architecture: graph?.architecture || {
      architectureType: details.project.architectureType,
      topology: details.project.topology,
      reasons: details.project.architectureReasons || [],
      detectedFrameworks: details.project.detectedFrameworks || [],
      detectedLanguages: details.project.detectedLanguages || []
    },
    services: details.services,
    apis: details.apis,
    codeReferences: details.codeReferences
  });
});

// GET /api/projects/:id/apis
projectsRouter.get('/:id/apis', async (req, res) => {
  const projectApis = await getProjectApis(req.params.id);
  res.json({
    success: true,
    apis: projectApis
  });
});

// GET /api/projects/:id/graph
projectsRouter.get('/:id/graph', async (req, res) => {
  const graph = await getOrLoadGraph(req.params.id);
  if (!graph) {
    return res.status(404).json({ error: 'Graph not found for project' });
  }

  res.json({
    success: true,
    nodes: graph.nodes,
    edges: graph.edges
  });
});

export { activeGraphs };
