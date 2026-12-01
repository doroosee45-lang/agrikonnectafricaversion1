import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startHarness } from './support/harness.mjs';
import { connecterSocket } from './support/socketClient.mjs';

/**
 * Revue contradictoire post-correction TX-1 / TX-3 (stabilisation V1).
 *
 * Environnement : PostgreSQL 18.4 embarqué (banc isolé), FAUX GoTrue, serveur
 * Express réel (instance A, dans ce processus) et, pour DB-RC2, une SECONDE
 * instance Backend dans un processus Node séparé (instance B, son propre pool
 * Prisma) sur la MÊME base. Pas de PgBouncer. Rien n'est VALIDÉ.
 */

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
let h;
let supabaseAdmin;
let supabase;
let messaging;
let rt;
let instanceB;
const PASSWORD = 'MotDePasse!2026';
const IDENTITE = { firstName: 'Orph', lastName: 'Elin', countryCode: 'CD', locale: 'fr' };
const comptes = {};
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

const connexion = (identifier, password = PASSWORD) => h.request('POST', '/auth/login', { body: { identifier, password } });
const compte = async (cle, countryCode = 'CD') => {
  const email = `${cle}-rpc@agrikonnect.test`;
  const r = await h.request('POST', '/auth/register', {
    body: { accountType: 'FARMER', firstName: `${cle}x`, lastName: 'Revue', email, password: PASSWORD, countryCode, locale: 'fr' },
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  await h.prisma.profile.update({ where: { id: r.body.data.user.id }, data: { emailVerifiedAt: new Date() } });
  const c = await connexion(email);
  comptes[cle] = { id: r.body.data.user.id, organizationId: r.body.data.organization.id, token: c.body.data.session.accessToken, email };
};
const as = (cle, method, p, opts = {}) => h.request(method, p, { token: comptes[cle].token, ...opts });
const org = (cle) => comptes[cle].organizationId;
const utilisateurAuthSeul = async (email, attrs = {}) => {
  const { data, error } = await supabaseAdmin.auth.admin.createUser({ email, password: PASSWORD, user_metadata: IDENTITE, ...attrs });
  assert.equal(error, null);
  return data.user;
};
const sessionSupabaseDirecte = async (email) => {
  const s = await supabase.auth.signInWithPassword({ email, password: PASSWORD });
  assert.ok(s.data?.session, JSON.stringify(s.error));
  return s.data.session;
};
const audits = async (id) => Object.fromEntries((await h.prisma.auditLog.groupBy({ by: ['action'], where: { resourceId: id, action: { startsWith: 'auth.profile.' } }, _count: true })).map((a) => [a.action, a._count]));

/** Instance B : processus Node séparé, même base, même faux GoTrue, son propre pool. */
const lancerInstanceB = () => new Promise((resolve, reject) => {
  const code = "const { createApp } = await import('./src/app.js'); const s = createApp().listen(0, '127.0.0.1', () => console.log('PORT=' + s.address().port));";
  const enfant = spawn(process.execPath, ['--input-type=module', '-e', code], { cwd: backendRoot, env: { ...process.env }, stdio: ['ignore', 'pipe', 'pipe'] });
  let tampon = '';
  const delai = setTimeout(() => reject(new Error(`instance B non démarrée : ${tampon.slice(-400)}`)), 120_000);
  enfant.stdout.on('data', (d) => {
    tampon += d;
    const m = tampon.match(/PORT=(\d+)/);
    if (m) { clearTimeout(delai); resolve({ enfant, base: `http://127.0.0.1:${m[1]}/api/v1` }); }
  });
  enfant.stderr.on('data', (d) => { tampon += d; });
  enfant.on('exit', (c) => { clearTimeout(delai); if (!/PORT=/.test(tampon)) reject(new Error(`instance B arrêtée (${c}) : ${tampon.slice(-400)}`)); });
});
const surB = async (cle, method, route, body) => {
  const r = await fetch(`${instanceB.base}${route}`, {
    method,
    headers: { 'content-type': 'application/json', ...(cle ? { authorization: `Bearer ${comptes[cle]?.token ?? cle}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, body: await r.json().catch(() => null), retryAfter: r.headers.get('retry-after') };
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
  ({ supabaseAdmin, supabase } = await import('../../src/config/supabase.js'));
  messaging = await import('../../src/modules/messaging/messaging.service.js');
  for (const cle of ['ama', 'ben', 'cyr', 'dor']) await compte(cle);
  await compte('ext', 'SN'); // autre pays
  const { attachRealtime } = await import('../../src/realtime/index.js');
  const serveur = http.createServer();
  await new Promise((r) => serveur.listen(0, '127.0.0.1', r));
  rt = { serveur, port: serveur.address().port, io: attachRealtime(serveur, { intervalleFiletMs: 60_000 }) };
  instanceB = await lancerInstanceB();
}, { timeout: 300_000 });

after(async () => {
  instanceB?.enfant?.kill();
  rt?.io?.close();
  await new Promise((r) => (rt?.serveur ? rt.serveur.close(() => r()) : r()));
  await h?.stop?.();
});

// ═══ TX1-RC1 : révocation effective ═══════════════════════════════════════

test('TX1-RC1a — après le refus : le jeton d’accès ET le jeton de rafraîchissement d’une session Supabase ANTÉRIEURE sont inutilisables', async (t) => {
  const email = 'rc1a@agrikonnect.test';
  await utilisateurAuthSeul(email);
  const anterieure = await sessionSupabaseDirecte(email); // ouverte AVANT toute connexion à l'API
  const refus = await connexion(email);
  const acces = await h.request('GET', '/me', { token: anterieure.access_token });
  const userSupabase = await supabase.auth.getUser(anterieure.access_token);
  const rafraichir = await h.request('POST', '/auth/refresh', { body: { refreshToken: anterieure.refresh_token } });
  t.diagnostic(`TX1-RC1a : refus ${refus.status} ; ancien jeton d’accès → API ${acces.status}, Supabase getUser ${userSupabase.error ? 'refusé' : 'accepté'} ; ancien jeton de rafraîchissement → ${rafraichir.status}`);
  assert.equal(refus.status, 403);
  assert.equal(acces.status, 401, 'session révoquée : le jeton d’accès antérieur n’est plus reconnu');
  assert.ok(userSupabase.error);
  assert.equal(rafraichir.status, 401, 'le jeton de rafraîchissement antérieur est révoqué');
});

test('TX1-RC1b — défense en profondeur : même avec une session Supabase NEUVE ouverte après le refus, API, MFA, push, notifications et Socket.IO restent fermés', async (t) => {
  const email = 'rc1b@agrikonnect.test';
  await utilisateurAuthSeul(email);
  assert.equal((await connexion(email)).status, 403);
  const neuve = await sessionSupabaseDirecte(email); // Supabase émet toujours un jeton à qui connaît le mot de passe
  const token = neuve.access_token;
  const essais = {
    'GET /me': await h.request('GET', '/me', { token }),
    'POST /auth/mfa/setup': await h.request('POST', '/auth/mfa/setup', { token }),
    'POST /me/push-devices': await h.request('POST', '/me/push-devices', { token, body: { provider: 'FCM', token: 'z'.repeat(40), installationId: 'install-rc1b-1' } }),
    'GET /notifications': await h.request('GET', '/notifications', { token }),
    'GET /messaging/conversations': await h.request('GET', '/messaging/conversations', { token }),
  };
  const socket = await connecterSocket(rt.port, token).then((c) => { c.close?.(); return 'accepté'; }, (e) => `refusé (${String(e.message).slice(0, 60)})`);
  const rafraichi = await h.request('POST', '/auth/refresh', { body: { refreshToken: neuve.refresh_token } });
  const apresRafraichissement = rafraichi.status === 200 ? await h.request('GET', '/me', { token: rafraichi.body.data.session.accessToken }) : null;
  t.diagnostic(`TX1-RC1b : ${JSON.stringify(Object.fromEntries(Object.entries(essais).map(([k, r]) => [k, `${r.status}${r.body?.details?.recoveryPending ? ' recoveryPending' : ''}`])))} ; Socket.IO ${socket} ; /auth/refresh ${rafraichi.status} puis /me ${apresRafraichissement?.status ?? '-'}`);
  for (const [route, r] of Object.entries(essais)) assert.equal(r.status, 403, route);
  assert.match(socket, /^refusé/);
  // Constat : /auth/refresh renouvelle les jetons sans regarder le profil ; ils restent refusés par l'API.
  if (apresRafraichissement) assert.equal(apresRafraichissement.status, 403);
});

// ═══ TX1-RC3 : cohérence de l'identité ═════════════════════════════════════

test('TX1-RC3a — profil applicatif d’un AUTRE utilisateur Supabase portant le même e-mail : la connexion ne touche jamais ce profil', async (t) => {
  // Profil A dont l'utilisateur Supabase a disparu (« orphelin applicatif »), puis
  // un utilisateur Supabase B créé avec la même adresse (console, import…).
  const email = 'rc3a-collision@agrikonnect.test';
  const a = await h.request('POST', '/auth/register', { body: { accountType: 'BUYER', firstName: 'Ada', lastName: 'Avant', email, password: PASSWORD, countryCode: 'CD', locale: 'fr' } });
  assert.equal(a.status, 201);
  const idA = a.body.data.user.id;
  await supabaseAdmin.auth.admin.deleteUser(idA);
  const b = await utilisateurAuthSeul(email, { app_metadata: { agrikonnect_registration: { accountType: 'FARMER' } } });
  const avantA = await h.prisma.profile.findUnique({ where: { id: idA } });
  const r = await connexion(email);
  const apresA = await h.prisma.profile.findUnique({ where: { id: idA } });
  const profilB = await h.prisma.profile.findUnique({ where: { id: b.id } });
  t.diagnostic(`TX1-RC3a : connexion de B ${r.status} ${r.body?.code ?? ''} « ${String(r.body?.message ?? '').slice(0, 90)} » ; profil A modifié=${JSON.stringify(avantA) !== JSON.stringify(apresA)} ; profil B créé=${Boolean(profilB)} ; traces B ${JSON.stringify(await audits(b.id))}`);
  assert.equal(r.status, 409, 'conflit d’identité explicite, pas une 404 ni une connexion sur le profil A');
  assert.deepEqual(apresA, avantA, 'le profil A n’est pas touché');
  assert.equal(profilB, null);
  assert.deepEqual(await audits(b.id), { 'auth.profile.recovery_conflict': 1 });
});

// ═══ TX1-RC4 : échec d'audit ═══════════════════════════════════════════════

test('TX1-RC4 — échec SQL de l’écriture d’audit pendant la récupération : rien n’est validé, aucune réussite annoncée à tort', async (t) => {
  const email = 'rc4-audit@agrikonnect.test';
  const u = await utilisateurAuthSeul(email, { app_metadata: { agrikonnect_registration: { accountType: 'SUPPLIER' } } });
  const original = h.prisma.$transaction;
  h.prisma.$transaction = (cb, o) => {
    h.prisma.$transaction = original;
    return original.call(h.prisma, (tx) => cb(new Proxy(tx, {
      get: (cible, prop) => (prop === 'auditLog'
        ? { ...cible.auditLog, findFirst: cible.auditLog.findFirst.bind(cible.auditLog), create: async () => { await cible.$executeRawUnsafe('SELECT 1/0'); } }
        : cible[prop]),
    })), o);
  };
  let r;
  try { r = await connexion(email); } finally { h.prisma.$transaction = original; }
  const profil = await h.prisma.profile.findUnique({ where: { id: u.id } });
  const orgs = await h.prisma.organization.count({ where: { createdBy: u.id } });
  const reprise = await connexion(email);
  t.diagnostic(`TX1-RC4 : connexion avec audit en échec ${r.status} ${r.body?.code ?? ''} ; profil=${Boolean(profil)} ; organisations ${orgs} ; reprise ${reprise.status} ; traces ${JSON.stringify(await audits(u.id))}`);
  assert.notEqual(r.status, 200, 'aucune connexion réussie si la réparation et sa trace ne sont pas validées');
  // L'échec est annoncé, ce n'est plus une réussite suivie d'un 404 trompeur. Le statut est 422 : c'est la
  // règle GLOBALE préexistante « erreur SQL inconnue (P2010) → 422 » (classement à arbitrer, revue §9).
  assert.equal(r.status, 422, `échec annoncé par la règle globale P2010 — reçu ${r.status}`);
  assert.equal(r.body?.code, 'VALIDATION_ERROR');
  assert.equal(profil, null, 'réparation annulée avec sa trace');
  assert.equal(orgs, 0);
  assert.equal(reprise.status, 200);
  assert.deepEqual(await audits(u.id), { 'auth.profile.recovered': 1 });
});

// ═══ TX3-RC1 : identité logique ════════════════════════════════════════════

const creer = (cle, nom, membres, description) => as(cle, 'POST', '/messaging/groups', { body: { name: nom, participantOrgIds: membres, ...(description ? { description } : {}) } });

test('TX3-RC1 — casse, espaces internes, espaces de bord, description : comportement = règle documentée', async (t) => {
  const base = await creer('ama', 'Famille Kivu', [org('ben')]);
  const casse = await creer('ama', 'famille kivu', [org('ben')]);
  const espaces = await creer('ama', 'Famille  Kivu', [org('ben')]);
  const bords = await creer('ama', '  Famille Kivu  ', [org('ben')]);
  const description = await creer('ama', 'Famille Kivu', [org('ben')], 'autre description');
  const ids = { base, casse, espaces, bords, description };
  t.diagnostic(`TX3-RC1 : ${JSON.stringify(Object.fromEntries(Object.entries(ids).map(([k, r]) => [k, `${r.status}:${r.body.data.id === base.body.data.id ? 'même' : 'autre'}`])))}`);
  assert.notEqual(casse.body.data.id, base.body.data.id, 'sensible à la casse');
  assert.notEqual(espaces.body.data.id, base.body.data.id, 'espaces internes significatifs');
  assert.equal(bords.body.data.id, base.body.data.id, 'espaces de bord ignorés');
  assert.equal(description.body.data.id, base.body.data.id, 'description exclue de l’identité');
  // Constat de la revue (réutilisation annoncée en 201) CORRIGÉ par D3 : 200 et `reused: true`.
  assert.equal(description.status, 200);
  assert.equal(description.body.data.reused, true);
});

// ═══ TX3-RC2 : membres retirés en silence ══════════════════════════════════

test('TX3-RC2 — membres inconnus, supprimés, d’un autre pays : retirés EN SILENCE ; tous invalides → 403', async (t) => {
  const supprimee = await h.prisma.organization.create({ data: { id: `org-supprimee-${Date.now()}`, type: 'INDIVIDUAL', name: 'Supprimée', countryCode: 'CD', deletedAt: new Date() } });
  const demande = [org('ben'), 'org-inconnue-0000000', supprimee.id, org('ext')];
  const r = await creer('ama', 'Silence', demande);
  const g = await h.prisma.conversation.findUnique({ where: { id: r.body.data?.id ?? '' } });
  const tousInvalides = await creer('ama', 'Silence-2', ['org-inconnue-0000000', org('ext')]);
  t.diagnostic(`TX3-RC2 : demandés ${demande.length} (1 valide, 1 inconnu, 1 supprimé, 1 autre pays) → ${r.status}, participants enregistrés ${g?.participantOrgIds.length} (administrateur + ${g ? g.participantOrgIds.length - 1 : 0}) ; réponse porte les rejetés=${JSON.stringify(Object.keys(r.body?.data ?? {}).filter((k) => /reject|refus|ignored/i.test(k)))} ; tous invalides → ${tousInvalides.status}`);
  assert.equal(r.status, 201);
  assert.deepEqual([...g.participantOrgIds].sort(), [org('ama'), org('ben')].sort(), 'constat : seuls les membres autorisés sont gardés');
  assert.equal(tousInvalides.status, 403);
});

// ═══ DB-RC2 : deux instances Backend indépendantes ═════════════════════════

test('DB-RC2a — instance A tient le verrou ; instance B : 503 réessayable borné, endpoint indépendant servi, connexions libérées, aucun doublon', async (t) => {
  const cle = messaging.cleVerrouGroupe(org('cyr'), 'GRP:Multi');
  const fin = tenirVerrou(cle, 5_000); // instance A (ce processus, son pool)
  await pause(100);
  const debut = Date.now();
  const rafale = Promise.all(Array.from({ length: 6 }, () => surB('cyr', 'POST', '/messaging/groups', { name: 'Multi', participantOrgIds: [org('dor')] })));
  await pause(400);
  const attentesPendant = await attentesDeVerrou();
  const independant = await surB('dor', 'GET', '/me');
  const reps = await rafale;
  const duree = Date.now() - debut;
  await pause(200);
  const attentesApres = await attentesDeVerrou();
  await fin;
  const reprise = await surB('cyr', 'POST', '/messaging/groups', { name: 'Multi', participantOrgIds: [org('dor')] });
  const repriseA = await as('cyr', 'POST', '/messaging/groups', { body: { name: 'Multi', participantOrgIds: [org('dor')] } });
  const groupes = await h.prisma.conversation.count({ where: { subjectId: 'GRP:Multi' } });
  t.diagnostic(`DB-RC2a : B pendant le verrou de A → ${JSON.stringify(reps.map((r) => `${r.status}:${r.body?.code}`))} en ${duree} ms, Retry-After ${reps[0].retryAfter} ; attentes de verrou pendant=${attentesPendant} après=${attentesApres} ; GET /me sur B pendant la contention ${independant.status} ; reprise B ${reprise.status}, A ${repriseA.status} (même groupe=${reprise.body?.data?.id === repriseA.body?.data?.id}) ; groupes ${groupes}`);
  assert.ok(reps.every((r) => r.status === 503 && r.body?.code === 'DB_LOCK_TIMEOUT'), 'B : 503 réessayable');
  assert.ok(duree < 4_000, `attente bornée (${duree} ms)`);
  assert.equal(reps[0].retryAfter, '1');
  assert.equal(independant.status, 200, 'endpoint indépendant servi pendant la contention');
  assert.equal(attentesApres, 0, 'aucune attente de verrou résiduelle : connexions rendues');
  assert.equal(reprise.status, 201);
  assert.equal(reprise.body.data.id, repriseA.body.data.id, 'A et B voient le même groupe');
  assert.equal(groupes, 1, 'aucun doublon');
});

test('DB-RC2b — 10 + 10 créations simultanées du même groupe sur A et B : un seul groupe', async (t) => {
  const corps = { name: 'Bi-instance', participantOrgIds: [org('dor')] };
  const reps = await Promise.all([
    ...Array.from({ length: 10 }, () => as('cyr', 'POST', '/messaging/groups', { body: corps })),
    ...Array.from({ length: 10 }, () => surB('cyr', 'POST', '/messaging/groups', corps)),
  ]);
  const groupes = await h.prisma.conversation.findMany({ where: { subjectId: 'GRP:Bi-instance' } });
  const statuts = reps.reduce((a, r) => ({ ...a, [`${r.status}${r.body?.code ? `:${r.body.code}` : ''}`]: (a[`${r.status}${r.body?.code ? `:${r.body.code}` : ''}`] ?? 0) + 1 }), {});
  t.diagnostic(`DB-RC2b : statuts ${JSON.stringify(statuts)} ; groupes ${groupes.length}`);
  // D3 : une seule création (201), les autres réutilisent (200) ou réessaieront (503).
  assert.ok(reps.every((r) => [200, 201].includes(r.status) || (r.status === 503 && r.body?.code === 'DB_LOCK_TIMEOUT')));
  assert.equal(reps.filter((r) => r.status === 201).length, 1);
  assert.equal(groupes.length, 1);
});

test('DB-RC2c — récupération du même orphelin, 5 connexions sur A et 5 sur B en même temps : une seule récupération', async (t) => {
  const email = 'rc2c-bi@agrikonnect.test';
  const u = await utilisateurAuthSeul(email, { app_metadata: { agrikonnect_registration: { accountType: 'INVESTOR' } } });
  const reps = await Promise.all([
    ...Array.from({ length: 5 }, () => connexion(email)),
    ...Array.from({ length: 5 }, () => surB(null, 'POST', '/auth/login', { identifier: email, password: PASSWORD })),
  ]);
  const orgs = await h.prisma.organization.count({ where: { createdBy: u.id } });
  t.diagnostic(`DB-RC2c : statuts ${JSON.stringify(reps.map((r) => r.status))} ; organisations ${orgs} ; traces ${JSON.stringify(await audits(u.id))}`);
  assert.ok(reps.every((r) => [200, 503].includes(r.status)), JSON.stringify(reps.map((r) => r.body?.code)));
  assert.ok(reps.some((r) => r.status === 200));
  assert.equal(orgs, 1);
  assert.deepEqual(await audits(u.id), { 'auth.profile.recovered': 1 });
});

// ═══ DB-RC1 : forme réelle de l'erreur Prisma sur lock_timeout ═════════════

test('DB-RC1 — forme RÉELLE de l’erreur Prisma 5.22 quand lock_timeout expire (base du classement 503)', async (t) => {
  const cle = 'revue:forme-erreur';
  const fin = tenirVerrou(cle, 3_000);
  await pause(100);
  const erreur = await h.prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe("SET LOCAL lock_timeout = '300ms'");
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${cle}, 0))`;
  }).then(() => null, (e) => e);
  await fin;
  t.diagnostic(`DB-RC1 : classe ${erreur?.constructor?.name} ; code ${erreur?.code} ; meta ${JSON.stringify(erreur?.meta)}`);
  assert.equal(erreur?.code, 'P2010');
  assert.equal(erreur?.meta?.code, '55P03', 'Prisma expose le code SQLSTATE dans meta.code');
});
