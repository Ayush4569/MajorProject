import { describe, it, expect } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { scanRepository } from '../scanner.js';
import { buildArchitectureGraph } from '../graphBuilder.js';
import { runImpactAnalysis } from '../impactAnalyzer.js';

function computePrecisionRecall(predicted: string[], expected: string[]) {
  const predSet = new Set(predicted);
  const expSet = new Set(expected);
  let tp = 0;
  for (const p of predSet) {
    if (expSet.has(p)) tp++;
  }
  const precision = predSet.size === 0 ? (expSet.size === 0 ? 1 : 0) : tp / predSet.size;
  const recall = expSet.size === 0 ? 1 : tp / expSet.size;
  return { precision, recall };
}

describe('Ground-Truth Precision & Recall Benchmark Suite', () => {
  it('isolates same-name variables (const data = ...) in different functions via ts.Symbol scoping', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bench-symbol-scope-'));

    fs.mkdirSync(path.join(tmpDir, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(tmpDir, 'package.json'),
      JSON.stringify({ name: 'monolith', dependencies: { express: '^4.18.0', axios: '^1.7.0' } })
    );
    fs.writeFileSync(
      path.join(tmpDir, 'src', 'server.ts'),
      `
      import express from 'express';
      const app = express();
      app.get('/api/users', (req, res) => {
        res.status(200).json({ email: 'a@b.com', name: 'Alice' });
      });
      app.get('/api/orders', (req, res) => {
        res.status(200).json({ email: 'order@b.com', orderTotal: 99 });
      });
      `
    );
    fs.writeFileSync(
      path.join(tmpDir, 'src', 'consumerA.ts'),
      `
      import axios from 'axios';
      export async function loadUserAndOrder() {
        const data = (await axios.get('/api/users')).data;
        return data.email;
      }
      export async function loadOrderOnly() {
        const data = (await axios.get('/api/orders')).data;
        return data.orderTotal;
      }
      `
    );

    const scan = scanRepository(tmpDir);
    const graph = buildArchitectureGraph(scan, 'bench_sym');
    const usersApi = graph.apis.find(a => a.endpoint === '/api/users' && a.method === 'GET')!;
    const ordersApi = graph.apis.find(a => a.endpoint === '/api/orders' && a.method === 'GET')!;

    // Changing email on /api/orders should NOT flag consumerA.ts (which only reads /api/users -> data.email)
    const orderEmailReport = runImpactAnalysis(graph, {
      projectId: 'bench_sym',
      apiId: ordersApi.id,
      changeType: 'FIELD_REMOVED',
      targetField: 'email'
    });
    expect(orderEmailReport.affectedFiles).not.toContain('src/consumerA.ts');

    // Changing email on /api/users MUST flag consumerA.ts with CONFIRMED confidence
    const userEmailReport = runImpactAnalysis(graph, {
      projectId: 'bench_sym',
      apiId: usersApi.id,
      changeType: 'FIELD_REMOVED',
      targetField: 'email'
    });
    expect(userEmailReport.directlyAffectedFiles).toContain('src/consumerA.ts');
    expect(userEmailReport.confidenceBreakdown.confirmed).toBeGreaterThanOrEqual(1);

    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('ingests explicit OpenAPI and Zod contracts and achieves >= 90% Precision & Recall', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bench-openapi-zod-'));

    const backendDir = path.join(tmpDir, 'backend');
    fs.mkdirSync(path.join(backendDir, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(backendDir, 'package.json'),
      JSON.stringify({ name: 'backend', dependencies: { express: '^4.18.0', zod: '^3.24.0' } })
    );
    fs.writeFileSync(
      path.join(backendDir, 'openapi.json'),
      JSON.stringify({
        openapi: '3.0.0',
        paths: {
          '/api/profile': {
            get: {
              responses: {
                '200': {
                  content: {
                    'application/json': {
                      schema: {
                        type: 'object',
                        required: ['id', 'handle'],
                        properties: {
                          id: { type: 'string' },
                          handle: { type: 'string' },
                          bio: { type: 'string' }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      })
    );
    fs.writeFileSync(
      path.join(backendDir, 'src', 'routes.ts'),
      `
      import express from 'express';
      import { z } from 'zod';
      const app = express();
      const ProfileSchema = z.object({ id: z.string(), handle: z.string() });
      app.get('/api/profile', (req, res) => {
        res.status(200).json(ProfileSchema.parse(req.body));
      });
      `
    );

    const frontendDir = path.join(tmpDir, 'frontend');
    fs.mkdirSync(path.join(frontendDir, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(frontendDir, 'package.json'),
      JSON.stringify({ name: 'frontend', dependencies: { react: '^19.0.0', axios: '^1.7.0' } })
    );
    fs.writeFileSync(
      path.join(frontendDir, 'src', 'HandleBadge.tsx'),
      `
      import axios from 'axios';
      export async function HandleBadge() {
        const { data } = await axios.get('/api/profile');
        return data.handle;
      }
      `
    );
    fs.writeFileSync(
      path.join(frontendDir, 'src', 'BioCard.tsx'),
      `
      import axios from 'axios';
      export async function BioCard() {
        const { data } = await axios.get('/api/profile');
        return data.bio;
      }
      `
    );

    const scan = scanRepository(tmpDir);
    const graph = buildArchitectureGraph(scan, 'bench_openapi');
    const profileApi = graph.apis.find(a => a.endpoint === '/api/profile' && a.method === 'GET')!;

    expect(profileApi).toBeDefined();
    expect(profileApi.contractSource).toBe('OPENAPI');
    expect(profileApi.responseFields).toEqual(expect.arrayContaining(['id', 'handle', 'bio']));

    const bioReport = runImpactAnalysis(graph, {
      projectId: 'bench_openapi',
      apiId: profileApi.id,
      changeType: 'FIELD_REMOVED',
      targetField: 'bio'
    });

    const { precision, recall } = computePrecisionRecall(
      bioReport.affectedFiles,
      ['frontend/src/BioCard.tsx', 'backend/src/routes.ts']
    );
    expect(precision).toBeGreaterThanOrEqual(0.9);
    expect(recall).toBeGreaterThanOrEqual(0.9);

    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('achieves >= 90% Precision & Recall on samples/payment-system amount vs status fields', () => {
    const samplePath = path.resolve(process.cwd(), '../samples/payment-system');
    const scan = scanRepository(samplePath);
    const graph = buildArchitectureGraph(scan, 'bench_sample');
    const paymentApi = graph.apis.find(a => a.endpoint === '/payments/:id' && a.method === 'GET')!;

    // 'amount' is consumed ONLY by analytics-service (order-service only reads 'status')
    const amountReport = runImpactAnalysis(graph, {
      projectId: 'bench_sample',
      apiId: paymentApi.id,
      changeType: 'FIELD_REMOVED',
      targetField: 'amount'
    });

    const { precision, recall } = computePrecisionRecall(
      amountReport.affectedFiles,
      ['analytics-service/index.ts', 'payment-service/index.ts']
    );
    expect(precision).toBeGreaterThanOrEqual(0.9);
    expect(recall).toBeGreaterThanOrEqual(0.9);
  }, 15000);
});

