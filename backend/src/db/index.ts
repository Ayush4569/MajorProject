import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.js';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;

const connectionString = process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/api_impact_analyzer';

let pool: pg.Pool | null = null;
let dbInstance: ReturnType<typeof drizzle<typeof schema>> | null = null;
let dbConnected = false;

async function ensureSchema(activePool: pg.Pool) {
  await activePool.query(`
    CREATE TABLE IF NOT EXISTS projects (
      id VARCHAR(128) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      path TEXT NOT NULL,
      is_github BOOLEAN DEFAULT FALSE,
      github_owner VARCHAR(255),
      github_repo VARCHAR(255),
      github_branch VARCHAR(255),
      architecture_type VARCHAR(50) DEFAULT 'MONOLITH',
      topology VARCHAR(50) DEFAULT 'MONOLITH',
      architecture_reasons JSONB DEFAULT '[]'::jsonb,
      detected_frameworks JSONB DEFAULT '[]'::jsonb,
      detected_languages JSONB DEFAULT '[]'::jsonb,
      analysis_coverage JSONB,
      services_count INTEGER DEFAULT 0,
      apis_count INTEGER DEFAULT 0,
      references_count INTEGER DEFAULT 0,
      created_at TIMESTAMP NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMP NOT NULL DEFAULT NOW()
    );

    ALTER TABLE projects ADD COLUMN IF NOT EXISTS is_github BOOLEAN DEFAULT FALSE;
    ALTER TABLE projects ADD COLUMN IF NOT EXISTS github_owner VARCHAR(255);
    ALTER TABLE projects ADD COLUMN IF NOT EXISTS github_repo VARCHAR(255);
    ALTER TABLE projects ADD COLUMN IF NOT EXISTS github_branch VARCHAR(255);
    ALTER TABLE projects ADD COLUMN IF NOT EXISTS architecture_type VARCHAR(50) DEFAULT 'MONOLITH';
    ALTER TABLE projects ADD COLUMN IF NOT EXISTS topology VARCHAR(50) DEFAULT 'MONOLITH';
    ALTER TABLE projects ADD COLUMN IF NOT EXISTS architecture_reasons JSONB DEFAULT '[]'::jsonb;
    ALTER TABLE projects ADD COLUMN IF NOT EXISTS detected_frameworks JSONB DEFAULT '[]'::jsonb;
    ALTER TABLE projects ADD COLUMN IF NOT EXISTS detected_languages JSONB DEFAULT '[]'::jsonb;
    ALTER TABLE projects ADD COLUMN IF NOT EXISTS analysis_coverage JSONB;
    ALTER TABLE projects ADD COLUMN IF NOT EXISTS services_count INTEGER DEFAULT 0;
    ALTER TABLE projects ADD COLUMN IF NOT EXISTS apis_count INTEGER DEFAULT 0;
    ALTER TABLE projects ADD COLUMN IF NOT EXISTS references_count INTEGER DEFAULT 0;

    CREATE TABLE IF NOT EXISTS services (
      id VARCHAR(255) PRIMARY KEY,
      project_id VARCHAR(128) NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      name VARCHAR(255) NOT NULL,
      root_path TEXT NOT NULL,
      type VARCHAR(50) NOT NULL DEFAULT 'express',
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS apis (
      id VARCHAR(512) PRIMARY KEY,
      service_id VARCHAR(255) NOT NULL REFERENCES services(id) ON DELETE CASCADE,
      endpoint VARCHAR(512) NOT NULL,
      method VARCHAR(16) NOT NULL,
      req_schema JSONB DEFAULT '{}'::jsonb,
      res_schema JSONB DEFAULT '{}'::jsonb,
      response_fields JSONB DEFAULT '[]'::jsonb,
      response_type VARCHAR(20) DEFAULT 'json',
      framework VARCHAR(50) DEFAULT 'express',
      contract_source VARCHAR(50) DEFAULT 'AST_LITERAL',
      snippet TEXT DEFAULT '',
      file_path TEXT NOT NULL,
      line_number INTEGER NOT NULL
    );

    ALTER TABLE apis ADD COLUMN IF NOT EXISTS response_type VARCHAR(20) DEFAULT 'json';
    ALTER TABLE apis ADD COLUMN IF NOT EXISTS framework VARCHAR(50) DEFAULT 'express';
    ALTER TABLE apis ADD COLUMN IF NOT EXISTS contract_source VARCHAR(50) DEFAULT 'AST_LITERAL';
    ALTER TABLE apis ADD COLUMN IF NOT EXISTS snippet TEXT DEFAULT '';

    CREATE TABLE IF NOT EXISTS dependencies (
      id VARCHAR(512) PRIMARY KEY,
      project_id VARCHAR(128) NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      source_service_id VARCHAR(512),
      source_file_path TEXT NOT NULL,
      target_service_id VARCHAR(512),
      target_api_id VARCHAR(512),
      type VARCHAR(50) NOT NULL,
      details JSONB DEFAULT '{}'::jsonb
    );

    CREATE TABLE IF NOT EXISTS code_references (
      id VARCHAR(512) PRIMARY KEY,
      project_id VARCHAR(128) NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      service_id VARCHAR(255),
      file_path TEXT NOT NULL,
      line_number INTEGER NOT NULL,
      code_snippet TEXT NOT NULL,
      dependency_type VARCHAR(50) NOT NULL,
      provenance VARCHAR(50),
      target_api_id VARCHAR(512),
      target_field VARCHAR(255)
    );

    ALTER TABLE code_references ADD COLUMN IF NOT EXISTS provenance VARCHAR(50);

    CREATE TABLE IF NOT EXISTS proposed_changes (
      id VARCHAR(128) PRIMARY KEY,
      project_id VARCHAR(128) NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      api_id VARCHAR(512) NOT NULL REFERENCES apis(id) ON DELETE CASCADE,
      change_type VARCHAR(50) NOT NULL,
      target_field VARCHAR(255),
      new_field VARCHAR(255),
      new_type VARCHAR(100),
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS impact_results (
      id VARCHAR(128) PRIMARY KEY,
      proposed_change_id VARCHAR(128) NOT NULL REFERENCES proposed_changes(id) ON DELETE CASCADE,
      project_id VARCHAR(128),
      api_id VARCHAR(512),
      architecture_type VARCHAR(50) DEFAULT 'MONOLITH',
      severity VARCHAR(20) NOT NULL,
      summary TEXT DEFAULT '',
      proposed_change JSONB DEFAULT '{}'::jsonb,
      affected_services JSONB DEFAULT '[]'::jsonb,
      affected_files JSONB DEFAULT '[]'::jsonb,
      directly_affected_files JSONB DEFAULT '[]'::jsonb,
      indirectly_affected_files JSONB DEFAULT '[]'::jsonb,
      uncertain_files JSONB DEFAULT '[]'::jsonb,
      confidence_breakdown JSONB DEFAULT '{}'::jsonb,
      dependency_path JSONB DEFAULT '[]'::jsonb,
      evidence JSONB DEFAULT '[]'::jsonb,
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    );

    ALTER TABLE impact_results ADD COLUMN IF NOT EXISTS project_id VARCHAR(128);
    ALTER TABLE impact_results ADD COLUMN IF NOT EXISTS api_id VARCHAR(512);
    ALTER TABLE impact_results ADD COLUMN IF NOT EXISTS architecture_type VARCHAR(50) DEFAULT 'MONOLITH';
    ALTER TABLE impact_results ADD COLUMN IF NOT EXISTS summary TEXT DEFAULT '';
    ALTER TABLE impact_results ADD COLUMN IF NOT EXISTS proposed_change JSONB DEFAULT '{}'::jsonb;
    ALTER TABLE impact_results ADD COLUMN IF NOT EXISTS directly_affected_files JSONB DEFAULT '[]'::jsonb;
    ALTER TABLE impact_results ADD COLUMN IF NOT EXISTS indirectly_affected_files JSONB DEFAULT '[]'::jsonb;
    ALTER TABLE impact_results ADD COLUMN IF NOT EXISTS uncertain_files JSONB DEFAULT '[]'::jsonb;
    ALTER TABLE impact_results ADD COLUMN IF NOT EXISTS confidence_breakdown JSONB DEFAULT '{}'::jsonb;
  `);
}

