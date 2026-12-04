/**
 * P-02 — blocage individuel, visibilité, signaux, appels, signalements et
 * modération : recette de bout en bout (P02-T-INT, P02-T-SEC, P02-T-MULTI,
 * P02-T-E2E pour le périmètre implémenté).
 *
 * PostgreSQL EMBARQUÉ (migrations locales appliquées par le harnais), GoTrue
 * simulé, vrai serveur Socket.IO, LiveKit factice. Aucune base distante.
 *
 * Hors périmètre de cette recette (suspendu, P02-PRE-03 / P02-OPT-01) :
 * périodes et échéance de 180 jours (PV ii), relivraison, instructions de
 * retrait, avis neutre au bloqué (type non nommé), notification de clôture
 * (type non nommé), réponse en privé (champ de requête non nommé).
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { randomUUID } from 'node:crypto';

// Configuration FACTICE des appels, posée avant que l'application ne lise `env`.
process.env.CALLS_ENABLED = 'true';
process.env.LIVEKIT_URL = 'wss://livekit.test.invalid';
process.env.LIVEKIT_API_KEY = 'APIcleDeTest';
process.env.LIVEKIT_API_SECRET = 'secret-de-test-uniquement-pour-les-recettes-0123456789';

const { startHarness } = await import('./support/harness.mjs');
const { connecterSocket } = await import('./support/socketClient.mjs');

const PASSWORD = 'MotDePasse!2026';
let h;
let rt;
let port;
const comptes = {};
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

let numeroTelephone = 100;
const inscrire = async (cle, { verifie = true, roles = null } = {}) => {
  const email = `${cle}-p02@agrikonnect.test`;
  numeroTelephone += 1;
  const r = await h.request('POST', '/auth/register', {
    body: {
      accountType: 'FARMER', firstName: `Prenom${cle}`, lastName: `Nom${cle}`, email, phone: `+243898000${numeroTelephone}`,
      password: PASSWORD, confirmPassword: PASSWORD, acceptedTerms: true,
      countryCode: 'CD', province: 'Kinshasa', city: 'Kinshasa', locale: 'fr',
    },
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const id = r.body.data.user.id;
  if (verifie) await h.prisma.profile.update({ where: { id }, data: { emailVerifiedAt: new Date() } });
  if (roles) await h.prisma.membership.updateMany({ where: { userId: id }, data: { roles } });
  const c = await h.request('POST', '/auth/login', { body: { identifier: email, password: PASSWORD } });
  assert.equal(c.status, 200, JSON.stringify(c.body));
  // H-07 : état posé APRÈS la connexion (le GoTrue simulé confirme l'adresse à la connexion).
  if (!verifie) await h.prisma.profile.update({ where: { id }, data: { emailVerifiedAt: null, phoneVerifiedAt: null } });
  comptes[cle] = { id, organizationId: r.body.data.organization.id, token: c.body.data.session.accessToken };
  return comptes[cle];
};
const as = (cle, method, p, opts = {}) => h.request(method, p, { token: comptes[cle].token, ...opts });
const groupe = async (createur, nom, autres) => {
  const g = await as(createur, 'POST', '/messaging/groups', { body: { name: nom, participantOrgIds: autres.map((k) => comptes[k].organizationId) } });
  assert.equal(g.status, 201, JSON.stringify(g.body));
  return g.body.data.id;
};
const poster = async (cle, conversationId, body) => {
  const r = await as(cle, 'POST', `/messaging/conversations/${conversationId}/messages`, { body: { body } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return r.body.data;
};
const bloquer = (de, cible) => as(de, 'POST', '/messaging/blocks', { body: { userId: comptes[cible].id } });
const debloquer = (de, cible) => as(de, 'DELETE', `/messaging/blocks/${comptes[cible].id}`);
const messagesVus = async (cle, conversationId) => {
  const r = await as(cle, 'GET', `/messaging/conversations/${conversationId}/messages`);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body.data.messages;
};

before(async () => {
  h = await startHarness();
  const { definirClientLiveKitPourTests } = await import('../../src/integrations/livekit.js');
  definirClientLiveKitPourTests({ createRoom: async () => {}, deleteRoom: async () => {} });

  // A = bloqueur, B = personne bloquée, C = tiers (§ 4.5.1 point 4).
  for (const cle of ['awa', 'ben', 'cleo', 'dina', 'gus']) await inscrire(cle);
  await inscrire('mod', { roles: ['MODERATOR'] });
  await inscrire('mod2', { roles: ['MODERATOR'] });
  await inscrire('adm', { roles: ['ADMIN'] });
  await inscrire('ver', { roles: ['VERIFIER'] });
  await inscrire('cad', { roles: ['COUNTRY_ADMIN'] });
  await inscrire('inv', { roles: ['INVESTOR'] });
  await inscrire('unv', { verifie: false });
  for (const cle of ['sus', 'odel', 'nom', 'psu']) await inscrire(cle);
  // TSEC-02 / TSEC-03 : adhésion non active, organisation supprimée, aucune adhésion, profil suspendu.
  // V1 : `MembershipStatus` ne connaît que INVITED, ACTIVE et REMOVED (aucun SUSPENDED) ;
  // l'adhésion « suspendue » de TSEC-02 est donc éprouvée avec une adhésion non active (INVITED).
  await h.prisma.membership.updateMany({ where: { userId: comptes.sus.id }, data: { status: 'INVITED' } });
  await h.prisma.organization.update({ where: { id: comptes.odel.organizationId }, data: { deletedAt: new Date() } });
  await h.prisma.membership.updateMany({ where: { userId: comptes.nom.id }, data: { status: 'REMOVED' } });
  await h.prisma.profile.update({ where: { id: comptes.psu.id }, data: { status: 'SUSPENDED' } });

  const { attachRealtime } = await import('../../src/realtime/index.js');
  const serveur = http.createServer();
  await new Promise((r) => serveur.listen(0, '127.0.0.1', r));
  port = serveur.address().port;
  rt = { serveur, io: attachRealtime(serveur, { intervalleFiletMs: 60_000 }) };
}, { timeout: 300_000 });

after(async () => {
  rt?.io?.close();
  await new Promise((r) => (rt?.serveur ? rt.serveur.close(() => r()) : r()));
  await h?.stop?.();
});

/* ═════════════════════════ MIG-04 : table, RLS, droits ═════════════════════════ */

