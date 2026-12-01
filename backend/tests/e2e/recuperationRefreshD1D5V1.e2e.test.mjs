import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startHarness } from './support/harness.mjs';
import { codeFrais } from './support/codeMfa.mjs';

/**
 * D1 (récupération renforcée, double approbation) et D5 (refresh strict,
 * règle d'accès unique) — stabilisation V1.
 *
 * Environnement : PostgreSQL 18.4 embarqué isolé, FAUX GoTrue, serveur Express
 * réel ; MFA TOTP réelle (secrets du banc). Rien n'est VALIDÉ.
 */

let h;
let supabaseAdmin;
let supabase;
let currentCode;
const PASSWORD = 'MotDePasse!2026';
const IDENTITE = { firstName: 'Orph', lastName: 'Elin', countryCode: 'CD', locale: 'fr' };
const comptes = {};
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

const connexion = (identifier, extra = {}) => h.request('POST', '/auth/login', { body: { identifier, password: PASSWORD, ...extra } });
const inscrire = async (cle, roles = null) => {
  const email = `${cle}-d1@agrikonnect.test`;
  const r = await h.request('POST', '/auth/register', { body: { accountType: 'FARMER', firstName: `${cle}x`, lastName: 'Admin', email, password: PASSWORD, countryCode: 'CD', locale: 'fr' } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const id = r.body.data.user.id;
  await h.prisma.profile.update({ where: { id }, data: { emailVerifiedAt: new Date() } });
  if (roles) await h.prisma.membership.updateMany({ where: { userId: id }, data: { roles } });
  comptes[cle] = { id, email, token: (await connexion(email)).body.data.session.accessToken };
};
const activerMfa = async (cle) => {
  const setup = await h.request('POST', '/auth/mfa/setup', { token: comptes[cle].token, body: {} });
  const secret = setup.body.data.secret;
  const ok = await h.request('POST', '/auth/mfa/confirm', { token: comptes[cle].token, body: { code: await codeFrais(secret) } });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  comptes[cle].secret = secret;
  const c = await connexion(comptes[cle].email, { mfaCode: await codeFrais(secret) });
  assert.equal(c.status, 200, JSON.stringify(c.body));
  comptes[cle].token = c.body.data.session.accessToken; // preuve MFA de session gérée par le banc
};
/** Compte RECOVERY_PENDING créé par la récupération automatique (identité valide, aucun type fiable). */
const comptePending = async (email, { confirme = true } = {}) => {
  const { data } = await supabaseAdmin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: confirme, user_metadata: IDENTITE });
  // Le faux GoTrue confirme l'adresse à la connexion par défaut ; pour un canal NON confirmé, on le désactive.
  if (!confirme) h.gotrue.setAutoConfirmOnLogin(false);
  let r;
  try { r = await connexion(email); } finally { if (!confirme) h.gotrue.setAutoConfirmOnLogin(true); }
  assert.equal(r.status, 403, JSON.stringify(r.body));
  assert.equal(r.body?.details?.recoveryPending, true);
  return data.user.id;
};
// R-04 (D1) : un code frais (pas strictement croissant) n'est tiré que si l'appelant n'en impose pas un.
const corps = async (cle, extra = {}) => ({ mfaCode: 'mfaCode' in extra ? extra.mfaCode : await codeFrais(comptes[cle].secret), accountType: 'BUYER', preuves: { canal: 'EMAIL', reference: 'TICKET-D1' }, motif: 'Identité confirmée par le canal vérifié', ...extra });
const approuver = async (cle, id, extra = {}) => h.request('POST', `/admin/recoveries/${id}/approvals`, { token: comptes[cle].token, body: await corps(cle, extra) });
const traces = async (id) => Object.fromEntries((await h.prisma.auditLog.groupBy({ by: ['action'], where: { resourceId: id, action: { startsWith: 'auth.recovery.' } }, _count: true })).map((a) => [a.action, a._count]));
const etat = async (id) => {
  const p = await h.prisma.profile.findUnique({ where: { id }, include: { memberships: { include: { organization: true } } } });
  return { statut: p?.status, roles: p?.memberships.map((m) => m.roles) ?? [], orgs: await h.prisma.organization.count({ where: { createdBy: id } }), types: p?.memberships.map((m) => m.organization.type) ?? [] };
};

