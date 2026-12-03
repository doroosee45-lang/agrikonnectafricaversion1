/**
 * Remédiation pré-production V1 — preuves de bout en bout (API réelle +
 * PostgreSQL embarqué ; jamais la base Supabase).
 * Référence : docs/AUDIT_PREPROD_BACKEND_DB_V1.md.
 *
 *   H-01 : import CSV et ajout de membre sans énumération de comptes, coopérative
 *          vérifiée exigée, 500 lignes maximum
 *   H-02 : routes group-offers démontées (404)
 *   M-03 : PATCH /cooperatives/current validé
 *   M-04 : JSON imbriqué sur 400 000 niveaux → 422, jamais 500
 *   M-05 : polygone de plus de 2 000 sommets → 422
 *   M-06 : URL javascript: refusée
 *   M-08 : annuaire de messagerie limité aux profils publics, sans nom personnel
 *   M-11 : magasin de limitation partagé (PostgreSQL)
 *   F-05 : GET /media validé
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startHarness } from './support/harness.mjs';

// Aucun import de src/ en tête : `config/env.js` doit être chargé APRÈS
// startHarness(), sinon l'application viserait la configuration réelle.

const PASSWORD = 'Motdepasse!2026';
let h;
let A; // responsable de la coopérative
let B; // compte existant, cible des invitations
let coopOrg;
let coopId;
let ferme;

const inscrire = async (cle, phone) => {
  const email = `${cle}-remed-e2e@agrikonnect.test`;
  const r = await h.request('POST', '/auth/register', {
    body: {
      accountType: 'FARMER', firstName: cle, lastName: 'Remediation', email, phone,
      password: PASSWORD, confirmPassword: PASSWORD, acceptedTerms: true,
      countryCode: 'CD', province: 'Kinshasa', city: 'Kinshasa', locale: 'fr',
    },
  });
  assert.equal(r.status, 201, `inscription ${cle} : ${JSON.stringify(r.body)}`);
  const id = r.body.data.user.id;
  await h.prisma.profile.update({ where: { id }, data: { emailVerifiedAt: new Date() } });
  const c = await h.request('POST', '/auth/login', { body: { identifier: email, password: PASSWORD } });
  assert.equal(c.status, 200, `connexion ${cle} : ${JSON.stringify(c.body).slice(0, 300)}`);
  return { id, email, token: c.body.data.session.accessToken };
};

const avecCoop = () => ({ 'X-Organization-Id': coopOrg });

before(async () => {
  h = await startHarness();
  A = await inscrire('awa', '+243899000301');
  B = await inscrire('ben', '+243899000302');

  const coop = await h.request('POST', '/organizations', {
    token: A.token,
    body: { type: 'COOPERATIVE', name: 'Coop Remédiation', countryCode: 'CD', province: 'Kinshasa', city: 'Kinshasa', currency: 'CDF' },
  });
  assert.equal(coop.status, 201, JSON.stringify(coop.body));
  coopOrg = coop.body.data.id ?? coop.body.data.organization?.id;
  const courante = await h.request('GET', '/cooperatives/current', { token: A.token, headers: avecCoop() });
  assert.equal(courante.status, 200, JSON.stringify(courante.body));
  coopId = courante.body.data.id;

  const f = await h.request('POST', '/farms', {
    token: A.token,
    body: { name: 'Ferme Remédiation', farmType: 'FAMILIALE', countryCode: 'CD', province: 'Kinshasa', territory: 'Lukunga', latitude: -4.3, longitude: 15.3 },
  });
  assert.equal(f.status, 201, JSON.stringify(f.body));
  ferme = f.body.data.farm.id;
});

after(async () => {
  await h?.stop();
});

/* ── H-01 ─────────────────────────────────────────────────────────────────── */

test('H-01 : import réservé aux coopératives vérifiées (403)', async () => {
  const r = await h.request('POST', `/cooperatives/${coopId}/members/import`, {
    token: A.token, headers: avecCoop(), body: { csv: `email\n${B.email}`, dryRun: true },
  });
  assert.equal(r.status, 403, JSON.stringify(r.body));
  assert.equal(await h.prisma.cooperativeMember.count({ where: { cooperativeId: coopId } }), 0);
});

