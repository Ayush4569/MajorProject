import { Router } from 'express';
import path from 'path';
import fs from 'fs';
import { scanRepository } from '../analyzer/scanner.js';
import { buildArchitectureGraph, ArchitectureGraph } from '../analyzer/graphBuilder.js';
import { inMemStore } from '../db/index.js';

export const projectsRouter = Router();

// Store active graphs in memory for instant queries
const activeGraphs = new Map<string, ArchitectureGraph>();

// POST /api/projects/scan
projectsRouter.post('/scan', (req, res) => {
  try {
    const { repoPath } = req.body;
    
    // Resolve absolute path or default sample path
    let targetPath = repoPath;
    if (!targetPath || targetPath === 'sample') {
      targetPath = path.resolve(process.cwd(), '../samples/payment-system');
    }

    if (!fs.existsSync(targetPath)) {
      return res.status(400).json({ error: `Directory not found at path: ${targetPath}` });
    }

    const projectId = `proj_${Date.now()}`;
    const projectName = path.basename(path.resolve(targetPath));

    // 1. Scan Repository
    const scanResult = scanRepository(targetPath);

    // 2. Build Graph
    const graph = buildArchitectureGraph(scanResult, projectId);
    activeGraphs.set(projectId, graph);

    const projectRecord = {
      id: projectId,
      name: projectName,
      path: targetPath,
      architectureType: graph.architecture.architectureType,
      architectureReasons: graph.architecture.reasons,
      servicesCount: graph.services.length,
      apisCount: graph.apis.length,
      referencesCount: graph.codeReferences.length,
      createdAt: new Date().toISOString()
    };

    inMemStore.projects.set(projectId, projectRecord);

    return res.status(201).json({
      success: true,
      project: projectRecord,
      architecture: graph.architecture,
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
projectsRouter.get('/', (req, res) => {
  const projects = Array.from(inMemStore.projects.values());
  res.json({ success: true, projects });
});

// GET /api/projects/:id
projectsRouter.get('/:id', (req, res) => {
  const projectId = req.params.id;
  const project = inMemStore.projects.get(projectId);
  if (!project) {
    return res.status(404).json({ error: 'Project not found' });
  }

  const graph = activeGraphs.get(projectId);
  const projectApis = graph 
    ? graph.apis 
    : Array.from(inMemStore.apis.values()).filter(a => a.id.startsWith(projectId) || a.serviceId?.startsWith(projectId));
  const projectServices = graph
    ? graph.services
    : Array.from(inMemStore.services.values()).filter(s => s.id.startsWith(projectId) || s.projectId === projectId);
  const projectRefs = graph
    ? graph.codeReferences
    : Array.from(inMemStore.codeReferences.values()).filter(r => r.projectId === projectId);

  res.json({
    success: true,
    project,
    services: projectServices,
    apis: projectApis,
    codeReferences: projectRefs
  });
});

// GET /api/projects/:id/apis
projectsRouter.get('/:id/apis', (req, res) => {
  const projectId = req.params.id;
  const graph = activeGraphs.get(projectId);
  const apis = graph
    ? graph.apis
    : Array.from(inMemStore.apis.values()).filter(a => a.id.startsWith(projectId) || a.serviceId?.startsWith(projectId));

  res.json({
    success: true,
    apis
  });
});

// GET /api/projects/:id/graph
projectsRouter.get('/:id/graph', (req, res) => {
  const projectId = req.params.id;
  const graph = activeGraphs.get(projectId);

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
