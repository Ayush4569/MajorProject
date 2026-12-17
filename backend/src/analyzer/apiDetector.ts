import ts from 'typescript';
import fs from 'fs';
import path from 'path';
import {
  SchemaNode,
  inferSchemaFromExpression,
  mergeSchemas,
  flattenSchemaToDotPaths
} from './schemaInference.js';

export interface DetectedAPI {
  id: string;
  serviceId: string;
  endpoint: string;
  method: string;
  responseFields: string[];
  resSchema?: SchemaNode;
  responseType?: 'json' | 'text' | 'empty';
  framework?: 'express' | 'fastify' | 'nextjs' | 'generic';
  contractSource?: 'OPENAPI' | 'ZOD' | 'AST_TYPECHECKER' | 'AST_LITERAL';
  filePath: string;
  lineNumber: number;
  snippet: string;
}

const ROUTE_METHODS = new Set(['get', 'post', 'put', 'delete', 'patch', 'all', 'head']);
const NEXTJS_HTTP_METHODS = new Set(['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD', 'OPTIONS']);

/**
 * Create a TypeScript Program for a workspace so TypeChecker can resolve
 * interfaces, return types, and cross-file symbols.
 */
export function createWorkspaceProgram(
  filePaths: string[],
  tsconfigPath?: string
): ts.Program | null {
  if (filePaths.length === 0) return null;
  try {
    const compilerOptions: ts.CompilerOptions = {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.NodeNext,
      moduleResolution: ts.ModuleResolutionKind.NodeNext,
      allowJs: true,
      checkJs: false,
      noEmit: true,
      skipLibCheck: true,
      esModuleInterop: true,
      lib: ['lib.es2022.d.ts'],
      types: []
    };

    if (tsconfigPath && fs.existsSync(tsconfigPath)) {
      const configFile = ts.readConfigFile(tsconfigPath, ts.sys.readFile);
      if (!configFile.error && configFile.config) {
        const parsed = ts.parseJsonConfigFileContent(
          configFile.config,
          ts.sys,
          path.dirname(tsconfigPath)
        );
        Object.assign(compilerOptions, parsed.options, {
          allowJs: true,
          noEmit: true,
          skipLibCheck: true,
          lib: ['lib.es2022.d.ts'],
          types: []
        });
      }
    }

    const host = ts.createCompilerHost(compilerOptions);
    const origGetSourceFile = host.getSourceFile.bind(host);
    host.getSourceFile = (fileName, languageVersion, onError, shouldCreateNewSourceFile) => {
      const norm = fileName.replace(/\\/g, '/');
      if (norm.includes('/node_modules/') && !norm.includes('/typescript/lib/')) {
        return undefined;
      }
      return origGetSourceFile(fileName, languageVersion, onError, shouldCreateNewSourceFile);
    };

    return ts.createProgram(filePaths, compilerOptions, host);
  } catch {
    return null;
  }
}

/**
 * Resolve `app.use('/prefix', router)` and `router.use('/prefix', subRouter)` across files
 * to map each router file's absolutePath to its mounted route prefix(es).
 */
