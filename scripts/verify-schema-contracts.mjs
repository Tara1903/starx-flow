/**
 * StarX Flow — Durable Offline Schema-Contract Verifier
 *
 * Checks application PostgREST queries, RPC invocations, Phase 5.1 SQL migrations,
 * migration timestamp ordering, test mock DDL fixtures, and TypeScript DB interfaces
 * against tests/schema-contract/canonical-schema.json (exported from hosted PG catalog).
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const DEFAULT_CANONICAL_PATH = path.join(ROOT, 'tests', 'schema-contract', 'canonical-schema.json');

// Explicit allowlist of non-column / legacy optional fields present in src/types/database.ts
const TS_INTERFACE_ALLOWLIST = {
  Profile: new Set(['status', 'last_active']),
  Task: new Set(['customer_name']),
};

const TS_INTERFACE_TABLE_MAP = {
  Profile: 'profiles',
  Organization: 'organizations',
  OrganizationMember: 'organization_members',
  Lead: 'leads',
  Conversation: 'conversations',
  Appointment: 'appointments',
  Order: 'orders',
  Task: 'tasks',
};

function normalizePgTypeFamily(raw) {
  const t = String(raw || '').trim().toLowerCase();
  if (!t) return 'unknown';
  if (t.endsWith('[]') || t.startsWith('_') || t === 'array') return 'array';
  if (t.includes('timestamp')) return 'timestamptz';
  if (t === 'uuid') return 'uuid';
  if (t === 'text' || t.startsWith('character') || t === 'varchar') return 'text';
  if (t === 'boolean' || t === 'bool') return 'boolean';
  if (t === 'jsonb' || t === 'json') return 'json';
  if (t === 'int' || t === 'integer' || t === 'int4' || t === 'bigint' || t === 'int8' || t === 'smallint' || t === 'int2') return 'integer';
  if (t.startsWith('numeric') || t.startsWith('decimal') || t === 'double precision' || t === 'real') return 'numeric';
  return t;
}

function walkFiles(dir, exts) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.next' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, exts));
    else if (exts.some((ext) => entry.name.endsWith(ext))) out.push(full);
  }
  return out;
}

function parseSelectColumns(selectStr) {
  const cols = [];
  let depth = 0;
  let buf = '';
  for (const ch of selectStr) {
    if (ch === '(') depth += 1;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) {
      cols.push(buf.trim());
      buf = '';
    } else {
      buf += ch;
    }
  }
  if (buf.trim()) cols.push(buf.trim());

  const out = [];
  for (const item of cols) {
    if (!item || item === '*' || item.includes('(') || item.includes('!')) continue;
    // Strip alias ("alias:column_name") and cast/hints ("col::text")
    const afterAlias = item.includes(':') ? item.split(':').slice(1).join(':').trim() : item;
    const col = afterAlias.split('::')[0].trim();
    if (/^[a-z_][a-z0-9_]*$/i.test(col)) out.push(col);
  }
  return out;
}

function stripComments(sql) {
  return sql
    .replace(/--[^\n]*/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '');
}

