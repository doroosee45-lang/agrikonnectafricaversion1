import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startHarness } from './support/harness.mjs';

/**
 * Arbitrages approuvés de stabilisation V1 : TX-3 (groupes), TX-1 (comptes
 * orphelins), JOBS-1 (tâches longues).
 *
 * TESTÉ sur le banc (PostgreSQL embarqué, faux GoTrue). Rien n'est VALIDÉ :
 * aucune exécution sur Supabase réel, aucun PgBouncer.
 */

let h;
let supabaseAdmin;
let supabase;
let jobs;
let messaging;
const PASSWORD = 'MotDePasse!2026';
/** Identité VALIDE (règles de l'inscription) : seule la règle du RÔLE est exercée par ces tests. */
const IDENTITE = { firstName: 'Orph', lastName: 'Elin', countryCode: 'CD', locale: 'fr' };
const comptes = {};
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

const inscrire = (email, accountType = 'FARMER', extra = {}) =>
  h.request('POST', '/auth/register', {
    body: { accountType, firstName: 'Arb', lastName: 'Test', email, password: PASSWORD, countryCode: 'CD', locale: 'fr', ...extra },
  });
const connexion = (email, password = PASSWORD) => h.request('POST', '/auth/login', { body: { identifier: email, password } });

const compte = async (cle) => {
  const email = `${cle}-arb@agrikonnect.test`;
  const r = await inscrire(email);
  assert.equal(r.status, 201, JSON.stringify(r.body));
  await h.prisma.profile.update({ where: { id: r.body.data.user.id }, data: { emailVerifiedAt: new Date() } });
  const c = await connexion(email);
  comptes[cle] = { id: r.body.data.user.id, organizationId: r.body.data.organization.id, token: c.body.data.session.accessToken };
};
const as = (cle, method, p, opts = {}) => h.request(method, p, { token: comptes[cle].token, ...opts });
const org = (cle) => comptes[cle].organizationId;

/** Panne injectée dans la PROCHAINE transaction interactive (après son contenu, avant validation). */
const panneProchaineTransaction = () => {
  const original = h.prisma.$transaction;
  h.prisma.$transaction = (cb, o) => {
    h.prisma.$transaction = original;
    return original.call(h.prisma, async (tx) => { await cb(tx); throw new Error('panne base'); }, o);
  };
  return () => { h.prisma.$transaction = original; };
};

/** Orphelin « compensation échouée » : utilisateur Supabase sans profil, audit écrit. */
const orphelinParCompensation = async (email, accountType, extra = {}) => {
  const original = supabaseAdmin.auth.admin.deleteUser;
  supabaseAdmin.auth.admin.deleteUser = async () => ({ data: null, error: { message: 'panne Supabase simulée', status: 500 } });
  const restaurer = (() => {
    const o = h.prisma.$transaction;
    h.prisma.$transaction = (cb, opt) => o.call(h.prisma, async (tx) => { await cb(tx); throw new Error('panne base'); }, opt);
    return () => { h.prisma.$transaction = o; };
  })();
  try {
    const r = await inscrire(email, accountType, extra);
    assert.equal(r.status, 500);
  } finally {
    restaurer();
    supabaseAdmin.auth.admin.deleteUser = original;
  }
  const { data } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  return data.users.find((u) => u.email === email);
};

const etatCompte = async (id) => {
  const profil = await h.prisma.profile.findUnique({ where: { id }, include: { memberships: { include: { organization: true } } } });
  const audits = await h.prisma.auditLog.groupBy({ by: ['action'], where: { resourceId: id, action: { startsWith: 'auth.profile.' } }, _count: true });
  return {
    profil,
    roles: profil?.memberships.map((m) => m.roles) ?? [],
    orgs: await h.prisma.organization.count({ where: { createdBy: id } }),
    audits: Object.fromEntries(audits.map((a) => [a.action, a._count])),
  };
};

before(async () => {
  h = await startHarness();
  ({ supabaseAdmin, supabase } = await import('../../src/config/supabase.js'));
  jobs = await import('../../src/jobs/index.js');
  messaging = await import('../../src/modules/messaging/messaging.service.js');
  for (const cle of ['ama', 'bob', 'cid', 'dia', 'eva']) await compte(cle);
}, { timeout: 240_000 });

after(async () => {
  delete jobs?.JOBS['test.arbitrage.long'];
  await h?.stop?.();
});