export function buildRouterMountMap(
  filePaths: string[],
  program?: ts.Program | null
): Map<string, string[]> {
  const mountMap = new Map<string, string[]>();
  const directMounts: Array<{ sourceFile: string; prefix: string; targetFile: string }> = [];

  for (const fp of filePaths) {
    if (!fs.existsSync(fp)) continue;
    const sf =
      program?.getSourceFile(fp) ||
      ts.createSourceFile(fp, fs.readFileSync(fp, 'utf-8'), ts.ScriptTarget.Latest, true);

    const importBindings = new Map<string, string>();

    function collectImports(n: ts.Node) {
      if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier)) {
        const modPath = n.moduleSpecifier.text;
        if (n.importClause?.name) {
          importBindings.set(n.importClause.name.text, modPath);
        }
        if (n.importClause?.namedBindings) {
          if (ts.isNamedImports(n.importClause.namedBindings)) {
            for (const el of n.importClause.namedBindings.elements) {
              importBindings.set(el.name.text, modPath);
            }
          } else if (ts.isNamespaceImport(n.importClause.namedBindings)) {
            importBindings.set(n.importClause.namedBindings.name.text, modPath);
          }
        }
      } else if (ts.isVariableDeclaration(n) && n.initializer && ts.isCallExpression(n.initializer)) {
        const call = n.initializer;
        if (
          ts.isIdentifier(call.expression) &&
          call.expression.text === 'require' &&
          call.arguments.length > 0 &&
          ts.isStringLiteral(call.arguments[0])
        ) {
          const modPath = call.arguments[0].text;
          if (ts.isIdentifier(n.name)) {
            importBindings.set(n.name.text, modPath);
          } else if (ts.isObjectBindingPattern(n.name)) {
            for (const el of n.name.elements) {
              if (ts.isBindingElement(el) && ts.isIdentifier(el.name)) {
                importBindings.set(el.name.text, modPath);
              }
            }
          }
        }
      }
      ts.forEachChild(n, collectImports);
    }
    collectImports(sf);

    function collectUses(n: ts.Node) {
      if (
        ts.isCallExpression(n) &&
        ts.isPropertyAccessExpression(n.expression) &&
        n.expression.name.text === 'use' &&
        n.arguments.length >= 2
      ) {
        const prefixArg = n.arguments[0];
        if (ts.isStringLiteral(prefixArg) || ts.isNoSubstitutionTemplateLiteral(prefixArg)) {
          const prefix = prefixArg.text;
          for (let i = 1; i < n.arguments.length; i++) {
            const routerArg = n.arguments[i];
            if (ts.isIdentifier(routerArg)) {
              const modSpec = importBindings.get(routerArg.text);
              if (modSpec && modSpec.startsWith('.')) {
                const resolved = resolveFilePath(path.dirname(fp), modSpec);
                if (resolved) {
                  directMounts.push({ sourceFile: fp, prefix, targetFile: resolved });
                }
              }
            }
          }
        }
      }
      ts.forEachChild(n, collectUses);
    }
    collectUses(sf);
  }

  // BFS propagate prefixes from root mount points
  const queue: Array<{ file: string; prefix: string }> = [];
  const targetFiles = new Set(directMounts.map(m => m.targetFile));
  for (const m of directMounts) {
    if (!directMounts.some(other => other.targetFile === m.sourceFile)) {
      queue.push({ file: m.targetFile, prefix: m.prefix });
    }
  }
  // Fallback if cycle or all are targets
  if (queue.length === 0) {
    for (const m of directMounts) {
      queue.push({ file: m.targetFile, prefix: m.prefix });
    }
  }

  const visited = new Set<string>();
  while (queue.length > 0) {
    const { file, prefix } = queue.shift()!;
    const key = `${file}::${prefix}`;
    if (visited.has(key)) continue;
    visited.add(key);

    const existing = mountMap.get(file) || [];
    if (!existing.includes(prefix)) {
      existing.push(prefix);
      mountMap.set(file, existing);
    }

    for (const child of directMounts) {
      if (child.sourceFile === file) {
        queue.push({
          file: child.targetFile,
          prefix: joinRoutePaths(prefix, child.prefix)
        });
      }
    }
  }

  void targetFiles;
  return mountMap;
}

// Helper: resolve clean candidate file path from import/require specifier
function resolveFilePath(dir: string, importPath: string): string | null {
  let cleanPath = importPath.replace(/\.(js|mjs|cjs)$/, '');
  if (cleanPath.startsWith('@/') || cleanPath.startsWith('~/')) {
    cleanPath = cleanPath.slice(2);
  }

  const searchDirs = [dir, path.resolve(dir, '..'), path.resolve(dir, '../..'), path.resolve(dir, '../../..')];
  const candidates: string[] = [
    path.resolve(dir, importPath),
    path.resolve(dir, cleanPath)
  ];

  for (const sDir of searchDirs) {
    const relBase = path.resolve(sDir, cleanPath);
    const relRaw = path.resolve(sDir, importPath);
    candidates.push(
      relRaw,
      relBase,
      `${relBase}.ts`,
      `${relBase}.tsx`,
      `${relBase}.js`,
      `${relBase}.jsx`,
      path.join(relBase, 'index.ts'),
      path.join(relBase, 'index.js'),
      path.join(relBase, 'index.tsx'),
      path.join(relBase, 'index.jsx')
    );
  }

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      try {
        if (fs.statSync(candidate).isFile()) {
          return candidate;
        }
      } catch (e) {}
    }
  }
  return null;
}