test('P02-MIG — user_blocks : RLS active, aucun droit anon/authenticated, contraintes ; reports.evidence ; ESCALATED ; index partiel', async () => {
  const [table] = await h.prisma.$queryRaw`
    SELECT c.relrowsecurity AS rls FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = 'user_blocks'`;
  assert.equal(table.rls, true);
  const contraintes = await h.prisma.$queryRaw`
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.user_blocks'::regclass AND contype IN ('c', 'f', 'p', 'u') ORDER BY conname`;
  assert.deepEqual(contraintes.map((c) => c.conname), [
    'user_blocks_blocked_id_fkey', 'user_blocks_blocker_id_fkey', 'user_blocks_not_self_check', 'user_blocks_pkey',
  ]);
  await assert.rejects(
    () => h.prisma.userBlock.create({ data: { id: randomUUID(), blockerId: comptes.awa.id, blockedId: comptes.awa.id } }),
    /not_self_check|violates check/i,
    'auto-blocage refusé par la base',
  );
  const [colonne] = await h.prisma.$queryRaw`
    SELECT data_type FROM information_schema.columns WHERE table_name = 'reports' AND column_name = 'evidence'`;
  assert.equal(colonne.data_type, 'jsonb');
  const valeurs = await h.prisma.$queryRaw`SELECT unnest(enum_range(NULL::"ReportStatus"))::text AS v`;
  assert.ok(valeurs.map((v) => v.v).includes('ESCALATED'));
  const [index] = await h.prisma.$queryRaw`
    SELECT indexdef FROM pg_indexes WHERE indexname = 'reports_message_open_reporter_subject_key'`;
  assert.match(index.indexdef, /UNIQUE INDEX/);
  assert.match(index.indexdef, /WHERE/);
  const conv = await h.prisma.$queryRaw`
    SELECT column_name FROM information_schema.columns
    WHERE table_name = 'conversations' AND column_name IN ('initiator_user_id', 'target_user_id') ORDER BY column_name`;
  assert.deepEqual(conv.map((c) => c.column_name), ['initiator_user_id', 'target_user_id']);
});

/* ═════════════════════════ TSEC-01 à 08 : GET /messaging/blocks ═════════════════════════ */

test('P02-TSEC-01 / 08 — 200 avec un rôle de communication ; 403 sans (INVESTOR, VERIFIER, COUNTRY_ADMIN) ; 401 sans jeton', async () => {
  assert.equal((await as('awa', 'GET', '/messaging/blocks')).status, 200);
  assert.equal((await as('mod', 'GET', '/messaging/blocks')).status, 200, 'MODERATOR a un rôle de communication');
  for (const cle of ['inv', 'ver', 'cad']) {
    assert.equal((await as(cle, 'GET', '/messaging/blocks')).status, 403, cle);
  }
  assert.equal((await h.request('GET', '/messaging/blocks')).status, 401);
});

test('P02-TSEC-02 / 03 — 403 : adhésion suspendue, organisation supprimée, aucune adhésion, profil suspendu', async () => {
  for (const cle of ['sus', 'odel', 'nom', 'psu']) {
    assert.equal((await as(cle, 'GET', '/messaging/blocks')).status, 403, cle);
  }
});

test('P02-TSEC-04 / 05 / ARB-01 — en-tête d’organisation sans effet ; paramètre d’identité refusé (400) ; liste personnelle', async () => {
  const sans = await as('dina', 'GET', '/messaging/blocks');
  const autre = await as('dina', 'GET', '/messaging/blocks', { headers: { 'X-Organization-Id': comptes.awa.organizationId } });
  const inconnue = await as('dina', 'GET', '/messaging/blocks', { headers: { 'X-Organization-Id': 'org_inexistante_0001' } });
  assert.equal(sans.status, 200);
  assert.equal(autre.status, 200, 'sans resolveTenant, l’en-tête ne provoque aucun refus');
  assert.deepEqual(autre.body.data, sans.body.data);
  assert.deepEqual(inconnue.body.data, sans.body.data);

  for (const q of [`userId=${comptes.awa.id}`, `blockerId=${comptes.awa.id}`, 'organizationId=x', 'sort=createdAt']) {
    const r = await as('dina', 'GET', `/messaging/blocks?${q}`);
    assert.equal(r.status, 400, q);
  }
  assert.equal((await as('dina', 'GET', '/messaging/blocks?page=1&limit=10')).status, 200);
});