// ═══ TX-3 : groupes ══════════════════════════════════════════════════════

test('TX3-3 — la clé du verrou inclut l’administrateur : un autre locataire n’attend plus, le même administrateur reste sérialisé', async (t) => {
  assert.notEqual(messaging.cleVerrouGroupe(org('ama'), 'GRP:Coop'), messaging.cleVerrouGroupe(org('cid'), 'GRP:Coop'));
  let liberer;
  const fin = new Promise((r) => { liberer = r; });
  let pris;
  const prisLe = new Promise((r) => { pris = r; });
  // Une autre transaction tient le verrou du groupe « Coop » de ama.
  const detenteur = h.prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${messaging.cleVerrouGroupe(org('ama'), 'GRP:Coop')}, 0))`;
    pris();
    await fin;
  }, { timeout: 20_000 });
  await prisLe;
  const debut = Date.now();
  const autreLocataire = await as('cid', 'POST', '/messaging/groups', { body: { name: 'Coop', participantOrgIds: [org('dia')] } });
  const dureeAutre = Date.now() - debut;
  let memeAdminFini = false;
  const memeAdmin = as('ama', 'POST', '/messaging/groups', { body: { name: 'Coop', participantOrgIds: [org('bob')] } }).then((r) => { memeAdminFini = true; return r; });
  await pause(400);
  const bloque = !memeAdminFini;
  liberer();
  await detenteur;
  const r = await memeAdmin;
  t.diagnostic(`TX3-3 : autre locataire servi en ${dureeAutre} ms pendant le verrou de ama ; même administrateur bloqué pendant le verrou=${bloque}, puis ${r.status}`);
  assert.equal(autreLocataire.status, 201);
  assert.ok(dureeAutre < 3000, 'aucune attente entre locataires');
  assert.equal(bloque, true, 'le même administrateur reste sérialisé');
  assert.equal(r.status, 201);
});

test('TX3-4 — même administrateur, même nom, MÊME TAILLE, membres différents, en concurrence : deux groupes, chacun avec SES membres', async (t) => {
  const corpsB = { name: 'Taille', participantOrgIds: [org('bob')] };
  const corpsC = { name: 'Taille', participantOrgIds: [org('cid')] };
  const reps = await Promise.all([
    ...Array.from({ length: 10 }, () => as('ama', 'POST', '/messaging/groups', { body: corpsB })),
    ...Array.from({ length: 10 }, () => as('ama', 'POST', '/messaging/groups', { body: corpsC })),
  ]);
  const idsB = new Set(reps.slice(0, 10).map((r) => r.body.data?.id));
  const idsC = new Set(reps.slice(10).map((r) => r.body.data?.id));
  const groupes = await h.prisma.conversation.findMany({ where: { subjectType: 'GROUP', subjectId: 'GRP:Taille' } });
  t.diagnostic(`TX3-4 : statuts ${[...new Set(reps.map((r) => r.status))]} ; groupes ${groupes.length} ; membres ${JSON.stringify(groupes.map((g) => g.participantOrgIds.length))}`);
  // D3 : une création (201, reused:false) par identité, les autres appels réutilisent (200, reused:true).
  assert.ok(reps.every((r) => ((r.status === 201 && r.body.data.reused === false) || (r.status === 200 && r.body.data.reused === true))));
  assert.equal(reps.filter((r) => r.status === 201).length, 2, 'une création par ensemble de membres');
  assert.equal(idsB.size, 1);
  assert.equal(idsC.size, 1);
  assert.notEqual([...idsB][0], [...idsC][0], 'deux ensembles différents ne sont jamais confondus');
  assert.equal(groupes.length, 2);
  const gB = groupes.find((g) => g.id === [...idsB][0]);
  const gC = groupes.find((g) => g.id === [...idsC][0]);
  assert.deepEqual(gB.participantOrgIds, [org('ama'), org('bob')]);
  assert.deepEqual(gC.participantOrgIds, [org('ama'), org('cid')]);
});

test('TX3-5 — mêmes membres dans un autre ordre, avec doublons, 20 envois concurrents : UN groupe, administrateur en tête', async () => {
  const ordres = [
    [org('bob'), org('cid')],
    [org('cid'), org('bob')],
    [org('cid'), org('bob'), org('cid'), ` ${org('bob')} `],
  ];
  const reps = await Promise.all(
    Array.from({ length: 20 }, (_, i) => as('ama', 'POST', '/messaging/groups', { body: { name: 'Ordre', participantOrgIds: ordres[i % ordres.length] } })),
  );
  const groupes = await h.prisma.conversation.findMany({ where: { subjectType: 'GROUP', subjectId: 'GRP:Ordre' } });
  // D3 : 1 création (201) puis 19 réutilisations (200, reused:true).
  assert.ok(reps.every((r) => ((r.status === 201 && r.body.data.reused === false) || (r.status === 200 && r.body.data.reused === true))), JSON.stringify(reps.map((r) => r.status)));
  assert.equal(reps.filter((r) => r.status === 201).length, 1);
  assert.equal(new Set(reps.map((r) => r.body.data.id)).size, 1);
  assert.equal(groupes.length, 1);
  assert.equal(groupes[0].participantOrgIds[0], org('ama'));
  assert.deepEqual([...groupes[0].participantOrgIds].sort(), [org('ama'), org('bob'), org('cid')].sort());
});

test('TX3-6 — donnée antérieure avec un doublon stocké : reconnue comme le même ensemble (aucun nouveau groupe)', async () => {
  const ancien = await h.prisma.conversation.create({
    data: { id: `legacy-${Date.now()}`, subjectType: 'GROUP', subjectId: 'GRP:Ancien', participantOrgIds: [org('ama'), org('eva'), org('eva')], status: 'OPEN' },
  });
  const r = await as('ama', 'POST', '/messaging/groups', { body: { name: 'Ancien', participantOrgIds: [org('eva')] } });
  // D3 : groupe existant réutilisé → 200, reused:true (avant D3 : 201).
  assert.equal(r.status, 200);
  assert.equal(r.body.data.reused, true);
  assert.equal(r.body.data.id, ancien.id, 'même administrateur, même nom, même ensemble de membres');
  assert.equal(await h.prisma.conversation.count({ where: { subjectId: 'GRP:Ancien' } }), 1);
});

/** Tient le verrou de groupe `nom` de `cle` dans une autre transaction ; renvoie `liberer`. */
const tenirVerrouGroupe = async (cle, nom) => {
  let liberer;
  const fin = new Promise((r) => { liberer = r; });
  let pris;
  const prisLe = new Promise((r) => { pris = r; });
  const detenteur = h.prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${messaging.cleVerrouGroupe(org(cle), `GRP:${nom}`)}, 0))`;
    pris();
    await fin;
  }, { timeout: 30_000 });
  await prisLe;
  return async () => { liberer(); await detenteur; };
};

