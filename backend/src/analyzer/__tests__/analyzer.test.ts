import { describe, it, expect, beforeAll } from 'vitest';
import path from 'path';
import { scanRepository } from '../scanner.js';
import { buildArchitectureGraph } from '../graphBuilder.js';
import { runImpactAnalysis } from '../impactAnalyzer.js';

describe('API Impact Analyzer Core Pipeline', () => {
  const samplePath = path.resolve(process.cwd(), '../samples/payment-system');
  let graph: ReturnType<typeof buildArchitectureGraph>;

  beforeAll(() => {
    const scan = scanRepository(samplePath);
    graph = buildArchitectureGraph(scan, 'test_project');
  });

  it('should detect services in sample monorepo', () => {
    expect(graph.services.length).toBeGreaterThanOrEqual(3);
    const serviceNames = graph.services.map(s => s.name);
    expect(serviceNames).toContain('payment-service');
    expect(serviceNames).toContain('order-service');
    expect(serviceNames).toContain('analytics-service');
  });

  it('should detect Express routes and response fields', () => {
    expect(graph.apis.length).toBeGreaterThan(0);
    const paymentApi = graph.apis.find(a => a.endpoint === '/payments/:id' && a.method === 'GET');
    expect(paymentApi).toBeDefined();
    expect(paymentApi?.responseFields).toContain('status');
    expect(paymentApi?.responseFields).toContain('amount');
  });

  it('should extract field usages (payment.status) and code references', () => {
    expect(graph.codeReferences.length).toBeGreaterThan(0);
    const statusRefs = graph.codeReferences.filter(r => r.targetField === 'status');
    expect(statusRefs.length).toBeGreaterThanOrEqual(2);
  });

  it('should calculate impact when field status is renamed to state', () => {
    const paymentApi = graph.apis.find(a => a.endpoint === '/payments/:id' && a.method === 'GET');
    expect(paymentApi).toBeDefined();

    const report = runImpactAnalysis(graph, {
      projectId: 'test_project',
      apiId: paymentApi!.id,
      changeType: 'FIELD_RENAMED',
      targetField: 'status',
      newField: 'state'
    });

    expect(report.severity).toBe('HIGH');
    expect(report.affectedServices.length).toBeGreaterThanOrEqual(2);
    expect(report.affectedFiles.length).toBeGreaterThanOrEqual(2);
    expect(report.evidence.length).toBeGreaterThanOrEqual(2);
    expect(report.dependencyPath.length).toBeGreaterThan(0);
  });

  it('should calculate CRITICAL risk when API endpoint is removed', () => {
    const paymentApi = graph.apis.find(a => a.endpoint === '/payments/:id' && a.method === 'GET');

    const report = runImpactAnalysis(graph, {
      projectId: 'test_project',
      apiId: paymentApi!.id,
      changeType: 'ENDPOINT_REMOVED'
    });

    expect(report.severity).toBe('CRITICAL');
  });
});
