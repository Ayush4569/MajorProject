import ts from 'typescript';
import fs from 'fs';

export interface ExtractedCall {
  sourceFilePath: string;
  lineNumber: number;
  snippet: string;
  targetEndpointCandidate: string;
  httpMethod: string;
}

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
}

export interface ExtractedImport {
  sourceFilePath: string;
  lineNumber: number;
  snippet: string;
  importedPath: string;
  importedSymbols: string[];
}

export interface FileAnalysisResult {
  filePath: string;
  serviceId: string;
  calls: ExtractedCall[];
  fieldUsages: ExtractedFieldUsage[];
  imports: ExtractedImport[];
}

interface BoundApiVariable {
  varName: string;
  targetEndpointCandidate: string;
  httpMethod: string;
  subPath: string;
}

export function extractDependenciesFromFile(
  filePath: string,
  serviceId: string
): FileAnalysisResult {

  const calls: ExtractedCall[] = [];
  const fieldUsages: ExtractedFieldUsage[] = [];
  const imports: ExtractedImport[] = [];

  if (!fs.existsSync(filePath)) {
    return {
      filePath,
      serviceId,
      calls,
      fieldUsages,
      imports
    };
  }

  const sourceText = fs.readFileSync(filePath, 'utf-8');

  const sourceFile = ts.createSourceFile(
    filePath,
    sourceText,
    ts.ScriptTarget.Latest,
    true
  );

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
  // Detect API calls and response bindings
  // ---------------------------------------------------------

  const boundVariablesMap =
    new Map<string, BoundApiVariable>();

  function scanApiCallBindings(node: ts.Node) {

    if (ts.isVariableDeclaration(node) && node.initializer) {

      let callNode: ts.CallExpression | null = null;

      let init = node.initializer;

      if (ts.isAwaitExpression(init)) {
        init = init.expression;
      }

      if (ts.isCallExpression(init)) {
        callNode = init;
      }
      else if (
        ts.isPropertyAccessExpression(init) &&
        ts.isCallExpression(init.expression)
      ) {
        callNode = init.expression;
      }

      if (callNode) {

        let endpointCandidate: string | null = null;
        let httpMethod = 'GET';

        const expression = callNode.expression;

        // fetch(...)
        if (
          ts.isIdentifier(expression) &&
          expression.text === 'fetch' &&
          callNode.arguments.length >= 1
        ) {

          endpointCandidate =
            extractUrlString(callNode.arguments[0]);

          const options = callNode.arguments[1];

          if (
            options &&
            ts.isObjectLiteralExpression(options)
          ) {

            for (const property of options.properties) {

              if (
                ts.isPropertyAssignment(property) &&
                property.name &&
                ts.isIdentifier(property.name) &&
                property.name.text === 'method' &&
                ts.isStringLiteral(property.initializer)
              ) {
                httpMethod =
                  property.initializer.text.toUpperCase();
              }
            }
          }
        }

        // axios.get(...)
        else if (
          ts.isPropertyAccessExpression(expression)
        ) {

          const objText =
            expression.expression.getText(sourceFile);

          const methodName =
            expression.name.text.toLowerCase();

          if (
            (
              objText.includes('axios') ||
              objText.includes('http') ||
              objText.includes('api')
            ) &&
            ['get', 'post', 'put', 'delete', 'patch'].includes(
              methodName
            ) &&
            callNode.arguments.length >= 1
          ) {

            endpointCandidate =
              extractUrlString(callNode.arguments[0]);

            httpMethod =
              methodName.toUpperCase();
          }
        }

        if (
          endpointCandidate &&
          ts.isIdentifier(node.name)
        ) {

          const varName = node.name.text;

          boundVariablesMap.set(
            varName,
            {
              varName,
              targetEndpointCandidate:
                endpointCandidate,
              httpMethod,
              subPath: ''
            }
          );
        }
      }

      // ---------------------------------------------------
      // Alias bindings
      //
      // const user = data.user
      // const payload = response.data
      // ---------------------------------------------------

      if (
        ts.isPropertyAccessExpression(init) &&
        ts.isIdentifier(init.expression)
      ) {

        const parentVar =
          init.expression.text;

        const propName =
          init.name.text;

        if (boundVariablesMap.has(parentVar)) {

          const parentBinding =
            boundVariablesMap.get(parentVar)!;

          const subPath =
            parentBinding.subPath
              ? `${parentBinding.subPath}.${propName}`
              : propName === 'data'
                ? ''
                : propName;

          boundVariablesMap.set(
            node.name.getText(sourceFile),
            {
              varName: node.name.getText(sourceFile),
              targetEndpointCandidate:
                parentBinding.targetEndpointCandidate,
              httpMethod:
                parentBinding.httpMethod,
              subPath
            }
          );
        }
      }

      // const json = await response.json()
      else if (
        ts.isCallExpression(init) &&
        ts.isPropertyAccessExpression(init.expression) &&
        ts.isIdentifier(init.expression.expression)
      ) {

        const parentVar =
          init.expression.expression.text;

        if (boundVariablesMap.has(parentVar)) {

          const parentBinding =
            boundVariablesMap.get(parentVar)!;

          boundVariablesMap.set(
            node.name.getText(sourceFile),
            {
              varName: node.name.getText(sourceFile),
              targetEndpointCandidate:
                parentBinding.targetEndpointCandidate,
              httpMethod:
                parentBinding.httpMethod,
              subPath:
                parentBinding.subPath
            }
          );
        }
      }
    }

    ts.forEachChild(node, scanApiCallBindings);
  }

  scanApiCallBindings(sourceFile);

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
          (
            objText.includes('axios') ||
            objText.includes('http') ||
            objText.includes('api')
          ) &&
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

      const isStandardJsMethod =
        [
          'length',
          'push',
          'map',
          'forEach',
          'then',
          'catch',
          'json',
          'send',
          'listen',
          'use',
          'get',
          'post'
        ].includes(propName);

      const isExpressResStatusCall =
        (
          rootObjectText.startsWith('res') ||
          rootObjectText.startsWith('res.')
        ) &&
        propName === 'status' &&
        ts.isCallExpression(node.parent);

      if (
        !isStandardJsMethod &&
        !isExpressResStatusCall &&
        !rootObjectText.startsWith('req.') &&
        !rootObjectText.includes('console')
      ) {

        const line =
          getLineNumber(
            node.getStart(sourceFile)
          );

        if (boundVariablesMap.has(rootIdent)) {

          const binding =
            boundVariablesMap.get(rootIdent)!;

          let fieldPath =
            fullExpressionText
              .slice(rootIdent.length)
              .replace(/^\./, '');

          if (fieldPath.startsWith('data.')) {
            fieldPath =
              fieldPath.slice(5);
          }

          if (binding.subPath) {
            fieldPath =
              `${binding.subPath}.${fieldPath}`;
          }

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
            isBoundToApi: true
          });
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

      const initText =
        node.initializer.getText(sourceFile);

      const rootIdent =
        initText.split('.')[0];

      if (boundVariablesMap.has(rootIdent)) {

        const binding =
          boundVariablesMap.get(rootIdent)!;

        let basePath =
          initText
            .slice(rootIdent.length)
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
              isBoundToApi: true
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

      const expressionText =
        node.expression.getText(sourceFile);

      const rootIdent =
        expressionText.split('.')[0];

      if (boundVariablesMap.has(rootIdent)) {

        const binding =
          boundVariablesMap.get(rootIdent)!;

        let fieldPath =
          expressionText
            .slice(rootIdent.length)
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
          isBoundToApi: true
        });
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
    imports
  };
}