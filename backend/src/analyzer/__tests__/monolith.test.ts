import { describe, it, expect } from 'vitest';
import { detectArchitecture } from '../architectureDetector.js';
import { runImpactAnalysis } from '../impactAnalyzer.js';
import { ArchitectureGraph } from '../graphBuilder.js';

describe('Monolithic Application Architecture & Impact Analysis', () => {
  it('should detect monolithic structure for single application repositories', () => {
    // Test detection on root project path
    const result = detectArchitecture(process.cwd());
    expect(result).toBeDefined();
    expect(result.architectureType).toBe('MONOLITH');
    expect(result.reasons.length).toBeGreaterThan(0);
  });

  it('should correctly propagate direct and indirect impact across monolithic tiers', () => {
    const mockGraph: ArchitectureGraph = {
      architecture: {
        architectureType: 'MONOLITH',
        confidence: 0.9,
        reasons: ['Single repo with routes, controllers, services'],
        monolithTiersDetected: ['routes', 'controllers', 'services']
      },
      nodes: [
        { id: 'app:root', label: 'Payment App', type: 'SERVICE', metadata: {} },
        { id: 'api_1', label: 'GET /api/payment', type: 'API', metadata: { endpoint: '/api/payment', method: 'GET' } },
        { id: 'file:src/routes/payment.ts', label: 'src/routes/payment.ts', type: 'FILE', metadata: { layerRole: 'ROUTE' } },
        { id: 'file:src/controllers/paymentController.ts', label: 'src/controllers/paymentController.ts', type: 'FILE', metadata: { layerRole: 'CONTROLLER' } },
        { id: 'file:src/services/paymentService.ts', label: 'src/services/paymentService.ts', type: 'FILE', metadata: { layerRole: 'SERVICE' } }
      ],
      edges: [
        { id: 'e1', source: 'file:src/routes/payment.ts', target: 'file:src/controllers/paymentController.ts', relationship: 'IMPORTS', metadata: {} },
        { id: 'e2', source: 'file:src/controllers/paymentController.ts', target: 'file:src/services/paymentService.ts', relationship: 'IMPORTS', metadata: {} }
      ],
      services: [{ id: 'app:root', name: 'Payment App' }],
      apis: [{
        id: 'api_1',
        serviceId: 'app:root',
        endpoint: '/api/payment',
        method: 'GET',
        responseFields: ['status', 'amount', 'transactionId'],
        filePath: 'src/routes/payment.ts',
        lineNumber: 12,
        snippet: 'router.get("/api/payment", getPaymentStatus)'
      }],
      codeReferences: [
        {
          id: 'ref1',
          projectId: 'proj_test',
          serviceId: 'app:root',
          filePath: 'src/services/paymentService.ts',
          lineNumber: 25,
          codeSnippet: 'return { status: payment.status };',
          dependencyType: 'USES_FIELD',
          targetApiId: 'api_1',
          targetField: 'status'
        }
      ]
    };

    const report = runImpactAnalysis(mockGraph, {
      projectId: 'proj_test',
      apiId: 'api_1',
      changeType: 'FIELD_RENAMED',
      targetField: 'status',
      newField: 'state'
    });

    expect(report.severity).toBe('HIGH');
    expect(report.directlyAffectedFiles).toContain('src/services/paymentService.ts');
    expect(report.indirectlyAffectedFiles).toContain('src/controllers/paymentController.ts');
    expect(report.indirectlyAffectedFiles).toContain('src/routes/payment.ts');
    expect(report.evidence.length).toBeGreaterThan(0);
  });
});