test('TX3-7a — sous la capacité du pool : une autre organisation n’attend pas le verrou, et les appels concurrents du même contexte ne créent qu’UN groupe', async (t) => {
  const liberer = await tenirVerrouGroupe('bob', 'Mixte');
  const debut = Date.now();
  const appelsBob = Array.from({ length: 2 }, () => as('bob', 'POST', '/messaging/groups', { body: { name: 'Mixte', participantOrgIds: [org('eva')] } }));
  const appelsDia = await Promise.all(Array.from({ length: 2 }, () => as('dia', 'POST', '/messaging/groups', { body: { name: 'Mixte', participantOrgIds: [org('eva')] } })));
  const dureeDia = Date.now() - debut;
  let bobFini = false;
  const bob = Promise.all(appelsBob).then((r) => { bobFini = true; return r; });
  await pause(200);
  const bobBloque = !bobFini;
  await liberer();
  const repsBob = await bob;
  // Même contexte, sans verrou extérieur : 10 appels concurrents.
  const rafale = await Promise.all(Array.from({ length: 10 }, () => as('dia', 'POST', '/messaging/groups', { body: { name: 'Rafale', participantOrgIds: [org('eva'), org('ama')] } })));
  const groupes = await h.prisma.conversation.findMany({ where: { subjectType: 'GROUP', subjectId: { in: ['GRP:Mixte', 'GRP:Rafale'] } } });
  const compter = (nom, cle) => groupes.filter((g) => g.subjectId === `GRP:${nom}` && g.participantOrgIds[0] === org(cle)).length;
  t.diagnostic(`TX3-7a : dia servi en ${dureeDia} ms pendant le verrou de bob ; bob bloqué pendant le verrou=${bobBloque} ; statuts bob ${JSON.stringify(repsBob.map((r) => r.status))} dia ${JSON.stringify(appelsDia.map((r) => r.status))} rafale ${JSON.stringify([...new Set(rafale.map((r) => r.status))])} ; groupes Mixte bob=${compter('Mixte', 'bob')} dia=${compter('Mixte', 'dia')} ; Rafale dia=${compter('Rafale', 'dia')}`);
  // D3 : chaque identité est créée une fois (201), les appels identiques suivants réutilisent (200).
  assert.ok([...repsBob, ...appelsDia, ...rafale].every((r) => ((r.status === 201 && r.body.data.reused === false) || (r.status === 200 && r.body.data.reused === true))));
  for (const lot of [repsBob, appelsDia, rafale]) assert.equal(lot.filter((r) => r.status === 201).length, 1);
  assert.ok(dureeDia < 3000, 'dia n’attend pas le verrou de bob');
  assert.equal(bobBloque, true, 'bob reste sérialisé sur son propre verrou');
  assert.equal(compter('Mixte', 'bob'), 1);
  assert.equal(compter('Mixte', 'dia'), 1);
  assert.equal(compter('Rafale', 'dia'), 1, '10 appels concurrents du même contexte → 1 groupe');
  assert.equal(new Set(rafale.map((r) => r.body.data.id)).size, 1);
});