test('H-01 : essai à blanc et import réel ne révèlent aucun compte', async () => {
  await h.prisma.verification.create({
    data: {
      id: 'ver_remed_coop_000000000000001', subjectType: 'ORGANIZATION', subjectId: coopOrg,
      organizationId: coopOrg, level: 'ORGANIZATION_VERIFIED', status: 'APPROVED',
    },
  });
  const csv = ['email', B.email, 'inconnu-1@exemple.cd', 'inconnu-2@exemple.cd'].join('\n');
  const essai = await h.request('POST', `/cooperatives/${coopId}/members/import`, {
    token: A.token, headers: avecCoop(), body: { csv, dryRun: true },
  });
  assert.equal(essai.status, 200, JSON.stringify(essai.body));
  const texte = JSON.stringify(essai.body);
  for (const identifiant of [B.email, 'inconnu-1@exemple.cd', 'inconnu-2@exemple.cd']) {
    assert.equal(texte.includes(identifiant), false, `${identifiant} absent de la réponse`);
  }
  assert.deepEqual(essai.body.data.results, [], 'aucune ligne détaillée (pas d’erreur de format)');
  assert.equal(essai.body.data.summary.accepted, 3, 'les 3 lignes sont traitées de la même façon');
  assert.equal(essai.body.message, 'Invitation ou traitement enregistré si le compte existe.');

  const reel = await h.request('POST', `/cooperatives/${coopId}/members/import`, {
    token: A.token, headers: avecCoop(), body: { csv, dryRun: false },
  });
  assert.equal(reel.status, 200, JSON.stringify(reel.body));
  assert.deepEqual(reel.body.data.summary, { ...essai.body.data.summary, dryRun: false }, 'même résumé qu’à blanc');
  const membres = await h.prisma.cooperativeMember.findMany({ where: { cooperativeId: coopId } });
  assert.deepEqual(membres.map((m) => m.memberUserId), [B.id], 'seul le compte réel est invité');
  const trace = await h.prisma.auditLog.findFirst({ where: { action: 'cooperative.members.import', resourceId: coopId } });
  assert.equal(trace.newValue.invited, 1, 'décompte réel réservé au journal d’audit');
  assert.equal(trace.newValue.withoutAccount, 2);
});

test('H-01 : plus de 500 lignes → 422 TOO_MANY_LINES', async () => {
  const lignes = Array.from({ length: 501 }, (_v, i) => `m${i}@exemple.cd`);
  const r = await h.request('POST', `/cooperatives/${coopId}/members/import`, {
    token: A.token, headers: avecCoop(), body: { csv: ['email', ...lignes].join('\n'), dryRun: true },
  });
  assert.equal(r.status, 422, JSON.stringify(r.body).slice(0, 300));
  assert.match(JSON.stringify(r.body), /TOO_MANY_LINES/);
});

test('H-01 : ajout d’un membre — même réponse pour un compte connu ou inconnu', async () => {
  const C = await inscrire('chloe', '+243899000303');
  const connu = await h.request('POST', `/cooperatives/${coopId}/members`, {
    token: A.token, headers: avecCoop(), body: { identifier: C.email, consentScopes: ['profile'] },
  });
  const inconnu = await h.request('POST', `/cooperatives/${coopId}/members`, {
    token: A.token, headers: avecCoop(), body: { identifier: 'personne@exemple.cd', consentScopes: ['profile'] },
  });
  assert.equal(connu.status, 202, JSON.stringify(connu.body));
  assert.equal(inconnu.status, connu.status);
  assert.deepEqual(inconnu.body, connu.body, 'corps identiques');
});

/* ── H-02 ─────────────────────────────────────────────────────────────────── */