test('P02-TSEC-07 — POST et DELETE : compte vérifié (H-07) et organisation active (H-03)', async () => {
  const nonVerifie = await as('unv', 'POST', '/messaging/blocks', { body: { userId: comptes.dina.id } });
  assert.equal(nonVerifie.status, 403);
  assert.equal((await as('unv', 'DELETE', `/messaging/blocks/${comptes.dina.id}`)).status, 403);
  assert.equal((await as('unv', 'GET', '/messaging/blocks')).status, 200, 'la lecture reste ouverte');

  const horsOrganisation = await as('dina', 'POST', '/messaging/blocks', {
    body: { userId: comptes.gus.id },
    headers: { 'X-Organization-Id': comptes.awa.organizationId },
  });
  assert.equal(horsOrganisation.status, 404, 'organisation active dont on n’est pas membre (refus resolveTenant, sans révéler l’organisation)');
  assert.equal((await as('ver', 'POST', '/messaging/blocks', { body: { userId: comptes.gus.id } })).status, 403, 'sans messages.write');
  assert.equal(await h.prisma.userBlock.count({ where: { blockerId: { in: [comptes.unv.id, comptes.dina.id, comptes.ver.id] } } }), 0);
});

/* ═════════════════════════ BLK-01 : blocage, déblocage ═════════════════════════ */

test('P02-BLK-01 — blocage idempotent, audité une fois, sans motif ; soi-même 422 ; inconnu 404 ; déblocage idempotent', async () => {
  const premier = await bloquer('dina', 'gus');
  assert.equal(premier.status, 201, JSON.stringify(premier.body));
  assert.equal(premier.body.data.replayed, false);
  const second = await bloquer('dina', 'gus');
  assert.equal(second.status, 200);
  assert.equal(second.body.data.replayed, true);
  assert.equal(await h.prisma.userBlock.count({ where: { blockerId: comptes.dina.id } }), 1);

  const audits = await h.prisma.auditLog.findMany({ where: { action: 'message.user.block', actorId: comptes.dina.id } });
  assert.equal(audits.length, 1, 'un seul audit pour deux appels');
  assert.equal(audits[0].resource, 'user_blocks');

  assert.equal((await as('dina', 'POST', '/messaging/blocks', { body: { userId: comptes.dina.id } })).status, 422);
  assert.equal((await as('dina', 'POST', '/messaging/blocks', { body: { userId: randomUUID() } })).status, 404);
  assert.equal((await as('dina', 'POST', '/messaging/blocks', { body: { userId: 'pas-un-uuid' } })).status, 422);
  assert.equal((await as('dina', 'POST', '/messaging/blocks', { body: { userId: comptes.gus.id, reason: 'x' } })).status, 422, 'aucun motif (DC-A8)');

  // Liste personnelle : DN-9 prénom et nom seulement, jamais e-mail ni téléphone.
  const liste = await as('dina', 'GET', '/messaging/blocks');
  assert.equal(liste.body.data.items.length, 1);
  assert.deepEqual(Object.keys(liste.body.data.items[0]).sort(), ['blockedAt', 'firstName', 'lastName', 'userId']);
  assert.equal(liste.body.data.items[0].firstName, 'Prenomgus');
  assert.equal(JSON.stringify(liste.body).includes('@agrikonnect.test'), false);
  // TSEC-05 : la personne bloquée ne voit pas qui la bloque.
  assert.deepEqual((await as('gus', 'GET', '/messaging/blocks')).body.data.items, []);

  const d1 = await debloquer('dina', 'gus');
  assert.equal(d1.status, 200);
  assert.equal(d1.body.data.replayed, false);
  const d2 = await debloquer('dina', 'gus');
  assert.equal(d2.status, 200);
  assert.equal(d2.body.data.replayed, true);
  assert.equal(await h.prisma.userBlock.count({ where: { blockerId: comptes.dina.id } }), 0, 'ligne supprimée (DN-4.3)');
  assert.equal(await h.prisma.auditLog.count({ where: { action: 'message.user.unblock', actorId: comptes.dina.id } }), 1);
  // R-9 : aucun événement de domaine pour un blocage.
  assert.equal(await h.prisma.domainEvent.count({ where: { type: { contains: 'block' } } }), 0);
  // D-2 : aucune notification au déblocage.
  assert.equal(await h.prisma.notification.count({ where: { userId: comptes.gus.id } }), 0);
});

test('P02-BLK-01 (DC-A9) — 501ᵉ blocage refusé (409) ; blocages concurrents : une seule ligne', async () => {
  const profils = Array.from({ length: 500 }, (_, i) => ({
    id: randomUUID(), email: `cible-${i}-p02@agrikonnect.test`, countryCode: 'CD',
  }));
  await h.prisma.profile.createMany({ data: profils });
  await h.prisma.userBlock.createMany({
    data: profils.map((p) => ({ id: randomUUID(), blockerId: comptes.gus.id, blockedId: p.id })),
  });
  const refus = await bloquer('gus', 'dina');
  assert.equal(refus.status, 409, JSON.stringify(refus.body));
  assert.equal(await h.prisma.userBlock.count({ where: { blockerId: comptes.gus.id } }), 500);
  // Libérer une place : le blocage redevient possible.
  await h.prisma.userBlock.deleteMany({ where: { blockerId: comptes.gus.id, blockedId: profils[0].id } });
  assert.equal((await bloquer('gus', 'dina')).status, 201);
  await h.prisma.userBlock.deleteMany({ where: { blockerId: comptes.gus.id } });

  const rafale = await Promise.all(Array.from({ length: 6 }, () => bloquer('gus', 'dina')));
  assert.equal(rafale.filter((r) => r.status === 201).length, 1, JSON.stringify(rafale.map((r) => r.status)));
  assert.equal(rafale.filter((r) => r.status === 200).length, 5);
  assert.equal(await h.prisma.userBlock.count({ where: { blockerId: comptes.gus.id } }), 1);
  await debloquer('gus', 'dina');
});