test('TX3-7b — CORRIGÉ (avant : dia 5×503 DB_POOL_EXHAUSTED, GET /me 503, bob 8×422 P2028) : attente de verrou bornée, les autres organisations sont servies', async (t) => {
  const liberer = await tenirVerrouGroupe('bob', 'Sature');
  const appelsBob = Array.from({ length: 10 }, () => as('bob', 'POST', '/messaging/groups', { body: { name: 'Sature', participantOrgIds: [org('eva')] } }));
  await pause(300);
  const appelsDia = await Promise.all(Array.from({ length: 5 }, () => as('dia', 'POST', '/messaging/groups', { body: { name: 'Sature', participantOrgIds: [org('eva')] } })));
  const sansRapport = await as('dia', 'GET', '/me');
  await liberer();
  const repsBob = await Promise.all(appelsBob);
  const groupes = await h.prisma.conversation.findMany({ where: { subjectType: 'GROUP', subjectId: 'GRP:Sature' } });
  const parAdmin = (cle) => groupes.filter((g) => g.participantOrgIds[0] === org(cle)).length;
  t.diagnostic(`TX3-7b : statuts dia ${JSON.stringify(appelsDia.map((r) => `${r.status}${r.body?.code ? `:${r.body.code}` : ''}`))} ; GET /me sans rapport ${sansRapport.status} ; statuts bob ${JSON.stringify(repsBob.map((r) => r.status))} (${[...new Set(repsBob.filter((r) => r.status !== 201).map((r) => `${r.status} ${r.body?.code ?? ''} ${String(r.body?.message ?? '').slice(0, 140)}`))].join(' | ')}) ; groupes bob=${parAdmin('bob')} dia=${parAdmin('dia')}`);
  assert.ok(parAdmin('bob') <= 1, 'jamais de doublon');
  assert.ok(parAdmin('dia') <= 1, 'jamais de doublon');
  // D3 : servie = créé (201) ou réutilisé (200) ; jamais 503 ni 422.
  assert.ok(appelsDia.every((r) => ((r.status === 201 && r.body.data.reused === false) || (r.status === 200 && r.body.data.reused === true))), 'l’autre organisation est servie malgré les attentes de bob');
  assert.equal(sansRapport.status, 200, 'le reste de l’API reste disponible');
  assert.ok(repsBob.every((r) => ((r.status === 201 && r.body.data.reused === false) || (r.status === 200 && r.body.data.reused === true)) || (r.status === 503 && r.body?.code === 'DB_LOCK_TIMEOUT')), 'bob : succès (créé ou réutilisé), ou 503 réessayable, jamais 422');
});

// ═══ TX-1 : comptes orphelins ════════════════════════════════════════════

