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
  objectName: string;
}

export interface FileAnalysisResult {
  filePath: string;
  serviceId: string;
  calls: ExtractedCall[];
  fieldUsages: ExtractedFieldUsage[];
}

export function extractDependenciesFromFile(filePath: string, serviceId: string): FileAnalysisResult {
  const calls: ExtractedCall[] = [];
  const fieldUsages: ExtractedFieldUsage[] = [];

  if (!fs.existsSync(filePath)) {
    return { filePath, serviceId, calls, fieldUsages };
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
    const { line } = sourceFile.getLineAndCharacterOfPosition(pos);
    return line + 1;
  }

  function visit(node: ts.Node) {
    // 1. Detect HTTP / API Calls: axios.get, axios.post, fetch(...)
    if (ts.isCallExpression(node)) {
      const expr = node.expression;

      // fetch('http://...')
      if (ts.isIdentifier(expr) && expr.text === 'fetch' && node.arguments.length >= 1) {
        const arg = node.arguments[0];
        const urlText = extractUrlString(arg);
        if (urlText) {
          const line = getLineNumber(node.getStart(sourceFile));
          calls.push({
            sourceFilePath: filePath,
            lineNumber: line,
            snippet: (lines[line - 1] || '').trim(),
            targetEndpointCandidate: urlText,
            httpMethod: 'GET'
          });
        }
      }

      // axios.get(...), axios.post(...)
      if (ts.isPropertyAccessExpression(expr)) {
        const objText = expr.expression.getText(sourceFile);
        const methodName = expr.name.text.toLowerCase();

        if (objText.includes('axios') || objText.includes('http')) {
          if (['get', 'post', 'put', 'delete', 'patch'].includes(methodName) && node.arguments.length >= 1) {
            const urlText = extractUrlString(node.arguments[0]);
            if (urlText) {
              const line = getLineNumber(node.getStart(sourceFile));
              calls.push({
                sourceFilePath: filePath,
                lineNumber: line,
                snippet: (lines[line - 1] || '').trim(),
                targetEndpointCandidate: urlText,
                httpMethod: methodName.toUpperCase()
              });
            }
          }
        }
      }
    }

    // 2. Detect Property Access Field Usages (e.g. payment.status, res.data.status, statusInfo.status)
    if (ts.isPropertyAccessExpression(node)) {
      const fieldName = node.name.text;
      const objectName = node.expression.getText(sourceFile);

      // Filter out standard JS methods like length, push, map, log, json, send, etc.
      const isStandardJsMethod = ['length', 'push', 'map', 'forEach', 'then', 'catch', 'json', 'send', 'listen', 'use', 'get', 'post'].includes(fieldName);
      const isExpressResStatusCall = (objectName.startsWith('res') || objectName.startsWith('res.')) && fieldName === 'status' && ts.isCallExpression(node.parent);

      if (!isStandardJsMethod && !isExpressResStatusCall && !objectName.startsWith('req.') && !objectName.includes('console')) {
        const line = getLineNumber(node.getStart(sourceFile));
        fieldUsages.push({
          sourceFilePath: filePath,
          lineNumber: line,
          snippet: (lines[line - 1] || '').trim(),
          fieldName,
          objectName
        });
      }
    }

    // 3. Detect Destructuring Field Usages (e.g. const { status, amount } = payment)
    if (ts.isVariableDeclaration(node) && node.name && ts.isObjectBindingPattern(node.name)) {
      const objName = node.initializer ? node.initializer.getText(sourceFile) : '';
      for (const element of node.name.elements) {
        if (ts.isBindingElement(element) && ts.isIdentifier(element.name)) {
          const fieldName = element.name.text;
          const line = getLineNumber(node.getStart(sourceFile));
          fieldUsages.push({
            sourceFilePath: filePath,
            lineNumber: line,
            snippet: (lines[line - 1] || '').trim(),
            fieldName,
            objectName: objName || 'destructuredObject'
          });
        }
      }
    }

    ts.forEachChild(node, visit);
  }

  function extractUrlString(node: ts.Node): string | null {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      return node.text;
    }
    if (ts.isTemplateExpression(node)) {
      // reconstruct template string pattern, e.g. http://localhost:4000/payments/${id} -> /payments/:id
      let text = node.head.text;
      for (const span of node.templateSpans) {
        text += ':param' + span.literal.text;
      }
      return text;
    }
    return null;
  }

  visit(sourceFile);
  return { filePath, serviceId, calls, fieldUsages };
}
