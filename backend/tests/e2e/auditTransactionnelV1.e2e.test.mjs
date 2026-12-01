import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startHarness } from './support/harness.mjs';

/**
 * §8 du mandat — « transaction annoncée réussie alors qu'une opération
 * critique échoue ». Création d'exploitation (idempotente, audit DANS la
 * transaction) avec un échec SQL de l'écriture d'audit.
 * Banc : PostgreSQL 18.4 embarqué isolé, faux GoTrue. Rien n'est VALIDÉ.
 */
let h;
let token;
const PASSWORD = 'MotDePasse!2026';

before(async () => {
  h = await startHarness();
  const email = 'audit-tx@agrikonnect.test';
  const r = await h.request('POST', '/auth/register', { body: { accountType: 'FARMER', firstName: 'Audit', lastName: 'Tx', email, password: PASSWORD, countryCode: 'CD', locale: 'fr' } });
  await h.prisma.profile.update({ where: { id: r.body.data.user.id }, data: { emailVerifiedAt: new Date() } });
  token = (await h.request('POST', '/auth/login', { body: { identifier: email, password: PASSWORD } })).body.data.session.accessToken;
}, { timeout: 240_000 });

after(async () => { await h?.stop?.(); });

test('AUD-1 — échec SQL de l’audit dans la transaction de création : jamais un 201 pour une exploitation inexistante', async (t) => {
  const original = h.prisma.$transaction;
  let injecte = false;
  h.prisma.$transaction = (cb, o) => {
    if (typeof cb !== 'function') return original.call(h.prisma, cb, o);
    return original.call(h.prisma, (tx) => cb(new Proxy(tx, {
      get: (cible, prop) => (prop === 'auditLog'
        ? new Proxy(cible.auditLog, { get: (al, k) => (k === 'create' ? async (args) => { if (args?.data?.action === 'farm.create') { injecte = true; await cible.$executeRawUnsafe('SELECT 1/0'); } return al.create(args); } : al[k]) })
        : cible[prop]),
    })), o);
  };
  let r;
  try {
    r = await h.request('POST', '/farms', { token, headers: { 'Idempotency-Key': `aud-${Date.now()}` }, body: { name: 'Ferme audit en échec', countryCode: 'CD' } });
  } finally { h.prisma.$transaction = original; }
  const id = r.body?.data?.farm?.id;
  const enBase = id ? await h.prisma.farm.findUnique({ where: { id } }) : null;
  const total = await h.prisma.farm.count({ where: { name: 'Ferme audit en échec' } });
  t.diagnostic(`AUD-1 : injection=${injecte} ; réponse ${r.status} (exploitation annoncée ${id ?? 'aucune'}) ; en base=${Boolean(enBase)} ; exploitations portant ce nom ${total}`);
  assert.ok(injecte, 'l’échec a bien été injecté dans l’audit transactionnel');
  assert.notEqual(r.status, 201, 'aucune création annoncée sans écriture réelle');
  assert.equal(total, 0);
});
