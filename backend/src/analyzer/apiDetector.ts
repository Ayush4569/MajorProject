import ts from 'typescript';
import fs from 'fs';
import path from 'path';

export interface DetectedAPI {
  id: string;
  serviceId: string;
  endpoint: string;
  method: string;
  responseFields: string[];
  responseType?: 'json' | 'text' | 'empty';
  filePath: string;
  lineNumber: number;
  snippet: string;
}

const ROUTE_METHODS = new Set(['get', 'post', 'put', 'delete', 'patch', 'all', 'head']);

const IGNORED_OPTION_PROPERTIES = new Set([
  'extended', 'credentials', 'allowedheaders', 'methods', 'origin', 
  'responsetime', 'recursive', 'flags', 'stream', 'date', 'url', 
  'method', 'use', 'listen', 'next', 'express', 'cors', 'morgan'
]);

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
  stableFilePath: string = filePath
): DetectedAPI[] {
  if (!fs.existsSync(filePath)) return [];
  let sourceFile: ts.SourceFile;
  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    sourceFile = ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest, true);
  } catch (err) {
    return [];
  }

  const detectedAPIs: DetectedAPI[] = [];
  const sourceText = sourceFile.getFullText();
  const lines = sourceText.split('\n');

  function getLineNumber(pos: number): number {
    const { line } = sourceFile!.getLineAndCharacterOfPosition(pos);
    return line + 1;
  }

  // Helper: Extract dot-paths from ObjectLiteralExpression
  function extractDotPathsFromObjectLiteral(
    objNode: ts.ObjectLiteralExpression,
    fieldsSet: Set<string>,
    prefix: string = '',
    scopeNode: ts.Node = sourceFile!
  ) {
    for (const prop of objNode.properties) {
      if (ts.isPropertyAssignment(prop)) {
        let key = '';
        if (ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name)) {
          key = prop.name.text;
        }
        if (!key || IGNORED_OPTION_PROPERTIES.has(key.toLowerCase())) continue;

        const fieldPath = prefix ? `${prefix}.${key}` : key;
        fieldsSet.add(fieldPath);

        if (ts.isObjectLiteralExpression(prop.initializer)) {
          extractDotPathsFromObjectLiteral(prop.initializer, fieldsSet, fieldPath, scopeNode);
        } else if (ts.isIdentifier(prop.initializer)) {
          const varName = prop.initializer.text;
          findAndExtractVariableObject(scopeNode, varName, fieldsSet, fieldPath);
        }
      } else if (ts.isShorthandPropertyAssignment(prop)) {
        const key = prop.name.text;
        if (IGNORED_OPTION_PROPERTIES.has(key.toLowerCase())) continue;

        const fieldPath = prefix ? `${prefix}.${key}` : key;
        fieldsSet.add(fieldPath);

        findAndExtractVariableObject(scopeNode, key, fieldsSet, fieldPath);
      } else if (ts.isSpreadAssignment(prop) && ts.isIdentifier(prop.expression)) {
        const varName = prop.expression.text;
        findAndExtractVariableObject(scopeNode, varName, fieldsSet, prefix);
      }
    }
  }

  // Helper: Trace variable declarations (e.g. const user = { id, name }; res.json({ user });)
  function findAndExtractVariableObject(
    scopeNode: ts.Node,
    varName: string,
    fieldsSet: Set<string>,
    prefix: string = ''
  ): boolean {
    let found = false;
    function visit(n: ts.Node) {
      if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.name.text === varName) {
        if (n.initializer && ts.isObjectLiteralExpression(n.initializer)) {
          extractDotPathsFromObjectLiteral(n.initializer, fieldsSet, prefix, scopeNode);
          found = true;
        }
      }
      ts.forEachChild(n, visit);
    }
    visit(scopeNode);
    return found;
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
    fieldsSet: Set<string>,
    targetSourceFile: ts.SourceFile = sourceFile!
  ): { type: 'json' | 'text' | 'empty' } {
    let responseType: 'json' | 'text' | 'empty' = 'empty';
    const successfulResponses: ts.CallExpression[] = [];
    const unknownStatusResponses: ts.CallExpression[] = [];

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
        }
      }
      ts.forEachChild(n, collect);
    }

    collect(handlerNode);

    // Prefer explicitly successful responses. Only fall back to responses without
    // an explicit status when no 2xx response was found.
    const responseNodes = successfulResponses.length > 0
      ? successfulResponses
      : unknownStatusResponses;

    function extractResponse(call: ts.CallExpression) {
      if (call.arguments.length === 0) return;
      const arg = call.arguments[0];

      if (ts.isObjectLiteralExpression(arg)) {
        responseType = 'json';
        extractDotPathsFromObjectLiteral(arg, fieldsSet, '', handlerNode);
      } else if (ts.isIdentifier(arg)) {
        responseType = 'json';
        const varName = arg.text;
        const before = fieldsSet.size;
        const extracted = findAndExtractVariableObject(handlerNode, varName, fieldsSet, '');
        if (!extracted) {
          findAndExtractVariableObject(targetSourceFile, varName, fieldsSet, '');
        }
        // Keep the variable itself as a response field only when it actually
        // resolves to an object. This avoids phantom fields from failed lookup.
        if (fieldsSet.size === before) fieldsSet.delete(varName);
      } else if (
        ts.isStringLiteral(arg) ||
        ts.isNoSubstitutionTemplateLiteral(arg) ||
        ts.isTemplateExpression(arg) ||
        ts.isNumericLiteral(arg)
      ) {
        responseType = 'text';
      }
    }

    for (const response of responseNodes) extractResponse(response);

    // Handle return { ... } only when the handler does not use res.json/send.
    if (responseNodes.length === 0) {
      function inspectReturn(n: ts.Node) {
        if (ts.isReturnStatement(n) && n.expression && ts.isObjectLiteralExpression(n.expression)) {
          responseType = 'json';
          extractDotPathsFromObjectLiteral(n.expression, fieldsSet, '', handlerNode);
        }
        ts.forEachChild(n, inspectReturn);
      }
      inspectReturn(handlerNode);
    }

    return { type: responseType };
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
            let finalResponseType: 'json' | 'text' | 'empty' = 'empty';

            for (let i = 1; i < node.arguments.length; i++) {
              const arg = node.arguments[i];

              const resolved = resolveControllerNode(arg);
              if (resolved) {
                const details = findResponseDetailsInNode(resolved.node, responseFieldsSet, resolved.file);
                if (details.type !== 'empty') finalResponseType = details.type;
              }
            }

            const responseFields = Array.from(responseFieldsSet);
            const pos = node.getStart(sourceFile!);
            const lineNumber = getLineNumber(pos);
            // The endpoint alone is not a unique identity. Multiple routers can
            // legitimately expose the same local route such as POST '/'.
            // Include the source file + route line so every detected API is unique.
            const apiId = `${serviceId}:${httpMethod}:${endpoint}:${stableFilePath}:${lineNumber}`;
            const lineText = lines[lineNumber - 1] || node.getText(sourceFile!).split('\n')[0];

            detectedAPIs.push({
              id: apiId,
              serviceId,
              endpoint,
              method: httpMethod,
              responseFields,
              responseType: finalResponseType,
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

  visit(sourceFile);
  return detectedAPIs;
}