before(async () => {
  h = await startHarness();
  ({ supabaseAdmin, supabase } = await import('../../src/config/supabase.js'));
  ({ currentCode } = await import('../../src/modules/auth/mfa.service.js'));
  for (const cle of ['sa1', 'sa2', 'sa3']) { await inscrire(cle, ['SUPER_ADMIN']); await activerMfa(cle); }
  await inscrire('sansMfa', ['SUPER_ADMIN']);
  await inscrire('adm', ['ADMIN']);
  await activerMfa('adm');
  await inscrire('actif');
}, { timeout: 300_000 });

after(async () => { await h?.stop?.(); });

// ═══ D1 : autorisations ════════════════════════════════════════════════════

test('D1-1 — SUPER_ADMIN sans MFA, ADMIN, MFA invalide, preuve MFA de session absente : refus, rien d’écrit', async (t) => {
  const id = await comptePending('d1-1@agrikonnect.test');
  const sansMfa = await h.request('POST', `/admin/recoveries/${id}/approvals`, { token: comptes.sansMfa.token, body: await corps('sa1', { mfaCode: '000000' }) });
  const admin = await approuver('adm', id);
  const mauvais = await h.request('POST', `/admin/recoveries/${id}/approvals`, { token: comptes.sa1.token, body: await corps('sa1', { mfaCode: '000000' }) });
  const brut = await fetch(`${h.urls.baseUrl}/admin/recoveries/${id}/approvals`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${comptes.sa1.token}` }, body: JSON.stringify(await corps('sa1')) });
  t.diagnostic(`D1-1 : sans MFA ${sansMfa.status} ; ADMIN ${admin.status} ; code invalide ${mauvais.status} ; sans preuve de session ${brut.status} ; traces ${JSON.stringify(await traces(id))}`);
  assert.equal(sansMfa.status, 403);
  assert.equal(admin.status, 403);
  assert.equal(mauvais.status, 401);
  assert.equal(brut.status, 403);
  assert.deepEqual(await traces(id), { 'auth.recovery.requested': 1 }, 'seule la demande de l’utilisateur existe');
});

// ═══ D1 : double approbation ═══════════════════════════════════════════════

test('D1-2 — un seul approbateur : en attente ; même administrateur deux fois : refus ; deux distincts : résolu, connexion possible', async (t) => {
  const id = await comptePending('d1-2@agrikonnect.test');
  const p1 = await approuver('sa1', id);
  const apres1 = await etat(id);
  const login1 = await connexion('d1-2@agrikonnect.test');
  await pause(1100); // nouveau code TOTP possible pour le même administrateur
  const doublon = await approuver('sa1', id);
  const p2 = await approuver('sa2', id);
  const fin = await etat(id);
  const login2 = await connexion('d1-2@agrikonnect.test');
  const resolu = await h.prisma.auditLog.findFirst({ where: { action: 'auth.recovery.resolved', resourceId: id } });
  t.diagnostic(`D1-2 : 1re ${p1.status} ${p1.body?.data?.etat} → statut ${apres1.statut}, connexion ${login1.status} ; même administrateur ${doublon.status} ; 2e distincte ${p2.status} ${p2.body?.data?.etat} → statut ${fin.statut}, rôles ${JSON.stringify(fin.roles)}, organisations ${fin.orgs} ; connexion ${login2.status} ; approbateurs ${JSON.stringify(resolu?.newValue?.approbateurs?.length)}`);
  assert.equal(p1.status, 200);
  assert.equal(p1.body.data.etat, 'EN_ATTENTE_SECONDE_APPROBATION');
  assert.equal(apres1.statut, 'RECOVERY_PENDING');
  assert.equal(login1.status, 403);
  assert.equal(doublon.status, 409, 'un administrateur ne satisfait pas seul les deux validations');
  assert.equal(p2.body.data.etat, 'RESOLU');
  assert.equal(fin.statut, 'ACTIVE');
  assert.deepEqual(fin.roles, [['BUYER']]);
  assert.deepEqual(fin.types, ['COMPANY']);
  assert.equal(fin.orgs, 1);
  assert.equal(login2.status, 200);
  assert.deepEqual(resolu.newValue.approbateurs, [comptes.sa1.id, comptes.sa2.id]);
  assert.deepEqual(await traces(id), { 'auth.recovery.requested': 1, 'auth.recovery.approved': 2, 'auth.recovery.resolved': 1 });
});

test('D1-3 — compte déjà traité : nouvelle approbation refusée, aucune organisation de plus', async () => {
  const id = await comptePending('d1-3@agrikonnect.test');
  await approuver('sa1', id);
  await approuver('sa2', id);
  const rejeu = await approuver('sa3', id);
  assert.equal(rejeu.status, 409);
  assert.equal((await etat(id)).orgs, 1);
});

test('D1-4 — seconde approbation avec une proposition différente : refus (type incohérent entre approbateurs)', async () => {
  const id = await comptePending('d1-4@agrikonnect.test');
  await approuver('sa1', id, { accountType: 'BUYER' });
  const divergent = await approuver('sa2', id, { accountType: 'SUPPLIER' });
  assert.equal(divergent.status, 409);
  assert.equal((await etat(id)).statut, 'RECOVERY_PENDING');
});

// ═══ D1 : identité, type, organisation, historique ═════════════════════════

test('D1-5 — preuve d’identité insuffisante : canal non confirmé, ou aucune demande de l’utilisateur', async (t) => {
  const nonConfirme = await comptePending('d1-5a@agrikonnect.test', { confirme: false });
  const r1 = await approuver('sa1', nonConfirme);
  // Compte en récupération créé par /auth/sync-profile : l'utilisateur n'a jamais prouvé son mot de passe à l'API.
  await supabaseAdmin.auth.admin.createUser({ email: 'd1-5b@agrikonnect.test', password: PASSWORD, email_confirm: true, user_metadata: IDENTITE });
  const s = await supabase.auth.signInWithPassword({ email: 'd1-5b@agrikonnect.test', password: PASSWORD });
  assert.equal((await h.request('POST', '/auth/sync-profile', { token: s.data.session.access_token })).status, 403);
  const idB = (await h.prisma.profile.findFirst({ where: { email: 'd1-5b@agrikonnect.test' } })).id;
  const r2 = await approuver('sa1', idB);
  t.diagnostic(`D1-5 : canal non confirmé ${r1.status} « ${r1.body?.message} » ; sans demande ${r2.status} « ${r2.body?.message} »`);
  assert.equal(r1.status, 403);
  assert.equal(r2.status, 403);
  assert.deepEqual(await traces(idB), {});
});

test('D1-6 — type de compte incohérent ou rattachement à une organisation existante : refus de validation', async (t) => {
  const id = await comptePending('d1-6@agrikonnect.test');
  // R-04 (D1) : un même administrateur ne peut plus valider en parallèle plusieurs
  // codes TOTP (pas consommés en ordre strictement croissant) : les cas sont
  // envoyés l'un après l'autre. L'attendu (422 pour chacun) est inchangé.
  const cas = {
    'COOPERATIVE_ADMIN sans nom': { accountType: 'COOPERATIVE_ADMIN' },
    'BUYER avec nom de coopérative': { cooperativeName: 'Coop X' },
    'type privilégié': { accountType: 'SUPER_ADMIN' },
    'organisation existante': { organizationId: comptes.actif.id },
    'sans référence de preuve': { preuves: { canal: 'EMAIL' } },
  };
  const statuts = {};
  // eslint-disable-next-line no-await-in-loop
  for (const [k, extra] of Object.entries(cas)) statuts[k] = (await approuver('sa1', id, extra)).status;
  t.diagnostic(`D1-6 : ${JSON.stringify(statuts)}`);
  for (const [k, s] of Object.entries(statuts)) assert.equal(s, 422, k);
  assert.deepEqual(await traces(id), { 'auth.recovery.requested': 1 });
});

test('D1-7 — contexte organisationnel incompatible (adhésion déjà présente) ou historique non tracé : refus', async () => {
  const id = await comptePending('d1-7a@agrikonnect.test');
  const orgActif = (await h.prisma.membership.findFirst({ where: { userId: comptes.actif.id } })).organizationId;
  await h.prisma.membership.create({ data: { userId: id, organizationId: orgActif, roles: [], status: 'INVITED' } });
  assert.equal((await approuver('sa1', id)).status, 409);
  const id2 = await comptePending('d1-7b@agrikonnect.test');
  await h.prisma.auditLog.deleteMany({ where: { resourceId: id2, action: 'auth.profile.recovery_pending' } }); // base de TEST uniquement
  assert.equal((await approuver('sa1', id2)).status, 409);
});

// ═══ D1 : atomicité, concurrence, refus et reprise ═════════════════════════

test('D1-8 — échec de l’audit de résolution : rien n’est validé (ni organisation, ni statut, ni approbation) ; reprise possible', async (t) => {
  const id = await comptePending('d1-8@agrikonnect.test');
  await approuver('sa1', id);
  const original = h.prisma.$transaction;
  h.prisma.$transaction = (cb, o) => {
    h.prisma.$transaction = original;
    return original.call(h.prisma, (tx) => cb(new Proxy(tx, {
      get: (cible, prop) => (prop === 'auditLog'
        ? new Proxy(cible.auditLog, { get: (al, k) => (k === 'create' ? async (args) => { if (args?.data?.action === 'auth.recovery.resolved') { await cible.$executeRawUnsafe('SELECT 1/0'); } return al.create(args); } : al[k]) })
        : cible[prop]),
    })), o);
  };
  let r;
  try { r = await approuver('sa2', id); } finally { h.prisma.$transaction = original; }
  const pendant = await etat(id);
  const tracesPendant = await traces(id);
  const reprise = await approuver('sa2', id);
  t.diagnostic(`D1-8 : 2e approbation avec audit en échec ${r.status} ; statut ${pendant.statut}, organisations ${pendant.orgs}, traces ${JSON.stringify(tracesPendant)} ; reprise ${reprise.status} ${reprise.body?.data?.etat}`);
  assert.ok(r.status >= 400);
  assert.equal(pendant.statut, 'RECOVERY_PENDING');
  assert.equal(pendant.orgs, 0);
  assert.deepEqual(tracesPendant, { 'auth.recovery.requested': 1, 'auth.recovery.approved': 1 }, 'la seconde approbation est annulée avec le reste');
  assert.equal(reprise.body?.data?.etat, 'RESOLU');
  assert.equal((await etat(id)).orgs, 1);
});

test('D1-9 — deux secondes approbations simultanées (sa2 et sa3) : UNE seule résolution', async (t) => {
  const id = await comptePending('d1-9@agrikonnect.test');
  await approuver('sa1', id);
  const reps = await Promise.all([approuver('sa2', id), approuver('sa3', id)]);
  const e = await etat(id);
  t.diagnostic(`D1-9 : ${JSON.stringify(reps.map((r) => `${r.status}:${r.body?.data?.etat ?? r.body?.code}`))} ; organisations ${e.orgs} ; traces ${JSON.stringify(await traces(id))}`);
  assert.equal(reps.filter((r) => r.body?.data?.etat === 'RESOLU').length, 1);
  assert.ok(reps.every((r) => r.status === 200 || r.status === 409 || r.status === 503));
  assert.equal(e.orgs, 1);
  assert.equal((await traces(id))['auth.recovery.resolved'], 1);
});

test('D1-10 — refus : le compte reste bloqué, les approbations tombent ; reprise = nouvelle demande + deux nouvelles approbations', async (t) => {
  const id = await comptePending('d1-10@agrikonnect.test');
  await approuver('sa1', id);
  const refus = await h.request('POST', `/admin/recoveries/${id}/refusal`, { token: comptes.sa2.token, body: { mfaCode: await codeFrais(comptes.sa2.secret), motif: 'Pièces insuffisantes' } });
  const sansNouvelleDemande = await approuver('sa3', id);
  await pause(20);
  assert.equal((await connexion('d1-10@agrikonnect.test')).status, 403); // nouvelle preuve de possession → nouvelle demande
  await pause(1100);
  const a1 = await approuver('sa3', id);
  const a2 = await approuver('sa1', id);
  const dossier = await h.request('GET', `/admin/recoveries/${id}`, { token: comptes.sa1.token });
  t.diagnostic(`D1-10 : refus ${refus.status} ; approbation sans nouvelle demande ${sansNouvelleDemande.status} ; reprise ${a1.status}/${a2.status} ${a2.body?.data?.etat} ; dossier ${dossier.status} statut ${dossier.body?.data?.statut}`);
  assert.equal(refus.status, 200);
  assert.equal(sansNouvelleDemande.status, 403, 'le cycle refusé ne compte plus');
  assert.equal(a2.body?.data?.etat, 'RESOLU');
  assert.equal(dossier.body?.data?.statut, 'ACTIVE');
});

// ═══ D5 : refresh strict et règle d'accès unique ═══════════════════════════

const sessionDirecte = async (email) => (await supabase.auth.signInWithPassword({ email, password: PASSWORD })).data.session;
const rafraichir = (refreshToken) => h.request('POST', '/auth/refresh', { body: { refreshToken } });

test('D5-1 — compte actif : refresh autorisé ; changement de statut entre deux refresh : le second applique le nouveau statut', async (t) => {
  const s = await sessionDirecte(comptes.actif.email);
  const r1 = await rafraichir(s.refresh_token);
  await h.prisma.profile.update({ where: { id: comptes.actif.id }, data: { status: 'SUSPENDED' } });
  const r2 = await rafraichir(r1.body.data.session.refreshToken);
  await h.prisma.profile.update({ where: { id: comptes.actif.id }, data: { status: 'ACTIVE' } });
  t.diagnostic(`D5-1 : actif ${r1.status} ; puis suspendu ${r2.status} (jetons renvoyés=${Boolean(r2.body?.data?.session)})`);
  assert.equal(r1.status, 200);
  assert.equal(r2.status, 401);
  assert.equal(r2.body?.data?.session, undefined);
});

test('D5-2 — profil absent, RECOVERY_PENDING, supprimé, jeton invalide : aucun nouveau jeton ; réponse générique', async (t) => {
  await supabaseAdmin.auth.admin.createUser({ email: 'd5-sans@agrikonnect.test', password: PASSWORD, user_metadata: IDENTITE });
  const sansProfil = await rafraichir((await sessionDirecte('d5-sans@agrikonnect.test')).refresh_token);
  await comptePending('d5-pending@agrikonnect.test');
  const pending = await rafraichir((await sessionDirecte('d5-pending@agrikonnect.test')).refresh_token);
  await inscrire('supprime');
  const sSupprime = await sessionDirecte(comptes.supprime.email);
  assert.equal((await h.request('DELETE', '/me', { token: comptes.supprime.token })).status, 204);
  const supprime = await rafraichir(sSupprime.refresh_token);
  const invalide = await rafraichir('rt_jeton_inexistant_0000');
  const res = { sansProfil, pending, supprime, invalide };
  t.diagnostic(`D5-2 : ${JSON.stringify(Object.fromEntries(Object.entries(res).map(([k, r]) => [k, `${r.status} « ${r.body?.message} »`])))}`);
  for (const [k, r] of Object.entries(res)) {
    assert.equal(r.status, 401, k);
    assert.equal(r.body?.data?.session, undefined, k);
    assert.doesNotMatch(String(r.body?.message), /suspend|supprim|récupération|recovery|profil/i, `${k} : aucun statut divulgué`);
  }
});

test('D5-3 — compte SUPPRIMÉ : la connexion est refusée (avant : 200 avec jetons) ; suspendu : statut révélé seulement après le mot de passe', async (t) => {
  await inscrire('supprime2');
  assert.equal((await h.request('DELETE', '/me', { token: comptes.supprime2.token })).status, 204);
  const apresSuppression = await connexion(comptes.supprime2.email);
  await inscrire('suspendu');
  await h.prisma.profile.update({ where: { id: comptes.suspendu.id }, data: { status: 'SUSPENDED' } });
  const mauvaisMdp = await h.request('POST', '/auth/login', { body: { identifier: comptes.suspendu.email, password: 'mauvais-mot-de-passe' } });
  const bonMdp = await connexion(comptes.suspendu.email);
  t.diagnostic(`D5-3 : compte supprimé → ${apresSuppression.status} (jetons=${Boolean(apresSuppression.body?.data?.session)}) ; suspendu, mauvais mot de passe → ${mauvaisMdp.status} « ${mauvaisMdp.body?.message} » ; bon mot de passe → ${bonMdp.status}`);
  assert.equal(apresSuppression.status, 403);
  assert.equal(apresSuppression.body?.data?.session, undefined);
  assert.equal(mauvaisMdp.status, 401, 'aucun indice de statut sans le mot de passe');
  assert.doesNotMatch(String(mauvaisMdp.body?.message), /suspend/i);
  assert.equal(bonMdp.status, 403);
});