export function checkQueryChainSnippet(snippet, fileLabel, canonical, errors) {
  const tableRegex = /\.from\(\s*['"]([a-z_][a-z0-9_]*)['"]\s*\)/g;
  let match;
  while ((match = tableRegex.exec(snippet)) !== null) {
    const tableName = match[1];
    const tableSpec = canonical.tables[tableName];
    if (!tableSpec) continue;

    // Limit scan to the current query chain before next .from( / .rpc( / semicolon
    const start = match.index + match[0].length;
    const tail = snippet.slice(start, start + 900);
    const stopIdx = tail.search(/\.(?:from|rpc)\(|;/);
    const chain = stopIdx === -1 ? tail : tail.slice(0, stopIdx);

    const lineNo = snippet.slice(0, match.index).split('\n').length;

    const selectRe = /\.select\(\s*['"]([^'"]+)['"]/g;
    let sMatch;
    while ((sMatch = selectRe.exec(chain)) !== null) {
      for (const col of parseSelectColumns(sMatch[1])) {
        if (!tableSpec.columns[col]) {
          errors.push(`[query:select] ${fileLabel}:${lineNo} table "${tableName}" missing column "${col}"`);
        }
      }
    }

    const filterRe = /\.(?:eq|neq|gt|gte|lt|lte|is|in|ilike|like|order)\(\s*['"]([a-z_][a-z0-9_]*)['"]/g;
    let fMatch;
    while ((fMatch = filterRe.exec(chain)) !== null) {
      const col = fMatch[1];
      if (col.includes('(') || col.includes('.')) continue;
      if (!tableSpec.columns[col]) {
        errors.push(`[query:filter] ${fileLabel}:${lineNo} table "${tableName}" missing column "${col}"`);
      }
    }
  }
}

export function checkRpcCallSnippet(snippet, fileLabel, canonical, errors) {
  const allRpcs = { ...canonical.rpcs, ...(canonical.pendingPhase51Rpcs || {}) };
  const rpcRe = /\.rpc\(\s*['"]([a-z_][a-z0-9_]*)['"]\s*,\s*\{([^}]{0,600})\}/g;
  let match;
  while ((match = rpcRe.exec(snippet)) !== null) {
    const fnName = match[1];
    const spec = allRpcs[fnName];
    if (!spec || !Array.isArray(spec.argNames) || spec.argNames.length === 0) continue;
    const lineNo = snippet.slice(0, match.index).split('\n').length;
    const allowed = new Set(spec.argNames);
    const body = match[2];
    const keyRe = /(?:^|,)\s*([a-z_][a-z0-9_]*)\s*(?=:|\s*,|\s*$)/gm;
    let kMatch;
    while ((kMatch = keyRe.exec(body)) !== null) {
      const arg = kMatch[1];
      if (!allowed.has(arg)) {
        errors.push(`[rpc:arg] ${fileLabel}:${lineNo} RPC "${fnName}" unexpected argument "${arg}" (expected: ${spec.argNames.join(', ')})`);
      }
    }
  }
}

export function checkFixtureDdlSnippet(snippet, fileLabel, canonical, errors) {
  const createRe = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?public\.([a-z_][a-z0-9_]*)\s*\(([\s\S]*?)\);/gi;
  let match;
  while ((match = createRe.exec(snippet)) !== null) {
    const tableName = match[1].toLowerCase();
    const tableSpec = canonical.tables[tableName];
    if (!tableSpec) continue;

    const lineNo = snippet.slice(0, match.index).split('\n').length;
    const cleaned = stripComments(match[2]);
    // Split top-level comma-separated definitions
    const defs = [];
    let depth = 0;
    let buf = '';
    for (const ch of cleaned) {
      if (ch === '(') depth += 1;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      if (ch === ',' && depth === 0) {
        defs.push(buf.trim());
        buf = '';
      } else {
        buf += ch;
      }
    }
    if (buf.trim()) defs.push(buf.trim());

    for (const def of defs) {
      if (!def) continue;
      if (/^(?:PRIMARY|UNIQUE|CHECK|FOREIGN|CONSTRAINT|EXCLUDE)\b/i.test(def)) continue;
      const colMatch = def.match(/^"?([a-z_][a-z0-9_]*)"?\s+([a-z][a-z0-9_\s()[\]]*)/i);
      if (!colMatch) continue;
      const colName = colMatch[1].toLowerCase();
      const rawTypeToken = colMatch[2]
        .trim()
        .replace(/\b(?:PRIMARY|NOT|NULL|DEFAULT|UNIQUE|REFERENCES|CHECK|CONSTRAINT|COLLATE)\b[\s\S]*$/i, '')
        .trim();
      const colSpec = tableSpec.columns[colName];
      if (!colSpec) {
        errors.push(`[fixture:col] ${fileLabel}:${lineNo} mock table "public.${tableName}" invents non-canonical column "${colName}"`);
        continue;
      }
      const fixtureFam = normalizePgTypeFamily(rawTypeToken);
      const canonFam = normalizePgTypeFamily(colSpec.dataType);
      if (fixtureFam !== 'unknown' && canonFam !== 'unknown' && fixtureFam !== canonFam) {
        // Allow numeric/integer equivalence only if strict match isn't violated? Keep strict!
        errors.push(`[fixture:type] ${fileLabel}:${lineNo} mock column "public.${tableName}.${colName}" type "${rawTypeToken}" (${fixtureFam}) != canonical "${colSpec.dataType}" (${canonFam})`);
      }
    }
  }
}

export function checkSqlMigrationSnippet(sql, fileLabel, canonical, errors) {
  const cleaned = stripComments(sql);
  // 1. Guard explicit leads.assigned_to regression anywhere in SQL
  if (/\bFROM\s+public\.leads\b[\s\S]{0,160}\bassigned_to\b/i.test(cleaned)) {
    errors.push(`[sql:leads] ${fileLabel} references non-canonical column "assigned_to" on public.leads (use "owner_id")`);
  }
  // 2. Check INSERT INTO public.<table> (col1, col2, ...)
  const insertRe = /INSERT\s+INTO\s+public\.([a-z_][a-z0-9_]*)\s*\(([^)]+)\)/gi;
  let iMatch;
  while ((iMatch = insertRe.exec(cleaned)) !== null) {
    const tbl = iMatch[1].toLowerCase();
    const spec = canonical.tables[tbl];
    if (!spec) continue;
    const cols = iMatch[2].split(',').map((c) => c.trim().replace(/^"|"$/g, '').toLowerCase()).filter(Boolean);
    for (const col of cols) {
      if (!spec.columns[col]) {
        errors.push(`[sql:insert] ${fileLabel} INSERT INTO public.${tbl} references non-canonical column "${col}"`);
      }
    }
  }
  // 3. Check simple single-table WHERE predicates: FROM public.<table> [alias] WHERE ...
  const fromWhereRe = /FROM\s+public\.([a-z_][a-z0-9_]*)\s+(?:AS\s+)?(?:([a-z_][a-z0-9_]*)\s+)?WHERE\s+([^;)]+)/gi;
  let wMatch;
  while ((wMatch = fromWhereRe.exec(cleaned)) !== null) {
    const tbl = wMatch[1].toLowerCase();
    const spec = canonical.tables[tbl];
    if (!spec) continue;
    const cond = wMatch[3].split(/\b(?:ORDER\s+BY|GROUP\s+BY|LIMIT|OFFSET|UNION|EXCEPT|INTERSECT)\b/i)[0];
    // Skip multi-table joins in this lightweight check
    if (/\bJOIN\b/i.test(cond)) continue;
    const colPredRe = /(?:^|\bAND\b|\bOR\b|\()\s*(?:[a-z_][a-z0-9_]*\.)?([a-z_][a-z0-9_]*)\s*(?:=|<>|!=|<|>|<=|>=|\bIS\b|\bIN\b)/gi;
    let cMatch;
    while ((cMatch = colPredRe.exec(cond)) !== null) {
      const col = cMatch[1].toLowerCase();
      if (/^(?:true|false|null|not|and|or|coalesce|clock_timestamp|now|case|when|then|else|end|exists)$/.test(col)) continue;
      if (col.startsWith('p_') || col.startsWith('v_')) continue;
      if (!spec.columns[col]) {
        errors.push(`[sql:where] ${fileLabel} WHERE on public.${tbl} references non-canonical column "${col}"`);
      }
    }
  }
}

export function checkDatabaseTsInterfaces(tsSource, canonical, errors) {
  for (const [iface, tbl] of Object.entries(TS_INTERFACE_TABLE_MAP)) {
    const spec = canonical.tables[tbl];
    if (!spec) {
      errors.push(`[types:table] Missing canonical table "${tbl}" for TS interface "${iface}"`);
      continue;
    }
    const re = new RegExp(`export\\s+interface\\s+${iface}\\s*\\{([\\s\\S]*?)\\n\\}`, 'm');
    const m = tsSource.match(re);
    if (!m) {
      errors.push(`[types:interface] Missing interface "${iface}" in src/types/database.ts`);
      continue;
    }
    const allow = TS_INTERFACE_ALLOWLIST[iface] || new Set();
    const lines = m[1].split('\n');
    let depth = 0;
    for (const line of lines) {
      const trimmed = line.trim();
      if (depth === 0 && trimmed && !trimmed.startsWith('//') && !trimmed.startsWith('|') && !trimmed.startsWith('*')) {
        const fieldMatch = trimmed.match(/^([a-z_][a-z0-9_]*)\??\s*:/i);
        if (fieldMatch) {
          const field = fieldMatch[1];
          if (!allow.has(field) && !spec.columns[field]) {
            errors.push(`[types:field] src/types/database.ts interface "${iface}" declares non-canonical field "${field}" (table "${tbl}")`);
          }
        }
      }
      for (const ch of line) {
        if (ch === '{') depth += 1;
        else if (ch === '}') depth = Math.max(0, depth - 1);
      }
    }
  }
}

export function checkMigrationOrdering(fileNames, errors) {
  const seen = new Map();
  const versions = [];
  for (const name of fileNames) {
    if (!name.endsWith('.sql')) continue;
    const m = name.match(/^(\d+)_/);
    if (!m) continue;
    const ver = m[1];
    if (seen.has(ver)) {
      errors.push(`[migrations:dup] Duplicate migration version prefix "${ver}": ${seen.get(ver)} and ${name}`);
    } else {
      seen.set(ver, name);
      versions.push(ver);
    }
  }
  const p51 = ['20261223040000', '20261223050000', '20261223060000'];
  for (const v of p51) {
    if (!seen.has(v)) errors.push(`[migrations:missing] Expected Phase 5.1 migration version "${v}" not found`);
  }
}

export function verifySchemaContracts(options = {}) {
  const root = options.root || ROOT;
  const canonicalPath = options.canonicalPath || DEFAULT_CANONICAL_PATH;
  const canonical = JSON.parse(fs.readFileSync(canonicalPath, 'utf8'));
  const errors = [];

  if (!canonical.tables || Object.keys(canonical.tables).length < 20) {
    errors.push('[canonical] Missing or incomplete canonical.tables metadata');
    return { ok: false, errors, stats: {} };
  }

  // Required constraints & indexes on Phase 5.1 targets
  const requiredIndexes = [
    ['workspace_insights', 'uq_workspace_insights_org_dedupe'],
    ['autopilot_scheduler_state', 'autopilot_scheduler_state_pkey'],
    ['scheduler_health_state', 'scheduler_health_state_pkey'],
    ['workspace_knowledge_gaps', 'uq_workspace_knowledge_gaps_org_topic'],
  ];
  for (const [tbl, idx] of requiredIndexes) {
    const spec = canonical.tables[tbl];
    if (!spec || !Array.isArray(spec.indexes) || !spec.indexes.includes(idx)) {
      errors.push(`[canonical:index] Required index "${idx}" missing on "${tbl}"`);
    }
  }

  // Verify nullability invariants on core columns
  if (canonical.tables.leads?.columns?.owner_id?.nullable !== true) {
    errors.push('[canonical:nullability] leads.owner_id expected nullable=true');
  }
  if (canonical.tables.workspace_knowledge_gaps?.columns?.sample_questions?.dataType !== 'ARRAY') {
    errors.push('[canonical:type] workspace_knowledge_gaps.sample_questions expected ARRAY');
  }

  // Migration ordering + Phase 5.1 SQL checks
  const migDir = path.join(root, 'supabase', 'migrations');
  const migFiles = fs.existsSync(migDir) ? fs.readdirSync(migDir).sort() : [];
  checkMigrationOrdering(migFiles, errors);
  for (const f of migFiles) {
    if (!f.startsWith('20261223') || !f.endsWith('.sql')) continue;
    const sql = fs.readFileSync(path.join(migDir, f), 'utf8');
    checkSqlMigrationSnippet(sql, `supabase/migrations/${f}`, canonical, errors);
  }

  // App queries & RPC calls
  const srcFiles = walkFiles(path.join(root, 'src'), ['.ts', '.tsx']);
  for (const full of srcFiles) {
    const rel = path.relative(root, full).replace(/\\/g, '/');
    const txt = fs.readFileSync(full, 'utf8');
    checkQueryChainSnippet(txt, rel, canonical, errors);
    checkRpcCallSnippet(txt, rel, canonical, errors);
  }

  // Test mock fixtures (exclude schema-contract self-test which embeds intentional negative DDL strings)
  const testFiles = walkFiles(path.join(root, 'tests'), ['.ts', '.mjs']);
  for (const full of testFiles) {
    const rel = path.relative(root, full).replace(/\\/g, '/');
    if (rel === 'tests/test-schema-contracts.ts') continue;
    const txt = fs.readFileSync(full, 'utf8');
    checkFixtureDdlSnippet(txt, rel, canonical, errors);
  }

  // TS DB interfaces
  const dbTypesPath = path.join(root, 'src', 'types', 'database.ts');
  if (fs.existsSync(dbTypesPath)) {
    checkDatabaseTsInterfaces(fs.readFileSync(dbTypesPath, 'utf8'), canonical, errors);
  } else {
    errors.push('[types:file] Missing src/types/database.ts');
  }

  return {
    ok: errors.length === 0,
    errors,
    stats: {
      tablesChecked: Object.keys(canonical.tables).length,
      rpcsChecked: Object.keys(canonical.rpcs || {}).length + Object.keys(canonical.pendingPhase51Rpcs || {}).length,
      migrationsScanned: migFiles.filter((f) => f.endsWith('.sql')).length,
      srcFilesScanned: srcFiles.length,
      testFilesScanned: testFiles.length,
    },
  };
}

const isCli = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isCli) {
  const res = verifySchemaContracts();
  console.log(JSON.stringify(res.stats));
  if (!res.ok) {
    for (const e of res.errors) console.error('SCHEMA_CONTRACT_ERROR:', e);
    process.exit(1);
  }
  console.log('[OK] Schema contract verification passed (0 violations).');
}
