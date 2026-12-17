import ts from 'typescript';

export interface SchemaNode {
  type:
    | 'object'
    | 'array'
    | 'string'
    | 'number'
    | 'boolean'
    | 'null'
    | 'union'
    | 'empty'
    | 'unknown';
  optional?: boolean;
  nullable?: boolean;
  properties?: Record<string, SchemaNode>;
  items?: SchemaNode;
  oneOf?: SchemaNode[];
}

const IGNORED_OPTION_PROPERTIES = new Set([
  'extended', 'credentials', 'allowedheaders', 'methods', 'origin',
  'responsetime', 'recursive', 'flags', 'stream', 'date', 'url',
  'method', 'use', 'listen', 'next', 'express', 'cors', 'morgan'
]);

/**
 * Infer a recursive SchemaNode from a TypeScript compiler Type.
 */
export function inferSchemaFromType(
  type: ts.Type,
  checker: ts.TypeChecker,
  depth = 0,
  seen = new Set<ts.Type>()
): SchemaNode {
  if (depth > 5 || seen.has(type)) {
    return { type: 'unknown' };
  }

  const flags = type.getFlags();

  if (flags & ts.TypeFlags.Any || flags & ts.TypeFlags.Unknown) {
    return { type: 'unknown' };
  }
  if (flags & ts.TypeFlags.Void || flags & ts.TypeFlags.Never) {
    return { type: 'empty' };
  }
  if (flags & ts.TypeFlags.Undefined) {
    return { type: 'null', optional: true };
  }
  if (flags & ts.TypeFlags.Null) {
    return { type: 'null', nullable: true };
  }
  if (flags & ts.TypeFlags.StringLike) {
    return { type: 'string' };
  }
  if (flags & ts.TypeFlags.NumberLike) {
    return { type: 'number' };
  }
  if (flags & ts.TypeFlags.BooleanLike) {
    return { type: 'boolean' };
  }

  // Unwrap Promise<T>
  const symbolName = type.getSymbol()?.getName();
  if (symbolName === 'Promise') {
    const typeArgs = checker.getTypeArguments(type as ts.TypeReference);
    if (typeArgs && typeArgs.length > 0) {
      return inferSchemaFromType(typeArgs[0], checker, depth, seen);
    }
  }

  // Union types (e.g. User | null, string | number)
  if (type.isUnion()) {
    let nullable = false;
    let optional = false;
    const nonNullTypes: ts.Type[] = [];

    for (const sub of type.types) {
      const subFlags = sub.getFlags();
      if (subFlags & ts.TypeFlags.Null) {
        nullable = true;
      } else if (subFlags & ts.TypeFlags.Undefined) {
        optional = true;
      } else {
        nonNullTypes.push(sub);
      }
    }

    if (nonNullTypes.length === 0) {
      return { type: 'null', nullable, optional };
    }

    if (nonNullTypes.length === 1) {
      const inner = inferSchemaFromType(nonNullTypes[0], checker, depth, seen);
      return {
        ...inner,
        ...(nullable ? { nullable: true } : {}),
        ...(optional ? { optional: true } : {})
      };
    }

    // Collapse boolean literal union (true | false) -> boolean
    if (nonNullTypes.every(t => t.getFlags() & ts.TypeFlags.BooleanLiteral)) {
      return { type: 'boolean', ...(nullable ? { nullable: true } : {}), ...(optional ? { optional: true } : {}) };
    }

    return {
      type: 'union',
      ...(nullable ? { nullable: true } : {}),
      ...(optional ? { optional: true } : {}),
      oneOf: nonNullTypes.slice(0, 6).map(t => inferSchemaFromType(t, checker, depth + 1, seen))
    };
  }

  // Array types
  if (checker.isArrayType(type)) {
    const typeArgs = checker.getTypeArguments(type as ts.TypeReference);
    const elemType = typeArgs && typeArgs.length > 0 ? typeArgs[0] : undefined;
    seen.add(type);
    const items = elemType ? inferSchemaFromType(elemType, checker, depth + 1, seen) : { type: 'unknown' as const };
    seen.delete(type);
    return { type: 'array', items };
  }

  // Object / Interface types
  const props = checker.getPropertiesOfType(type);
  if (props.length > 0 && !(flags & ts.TypeFlags.StringLike) && !(flags & ts.TypeFlags.NumberLike)) {
    // Skip built-in prototypes like Date/RegExp/Map/Set
    if (symbolName && ['Date', 'RegExp', 'Map', 'Set', 'Buffer', 'Uint8Array'].includes(symbolName)) {
      return { type: 'string' };
    }

    seen.add(type);
    const properties: Record<string, SchemaNode> = {};
    for (const prop of props) {
      const propName = prop.getName();
      if (propName.startsWith('_') && propName === '__proto__') continue;
      if (IGNORED_OPTION_PROPERTIES.has(propName.toLowerCase())) continue;

      const decl = prop.valueDeclaration || prop.declarations?.[0];
      if (!decl) continue;
      const propType = checker.getTypeOfSymbolAtLocation(prop, decl);
      const isOptional = (prop.getFlags() & ts.SymbolFlags.Optional) !== 0;

      // Skip methods on plain objects
      if (propType.getCallSignatures().length > 0 && propType.getProperties().length === 0) {
        continue;
      }

      const childSchema = inferSchemaFromType(propType, checker, depth + 1, seen);
      properties[propName] = isOptional ? { ...childSchema, optional: true } : childSchema;
    }
    seen.delete(type);

    if (Object.keys(properties).length > 0) {
      return { type: 'object', properties };
    }
  }

  return { type: 'unknown' };
}

