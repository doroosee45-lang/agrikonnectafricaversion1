import './helpers/pinTestEnv.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

import { prisma } from '../src/config/prisma.js';
import { withFakePrisma } from './helpers/fakePrisma.mjs';
import * as productions from '../src/modules/productions/productions.service.js';
import { listEvents } from '../src/modules/integration/integration.service.js';
import { listEventsSchema } from '../src/modules/integration/integration.schema.js';
import { parseServiceTokens, matchServiceToken } from '../src/middleware/serviceAuth.js';
import { plotCode, lotCode, isTraceCode } from '../src/shared/traceCodes.js';

/**
 * Consolidation du socle V1 (architecture 3 blocs) — preuves :
 *  - codes traçables de parcelle et de lot ;
 *  - jetons de service de l'API d'intégration (fermée par défaut) ;
 *  - isolation tenant à la mise à jour d'une récolte ;
 *  - publication des événements de domaine et lecture par curseur.
 */

const A = 'org_aaaaaaaaaa';
const B = 'org_bbbbbbbbbb';
const req = (organizationId, userId = 'user_a') => ({
  tenant: { organizationId, effectiveRoles: ['FARMER'] },
  user: { id: userId, roles: ['FARMER'] },
  headers: {},
  ip: '127.0.0.1',
});

const store = () => ({
  farm: [
    { id: 'farm_a_000001', organizationId: A, countryCode: 'CD', province: 'Kinshasa', deletedAt: null },
    { id: 'farm_b_000001', organizationId: B, countryCode: 'CM', province: 'Centre', deletedAt: null },
  ],
  plot: [
    { id: 'plot_a_000001', organizationId: A, farmId: 'farm_a_000001', code: 'PLT-CD-AAAA1111', deletedAt: null },
    { id: 'plot_b_000001', organizationId: B, farmId: 'farm_b_000001', code: 'PLT-CM-BBBB1111', deletedAt: null },
  ],
  crop: [{ id: 'crop_cassava', slug: 'manioc', units: null, deletedAt: null }],
  production: [
    {
      id: 'prod_a_000001', lotCode: 'LOT-CD-2026-AAAA1111', organizationId: A, countryCode: 'CD',
      farmId: 'farm_a_000001', plotId: 'plot_a_000001', cropId: 'crop_cassava',
      harvestedAt: new Date('2026-06-01'), season: 'A', quantity: 10, unit: 'kg', quantityKg: 10,
      quality: null, source: 'declared', createdBy: 'user_a', deletedAt: null, version: 1,
    },
  ],
  auditLog: [],
  domainEvent: [],
});

// ─── Codes traçables ──────────────────────────────────────────────────────

test('Codes traçables : format pays + aléa Crockford, lot daté par l\'année de récolte', () => {
  assert.match(plotCode('cd'), /^PLT-CD-[0-9A-HJKMNP-TV-Z]{8}$/);
  assert.match(lotCode('CM', '2025-11-03'), /^LOT-CM-2025-[0-9A-HJKMNP-TV-Z]{8}$/);
  assert.match(plotCode(null), /^PLT-XX-/);
  assert.ok(isTraceCode(plotCode('CD')));
  assert.notEqual(plotCode('CD'), plotCode('CD'));
});

// ─── Jetons de service ────────────────────────────────────────────────────

test('API d\'intégration : jetons courts ou mal formés ignorés, correspondance par service', () => {
  const longToken = 'x'.repeat(40);
  const configured = parseServiceTokens(`geo-worker:${longToken}, compliance:court, :${'y'.repeat(40)}, sansdeuxpoints`);
  assert.deepEqual(configured.map((c) => c.name), ['geo-worker']);
  assert.equal(matchServiceToken(longToken, configured), 'geo-worker');
  assert.equal(matchServiceToken('z'.repeat(40), configured), null);
  assert.equal(matchServiceToken(undefined, configured), null);
  assert.deepEqual(parseServiceTokens(''), []);
});

// ─── Isolation tenant à la mise à jour d'une récolte ──────────────────────

