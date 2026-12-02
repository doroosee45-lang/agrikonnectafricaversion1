import { createRequire } from 'node:module'; import path from 'node:path';
const backend = process.argv[2]; const require = createRequire(path.join(backend, 'package.json'));
require('dotenv').config({ path: path.join(backend, '.env') }); const pg = require('pg');
const u = new URL(process.env.DIRECT_URL); u.searchParams.delete('schema'); u.searchParams.delete('sslmode');
const c = new pg.Client({ connectionString: u.toString(), ssl: { rejectUnauthorized: false }, options: '-c default_transaction_read_only=on -c statement_timeout=20000' });
await c.connect();
try {
  await c.query('BEGIN TRANSACTION READ ONLY');
  const r = await c.query(`SELECT p.proname, pg_get_function_result(p.oid) AS retour, pg_get_userbyid(p.proowner) AS proprietaire, (SELECT string_agg(evtname||':'||evtevent||':'||evtenabled::text, ',') FROM pg_event_trigger e WHERE e.evtfoid = p.oid) AS declencheurs, p.prosecdef AS security_definer,
     has_function_privilege('anon', p.oid, 'EXECUTE') AS anon, has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth
     FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' ORDER BY 1`);
  console.log(JSON.stringify(r.rows));
  const s = await c.query(`SELECT count(*)::int n FROM pg_publication_tables WHERE schemaname='public'`);
  console.log('tables publiées (realtime) :', s.rows[0].n);
} finally { await c.query('ROLLBACK').catch(() => {}); await c.end(); }