test('H-02 : les 5 routes group-offers sont démontées (404)', async () => {
  const base = `/cooperatives/${coopId}/group-offers`;
  for (const [methode, route] of [
    ['POST', `${base}/preview`], ['GET', base], ['POST', base],
    ['POST', `${base}/off_00000000000001/confirm`], ['POST', `${base}/off_00000000000001/cancel`],
  ]) {
    const r = await h.request(methode, route, { token: A.token, headers: avecCoop(), body: methode === 'POST' ? {} : undefined });
    assert.equal(r.status, 404, `${methode} ${route} → ${r.status}`);
  }
});

/* ── M-03 ─────────────────────────────────────────────────────────────────── */

test('M-03 : PATCH /cooperatives/current validé et audité au champ près', async () => {
  for (const corps of [{ foundedYear: 'abc' }, { description: 'd'.repeat(3001) }, { organizationId: 'x' }, {}]) {
    const r = await h.request('PATCH', '/cooperatives/current', { token: A.token, headers: avecCoop(), body: corps });
    assert.equal(r.status, 422, `${JSON.stringify(corps).slice(0, 40)} → ${r.status}`);
  }
  const ok = await h.request('PATCH', '/cooperatives/current', {
    token: A.token, headers: avecCoop(), body: { description: 'Coopérative de maïs', foundedYear: 2015 },
  });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  const trace = await h.prisma.auditLog.findFirst({ where: { resourceId: coopId, action: { contains: 'update' } }, orderBy: { createdAt: 'desc' } });
  assert.ok(trace, 'mise à jour auditée');
  assert.deepEqual(Object.keys(trace.newValue).sort(), ['description', 'foundedYear']);
});

/* ── M-04 ─────────────────────────────────────────────────────────────────── */

test('M-04 : JSON imbriqué sur 400 000 niveaux → 422, jamais 500 ; serveur vivant', async () => {
  const profond = `${'['.repeat(400_000)}${']'.repeat(400_000)}`;
  const r = await h.request('POST', '/public/contact', { body: profond, rawBody: true });
  assert.notEqual(r.status, 500, JSON.stringify(r.body).slice(0, 200));
  assert.ok(r.status === 400 || r.status === 422, `statut ${r.status}`);
  const imbrique = await h.request('POST', '/farms', { token: A.token, body: { name: 'X', meta: JSON.parse(`${'{"a":'.repeat(40)}1${'}'.repeat(40)}`) } });
  assert.equal(imbrique.status, 422);
  assert.match(JSON.stringify(imbrique.body), /TOO_DEEP/);
  assert.equal((await h.request('GET', '/health')).status, 200);
});

/* ── M-05 ─────────────────────────────────────────────────────────────────── */

test('M-05 : polygone de 2 001 sommets → 422 ; parcelle normale acceptée', async () => {
  const anneau = [];
  for (let i = 0; i < 2001; i += 1) {
    const a = (2 * Math.PI * i) / 2001;
    anneau.push([+(15.3 + 0.01 * Math.cos(a)).toFixed(6), +(-4.3 + 0.01 * Math.sin(a)).toFixed(6)]);
  }
  anneau.push(anneau[0]);
  const xxl = await h.request('POST', '/plots', {
    token: A.token, body: { farmId: ferme, name: 'Parcelle XXL', geometry: { type: 'Polygon', coordinates: [anneau] } },
  });
  assert.equal(xxl.status, 422, JSON.stringify(xxl.body).slice(0, 200));
  const carre = [[15.3, -4.3], [15.305, -4.3], [15.305, -4.305], [15.3, -4.305], [15.3, -4.3]];
  const ok = await h.request('POST', '/plots', {
    token: A.token, body: { farmId: ferme, name: 'Parcelle normale', geometry: { type: 'Polygon', coordinates: [carre] } },
  });
  assert.equal(ok.status, 201, JSON.stringify(ok.body));
});

/* ── M-06 ─────────────────────────────────────────────────────────────────── */

