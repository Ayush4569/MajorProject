import { Router } from 'express';
import { runImpactAnalysis } from '../analyzer/impactAnalyzer.js';
import {
  getOrLoadGraph,
  saveImpactReport,
  listImpactReports,
  getImpactReportById
} from '../db/repository.js';

export const impactRouter = Router();

// POST /api/impact/analyze
impactRouter.post('/analyze', async (req, res) => {
  try {
    const { projectId, apiId, changeType, targetField, newField, newType } = req.body;

    if (!projectId || !apiId || !changeType) {
      return res.status(400).json({ error: 'Missing required parameters: projectId, apiId, changeType' });
    }

    const graph = await getOrLoadGraph(projectId);
    if (!graph) {
      return res.status(404).json({ error: `Graph not found for project ${projectId}. Please scan the repository first.` });
    }

    const payload = {
      projectId,
      apiId,
      changeType,
      targetField,
      newField,
      newType
    };

    const report = runImpactAnalysis(graph, payload);
    await saveImpactReport(payload, report);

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
impactRouter.get('/reports', async (_req, res) => {
  const reports = await listImpactReports();
  res.json({ success: true, reports });
});

// GET /api/impact/reports/:id
impactRouter.get('/reports/:id', async (req, res) => {
  const report = await getImpactReportById(req.params.id);
  if (!report) {
    return res.status(404).json({ error: 'Impact report not found' });
  }
  res.json({ success: true, report });
});