/**
 * Infer SchemaNode from an AST expression (with optional TypeChecker enrichment).
 */
export function inferSchemaFromExpression(
  expr: ts.Expression,
  scopeNode: ts.Node,
  sourceFile: ts.SourceFile,
  checker?: ts.TypeChecker,
  depth = 0
): SchemaNode {
  if (depth > 5) return { type: 'unknown' };

  if (ts.isParenthesizedExpression(expr) || ts.isAsExpression(expr) || ts.isTypeAssertionExpression(expr)) {
    if (checker && (ts.isAsExpression(expr) || ts.isTypeAssertionExpression(expr))) {
      try {
        const t = checker.getTypeAtLocation(expr);
        const fromType = inferSchemaFromType(t, checker, depth);
        if (fromType.type !== 'unknown') return fromType;
      } catch {
        // Fallback to AST inspection if TypeChecker fails on partial/untyped nodes
      }
    }
    return inferSchemaFromExpression(expr.expression, scopeNode, sourceFile, checker, depth);
  }

  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr) || ts.isTemplateExpression(expr)) {
    return { type: 'string' };
  }
  if (ts.isNumericLiteral(expr)) {
    return { type: 'number' };
  }
  if (expr.kind === ts.SyntaxKind.TrueKeyword || expr.kind === ts.SyntaxKind.FalseKeyword) {
    return { type: 'boolean' };
  }
  if (expr.kind === ts.SyntaxKind.NullKeyword) {
    return { type: 'null', nullable: true };
  }

  if (ts.isArrayLiteralExpression(expr)) {
    if (expr.elements.length === 0) {
      return { type: 'array', items: { type: 'unknown' } };
    }
    const itemSchemas = expr.elements
      .slice(0, 5)
      .filter((el): el is ts.Expression => !ts.isSpreadElement(el))
      .map(el => inferSchemaFromExpression(el, scopeNode, sourceFile, checker, depth + 1));
    return {
      type: 'array',
      items: itemSchemas.length > 0 ? mergeSchemas(itemSchemas) : { type: 'unknown' }
    };
  }

  if (ts.isObjectLiteralExpression(expr)) {
    const properties: Record<string, SchemaNode> = {};

    for (const prop of expr.properties) {
      if (ts.isPropertyAssignment(prop)) {
        const key =
          ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name)
            ? prop.name.text
            : '';
        if (!key || IGNORED_OPTION_PROPERTIES.has(key.toLowerCase())) continue;

        properties[key] = inferSchemaFromExpression(
          prop.initializer,
          scopeNode,
          sourceFile,
          checker,
          depth + 1
        );
      } else if (ts.isShorthandPropertyAssignment(prop)) {
        const key = prop.name.text;
        if (IGNORED_OPTION_PROPERTIES.has(key.toLowerCase())) continue;

        properties[key] = inferSchemaFromIdentifier(key, scopeNode, sourceFile, checker, depth + 1, prop.name);
      } else if (ts.isSpreadAssignment(prop) && ts.isIdentifier(prop.expression)) {
        const spreadSchema = inferSchemaFromIdentifier(
          prop.expression.text,
          scopeNode,
          sourceFile,
          checker,
          depth + 1,
          prop.expression
        );
        if (spreadSchema.type === 'object' && spreadSchema.properties) {
          Object.assign(properties, spreadSchema.properties);
        }
      }
    }

    return { type: 'object', properties };
  }

  if (ts.isIdentifier(expr)) {
    return inferSchemaFromIdentifier(expr.text, scopeNode, sourceFile, checker, depth, expr);
  }

  // Zod schema inference: z.object({...}), z.array(...), .optional(), .nullable(), or Schema.parse(...)
  if (ts.isCallExpression(expr)) {
    const zodSchema = tryInferZodCall(expr, scopeNode, sourceFile, checker, depth);
    if (zodSchema) return zodSchema;
  }

  if (checker) {
    try {
      const type = checker.getTypeAtLocation(expr);
      const inferred = inferSchemaFromType(type, checker, depth);
      if (inferred.type !== 'unknown') return inferred;
    } catch {
      // Fallback to unknown if TypeChecker throws
    }
  }

  return { type: 'unknown' };
}

