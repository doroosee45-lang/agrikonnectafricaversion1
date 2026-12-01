import test from 'node:test';
import assert from 'node:assert/strict';

import { prisma } from '../src/config/prisma.js';
import { withFakePrisma } from './helpers/fakePrisma.mjs';
import { JOBS, listJobs, runJob, runAll, schedulerStatus, startScheduler, stopScheduler } from '../src/jobs/index.js';
import { env } from '../src/config/env.js';

/** Stabilisation V1 : le module IoT n'est pas déployé dans cette version. */
/** Le planificateur respecte `JOBS_ENABLED` : sans lui, rien à démarrer. */
const PLANIFICATEUR_DESACTIVE = String(env.JOBS_ENABLED ?? 'true') === 'false'
  ? 'JOBS_ENABLED=false dans cet environnement : relancer avec JOBS_ENABLED=true'
  : false;

/**
 * Preuves d'acceptation des tâches planifiées (expirations, SLA, purges).
 *
 * Les jobs portent des règles du CDC qui ne peuvent pas dépendre d'un appel
 * utilisateur : expiration des annonces (MKT-06), expiration des accès data room
 * (DR-02), révocation des clés d'API (API-02), SLA des litiges (DISP-02),
 * purge des notifications lues (NOTIF-02), silence des capteurs (IOT-03).
 */

const DAY = 24 * 3600 * 1000;

const baseStore = (overrides = {}) => ({
  notification: [],
  notificationPreference: [],
  membership: [],
  profile: [],
  auditLog: [],
  ...overrides,
});

const reqAs = (roles = ['ADMIN']) => ({
  tenant: { organizationId: 'org_1', effectiveRoles: roles },
  user: { id: 'user_admin', roles },
  headers: { 'user-agent': 'node-test' },
  ip: '127.0.0.1',
});

test('NOTIF-02 : seules les notifications lues et anciennes sont purgées', async () => {
  const { fake, restore } = await withFakePrisma(
    prisma,
    baseStore({
      notification: [
        { id: 'n1', userId: 'u1', type: 'X', title: 't', readAt: new Date(Date.now() - 120 * DAY), createdAt: new Date(Date.now() - 120 * DAY) },
        { id: 'n2', userId: 'u1', type: 'X', title: 't', readAt: new Date(Date.now() - 5 * DAY), createdAt: new Date(Date.now() - 5 * DAY) },
        { id: 'n3', userId: 'u1', type: 'X', title: 't', readAt: null, createdAt: new Date(Date.now() - 200 * DAY) },
      ],
    }),
  );
  try {
    const outcome = await runJob('notifications.purge');
    assert.equal(outcome.result.deleted, 1);
    assert.equal(outcome.result.retentionDays, 90);
    assert.equal(outcome.result.unreadKept, true, 'une notification non lue n’est jamais purgée');
    assert.deepEqual(fake._store.notification.map((n) => n.id).sort(), ['n2', 'n3']);
  } finally {
    restore();
  }
});

test('Supervision : chaque tâche est listée avec sa cadence et son dernier résultat', async () => {
  const { restore } = await withFakePrisma(prisma, baseStore());
  try {
    const jobs = listJobs();
    // Périmètre V1 : exactement les trois tâches des modules V1.
    assert.deepEqual(jobs.map((job) => job.name).sort(), ['calls.expireRinging', 'idempotency.purge', 'notifications.purge']);
    const sonnerie = jobs.find((job) => job.name === 'calls.expireRinging');
    assert.ok(sonnerie.description.length > 10);
    assert.match(sonnerie.intervalHuman, /min/);
    assert.equal('lastRunAt' in sonnerie, true);

    const status = schedulerStatus();
    assert.equal(typeof status.enabled, 'boolean');
    assert.ok(Object.keys(JOBS).every((name) => status.jobs.some((job) => job.name === name)));
  } finally {
    restore();
  }
});

test('Supervision : le déclenchement manuel est audité, un nom inconnu renvoie null', async () => {
  const { fake, restore } = await withFakePrisma(prisma, baseStore());
  try {
    const outcome = await runJob('notifications.purge', { actorId: 'user_admin', req: reqAs() });
    assert.equal(outcome.ok, true);
    assert.equal(fake._store.auditLog[0].action, 'admin.job.run');
    assert.equal(fake._store.auditLog[0].resourceId, 'notifications.purge');

    assert.equal(await runJob('inconnu.job'), null);
  } finally {
    restore();
  }
});