/* ═════════════════ BLK-04 / 05 / 06 et SCN-18 (b)(c) : groupe A, B, C ═════════════════ */

test('P02-SCN-18 (b)(c) / BLK-04 / BLK-05 / BLK-06 — groupe A (bloqueur), B (bloqué), C (tiers)', async (t) => {
  const fil = await groupe('awa', 'P02-SCN18', ['ben', 'cleo']);
  const ancien = await poster('ben', fil, 'B avant le blocage');

  assert.equal((await bloquer('awa', 'ben')).status, 201);

  const sockA = await connecterSocket(port, comptes.awa.token);
  const sockB = await connecterSocket(port, comptes.ben.token);
  const sockC = await connecterSocket(port, comptes.cleo.token);
  try {
    // (b) B et C envoient un message.
    const deB = await poster('ben', fil, 'Message secret de B https://exemple.test/x');
    const deC = await poster('cleo', fil, 'Message de C');
    const deA = await poster('awa', fil, 'Message de A');
    await pause(400);

    const corps = (sock) => sock.recus('message:new').filter((e) => e.conversationId === fil).map((e) => e.message?.body);
    assert.ok(corps(sockC).includes(deB.body), 'C reçoit le message de B');
    assert.equal(corps(sockA).includes(deB.body), false, 'A ne reçoit pas le corps du message de B');
    assert.equal(JSON.stringify(sockA.evenements).includes(deB.id), false, 'ni son identifiant, par aucun événement');
    assert.equal(JSON.stringify(sockA.evenements).includes('secret'), false, 'ni son contenu');
    assert.ok(corps(sockA).includes(deC.body), 'A reçoit le message de C');
    assert.ok(corps(sockB).includes(deC.body), 'B reçoit le message de C');
    assert.ok(corps(sockB).includes(deA.body), 'B reçoit le message de A (PV évalué pour le couple B–A, § 4.5.1 4 b)');
    assert.ok(corps(sockC).includes(deA.body));

    // (c) notifications : C notifié pour B, A non ; A notifié pour C.
    const notifs = async (cle, messageId) =>
      h.prisma.notification.count({ where: { userId: comptes[cle].id, dedupeKey: { startsWith: `msg:${messageId}:` } } });
    assert.ok((await notifs('cleo', deB.id)) > 0, 'C est notifié du message de B');
    assert.equal(await notifs('awa', deB.id), 0, 'A n’est pas notifié du message de B (ni in-app ni push)');
    assert.ok((await notifs('awa', deC.id)) > 0, 'A reçoit normalement ses autres notifications');
    assert.ok((await notifs('ben', deA.id)) > 0, 'B reste notifié des messages de A');

    // BLK-04 : lectures REST (PV i), y compris le message antérieur au blocage (partie A).
    const vusA = (await messagesVus('awa', fil)).map((m) => m.id);
    assert.equal(vusA.includes(deB.id), false);
    assert.equal(vusA.includes(ancien.id), false, 'partie A invisible pendant le blocage (§ 3)');
    assert.ok(vusA.includes(deC.id));
    const vusC = (await messagesVus('cleo', fil)).map((m) => m.id);
    assert.ok(vusC.includes(deB.id) && vusC.includes(ancien.id), 'C voit tout (Q-2)');
    const vusB = (await messagesVus('ben', fil)).map((m) => m.id);
    assert.ok(vusB.includes(deA.id));

    const listeA = await as('awa', 'GET', '/messaging/conversations');
    const ligne = listeA.body.data.items.find((c) => c.id === fil);
    assert.notEqual(ligne.lastMessage?.senderId, comptes.ben.id, 'aperçu jamais tiré d’un message invisible');
    assert.equal(JSON.stringify(listeA.body).includes('secret'), false);

    const sync = await as('awa', 'POST', '/messaging/sync', { body: { lastPulledAt: 0, roomIds: [fil] } });
    assert.equal(sync.status, 200, JSON.stringify(sync.body));
    assert.equal(sync.body.data.created.some((m) => m.sender_id === comptes.ben.id), false, 'delta : rien de B (DN-1)');
    assert.ok(sync.body.data.created.some((m) => m.id === deC.id));

    // AC-13 : accusés masqués dans les deux sens.
    for (const m of await messagesVus('ben', fil)) {
      assert.equal((m.readBy ?? []).includes(comptes.awa.id), false, 'B ne voit pas la lecture de A');
    }
    const syncB = await as('ben', 'POST', '/messaging/sync', { body: { lastPulledAt: 0, roomIds: [fil] } });
    assert.equal(syncB.body.data.created.some((m) => (m.read_by ?? []).includes(comptes.awa.id)), false);

    // BLK-06 : signaux selon PR.
    const avantSignaux = { a: sockA.evenements.length, c: sockC.evenements.length };
    sockB.emit('typing', { conversationId: fil, isTyping: true });
    sockB.emit('message:delivered', { conversationId: fil, messageIds: [deC.id] });
    sockA.emit('typing', { conversationId: fil, isTyping: true });
    await pause(400);
    const nouveauxA = sockA.evenements.slice(avantSignaux.a).map(([e]) => e);
    const nouveauxC = sockC.evenements.slice(avantSignaux.c).map(([e, p]) => `${e}:${p.userId}`);
    t.diagnostic(`signaux A=${JSON.stringify(nouveauxA)} C=${JSON.stringify(nouveauxC)}`);
    assert.equal(nouveauxA.includes('typing'), false, 'A ne voit pas B écrire');
    assert.equal(nouveauxA.includes('message:delivered'), false, 'A ne reçoit pas les accusés de B');
    assert.ok(nouveauxC.includes(`typing:${comptes.ben.id}`), 'C voit B écrire');
    assert.ok(nouveauxC.includes(`typing:${comptes.awa.id}`), 'C voit A écrire');
    assert.equal(sockB.recus('typing').some((p) => p.userId === comptes.awa.id), false, 'B ne voit pas A écrire (PR, deux sens)');

    const lectureAvant = sockA.recus('message:read').length;
    await messagesVus('ben', fil);
    await pause(300);
    assert.equal(sockA.recus('message:read').length, lectureAvant, 'accusé de lecture de B non transmis à A');

    // Présence (QC-13) : B, seul membre de son organisation, n'apparaît pas en ligne pour A.
    const presence = await sockA.emitAck('presence:query', { conversationId: fil });
    assert.equal(presence.ok, true);
    const pourB = presence.presence.find((p) => p.organizationId === comptes.ben.organizationId);
    assert.equal(pourB.online, false);
    assert.equal(pourB.lastSeenAt, null);
    const presenceC = await sockC.emitAck('presence:query', { conversationId: fil });
    assert.equal(presenceC.presence.find((p) => p.organizationId === comptes.ben.organizationId).online, true, 'C voit B en ligne');

    // INV-14 : un message invisible renvoie 404 au signalement.
    const signalement = await as('awa', 'POST', `/messaging/messages/${deB.id}/report`, { body: { reason: 'SPAM' } });
    assert.equal(signalement.status, 404);

    // DC-A7 : après le déblocage, A voit de nouveau les messages de B (PV ii suspendu).
    assert.equal((await debloquer('awa', 'ben')).status, 200);
    const apres = (await messagesVus('awa', fil)).map((m) => m.id);
    assert.ok(apres.includes(deB.id) && apres.includes(ancien.id));
    assert.equal(await h.prisma.notification.count({ where: { userId: comptes.ben.id, type: { not: 'message.received' } } }), 0, 'D-2 : rien au déblocage');
  } finally {
    sockA.fermer();
    sockB.fermer();
    sockC.fermer();
  }
});