/**
 * Infer SchemaNode from Zod expressions: z.object({...}), z.array(...), .optional(), .nullable(),
 * or Schema.parse(val).
 */
function tryInferZodCall(
  call: ts.CallExpression,
  scopeNode: ts.Node,
  sourceFile: ts.SourceFile,
  checker?: ts.TypeChecker,
  depth = 0
): SchemaNode | null {
  if (depth > 5 || !ts.isPropertyAccessExpression(call.expression)) return null;
  const method = call.expression.name.text;
  const receiver = call.expression.expression;

  // Schema.parse(x) -> infer from Schema
  if (method === 'parse' || method === 'safeParse') {
    if (ts.isIdentifier(receiver)) {
      return inferSchemaFromIdentifier(receiver.text, scopeNode, sourceFile, checker, depth + 1, receiver);
    }
    return inferSchemaFromExpression(receiver, scopeNode, sourceFile, checker, depth + 1);
  }

  // Modifiers: .optional(), .nullable()
  if (method === 'optional' || method === 'nullable') {
    const inner = ts.isCallExpression(receiver)
      ? tryInferZodCall(receiver, scopeNode, sourceFile, checker, depth + 1)
      : null;
    if (!inner) return null;
    return {
      ...inner,
      ...(method === 'optional' ? { optional: true } : {}),
      ...(method === 'nullable' ? { nullable: true } : {})
    };
  }

  // Root z.* calls
  const receiverText = receiver.getText(sourceFile);
  if (receiverText === 'z' || receiverText.endsWith('.z')) {
    if (method === 'string') return { type: 'string' };
    if (method === 'number') return { type: 'number' };
    if (method === 'boolean') return { type: 'boolean' };
    if (method === 'null') return { type: 'null', nullable: true };
    if (method === 'array' && call.arguments.length >= 1) {
      return {
        type: 'array',
        items: inferSchemaFromExpression(call.arguments[0], scopeNode, sourceFile, checker, depth + 1)
      };
    }
    if (method === 'object' && call.arguments.length >= 1 && ts.isObjectLiteralExpression(call.arguments[0])) {
      const properties: Record<string, SchemaNode> = {};
      for (const prop of call.arguments[0].properties) {
        if (ts.isPropertyAssignment(prop)) {
          const key =
            ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name) ? prop.name.text : '';
          if (!key) continue;
          properties[key] = inferSchemaFromExpression(prop.initializer, scopeNode, sourceFile, checker, depth + 1);
        }
      }
      return { type: 'object', properties };
    }
  }

  return null;
}

