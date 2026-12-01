import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { startHarness } from './support/harness.mjs';
import { codeFrais } from './support/codeMfa.mjs';

/**
 * Mission finale de stabilisation — risques R-04, R-12, R-16.
 * Banc : PostgreSQL 18.4 embarqué isolé, faux GoTrue, serveur Express réel,
 * MFA TOTP réelle (secrets du banc). Rien n'est VALIDÉ en environnement réel.
 */

let h;
let currentCode;
let cleVerrouSujet;
const PASSWORD = 'MotDePasse!2026';
const comptes = {};
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const connexion = (identifier, extra = {}) => h.request('POST', '/auth/login', { body: { identifier, password: PASSWORD, ...extra } });

const inscrire = async (cle, roles = null) => {
  const email = `${cle}-mf@agrikonnect.test`;
  const r = await h.request('POST', '/auth/register', { body: { accountType: 'FARMER', firstName: `${cle}x`, lastName: 'Final', email, password: PASSWORD, countryCode: 'CD', locale: 'fr' } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const id = r.body.data.user.id;
  await h.prisma.profile.update({ where: { id }, data: { emailVerifiedAt: new Date() } });
  if (roles) await h.prisma.membership.updateMany({ where: { userId: id }, data: { roles } });
  comptes[cle] = { id, email, organizationId: r.body.data.organization.id, token: (await connexion(email)).body.data.session.accessToken };
};
const tenirVerrou = async (cle, ms) => {
  let pris;
  const prisLe = new Promise((r) => { pris = r; });
  const fin = h.prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${cle}, 0))`;
    pris();
    await pause(ms);
  }, { timeout: ms + 10_000 });
  await prisLe;
  return fin;
};
const attentesDeVerrou = async () => (await h.prisma.$queryRaw`SELECT count(*)::int AS n FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND wait_event = 'advisory'`)[0].n;

before(async () => {
  h = await startHarness();
  ({ currentCode } = await import('../../src/modules/auth/mfa.service.js'));
  ({ cleVerrouSujet } = await import('../../src/shared/conversations.js'));
  for (const cle of ['ana', 'bob', 'cid']) await inscrire(cle);
  await inscrire('sup', ['SUPER_ADMIN']);
  const setup = await h.request('POST', '/auth/mfa/setup', { token: comptes.sup.token, body: {} });
  comptes.sup.secret = setup.body.data.secret;
  assert.equal((await h.request('POST', '/auth/mfa/confirm', { token: comptes.sup.token, body: { code: await codeFrais(comptes.sup.secret) } })).status, 200);
  const c = await connexion(comptes.sup.email, { mfaCode: await codeFrais(comptes.sup.secret) });
  comptes.sup.token = c.body.data.session.accessToken;
}, { timeout: 300_000 });

after(async () => { await h?.stop?.(); });

// ═══ R-12 : verrou TX-2 (ensureBusinessConversation) ═══════════════════════

const ouvrirDirect = (cle, subjectId) => h.request('POST', '/messaging/conversations', {
  token: comptes[cle].token,
  body: { subjectType: 'DIRECT', subjectId, participantOrgIds: [comptes.bob.organizationId], firstMessage: 'bonjour' },
});

test('R12-1 — verrou du sujet tenu 7 s : l’ouverture concurrente échoue VITE en 503 réessayable (attente bornée), puis réussit sans doublon', async (t) => {
  const subjectId = `direct-${randomUUID()}`;
  const fin = tenirVerrou(cleVerrouSujet('DIRECT', subjectId), 7_000);
  await pause(100);
  const debut = Date.now();
  const r = await ouvrirDirect('ana', subjectId);
  const duree = Date.now() - debut;
  await fin;
  const reprise = await ouvrirDirect('ana', subjectId);
  const rejeu = await ouvrirDirect('ana', subjectId);
  const fils = await h.prisma.conversation.count({ where: { subjectType: 'DIRECT', subjectId } });
  t.diagnostic(`R12-1 : ${r.status} ${r.body?.code} en ${duree} ms ; reprise ${reprise.status} ; rejeu ${rejeu.status} ; fils ${fils}`);
  assert.equal(r.status, 503, JSON.stringify(r.body));
  assert.equal(r.body?.code, 'DB_LOCK_TIMEOUT');
  assert.ok(duree < 3_000, `attente bornée (${duree} ms)`);
  assert.equal(reprise.status, 201);
  assert.equal(rejeu.status, 200);
  assert.equal(fils, 1);
});

test('R12-2 — 10 ouvertures en attente du même sujet : l’API reste disponible (GET /me), connexions rendues', async (t) => {
  const subjectId = `direct-${randomUUID()}`;
  const fin = tenirVerrou(cleVerrouSujet('DIRECT', subjectId), 8_000);
  await pause(100);
  const attentes = Promise.all(Array.from({ length: 10 }, () => ouvrirDirect('ana', subjectId)));
  await pause(400);
  const pendant = await attentesDeVerrou();
  const me = await h.request('GET', '/me', { token: comptes.cid.token });
  const reps = await attentes;
  await pause(200);
  const apres = await attentesDeVerrou();
  await fin;
  const statuts = reps.reduce((a, r) => ({ ...a, [`${r.status}:${r.body?.code ?? ''}`]: (a[`${r.status}:${r.body?.code ?? ''}`] ?? 0) + 1 }), {});
  t.diagnostic(`R12-2 : ouvertures ${JSON.stringify(statuts)} ; attentes de verrou pendant=${pendant} après=${apres} ; GET /me pendant la contention ${me.status}`);
  assert.equal(me.status, 200, 'un endpoint indépendant reste servi');
  assert.ok(reps.every((r) => r.status === 503 && r.body?.code === 'DB_LOCK_TIMEOUT'), JSON.stringify(statuts));
  assert.equal(apres, 0);
});

// ═══ R-04 : rejeu TOTP (CORRIGÉ par D1 — anti-rejeu strict) ════════════════

test('R04 — D1 : un même code TOTP n’est accepté qu’UNE fois (grantRole), ni pour une seconde opération privilégiée ni à la connexion', async (t) => {
  // Ancien constat (mission précédente) : g2 et la connexion répondaient 200.
  const code = await codeFrais(comptes.sup.secret);
  const g1 = await h.request('POST', `/admin/users/${comptes.ana.id}/roles`, { token: comptes.sup.token, body: { role: 'MODERATOR', mfaCode: code, reason: 'constat R-04 (1)' } });
  const g2 = await h.request('POST', `/admin/users/${comptes.cid.id}/roles`, { token: comptes.sup.token, body: { role: 'MODERATOR', mfaCode: code, reason: 'constat R-04 (2)' } });
  const login = await connexion(comptes.sup.email, { mfaCode: code });
  t.diagnostic(`R04 : même code → grantRole ${g1.status}, grantRole ${g2.status}, connexion ${login.status}`);
  assert.equal(g1.status, 200, JSON.stringify(g1.body));
  assert.equal(g2.status, 401, 'D1 : le code déjà consommé est refusé');
  assert.equal(login.status, 401, 'D1 : refusé aussi à la connexion');
  assert.equal((await h.prisma.membership.findFirst({ where: { userId: comptes.cid.id } })).roles.includes('MODERATOR'), false, 'aucun rôle attribué par le rejeu');
});

// ═══ R-16 / D2 : aucun résidu ══════════════════════════════════════════════

test('R16 — groupe réduit au créateur : 403, aucune conversation, aucun message, aucun audit de création', async () => {
  const avant = { c: await h.prisma.conversation.count(), m: await h.prisma.message.count(), a: await h.prisma.auditLog.count({ where: { action: 'conversation.create' } }) };
  const r = await h.request('POST', '/messaging/groups', { token: comptes.ana.token, body: { name: 'Seul au monde', participantOrgIds: [comptes.ana.organizationId] } });
  const apres = { c: await h.prisma.conversation.count(), m: await h.prisma.message.count(), a: await h.prisma.auditLog.count({ where: { action: 'conversation.create' } }) };
  assert.equal(r.status, 403);
  assert.deepEqual(apres, avant);
});