/* ═════════════════════════ BLK-03 / QC-2 : conversation directe identifiable ═════════════════════════ */

test('P02-BLK-03 (QC-2, QC-3) — conversation directe identifiable : envoi refusé dans les deux sens, historique conservé', async () => {
  const id = `conv_p02_direct_${randomUUID().slice(0, 8)}`;
  await h.prisma.conversation.create({
    data: {
      id, subjectType: 'DIRECT', subjectId: id, status: 'OPEN',
      participantOrgIds: [comptes.awa.organizationId, comptes.ben.organizationId],
      initiatorUserId: comptes.awa.id, targetUserId: comptes.ben.id,
    },
  });
  const avant = await poster('awa', id, 'Avant le blocage');
  assert.equal((await bloquer('ben', 'awa')).status, 201);
  for (const cle of ['awa', 'ben']) {
    const r = await as(cle, 'POST', `/messaging/conversations/${id}/messages`, { body: { body: 'Pendant le blocage' } });
    assert.equal(r.status, 403, `${cle} : ${JSON.stringify(r.body)}`);
    assert.equal(JSON.stringify(r.body).includes('bloqu'), false, 'refus neutre (D-1)');
  }
  assert.ok((await messagesVus('awa', id)).some((m) => m.id === avant.id), 'historique conservé');

  // QC-3 : conversation directe SANS cible individuelle : non concernée.
  const sansCible = `conv_p02_sans_cible_${randomUUID().slice(0, 8)}`;
  await h.prisma.conversation.create({
    data: { id: sansCible, subjectType: 'DIRECT', subjectId: sansCible, status: 'OPEN', participantOrgIds: [comptes.awa.organizationId, comptes.ben.organizationId] },
  });
  assert.equal((await as('awa', 'POST', `/messaging/conversations/${sansCible}/messages`, { body: { body: 'ok' } })).status, 201);

  assert.equal((await debloquer('ben', 'awa')).status, 200);
  assert.equal((await as('awa', 'POST', `/messaging/conversations/${id}/messages`, { body: { body: 'Après' } })).status, 201);
});

/* ═════════════════════════ BLK-07 / SCN-15 (b) : appels selon PR ═════════════════════════ */

