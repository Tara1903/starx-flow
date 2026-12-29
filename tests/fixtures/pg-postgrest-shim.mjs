/**
 * Minimal local-only PostgREST-compatible HTTP bridge over an isolated PostgreSQL 17.12 pool.
 * Lets UNMODIFIED StarX Flow server modules (`executeCapability`, `createBoundApprovalRequest`,
 * `verifyAndConsumeApproval`, `resolveEffectiveAutonomy`, `supabaseAdmin`) execute real SQL
 * queries and RPCs against isolated local PG 17.12 with zero production Supabase access.
 *
 * Strictly binds to `127.0.0.1` with ephemeral port 0. Never usable outside local tests.
 */
import http from 'node:http';

const IDENT_RE = /^[a-z_][a-z0-9_]*$/i;

function qIdent(name) {
  if (!IDENT_RE.test(name)) throw new Error(`Unsafe SQL identifier: ${name}`);
  return `"${name}"`;
}

function parseFilter(col, rawExpr, params) {
  if (!IDENT_RE.test(col)) throw new Error(`Unsafe filter column: ${col}`);
  const c = qIdent(col);
  if (rawExpr === 'is.null') return `${c} IS NULL`;
  if (rawExpr === 'is.true') return `${c} IS TRUE`;
  if (rawExpr === 'is.false') return `${c} IS FALSE`;
  if (rawExpr === 'not.is.null') return `${c} IS NOT NULL`;
  const m = rawExpr.match(/^(eq|neq|gt|gte|lt|lte|in)\.(.*)$/);
  if (!m) return null;
  const [, op, val] = m;
  if (op === 'in') {
    const inner = val.replace(/^\(/, '').replace(/\)$/, '');
    const items = inner ? inner.split(',').map((s) => s.replace(/^"|"$/g, '')) : [];
    params.push(items);
    return `${c}::text = ANY($${params.length}::text[])`;
  }
  const sqlOp = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=' }[op];
  params.push(val);
  return `${c} ${sqlOp} $${params.length}`;
}

