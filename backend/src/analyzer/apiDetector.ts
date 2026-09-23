import ts from 'typescript';
import fs from 'fs';

export interface DetectedAPI {
  id: string;
  serviceId: string;
  endpoint: string;
  method: string;
  responseFields: string[];
  filePath: string;
  lineNumber: number;
  snippet: string;
}

const ROUTE_METHODS = new Set(['get', 'post', 'put', 'delete', 'patch', 'all', 'head']);

export function detectAPIsInFile(filePath: string, serviceId: string): DetectedAPI[] {
  if (!fs.existsSync(filePath)) return [];

  const sourceText = fs.readFileSync(filePath, 'utf-8');
  const sourceFile = ts.createSourceFile(
    filePath,
    sourceText,
    ts.ScriptTarget.Latest,
    true
  );

  const detectedAPIs: DetectedAPI[] = [];
  const fileLevelFields = new Set<string>();

  function getLineNumber(pos: number): number {
    const { line } = sourceFile.getLineAndCharacterOfPosition(pos);
    return line + 1;
  }

  // Pre-pass: collect fields from Interface & Type alias definitions and Object Literals in the file
  function prepass(node: ts.Node) {
    if (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) {
      if (ts.isInterfaceDeclaration(node)) {
        for (const member of node.members) {
          if (ts.isPropertySignature(member) && ts.isIdentifier(member.name)) {
            fileLevelFields.add(member.name.text);
          }
        }
      }
    } else if (ts.isObjectLiteralExpression(node)) {
      for (const prop of node.properties) {
        if (ts.isPropertyAssignment(prop) && ts.isIdentifier(prop.name)) {
          fileLevelFields.add(prop.name.text);
        } else if (ts.isShorthandPropertyAssignment(prop)) {
          fileLevelFields.add(prop.name.text);
        }
      }
    }
    ts.forEachChild(node, prepass);
  }

  prepass(sourceFile);

  function visit(node: ts.Node) {
    if (ts.isCallExpression(node)) {
      const expression = node.expression;

      if (ts.isPropertyAccessExpression(expression)) {
        const methodName = expression.name.text.toLowerCase();

        if (ROUTE_METHODS.has(methodName) && node.arguments.length >= 2) {
          const firstArg = node.arguments[0];

          if (ts.isStringLiteral(firstArg) || ts.isNoSubstitutionTemplateLiteral(firstArg)) {
            const endpoint = firstArg.text;
            const httpMethod = methodName.toUpperCase();

            const routeHandler = node.arguments[1];
            const responseFieldsSet = new Set<string>();

            if (routeHandler) {
              function extractFields(n: ts.Node) {
                if (ts.isObjectLiteralExpression(n)) {
                  for (const prop of n.properties) {
                    if (ts.isPropertyAssignment(prop) && ts.isIdentifier(prop.name)) {
                      responseFieldsSet.add(prop.name.text);
                    } else if (ts.isShorthandPropertyAssignment(prop)) {
                      responseFieldsSet.add(prop.name.text);
                    }
                  }
                }
                ts.forEachChild(n, extractFields);
              }
              extractFields(routeHandler);
            }

            // Include prepassed file level fields if route fields are scarce
            if (responseFieldsSet.size === 0 && fileLevelFields.size > 0) {
              fileLevelFields.forEach(f => responseFieldsSet.add(f));
            }

            // Default fallback
            if (responseFieldsSet.size === 0) {
              responseFieldsSet.add('id');
              responseFieldsSet.add('status');
            }

            const responseFields = Array.from(responseFieldsSet);
            const pos = node.getStart(sourceFile);
            const lineNumber = getLineNumber(pos);
            const apiId = `${serviceId}:${httpMethod}:${endpoint}`;

            const lineText = sourceText.split('\n')[lineNumber - 1] || node.getText(sourceFile).split('\n')[0];

            detectedAPIs.push({
              id: apiId,
              serviceId,
              endpoint,
              method: httpMethod,
              responseFields,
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