test('P02-BLK-07 — appels : refus dans les deux sens, tiers admis, invitables filtrés, sonneries annulées, décroché non coupé, appel après déblocage', async () => {
  const fil = await groupe('awa', 'P02-APPELS', ['ben', 'cleo']);
  const appeler = (cle, invites) => as(cle, 'POST', '/calls', { body: { conversationId: fil, inviteeUserIds: invites.map((k) => comptes[k].id) } });

  // Sonnerie en cours A → B, puis blocage : invitation annulée (DN-3).
  const sonne = await appeler('awa', ['ben']);
  assert.equal(sonne.status, 201, JSON.stringify(sonne.body));
  // Appel décroché A → C (conférence en cours) : jamais coupé par un blocage.
  const decroche = await appeler('awa', ['cleo']);
  assert.equal((await as('cleo', 'POST', `/calls/${decroche.body.data.call.id}/accept`, { body: {} })).status, 200);

  assert.equal((await bloquer('awa', 'ben')).status, 201);
  const annule = await h.prisma.callSession.findUnique({ where: { id: sonne.body.data.call.id }, include: { participants: true } });
  assert.equal(annule.status, 'CANCELLED', 'appel direct sans plus personne à appeler');
  assert.equal(annule.participants.find((p) => p.userId === comptes.ben.id).status, 'CANCELLED');
  assert.equal((await h.prisma.callSession.findUnique({ where: { id: decroche.body.data.call.id } })).status, 'ACTIVE');

  // Refus dans les deux sens ; QC-4 : l'appel entier est refusé.
  const ab = await appeler('awa', ['ben']);
  assert.equal(ab.status, 403);
  assert.equal(JSON.stringify(ab.body).includes('bloqu'), false, 'refus neutre');
  assert.equal((await appeler('ben', ['awa'])).status, 403);
  assert.equal((await appeler('awa', ['ben', 'cleo'])).status, 403, 'un invité bloqué suffit');
  // Un tiers peut appeler B.
  assert.equal((await appeler('cleo', ['ben'])).status, 201);

  const eligibles = await as('awa', 'GET', `/calls/eligible?conversationId=${fil}`);
  const ids = eligibles.body.data.people.map((p) => p.userId);
  assert.equal(ids.includes(comptes.ben.id), false);
  assert.ok(ids.includes(comptes.cleo.id));
  const eligiblesB = await as('ben', 'GET', `/calls/eligible?conversationId=${fil}`);
  assert.equal(eligiblesB.body.data.people.some((p) => p.userId === comptes.awa.id), false);

  // P02-I-7 : après le déblocage, l'appel est de nouveau accepté.
  assert.equal((await debloquer('awa', 'ben')).status, 200);
  assert.equal((await appeler('awa', ['ben'])).status, 201);
});

/* ═════════════════════════ BLK-08 : compte supprimé ═════════════════════════ */

test('P02-BLK-08 (QC-14) — compte DELETED : relations supprimées, audit conservé', async () => {
  const x = await inscrire('xavier');
  assert.equal((await bloquer('xavier', 'dina')).status, 201);
  assert.equal((await bloquer('dina', 'xavier')).status, 201);
  const r = await h.request('DELETE', '/me', { token: x.token, body: {} });
  assert.ok([200, 204].includes(r.status), JSON.stringify(r.body));
  assert.equal(await h.prisma.userBlock.count({ where: { OR: [{ blockerId: x.id }, { blockedId: x.id }] } }), 0);
  assert.equal(await h.prisma.auditLog.count({ where: { action: 'message.user.block', actorId: x.id } }), 1);
  await debloquer('dina', 'xavier');
});

/* ═════════════════════════ MOD-01 à 07 : signalements et modération ═════════════════════════ */