function inferSchemaFromIdentifier(
  varName: string,
  scopeNode: ts.Node,
  sourceFile: ts.SourceFile,
  checker?: ts.TypeChecker,
  depth = 0,
  locationNode?: ts.Node
): SchemaNode {
  if (checker && locationNode) {
    try {
      const type = checker.getTypeAtLocation(locationNode);
      const fromType = inferSchemaFromType(type, checker, depth);
      if (fromType.type === 'object' || fromType.type === 'array' || fromType.type === 'union') {
        return fromType;
      }
    } catch {
      // Fallback to AST lookup
    }
  }

  let initExpr: ts.Expression | null = null;
  function findVar(n: ts.Node) {
    if (initExpr) return;
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.name.text === varName && n.initializer) {
      initExpr = n.initializer;
      return;
    }
    ts.forEachChild(n, findVar);
  }
  findVar(scopeNode);
  if (!initExpr && scopeNode !== sourceFile) {
    findVar(sourceFile);
  }

  if (initExpr) {
    return inferSchemaFromExpression(initExpr, scopeNode, sourceFile, checker, depth + 1);
  }

  if (checker && locationNode) {
    try {
      return inferSchemaFromType(checker.getTypeAtLocation(locationNode), checker, depth);
    } catch {
      return { type: 'unknown' };
    }
  }

  return { type: 'unknown' };
}

/**
 * Merge multiple SchemaNode branches (e.g. multiple 2xx responses or array elements).
 */
export function mergeSchemas(schemas: SchemaNode[]): SchemaNode {
  if (schemas.length === 0) return { type: 'empty' };
  if (schemas.length === 1) return schemas[0];

  const objectSchemas = schemas.filter(s => s.type === 'object');
  if (objectSchemas.length === schemas.length) {
    const mergedProps: Record<string, SchemaNode> = {};
    const allKeys = new Set<string>();
    for (const obj of objectSchemas) {
      for (const k of Object.keys(obj.properties || {})) allKeys.add(k);
    }
    for (const key of allKeys) {
      const variants = objectSchemas
        .map(o => o.properties?.[key])
        .filter((v): v is SchemaNode => Boolean(v));
      const isOptional = variants.length < objectSchemas.length || variants.some(v => v.optional);
      const merged = mergeSchemas(variants);
      mergedProps[key] = isOptional ? { ...merged, optional: true } : merged;
    }
    return { type: 'object', properties: mergedProps };
  }

  const nonEmpty = schemas.filter(s => s.type !== 'empty');
  if (nonEmpty.length === 0) return { type: 'empty' };
  if (nonEmpty.length === 1) return { ...nonEmpty[0], optional: true };

  return { type: 'union', oneOf: schemas };
}

/**
 * Flatten a SchemaNode tree into dot-paths for UI tree & field matching.
 */
export function flattenSchemaToDotPaths(schema: SchemaNode, prefix = '', out = new Set<string>()): string[] {
  if (schema.type === 'object' && schema.properties) {
    for (const [key, child] of Object.entries(schema.properties)) {
      const pathStr = prefix ? `${prefix}.${key}` : key;
      out.add(pathStr);
      flattenSchemaToDotPaths(child, pathStr, out);
    }
  } else if (schema.type === 'array' && schema.items) {
    const arrayPrefix = prefix ? `${prefix}[]` : '[]';
    flattenSchemaToDotPaths(schema.items, arrayPrefix, out);
  } else if (schema.type === 'union' && schema.oneOf) {
    for (const variant of schema.oneOf) {
      flattenSchemaToDotPaths(variant, prefix, out);
    }
  }
  return Array.from(out);
}

