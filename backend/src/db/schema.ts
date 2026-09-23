import { pgTable, varchar, text, integer, timestamp, jsonb, serial } from 'drizzle-orm/pg-core';

export const projects = pgTable('projects', {
  id: varchar('id', { length: 64 }).primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  path: text('path').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull()
});

export const services = pgTable('services', {
  id: varchar('id', { length: 64 }).primaryKey(),
  projectId: varchar('project_id', { length: 64 }).notNull().references(() => projects.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 255 }).notNull(),
  rootPath: text('root_path').notNull(),
  type: varchar('type', { length: 50 }).notNull().default('express'),
  createdAt: timestamp('created_at').defaultNow().notNull()
});

export const apis = pgTable('apis', {
  id: varchar('id', { length: 64 }).primaryKey(),
  serviceId: varchar('service_id', { length: 64 }).notNull().references(() => services.id, { onDelete: 'cascade' }),
  endpoint: varchar('endpoint', { length: 512 }).notNull(),
  method: varchar('method', { length: 10 }).notNull(),
  reqSchema: jsonb('req_schema').default({}),
  resSchema: jsonb('res_schema').default({}),
  responseFields: jsonb('response_fields').$type<string[]>().default([]),
  filePath: text('file_path').notNull(),
  lineNumber: integer('line_number').notNull()
});

export const dependencies = pgTable('dependencies', {
  id: varchar('id', { length: 64 }).primaryKey(),
  projectId: varchar('project_id', { length: 64 }).notNull().references(() => projects.id, { onDelete: 'cascade' }),
  sourceServiceId: varchar('source_service_id', { length: 64 }),
  sourceFilePath: text('source_file_path').notNull(),
  targetServiceId: varchar('target_service_id', { length: 64 }),
  targetApiId: varchar('target_api_id', { length: 64 }),
  type: varchar('type', { length: 50 }).notNull(), // 'CALLS', 'EXPOSES', 'USES_FIELD'
  details: jsonb('details').default({})
});

export const codeReferences = pgTable('code_references', {
  id: varchar('id', { length: 64 }).primaryKey(),
  projectId: varchar('project_id', { length: 64 }).notNull().references(() => projects.id, { onDelete: 'cascade' }),
  serviceId: varchar('service_id', { length: 64 }),
  filePath: text('file_path').notNull(),
  lineNumber: integer('line_number').notNull(),
  codeSnippet: text('code_snippet').notNull(),
  dependencyType: varchar('dependency_type', { length: 50 }).notNull(),
  targetApiId: varchar('target_api_id', { length: 64 }),
  targetField: varchar('target_field', { length: 255 })
});

export const proposedChanges = pgTable('proposed_changes', {
  id: varchar('id', { length: 64 }).primaryKey(),
  projectId: varchar('project_id', { length: 64 }).notNull().references(() => projects.id, { onDelete: 'cascade' }),
  apiId: varchar('api_id', { length: 64 }).notNull().references(() => apis.id, { onDelete: 'cascade' }),
  changeType: varchar('change_type', { length: 50 }).notNull(), // 'FIELD_RENAMED', 'FIELD_REMOVED', 'ENDPOINT_REMOVED', 'FIELD_TYPE_CHANGED'
  targetField: varchar('target_field', { length: 255 }),
  newField: varchar('new_field', { length: 255 }),
  newType: varchar('new_type', { length: 100 }),
  createdAt: timestamp('created_at').defaultNow().notNull()
});

export const impactResults = pgTable('impact_results', {
  id: varchar('id', { length: 64 }).primaryKey(),
  proposedChangeId: varchar('proposed_change_id', { length: 64 }).notNull().references(() => proposedChanges.id, { onDelete: 'cascade' }),
  severity: varchar('severity', { length: 20 }).notNull(), // 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW'
  affectedServices: jsonb('affected_services').$type<string[]>().default([]),
  affectedFiles: jsonb('affected_files').$type<string[]>().default([]),
  dependencyPath: jsonb('dependency_path').$type<any[]>().default([]),
  evidence: jsonb('evidence').$type<any[]>().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull()
});