test('TX1-R1 — orphelin BUYER (compensation échouée) : récupéré avec SON rôle et son type d’organisation, audité', async (t) => {
  const email = 'r1-buyer@agrikonnect.test';
  const orphelin = await orphelinParCompensation(email, 'BUYER');
  assert.equal(orphelin.app_metadata?.agrikonnect_registration?.accountType, 'BUYER', 'type écrit par le serveur côté Supabase');
  const c = await connexion(email);
  const e = await etatCompte(orphelin.id);
  const trace = await h.prisma.auditLog.findFirst({ where: { action: 'auth.profile.recovered', resourceId: orphelin.id } });
  t.diagnostic(`TX1-R1 : connexion ${c.status} ; rôles ${JSON.stringify(e.roles)} ; type d’organisation ${e.profil?.memberships[0]?.organization.type} ; audit ${JSON.stringify(trace?.newValue)}`);
  assert.equal(c.status, 200);
  assert.deepEqual(e.roles, [['BUYER']]);
  assert.equal(e.profil.memberships[0].organization.type, 'COMPANY');
  assert.equal(e.profil.status, 'ACTIVE');
  assert.equal(trace.newValue.source, 'app_metadata');
  assert.equal(trace.newValue.accountType, 'BUYER');
});

test('TX1-R2 — orphelin COOPERATIVE_ADMIN : organisation COOPERATIVE, nom et fiche coopérative recréés', async () => {
  const email = 'r2-coop@agrikonnect.test';
  const orphelin = await orphelinParCompensation(email, 'COOPERATIVE_ADMIN', { cooperativeName: 'Coop Kivu' });
  assert.equal((await connexion(email)).status, 200);
  const e = await etatCompte(orphelin.id);
  const o = e.profil.memberships[0].organization;
  assert.deepEqual(e.roles, [['COOPERATIVE_ADMIN']]);
  assert.equal(o.type, 'COOPERATIVE');
  assert.equal(o.name, 'Coop Kivu');
  assert.equal(await h.prisma.cooperative.count({ where: { organizationId: o.id } }), 1);
});

test('TX1-R3 — sans app_metadata mais avec l’audit de compensation : rôle repris de l’audit (source « audit »)', async () => {
  const email = 'r3-audit@agrikonnect.test';
  const { data } = await supabaseAdmin.auth.admin.createUser({ email, password: PASSWORD, user_metadata: IDENTITE });
  await h.prisma.auditLog.create({
    data: { action: 'auth.register.compensation_failed', resource: 'auth_users', resourceId: data.user.id, newValue: { message: 'ancienne panne', accountType: 'SUPPLIER' } },
  });
  assert.equal((await connexion(email)).status, 200);
  const e = await etatCompte(data.user.id);
  const trace = await h.prisma.auditLog.findFirst({ where: { action: 'auth.profile.recovered', resourceId: data.user.id } });
  assert.deepEqual(e.roles, [['SUPPLIER']]);
  assert.equal(trace.newValue.source, 'audit');
});

test('TX1-R4 — rôle indéterminable : récupération CONTRÔLÉE (aucun rôle, aucune organisation), connexion refusée avec motif, répétition sans effet', async (t) => {
  const email = 'r4-inconnu@agrikonnect.test';
  // Arrêt du serveur entre la création Auth et la transaction, compte antérieur au correctif.
  const { data } = await supabaseAdmin.auth.admin.createUser({ email, password: PASSWORD, user_metadata: { ...IDENTITE, firstName: 'Ino', accountType: 'SUPER_ADMIN' } });
  const mauvais = await connexion(email, 'mauvais-mot-de-passe');
  const apres1 = await etatCompte(data.user.id);
  const premiere = await connexion(email);
  const seconde = await connexion(email);
  const troisieme = await connexion(email);
  const apres3 = await etatCompte(data.user.id);
  t.diagnostic(`TX1-R4 : mauvais mot de passe ${mauvais.status} ; connexions ${premiere.status}/${seconde.status}/${troisieme.status} (${premiere.body?.message}) ; statut ${apres3.profil?.status} ; rôles ${JSON.stringify(apres3.roles)} ; organisations ${apres3.orgs} ; audits ${JSON.stringify(apres3.audits)}`);
  assert.equal(mauvais.status, 401, 'mauvais mot de passe : aucun indice sur l’état du compte');
  assert.equal(apres1.profil, null, 'rien n’est créé sans mot de passe valide');
  for (const r of [premiere, seconde, troisieme]) {
    assert.equal(r.status, 403);
    assert.equal(r.body?.details?.recoveryPending ?? r.body?.error?.details?.recoveryPending ?? r.body?.recoveryPending, true, JSON.stringify(r.body));
  }
  assert.equal(apres3.profil.status, 'RECOVERY_PENDING');
  assert.deepEqual(apres3.roles, [], 'aucun rôle attribué, ni FARMER, ni le rôle des métadonnées utilisateur');
  assert.equal(apres3.orgs, 0);
  assert.deepEqual(apres3.audits, { 'auth.profile.recovery_pending': 1 }, 'une seule trace malgré trois connexions');
});

