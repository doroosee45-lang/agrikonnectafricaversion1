import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startHarness } from './support/harness.mjs';

/**
 * Corrections ciblées TX-1 (comptes orphelins) et TX-3 (groupes), stabilisation V1.
 *
 * Environnement : PostgreSQL 18.4 embarqué (banc isolé), FAUX GoTrue (Supabase
 * simulé), serveur Express réel. Rien n'est exécuté sur Supabase réel : aucun
 * de ces tests ne vaut validation de production.
 */

let h;
let supabaseAdmin;
let supabase;
let messaging;
const PASSWORD = 'MotDePasse!2026';
const comptes = {};
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

const connexion = (identifier, password = PASSWORD) => h.request('POST', '/auth/login', { body: { identifier, password } });
const compte = async (cle, accountType = 'FARMER') => {
  const email = `${cle}-c@agrikonnect.test`;
  const r = await h.request('POST', '/auth/register', {
    body: { accountType, firstName: `${cle}x`, lastName: 'Corr', email, password: PASSWORD, countryCode: 'CD', locale: 'fr' },
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  await h.prisma.profile.update({ where: { id: r.body.data.user.id }, data: { emailVerifiedAt: new Date() } });
  const c = await connexion(email);
  comptes[cle] = { id: r.body.data.user.id, organizationId: r.body.data.organization.id, token: c.body.data.session.accessToken, email };
};
const as = (cle, method, p, opts = {}) => h.request(method, p, { token: comptes[cle].token, ...opts });
const org = (cle) => comptes[cle].organizationId;

/** Utilisateur Supabase seul (aucun profil applicatif), comme après un arrêt du serveur. */
const IDENTITE = { firstName: 'Orph', lastName: 'Elin', countryCode: 'CD', locale: 'fr' };
const utilisateurAuthSeul = async (email, attrs = {}) => {
  const { data, error } = await supabaseAdmin.auth.admin.createUser({ email, password: PASSWORD, user_metadata: IDENTITE, ...attrs });
  assert.equal(error, null);
  return data.user;
};
/** Jeton obtenu DIRECTEMENT auprès de Supabase (clé publique), sans passer par l'API. */
const jetonSupabaseDirect = async (email) => {
  const s = await supabase.auth.signInWithPassword({ email, password: PASSWORD });
  assert.ok(s.data?.session, JSON.stringify(s.error));
  return s.data.session.access_token;
};
const etat = async (id) => {
  const profil = await h.prisma.profile.findUnique({ where: { id }, include: { memberships: true } });
  const audits = await h.prisma.auditLog.groupBy({ by: ['action'], where: { resourceId: id, action: { startsWith: 'auth.profile.' } }, _count: true });
  return {
    profil,
    roles: profil?.memberships.map((m) => m.roles) ?? [],
    orgs: await h.prisma.organization.count({ where: { createdBy: id } }),
    coops: await h.prisma.cooperative.count({ where: { organization: { createdBy: id } } }),
    audits: Object.fromEntries(audits.map((a) => [a.action, a._count])),
  };
};
/** Tient un verrou consultatif `cle` dans une autre transaction pendant `ms`. */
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

before(async () => {
  h = await startHarness();
  ({ supabaseAdmin, supabase } = await import('../../src/config/supabase.js'));
  messaging = await import('../../src/modules/messaging/messaging.service.js');
  for (const cle of ['adm', 'ana', 'bea', 'cle', 'dan']) await compte(cle);
  // Administrateur du banc : rôle posé directement dans la base de TEST.
  await h.prisma.membership.updateMany({ where: { userId: comptes.adm.id }, data: { roles: ['SUPER_ADMIN'] } });
}, { timeout: 240_000 });

after(async () => { await h?.stop?.(); });

// ═══ TX1-C1 : aucune activation ni adhésion d'un compte en récupération ═════

test('TX1-C1a — un administrateur ne peut ni activer, ni suspendre, ni doter d’un rôle un compte RECOVERY_PENDING', async (t) => {
  const u = await utilisateurAuthSeul('c1a-pending@agrikonnect.test');
  assert.equal((await connexion('c1a-pending@agrikonnect.test')).status, 403);
  const activer = await as('adm', 'PATCH', `/admin/users/${u.id}/status`, { body: { status: 'ACTIVE', reason: 'essai activation' } });
  const suspendre = await as('adm', 'PATCH', `/admin/users/${u.id}/status`, { body: { status: 'SUSPENDED', reason: 'essai contournement' } });
  const role = await as('adm', 'POST', `/admin/users/${u.id}/roles`, { body: { role: 'MODERATOR', organizationId: org('ana'), mfaCode: '123456', reason: 'essai rôle' } });
  // La route d'attribution exige aussi la MFA du Super Admin (requireSuperAdmin) : la garde
  // TX-1 du SERVICE est donc vérifiée en plus par appel direct, sans second facteur fourni.
  const admin = await import('../../src/modules/admin/admin.service.js');
  const direct = await admin.grantRole(u.id, { role: 'MODERATOR', organizationId: org('ana'), mfaCode: '000000', reason: 'essai rôle' }, { user: { id: comptes.adm.id, roles: ['SUPER_ADMIN'] }, tenant: { effectiveRoles: ['SUPER_ADMIN'] }, headers: {}, ip: '127.0.0.1' })
    .then(() => ({ status: 200 }), (e) => ({ status: e.status, message: e.message }));
  const e = await etat(u.id);
  const connexionApres = await connexion('c1a-pending@agrikonnect.test');
  t.diagnostic(`TX1-C1a : activation ${activer.status} ; suspension ${suspendre.status} ; rôle par l’API ${role.status} ; rôle par le service ${direct.status} (${direct.message}) ; statut ${e.profil.status} ; adhésions ${JSON.stringify(e.roles)} ; connexion ensuite ${connexionApres.status}`);
  assert.equal(activer.status, 409, JSON.stringify(activer.body));
  assert.equal(suspendre.status, 409, 'une suspension puis une réactivation contournerait la règle');
  assert.ok(role.status >= 400 && role.status < 500, JSON.stringify(role.body));
  assert.equal(direct.status, 409, 'garde TX-1 du service, avant même la vérification MFA');
  assert.equal(e.profil.status, 'RECOVERY_PENDING');
  assert.deepEqual(e.roles, []);
  assert.equal(connexionApres.status, 403);
});

test('TX1-C1b — jeton Supabase direct d’un compte SANS profil : aucune route protégée (seule /auth/sync-profile reste ouverte)', async (t) => {
  await utilisateurAuthSeul('c1b-sansprofil@agrikonnect.test');
  const token = await jetonSupabaseDirect('c1b-sansprofil@agrikonnect.test');
  const essais = {
    'POST /auth/mfa/setup': await h.request('POST', '/auth/mfa/setup', { token }),
    'POST /auth/send-otp': await h.request('POST', '/auth/send-otp', { token, body: { phone: '+243812345678' } }),
    'POST /me/push-devices': await h.request('POST', '/me/push-devices', { token, body: { provider: 'FCM', token: 'x'.repeat(40), installationId: 'install-c1b-01' } }),
    'GET /notifications': await h.request('GET', '/notifications', { token }),
    'GET /me': await h.request('GET', '/me', { token }),
  };
  const statuts = Object.fromEntries(Object.entries(essais).map(([k, r]) => [k, `${r.status}${r.body?.details?.profileSyncRequired ? ' profileSyncRequired' : ''}`]));
  const smsEnvoyes = await h.prisma.smsMessage?.count?.().catch(() => null);
  t.diagnostic(`TX1-C1b : ${JSON.stringify(statuts)} ; sms en base=${smsEnvoyes}`);
  for (const [route, r] of Object.entries(essais)) {
    assert.equal(r.status, 403, `${route} : ${JSON.stringify(r.body)}`);
    assert.equal(r.body?.details?.profileSyncRequired, true, route);
  }
});

test('TX1-C1c — jeton Supabase direct d’un compte RECOVERY_PENDING : refusé partout, y compris sur les routes /auth protégées', async (t) => {
  await utilisateurAuthSeul('c1c-pending@agrikonnect.test');
  assert.equal((await connexion('c1c-pending@agrikonnect.test')).status, 403);
  const token = await jetonSupabaseDirect('c1c-pending@agrikonnect.test');
  const essais = {
    'POST /auth/mfa/setup': await h.request('POST', '/auth/mfa/setup', { token }),
    'POST /me/push-devices': await h.request('POST', '/me/push-devices', { token, body: { provider: 'FCM', token: 'y'.repeat(40), installationId: 'install-c1c-01' } }),
    'GET /me': await h.request('GET', '/me', { token }),
    'POST /auth/sync-profile': await h.request('POST', '/auth/sync-profile', { token }),
  };
  t.diagnostic(`TX1-C1c : ${JSON.stringify(Object.fromEntries(Object.entries(essais).map(([k, r]) => [k, r.status])))}`);
  for (const [route, r] of Object.entries(essais)) {
    assert.equal(r.status, 403, route);
    assert.equal(r.body?.details?.recoveryPending, true, route);
  }
});

// ═══ TX1-C5 : aucune session exploitable en cas de refus ══════════════════

test('TX1-C5 — refus RECOVERY_PENDING à la connexion : aucun jeton renvoyé, et la session Supabase ouverte par la vérification est révoquée', async (t) => {
  await utilisateurAuthSeul('c5-session@agrikonnect.test');
  const appels = [];
  const original = supabaseAdmin.auth.admin.signOut;
  supabaseAdmin.auth.admin.signOut = async (jwt, portee) => { appels.push(portee); return original.call(supabaseAdmin.auth.admin, jwt, portee); };
  let r;
  try { r = await connexion('c5-session@agrikonnect.test'); } finally { supabaseAdmin.auth.admin.signOut = original; }
  t.diagnostic(`TX1-C5 : statut ${r.status} ; session dans la réponse=${Boolean(r.body?.data?.session)} ; révocations Supabase ${JSON.stringify(appels)}`);
  assert.equal(r.status, 403);
  assert.equal(r.body?.data?.session, undefined, 'aucun jeton renvoyé');
  assert.deepEqual(appels, ['global'], 'la session ouverte par la vérification du mot de passe est fermée');
});

// ═══ TX1-C2 / C3 : sources fiables et validation des métadonnées ══════════

test('TX1-C2 — priorité des sources : app_metadata (BUYER) l’emporte sur l’audit (SUPPLIER) ; user_metadata jamais lu', async () => {
  const u = await utilisateurAuthSeul('c2-priorite@agrikonnect.test', {
    app_metadata: { agrikonnect_registration: { accountType: 'BUYER' } },
    user_metadata: { firstName: 'Prio', lastName: 'Rite', countryCode: 'CD', locale: 'fr', accountType: 'SUPER_ADMIN' },
  });
  await h.prisma.auditLog.create({ data: { action: 'auth.register.compensation_failed', resource: 'auth_users', resourceId: u.id, newValue: { accountType: 'SUPPLIER' } } });
  assert.equal((await connexion('c2-priorite@agrikonnect.test')).status, 200);
  const e = await etat(u.id);
  const trace = await h.prisma.auditLog.findFirst({ where: { action: 'auth.profile.recovered', resourceId: u.id } });
  assert.deepEqual(e.roles, [['BUYER']]);
  assert.equal(trace.newValue.source, 'app_metadata');
});

test('TX1-C3a — métadonnées invalides : AUCUN profil créé, aucune valeur de secours, refus contrôlé et UNE trace (sans les valeurs)', async (t) => {
  const cas = {
    'pays tronqué (COD)': { firstName: 'Paul', lastName: 'Kabila', countryCode: 'COD', locale: 'fr' },
    'pays absent': { firstName: 'Paul', lastName: 'Kabila', locale: 'fr' },
    'prénom trop court': { firstName: 'P', lastName: 'Kabila', countryCode: 'CD', locale: 'fr' },
    'nom absent': { firstName: 'Paul', countryCode: 'CD', locale: 'fr' },
    'langue hors liste': { firstName: 'Paul', lastName: 'Kabila', countryCode: 'CD', locale: 'de' },
    'pays non alphabétique': { firstName: 'Paul', lastName: 'Kabila', countryCode: 'C1', locale: 'fr' },
  };
  const bilan = {};
  for (const [nom, meta] of Object.entries(cas)) {
    const email = `c3a-${Object.keys(bilan).length}@agrikonnect.test`;
    // eslint-disable-next-line no-await-in-loop
    const u = await utilisateurAuthSeul(email, { app_metadata: { agrikonnect_registration: { accountType: 'BUYER' } }, user_metadata: meta });
    // eslint-disable-next-line no-await-in-loop
    const r1 = await connexion(email);
    // eslint-disable-next-line no-await-in-loop
    const r2 = await connexion(email);
    // eslint-disable-next-line no-await-in-loop
    const e = await etat(u.id);
    // eslint-disable-next-line no-await-in-loop
    const trace = await h.prisma.auditLog.findFirst({ where: { action: 'auth.profile.recovery_rejected', resourceId: u.id } });
    bilan[nom] = { statuts: [r1.status, r2.status], profil: Boolean(e.profil), pays: e.profil?.countryCode ?? null, audits: e.audits, champs: trace?.newValue?.champsInvalides ?? null };
  }
  t.diagnostic(`TX1-C3a : ${JSON.stringify(bilan)}`);
  for (const [nom, b] of Object.entries(bilan)) {
    assert.deepEqual(b.statuts, [403, 403], nom);
    assert.equal(b.profil, false, `${nom} : aucun profil sur une hypothèse`);
    assert.deepEqual(b.audits, { 'auth.profile.recovery_rejected': 1 }, `${nom} : une seule trace`);
    assert.ok(Array.isArray(b.champs) && b.champs.length > 0, nom);
  }
  const brut = JSON.stringify(await h.prisma.auditLog.findMany({ where: { action: 'auth.profile.recovery_rejected' }, select: { newValue: true } }));
  assert.doesNotMatch(brut, /Kabila|COD/, 'la trace nomme les champs, jamais leurs valeurs');
});

test('TX1-C3b — coopérative : nom invalide refusé ; nom fourni pour un autre type ignoré ; téléphone seul → e-mail technique de l’inscription', async (t) => {
  const meta = { firstName: 'Coop', lastName: 'Erat', countryCode: 'CD', locale: 'fr' };
  const coopInvalide = await utilisateurAuthSeul('c3b-coop@agrikonnect.test', { app_metadata: { agrikonnect_registration: { accountType: 'COOPERATIVE_ADMIN', cooperativeName: 'X' } }, user_metadata: meta });
  const rCoop = await connexion('c3b-coop@agrikonnect.test');
  const acheteur = await utilisateurAuthSeul('c3b-acheteur@agrikonnect.test', { app_metadata: { agrikonnect_registration: { accountType: 'BUYER', cooperativeName: 'Coop Pirate' } }, user_metadata: meta });
  const rAch = await connexion('c3b-acheteur@agrikonnect.test');
  const { data: tel } = await supabaseAdmin.auth.admin.createUser({ phone: '+243811112222', password: PASSWORD, app_metadata: { agrikonnect_registration: { accountType: 'FARMER' } }, user_metadata: meta });
  const rTel = await connexion('+243811112222');
  const eCoop = await etat(coopInvalide.id);
  const eAch = await etat(acheteur.id);
  const orgAch = await h.prisma.organization.findFirst({ where: { createdBy: acheteur.id } });
  const pTel = await h.prisma.profile.findUnique({ where: { id: tel.user.id } });
  t.diagnostic(`TX1-C3b : coop nom « X » → ${rCoop.status}, profil=${Boolean(eCoop.profil)} ; BUYER avec cooperativeName → ${rAch.status}, organisation « ${orgAch?.name} », coopératives ${eAch.coops} ; téléphone seul → ${rTel.status}, e-mail ${pTel?.email}`);
  assert.equal(rCoop.status, 403);
  assert.equal(eCoop.profil, null);
  assert.equal(rAch.status, 200);
  assert.equal(orgAch.name, 'Coop Erat', 'le nom de coopérative est ignoré hors COOPERATIVE_ADMIN');
  assert.equal(eAch.coops, 0);
  assert.equal(rTel.status, 200);
  assert.equal(pTel.email, '243811112222@phone.agrikonnect.local', 'même règle qu’à l’inscription');
});

test('TX1-C3c — e-mail déjà porté par un autre profil : aucune fusion, refus 409, une seule trace', async (t) => {
  // L'adresse de ana existe déjà côté profils : un second utilisateur Supabase la porte (console, import…).
  const autre = await utilisateurAuthSeul('c3c-temp@agrikonnect.test', { app_metadata: { agrikonnect_registration: { accountType: 'BUYER' } }, user_metadata: { firstName: 'Dup', lastName: 'Lique', countryCode: 'CD', locale: 'fr' } });
  const { recupererCompteOrphelin } = await import('../../src/modules/auth/auth.service.js');
  const essai = () => recupererCompteOrphelin(
    { id: autre.id, email: comptes.ana.email, phone: null, appMetadata: { agrikonnect_registration: { accountType: 'BUYER' } } },
    { firstName: 'Dup', lastName: 'Lique', countryCode: 'CD', locale: 'fr' },
    { origine: 'login' },
  ).then(() => ({ status: 200 }), (e) => ({ status: e.status, message: e.message }));
  const r1 = await essai();
  const r2 = await essai();
  const e = await etat(autre.id);
  t.diagnostic(`TX1-C3c : ${JSON.stringify([r1, r2])} ; profil=${Boolean(e.profil)} ; audits ${JSON.stringify(e.audits)}`);
  assert.equal(r1.status, 409);
  assert.equal(r2.status, 409);
  assert.equal(e.profil, null);
  assert.deepEqual(e.audits, { 'auth.profile.recovery_conflict': 1 });
});

// ═══ TX1-C4 : idempotence et concurrence ═══════════════════════════════════

test('TX1-C4a — 2 sync-profile simultanés, puis login et sync-profile simultanés : une seule récupération', async (t) => {
  const appMeta = { app_metadata: { agrikonnect_registration: { accountType: 'SUPPLIER' } }, user_metadata: { firstName: 'Syn', lastName: 'Chro', countryCode: 'CD', locale: 'fr' } };
  const u1 = await utilisateurAuthSeul('c4a-sync@agrikonnect.test', appMeta);
  const t1 = await jetonSupabaseDirect('c4a-sync@agrikonnect.test');
  const doubles = await Promise.all([1, 2].map(() => h.request('POST', '/auth/sync-profile', { token: t1 })));
  const u2 = await utilisateurAuthSeul('c4a-mixte@agrikonnect.test', appMeta);
  const t2 = await jetonSupabaseDirect('c4a-mixte@agrikonnect.test');
  const mixtes = await Promise.all([connexion('c4a-mixte@agrikonnect.test'), h.request('POST', '/auth/sync-profile', { token: t2 })]);
  const e1 = await etat(u1.id);
  const e2 = await etat(u2.id);
  t.diagnostic(`TX1-C4a : sync×2 ${doubles.map((r) => r.status)} → orgs ${e1.orgs}, audits ${JSON.stringify(e1.audits)} ; login+sync ${mixtes.map((r) => r.status)} → orgs ${e2.orgs}, audits ${JSON.stringify(e2.audits)}`);
  assert.equal(doubles.filter((r) => r.status === 201).length, 1, 'une seule synchronisation réussit (201)');
  assert.ok(doubles.every((r) => [201, 409].includes(r.status)));
  assert.equal(e1.orgs, 1);
  assert.deepEqual(e1.audits, { 'auth.profile.recovered': 1 });
  assert.ok(mixtes.every((r) => [200, 201, 409].includes(r.status)), JSON.stringify(mixtes.map((r) => r.body)));
  assert.equal(e2.orgs, 1);
  assert.deepEqual(e2.roles, [['SUPPLIER']]);
  assert.deepEqual(e2.audits, { 'auth.profile.recovered': 1 });
});

test('TX1-C4b — profil déjà ACTIF ou déjà RECOVERY_PENDING : la récupération ne change rien et n’audite rien', async () => {
  const { recupererCompteOrphelin } = await import('../../src/modules/auth/auth.service.js');
  const r = await recupererCompteOrphelin({ id: comptes.bea.id, email: comptes.bea.email, appMetadata: { agrikonnect_registration: { accountType: 'INVESTOR' } } }, { firstName: 'Bea', lastName: 'Corr', countryCode: 'CD' });
  const e = await etat(comptes.bea.id);
  assert.equal(r.created, false);
  assert.deepEqual(e.roles, [['FARMER']], 'aucun rôle ajouté à un profil existant');
  assert.deepEqual(e.audits, {});
  const u = await utilisateurAuthSeul('c4b-pending@agrikonnect.test');
  await connexion('c4b-pending@agrikonnect.test');
  await Promise.all([1, 2, 3].map(() => connexion('c4b-pending@agrikonnect.test')));
  assert.deepEqual((await etat(u.id)).audits, { 'auth.profile.recovery_pending': 1 });
});

test('TX1-C4c — verrou de récupération tenu 6 s : la connexion échoue VITE en 503 réessayable (lock_timeout), jamais en 422', async (t) => {
  const u = await utilisateurAuthSeul('c4c-verrou@agrikonnect.test', { app_metadata: { agrikonnect_registration: { accountType: 'FARMER' } }, user_metadata: { firstName: 'Ver', lastName: 'Rou', countryCode: 'CD', locale: 'fr' } });
  const fin = tenirVerrou(`auth:recuperation:${u.id}`, 6_000);
  await pause(100);
  const debut = Date.now();
  const r = await connexion('c4c-verrou@agrikonnect.test');
  const duree = Date.now() - debut;
  await fin;
  const reprise = await connexion('c4c-verrou@agrikonnect.test');
  t.diagnostic(`TX1-C4c : ${r.status} ${r.body?.code} en ${duree} ms ; Retry-After=${r.headers?.['retry-after'] ?? r.body?.details?.retryAfterSeconds} ; reprise ${reprise.status}`);
  assert.equal(r.status, 503, JSON.stringify(r.body));
  assert.equal(r.body?.code, 'DB_LOCK_TIMEOUT');
  assert.ok(duree < 3_000, `échec rapide (${duree} ms)`);
  assert.equal(reprise.status, 200);
  assert.equal((await etat(u.id)).orgs, 1);
});

// ═══ TX-3 ══════════════════════════════════════════════════════════════════

const creer = (cle, nom, membres) => as(cle, 'POST', '/messaging/groups', { body: { name: nom, participantOrgIds: membres.map(org) } });

test('TX3-C2 — identité exacte : membre en plus, membre en moins, groupe fermé → jamais réutilisés', async (t) => {
  const abc = await creer('ana', 'Exact', ['bea', 'cle']);
  const ab = await creer('ana', 'Exact', ['bea']);
  const abcd = await creer('ana', 'Exact', ['bea', 'cle', 'dan']);
  await h.prisma.conversation.update({ where: { id: ab.body.data.id }, data: { status: 'ARCHIVED' } });
  const abApresFermeture = await creer('ana', 'Exact', ['bea']);
  const abcBis = await creer('ana', 'Exact', ['cle', 'bea']);
  t.diagnostic(`TX3-C2 : {a,b,c}=${abc.body.data.id.slice(-6)} {a,b}=${ab.body.data.id.slice(-6)} {a,b,c,d}=${abcd.body.data.id.slice(-6)} {a,b} après fermeture=${abApresFermeture.body.data.id.slice(-6)} {a,c,b}=${abcBis.body.data.id.slice(-6)}`);
  assert.notEqual(ab.body.data.id, abc.body.data.id, 'membre en moins : autre groupe');
  assert.notEqual(abcd.body.data.id, abc.body.data.id, 'membre en plus : autre groupe');
  assert.notEqual(abApresFermeture.body.data.id, ab.body.data.id, 'un groupe archivé (non OPEN) n’est pas réutilisé');
  assert.equal(abcBis.body.data.id, abc.body.data.id, 'même ensemble dans un autre ordre : réutilisé');
});

test('TX3-C3 — même nom ET même ensemble de membres, administrateurs différents : deux groupes, aucun accès croisé', async (t) => {
  const deAna = await creer('ana', 'Partage', ['bea']);
  const deBea = await creer('bea', 'Partage', ['ana']);
  const tiers = await as('cle', 'GET', `/messaging/conversations/${deAna.body.data.id}/messages`);
  const groupes = await h.prisma.conversation.findMany({ where: { subjectId: 'GRP:Partage' } });
  t.diagnostic(`TX3-C3 : groupes ${groupes.length} ; administrateurs ${groupes.map((g) => (g.participantOrgIds[0] === org('ana') ? 'ana' : 'bea'))} ; accès d’un tiers ${tiers.status}`);
  assert.notEqual(deAna.body.data.id, deBea.body.data.id);
  assert.equal(groupes.length, 2);
  assert.equal(groupes.find((g) => g.id === deAna.body.data.id).participantOrgIds[0], org('ana'));
  assert.equal(groupes.find((g) => g.id === deBea.body.data.id).participantOrgIds[0], org('bea'));
  assert.ok([403, 404].includes(tiers.status), 'un tiers ne lit pas le groupe');
});

test('TX3-C4a — concurrence (10 appels par cas) : mêmes membres → 1 ; ordres différents → 1 ; membres différents → 2 ; administrateurs différents → 2', async (t) => {
  const rafale = (cle, nom, listes) => Promise.all(Array.from({ length: 10 }, (_, i) => creer(cle, nom, listes[i % listes.length])));
  const ids = (reps) => new Set(reps.map((r) => r.body.data?.id));
  const memes = await rafale('ana', 'R-memes', [['bea', 'cle']]);
  const ordres = await rafale('ana', 'R-ordres', [['bea', 'cle'], ['cle', 'bea']]);
  const differents = await rafale('ana', 'R-diff', [['bea'], ['cle']]);
  const admins = await Promise.all([...Array.from({ length: 5 }, () => creer('ana', 'R-admins', ['dan'])), ...Array.from({ length: 5 }, () => creer('bea', 'R-admins', ['dan']))]);
  const toutes = [...memes, ...ordres, ...differents, ...admins];
  t.diagnostic(`TX3-C4a : statuts ${[...new Set(toutes.map((r) => r.status))]} ; groupes mêmes=${ids(memes).size} ordres=${ids(ordres).size} différents=${ids(differents).size} admins=${ids(admins).size}`);
  // D3 : 201 pour la création, 200 (`reused: true`) pour chaque réutilisation de la même identité.
  assert.ok(toutes.every((r) => (r.status === 201 && r.body.data.reused === false) || (r.status === 200 && r.body.data.reused === true)), JSON.stringify([...new Set(toutes.map((r) => `${r.status}:${r.body?.code}`))]));
  assert.equal(toutes.filter((r) => r.status === 201).length, 1 + 1 + 2 + 2, 'une création par identité distincte');
  assert.equal(ids(memes).size, 1);
  assert.equal(ids(ordres).size, 1);
  assert.equal(ids(differents).size, 2);
  assert.equal(ids(admins).size, 2);
});

test('TX3-C4b — échec du message initial : la conversation n’est PAS enregistrée seule (une transaction)', async (t) => {
  const original = h.prisma.$transaction;
  h.prisma.$transaction = (cb, o) => {
    h.prisma.$transaction = original;
    return original.call(h.prisma, (tx) => cb(new Proxy(tx, {
      get: (cible, prop) => (prop === 'message'
        ? { ...cible.message, create: async () => { throw new Error('panne écriture du message initial'); } }
        : cible[prop]),
    })), o);
  };
  let r;
  try { r = await creer('ana', 'Atomique', ['bea']); } finally { h.prisma.$transaction = original; }
  const restants = await h.prisma.conversation.count({ where: { subjectId: 'GRP:Atomique' } });
  const reprise = await creer('ana', 'Atomique', ['bea']);
  t.diagnostic(`TX3-C4b : création avec panne ${r.status} ; conversations restantes ${restants} ; reprise ${reprise.status}`);
  assert.ok(r.status >= 500);
  assert.equal(restants, 0, 'rien n’est validé sans le message initial');
  assert.equal(reprise.status, 201);
  assert.equal(await h.prisma.message.count({ where: { conversationId: reprise.body.data.id } }), 1);
});

test('TX3-C4c — verrou de groupe tenu 6 s : l’appel concurrent échoue VITE en 503 réessayable, puis réussit sans doublon', async (t) => {
  const fin = tenirVerrou(messaging.cleVerrouGroupe(org('ana'), 'GRP:Verrou'), 6_000);
  await pause(100);
  const debut = Date.now();
  const r = await creer('ana', 'Verrou', ['bea']);
  const duree = Date.now() - debut;
  const autreAdmin = await creer('bea', 'Verrou', ['ana']);
  await fin;
  const reprise = await creer('ana', 'Verrou', ['bea']);
  const repriseBis = await creer('ana', 'Verrou', ['bea']);
  t.diagnostic(`TX3-C4c : ${r.status} ${r.body?.code} en ${duree} ms ; autre administrateur pendant le verrou ${autreAdmin.status} ; reprise ${reprise.status}/${repriseBis.status}`);
  assert.equal(r.status, 503, JSON.stringify(r.body));
  assert.equal(r.body?.code, 'DB_LOCK_TIMEOUT');
  assert.ok(duree < 3_000);
  assert.equal(autreAdmin.status, 201);
  assert.equal(reprise.body.data.id, repriseBis.body.data.id);
});
