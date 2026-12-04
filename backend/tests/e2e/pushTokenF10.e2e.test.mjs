/**
 * Audit F-10 (Lot C, Phase 2 V1) — détournement d'un jeton push, de bout en
 * bout sur PostgreSQL embarqué (routes réelles, transaction réelle).
 *
 * Les deux chemins d'enregistrement sont couverts :
 *   - `POST /me/push-devices` (installation choisie par l'application) ;
 *   - `POST /notifications/register-token` (installation facultative, sinon
 *     DÉRIVÉE du jeton — elle ne doit jamais valoir preuve d'installation).
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { startHarness } from './support/harness.mjs';

// Aucun import de src/ en tête : `config/env.js` doit être chargé APRÈS startHarness().

const PASSWORD = 'Motdepasse!2026';
let h;
let A;
let B;

const jeton = () => `fcm${crypto.randomBytes(40).toString('hex')}`;

const inscrire = async (cle, phone) => {
  const email = `${cle}-f10-e2e@agrikonnect.test`;
  const r = await h.request('POST', '/auth/register', {
    body: {
      accountType: 'FARMER', firstName: cle, lastName: 'PushF10', email, phone,
      password: PASSWORD, confirmPassword: PASSWORD, acceptedTerms: true,
      countryCode: 'CD', province: 'Kinshasa', city: 'Kinshasa', locale: 'fr',
    },
  });
  assert.equal(r.status, 201, `inscription ${cle} : ${JSON.stringify(r.body)}`);
  const id = r.body.data.user.id;
  await h.prisma.profile.update({ where: { id }, data: { emailVerifiedAt: new Date() } });
  const c = await h.request('POST', '/auth/login', { body: { identifier: email, password: PASSWORD } });
  assert.equal(c.status, 200, `connexion ${cle} : ${JSON.stringify(c.body).slice(0, 300)}`);
  return { id, token: c.body.data.session.accessToken };
};

const enregistrer = (compte, corps) => h.request('POST', '/me/push-devices', { token: compte.token, body: { provider: 'FCM', ...corps } });
const ligneDe = (token) => h.prisma.pushDevice.findUnique({ where: { provider_token: { provider: 'FCM', token } } });

before(async () => {
  h = await startHarness();
  A = await inscrire('awa', '+243899000501');
  B = await inscrire('ben', '+243899000502');
});

after(async () => {
  await h?.stop();
});

test('F-10 — jeton actif d’un autre compte, autre installation : 409, rien n’est modifié, refus audité', async () => {
  const T = jeton();
  assert.equal((await enregistrer(A, { token: T, installationId: 'inst-awa-0001' })).status, 201);
  const avant = await ligneDe(T);

  const r = await enregistrer(B, { token: T, installationId: 'inst-ben-0001' });
  assert.equal(r.status, 409, JSON.stringify(r.body));
  assert.equal(r.body.code, 'CONFLICT');
  assert.equal(r.body.details?.code, 'PUSH_TOKEN_OWNED');
  assert.equal(JSON.stringify(r.body).includes(T), false, 'le jeton ne doit jamais être renvoyé');

  const apres = await ligneDe(T);
  assert.equal(apres.userId, A.id);
  assert.equal(apres.revokedAt, null);
  assert.equal(apres.installationId, avant.installationId);

  const traces = await h.prisma.auditLog.findMany({ where: { actorId: B.id, action: 'push.device.register.rejected' } });
  assert.equal(traces.length, 1);
  assert.equal(traces[0].newValue.tokenSuffix, T.slice(-6));
  assert.equal(JSON.stringify(traces[0]).includes(T), false, 'jamais le jeton complet dans l’audit');

  // Ben ne voit pas l'appareil d'Awa ; Awa le voit toujours.
  const listeB = await h.request('GET', '/me/push-devices', { token: B.token });
  assert.equal(listeB.body.data.some((a) => a.id === apres.id), false);
  const listeA = await h.request('GET', '/me/push-devices', { token: A.token });
  assert.equal(listeA.body.data.some((a) => a.id === apres.id), true);
});

test('F-10 — /notifications/register-token sans installation : l’identifiant dérivé du jeton ne contourne pas la règle', async () => {
  const T = jeton();
  // Awa s'enregistre par le chemin « jeton seul » : installation dérivée du jeton.
  assert.equal((await h.request('POST', '/notifications/register-token', { token: A.token, body: { token: T, platform: 'android' } })).status, 201);

  // Ben présente le même jeton par le même chemin : même identifiant dérivé, et pourtant refus.
  const r = await h.request('POST', '/notifications/register-token', { token: B.token, body: { token: T, platform: 'android' } });
  assert.equal(r.status, 409, JSON.stringify(r.body));
  assert.equal((await ligneDe(T)).userId, A.id);
});

test('F-10 — même installation (changement de compte sur le même téléphone) : le jeton passe au nouveau compte', async () => {
  const T = jeton();
  assert.equal((await enregistrer(A, { token: T, installationId: 'inst-partagee-0001' })).status, 201);

  const r = await enregistrer(B, { token: T, installationId: 'inst-partagee-0001' });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const ligne = await ligneDe(T);
  assert.equal(ligne.userId, B.id);
  assert.equal(ligne.revokedAt, null);
});

test('F-10 — jeton révoqué (appareil retiré par son titulaire) : reprise permise depuis une autre installation', async () => {
  const T = jeton();
  const cree = await enregistrer(A, { token: T, installationId: 'inst-awa-0002' });
  assert.equal(cree.status, 201);
  assert.equal((await h.request('DELETE', `/me/push-devices/${cree.body.data.id}`, { token: A.token })).status, 200);

  const r = await enregistrer(B, { token: T, installationId: 'inst-ben-0002' });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal((await ligneDe(T)).userId, B.id);
});

test('Non-régression — rotation : un nouveau jeton pour la même installation révoque l’ancien', async () => {
  const T1 = jeton();
  const T2 = jeton();
  assert.equal((await enregistrer(B, { token: T1, installationId: 'inst-ben-0003' })).status, 201);
  assert.equal((await enregistrer(B, { token: T2, installationId: 'inst-ben-0003' })).status, 201);
  const ancien = await ligneDe(T1);
  assert.equal(ancien.revokedReason, 'rotated');
  assert.equal((await ligneDe(T2)).revokedAt, null);
});

test('Non-régression — réenregistrement du même jeton par son titulaire : 201, réponse sans jeton en clair', async () => {
  const T = jeton();
  assert.equal((await enregistrer(A, { token: T, installationId: 'inst-awa-0003' })).status, 201);
  const r = await enregistrer(A, { token: T, installationId: 'inst-awa-0003' });
  assert.equal(r.status, 201);
  assert.equal(r.body.data.tokenSuffix, T.slice(-6));
  assert.equal(JSON.stringify(r.body).includes(T), false);
});

/* ───────── AG-18 : enregistrements concurrents (verrou transactionnel) ───────── */