test('TX1-R5 — app_metadata avec un type non attribuable en libre-service : ignoré (pas d’élévation), récupération contrôlée', async () => {
  const email = 'r5-eleve@agrikonnect.test';
  const { data } = await supabaseAdmin.auth.admin.createUser({ email, password: PASSWORD, app_metadata: { agrikonnect_registration: { accountType: 'SUPER_ADMIN' } }, user_metadata: IDENTITE });
  const c = await connexion(email);
  const e = await etatCompte(data.user.id);
  assert.equal(c.status, 403);
  assert.equal(e.profil.status, 'RECOVERY_PENDING');
  assert.deepEqual(e.roles, []);
});

test('TX1-R6 — 10 connexions simultanées d’un orphelin : UNE récupération (1 profil, 1 organisation, 1 audit)', async (t) => {
  const email = 'r6-concurrence@agrikonnect.test';
  const orphelin = await orphelinParCompensation(email, 'TRANSPORTER');
  const reps = await Promise.all(Array.from({ length: 10 }, () => connexion(email)));
  const e = await etatCompte(orphelin.id);
  t.diagnostic(`TX1-R6 : statuts ${JSON.stringify(reps.map((r) => r.status))} ; organisations ${e.orgs} ; rôles ${JSON.stringify(e.roles)} ; audits ${JSON.stringify(e.audits)}`);
  assert.ok(reps.every((r) => r.status === 200));
  assert.equal(e.orgs, 1);
  assert.deepEqual(e.roles, [['TRANSPORTER']]);
  assert.deepEqual(e.audits, { 'auth.profile.recovered': 1 });
  // Répétition après succès : rien de plus.
  assert.equal((await connexion(email)).status, 200);
  assert.deepEqual((await etatCompte(orphelin.id)).audits, { 'auth.profile.recovered': 1 });
});

test('TX1-R7 — panne PENDANT la récupération : rien n’est validé (ni profil ni audit), la connexion suivante récupère', async () => {
  const email = 'r7-panne@agrikonnect.test';
  const orphelin = await orphelinParCompensation(email, 'INVESTOR');
  const restaurer = panneProchaineTransaction();
  let r;
  try { r = await connexion(email); } finally { restaurer(); }
  const pendant = await etatCompte(orphelin.id);
  const reprise = await connexion(email);
  const apres = await etatCompte(orphelin.id);
  assert.equal(r.status, 500);
  assert.equal(pendant.profil, null);
  assert.deepEqual(pendant.audits, {});
  assert.equal(reprise.status, 200);
  assert.deepEqual(apres.roles, [['INVESTOR']]);
  assert.deepEqual(apres.audits, { 'auth.profile.recovered': 1 });
});

test('TX1-R8 — /auth/sync-profile applique la même règle : sans rôle fiable, récupération contrôlée et 403', async () => {
  const email = 'r8-sync@agrikonnect.test';
  const { data } = await supabaseAdmin.auth.admin.createUser({ email, password: PASSWORD, user_metadata: IDENTITE });
  const s = await supabase.auth.signInWithPassword({ email, password: PASSWORD });
  const token = s.data.session.access_token;
  const premier = await h.request('POST', '/auth/sync-profile', { token });
  const second = await h.request('POST', '/auth/sync-profile', { token });
  const e = await etatCompte(data.user.id);
  assert.equal(premier.status, 403);
  // Le refus révoque la session Supabase (TX1-C5) : le même jeton n'est plus valable.
  assert.equal(second.status, 401);
  assert.equal(e.profil.status, 'RECOVERY_PENDING');
  assert.deepEqual(e.roles, []);
  assert.deepEqual(e.audits, { 'auth.profile.recovery_pending': 1 });
});

