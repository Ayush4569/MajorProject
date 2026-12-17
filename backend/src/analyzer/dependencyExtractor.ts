import ts from 'typescript';
import fs from 'fs';

export interface ExtractedCall {
  sourceFilePath: string;
  lineNumber: number;
  snippet: string;
  targetEndpointCandidate: string;
  httpMethod: string;
}

export type ProvenanceKind =
  | 'DIRECT_CALL'
  | 'HOOK_RETURN'
  | 'CONTEXT_PROP'
  | 'JSX_PROP'
  | 'TYPE_ANCHOR';

export interface ExtractedFieldUsage {
  sourceFilePath: string;
  lineNumber: number;
  snippet: string;

  fieldName: string;
  fieldPath: string;
  objectName: string;

  targetEndpointCandidate?: string;
  targetHttpMethod?: string;

  isBoundToApi: boolean;
  provenance?: ProvenanceKind;
}

export interface ExtractedImport {
  sourceFilePath: string;
  lineNumber: number;
  snippet: string;
  importedPath: string;
  importedSymbols: string[];
}

export interface ExportedApiBinding {
  exportName: string; // 'default', named export, or 'hookName.propName'
  targetEndpointCandidate: string;
  httpMethod: string;
  subPath: string;
  provenance?: ProvenanceKind;
}

export interface ForwardedSetterCall {
  targetFile: string;
  hookOrSetterName: string;
  targetEndpointCandidate: string;
  httpMethod: string;
  subPath: string;
}

export interface ForwardedPropBinding {
  targetFile: string;
  componentName: string;
  propName: string;
  targetEndpointCandidate: string;
  httpMethod: string;
  subPath: string;
}

export interface TypeToApiBinding {
  typeKey: string;
  targetEndpointCandidate: string;
  httpMethod: string;
  subPath: string;
  isArrayElement?: boolean;
}

export interface DependencyExtractorContext {
  program?: ts.Program | null;
  propBindings?: Map<string, ForwardedPropBinding>;
  typeBindings?: Map<string, TypeToApiBinding>;
}

export interface FileAnalysisResult {
  filePath: string;
  serviceId: string;
  calls: ExtractedCall[];
  fieldUsages: ExtractedFieldUsage[];
  imports: ExtractedImport[];
  exportedBindings: ExportedApiBinding[];
  forwardedSetterCalls: ForwardedSetterCall[];
  forwardedPropBindings: ForwardedPropBinding[];
  discoveredTypeBindings: TypeToApiBinding[];
}

interface BoundApiVariable {
  varName: string;
  targetEndpointCandidate: string;
  httpMethod: string;
  subPath: string;
  provenance?: ProvenanceKind;
}

