import { describe, it, expect } from 'vitest';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { detectAPIsInFile } from '../apiDetector.js';
import { buildArchitectureGraph } from '../graphBuilder.js';
import { runImpactAnalysis } from '../impactAnalyzer.js';

interface FieldTreeNode {
  name: string;
  fullPath: string;
  isObject: boolean;
  depth: number;
  isLastChild: boolean;
  children: FieldTreeNode[];
}

function buildFieldTree(fields: string[]): FieldTreeNode[] {
  if (!fields || fields.length === 0) return [];
  const sortedFields = [...fields].sort((a, b) => a.localeCompare(b));
  const rootNodes: FieldTreeNode[] = [];
  const nodeMap = new Map<string, FieldTreeNode>();

  for (const pathStr of sortedFields) {
    const parts = pathStr.split('.');
    let currentPath = '';

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const parentPath = currentPath;
      currentPath = currentPath ? `${currentPath}.${part}` : part;

      if (!nodeMap.has(currentPath)) {
        const isObj = sortedFields.some(f => f.startsWith(`${currentPath}.`));
        const newNode: FieldTreeNode = {
          name: part,
          fullPath: currentPath,
          isObject: isObj,
          depth: i,
          isLastChild: false,
          children: []
        };

        nodeMap.set(currentPath, newNode);

        if (i === 0) {
          rootNodes.push(newNode);
        } else if (nodeMap.has(parentPath)) {
          nodeMap.get(parentPath)!.children.push(newNode);
        }
      }
    }
  }
  return rootNodes;
}

describe('Propose API Change Workflow Integration Test', () => {
  it('should detect nested user object fields, build hierarchy tree, allow selection of user.email, and perform impact analysis', () => {
    // 1. Create a temporary project workspace with route, controller, and client caller
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'api-propose-test-'));
    
    const controllerCode = `
      export const getUser = (req, res) => {
        return res.status(200).json({
          success: true,
          message: "successfully fetched user",
          user: {
            name: req.user.name,
            email: req.user.email,
            profileImage: req.user.profileImage,
            isPro: req.user.isPro
          }
        });
      };
    `;

    const routeCode = `
      import { Router } from 'express';
      import { getUser } from './userController';
      const router = Router();
      router.get('/api/user', getUser);
      export default router;
    `;

    const clientCode = `
      import axios from 'axios';
      export async function fetchUserProfile() {
        const res = await axios.get('/api/user');
        const userEmail = res.data.user.email;
        console.log("Email:", userEmail);
        return userEmail;
      }
    `;

    const controllerPath = path.join(tmpDir, 'userController.ts');
    const routePath = path.join(tmpDir, 'userRoutes.ts');
    const clientPath = path.join(tmpDir, 'client.ts');

    fs.writeFileSync(controllerPath, controllerCode);
    fs.writeFileSync(routePath, routeCode);
    fs.writeFileSync(clientPath, clientCode);

    const serviceId = 'proj_test:user-service';

    // 2. Scan API Route & detect response fields
    const detectedAPIs = detectAPIsInFile(routePath, serviceId);
    expect(detectedAPIs.length).toBe(1);

    const userApi = detectedAPIs[0];
    expect(userApi.method).toBe('GET');
    expect(userApi.endpoint).toBe('/api/user');

    // Verify discovered fields contain user and nested dot paths
    expect(userApi.responseFields).toContain('success');
    expect(userApi.responseFields).toContain('message');
    expect(userApi.responseFields).toContain('user');
    expect(userApi.responseFields).toContain('user.name');
    expect(userApi.responseFields).toContain('user.email');
    expect(userApi.responseFields).toContain('user.profileImage');
    expect(userApi.responseFields).toContain('user.isPro');

    // 3. Test Field Hierarchy Tree construction (matching Propose Change UI)
    const tree = buildFieldTree(userApi.responseFields);
    expect(tree.length).toBeGreaterThan(0);
    
    const userNode = tree.find((n: FieldTreeNode) => n.name === 'user');
    expect(userNode).toBeDefined();
    expect(userNode?.isObject).toBe(true);
    expect(userNode?.children.map((c: FieldTreeNode) => c.fullPath)).toEqual(
      expect.arrayContaining(['user.email', 'user.isPro', 'user.name', 'user.profileImage'])
    );

    // 4. Build Architecture Graph
    const filesList = [
      { absolutePath: routePath, relativePath: 'userRoutes.ts', serviceName: 'user-service', serviceRoot: tmpDir, layerRole: 'ROUTE' as const },
      { absolutePath: controllerPath, relativePath: 'userController.ts', serviceName: 'user-service', serviceRoot: tmpDir, layerRole: 'CONTROLLER' as const },
      { absolutePath: clientPath, relativePath: 'client.ts', serviceName: 'user-service', serviceRoot: tmpDir, layerRole: 'SERVICE' as const }
    ];

    const scanResult = {
      rootPath: tmpDir,
      services: [
        {
          id: serviceId,
          name: 'user-service',
          rootPath: tmpDir,
          type: 'express' as const,
          files: filesList
        }
      ],
      allFiles: filesList,
      architecture: {
        architectureType: 'MONOLITH' as const,
        confidence: 1,
        reasons: ['Monolithic test'],
        monolithTiersDetected: ['routes', 'controllers']
      }
    };

    const graph = buildArchitectureGraph(scanResult, 'proj_test');
    expect(graph.apis.length).toBe(1);

    // 5. Run Impact Analysis proposing user.email -> user.emailAddress
    const impactResult = runImpactAnalysis(graph, {
      projectId: 'proj_test',
      apiId: userApi.id,
      changeType: 'FIELD_RENAMED',
      targetField: 'user.email',
      newField: 'user.emailAddress'
    });

    expect(impactResult.proposedChange.targetField).toBe('user.email');
    expect(impactResult.proposedChange.newField).toBe('user.emailAddress');
    expect(impactResult.affectedFiles).toContain('client.ts');
    expect(impactResult.evidence.length).toBeGreaterThan(0);

    // Cleanup temp dir
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });
});
