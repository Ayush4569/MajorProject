import { Router } from 'express';
import {
  validateGitHubToken,
  getUserRepositories,
  getRepositoryBranches,
  fetchGitHubRepoWorkspace
} from '../services/githubService.js';
import { scanRepository } from '../analyzer/scanner.js';
import { buildArchitectureGraph } from '../analyzer/graphBuilder.js';
import { findProjectIdByPath, saveProjectAnalysis } from '../db/repository.js';

export const githubRouter = Router();

// Helper to extract token from Authorization header or body/query
function getAuthToken(req: any): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.substring(7);
  }
  return req.body?.token || req.query?.token || null;
}

// POST /api/github/connect
githubRouter.post('/connect', async (req, res) => {
  try {
    const token = getAuthToken(req);
    if (!token) {
      return res.status(400).json({ error: 'GitHub Personal Access Token is required' });
    }

    const user = await validateGitHubToken(token);
    return res.status(200).json({
      success: true,
      user
    });
  } catch (error: any) {
    console.error('GitHub connect error:', error);
    return res.status(401).json({ error: error.message || 'GitHub connection failed' });
  }
});

// GET /api/github/repos
githubRouter.get('/repos', async (req, res) => {
  try {
    const token = getAuthToken(req);
    if (!token) {
      return res.status(400).json({ error: 'GitHub token required' });
    }

    const repos = await getUserRepositories(token);
    return res.status(200).json({
      success: true,
      repos
    });
  } catch (error: any) {
    console.error('GitHub repos error:', error);
    return res.status(500).json({ error: error.message || 'Failed to fetch repositories' });
  }
});

// GET /api/github/branches
githubRouter.get('/branches', async (req, res) => {
  try {
    const token = getAuthToken(req);
    const owner = req.query.owner as string;
    const repo = req.query.repo as string;

    if (!token || !owner || !repo) {
      return res.status(400).json({ error: 'Missing required parameters: token, owner, repo' });
    }

    const branches = await getRepositoryBranches(token, owner, repo);
    return res.status(200).json({
      success: true,
      branches
    });
  } catch (error: any) {
    console.error('GitHub branches error:', error);
    return res.status(500).json({ error: error.message || 'Failed to fetch branches' });
  }
});

// POST /api/github/analyze
githubRouter.post('/analyze', async (req, res) => {
  try {
    const token = getAuthToken(req);
    const { owner, repo, branch = 'main' } = req.body;

    if (!token || !owner || !repo) {
      return res.status(400).json({ error: 'Missing required parameters: token, owner, repo' });
    }

    // 1. Fetch & Extract GitHub Repository to Temporary Analysis Workspace
    const targetPath = await fetchGitHubRepoWorkspace(token, owner, repo, branch);

    const existingId = await findProjectIdByPath(targetPath);
    const projectId = existingId || `proj_gh_${Date.now()}`;
    const projectName = `${owner}/${repo} (${branch})`;

    // 2. Scan Repository & Detect Architecture
    const scanResult = scanRepository(targetPath);

    // 3. Build Architecture Graph
    const graph = buildArchitectureGraph(scanResult, projectId);

    const projectRecord = {
      id: projectId,
      name: projectName,
      path: targetPath,
      isGitHub: true,
      githubOwner: owner,
      githubRepo: repo,
      githubBranch: branch,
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
    console.error('GitHub analysis error:', error);
    return res.status(500).json({ error: error.message || 'GitHub repository analysis failed' });
  }
});