export function extractDependenciesFromFile(
  filePath: string,
  serviceId: string,
  crossFileBindings?: Map<string, ExportedApiBinding>,
  resolveImportFn?: (fromFile: string, specifier: string) => string | null,
  context?: DependencyExtractorContext
): FileAnalysisResult {

  const calls: ExtractedCall[] = [];
  const fieldUsages: ExtractedFieldUsage[] = [];
  const imports: ExtractedImport[] = [];
  const exportedBindings: ExportedApiBinding[] = [];
  const forwardedSetterCalls: ForwardedSetterCall[] = [];
  const forwardedPropBindings: ForwardedPropBinding[] = [];
  const discoveredTypeBindings: TypeToApiBinding[] = [];
  const seenFieldUsages = new Set<string>();

  if (!fs.existsSync(filePath)) {
    return {
      filePath,
      serviceId,
      calls,
      fieldUsages,
      imports,
      exportedBindings,
      forwardedSetterCalls,
      forwardedPropBindings,
      discoveredTypeBindings
    };
  }

  const sourceText = fs.readFileSync(filePath, 'utf-8');

  const sourceFile =
    context?.program?.getSourceFile(filePath) ||
    ts.createSourceFile(
      filePath,
      sourceText,
      ts.ScriptTarget.Latest,
      true
    );

  const checker = context?.program?.getTypeChecker();

  const lines = sourceText.split('\n');

  function getLineNumber(pos: number): number {
    const { line } =
      sourceFile.getLineAndCharacterOfPosition(pos);

    return line + 1;
  }

  /**
   * Extract a usable URL/path from:
   *
   * "/api/users"
   * `${BASE_URL}/api/users`
   * `${process.env.BACKEND_URL}/api/users`
   * `${BASE_URL}/users/${id}`
   *
   * The important part is that a dynamic BASE_URL should not become
   * ":param/api/users".
   */
  function extractUrlString(node: ts.Node): string | null {

    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node)
    ) {
      return node.text;
    }

    if (ts.isTemplateExpression(node)) {

      let text = node.head.text;

      for (const span of node.templateSpans) {

        /*
         * We initially represent dynamic expressions as :param.
         *
         * Example:
         *
         * `${BASE_URL}/users/${id}`
         *
         * becomes:
         *
         * :param/users/:param
         *
         * Then we remove a leading :param because it is normally
         * the backend/base URL.
         */
        text += ':param' + span.literal.text;
      }

      text = text.replace(/^:param(?=\/)/, '');

      return text || null;
    }

    return null;
  }

  // ---------------------------------------------------------
  // FIRST PASS
  // Detect API calls, custom HTTP clients, imported hooks,
  // and response bindings
  // ---------------------------------------------------------

  const boundVariablesMap = new Map<string, BoundApiVariable>();
  const customHttpClients = new Set<string>();
  const customHttpBaseUrls = new Map<string, string>();
  const importedSymbolSource = new Map<string, { resolvedFile: string; importedName: string }>();

  // Symbol- & lexical-scope-aware key resolution so identical variable names
  // across different functions in the same file (e.g. `const data = ...`) never collide.
  const symbolIdMap = new WeakMap<ts.Symbol, number>();
  let nextSymbolId = 1;

  function getEnclosingScopeId(node: ts.Node): string {
    let cur: ts.Node | undefined = node.parent;
    while (cur) {
      if (
        ts.isFunctionDeclaration(cur) ||
        ts.isArrowFunction(cur) ||
        ts.isFunctionExpression(cur) ||
        ts.isMethodDeclaration(cur) ||
        ts.isSourceFile(cur)
      ) {
        return `${cur.kind}:${cur.pos}`;
      }
      cur = cur.parent;
    }
    return 'root';
  }

  function getBindingKey(identNode: ts.Node, fallbackName?: string): string {
    if (checker) {
      try {
        const sym = checker.getSymbolAtLocation(identNode);
        if (sym) {
          let id = symbolIdMap.get(sym);
          if (!id) {
            id = nextSymbolId++;
            symbolIdMap.set(sym, id);
          }
          return `sym:${id}`;
        }
      } catch {
        // Fallback to scope key
      }
    }
    const name = fallbackName || identNode.getText(sourceFile);
    return `scope:${getEnclosingScopeId(identNode)}:${name}`;
  }

  function getRootIdentifierNode(expr: ts.Expression): ts.Identifier | null {
    let cur: ts.Expression = expr;
    while (true) {
      if (ts.isIdentifier(cur)) return cur;
      if (ts.isPropertyAccessExpression(cur)) cur = cur.expression;
      else if (ts.isElementAccessExpression(cur)) cur = cur.expression;
      else if (
        ts.isParenthesizedExpression(cur) ||
        ts.isAsExpression(cur) ||
        ts.isNonNullExpression(cur)
      ) {
        cur = cur.expression;
      } else {
        return null;
      }
    }
  }

  function setBoundVariable(identNode: ts.Node, binding: BoundApiVariable) {
    boundVariablesMap.set(getBindingKey(identNode, binding.varName), binding);
  }

  function getBoundVariableFromExpr(expr: ts.Expression): { binding: BoundApiVariable; rootName: string } | null {
    const rootIdentNode = getRootIdentifierNode(expr);
    if (!rootIdentNode) return null;
    const key = getBindingKey(rootIdentNode, rootIdentNode.text);
    const binding = boundVariablesMap.get(key);
    if (!binding) return null;
    return { binding, rootName: rootIdentNode.text };
  }

  function getDomainTypeInfo(
    type: ts.Type | undefined,
    isArrayElement = false,
    depth = 0
  ): { typeKey: string; isArrayElement: boolean } | null {
    if (!checker || !type || depth > 3) return null;

    // Unwrap Promise<T>
    const symName = type.getSymbol()?.getName();
    if (symName === 'Promise') {
      const args = checker.getTypeArguments(type as ts.TypeReference);
      if (args && args.length > 0) return getDomainTypeInfo(args[0], isArrayElement, depth + 1);
    }

    // Unwrap Array<T> / T[]
    if (checker.isArrayType(type)) {
      const args = checker.getTypeArguments(type as ts.TypeReference);
      if (args && args.length > 0) return getDomainTypeInfo(args[0], true, depth + 1);
    }

    // Unwrap Union with null/undefined (e.g. User | null)
    if (type.isUnion()) {
      const nonNull = type.types.filter(
        t => !(t.getFlags() & (ts.TypeFlags.Null | ts.TypeFlags.Undefined))
      );
      if (nonNull.length === 1) {
        return getDomainTypeInfo(nonNull[0], isArrayElement, depth + 1);
      }
      return null;
    }

    const symbol = type.aliasSymbol || type.getSymbol();
    if (!symbol) return null;
    const name = symbol.getName();
    if (!name || name === '__type' || name === '__object' || name === 'Record' || name === 'Array') {
      return null;
    }

    const decl = symbol.declarations?.[0];
    if (!decl) return null;
    const declFile = decl.getSourceFile().fileName.replace(/\\/g, '/');
    if (declFile.includes('/node_modules/')) return null;

    return { typeKey: `${declFile}::${name}`, isArrayElement };
  }

  function collectDomainTypes(
    type: ts.Type | undefined,
    baseSubPath: string,
    targetEndpointCandidate: string,
    httpMethod: string,
    isArrayElement = false,
    depth = 0
  ) {
    if (!checker || !type || depth > 2) return;
    const direct = getDomainTypeInfo(type, isArrayElement);
    if (direct) {
      discoveredTypeBindings.push({
        typeKey: direct.typeKey,
        targetEndpointCandidate,
        httpMethod,
        subPath: baseSubPath,
        isArrayElement: direct.isArrayElement
      });
      return;
    }

    // Recurse into anonymous wrapper types like { invoices: Invoice[] } or { user: User }
    const symName = type.getSymbol()?.getName();
    if (symName === 'Promise') {
      const args = checker.getTypeArguments(type as ts.TypeReference);
      if (args?.[0]) collectDomainTypes(args[0], baseSubPath, targetEndpointCandidate, httpMethod, isArrayElement, depth);
      return;
    }
    if (symName === '__type' || symName === '__object') {
      for (const prop of checker.getPropertiesOfType(type)) {
        const decl = prop.valueDeclaration || prop.declarations?.[0];
        if (!decl) continue;
        const propType = checker.getTypeOfSymbolAtLocation(prop, decl);
        const nextSub = baseSubPath ? `${baseSubPath}.${prop.getName()}` : prop.getName();
        collectDomainTypes(propType, nextSub, targetEndpointCandidate, httpMethod, false, depth + 1);
      }
    }
  }

  function recordTypeAnchorFromNode(
    node: ts.Node,
    targetEndpointCandidate: string,
    httpMethod: string,
    subPath: string
  ) {
    if (!checker) return;
    try {
      const type = checker.getTypeAtLocation(node);
      collectDomainTypes(type, subPath, targetEndpointCandidate, httpMethod);
    } catch {
      // Ignore TypeChecker errors on partial AST nodes
    }
  }

  function isHttpClientReceiver(objText: string): boolean {
    const lower = objText.toLowerCase();
    return (
      customHttpClients.has(objText) ||
      lower.includes('axios') ||
      lower.includes('http') ||
      lower.includes('api') ||
      lower.includes('client') ||
      lower.includes('request') ||
      lower.includes('fetcher')
    );
  }

  function extractCallEndpointAndMethod(callNode: ts.CallExpression): { endpointCandidate: string; httpMethod: string } | null {
    const expression = callNode.expression;

    // fetch(...)
    if (ts.isIdentifier(expression) && expression.text === 'fetch' && callNode.arguments.length >= 1) {
      const endpointCandidate = extractUrlString(callNode.arguments[0]);
      if (!endpointCandidate) return null;
      let httpMethod = 'GET';
      const options = callNode.arguments[1];
      if (options && ts.isObjectLiteralExpression(options)) {
        for (const property of options.properties) {
          if (
            ts.isPropertyAssignment(property) &&
            property.name &&
            ts.isIdentifier(property.name) &&
            property.name.text === 'method' &&
            ts.isStringLiteral(property.initializer)
          ) {
            httpMethod = property.initializer.text.toUpperCase();
          }
        }
      }
      return { endpointCandidate, httpMethod };
    }

    // axios.get(...) / apiClient.post(...)
    if (ts.isPropertyAccessExpression(expression)) {
      const objText = expression.expression.getText(sourceFile);
      const methodName = expression.name.text.toLowerCase();
      if (
        isHttpClientReceiver(objText) &&
        ['get', 'post', 'put', 'delete', 'patch'].includes(methodName) &&
        callNode.arguments.length >= 1
      ) {
        const rawCandidate = extractUrlString(callNode.arguments[0]);
        if (!rawCandidate) return null;
        const base = customHttpBaseUrls.get(objText);
        const endpointCandidate =
          base && !rawCandidate.startsWith('http')
            ? `${base.replace(/\/+$/, '')}/${rawCandidate.replace(/^\/+/, '')}`
            : rawCandidate;
        return { endpointCandidate, httpMethod: methodName.toUpperCase() };
      }
    }

    return null;
  }

  // Pre-collect imports for cross-file hook/client binding resolution
  if (resolveImportFn) {
    function collectImportMap(n: ts.Node) {
      if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier) && n.importClause) {
        const resolved = resolveImportFn!(filePath, n.moduleSpecifier.text);
        if (resolved) {
          if (n.importClause.name) {
            importedSymbolSource.set(n.importClause.name.text, { resolvedFile: resolved, importedName: 'default' });
          }
          if (n.importClause.namedBindings && ts.isNamedImports(n.importClause.namedBindings)) {
            for (const el of n.importClause.namedBindings.elements) {
              const orig = el.propertyName ? el.propertyName.text : el.name.text;
              importedSymbolSource.set(el.name.text, { resolvedFile: resolved, importedName: orig });
            }
          }
        }
      }
      ts.forEachChild(n, collectImportMap);
    }
    collectImportMap(sourceFile);
  }

  function scanApiCallBindings(node: ts.Node) {

    if (ts.isVariableDeclaration(node) && node.initializer) {

      let callNode: ts.CallExpression | null = null;

      let init = node.initializer;

      while (ts.isParenthesizedExpression(init) || ts.isAwaitExpression(init)) {
        init = init.expression;
      }

      if (ts.isCallExpression(init)) {
        callNode = init;
      } else if (ts.isPropertyAccessExpression(init)) {
        let inner: ts.Expression = init.expression;
        while (ts.isParenthesizedExpression(inner) || ts.isAwaitExpression(inner)) {
          inner = inner.expression;
        }
        if (ts.isCallExpression(inner)) {
          callNode = inner;
        }
      }

      // Detect custom axios.create({ baseURL }) instances
      if (
        callNode &&
        ts.isPropertyAccessExpression(callNode.expression) &&
        callNode.expression.expression.getText(sourceFile) === 'axios' &&
        callNode.expression.name.text === 'create' &&
        ts.isIdentifier(node.name)
      ) {
        customHttpClients.add(node.name.text);
        const cfg = callNode.arguments[0];
        if (cfg && ts.isObjectLiteralExpression(cfg)) {
          for (const prop of cfg.properties) {
            if (
              ts.isPropertyAssignment(prop) &&
              ts.isIdentifier(prop.name) &&
              prop.name.text === 'baseURL'
            ) {
              const baseVal = extractUrlString(prop.initializer);
              if (baseVal) customHttpBaseUrls.set(node.name.text, baseVal);
            }
          }
        }
      }

      // Check cross-file imported hook/client calls:
      // 1) const { data: summaries } = useGetSummaries(...)
      // 2) const { user } = useAuth()
      if (callNode && ts.isIdentifier(callNode.expression) && crossFileBindings) {
        const calledName = callNode.expression.text;
        const impInfo = importedSymbolSource.get(calledName);
        if (impInfo) {
          const directKey = `${impInfo.resolvedFile}::${impInfo.importedName}`;
          const crossBinding = crossFileBindings.get(directKey);
          if (crossBinding) {
            if (ts.isIdentifier(node.name)) {
              setBoundVariable(node.name, {
                varName: node.name.text,
                targetEndpointCandidate: crossBinding.targetEndpointCandidate,
                httpMethod: crossBinding.httpMethod,
                subPath: crossBinding.subPath,
                provenance: crossBinding.provenance || 'HOOK_RETURN'
              });
            } else if (ts.isObjectBindingPattern(node.name)) {
              for (const el of node.name.elements) {
                if (ts.isBindingElement(el) && ts.isIdentifier(el.name)) {
                  const localName = el.name.text;
                  const propName =
                    el.propertyName && ts.isIdentifier(el.propertyName) ? el.propertyName.text : localName;
                  const subPath =
                    propName === 'data'
                      ? crossBinding.subPath
                      : crossBinding.subPath
                        ? `${crossBinding.subPath}.${propName}`
                        : propName;
                  setBoundVariable(el.name, {
                    varName: localName,
                    targetEndpointCandidate: crossBinding.targetEndpointCandidate,
                    httpMethod: crossBinding.httpMethod,
                    subPath,
                    provenance: crossBinding.provenance || 'HOOK_RETURN'
                  });
                }
              }
            }
          } else if (ts.isObjectBindingPattern(node.name)) {
            for (const el of node.name.elements) {
              if (ts.isBindingElement(el) && ts.isIdentifier(el.name)) {
                const localName = el.name.text;
                const propName =
                  el.propertyName && ts.isIdentifier(el.propertyName) ? el.propertyName.text : localName;
                const propKey = `${impInfo.resolvedFile}::${impInfo.importedName}.${propName}`;
                const propBinding = crossFileBindings.get(propKey);
                if (propBinding) {
                  setBoundVariable(el.name, {
                    varName: localName,
                    targetEndpointCandidate: propBinding.targetEndpointCandidate,
                    httpMethod: propBinding.httpMethod,
                    subPath: propBinding.subPath,
                    provenance: propBinding.provenance || 'CONTEXT_PROP'
                  });
                }
              }
            }
          }
        }
      }

      if (callNode) {
        const extracted = extractCallEndpointAndMethod(callNode);
        const endpointCandidate = extracted?.endpointCandidate || null;
        const httpMethod = extracted?.httpMethod || 'GET';

        // Extract type-anchored domain models from generic args: axios.get<User>(...) / useQuery<Summary[]>(...)
        if (endpointCandidate && checker && callNode.typeArguments && callNode.typeArguments.length > 0) {
          try {
            const typeArgNode = callNode.typeArguments[0];
            const t = checker.getTypeFromTypeNode(typeArgNode);
            collectDomainTypes(t, '', endpointCandidate, httpMethod);
          } catch {
            // Ignore type node errors
          }
        }

        if (endpointCandidate) {
          if (ts.isIdentifier(node.name)) {
            const varName = node.name.text;
            setBoundVariable(node.name, {
              varName,
              targetEndpointCandidate: endpointCandidate,
              httpMethod,
              subPath: '',
              provenance: 'DIRECT_CALL'
            });
            recordTypeAnchorFromNode(node.name, endpointCandidate, httpMethod, '');
          } else if (ts.isObjectBindingPattern(node.name)) {
            for (const element of node.name.elements) {
              if (ts.isBindingElement(element) && ts.isIdentifier(element.name)) {
                const localName = element.name.text;
                const propName =
                  element.propertyName && ts.isIdentifier(element.propertyName)
                    ? element.propertyName.text
                    : localName;
                const subPath = propName === 'data' ? '' : propName;
                setBoundVariable(element.name, {
                  varName: localName,
                  targetEndpointCandidate: endpointCandidate,
                  httpMethod,
                  subPath,
                  provenance: 'DIRECT_CALL'
                });
                recordTypeAnchorFromNode(element.name, endpointCandidate, httpMethod, subPath);
              }
            }
          }
        }
      }

      if (
        ts.isPropertyAccessExpression(init) &&
        ts.isIdentifier(init.expression)
      ) {
        const parentMatch = getBoundVariableFromExpr(init.expression);
        const propName = init.name.text;

        if (parentMatch && ts.isIdentifier(node.name)) {
          const parentBinding = parentMatch.binding;
          const subPath =
            parentBinding.subPath
              ? `${parentBinding.subPath}.${propName}`
              : propName === 'data'
                ? ''
                : propName;

          setBoundVariable(node.name, {
            varName: node.name.text,
            targetEndpointCandidate: parentBinding.targetEndpointCandidate,
            httpMethod: parentBinding.httpMethod,
            subPath,
            provenance: parentBinding.provenance
          });
        }
      }

      // const json = await response.json()
      else if (
        ts.isCallExpression(init) &&
        ts.isPropertyAccessExpression(init.expression) &&
        ts.isIdentifier(init.expression.expression)
      ) {
        const parentMatch = getBoundVariableFromExpr(init.expression.expression);
        if (parentMatch && ts.isIdentifier(node.name)) {
          const parentBinding = parentMatch.binding;
          setBoundVariable(node.name, {
            varName: node.name.text,
            targetEndpointCandidate: parentBinding.targetEndpointCandidate,
            httpMethod: parentBinding.httpMethod,
            subPath: parentBinding.subPath,
            provenance: parentBinding.provenance
          });
        }
      }
    }

    // Bind array iteration variables: items.map(item => ...)
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      ['map', 'forEach', 'filter', 'find', 'some', 'every'].includes(node.expression.name.text) &&
      node.arguments.length >= 1
    ) {
      const arrayMatch = getBoundVariableFromExpr(node.expression.expression);
      if (arrayMatch) {
        const parentBinding = arrayMatch.binding;
        const arrayExprText = node.expression.expression.getText(sourceFile).replace(/\?\./g, '.');
        let relPath = arrayExprText.slice(arrayMatch.rootName.length).replace(/^\./, '');
        if (relPath.startsWith('data.')) relPath = relPath.slice(5);
        else if (relPath === 'data') relPath = '';
        const combined = parentBinding.subPath
          ? relPath
            ? `${parentBinding.subPath}.${relPath}`
            : parentBinding.subPath
          : relPath;
        const arraySubPath = combined ? `${combined}[]` : '[]';

        const cb = node.arguments[0];
        if ((ts.isArrowFunction(cb) || ts.isFunctionExpression(cb)) && cb.parameters.length >= 1) {
          const firstParam = cb.parameters[0];
          if (ts.isIdentifier(firstParam.name)) {
            setBoundVariable(firstParam.name, {
              varName: firstParam.name.text,
              targetEndpointCandidate: parentBinding.targetEndpointCandidate,
              httpMethod: parentBinding.httpMethod,
              subPath: arraySubPath,
              provenance: parentBinding.provenance
            });
          }
        }
      }
    }

    // Bind component/function parameters from JSX prop drilling & TypeChecker type anchors
    if (
      (ts.isFunctionDeclaration(node) || ts.isArrowFunction(node) || ts.isFunctionExpression(node)) &&
      node.parameters.length > 0
    ) {
      let fnName = '';
      if (ts.isFunctionDeclaration(node) && node.name) {
        fnName = node.name.text;
      } else if (ts.isVariableDeclaration(node.parent) && ts.isIdentifier(node.parent.name)) {
        fnName = node.parent.name.text;
      }

      const bindParamByKey = (localName: string, propKeyName: string, paramNode: ts.Node) => {
        const paramKey = getBindingKey(paramNode, localName);
        if (boundVariablesMap.has(paramKey)) return;

        // 1. Check JSX prop bindings
        if (context?.propBindings) {
          const specificKey = fnName ? `${filePath}::${fnName}.${propKeyName}` : '';
          const filePropKey = `${filePath}::${propKeyName}`;
          const matchedProp =
            (specificKey && context.propBindings.get(specificKey)) ||
            context.propBindings.get(filePropKey);
          if (matchedProp) {
            setBoundVariable(paramNode, {
              varName: localName,
              targetEndpointCandidate: matchedProp.targetEndpointCandidate,
              httpMethod: matchedProp.httpMethod,
              subPath: matchedProp.subPath,
              provenance: 'JSX_PROP'
            });
            return;
          }
        }

        // 2. Check TypeChecker domain-type anchors
        if (checker && context?.typeBindings && context.typeBindings.size > 0) {
          try {
            const t = checker.getTypeAtLocation(paramNode);
            const info = getDomainTypeInfo(t);
            if (info && context.typeBindings.has(info.typeKey)) {
              const tb = context.typeBindings.get(info.typeKey)!;
              const subPath =
                tb.isArrayElement && !info.isArrayElement
                  ? tb.subPath
                    ? `${tb.subPath}[]`
                    : '[]'
                  : tb.subPath;
              setBoundVariable(paramNode, {
                varName: localName,
                targetEndpointCandidate: tb.targetEndpointCandidate,
                httpMethod: tb.httpMethod,
                subPath,
                provenance: 'TYPE_ANCHOR'
              });
            }
          } catch {
            // Ignore TypeChecker errors
          }
        }
      };

      for (const param of node.parameters) {
        if (ts.isIdentifier(param.name)) {
          bindParamByKey(param.name.text, param.name.text, param.name);
        } else if (ts.isObjectBindingPattern(param.name)) {
          for (const el of param.name.elements) {
            if (ts.isBindingElement(el) && ts.isIdentifier(el.name)) {
              const localName = el.name.text;
              const propKey =
                el.propertyName && ts.isIdentifier(el.propertyName) ? el.propertyName.text : localName;
              bindParamByKey(localName, propKey, el.name);
            }
          }
        }
      }
    }

    ts.forEachChild(node, scanApiCallBindings);
  }

  scanApiCallBindings(sourceFile);

  // Track setter/context forwarding calls: e.g. const { login } = useAuth(); login(data.user);
  const hookDestructuredSetters = new Map<string, { resolvedFile: string; hookName: string }>();
  if (resolveImportFn) {
    function collectHookSetters(n: ts.Node) {
      if (
        ts.isVariableDeclaration(n) &&
        ts.isObjectBindingPattern(n.name) &&
        n.initializer &&
        ts.isCallExpression(n.initializer) &&
        ts.isIdentifier(n.initializer.expression)
      ) {
        const hookName = n.initializer.expression.text;
        const impInfo = importedSymbolSource.get(hookName);
        if (impInfo) {
          for (const el of n.name.elements) {
            if (ts.isBindingElement(el) && ts.isIdentifier(el.name)) {
              hookDestructuredSetters.set(el.name.text, {
                resolvedFile: impInfo.resolvedFile,
                hookName: impInfo.importedName
              });
            }
          }
        }
      }
      if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.arguments.length >= 1) {
        const fnName = n.expression.text;
        const targetHook =
          hookDestructuredSetters.get(fnName) ||
          (importedSymbolSource.has(fnName)
            ? { resolvedFile: importedSymbolSource.get(fnName)!.resolvedFile, hookName: importedSymbolSource.get(fnName)!.importedName }
            : null);

        if (targetHook) {
          for (const arg of n.arguments) {
            const match = getBoundVariableFromExpr(arg);
            if (match) {
              const b = match.binding;
              const argText = arg.getText(sourceFile).replace(/\?\./g, '.');
              let rel = argText.slice(match.rootName.length).replace(/^\./, '');
              if (rel.startsWith('data.')) rel = rel.slice(5);
              else if (rel === 'data') rel = '';
              const subPath = b.subPath ? (rel ? `${b.subPath}.${rel}` : b.subPath) : rel;
              forwardedSetterCalls.push({
                targetFile: targetHook.resolvedFile,
                hookOrSetterName: fnName,
                targetEndpointCandidate: b.targetEndpointCandidate,
                httpMethod: b.httpMethod,
                subPath
              });
            }
          }
        }
      }
      ts.forEachChild(n, collectHookSetters);
    }
    collectHookSetters(sourceFile);
  }

  // Collect exported hook / wrapper bindings for cross-file propagation
  function collectExportedBindings(n: ts.Node) {
    const isExported =
      ts.canHaveModifiers(n) &&
      ts.getModifiers(n)?.some(m => m.kind === ts.SyntaxKind.ExportKeyword);

    if (!isExported) {
      ts.forEachChild(n, collectExportedBindings);
      return;
    }

    const inspectBody = (exportName: string, bodyNode: ts.Node) => {
      let matchedBinding: BoundApiVariable | null = null;
      function findReturnOrCall(inner: ts.Node) {
        if (matchedBinding) return;
        if (ts.isReturnStatement(inner) && inner.expression) {
          const expr = ts.isAsExpression(inner.expression) ? inner.expression.expression : inner.expression;
          const match = getBoundVariableFromExpr(expr);
          if (match) {
            const b = match.binding;
            const exprText = expr.getText(sourceFile).replace(/\?\./g, '.');
            let rel = exprText.slice(match.rootName.length).replace(/^\./, '');
            if (rel.startsWith('data.')) rel = rel.slice(5);
            else if (rel === 'data') rel = '';
            const subPath = b.subPath ? (rel ? `${b.subPath}.${rel}` : b.subPath) : rel;
            matchedBinding = {
              varName: exportName,
              targetEndpointCandidate: b.targetEndpointCandidate,
              httpMethod: b.httpMethod,
              subPath,
              provenance: b.provenance
            };
          }
        }
        ts.forEachChild(inner, findReturnOrCall);
      }
      findReturnOrCall(bodyNode);

      if (!matchedBinding && boundVariablesMap.size === 1) {
        const only = Array.from(boundVariablesMap.values())[0];
        matchedBinding = {
          varName: exportName,
          targetEndpointCandidate: only.targetEndpointCandidate,
          httpMethod: only.httpMethod,
          subPath: only.subPath
        };
      }

      if (matchedBinding) {
        exportedBindings.push({
          exportName,
          targetEndpointCandidate: matchedBinding.targetEndpointCandidate,
          httpMethod: matchedBinding.httpMethod,
          subPath: matchedBinding.subPath
        });
      }
    };

    if (ts.isFunctionDeclaration(n) && n.name) {
      inspectBody(n.name.text, n);
    } else if (ts.isVariableStatement(n)) {
      for (const decl of n.declarationList.declarations) {
        if (ts.isIdentifier(decl.name) && decl.initializer) {
          inspectBody(decl.name.text, decl.initializer);
        }
      }
    }
    ts.forEachChild(n, collectExportedBindings);
  }
  collectExportedBindings(sourceFile);

  // ---------------------------------------------------------
  // SECOND PASS
  // Imports / API calls / field usages
  // ---------------------------------------------------------

  function visit(node: ts.Node) {

    // -------------------------------------------------------
    // Imports
    // -------------------------------------------------------

    if (ts.isImportDeclaration(node)) {

      const moduleSpecifier =
        node.moduleSpecifier;

      if (ts.isStringLiteral(moduleSpecifier)) {

        const importedPath =
          moduleSpecifier.text;

        const line =
          getLineNumber(node.getStart(sourceFile));

        const symbols: string[] = [];

        if (node.importClause) {

          if (node.importClause.name) {
            symbols.push(
              node.importClause.name.text
            );
          }

          if (
            node.importClause.namedBindings &&
            ts.isNamedImports(
              node.importClause.namedBindings
            )
          ) {

            for (
              const spec of
              node.importClause.namedBindings.elements
            ) {
              symbols.push(spec.name.text);
            }
          }
        }

        imports.push({
          sourceFilePath: filePath,
          lineNumber: line,
          snippet:
            (lines[line - 1] || '').trim(),
          importedPath,
          importedSymbols: symbols
        });
      }
    }

    // -------------------------------------------------------
    // API Calls
    // -------------------------------------------------------

    if (ts.isCallExpression(node)) {

      const expr = node.expression;

      // fetch(...)
      if (
        ts.isIdentifier(expr) &&
        expr.text === 'fetch' &&
        node.arguments.length >= 1
      ) {

        const urlText =
          extractUrlString(node.arguments[0]);

        if (urlText) {

          const line =
            getLineNumber(
              node.getStart(sourceFile)
            );

          let httpMethod = 'GET';

          const options = node.arguments[1];

          if (
            options &&
            ts.isObjectLiteralExpression(options)
          ) {

            for (
              const property of
              options.properties
            ) {

              if (
                ts.isPropertyAssignment(property) &&
                ts.isIdentifier(property.name) &&
                property.name.text === 'method' &&
                ts.isStringLiteral(property.initializer)
              ) {

                httpMethod =
                  property.initializer.text.toUpperCase();
              }
            }
          }

          calls.push({
            sourceFilePath: filePath,
            lineNumber: line,
            snippet:
              (lines[line - 1] || '').trim(),
            targetEndpointCandidate: urlText,
            httpMethod
          });
        }
      }

      // axios.get / api.get / http.get
      if (
        ts.isPropertyAccessExpression(expr)
      ) {

        const objText =
          expr.expression.getText(sourceFile);

        const methodName =
          expr.name.text.toLowerCase();

        if (
          isHttpClientReceiver(objText) &&
          ['get', 'post', 'put', 'delete', 'patch'].includes(
            methodName
          ) &&
          node.arguments.length >= 1
        ) {

          const urlText =
            extractUrlString(node.arguments[0]);

          if (urlText) {

            const line =
              getLineNumber(
                node.getStart(sourceFile)
              );

            calls.push({
              sourceFilePath: filePath,
              lineNumber: line,
              snippet:
                (lines[line - 1] || '').trim(),
              targetEndpointCandidate: urlText,
              httpMethod:
                methodName.toUpperCase()
            });
          }
        }
      }
    }

    // -------------------------------------------------------
    // Property access
    //
    // data.user.name
    // response.data.user.name
    // -------------------------------------------------------

    if (ts.isPropertyAccessExpression(node)) {

      const fullExpressionText =
        node.getText(sourceFile);

      const rootObjectText =
        node.expression.getText(sourceFile);

      const rootIdent =
        rootObjectText.split('.')[0];

      const propName =
        node.name.text;

      const STANDARD_JS_METHODS = new Set([
        'length',
        'push',
        'map',
        'forEach',
        'filter',
        'find',
        'some',
        'every',
        'then',
        'catch',
        'json',
        'send',
        'listen',
        'use',
        'get',
        'post',
        'trim',
        'split',
        'toLowerCase',
        'toUpperCase'
      ]);

      const isStandardJsMethod = STANDARD_JS_METHODS.has(propName);

      // Only record the outermost property access in a chain (e.g. data.user.email -> user.email,
      // skipping the intermediate data.user node), and skip spread expressions handled below.
      const isIntermediateInChain =
        ts.isPropertyAccessExpression(node.parent) &&
        node.parent.expression === node &&
        !STANDARD_JS_METHODS.has(node.parent.name.text);

      const isInsideSpread =
        ts.isSpreadAssignment(node.parent) && node.parent.expression === node;

      const isExpressResStatusCall =
        (
          rootObjectText.startsWith('res') ||
          rootObjectText.startsWith('res.')
        ) &&
        propName === 'status' &&
        ts.isCallExpression(node.parent);

      if (
        !isStandardJsMethod &&
        !isIntermediateInChain &&
        !isInsideSpread &&
        !isExpressResStatusCall &&
        !rootObjectText.startsWith('req.') &&
        !rootObjectText.includes('console')
      ) {

        const line =
          getLineNumber(
            node.getStart(sourceFile)
          );

        const match = getBoundVariableFromExpr(node);
        if (match) {
          const binding = match.binding;

          let fieldPath =
            fullExpressionText
              .slice(match.rootName.length)
              .replace(/\?\./g, '.')
              .replace(/^\./, '');

          if (fieldPath.startsWith('data.')) {
            fieldPath =
              fieldPath.slice(5);
          }

          if (binding.subPath) {
            fieldPath =
              `${binding.subPath}.${fieldPath}`;
          }

          const dedupeKey = `${line}::${fieldPath}`;
          if (!seenFieldUsages.has(dedupeKey)) {
            seenFieldUsages.add(dedupeKey);
            fieldUsages.push({
              sourceFilePath: filePath,
              lineNumber: line,
              snippet:
                (lines[line - 1] || '').trim(),
              fieldName: propName,
              fieldPath,
              objectName: rootObjectText,
              targetEndpointCandidate:
                binding.targetEndpointCandidate,
              targetHttpMethod:
                binding.httpMethod,
              isBoundToApi: true,
              provenance: binding.provenance
            });
          }
        }
      }
    }

    // -------------------------------------------------------
    // Destructuring
    //
    // const { name, email } = data.user
    // -------------------------------------------------------

    if (
      ts.isVariableDeclaration(node) &&
      node.name &&
      ts.isObjectBindingPattern(node.name) &&
      node.initializer
    ) {

      const match = getBoundVariableFromExpr(node.initializer);

      if (match) {
        const binding = match.binding;
        const initText = node.initializer.getText(sourceFile);

        let basePath =
          initText
            .slice(match.rootName.length)
            .replace(/\?\./g, '.')
            .replace(/^\./, '');

        if (binding.subPath) {
          basePath =
            basePath
              ? `${binding.subPath}.${basePath}`
              : binding.subPath;
        }

        const line =
          getLineNumber(
            node.getStart(sourceFile)
          );

        for (
          const element of node.name.elements
        ) {
          if (
            ts.isBindingElement(element) &&
            ts.isIdentifier(element.name)
          ) {
            const propName =
              element.propertyName &&
              ts.isIdentifier(element.propertyName)
                ? element.propertyName.text
                : element.name.text;

            const fieldPath =
              basePath
                ? `${basePath}.${propName}`
                : propName;

            fieldUsages.push({
              sourceFilePath: filePath,
              lineNumber: line,
              snippet:
                (lines[line - 1] || '').trim(),
              fieldName: propName,
              fieldPath,
              objectName: initText,
              targetEndpointCandidate:
                binding.targetEndpointCandidate,
              targetHttpMethod:
                binding.httpMethod,
              isBoundToApi: true,
              provenance: binding.provenance
            });
          }
        }
      }
    }

    // -------------------------------------------------------
    // NEW:
    //
    // login({
    //   ...data.user
    // })
    //
    // We don't know which exact field will eventually be used,
    // so record it as user.*.
    // -------------------------------------------------------

    if (
      ts.isSpreadAssignment(node) &&
      node.expression
    ) {
      const match = getBoundVariableFromExpr(node.expression);
      if (match) {
        const binding = match.binding;
        const expressionText = node.expression.getText(sourceFile);

        let fieldPath =
          expressionText
            .slice(match.rootName.length)
            .replace(/\?\./g, '.')
            .replace(/^\./, '');

        if (fieldPath.startsWith('data.')) {
          fieldPath =
            fieldPath.slice(5);
        }

        if (binding.subPath) {
          fieldPath =
            fieldPath
              ? `${binding.subPath}.${fieldPath}`
              : binding.subPath;
        }

        const wildcardPath =
          fieldPath
            ? `${fieldPath}.*`
            : '*';

        const line =
          getLineNumber(
            node.getStart(sourceFile)
          );

        fieldUsages.push({
          sourceFilePath: filePath,
          lineNumber: line,
          snippet:
            (lines[line - 1] || '').trim(),
          fieldName: '*',
          fieldPath: wildcardPath,
          objectName: expressionText,
          targetEndpointCandidate:
            binding.targetEndpointCandidate,
          targetHttpMethod:
            binding.httpMethod,
          isBoundToApi: true,
          provenance: binding.provenance
        });
      }
    }

    // -------------------------------------------------------
    // JSX Prop Drilling: <SummaryCard summary={item} />
    // -------------------------------------------------------
    if (
      resolveImportFn &&
      (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) &&
      ts.isIdentifier(node.tagName)
    ) {
      const compName = node.tagName.text;
      const impInfo = importedSymbolSource.get(compName);
      if (impInfo) {
        for (const attr of node.attributes.properties) {
          if (
            ts.isJsxAttribute(attr) &&
            ts.isIdentifier(attr.name) &&
            attr.initializer &&
            ts.isJsxExpression(attr.initializer) &&
            attr.initializer.expression
          ) {
            const propName = attr.name.text;
            const match = getBoundVariableFromExpr(attr.initializer.expression);
            if (match) {
              const b = match.binding;
              const exprText = attr.initializer.expression.getText(sourceFile).replace(/\?\./g, '.');
              let rel = exprText.slice(match.rootName.length).replace(/^\./, '');
              if (rel.startsWith('data.')) rel = rel.slice(5);
              else if (rel === 'data') rel = '';
              const subPath = b.subPath ? (rel ? `${b.subPath}.${rel}` : b.subPath) : rel;
              forwardedPropBindings.push({
                targetFile: impInfo.resolvedFile,
                componentName: impInfo.importedName === 'default' ? compName : impInfo.importedName,
                propName,
                targetEndpointCandidate: b.targetEndpointCandidate,
                httpMethod: b.httpMethod,
                subPath
              });
            }
          }
        }
      }
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);

  return {
    filePath,
    serviceId,
    calls,
    fieldUsages,
    imports,
    exportedBindings,
    forwardedSetterCalls,
    forwardedPropBindings,
    discoveredTypeBindings
  };
}