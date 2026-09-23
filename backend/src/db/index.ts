import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.js';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;

const connectionString = process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/api_impact_analyzer';

let pool: pg.Pool | null = null;
let dbInstance: ReturnType<typeof drizzle> | null = null;

try {
  pool = new Pool({
    connectionString,
    connectionTimeoutMillis: 2000
  });
  dbInstance = drizzle(pool, { schema });

  try {
    await pool.connect();
    console.log('✅ PostgreSQL database connected successfully');
  } catch (err) {
    console.error('❌ Failed to connect to PostgreSQL:', err);
  }
} catch (err) {
  console.warn('PostgreSQL database pool initialization warning:', err);
}

export const db = dbInstance;

// In-Memory Storage Fallback / Cache to guarantee system runs even if Postgres DB service is offline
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
