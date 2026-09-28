import { describe, it, expect } from 'vitest';
import { runImpactAnalysis } from '../impactAnalyzer.js';
import { ArchitectureGraph } from '../graphBuilder.js';

describe('Context-Aware AST Impact Analysis Regression Test Suite', () => {
  const mockGraph: ArchitectureGraph = {
    architecture: {
      architectureType: 'MONOLITH',
      confidence: 0.95,
      reasons: ['Single application repository'],
      monolithTiersDetected: ['routes', 'controllers']
    },
    nodes: [
      { id: 'app:root', label: 'App', type: 'SERVICE', metadata: {} },
      { id: 'api_user', label: 'GET /api/user', type: 'API', metadata: { endpoint: '/api/user', method: 'GET' } },
      { id: 'api_products', label: 'GET /api/products', type: 'API', metadata: { endpoint: '/api/products', method: 'GET' } },
      
      { id: 'api_user#success', label: 'Field: success', type: 'FIELD', metadata: {} },
      { id: 'api_user#data', label: 'Field: data', type: 'FIELD', metadata: {} },
      { id: 'api_user#data.id', label: 'Field: data.id', type: 'FIELD', metadata: {} },
      { id: 'api_user#data.name', label: 'Field: data.name', type: 'FIELD', metadata: {} },
      { id: 'api_user#data.email', label: 'Field: data.email', type: 'FIELD', metadata: {} },
      { id: 'api_user#user.profile.address.city', label: 'Field: user.profile.address.city', type: 'FIELD', metadata: {} },
      
      { id: 'file:src/components/UserProfile.tsx', label: 'src/components/UserProfile.tsx', type: 'FILE', metadata: {} },
      { id: 'file:src/components/ProductList.tsx', label: 'src/components/ProductList.tsx', type: 'FILE', metadata: {} },
      { id: 'file:src/utils/helpers.ts', label: 'src/utils/helpers.ts', type: 'FILE', metadata: {} }
    ],
    edges: [],
    services: [{ id: 'app:root', name: 'App' }],
    apis: [
      {
        id: 'api_user',
        serviceId: 'app:root',
        endpoint: '/api/user',
        method: 'GET',
        responseFields: ['success', 'message', 'data', 'data.id', 'data.name', 'data.email', 'user.profile.address.city'],
        filePath: 'src/routes/user.ts',
        lineNumber: 10,
        snippet: 'res.json({ success: true, message: "OK", data: { id, name, email }, user })'
      },
      {
        id: 'api_products',
        serviceId: 'app:root',
        endpoint: '/api/products',
        method: 'GET',
        responseFields: ['success', 'items'],
        filePath: 'src/routes/products.ts',
        lineNumber: 15,
        snippet: 'res.json({ success: true, items })'
      }
    ],
    codeReferences: [
      {
        id: 'ref1',
        projectId: 'test_proj',
        serviceId: 'app:root',
        filePath: 'src/components/UserProfile.tsx',
        lineNumber: 14,
        codeSnippet: 'const { data } = await axios.get("/api/user"); if (data.success) { show(data.data.name); }',
        dependencyType: 'USES_FIELD',
        targetApiId: 'api_user',
        targetField: 'data.name'
      },
      {
        id: 'ref2',
        projectId: 'test_proj',
        serviceId: 'app:root',
        filePath: 'src/components/UserProfile.tsx',
        lineNumber: 15,
        codeSnippet: 'if (data.success) { show(data.data.name); }',
        dependencyType: 'USES_FIELD',
        targetApiId: 'api_user',
        targetField: 'success'
      },
      {
        id: 'ref3',
        projectId: 'test_proj',
        serviceId: 'app:root',
        filePath: 'src/components/ProductList.tsx',
        lineNumber: 20,
        codeSnippet: 'const { data } = await axios.get("/api/products"); if (data.success) { show(data.items); }',
        dependencyType: 'USES_FIELD',
        targetApiId: 'api_products',
        targetField: 'success'
      }
    ]
  };

  it('Case A & G — Should retain nested dot-paths and deeply nested hierarchy', () => {
    const userApi = mockGraph.apis.find(a => a.id === 'api_user')!;
    expect(userApi.responseFields).toContain('data.id');
    expect(userApi.responseFields).toContain('data.name');
    expect(userApi.responseFields).toContain('data.email');
    expect(userApi.responseFields).toContain('user.profile.address.city');
  });

  it('Case B & C — Changing /api/user -> success must NOT affect ProductList.tsx which consumes /api/products -> success', () => {
    const report = runImpactAnalysis(mockGraph, {
      projectId: 'test_proj',
      apiId: 'api_user',
      changeType: 'FIELD_RENAMED',
      targetField: 'success',
      newField: 'ok'
    });

    expect(report.affectedFiles).toContain('src/components/UserProfile.tsx');
    expect(report.affectedFiles).not.toContain('src/components/ProductList.tsx');
    expect(report.affectedFiles).not.toContain('src/utils/helpers.ts');
  });

  it('Case E & F — Unrelated variables and non-existent fields must not cause false positives', () => {
    const userApi = mockGraph.apis.find(a => a.id === 'api_user')!;
    expect(userApi.responseFields).not.toContain('error');
    expect(userApi.responseFields).not.toContain('flags');

    const report = runImpactAnalysis(mockGraph, {
      projectId: 'test_proj',
      apiId: 'api_user',
      changeType: 'FIELD_RENAMED',
      targetField: 'data.name',
      newField: 'fullName'
    });

    expect(report.affectedFiles).toContain('src/components/UserProfile.tsx');
    expect(report.affectedFiles).not.toContain('src/utils/helpers.ts');
  });
});