function joinRoutePaths(parentPath: string, childPath: string): string {
  const parent = parentPath.trim();
  const child = childPath.trim();

  if (!parent || parent === '/') {
    return child || '/';
  }

  if (!child || child === '/') {
    return parent.replace(/\/+$/, '') || '/';
  }

  return `${parent.replace(/\/+$/, '')}/${child.replace(/^\/+/, '')}`;
}

export function detectAPIsInFile(
  filePath: string,
  serviceId: string,
  routePrefix: string = '',
  stableFilePath: string = filePath,
  program?: ts.Program | null
): DetectedAPI[] {
  if (!fs.existsSync(filePath)) return [];
  let sourceFile: ts.SourceFile;
  try {
    const fromProg = program?.getSourceFile(filePath);
    if (fromProg) {
      sourceFile = fromProg;
    } else {
      const content = fs.readFileSync(filePath, 'utf-8');
      sourceFile = ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest, true);
    }
  } catch (err) {
    return [];
  }

  const checker = program?.getTypeChecker();
  const detectedAPIs: DetectedAPI[] = [];
  const sourceText = sourceFile.getFullText();
  const lines = sourceText.split('\n');

  function getLineNumber(pos: number): number {
    const { line } = sourceFile!.getLineAndCharacterOfPosition(pos);
    return line + 1;
  }

  // Extract response fields from successful API responses only.
  // Important: a handler may contain both 2xx and 4xx/5xx responses. We must not
  // merge error-only payloads (for example { error: ... }) into the API schema.
  function getResponseStatusCode(call: ts.CallExpression): number | null {
    const expr = call.expression;
    if (!ts.isPropertyAccessExpression(expr)) return null;

    // res.status(200).json(...)
    const receiver = expr.expression;
    if (!ts.isCallExpression(receiver)) return null;
    if (!ts.isPropertyAccessExpression(receiver.expression)) return null;
    if (receiver.expression.name.text.toLowerCase() !== 'status') return null;
    if (receiver.arguments.length !== 1) return null;

    const arg = receiver.arguments[0];
    return ts.isNumericLiteral(arg) ? Number(arg.text) : null;
  }

  function findResponseDetailsInNode(
    handlerNode: ts.Node,
    targetSourceFile: ts.SourceFile = sourceFile!
  ): { type: 'json' | 'text' | 'empty'; schema: SchemaNode; fields: string[] } {
    let responseType: 'json' | 'text' | 'empty' = 'empty';
    const successfulResponses: ts.CallExpression[] = [];
    const unknownStatusResponses: ts.CallExpression[] = [];
    const schemas: SchemaNode[] = [];

    function collect(n: ts.Node) {
      if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression)) {
        const methodName = n.expression.name.text.toLowerCase();
        if (methodName === 'json' || methodName === 'send') {
          const status = getResponseStatusCode(n);
          if (status !== null) {
            if (status >= 200 && status < 300) successfulResponses.push(n);
          } else {
            unknownStatusResponses.push(n);
          }
        } else if (methodName === 'sendstatus' && n.arguments.length === 1 && ts.isNumericLiteral(n.arguments[0])) {
          const code = Number(n.arguments[0].text);
          if (code === 204) {
            responseType = 'empty';
            schemas.push({ type: 'empty' });
          }
        }
      }
      ts.forEachChild(n, collect);
    }

    collect(handlerNode);

    const responseNodes = successfulResponses.length > 0
      ? successfulResponses
      : unknownStatusResponses;

    for (const call of responseNodes) {
      if (call.arguments.length === 0) continue;
      const arg = call.arguments[0];
      const inferred = inferSchemaFromExpression(arg, handlerNode, targetSourceFile, checker);

      if (
        inferred.type === 'string' &&
        (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg) || ts.isTemplateExpression(arg))
      ) {
        if (responseType === 'empty') responseType = 'text';
        schemas.push(inferred);
      } else if (inferred.type === 'number' && ts.isNumericLiteral(arg)) {
        if (responseType === 'empty') responseType = 'text';
        schemas.push(inferred);
      } else if (inferred.type !== 'empty') {
        responseType = 'json';
        schemas.push(inferred);
      }
    }

    // Handle return { ... } or return NextResponse.json(...) only when no res.json/send was found
    if (responseNodes.length === 0) {
      function inspectReturn(n: ts.Node) {
        if (ts.isReturnStatement(n) && n.expression) {
          const inferred = inferSchemaFromExpression(n.expression, handlerNode, targetSourceFile, checker);
          if (inferred.type === 'object' || inferred.type === 'array' || inferred.type === 'union') {
            responseType = 'json';
            schemas.push(inferred);
          }
        }
        ts.forEachChild(n, inspectReturn);
      }
      inspectReturn(handlerNode);
    }

    const mergedSchema = mergeSchemas(schemas);
    const fields = flattenSchemaToDotPaths(mergedSchema);
    return { type: responseType, schema: mergedSchema, fields };
  }

  // Comprehensive Controller Resolver: handles local declarations, ESM named/default/namespace imports, CommonJS requires
  function resolveControllerNode(argNode: ts.Node): { node: ts.Node; file: ts.SourceFile } | null {
    // 1. Direct function or arrow function expression
    if (ts.isArrowFunction(argNode) || ts.isFunctionExpression(argNode)) {
      return { node: argNode, file: sourceFile! };
    }

    // 2. Simple Identifier: getUser
    if (ts.isIdentifier(argNode)) {
      const targetName = argNode.text;

      // Check local declarations
      let localNode: ts.Node | null = null;
      function searchLocal(n: ts.Node) {
        if (ts.isFunctionDeclaration(n) && n.name && n.name.text === targetName) {
          localNode = n;
          return;
        }
        if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.name.text === targetName) {
          localNode = n.initializer || n;
          return;
        }
        ts.forEachChild(n, searchLocal);
      }
      searchLocal(sourceFile!);
      if (localNode) return { node: localNode, file: sourceFile! };

      // Check ESM and CommonJS imports
      let importSpecifier: string | null = null;
      let importedName: string | null = null;

      function checkImports(n: ts.Node) {
        // ESM Import: import { getUser } from './userController' or import getUser from './userController'
        if (ts.isImportDeclaration(n) && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier)) {
          const modPath = n.moduleSpecifier.text;
          if (n.importClause) {
            if (n.importClause.name && n.importClause.name.text === targetName) {
              importSpecifier = modPath;
              importedName = 'default';
            }
            if (n.importClause.namedBindings) {
              if (ts.isNamedImports(n.importClause.namedBindings)) {
                for (const spec of n.importClause.namedBindings.elements) {
                  if (spec.name.text === targetName) {
                    importSpecifier = modPath;
                    importedName = (spec.propertyName ? spec.propertyName.text : spec.name.text);
                  }
                }
              } else if (ts.isNamespaceImport(n.importClause.namedBindings)) {
                if (n.importClause.namedBindings.name.text === targetName) {
                  importSpecifier = modPath;
                  importedName = '*';
                }
              }
            }
          }
        }
        // CommonJS require: const { getUser } = require('./userController') or const userController = require('./userController')
        if (ts.isVariableDeclaration(n) && n.initializer) {
          let callNode: ts.CallExpression | null = null;
          if (ts.isCallExpression(n.initializer)) callNode = n.initializer;
          if (ts.isAwaitExpression(n.initializer) && ts.isCallExpression(n.initializer.expression)) {
            callNode = n.initializer.expression;
          }
          if (callNode && ts.isIdentifier(callNode.expression) && callNode.expression.text === 'require') {
            if (callNode.arguments.length > 0 && ts.isStringLiteral(callNode.arguments[0])) {
              const modPath = callNode.arguments[0].text;
              if (ts.isIdentifier(n.name) && n.name.text === targetName) {
                importSpecifier = modPath;
                importedName = 'default';
              } else if (ts.isObjectBindingPattern(n.name)) {
                for (const elem of n.name.elements) {
                  if (ts.isBindingElement(elem) && ts.isIdentifier(elem.name) && elem.name.text === targetName) {
                    importSpecifier = modPath;
                    importedName = elem.propertyName && ts.isIdentifier(elem.propertyName) ? elem.propertyName.text : elem.name.text;
                  }
                }
              }
            }
          }
        }
        ts.forEachChild(n, checkImports);
      }
      checkImports(sourceFile!);

      if (importSpecifier && (importSpecifier as string).startsWith('.')) {
        const resolvedPath = resolveFilePath(path.dirname(filePath), importSpecifier);
        if (resolvedPath) {
          let targetSf: ts.SourceFile | null = null;
          try {
            const tContent = fs.readFileSync(resolvedPath, 'utf-8');
            targetSf = ts.createSourceFile(resolvedPath, tContent, ts.ScriptTarget.Latest, true);
          } catch (e) { targetSf = null; }
          if (targetSf) {
            let targetNode: ts.Node | null = null;
            const searchTarget = (n: ts.Node) => {
              if (ts.isFunctionDeclaration(n) && n.name && n.name.text === (importedName || targetName)) {
                targetNode = n;
                return;
              }
              if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.name.text === (importedName || targetName)) {
                targetNode = n.initializer || n;
                return;
              }
              ts.forEachChild(n, searchTarget);
            };
            searchTarget(targetSf);

            if (targetNode) return { node: targetNode, file: targetSf };

            // Fallback: search any function in target file if single export or default
            let firstFunc: ts.Node | null = null;
            const findFirstFunc = (n: ts.Node) => {
              if (!firstFunc && (ts.isFunctionDeclaration(n) || ts.isArrowFunction(n) || ts.isFunctionExpression(n))) {
                firstFunc = n;
              }
              ts.forEachChild(n, findFirstFunc);
            };
            findFirstFunc(targetSf);
            if (firstFunc) return { node: firstFunc, file: targetSf };
          }
        }
      }
    }

    // 3. PropertyAccessExpression: userController.getUser
    if (ts.isPropertyAccessExpression(argNode)) {
      const objName = argNode.expression.getText(sourceFile!);
      const methodName = argNode.name.text;

      // Find import for objName
      let importSpecifier: string | null = null;
      function findObjImport(n: ts.Node) {
        if (ts.isImportDeclaration(n) && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier)) {
          const modPath = n.moduleSpecifier.text;
          if (n.importClause) {
            if (n.importClause.name && n.importClause.name.text === objName) {
              importSpecifier = modPath;
            }
            if (n.importClause.namedBindings && ts.isNamespaceImport(n.importClause.namedBindings)) {
              if (n.importClause.namedBindings.name.text === objName) {
                importSpecifier = modPath;
              }
            }
          }
        }
        if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.name.text === objName) {
          if (n.initializer && ts.isCallExpression(n.initializer) && ts.isIdentifier(n.initializer.expression) && n.initializer.expression.text === 'require') {
            if (n.initializer.arguments.length > 0 && ts.isStringLiteral(n.initializer.arguments[0])) {
              importSpecifier = n.initializer.arguments[0].text;
            }
          }
        }
        ts.forEachChild(n, findObjImport);
      }
      findObjImport(sourceFile!);

      if (importSpecifier && (importSpecifier as string).startsWith('.')) {
        const resolvedPath = resolveFilePath(path.dirname(filePath), importSpecifier);
        if (resolvedPath) {
          let targetSf: ts.SourceFile | null = null;
          try {
            const tContent = fs.readFileSync(resolvedPath, 'utf-8');
            targetSf = ts.createSourceFile(resolvedPath, tContent, ts.ScriptTarget.Latest, true);
          } catch (e) { targetSf = null; }
          if (targetSf) {
            let targetMethodNode: ts.Node | null = null;
            function searchMethod(n: ts.Node) {
              if (ts.isFunctionDeclaration(n) && n.name && n.name.text === methodName) {
                targetMethodNode = n;
                return;
              }
              if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.name.text === methodName) {
                targetMethodNode = n.initializer || n;
                return;
              }
              if (ts.isMethodDeclaration(n) && ts.isIdentifier(n.name) && n.name.text === methodName) {
                targetMethodNode = n;
                return;
              }
              if (ts.isPropertyAssignment(n) && ts.isIdentifier(n.name) && n.name.text === methodName) {
                targetMethodNode = n.initializer;
                return;
              }
              ts.forEachChild(n, searchMethod);
            }
            searchMethod(targetSf);

            if (targetMethodNode) return { node: targetMethodNode, file: targetSf };
          }
        }
      }
    }

    return null;
  }

  function visit(node: ts.Node) {
    if (ts.isCallExpression(node)) {
      const expression = node.expression;

      if (ts.isPropertyAccessExpression(expression)) {
        const methodName = expression.name.text.toLowerCase();

        if (ROUTE_METHODS.has(methodName) && node.arguments.length >= 2) {
          const firstArg = node.arguments[0];

          if (ts.isStringLiteral(firstArg) || ts.isNoSubstitutionTemplateLiteral(firstArg)) {
            const localEndpoint = firstArg.text;
            const endpoint = joinRoutePaths(routePrefix, localEndpoint);
            const httpMethod = methodName.toUpperCase();
            const responseFieldsSet = new Set<string>();
            const schemas: SchemaNode[] = [];
            let finalResponseType: 'json' | 'text' | 'empty' = 'empty';

            for (let i = 1; i < node.arguments.length; i++) {
              const arg = node.arguments[i];

              const resolved = resolveControllerNode(arg);
              if (resolved) {
                const details = findResponseDetailsInNode(resolved.node, resolved.file);
                if (details.type !== 'empty') finalResponseType = details.type;
                if (details.schema.type !== 'empty') schemas.push(details.schema);
                for (const f of details.fields) responseFieldsSet.add(f);
              }
            }

            const resSchema = mergeSchemas(schemas);
            const responseFields = Array.from(responseFieldsSet);
            const pos = node.getStart(sourceFile!);
            const lineNumber = getLineNumber(pos);
            const apiId = `${serviceId}:${httpMethod}:${endpoint}:${stableFilePath}:${lineNumber}`;
            const lineText = lines[lineNumber - 1] || node.getText(sourceFile!).split('\n')[0];

            detectedAPIs.push({
              id: apiId,
              serviceId,
              endpoint,
              method: httpMethod,
              responseFields,
              resSchema,
              responseType: finalResponseType,
              framework: 'express',
              filePath,
              lineNumber,
              snippet: lineText.trim()
            });
          }
        }
      }
    }

    ts.forEachChild(node, visit);
  }

  // Next.js App Router API detection: app/api/**/route.{ts,js,tsx,jsx}
  const normalizedPath = filePath.replace(/\\/g, '/');
  const nextAppMatch = normalizedPath.match(/\/app(\/api(?:\/.*)?)\/route\.(ts|js|tsx|jsx)$/);
  if (nextAppMatch) {
    const rawEndpoint = nextAppMatch[1]
      .replace(/\/\[\.\.\.([^\]]+)\]/g, '/:$1')
      .replace(/\/\[([^\]]+)\]/g, '/:$1');
    const endpoint = joinRoutePaths(routePrefix, rawEndpoint || '/api');

    function visitNextExports(n: ts.Node) {
      const hasExport =
        ts.canHaveModifiers(n) &&
        ts.getModifiers(n)?.some(m => m.kind === ts.SyntaxKind.ExportKeyword);

      if (hasExport && ts.isFunctionDeclaration(n) && n.name && NEXTJS_HTTP_METHODS.has(n.name.text)) {
        const httpMethod = n.name.text;
        const details = findResponseDetailsInNode(n, sourceFile!);
        const lineNumber = getLineNumber(n.getStart(sourceFile!));
        detectedAPIs.push({
          id: `${serviceId}:${httpMethod}:${endpoint}:${stableFilePath}:${lineNumber}`,
          serviceId,
          endpoint,
          method: httpMethod,
          responseFields: details.fields,
          resSchema: details.schema,
          responseType: details.type,
          framework: 'nextjs',
          filePath,
          lineNumber,
          snippet: (lines[lineNumber - 1] || '').trim()
        });
      } else if (hasExport && ts.isVariableStatement(n)) {
        for (const decl of n.declarationList.declarations) {
          if (ts.isIdentifier(decl.name) && NEXTJS_HTTP_METHODS.has(decl.name.text) && decl.initializer) {
            const httpMethod = decl.name.text;
            const details = findResponseDetailsInNode(decl.initializer, sourceFile!);
            const lineNumber = getLineNumber(decl.getStart(sourceFile!));
            detectedAPIs.push({
              id: `${serviceId}:${httpMethod}:${endpoint}:${stableFilePath}:${lineNumber}`,
              serviceId,
              endpoint,
              method: httpMethod,
              responseFields: details.fields,
              resSchema: details.schema,
              responseType: details.type,
              framework: 'nextjs',
              filePath,
              lineNumber,
              snippet: (lines[lineNumber - 1] || '').trim()
            });
          }
        }
      }
      ts.forEachChild(n, visitNextExports);
    }
    visitNextExports(sourceFile);
    return detectedAPIs;
  }

  visit(sourceFile);
  return detectedAPIs;
}