test('P02-MOD-02 / 03 / DN-5 — signalement d’un message : preuve, doublon `replayed`, propre message, motifs', async () => {
  const fil = await groupe('awa', 'P02-SIGNALEMENT', ['ben', 'cleo']);
  for (let i = 1; i <= 7; i += 1) await poster(i % 2 ? 'ben' : 'awa', fil, `Contexte ${i}`);
  const cible = await poster('ben', fil, 'Message signalé');
  await poster('awa', fil, 'Message suivant, jamais dans le contexte');

  const url = `/messaging/messages/${cible.id}/report`;
  assert.equal((await as('ben', 'POST', url, { body: { reason: 'SPAM' } })).status, 422, 'propre message (QC-12)');
  assert.equal((await as('cleo', 'POST', url, { body: { reason: 'FAKE_PROFILE' } })).status, 422, 'FAKE_PROFILE (QC-7)');
  const libre = await as('cleo', 'POST', url, { body: { reason: 'Texte libre inconnu' } });
  assert.equal(libre.status, 422, 'jamais OTHER par défaut (D-5)');
  assert.equal(libre.body.errors?.[0]?.code, 'UNKNOWN_REASON');

  // Concurrence : un seul signalement ouvert par déclarant (index partiel DN-5).
  const rafale = await Promise.all(Array.from({ length: 5 }, () =>
    as('cleo', 'POST', url, { body: { reason: '[HARCELEMENT] Harcèlement — insultes', appVersion: '1.0.0' } })));
  assert.equal(rafale.filter((r) => r.status === 201).length, 1, JSON.stringify(rafale.map((r) => r.status)));
  assert.ok(rafale.every((r) => r.body.data.reported === true && r.body.data.reportId));
  assert.equal(new Set(rafale.map((r) => r.body.data.reportId)).size, 1);
  assert.equal(rafale.filter((r) => r.body.data.replayed).length, 4);

  // Plusieurs déclarants possibles (DC-B5).
  assert.equal((await as('awa', 'POST', url, { body: { reason: 'HARASSMENT' } })).status, 201);

  const rapports = await h.prisma.report.findMany({ where: { subjectType: 'MESSAGE', subjectId: cible.id }, orderBy: { createdAt: 'asc' } });
  assert.equal(rapports.length, 2);
  const [r1] = rapports;
  assert.equal(r1.reason, 'HARASSMENT');
  assert.equal(r1.status, 'OPEN');
  assert.deepEqual(Object.keys(r1.evidence).sort(), ['attachments', 'body', 'capturedAt', 'conversationId', 'messageId', 'senderId', 'senderOrgId', 'sentAt']);
  assert.equal(r1.evidence.body, 'Message signalé');
  assert.equal(JSON.stringify(r1.evidence).includes('@'), false, 'aucune adresse e-mail dans la preuve');

  // Preuve stable : le message modifié en base, la preuve ne change pas.
  await h.prisma.message.update({ where: { id: cible.id }, data: { body: 'Modifié après coup' } });
  assert.equal((await h.prisma.report.findUnique({ where: { id: r1.id } })).evidence.body, 'Message signalé');

  const auditCreation = await h.prisma.auditLog.findFirst({ where: { action: 'report.create', resourceId: r1.id } });
  assert.equal(auditCreation.newValue.legacyReasonFormat, true);
  assert.equal(auditCreation.newValue.appVersion, '1.0.0');
  assert.equal(await h.prisma.domainEvent.count({ where: { type: 'report.created', aggregateType: 'report', aggregateId: r1.id } }), 1);

  // DN-4.7 : liste de la file sans preuve ; détail audité `evidence.view` ; contexte audité.
  const file = await as('mod', 'GET', '/admin/reports?subjectType=MESSAGE&status=OPEN');
  assert.equal(file.status, 200, JSON.stringify(file.body));
  const dansFile = file.body.data.find((x) => x.id === r1.id);
  assert.ok(dansFile);
  assert.equal('evidence' in dansFile, false, 'la file n’expose pas la preuve');
  assert.equal((await as('cleo', 'GET', '/admin/reports')).status, 403);

  const detail = await as('mod', 'GET', `/admin/reports/${r1.id}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.data.evidence.body, 'Message signalé');
  assert.equal(await h.prisma.auditLog.count({ where: { action: 'evidence.view', resourceId: r1.id, actorId: comptes.mod.id } }), 1);
  assert.equal(await h.prisma.auditLog.count({ where: { action: 'report.context.view', resourceId: r1.id } }), 0, 'aucun chargement automatique du contexte');

  const contexte = await as('mod', 'GET', `/admin/reports/${r1.id}/context`);
  assert.equal(contexte.status, 200);
  assert.equal(contexte.body.data.messages.length, 5, 'au plus 5 messages précédents (R-5)');
  assert.deepEqual(contexte.body.data.messages.map((m) => m.body), ['Contexte 3', 'Contexte 4', 'Contexte 5', 'Contexte 6', 'Contexte 7']);
  assert.equal(JSON.stringify(contexte.body).includes('Message suivant'), false, 'jamais les suivants');
  assert.equal(await h.prisma.auditLog.count({ where: { action: 'report.context.view', resourceId: r1.id } }), 1);
  assert.equal((await as('cleo', 'GET', `/admin/reports/${r1.id}/context`)).status, 403);

  // MOD-06 : « Mes signalements » — chacun les siens, sans décision ni preuve.
  const miens = await as('cleo', 'GET', '/reports/me');
  assert.equal(miens.status, 200);
  assert.deepEqual(miens.body.data.map((x) => x.id), [r1.id]);
  assert.equal('evidence' in miens.body.data[0] || 'decision' in miens.body.data[0] || 'moderatorId' in miens.body.data[0], false);
  assert.equal((await as('dina', 'GET', '/reports/me')).body.data.length, 0);
  assert.equal((await as('nom', 'GET', '/reports/me')).status, 200, 'DN-10 : authentification seule');
  assert.equal((await as('cleo', 'GET', `/reports/me?reporterId=${comptes.awa.id}`)).status, 422);
});

test('P02-MOD-04 / 05 / DN-7 / DN-11 — cycle MESSAGE : REVIEWING obligatoire, transmission justifiée, clôture ADMIN, justification protégée', async () => {
  const fil = await groupe('dina', 'P02-CYCLE', ['gus']);
  const m = await poster('gus', fil, 'À examiner');
  const cree = await as('dina', 'POST', `/messaging/messages/${m.id}/report`, { body: { reason: 'FRAUD' } });
  assert.equal(cree.status, 201);
  const id = cree.body.data.reportId;
  const revue = (cle, body) => as(cle, 'PATCH', `/admin/reports/${id}`, { body });

  assert.equal((await revue('mod', { status: 'RESOLVED', decision: 'Directement' })).status, 409, 'QC-5');
  assert.equal((await revue('mod', { status: 'REVIEWING' })).status, 200);
  assert.equal((await h.prisma.report.findUnique({ where: { id } })).moderatorId, comptes.mod.id);

  // DN-7 : réaffectation tracée.
  assert.equal((await revue('mod2', { status: 'REVIEWING' })).status, 200);
  assert.equal((await h.prisma.report.findUnique({ where: { id } })).moderatorId, comptes.mod2.id);
  assert.ok(await h.prisma.auditLog.findFirst({ where: { action: 'report.review', resourceId: id, actorId: comptes.mod2.id } }));

  assert.equal((await revue('mod2', { status: 'ESCALATED' })).status, 422, 'justification obligatoire');
  assert.equal((await revue('mod2', { status: 'ESCALATED', justification: 'trop court' .slice(0, 9) })).status, 422);
  assert.equal((await revue('mod2', { status: 'ESCALATED', justification: 'Menaces graves, avis admin' })).status, 200);
  const escalade = await h.prisma.report.findUnique({ where: { id } });
  assert.equal(escalade.status, 'ESCALATED');
  assert.equal(escalade.moderatorId, comptes.mod2.id, 'moderatorId conservé');

  assert.equal((await revue('mod2', { status: 'RESOLVED', decision: 'Clos' })).status, 403, 'MODERATOR ne clôt pas un dossier transmis');
  assert.equal((await revue('mod', { status: 'REVIEWING', justification: 'Retour au modérateur' })).status, 403);
  assert.equal((await revue('adm', { status: 'REVIEWING' })).status, 422, 'retour d’escalade justifié (D-3.1)');
  assert.equal((await revue('adm', { status: 'REVIEWING', justification: 'Retour pour complément' })).status, 200);
  assert.equal((await h.prisma.report.findUnique({ where: { id } })).moderatorId, comptes.mod2.id);
  assert.equal((await revue('mod2', { status: 'REJECTED', decision: 'Non fondé' })).status, 200, 'Q-5 : reprise par le modérateur');
  assert.equal((await revue('adm', { status: 'REVIEWING' })).status, 409, 'dossier clos');

  // DN-11 : justifications lisibles par le responsable et ADMIN, pas par un autre modérateur.
  const parAdmin = await as('adm', 'GET', `/admin/reports/${id}`);
  assert.equal(parAdmin.body.data.justifications.length, 2);
  const parResponsable = await as('mod2', 'GET', `/admin/reports/${id}`);
  assert.equal(parResponsable.body.data.justifications.length, 2);
  const parAutre = await as('mod', 'GET', `/admin/reports/${id}`);
  assert.equal('justifications' in parAutre.body.data, false);
  const vues = await h.prisma.auditLog.findMany({ where: { action: 'evidence.view', resourceId: id }, orderBy: { createdAt: 'asc' } });
  assert.deepEqual(vues.map((v) => v.newValue.justificationsIncluded), [true, true, false]);

  // DN-4.6 : événements de cycle de vie, sans donnée personnelle ; exclus de l'intégration.
  const evenements = await h.prisma.domainEvent.findMany({ where: { aggregateId: id }, orderBy: { sequence: 'asc' } });
  assert.deepEqual(evenements.map((e) => e.type), ['report.created', 'report.status_changed', 'report.status_changed', 'report.status_changed', 'report.status_changed']);
  assert.deepEqual(evenements.slice(1).map((e) => e.payload), [
    { from: 'OPEN', to: 'REVIEWING' }, { from: 'REVIEWING', to: 'ESCALATED' },
    { from: 'ESCALATED', to: 'REVIEWING' }, { from: 'REVIEWING', to: 'REJECTED' },
  ]);
  const { listEvents } = await import('../../src/modules/integration/integration.service.js');
  const flux = await listEvents({ after: '0', limit: 500 });
  assert.equal(flux.items.some((e) => e.type.startsWith('report.')), false, 'QC-8');
  const demande = await listEvents({ after: '0', limit: 500, types: ['report.created'] });
  assert.equal(demande.items.length, 0, 'même demandés explicitement');

  // Le statut DN-8 est visible du déclarant, sans la décision.
  const miens = await as('dina', 'GET', '/reports/me');
  assert.equal(miens.body.data.find((x) => x.id === id).status, 'REJECTED');
});

test('P02-REG — signalements hors messages : cycle historique inchangé ; FAKE_PROFILE réservé à USER', async () => {
  const profil = await as('cleo', 'POST', '/reports', { body: { subjectType: 'USER', subjectId: comptes.gus.id, reason: 'FAKE_PROFILE' } });
  assert.equal(profil.status, 201, JSON.stringify(profil.body));
  const ferme = await as('cleo', 'POST', '/reports', { body: { subjectType: 'FARM', subjectId: 'farm_inexistante_01', reason: 'FAKE_PROFILE' } });
  assert.equal(ferme.status, 422);
  assert.equal((await as('cleo', 'POST', '/reports', { body: { subjectType: 'FARM', subjectId: 'farm_inexistante_01', reason: 'HARASSMENT' } })).status, 201, 'D-6');
  // Cycle historique : clôture directe toujours possible, ESCALATED refusé.
  const id = profil.body.data.id;
  assert.equal((await as('mod', 'PATCH', `/admin/reports/${id}`, { body: { status: 'ESCALATED', justification: 'Hors cycle message' } })).status, 409);
  assert.equal((await as('mod', 'PATCH', `/admin/reports/${id}`, { body: { status: 'RESOLVED', decision: 'Vérifié' } })).status, 200);
  assert.equal(await h.prisma.domainEvent.count({ where: { aggregateId: id } }), 0, 'aucun événement pour l’ancien cycle');
});