export async function startLocalPostgrestShim(db) {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const chunks = [];
    for await (const ch of req) chunks.push(ch);
    const bodyText = Buffer.concat(chunks).toString('utf8');
    const accept = String(req.headers.accept || '');
    const prefer = String(req.headers.prefer || '');
    const wantsSingle = accept.includes('application/vnd.pgrst.object+json');
    const wantsReturn = prefer.includes('return=representation');
    const wantsCount = prefer.includes('count=exact');

    const reply = (status, data, extraHeaders = {}) => {
      const payload = data === undefined ? '' : JSON.stringify(data);
      res.writeHead(status, {
        'Content-Type': 'application/json',
        ...extraHeaders,
      });
      res.end(payload);
    };

    try {
      // RPC endpoint: POST /rest/v1/rpc/<fn>
      if (url.pathname.startsWith('/rest/v1/rpc/')) {
        const fn = url.pathname.slice('/rest/v1/rpc/'.length);
        if (!IDENT_RE.test(fn)) return reply(400, { message: 'Invalid RPC name' });
        const args = bodyText ? JSON.parse(bodyText) : {};
        const keys = Object.keys(args);
        const params = [];
        const placeholders = keys.map((k) => {
          if (!IDENT_RE.test(k)) throw new Error(`Unsafe RPC arg: ${k}`);
          const v = args[k];
          params.push(v !== null && typeof v === 'object' ? JSON.stringify(v) : v);
          return `${qIdent(k)} := $${params.length}`;
        });
        const sql = `SELECT public.${qIdent(fn)}(${placeholders.join(', ')}) AS res`;
        const { rows } = await db.query(sql, params);
        return reply(200, rows[0]?.res ?? null);
      }

      if (!url.pathname.startsWith('/rest/v1/')) {
        return reply(404, { message: 'Unknown shim path' });
      }
      const table = url.pathname.slice('/rest/v1/'.length);
      if (!IDENT_RE.test(table)) return reply(400, { message: 'Invalid table name' });

      const selectRaw = url.searchParams.get('select') || '*';
      const selectCols = selectRaw === '*'
        ? '*'
        : selectRaw
            .split(',')
            .map((s) => s.trim())
            .filter((s) => IDENT_RE.test(s))
            .map(qIdent)
            .join(', ') || '*';

      const whereParts = [];
      const params = [];
      for (const [k, v] of url.searchParams.entries()) {
        if (['select', 'order', 'limit', 'offset', 'on_conflict'].includes(k)) continue;
        const clause = parseFilter(k, v, params);
        if (clause) whereParts.push(clause);
      }
      const whereSql = whereParts.length ? ` WHERE ${whereParts.join(' AND ')}` : '';

      if (req.method === 'GET' || req.method === 'HEAD') {
        let orderSql = '';
        const orderParam = url.searchParams.get('order');
        if (orderParam) {
          const parts = orderParam.split(',').map((o) => {
            const [col, dir] = o.split('.');
            if (!IDENT_RE.test(col)) return null;
            return `${qIdent(col)} ${dir === 'desc' ? 'DESC' : 'ASC'}`;
          }).filter(Boolean);
          if (parts.length) orderSql = ` ORDER BY ${parts.join(', ')}`;
        }
        let limitSql = '';
        const lim = url.searchParams.get('limit');
        if (lim && /^\d+$/.test(lim)) limitSql = ` LIMIT ${Math.min(Number(lim), 500)}`;

        const countSql = wantsCount ? `SELECT count(*)::int AS c FROM public.${qIdent(table)}${whereSql}` : null;
        const countRes = countSql ? (await db.query(countSql, params)).rows[0]?.c ?? 0 : null;
        const { rows } = req.method === 'HEAD'
          ? { rows: [] }
          : await db.query(`SELECT ${selectCols} FROM public.${qIdent(table)}${whereSql}${orderSql}${limitSql}`, params);

        const headers = countRes !== null ? { 'Content-Range': `0-${Math.max(0, rows.length - 1)}/${countRes}` } : {};
        if (wantsSingle) {
          if (rows.length === 0) return reply(406, { code: 'PGRST116', message: '0 rows' }, headers);
          return reply(200, rows[0], headers);
        }
        return reply(200, rows, headers);
      }

      if (req.method === 'POST') {
        const parsed = bodyText ? JSON.parse(bodyText) : {};
        const arr = Array.isArray(parsed) ? parsed : [parsed];
        const inserted = [];
        for (const row of arr) {
          const cols = Object.keys(row).filter((k) => IDENT_RE.test(k));
          const rowParams = cols.map((c) => {
            const v = row[c];
            if (v === null || v === undefined) return null;
            if (typeof v === 'object' && !Array.isArray(v)) return JSON.stringify(v);
            if (Array.isArray(v) && v.some((x) => typeof x === 'object' && x !== null)) return JSON.stringify(v);
            return v;
          });
          const placeholders = rowParams.map((_, i) => `$${i + 1}`).join(', ');
          const sql = `INSERT INTO public.${qIdent(table)} (${cols.map(qIdent).join(', ')}) VALUES (${placeholders}) RETURNING ${selectCols}`;
          const { rows } = await db.query(sql, rowParams);
          if (rows[0]) inserted.push(rows[0]);
        }
        if (!wantsReturn) return reply(201, wantsSingle ? inserted[0] ?? null : inserted);
        return reply(201, wantsSingle ? inserted[0] ?? null : inserted);
      }

      if (req.method === 'PATCH') {
        const patch = bodyText ? JSON.parse(bodyText) : {};
        const cols = Object.keys(patch).filter((k) => IDENT_RE.test(k));
        const setParts = [];
        for (const c of cols) {
          const v = patch[c];
          if (v !== null && typeof v === 'object' && !Array.isArray(v)) params.push(JSON.stringify(v));
          else params.push(v === undefined ? null : v);
          setParts.push(`${qIdent(c)} = $${params.length}`);
        }
        const sql = `UPDATE public.${qIdent(table)} SET ${setParts.join(', ')}${whereSql} RETURNING ${selectCols}`;
        const { rows } = await db.query(sql, params);
        if (wantsSingle) {
          if (rows.length === 0) return reply(406, { code: 'PGRST116', message: '0 rows' });
          return reply(200, rows[0]);
        }
        return reply(200, rows);
      }

      if (req.method === 'DELETE') {
        const sql = `DELETE FROM public.${qIdent(table)}${whereSql} RETURNING ${selectCols}`;
        const { rows } = await db.query(sql, params);
        return reply(200, wantsSingle ? rows[0] ?? null : rows);
      }

      return reply(405, { message: `Unsupported method ${req.method}` });
    } catch (err) {
      const code = err?.code || 'SHIM_ERR';
      const status = code === '23505' ? 409 : code === '42501' ? 403 : 400;
      return reply(status, { code, message: err instanceof Error ? err.message : String(err) });
    }
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return {
    baseUrl,
    async close() {
      await new Promise((resolve) => server.close(resolve));
    },
  };
}