test('AG-18 — même jeton inconnu présenté EN MÊME TEMPS par deux comptes : un seul titulaire, l’autre reçoit 409', async () => {
  for (let i = 0; i < 8; i += 1) {
    const T = jeton();
    const [ra, rb] = await Promise.all([
      enregistrer(A, { token: T, installationId: `inst-awa-course-${i}` }),
      enregistrer(B, { token: T, installationId: `inst-ben-course-${i}` }),
    ]);
    const statuts = [ra.status, rb.status].sort();
    assert.deepEqual(statuts, [201, 409], `tour ${i} : ${ra.status}/${rb.status} ${JSON.stringify([ra.body, rb.body]).slice(0, 300)}`);
    const gagnant = ra.status === 201 ? A : B;
    const ligne = await ligneDe(T);
    assert.equal(ligne.userId, gagnant.id, `tour ${i} : le jeton appartient au compte qui a reçu 201`);
    assert.equal(ligne.revokedAt, null);
  }
});

test('AG-18 — rotation concurrente : deux jetons de la même installation, un seul reste actif', async () => {
  for (let i = 0; i < 5; i += 1) {
    const T1 = jeton();
    const T2 = jeton();
    const installationId = `inst-ben-rotation-${i}`;
    const reponses = await Promise.all([
      enregistrer(B, { token: T1, installationId }),
      enregistrer(B, { token: T2, installationId }),
    ]);
    assert.deepEqual(reponses.map((r) => r.status), [201, 201]);
    const actifs = await h.prisma.pushDevice.count({ where: { provider: 'FCM', installationId, revokedAt: null } });
    assert.equal(actifs, 1, `tour ${i} : une installation n'a qu'un jeton actif`);
  }
});