test('Récolte : rattacher à l\'exploitation d\'une autre organisation est refusé (404)', async () => {
  const { restore, fake } = await withFakePrisma(prisma, store());
  try {
    await assert.rejects(productions.update('prod_a_000001', { farmId: 'farm_b_000001' }, req(A)), (e) => e.status === 404);
    await assert.rejects(productions.update('prod_a_000001', { plotId: 'plot_b_000001' }, req(A)), (e) => e.status === 404);
    assert.equal(fake._store.production[0].farmId, 'farm_a_000001');
    assert.equal(fake._store.domainEvent.length, 0);
  } finally {
    restore();
  }
});

test('Récolte : mise à jour légitime → événement harvest.updated sans donnée personnelle', async () => {
  const { restore, fake } = await withFakePrisma(prisma, store());
  try {
    await productions.update('prod_a_000001', { quantity: 12 }, req(A));
    const [event] = fake._store.domainEvent;
    assert.equal(event.type, 'harvest.updated');
    assert.equal(event.aggregateId, 'prod_a_000001');
    assert.equal(event.organizationId, A);
    assert.equal(event.payload.lotCode, 'LOT-CD-2026-AAAA1111');
    assert.deepEqual(event.payload.changedFields, ['quantity']);
  } finally {
    restore();
  }
});

test('Récolte : déclaration → code de lot, pays d\'origine et événement harvest.declared', async () => {
  const { restore, fake } = await withFakePrisma(prisma, store());
  try {
    const { production } = await productions.create(
      { farmId: 'farm_a_000001', plotId: 'plot_a_000001', cropId: 'crop_cassava', harvestedAt: new Date('2026-07-10'), season: 'B', quantity: 5, unit: 'kg' },
      req(A),
    );
    assert.match(production.lotCode, /^LOT-CD-2026-/);
    assert.equal(production.countryCode, 'CD');
    const event = fake._store.domainEvent.find((e) => e.type === 'harvest.declared');
    assert.equal(event.aggregateId, production.id);
    assert.equal(event.payload.plotId, 'plot_a_000001');
  } finally {
    restore();
  }
});

// ─── Lecture de l'outbox par curseur ──────────────────────────────────────

test('Événements : curseur exclusif, filtre par type, nextAfter = dernière séquence', async () => {
  const base = { aggregateType: 'plot', organizationId: A, countryCode: 'CD', actorId: null, schemaVersion: 1, payload: {}, occurredAt: new Date() };
  const initial = {
    domainEvent: [
      { ...base, id: 'evt1', sequence: 1n, type: 'plot.created', aggregateId: 'p1' },
      { ...base, id: 'evt2', sequence: 2n, type: 'harvest.declared', aggregateId: 'h1' },
      { ...base, id: 'evt3', sequence: 3n, type: 'plot.boundary_changed', aggregateId: 'p1' },
    ],
  };
  const { restore } = await withFakePrisma(prisma, initial);
  try {
    const all = await listEvents(listEventsSchema.parse({ after: '1' }));
    assert.deepEqual(all.items.map((e) => e.sequence), ['2', '3']);
    assert.equal(all.nextAfter, '3');

    const plots = await listEvents(listEventsSchema.parse({ types: 'plot.created,plot.boundary_changed' }));
    assert.deepEqual(plots.items.map((e) => e.id), ['evt1', 'evt3']);

    const empty = await listEvents(listEventsSchema.parse({ after: '3' }));
    assert.equal(empty.items.length, 0);
    assert.equal(empty.nextAfter, '3');
  } finally {
    restore();
  }
});

// ─── Atomicité (NFR-03 / TX1-RC4) ─────────────────────────────────────────

test('Atomicité : un audit en échec dans la transaction fait échouer la mise à jour (jamais avalé)', async () => {
  const { restore, fake } = await withFakePrisma(prisma, store());
  try {
    fake.auditLog.create = async () => { throw new Error('audit indisponible'); };
    await assert.rejects(productions.update('prod_a_000001', { quantity: 99 }, req(A)), /audit indisponible/);
    assert.equal(fake._store.domainEvent.length, 0, 'aucun événement publié après l\'échec de l\'audit');
  } finally {
    restore();
  }
});

test('Atomicité : un événement en échec dans la transaction fait échouer l\'archivage', async () => {
  const { restore, fake } = await withFakePrisma(prisma, store());
  try {
    fake.domainEvent.create = async () => { throw new Error('outbox indisponible'); };
    await assert.rejects(productions.archive('prod_a_000001', req(A)), /outbox indisponible/);
  } finally {
    restore();
  }
});