try {
  pool = new Pool({
    connectionString,
    connectionTimeoutMillis: 2000
  });
  pool.on('error', (err) => {
    console.warn('⚠️ PostgreSQL pool background error (using in-memory store fallback):', err.message);
  });

  try {
    const client = await pool.connect();
    client.release();
    await ensureSchema(pool);
    dbInstance = drizzle(pool, { schema });
    dbConnected = true;
    console.log('✅ PostgreSQL database connected and schema verified');
  } catch (err: any) {
    dbConnected = false;
    dbInstance = null;
    console.warn('⚠️ PostgreSQL connection notice (in-memory store active):', err.message || err);
  }
} catch (err: any) {
  dbConnected = false;
  dbInstance = null;
  console.warn('PostgreSQL database pool initialization warning:', err.message || err);
}

export const db = dbInstance;
export const isDbConnected = () => dbConnected && dbInstance !== null;

export interface InMemStore {
  projects: Map<string, any>;
  services: Map<string, any>;
  apis: Map<string, any>;
  dependencies: Map<string, any>;
  codeReferences: Map<string, any>;
  proposedChanges: Map<string, any>;
  impactResults: Map<string, any>;
}

export const inMemStore: InMemStore = {
  projects: new Map(),
  services: new Map(),
  apis: new Map(),
  dependencies: new Map(),
  codeReferences: new Map(),
  proposedChanges: new Map(),
  impactResults: new Map()
};