test('M-06 : javascript: refusé (site, logo, avatar)', async () => {
  const org = await h.prisma.membership.findFirst({ where: { userId: A.id, organization: { type: 'INDIVIDUAL' } } });
  for (const corps of [{ profileDetails: { website: 'javascript:alert(document.cookie)' } }, { logoUrl: 'javascript:alert(1)' }]) {
    const r = await h.request('PATCH', `/organizations/${org.organizationId}`, { token: A.token, body: corps });
    assert.equal(r.status, 422, `${JSON.stringify(corps)} → ${r.status}`);
    assert.match(JSON.stringify(r.body), /https/, 'refus motivé par le schéma https, pas par une clé inconnue');
  }
  const avatar = await h.request('PATCH', '/me', { token: A.token, body: { avatarUrl: 'javascript:alert(1)' } });
  assert.equal(avatar.status, 422);
  const ok = await h.request('PATCH', `/organizations/${org.organizationId}`, { token: A.token, body: { profileDetails: { website: 'https://awa.exemple.cd' } } });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
});

/* ── F-05 ─────────────────────────────────────────────────────────────────── */

test('F-05 : GET /media validé (tableaux et limite > 100 refusés)', async () => {
  assert.equal((await h.request('GET', '/media?farmId[]=x&farmId[]=y', { token: A.token })).status, 422);
  assert.equal((await h.request('GET', '/media?limit=101', { token: A.token })).status, 422);
  const ok = await h.request('GET', `/media?farmId=${ferme}&limit=10`, { token: A.token });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.ok(Array.isArray(ok.body.data));
});

/* ── M-08 ─────────────────────────────────────────────────────────────────── */

test('M-08 : annuaire limité aux profils publics, nom d’organisation seulement', async () => {
  const avant = await h.request('GET', '/messaging/contacts', { token: B.token });
  assert.equal(avant.status, 200, JSON.stringify(avant.body));
  const liste = (r) => r.body.data?.items ?? r.body.data ?? [];
  assert.equal(liste(avant).some((c) => c.id === coopOrg), false, 'profil non public : absent');

  await h.prisma.organization.update({ where: { id: coopOrg }, data: { settings: { publicProfile: true } } });
  const apres = await h.request('GET', '/messaging/contacts', { token: B.token });
  const coop = liste(apres).find((c) => c.id === coopOrg);
  assert.ok(coop, 'profil public : listé');
  assert.equal(coop.name, 'Coop Remédiation', 'nom de l’organisation');
  assert.equal(JSON.stringify(liste(apres)).includes('Remediation'), false, 'aucun nom de famille de membre');
});

/* ── M-11 ─────────────────────────────────────────────────────────────────── */

test('M-11 : magasin PostgreSQL — compteur partagé, fenêtre et remise à zéro', async () => {
  const { PostgresRateLimitStore } = await import('../../src/middleware/rateLimitStore.js');
  const s1 = new PostgresRateLimitStore('preuve', h.prisma);
  const s2 = new PostgresRateLimitStore('preuve', h.prisma); // « seconde instance »
  s1.init({ windowMs: 60_000 });
  s2.init({ windowMs: 60_000 });
  assert.equal((await s1.increment('ip:1')).totalHits, 1);
  assert.equal((await s2.increment('ip:1')).totalHits, 2, 'compteur partagé entre instances');
  const etat = await s1.increment('ip:1');
  assert.equal(etat.totalHits, 3);
  assert.ok(etat.resetTime.getTime() > Date.now());
  await s1.decrement('ip:1');
  assert.equal((await s2.get('ip:1')).totalHits, 2);
  await s1.resetKey('ip:1');
  assert.equal(await s2.get('ip:1'), undefined);

  const autre = new PostgresRateLimitStore('autre', h.prisma);
  autre.init({ windowMs: 60_000 });
  assert.equal((await autre.increment('ip:1')).totalHits, 1, 'préfixes isolés');

  const court = new PostgresRateLimitStore('court', h.prisma);
  court.init({ windowMs: 50 });
  await court.increment('k');
  await new Promise((r) => setTimeout(r, 80));
  assert.equal((await court.increment('k')).totalHits, 1, 'fenêtre expirée : nouveau compteur');
});
