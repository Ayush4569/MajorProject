import { Router } from 'express';
import { runImpactAnalysis } from '../analyzer/impactAnalyzer.js';
import { activeGraphs } from './projects.js';
import { inMemStore } from '../db/index.js';

export const impactRouter = Router();

// POST /api/impact/analyze
impactRouter.post('/analyze', (req, res) => {
  try {
    const { projectId, apiId, changeType, targetField, newField, newType } = req.body;

    if (!projectId || !apiId || !changeType) {
      return res.status(400).json({ error: 'Missing required parameters: projectId, apiId, changeType' });
    }

    const graph = activeGraphs.get(projectId);
    if (!graph) {
      return res.status(404).json({ error: `Graph not found for project ${projectId}. Please scan the repository first.` });
    }

    const report = runImpactAnalysis(graph, {
      projectId,
      apiId,
      changeType,
      targetField,
      newField,
      newType
    });

    return res.status(200).json({
      success: true,
      report
    });
  } catch (error: any) {
    console.error('Impact analysis error:', error);
    return res.status(500).json({ error: error.message || 'Impact analysis failed' });
  }
});

// GET /api/impact/reports
impactRouter.get('/reports', (req, res) => {
  const reports = Array.from(inMemStore.impactResults.values());
  res.json({ success: true, reports });
});

// GET /api/impact/reports/:id
impactRouter.get('/reports/:id', (req, res) => {
  const reportId = req.params.id;
  const report = inMemStore.impactResults.get(reportId);
  if (!report) {
    return res.status(404).json({ error: 'Impact report not found' });
  }
  res.json({ success: true, report });
});
