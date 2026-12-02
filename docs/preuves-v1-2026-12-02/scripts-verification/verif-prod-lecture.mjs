// Vérification STRICTEMENT en lecture seule de la base référencée par backend/.env.
// - Transaction READ ONLY + ROLLBACK, default_transaction_read_only, statement_timeout.
// - N'affiche aucune URL, aucun secret, aucune donnée personnelle : seulement des agrégats.
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const backend = process.argv[2];
const require = createRequire(path.join(backend, 'package.json'));
require('dotenv').config({ path: path.join(backend, '.env') });
const pg = require('pg');

const h = (v) => createHash('sha256').update(String(v)).digest('hex').slice(0, 12);
const url = new URL(process.env.DIRECT_URL);
url.searchParams.delete('schema');
url.searchParams.delete('sslmode');
const client = new pg.Client({
  connectionString: url.toString(),
  ssl: { rejectUnauthorized: false },
  options: '-c default_transaction_read_only=on -c statement_timeout=20000',
  application_name: 'audit-v1-lecture-seule',
});

const out = {};
await client.connect();
try {
  await client.query('BEGIN TRANSACTION READ ONLY');
  // Chaque requête dans un point de sauvegarde : une erreur est rapportée sans annuler la suite.
  const q = async (sql, params) => {
    await client.query('SAVEPOINT s');
    try {
      const r = (await client.query(sql, params)).rows;
      await client.query('RELEASE SAVEPOINT s');
      return r;
    } catch (e) {
      await client.query('ROLLBACK TO SAVEPOINT s');
      throw e;
    }
  };

  out.session = (await q(`SELECT current_setting('transaction_read_only') AS tx_read_only,
      current_setting('default_transaction_read_only') AS default_read_only,
      current_user AS role, (SELECT rolbypassrls FROM pg_roles WHERE rolname = current_user) AS bypass_rls,
      split_part(version(), ' ', 2) AS pg_version`))[0];

  // 1. Empreinte (identification de la base utilisée par la production)
  out.empreinte = (await q(`SELECT
      (SELECT count(*) FROM crops)::int AS crops_total,
      (SELECT count(*) FROM crops WHERE status = 'VALIDATED' AND deleted_at IS NULL)::int AS crops_publiables,
      (SELECT json_object_agg(status, n) FROM (SELECT status, count(*)::int n FROM countries GROUP BY 1) x) AS countries_par_statut,
      (SELECT count(*) FROM countries)::int AS countries_total,
      (SELECT count(*) FROM blog_posts)::int AS blog_total,
      (SELECT count(*) FROM blog_posts WHERE status = 'PUBLISHED')::int AS blog_publies,
      (SELECT count(*) FROM farms WHERE deleted_at IS NULL)::int AS farms_actives,
      (SELECT count(*) FROM profiles)::int AS profiles_total`).catch((e) => [{ erreur: e.message }]))[0];
  out.blogPublies = (await q(`SELECT id FROM blog_posts WHERE status = 'PUBLISHED'`).catch(() => [])).map((r) => h(r.id));

  // 2. Migrations Prisma
  const locales = fs.readdirSync(path.join(backend, 'prisma/migrations')).filter((d) => /^\d{14}_/.test(d)).sort();
  const appliquees = await q(`SELECT migration_name, finished_at, rolled_back_at, applied_steps_count, logs IS NOT NULL AS a_des_logs
      FROM _prisma_migrations ORDER BY started_at`);
  const terminees = appliquees.filter((m) => m.finished_at && !m.rolled_back_at).map((m) => m.migration_name);
  out.migrations = {
    locales: locales.length,
    lignesTable: appliquees.length,
    terminees: terminees.length,
    manquantes: locales.filter((m) => !terminees.includes(m)),
    inconnuesEnLocal: [...new Set(appliquees.map((m) => m.migration_name))].filter((m) => !locales.includes(m)),
    echoueesOuAnnulees: appliquees.filter((m) => !m.finished_at || m.rolled_back_at)
      .map((m) => ({ nom: m.migration_name, fini: Boolean(m.finished_at), annulee: Boolean(m.rolled_back_at) })),
    derniere: terminees.at(-1),
  };

  // 3. Socle V1 : tables, colonnes, index, fonction
  const colonnes = await q(`SELECT table_name, column_name, data_type, is_nullable, column_default
      FROM information_schema.columns WHERE table_schema = 'public'`);
  const col = (t, c) => colonnes.find((r) => r.table_name === t && r.column_name === c);
  const attendu = [
    ['domain_events', 'id'], ['domain_events', 'sequence'], ['domain_events', 'type'], ['domain_events', 'aggregate_type'],
    ['domain_events', 'aggregate_id'], ['domain_events', 'organization_id'], ['domain_events', 'payload'], ['domain_events', 'occurred_at'],
    ['plots', 'code'], ['plots', 'country_code'], ['plots', 'province'],
    ['productions', 'lot_code'], ['productions', 'country_code'],
    ['organizations', 'currency'], ['organizations', 'province'],
  ];
  out.socle = attendu.map(([t, c]) => {
    const r = col(t, c);
    return { colonne: `${t}.${c}`, present: Boolean(r), type: r?.data_type ?? null, nullable: r?.is_nullable ?? null,
      defaut: r?.column_default ? r.column_default.replace(/'.*?'/g, "'…'") : null };
  });
  const index = await q(`SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND indexname = ANY($1)`,
    [['plots_code_key', 'productions_lot_code_key', 'domain_events_sequence_key', 'domain_events_type_sequence_idx',
      'domain_events_organization_id_sequence_idx', 'domain_events_aggregate_type_aggregate_id_sequence_idx']]);
  out.indexSocle = index.map((r) => r.indexname).sort();
  out.fonctionTraceCode = (await q(`SELECT count(*)::int AS n FROM pg_proc WHERE proname = 'agk_trace_code'`))[0].n;
  out.qualiteSocle = (await q(`SELECT
      (SELECT count(*) FROM plots WHERE code IS NULL)::int AS plots_sans_code,
      (SELECT count(*) FROM plots WHERE code !~ '^PLT-')::int AS plots_code_hors_format,
      (SELECT count(*) FROM productions WHERE lot_code IS NULL)::int AS prod_sans_lot,
      (SELECT count(*) FROM productions WHERE lot_code !~ '^LOT-')::int AS prod_lot_hors_format,
      (SELECT count(*) FROM domain_events)::int AS evenements_outbox`).catch((e) => [{ erreur: e.message }]))[0];

  // 4. Dérive : colonnes attendues par le client Prisma (DMMF) absentes de la base
  const { Prisma } = require('@prisma/client');
  const tables = new Set(colonnes.map((r) => r.table_name));
  const manquantes = [];
  const tablesAbsentes = [];
  for (const m of Prisma.dmmf.datamodel.models) {
    const t = m.dbName ?? m.name;
    if (!tables.has(t)) { tablesAbsentes.push(t); continue; }
    for (const f of m.fields.filter((x) => x.kind === 'scalar' || x.kind === 'enum')) {
      if (!col(t, f.dbName ?? f.name)) manquantes.push(`${t}.${f.dbName ?? f.name}`);
    }
  }
  const tablesPrisma = new Set(Prisma.dmmf.datamodel.models.map((m) => m.dbName ?? m.name));
  out.derive = {
    modelesPrisma: tablesPrisma.size,
    tablesPublicEnBase: tables.size,
    tablesPrismaAbsentesEnBase: tablesAbsentes,
    colonnesPrismaAbsentesEnBase: manquantes,
    tablesEnBaseHorsPrisma: [...tables].filter((t) => !tablesPrisma.has(t) && t !== '_prisma_migrations').sort(),
  };
  out.academia = (await q(`SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name LIKE 'academic%' ORDER BY 1`)).map((r) => r.table_name);

  // 5. RLS et droits
  const rls = await q(`SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity, pg_get_userbyid(c.relowner) AS owner
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p')`);
  const v1 = ['profiles', 'organizations', 'memberships', 'farms', 'plots', 'plot_crop_history', 'productions', 'crops',
    'cooperatives', 'cooperative_members', 'media', 'documents', 'verifications', 'verification_documents', 'reports',
    'audit_logs', 'domain_events', 'conversations', 'messages', 'notifications', 'call_sessions', 'call_participants',
    'call_events', 'push_devices', 'mfa_secrets', 'otp_codes', 'tokens', 'idempotency_keys', 'soil_assessments', 'settings'];
  out.rls = {
    tables: rls.length,
    rlsActive: rls.filter((r) => r.relrowsecurity).length,
    sansRls: rls.filter((r) => !r.relrowsecurity).map((r) => r.relname).sort(),
    forceRls: rls.filter((r) => r.relforcerowsecurity).length,
    proprietaires: [...new Set(rls.map((r) => r.owner))],
    tablesV1Verifiees: v1.filter((t) => rls.some((r) => r.relname === t)).length,
    tablesV1Absentes: v1.filter((t) => !rls.some((r) => r.relname === t)),
    tablesV1SansRls: v1.filter((t) => rls.some((r) => r.relname === t && !r.relrowsecurity)),
  };
  out.politiques = (await q(`SELECT tablename, policyname, roles::text, cmd FROM pg_policies WHERE schemaname='public' ORDER BY 1`));
  out.droitsApi = await q(`SELECT grantee, privilege_type, count(*)::int AS tables
      FROM information_schema.role_table_grants WHERE table_schema='public' AND grantee IN ('anon','authenticated')
      GROUP BY 1,2 ORDER BY 1,2`);
  out.droitsSequencesApi = (await q(`SELECT count(*)::int AS n FROM information_schema.usage_privileges
      WHERE object_schema='public' AND object_type='SEQUENCE' AND grantee IN ('anon','authenticated')`))[0].n;
  out.droitsParDefaut = (await q(`SELECT pg_get_userbyid(defaclrole) AS role, coalesce(n.nspname,'(toutes)') AS schema,
      defaclobjtype AS type, defaclacl::text AS acl FROM pg_default_acl d LEFT JOIN pg_namespace n ON n.oid = d.defaclnamespace`))
    .map((r) => ({ ...r, anonOuAuthenticated: /(^|[{,])(anon|authenticated)=/.test(r.acl) }))
    .map(({ acl, ...r }) => r);
  out.schemaPublicUsage = (await q(`SELECT has_schema_privilege('anon','public','USAGE') AS anon_usage,
      has_schema_privilege('authenticated','public','USAGE') AS auth_usage`).catch(() => [{}]))[0];
  out.fonctionsExecutablesParApi = (await q(`SELECT count(*)::int AS n FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='public' AND (has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE'))`))[0].n;
} finally {
  await client.query('ROLLBACK').catch(() => {});
  await client.end();
}
console.log(JSON.stringify(out, null, 2));
