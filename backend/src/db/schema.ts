import { pgTable, varchar, text, integer, timestamp, jsonb, boolean } from 'drizzle-orm/pg-core';

export const projects = pgTable('projects', {
  id: varchar('id', { length: 128 }).primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  path: text('path').notNull(),
  isGitHub: boolean('is_github').default(false),
  githubOwner: varchar('github_owner', { length: 255 }),
  githubRepo: varchar('github_repo', { length: 255 }),
  githubBranch: varchar('github_branch', { length: 255 }),
  architectureType: varchar('architecture_type', { length: 50 }).default('MONOLITH'),
  topology: varchar('topology', { length: 50 }).default('MONOLITH'),
  architectureReasons: jsonb('architecture_reasons').$type<string[]>().default([]),
  detectedFrameworks: jsonb('detected_frameworks').$type<string[]>().default([]),
  detectedLanguages: jsonb('detected_languages').$type<string[]>().default([]),
  analysisCoverage: jsonb('analysis_coverage').$type<Record<string, any>>(),
  servicesCount: integer('services_count').default(0),
  apisCount: integer('apis_count').default(0),
  referencesCount: integer('references_count').default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull()
});

export const services = pgTable('services', {
  id: varchar('id', { length: 255 }).primaryKey(),
  projectId: varchar('project_id', { length: 128 }).notNull().references(() => projects.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 255 }).notNull(),
  rootPath: text('root_path').notNull(),
  type: varchar('type', { length: 50 }).notNull().default('express'),
  createdAt: timestamp('created_at').defaultNow().notNull()
});

export const apis = pgTable('apis', {
  id: varchar('id', { length: 512 }).primaryKey(),
  serviceId: varchar('service_id', { length: 255 }).notNull().references(() => services.id, { onDelete: 'cascade' }),
  endpoint: varchar('endpoint', { length: 512 }).notNull(),
  method: varchar('method', { length: 16 }).notNull(),
  reqSchema: jsonb('req_schema').default({}),
  resSchema: jsonb('res_schema').default({}),
  responseFields: jsonb('response_fields').$type<string[]>().default([]),
  responseType: varchar('response_type', { length: 20 }).default('json'),
  framework: varchar('framework', { length: 50 }).default('express'),
  contractSource: varchar('contract_source', { length: 50 }).default('AST_LITERAL'),
  snippet: text('snippet').default(''),
  filePath: text('file_path').notNull(),
  lineNumber: integer('line_number').notNull()
});

export const dependencies = pgTable('dependencies', {
  id: varchar('id', { length: 512 }).primaryKey(),
  projectId: varchar('project_id', { length: 128 }).notNull().references(() => projects.id, { onDelete: 'cascade' }),
  sourceServiceId: varchar('source_service_id', { length: 512 }),
  sourceFilePath: text('source_file_path').notNull(),
  targetServiceId: varchar('target_service_id', { length: 512 }),
  targetApiId: varchar('target_api_id', { length: 512 }),
  type: varchar('type', { length: 50 }).notNull(),
  details: jsonb('details').default({})
});

export const codeReferences = pgTable('code_references', {
  id: varchar('id', { length: 512 }).primaryKey(),
  projectId: varchar('project_id', { length: 128 }).notNull().references(() => projects.id, { onDelete: 'cascade' }),
  serviceId: varchar('service_id', { length: 255 }),
  filePath: text('file_path').notNull(),
  lineNumber: integer('line_number').notNull(),
  codeSnippet: text('code_snippet').notNull(),
  dependencyType: varchar('dependency_type', { length: 50 }).notNull(),
  provenance: varchar('provenance', { length: 50 }),
  targetApiId: varchar('target_api_id', { length: 512 }),
  targetField: varchar('target_field', { length: 255 })
});

export const proposedChanges = pgTable('proposed_changes', {
  id: varchar('id', { length: 128 }).primaryKey(),
  projectId: varchar('project_id', { length: 128 }).notNull().references(() => projects.id, { onDelete: 'cascade' }),
  apiId: varchar('api_id', { length: 512 }).notNull().references(() => apis.id, { onDelete: 'cascade' }),
  changeType: varchar('change_type', { length: 50 }).notNull(),
  targetField: varchar('target_field', { length: 255 }),
  newField: varchar('new_field', { length: 255 }),
  newType: varchar('new_type', { length: 100 }),
  createdAt: timestamp('created_at').defaultNow().notNull()
});

export const impactResults = pgTable('impact_results', {
  id: varchar('id', { length: 128 }).primaryKey(),
  proposedChangeId: varchar('proposed_change_id', { length: 128 }).notNull().references(() => proposedChanges.id, { onDelete: 'cascade' }),
  projectId: varchar('project_id', { length: 128 }),
  apiId: varchar('api_id', { length: 512 }),
  architectureType: varchar('architecture_type', { length: 50 }).default('MONOLITH'),
  severity: varchar('severity', { length: 20 }).notNull(),
  summary: text('summary').default(''),
  proposedChange: jsonb('proposed_change').$type<Record<string, any>>().default({}),
  affectedServices: jsonb('affected_services').$type<string[]>().default([]),
  affectedFiles: jsonb('affected_files').$type<string[]>().default([]),
  directlyAffectedFiles: jsonb('directly_affected_files').$type<string[]>().default([]),
  indirectlyAffectedFiles: jsonb('indirectly_affected_files').$type<string[]>().default([]),
  uncertainFiles: jsonb('uncertain_files').$type<string[]>().default([]),
  confidenceBreakdown: jsonb('confidence_breakdown').$type<Record<string, number>>().default({}),
  dependencyPath: jsonb('dependency_path').$type<any[]>().default([]),
  evidence: jsonb('evidence').$type<any[]>().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull()
});
