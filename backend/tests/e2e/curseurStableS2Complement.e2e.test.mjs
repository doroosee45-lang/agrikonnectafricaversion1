import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startHarness } from './support/harness.mjs';

/**
 * S2, complément d'étude : MESURES uniquement, aucune modification de
 * l'application, du schéma ni des migrations.
 *  - S2-K1 : origine réelle de `messages.created_at` (base ou moteur Prisma) ;
 *  - S2-K2 : dérive d'horloge entre le curseur (`Date.now()` du serveur Node)
 *            et l'horodatage des messages : perte silencieuse.
 * TESTÉ sur le banc (PostgreSQL embarqué). Rien n'est VALIDÉ.
 */

let h;
const PASSWORD = 'MotDePasse!2026';
const comptes = {};
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

const compte = async (cle) => {
  const email = `${cle}-s2k@agrikonnect.test`;
  const r = await h.request('POST', '/auth/register', {
    body: { accountType: 'FARMER', firstName: cle, lastName: 'S2k', email, password: PASSWORD, countryCode: 'CD', locale: 'fr' },
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  await h.prisma.profile.update({ where: { id: r.body.data.user.id }, data: { emailVerifiedAt: new Date() } });
  const c = await h.request('POST', '/auth/login', { body: { identifier: email, password: PASSWORD } });
  comptes[cle] = { id: r.body.data.user.id, organizationId: r.body.data.organization.id, token: c.body.data.session.accessToken };
};
const as = (cle, method, p, opts = {}) => h.request(method, p, { token: comptes[cle].token, ...opts });

before(async () => {
  h = await startHarness();
  for (const cle of ['kai', 'lea']) await compte(cle);
}, { timeout: 240_000 });

after(async () => { await h?.stop?.(); });

test('S2-K1 — origine de created_at : mesurée dans une transaction qui attend 1 s avant l’insertion', async (t) => {
  const g = await as('kai', 'POST', '/messaging/groups', { body: { name: 'K1', participantOrgIds: [comptes.lea.organizationId] } });
  assert.equal(g.status, 201);
  const mesure = await h.prisma.$transaction(async (tx) => {
    const [{ debut_tx: debutTx }] = await tx.$queryRaw`SELECT now() AS debut_tx`;
    await tx.$executeRaw`SELECT pg_sleep(1.0)`;
    const avantInsertion = new Date();
    const m = await tx.message.create({
      data: { id: `k1-${Date.now()}`, conversationId: g.body.data.id, senderId: comptes.kai.id, senderOrgId: comptes.kai.organizationId, body: 'k1', attachments: [], readBy: [] },
    });
    const [{ horloge_db: horlogeDb }] = await tx.$queryRaw`SELECT clock_timestamp() AS horloge_db`;
    return { debutTx, avantInsertion, createdAt: m.createdAt, horlogeDb };
  }, { timeout: 10_000 });
  const ecartDebutTx = mesure.createdAt - mesure.debutTx;
  const ecartNode = mesure.createdAt - mesure.avantInsertion;
  const origine = Math.abs(ecartDebutTx) < 200 ? 'BASE (now() = début de transaction)' : Math.abs(ecartNode) < 200 ? 'MOTEUR PRISMA (horloge du processus, au moment de l’insertion)' : 'indéterminée';
  t.diagnostic(`S2-K1 : created_at − début de transaction = ${ecartDebutTx} ms ; created_at − horloge Node avant insertion = ${ecartNode} ms ; origine mesurée : ${origine}`);
  assert.notEqual(origine, 'indéterminée');
});

test('S2-K2 — dérive d’horloge : curseur Node en avance de 5 s sur l’horodatage → message validé APRÈS le tirage, jamais livré', async (t) => {
  const g = await as('kai', 'POST', '/messaging/groups', { body: { name: 'K2', participantOrgIds: [comptes.lea.organizationId] } });
  const convId = g.body.data.id;
  const sync = (lastPulledAt) => as('lea', 'POST', '/messaging/sync', { body: { lastPulledAt, roomIds: [convId] } });
  // Premier tirage complet pour se placer à jour.
  const initial = await sync(0);
  assert.equal(initial.status, 200, JSON.stringify(initial.body));

  const DERIVE_MS = 5_000;
  const vraiNow = Date.now;
  Date.now = () => vraiNow() + DERIVE_MS; // l'horloge du curseur (serveur Node) avance de 5 s
  let tirage;
  try { tirage = await sync(initial.body.data.serverTimestamp); } finally { Date.now = vraiNow; }

  await pause(50);
  const envoi = await as('kai', 'POST', `/messaging/conversations/${convId}/messages`, { body: { body: 'après le tirage' } });
  assert.ok([200, 201].includes(envoi.status), JSON.stringify(envoi.body));
  const suivant = await sync(tirage.body.data.serverTimestamp);
  const recu = (suivant.body.data.created ?? []).some((m) => m.content === 'après le tirage');
  // Contre-preuve sans dérive.
  const sansDerive = await sync(initial.body.data.serverTimestamp);
  const recuSansDerive = (sansDerive.body.data.created ?? []).some((m) => m.content === 'après le tirage');
  t.diagnostic(`S2-K2 : dérive ${DERIVE_MS} ms ; message envoyé ${envoi.status} APRÈS le tirage ; livré au tirage suivant avec le curseur en avance=${recu} ; livré avec un curseur sans dérive=${recuSansDerive}`);
  assert.equal(recuSansDerive, true, 'contre-preuve : sans dérive, le message est livré');
  assert.equal(recu, false, 'constat : avec un curseur en avance, le message est perdu pour ce client');
});