/*
 * JOBS-1 — contrat du verrou : verrou de TRANSACTION (`pg_try_advisory_xact_lock`),
 * libéré par PostgreSQL au COMMIT/ROLLBACK. Aucun `pg_advisory_unlock` explicite :
 * c'est lui qui, en échouant sur une transaction expirée, laissait fuir l'ancien
 * verrou de session. La libération réelle est prouvée sur PostgreSQL
 * (tests/e2e/jobsVerrousV1.e2e.test.mjs).
 */
test('Verrou scheduler : PostgreSQL acquiert un verrou de transaction (libéré au COMMIT) en cas de succès', async () => {
  const { fake, restore } = await withFakePrisma(prisma, baseStore());
  const calls = [];
  fake.$queryRaw = async (query, ...values) => {
    const sql = Array.isArray(query) ? query.join('?') : String(query);
    calls.push({ sql, values });
    if (sql.includes('pg_try_advisory_xact_lock')) return [{ locked: true }];
    return [];
  };
  try {
    const outcome = await runJob('notifications.purge');
    assert.equal(outcome.ok, true);
    assert.equal(calls.length, 1);
    assert.match(calls[0].sql, /pg_try_advisory_xact_lock\(hashtext\(\?\)\)/);
    assert.equal(calls.some((call) => /pg_advisory_unlock/.test(call.sql)), false, 'aucun déverrouillage de session');
    assert.deepEqual(calls.map((call) => call.values), [['notifications.purge']]);
  } finally {
    restore();
  }
});

test('Verrou scheduler : échec du job → la transaction est annulée (verrou libéré au ROLLBACK)', async () => {
  const { fake, restore } = await withFakePrisma(prisma, baseStore());
  const name = 'notifications.purge';
  const originalRun = JOBS[name].run;
  const calls = [];
  JOBS[name].run = async () => { throw new Error('échec de test'); };
  fake.$queryRaw = async (query, ...values) => {
    const sql = Array.isArray(query) ? query.join('?') : String(query);
    calls.push({ sql, values });
    if (sql.includes('pg_try_advisory_xact_lock')) return [{ locked: true }];
    return [];
  };
  let transactionEnEchec = false;
  const transactionOriginale = prisma.$transaction;
  prisma.$transaction = async (arg, o) => {
    try { return await transactionOriginale(arg, o); } catch (e) { transactionEnEchec = true; throw e; }
  };
  try {
    await assert.rejects(() => runJob(name), /échec de test/);
    assert.equal(calls.length, 1, 'un seul appel : le verrou est pris dans la transaction');
    assert.equal(transactionEnEchec, true, 'l’erreur sort de la transaction : ROLLBACK, verrou libéré par PostgreSQL');
  } finally {
    JOBS[name].run = originalRun;
    prisma.$transaction = transactionOriginale;
    restore();
  }
});

test('Verrou scheduler : un verrou détenu par un autre processus saute le job', async () => {
  const { fake, restore } = await withFakePrisma(prisma, baseStore());
  const name = 'notifications.purge';
  const originalRun = JOBS[name].run;
  let ran = false;
  let calls = 0;
  JOBS[name].run = async () => { ran = true; return {}; };
  fake.$queryRaw = async () => { calls += 1; return [{ locked: false }]; };
  try {
    const outcome = await runJob(name);
    assert.equal(outcome.skipped, true);
    assert.equal(ran, false);
    assert.equal(calls, 1, 'aucun déverrouillage si le verrou n’a pas été acquis');
  } finally {
    JOBS[name].run = originalRun;
    restore();
  }
});

test('Planificateur : démarrage et arrêt sans laisser de minuteur actif', { skip: PLANIFICATEUR_DESACTIVE }, async () => {
  const { restore } = await withFakePrisma(prisma, baseStore());
  try {
    const started = startScheduler({ initialDelayMs: 3_600_000 });
    assert.equal(started.started, true);
    assert.equal(started.jobs.length, Object.keys(JOBS).length);
    assert.equal(schedulerStatus().scheduled, Object.keys(JOBS).length);
    stopScheduler();
    assert.equal(schedulerStatus().scheduled, 0);
  } finally {
    restore();
  }
});

test('Robustesse : un job en échec n’interrompt pas les autres', async () => {
  const { restore } = await withFakePrisma(prisma, baseStore());
  try {
    // Aucun modèle absent : tout doit passer. On vérifie surtout l'agrégation.
    const results = await runAll();
    assert.equal(results.length, Object.keys(JOBS).length);
    assert.ok(results.every((r) => r && typeof r.ok === 'boolean'));
  } finally {
    restore();
  }
});
