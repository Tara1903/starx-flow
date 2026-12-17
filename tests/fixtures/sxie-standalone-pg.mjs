import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const root = join(process.env.LOCALAPPDATA ?? '', 'StarX-SXIE-v3');

export async function openStandalonePg() {
  if (!process.env.LOCALAPPDATA) throw new Error('SXIE Windows tool directory is unavailable.');
  const require = createRequire(resolve(root, 'pg-client/package.json'));
  const { Client, Pool, types } = require('pg');
  types.setTypeParser(1184, String);
  process.env.PGPASSFILE = join(root, 'pgpass.conf');
  const options = {
    host: '127.0.0.1', port: 55437, user: 'sxie_local_admin', ssl: false,
    connectionTimeoutMillis: 4000, statement_timeout: 15000, application_name: 'sxie-v3-fixture',
  };
  const admin = new Client({ ...options, database: 'postgres' });
  await admin.connect();
  await admin.query('DO $$ BEGIN CREATE ROLE postgres NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$');
  const database = 'sxie_v3_' + randomUUID().replaceAll('-', '');
  await admin.query('CREATE DATABASE ' + database);
  const pool = new Pool({ ...options, database, max: 8 });
  pool.on('error', (error) => console.error('Standalone fixture idle connection:', error.code));
  return {
    options: { ...options, database },
    Client,
    connect: () => pool.connect(),
    query: (sql, params) => pool.query(sql, params),
    exec: (sql) => pool.query(sql.replace(
      /\bcreate role (authenticated|anon|service_role|supabase_auth_admin)\s*;/gi,
      (_match, role) => 'DO $role$ BEGIN CREATE ROLE ' + role +
        (role === 'service_role' ? ' BYPASSRLS' : '') +
        '; EXCEPTION WHEN duplicate_object THEN NULL; END; $role$;',
    )),
    async close() {
      try {
        await pool.end();
        await admin.query('DROP DATABASE ' + database);
      } finally {
        await admin.end();
      }
    },
  };
}