test('TX1-R9 — inscription : types privilégiés refusés (422), champs injectés ignorés, type écrit par le serveur', async (t) => {
  // Requête brute : le banc réécrit AGRONOMIST/SUPPORT_AGENT pour ses propres besoins, pas ici.
  const brute = (body) => fetch(`${h.urls.baseUrl}/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    .then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
  const base = { firstName: 'Inj', lastName: 'Test', password: PASSWORD, countryCode: 'CD', locale: 'fr' };
  const refus = {};
  for (const type of ['SUPER_ADMIN', 'ADMIN', 'MODERATOR', 'AGRONOMIST', 'SUPPORT_AGENT', 'ACADEMIA_ADMIN']) {
    // eslint-disable-next-line no-await-in-loop
    refus[type] = (await brute({ ...base, accountType: type, email: `r9-${type.toLowerCase()}@agrikonnect.test` })).status;
  }
  const email = 'r9-injection@agrikonnect.test';
  const ok = await brute({
    ...base, accountType: 'BUYER', email,
    roles: ['SUPER_ADMIN'], role: 'SUPER_ADMIN', app_metadata: { agrikonnect_registration: { accountType: 'SUPER_ADMIN' } },
    agrikonnect_registration: { accountType: 'SUPER_ADMIN' },
  });
  const { data } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  const auth = data.users.find((u) => u.email === email);
  const e = await etatCompte(ok.body?.data?.user?.id ?? '');
  t.diagnostic(`TX1-R9 : refus ${JSON.stringify(refus)} ; BUYER avec champs injectés ${ok.status}, rôles ${JSON.stringify(e.roles)}, app_metadata ${JSON.stringify(auth?.app_metadata?.agrikonnect_registration)}`);
  for (const [type, statut] of Object.entries(refus)) assert.equal(statut, 422, type);
  assert.equal(ok.status, 201);
  assert.deepEqual(e.roles, [['BUYER']]);
  assert.deepEqual(auth.app_metadata.agrikonnect_registration, { accountType: 'BUYER', cooperativeName: null });
});

test('TX1-C1 — CORRIGÉ (était un constat : activation 200 puis connexion sans rôle) : l’administrateur ne peut plus activer un compte RECOVERY_PENDING', async (t) => {
  const email = 'c1-activation@agrikonnect.test';
  const { data } = await supabaseAdmin.auth.admin.createUser({ email, password: PASSWORD, user_metadata: IDENTITE });
  assert.equal((await connexion(email)).status, 403);
  // Administrateur du banc (rôle posé directement en base de test).
  await h.prisma.membership.updateMany({ where: { userId: comptes.cid.id }, data: { roles: ['SUPER_ADMIN'] } });
  const p = await as('cid', 'PATCH', `/admin/users/${data.user.id}/status`, { body: { status: 'ACTIVE', reason: 'essai banc' } });
  const c = await connexion(email);
  const e = await etatCompte(data.user.id);
  await h.prisma.membership.updateMany({ where: { userId: comptes.cid.id }, data: { roles: ['FARMER'] } });
  t.diagnostic(`TX1-C1 : activation par l’administrateur ${p.status} ; connexion ensuite ${c.status} ; statut ${e.profil?.status} ; adhésions ${JSON.stringify(e.roles)}`);
  assert.equal(p.status, 409);
  assert.equal(c.status, 403);
  assert.equal(e.profil.status, 'RECOVERY_PENDING');
  assert.deepEqual(e.roles, []);
  assert.equal(e.orgs, 0);
});

// ═══ JOBS-1 : tâches longues ═════════════════════════════════════════════

test('JOBS-1d — transaction expirée pendant une tâche longue : garde du processus maintenue, mais verrou PostgreSQL libéré (risque inter-instances)', async (t) => {
  const NOM = 'test.arbitrage.long';
  let enCours = 0;
  let maxSimultanees = 0;
  let verrouLibrePendantLaTache = null;
  const sondes = [];
  let t0 = 0;
  jobs.JOBS[NOM] = {
    run: async () => {
      enCours += 1;
      maxSimultanees = Math.max(maxSimultanees, enCours);
      // « Autre instance » : une autre connexion tente le même verrou pendant que la tâche tourne.
      const sonder = () => h.prisma.$transaction(async (tx) => {
        const [r] = await tx.$queryRaw`SELECT pg_try_advisory_xact_lock(hashtext(${NOM})) AS locked`;
        return r.locked;
      });
      sondes.push(await sonder());
      for (const ms of [500, 1000, 1500]) {
        // eslint-disable-next-line no-await-in-loop
        await pause(ms - (Date.now() - t0));
        // eslint-disable-next-line no-await-in-loop
        sondes.push(await sonder());
      }
      verrouLibrePendantLaTache = sondes.slice(1).every(Boolean);
      enCours -= 1;
      return { ok: 1 };
    },
  };
  const original = h.prisma.$transaction;
  let appels = 0;
  // Délai court sur la SEULE transaction de runJob (la première), pas sur celle de la sonde.
  h.prisma.$transaction = (cb, o) => original.call(h.prisma, cb, typeof cb === 'function' && appels++ === 0 ? { ...o, timeout: 200 } : o);
  let premier;
  let pendant;
  try {
    t0 = Date.now();
    const p = jobs.runJob(NOM).then((r) => ({ ok: r }), (e) => ({ erreur: e.message }));
    await pause(300);
    pendant = await jobs.runJob(NOM);
    premier = await p;
  } finally {
    h.prisma.$transaction = original;
  }
  jobs.JOBS[NOM] = { run: async () => ({ ok: 1 }) };
  const apres = await jobs.runJob(NOM);
  t.diagnostic(`JOBS-1d : pendant (même processus) ${JSON.stringify(pendant)} ; verrou libre pour une autre connexion à 0/500/1000/1500 ms=${JSON.stringify(sondes)} ; exécutions simultanées max ${maxSimultanees} ; 1re ${String(premier.erreur ?? premier.ok).slice(0, 90)} ; après ${apres?.ok}`);
  assert.equal(pendant?.skipped, true, 'même processus : refusée tant que la tâche tourne');
  assert.match(pendant.reason, /déjà en cours/);
  assert.equal(maxSimultanees, 1);
  assert.equal(sondes[0], false, 'avant l’expiration, le verrou exclut les autres instances');
  assert.ok(premier.erreur, 'l’expiration est signalée comme un échec de la tâche');
  // Risque résiduel JOBS-1b, désormais mesuré : une autre instance PEUT prendre le verrou.
  assert.equal(verrouLibrePendantLaTache, true, 'après expiration, le verrou n’exclut plus les autres instances');
  assert.equal(apres?.ok, true);
});

test('JOBS-1e — tâches V1 rejouées ou chevauchées (verrou contourné) : résultat final identique, aucune écriture incohérente', async (t) => {
  const vieux = new Date(Date.now() - 400 * 24 * 3600 * 1000);
  const id = comptes.ama.id;
  await h.prisma.notification.createMany({
    data: [
      ...Array.from({ length: 30 }, (_, i) => ({ id: `n-lue-${i}`, userId: id, type: 'TEST', title: 'lue', readAt: vieux, createdAt: vieux })),
      ...Array.from({ length: 5 }, (_, i) => ({ id: `n-non-lue-${i}`, userId: id, type: 'TEST', title: 'non lue', createdAt: vieux })),
    ],
  });
  await h.prisma.idempotencyKey.createMany({
    data: Array.from({ length: 25 }, (_, i) => ({ key: `k-${i}`, scope: 'test', expiresAt: vieux })),
  });
  // Chevauchement simulé : exécutions directes en parallèle, sans le verrou.
  const n = await Promise.all([1, 2, 3].map(() => jobs.JOBS['notifications.purge'].run()));
  const k = await Promise.all([1, 2, 3].map(() => jobs.JOBS['idempotency.purge'].run()));
  const rejeuN = await jobs.JOBS['notifications.purge'].run();
  const rejeuK = await jobs.JOBS['idempotency.purge'].run();
  const lues = await h.prisma.notification.count({ where: { id: { startsWith: 'n-lue-' } } });
  const nonLues = await h.prisma.notification.count({ where: { id: { startsWith: 'n-non-lue-' } } });
  const cles = await h.prisma.idempotencyKey.count({ where: { scope: 'test' } });
  t.diagnostic(`JOBS-1e : notifications supprimées ${n.map((x) => x.deleted)} puis ${rejeuN.deleted} ; clés supprimées ${k.map((x) => x.deleted)} puis ${rejeuK.deleted} ; non lues conservées ${nonLues}/5`);
  assert.equal(n.reduce((s, x) => s + x.deleted, 0), 30, 'chaque notification supprimée une seule fois au total');
  assert.equal(k.reduce((s, x) => s + x.deleted, 0), 25);
  assert.equal(rejeuN.deleted, 0);
  assert.equal(rejeuK.deleted, 0);
  assert.equal(lues, 0);
  assert.equal(nonLues, 5, 'les non lues ne sont jamais supprimées');
  assert.equal(cles, 0);
});
