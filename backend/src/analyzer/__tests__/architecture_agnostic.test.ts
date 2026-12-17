import { describe, it, expect } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { scanRepository } from '../scanner.js';
import { buildArchitectureGraph } from '../graphBuilder.js';
import { runImpactAnalysis } from '../impactAnalyzer.js';

describe('Architecture-Agnostic Discovery & Impact Analysis', () => {
  it('detects FULLSTACK topology, router mount prefixes, destructured calls, hooks, and array fields', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fullstack-test-'));

    // Backend Express with mounted router
    const backendDir = path.join(tmpDir, 'backend');
    fs.mkdirSync(path.join(backendDir, 'src', 'routes'), { recursive: true });
    fs.writeFileSync(
      path.join(backendDir, 'package.json'),
      JSON.stringify({ name: 'backend', dependencies: { express: '^4.18.0' } })
    );
    fs.writeFileSync(
      path.join(backendDir, 'src', 'routes', 'summary.route.ts'),
      `
      import { Router } from 'express';
      const router = Router();
      router.get('/', (req, res) => {
        res.status(200).json({
          summaries: [{ id: '1', title: 'Note A' }]
        });
      });
      router.delete('/:id', (req, res) => {
        res.sendStatus(204);
      });
      export default router;
      `
    );
    fs.writeFileSync(
      path.join(backendDir, 'src', 'index.ts'),
      `
      import express from 'express';
      import summaryRoutes from './routes/summary.route';
      const app = express();
      app.use('/api/summary', summaryRoutes);
      `
    );

    // Frontend Next.js + React Query hook + Component
    const frontendDir = path.join(tmpDir, 'frontend');
    fs.mkdirSync(path.join(frontendDir, 'hooks'), { recursive: true });
    fs.mkdirSync(path.join(frontendDir, 'components'), { recursive: true });
    fs.writeFileSync(
      path.join(frontendDir, 'package.json'),
      JSON.stringify({
        name: 'frontend',
        dependencies: { next: '^15.0.0', react: '^19.0.0', axios: '^1.7.0', '@tanstack/react-query': '^5.0.0' }
      })
    );
    fs.writeFileSync(
      path.join(frontendDir, 'hooks', 'useGetSummaries.ts'),
      `
      import axios from 'axios';
      import { useQuery } from '@tanstack/react-query';
      export const useGetSummaries = () => {
        return useQuery({
          queryKey: ['summaries'],
          queryFn: async () => {
            const { data } = await axios.get('/api/summary');
            return data.summaries;
          }
        });
      };
      `
    );
    fs.writeFileSync(
      path.join(frontendDir, 'components', 'SummaryList.tsx'),
      `
      import { useGetSummaries } from '../hooks/useGetSummaries';
      export function SummaryList() {
        const { data: summaries } = useGetSummaries();
        return summaries.map((item: any) => item.title);
      }
      `
    );

    const scan = scanRepository(tmpDir);
    expect(scan.architecture.topology).toBe('FULLSTACK');

    const graph = buildArchitectureGraph(scan, 'proj_fullstack');
    const getApi = graph.apis.find(a => a.method === 'GET' && a.endpoint === '/api/summary');
    const delApi = graph.apis.find(a => a.method === 'DELETE' && a.endpoint === '/api/summary/:id');

    expect(getApi).toBeDefined();
    expect(getApi?.responseFields).toContain('summaries');
    expect(getApi?.responseFields).toContain('summaries[].title');
    expect(delApi).toBeDefined();
    expect(delApi?.responseType).toBe('empty');

    const report = runImpactAnalysis(graph, {
      projectId: 'proj_fullstack',
      apiId: getApi!.id,
      changeType: 'FIELD_RENAMED',
      targetField: 'summaries[].title',
      newField: 'summaries[].heading'
    });

    expect(report.affectedFiles).toContain('frontend/components/SummaryList.tsx');
    expect(report.evidence.length).toBeGreaterThan(0);

    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('detects Next.js App Router API routes and reports unsupported languages explicitly', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nextjs-mixed-test-'));
    fs.mkdirSync(path.join(tmpDir, 'app', 'api', 'users', '[id]'), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, 'ml-worker'), { recursive: true });

    fs.writeFileSync(
      path.join(tmpDir, 'package.json'),
      JSON.stringify({ name: 'web', dependencies: { next: '^15.0.0', react: '^19.0.0' } })
    );
    fs.writeFileSync(
      path.join(tmpDir, 'app', 'api', 'users', '[id]', 'route.ts'),
      `
      export async function GET() {
        return Response.json({ id: '1', profile: { email: 'a@b.com' } });
      }
      `
    );
    fs.writeFileSync(path.join(tmpDir, 'ml-worker', 'predict.py'), 'def predict(): pass');

    const scan = scanRepository(tmpDir);
    expect(scan.architecture.topology).toBe('FULLSTACK');
    expect(scan.analysisCoverage?.unsupportedLanguages).toContain('Python');
    expect(scan.analysisCoverage?.unsupportedFiles.some(f => f.relativePath.endsWith('predict.py'))).toBe(true);

    const graph = buildArchitectureGraph(scan, 'proj_next');
    const userApi = graph.apis.find(a => a.endpoint === '/api/users/:id' && a.method === 'GET');
    expect(userApi).toBeDefined();
    expect(userApi?.framework).toBe('nextjs');
    expect(userApi?.responseFields).toContain('profile.email');

    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('detects FRONTEND_ONLY topology for standalone frontend apps', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'frontend-only-test-'));
    fs.mkdirSync(path.join(tmpDir, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(tmpDir, 'package.json'),
      JSON.stringify({ name: 'spa', dependencies: { react: '^19.0.0', vite: '^6.0.0' } })
    );
    fs.writeFileSync(path.join(tmpDir, 'src', 'App.tsx'), 'export function App() { return null; }');

    const scan = scanRepository(tmpDir);
    expect(scan.architecture.topology).toBe('FRONTEND_ONLY');

    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('isolates field-level impact across Context/Hook consumers without cross-field false positives', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'field-isolation-test-'));

    const backendDir = path.join(tmpDir, 'backend');
    fs.mkdirSync(path.join(backendDir, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(backendDir, 'package.json'),
      JSON.stringify({ name: 'backend', dependencies: { express: '^4.18.0' } })
    );
    fs.writeFileSync(
      path.join(backendDir, 'src', 'index.ts'),
      `
      import express from 'express';
      const app = express();
      app.get('/api/auth', (req, res) => {
        res.status(200).json({
          success: true,
          user: { id: '1', name: 'A', email: 'a@b.com', profileImage: '/img.png', role: 'admin' }
        });
      });
      `
    );

    const frontendDir = path.join(tmpDir, 'frontend');
    fs.mkdirSync(path.join(frontendDir, 'context'), { recursive: true });
    fs.mkdirSync(path.join(frontendDir, 'components'), { recursive: true });
    fs.writeFileSync(
      path.join(frontendDir, 'package.json'),
      JSON.stringify({ name: 'frontend', dependencies: { react: '^19.0.0', axios: '^1.7.0' } })
    );
    fs.writeFileSync(
      path.join(frontendDir, 'context', 'auth.context.tsx'),
      `
      import { createContext, useContext, useState } from 'react';
      const AuthContext = createContext<any>(null);
      export function AuthProvider({ children }: any) {
        const [user, setUser] = useState<any>(null);
        const login = (user: any) => setUser(user);
        return <AuthContext.Provider value={{ user, login }}>{children}</AuthContext.Provider>;
      }
      export const useAuth = () => useContext(AuthContext);
      `
    );
    fs.writeFileSync(
      path.join(frontendDir, 'AppInit.tsx'),
      `
      import axios from 'axios';
      import { useAuth } from './context/auth.context';
      export async function init() {
        const { login } = useAuth();
        const { data } = await axios.get('/api/auth');
        if (data.success) login(data.user);
      }
      `
    );
    fs.writeFileSync(
      path.join(frontendDir, 'components', 'ProfileComponent.tsx'),
      `import { useAuth } from '../context/auth.context'; export function Profile() { const { user } = useAuth(); return user?.name; }`
    );
    fs.writeFileSync(
      path.join(frontendDir, 'components', 'AccountSettings.tsx'),
      `import { useAuth } from '../context/auth.context'; export function Settings() { const { user } = useAuth(); return user?.email; }`
    );
    fs.writeFileSync(
      path.join(frontendDir, 'components', 'Navbar.tsx'),
      `import { useAuth } from '../context/auth.context'; export function Navbar() { const { user } = useAuth(); return user?.profileImage; }`
    );
    fs.writeFileSync(
      path.join(frontendDir, 'components', 'ProtectedRoute.tsx'),
      `import { useAuth } from '../context/auth.context'; export function Guard() { const { user } = useAuth(); return user?.role; }`
    );

    const scan = scanRepository(tmpDir);
    const graph = buildArchitectureGraph(scan, 'proj_isolation');
    const authApi = graph.apis.find(a => a.endpoint === '/api/auth' && a.method === 'GET')!;
    expect(authApi).toBeDefined();

    const emailReport = runImpactAnalysis(graph, {
      projectId: 'proj_isolation',
      apiId: authApi.id,
      changeType: 'FIELD_REMOVED',
      targetField: 'user.email'
    });
    expect(emailReport.directlyAffectedFiles).toContain('frontend/components/AccountSettings.tsx');
    expect(emailReport.affectedFiles).not.toContain('frontend/components/ProfileComponent.tsx');
    expect(emailReport.affectedFiles).not.toContain('frontend/components/Navbar.tsx');
    expect(emailReport.affectedFiles).not.toContain('frontend/components/ProtectedRoute.tsx');

    const imgReport = runImpactAnalysis(graph, {
      projectId: 'proj_isolation',
      apiId: authApi.id,
      changeType: 'FIELD_REMOVED',
      targetField: 'user.profileImage'
    });
    expect(imgReport.directlyAffectedFiles).toContain('frontend/components/Navbar.tsx');
    expect(imgReport.affectedFiles).not.toContain('frontend/components/AccountSettings.tsx');
    expect(imgReport.affectedFiles).not.toContain('frontend/components/ProfileComponent.tsx');
    expect(imgReport.affectedFiles).not.toContain('frontend/components/ProtectedRoute.tsx');

    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('traces multi-hop wrappers, JSX prop drilling, axios.create baseURL, and TypeChecker domain-type anchors', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tier1-dataflow-test-'));

    const backendDir = path.join(tmpDir, 'backend');
    fs.mkdirSync(path.join(backendDir, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(backendDir, 'package.json'),
      JSON.stringify({ name: 'backend', dependencies: { express: '^4.18.0' } })
    );
    fs.writeFileSync(
      path.join(backendDir, 'src', 'index.ts'),
      `
      import express from 'express';
      const app = express();
      app.get('/api/v2/invoices', (req, res) => {
        res.status(200).json({
          invoices: [{ id: 'inv_1', total: 250, customerName: 'Acme' }]
        });
      });
      `
    );

    const frontendDir = path.join(tmpDir, 'frontend');
    fs.mkdirSync(path.join(frontendDir, 'types'), { recursive: true });
    fs.mkdirSync(path.join(frontendDir, 'lib'), { recursive: true });
    fs.mkdirSync(path.join(frontendDir, 'hooks'), { recursive: true });
    fs.mkdirSync(path.join(frontendDir, 'components'), { recursive: true });
    fs.writeFileSync(
      path.join(frontendDir, 'package.json'),
      JSON.stringify({ name: 'frontend', dependencies: { react: '^19.0.0', axios: '^1.7.0' } })
    );
    fs.writeFileSync(
      path.join(frontendDir, 'types', 'invoice.ts'),
      `export interface Invoice { id: string; total: number; customerName: string; }`
    );
    fs.writeFileSync(
      path.join(frontendDir, 'lib', 'api.ts'),
      `
      import axios from 'axios';
      import { Invoice } from '../types/invoice';
      const v2Client = axios.create({ baseURL: '/api/v2' });
      export async function fetchInvoices() {
        const res = await v2Client.get<{ invoices: Invoice[] }>('/invoices');
        return res.data.invoices;
      }
      `
    );
    fs.writeFileSync(
      path.join(frontendDir, 'hooks', 'useInvoices.ts'),
      `
      import { fetchInvoices } from '../lib/api';
      export function useInvoices() {
        const list = fetchInvoices();
        return list;
      }
      `
    );
    fs.writeFileSync(
      path.join(frontendDir, 'components', 'InvoiceCard.tsx'),
      `
      export function InvoiceCard({ item }: { item: any }) {
        return item.total;
      }
      `
    );
    fs.writeFileSync(
      path.join(frontendDir, 'components', 'InvoiceBadge.tsx'),
      `
      import { Invoice } from '../types/invoice';
      export function InvoiceBadge({ invoice }: { invoice: Invoice }) {
        return invoice.customerName;
      }
      `
    );
    fs.writeFileSync(
      path.join(frontendDir, 'components', 'InvoicePage.tsx'),
      `
      import { useInvoices } from '../hooks/useInvoices';
      import { InvoiceCard } from './InvoiceCard';
      export function InvoicePage() {
        const invoices = useInvoices();
        return invoices.map((inv: any) => <InvoiceCard item={inv} />);
      }
      `
    );

    const scan = scanRepository(tmpDir);
    const graph = buildArchitectureGraph(scan, 'proj_tier1');
    const api = graph.apis.find(a => a.endpoint === '/api/v2/invoices' && a.method === 'GET')!;
    expect(api).toBeDefined();

    // 1. Multi-hop wrapper + JSX prop drilling: invoices[].total -> InvoiceCard.tsx
    const totalReport = runImpactAnalysis(graph, {
      projectId: 'proj_tier1',
      apiId: api.id,
      changeType: 'FIELD_REMOVED',
      targetField: 'invoices[].total'
    });
    expect(totalReport.directlyAffectedFiles).toContain('frontend/components/InvoiceCard.tsx');
    expect(totalReport.affectedFiles).not.toContain('frontend/components/InvoiceBadge.tsx');

    // 2. Type-anchored consumer linking: invoices[].customerName -> InvoiceBadge.tsx
    const customerReport = runImpactAnalysis(graph, {
      projectId: 'proj_tier1',
      apiId: api.id,
      changeType: 'FIELD_REMOVED',
      targetField: 'invoices[].customerName'
    });
    expect(customerReport.directlyAffectedFiles).toContain('frontend/components/InvoiceBadge.tsx');
    expect(customerReport.affectedFiles).not.toContain('frontend/components/InvoiceCard.tsx');

    fs.rmSync(tmpDir, { recursive: true, force: true });
  }, 15000);
});

