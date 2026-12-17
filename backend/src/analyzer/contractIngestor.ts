import fs from 'fs';
import path from 'path';
import { SchemaNode, flattenSchemaToDotPaths, mergeSchemas } from './schemaInference.js';

export interface OpenApiContractAPI {
  endpoint: string;
  method: string;
  resSchema: SchemaNode;
  responseFields: string[];
  filePath: string;
  sourceRoot: string;
}

const OPENAPI_FILENAMES = ['openapi.json', 'swagger.json', 'api-spec.json'];
const HTTP_METHODS = new Set(['get', 'post', 'put', 'delete', 'patch', 'head', 'options']);

function resolveJsonRef(spec: any, ref: string): any {
  if (!ref.startsWith('#/')) return null;
  const parts = ref.slice(2).split('/');
  let cur = spec;
  for (const part of parts) {
    if (!cur || typeof cur !== 'object') return null;
    cur = cur[part];
  }
  return cur;
}

function openApiSchemaToSchemaNode(
  rawSchema: any,
  spec: any,
  depth = 0,
  seenRefs = new Set<string>()
): SchemaNode {
  if (!rawSchema || typeof rawSchema !== 'object' || depth > 6) {
    return { type: 'unknown' };
  }

  if (rawSchema.$ref && typeof rawSchema.$ref === 'string') {
    if (seenRefs.has(rawSchema.$ref)) return { type: 'unknown' };
    const resolved = resolveJsonRef(spec, rawSchema.$ref);
    if (!resolved) return { type: 'unknown' };
    seenRefs.add(rawSchema.$ref);
    const inner = openApiSchemaToSchemaNode(resolved, spec, depth + 1, seenRefs);
    seenRefs.delete(rawSchema.$ref);
    return inner;
  }

  if (Array.isArray(rawSchema.allOf)) {
    const parts = rawSchema.allOf.map((s: any) => openApiSchemaToSchemaNode(s, spec, depth + 1, seenRefs));
    return mergeSchemas(parts);
  }

  if (Array.isArray(rawSchema.oneOf) || Array.isArray(rawSchema.anyOf)) {
    const list = rawSchema.oneOf || rawSchema.anyOf;
    return {
      type: 'union',
      oneOf: list.slice(0, 6).map((s: any) => openApiSchemaToSchemaNode(s, spec, depth + 1, seenRefs))
    };
  }

  const nullable = rawSchema.nullable === true;
  const t = rawSchema.type;

  if (t === 'array' || rawSchema.items) {
    return {
      type: 'array',
      ...(nullable ? { nullable: true } : {}),
      items: openApiSchemaToSchemaNode(rawSchema.items, spec, depth + 1, seenRefs)
    };
  }

  if (t === 'object' || rawSchema.properties) {
    const requiredSet = new Set<string>(Array.isArray(rawSchema.required) ? rawSchema.required : []);
    const properties: Record<string, SchemaNode> = {};
    for (const [key, propSchema] of Object.entries<any>(rawSchema.properties || {})) {
      const child = openApiSchemaToSchemaNode(propSchema, spec, depth + 1, seenRefs);
      properties[key] = !requiredSet.has(key) && requiredSet.size > 0 ? { ...child, optional: true } : child;
    }
    return {
      type: 'object',
      ...(nullable ? { nullable: true } : {}),
      properties
    };
  }

  if (t === 'string') return { type: 'string', ...(nullable ? { nullable: true } : {}) };
  if (t === 'number' || t === 'integer') return { type: 'number', ...(nullable ? { nullable: true } : {}) };
  if (t === 'boolean') return { type: 'boolean', ...(nullable ? { nullable: true } : {}) };
  if (t === 'null') return { type: 'null', nullable: true };

  return { type: 'unknown' };
}

export function ingestOpenApiContracts(searchRoots: string[]): OpenApiContractAPI[] {
  const results: OpenApiContractAPI[] = [];
  const visitedFiles = new Set<string>();

  for (const root of searchRoots) {
    if (!fs.existsSync(root)) continue;
    const candidateDirs = [root, path.join(root, 'docs'), path.join(root, 'src')];

    for (const dir of candidateDirs) {
      if (!fs.existsSync(dir)) continue;
      for (const fileName of OPENAPI_FILENAMES) {
        const filePath = path.join(dir, fileName);
        if (!fs.existsSync(filePath) || visitedFiles.has(filePath)) continue;
        visitedFiles.add(filePath);

        try {
          const spec = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
          if (!spec || typeof spec !== 'object' || !spec.paths) continue;

          for (const [rawPath, pathItem] of Object.entries<any>(spec.paths)) {
            if (!pathItem || typeof pathItem !== 'object') continue;
            const endpoint = rawPath.replace(/\{([^}]+)\}/g, ':$1');

            for (const [methodKey, op] of Object.entries<any>(pathItem)) {
              const lowerMethod = methodKey.toLowerCase();
              if (!HTTP_METHODS.has(lowerMethod) || !op || typeof op !== 'object') continue;

              const responses = op.responses || {};
              const successKey = Object.keys(responses).find((k) => k.startsWith('2')) || '200';
              const successResp = responses[successKey];
              if (!successResp) continue;

              const rawSchema =
                successResp.content?.['application/json']?.schema ||
                successResp.content?.['*/*']?.schema ||
                successResp.schema;

              const resSchema: SchemaNode = rawSchema
                ? openApiSchemaToSchemaNode(rawSchema, spec)
                : successKey === '204'
                  ? { type: 'empty' }
                  : { type: 'unknown' };

              const responseFields = flattenSchemaToDotPaths(resSchema);
              results.push({
                endpoint,
                method: lowerMethod.toUpperCase(),
                resSchema,
                responseFields,
                filePath,
                sourceRoot: root
              });
            }
          }
        } catch {
          // Ignore malformed JSON spec
        }
      }
    }
  }

  return results;
}

