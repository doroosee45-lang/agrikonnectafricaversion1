/**
 * P-02 — tests UNITAIRES (P02-T-UNIT, P02-TSEC-06, P02-TSEC-09).
 *
 * Sans base : lancés par `npm run test:v1` avec une `DATABASE_URL` fermée ;
 * les seules lectures Prisma passent par le double en mémoire.
 *
 * Couvre :
 *  - normaliseur des motifs (D-5, Q-6, QC-7, jamais OTHER par défaut) ;
 *  - machine à états du cycle MESSAGE (§ 4.6, QC-5, QC-6, D-3.1) ;
 *  - correspondance de préférences `message.new` ≡ `message.received` (DN-2),
 *    appliquée APRÈS le filtre PV par destinataire (NOT-01) ;
 *  - TSEC-06 : inventaire STRUCTUREL du routeur de messagerie ;
 *  - TSEC-09 : `requireVerifiedForWrites` laisse passer un GET.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { prisma } from '../src/config/prisma.js';
import { withFakePrisma } from './helpers/fakePrisma.mjs';
import {
  ANCIENS_CODES,
  MOTIFS_COMMUNS,
  MOTIFS_MESSAGE,
  motifAdmisPourSujet,
  normaliserMotifMessage,
} from '../src/modules/reports/reportReasons.js';
import { evaluerTransitionMessage, transitionsMessage } from '../src/modules/reports/reportLifecycle.js';
import { notify, notifyMany, typesDePreference } from '../src/shared/events.js';
import { authenticate, requireVerifiedForWrites } from '../src/middleware/auth.js';
import { resolveTenant } from '../src/middleware/tenant.js';
import { writeLimiter } from '../src/middleware/rateLimit.js';
import { EVENEMENTS_HORS_INTEGRATION, DOMAIN_EVENTS } from '../src/shared/domainEvents.js';
import messagingRouter from '../src/modules/messaging/messaging.routes.js';
import { reviewReportSchema, messageReportSchema, createReportSchema } from '../src/modules/reports/reports.schema.js';
import {
  bloqueursDe,
  filtreMessagesVisibles,
  relationBloquee,
  relationsBloquees,
  toutesRelationsBloquees,
  utilisateursBloquesPar,
} from '../src/shared/userBlocks.js';

/* ───────────────────────── D-5 / Q-6 / QC-7 : motifs ───────────────────────── */

test('P02-MOD-01 — les six motifs R-3 sont acceptés tels quels, en toute casse', () => {
  assert.deepEqual([...MOTIFS_MESSAGE], ['SPAM', 'HARASSMENT', 'FRAUD', 'INAPPROPRIATE_CONTENT', 'FALSE_INFORMATION', 'OTHER']);
  for (const motif of MOTIFS_MESSAGE) {
    assert.deepEqual(normaliserMotifMessage(motif), { ok: true, reason: motif, legacy: false });
    assert.deepEqual(normaliserMotifMessage(` ${motif.toLowerCase()} `), { ok: true, reason: motif, legacy: false });
  }
});

test('P02-MOD-01 — correspondance FERMÉE des anciens codes AG-02, insensible à la casse et aux accents (Q-6)', () => {
  assert.deepEqual({ ...ANCIENS_CODES }, {
    SPAM: 'SPAM', HARCELEMENT: 'HARASSMENT', FRAUDE: 'FRAUD', CONTENU: 'INAPPROPRIATE_CONTENT', AUTRE: 'OTHER',
  });
  assert.deepEqual(normaliserMotifMessage('harcèlement'), { ok: true, reason: 'HARASSMENT', legacy: true });
  assert.deepEqual(normaliserMotifMessage('Fraude'), { ok: true, reason: 'FRAUD', legacy: true });
  // Format produit par `composerMotif` (AG-02) : « [CODE] libellé — précision ».
  assert.deepEqual(normaliserMotifMessage('[HARCELEMENT] Harcèlement — insultes répétées'), { ok: true, reason: 'HARASSMENT', legacy: true });
  assert.deepEqual(normaliserMotifMessage('[contenu] Contenu inapproprié'), { ok: true, reason: 'INAPPROPRIATE_CONTENT', legacy: true });
  assert.deepEqual(normaliserMotifMessage('[AUTRE] Autre — précision'), { ok: true, reason: 'OTHER', legacy: true });
});

test('P02-MOD-01 — texte libre ou code inconnu refusé : jamais OTHER par défaut (D-5)', () => {
  for (const brut of ['Propos déplacés', 'autre chose', '[INCONNU] libellé', '', '   ', 'OTHERS', '[] vide']) {
    assert.deepEqual(normaliserMotifMessage(brut), { ok: false, code: 'UNKNOWN_REASON' }, brut);
  }
});

test('P02-MOD-03 — FAKE_PROFILE refusé pour un message, admis pour un profil (QC-7)', () => {
  assert.deepEqual(normaliserMotifMessage('FAKE_PROFILE'), { ok: false, code: 'FAKE_PROFILE_NOT_ALLOWED' });
  assert.deepEqual(normaliserMotifMessage('[fake_profile] x'), { ok: false, code: 'FAKE_PROFILE_NOT_ALLOWED' });
  assert.equal(motifAdmisPourSujet('FAKE_PROFILE', 'USER'), true);
  for (const sujet of ['FARM', 'PLOT', 'PRODUCTION', 'COOPERATIVE', 'MESSAGE']) {
    assert.equal(motifAdmisPourSujet('FAKE_PROFILE', sujet), false, sujet);
  }
  assert.equal(motifAdmisPourSujet('HARASSMENT', 'FARM'), true);
  // D-6 : HARASSMENT accepté par le contrat partagé `POST /reports`.
  assert.ok(MOTIFS_COMMUNS.includes('HARASSMENT'));
  assert.equal(createReportSchema.safeParse({ subjectType: 'USER', subjectId: 'x'.repeat(12), reason: 'HARASSMENT' }).success, true);
});

test('P02-MOD-02 — corps du signalement de message : motif obligatoire, appVersion facultative (QC-16)', () => {
  assert.equal(messageReportSchema.safeParse({}).success, false);
  assert.equal(messageReportSchema.safeParse({ reason: 'SPAM' }).success, true);
  assert.equal(messageReportSchema.safeParse({ reason: 'SPAM', appVersion: '1.0.0' }).success, true);
  assert.equal(messageReportSchema.safeParse({ reason: 'SPAM', appVersion: 'x'.repeat(41) }).success, false);
});

/* ───────────────────────── § 4.6 : machine à états ───────────────────────── */

const MOD = ['MODERATOR'];
const ADM = ['ADMIN'];
const SUP = ['SUPER_ADMIN'];
const DECISION = 'Décision motivée';
const JUSTIF = 'Justification suffisante';

test('P02-MOD-04 — exactement les 8 transitions de la § 4.6 sont permises', () => {
  assert.deepEqual(transitionsMessage().sort(), [
    'ESCALATED>RESOLVED', 'ESCALATED>REJECTED', 'ESCALATED>REVIEWING',
    'OPEN>REVIEWING',
    'REVIEWING>ESCALATED', 'REVIEWING>REJECTED', 'REVIEWING>RESOLVED', 'REVIEWING>REVIEWING',
  ].sort());
});

test('P02-MOD-04 — QC-5 : pas de clôture sans passage par REVIEWING ; toute autre transition refusée (409)', () => {
  for (const [de, vers] of [
    ['OPEN', 'RESOLVED'], ['OPEN', 'REJECTED'], ['OPEN', 'ESCALATED'], ['OPEN', 'OPEN'],
    ['ESCALATED', 'ESCALATED'], ['RESOLVED', 'REVIEWING'], ['REJECTED', 'REVIEWING'], ['RESOLVED', 'ESCALATED'],
  ]) {
    const r = evaluerTransitionMessage({ de, vers, roles: SUP, decision: DECISION, justification: JUSTIF });
    assert.deepEqual(r, { ok: false, statut: 409, code: 'TRANSITION_NOT_ALLOWED' }, `${de}>${vers}`);
  }
});

test('P02-MOD-04 — rôles : les trois rôles examinent, transmettent, réaffectent et clôturent hors escalade', () => {
  for (const roles of [MOD, ADM, SUP]) {
    assert.equal(evaluerTransitionMessage({ de: 'OPEN', vers: 'REVIEWING', roles }).ok, true);
    assert.equal(evaluerTransitionMessage({ de: 'REVIEWING', vers: 'REVIEWING', roles }).ok, true);
    assert.equal(evaluerTransitionMessage({ de: 'REVIEWING', vers: 'RESOLVED', roles, decision: DECISION }).ok, true);
    assert.equal(evaluerTransitionMessage({ de: 'REVIEWING', vers: 'REJECTED', roles, decision: DECISION }).ok, true);
    assert.equal(evaluerTransitionMessage({ de: 'REVIEWING', vers: 'ESCALATED', roles, justification: JUSTIF }).ok, true);
  }
});

test('P02-MOD-04 — D-3 / D-3.1 : un dossier ESCALATED n’est repris ou clos que par ADMIN ou SUPER_ADMIN', () => {
  for (const vers of ['REVIEWING', 'RESOLVED', 'REJECTED']) {
    assert.deepEqual(
      evaluerTransitionMessage({ de: 'ESCALATED', vers, roles: MOD, decision: DECISION, justification: JUSTIF }),
      { ok: false, statut: 403, code: 'ROLE_NOT_ALLOWED' },
      vers,
    );
    for (const roles of [ADM, SUP]) {
      assert.equal(evaluerTransitionMessage({ de: 'ESCALATED', vers, roles, decision: DECISION, justification: JUSTIF }).ok, true);
    }
  }
});

test('P02-MOD-04 — QC-6 : justification d’au moins 10 caractères ; décision d’au moins 3 caractères', () => {
  assert.equal(evaluerTransitionMessage({ de: 'REVIEWING', vers: 'ESCALATED', roles: MOD, justification: '123456789' }).code, 'JUSTIFICATION_REQUIRED');
  assert.equal(evaluerTransitionMessage({ de: 'REVIEWING', vers: 'ESCALATED', roles: MOD, justification: '  123456789  ' }).code, 'JUSTIFICATION_REQUIRED');
  assert.equal(evaluerTransitionMessage({ de: 'REVIEWING', vers: 'ESCALATED', roles: MOD, justification: '1234567890' }).ok, true);
  assert.equal(evaluerTransitionMessage({ de: 'ESCALATED', vers: 'REVIEWING', roles: ADM }).code, 'JUSTIFICATION_REQUIRED');
  assert.equal(evaluerTransitionMessage({ de: 'REVIEWING', vers: 'RESOLVED', roles: MOD, decision: 'ok' }).code, 'DECISION_REQUIRED');
  assert.equal(evaluerTransitionMessage({ de: 'ESCALATED', vers: 'REJECTED', roles: ADM }).code, 'DECISION_REQUIRED');
  // Moderator ID : conservé à la transmission et au retour (DN-11), « acteur » sinon.
  assert.equal(evaluerTransitionMessage({ de: 'REVIEWING', vers: 'ESCALATED', roles: MOD, justification: JUSTIF }).regle.moderateur, 'conserve');
  assert.equal(evaluerTransitionMessage({ de: 'ESCALATED', vers: 'REVIEWING', roles: ADM, justification: JUSTIF }).regle.moderateur, 'conserve');
  assert.equal(evaluerTransitionMessage({ de: 'REVIEWING', vers: 'REVIEWING', roles: MOD }).regle.moderateur, 'acteur');
});

test('P02-MOD-04 — schéma de décision : ESCALATED exige une justification, pas de décision', () => {
  assert.equal(reviewReportSchema.safeParse({ status: 'ESCALATED' }).success, false);
  assert.equal(reviewReportSchema.safeParse({ status: 'ESCALATED', justification: 'court' }).success, false);
  assert.equal(reviewReportSchema.safeParse({ status: 'ESCALATED', justification: JUSTIF }).success, true);
  assert.equal(reviewReportSchema.safeParse({ status: 'RESOLVED' }).success, false);
  assert.equal(reviewReportSchema.safeParse({ status: 'RESOLVED', decision: DECISION }).success, true);
  assert.equal(reviewReportSchema.safeParse({ status: 'REVIEWING' }).success, true);
});

test('P02-MOD-07 — les événements de signalement sont exclus de l’intégration (QC-8)', () => {
  assert.equal(DOMAIN_EVENTS.REPORT_CREATED, 'report.created');
  assert.equal(DOMAIN_EVENTS.REPORT_STATUS_CHANGED, 'report.status_changed');
  assert.deepEqual([...EVENEMENTS_HORS_INTEGRATION].sort(), ['report.created', 'report.status_changed']);
  // R-9 : aucun événement de blocage dans le contrat inter-blocs.
  assert.equal(Object.values(DOMAIN_EVENTS).some((t) => /block/i.test(t)), false);
});

/* ───────────────────────── PV / PR (double Prisma) ───────────────────────── */

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const C = '33333333-3333-4333-8333-333333333333';

test('P02-T-UNIT — PV (i) et PR : prédicats distincts, sens respecté', async () => {
  const { restore } = await withFakePrisma(prisma, {
    userBlock: [{ id: 'b1', blockerId: A, blockedId: B, createdAt: new Date() }],
  });
  try {
    // PV (i) : seul le bloqueur ne voit plus l'expéditeur bloqué.
    assert.deepEqual(await utilisateursBloquesPar(A), [B]);
    assert.deepEqual(await utilisateursBloquesPar(B), []);
    assert.deepEqual(filtreMessagesVisibles([B]), { senderId: { notIn: [B] } });
    assert.deepEqual(filtreMessagesVisibles([]), {});
    // Bloqueurs d'un expéditeur (diffusion et notifications de contenu).
    assert.deepEqual(await bloqueursDe(B), [A]);
    assert.deepEqual(await bloqueursDe(B, [C]), []);
    assert.deepEqual(await bloqueursDe(A), [], 'B ne bloque pas A : PV laisse B lire A (§ 4.5.1, 4 b)');
    // PR : dans les deux sens, jamais pour un tiers.
    assert.equal(await relationBloquee(A, B), true);
    assert.equal(await relationBloquee(B, A), true);
    assert.equal(await relationBloquee(A, C), false);
    assert.equal(await relationBloquee(A, A), false);
    assert.deepEqual([...(await relationsBloquees(B, [A, C]))], [A]);
    assert.deepEqual(await toutesRelationsBloquees(B), [A]);
    assert.deepEqual(await toutesRelationsBloquees(C), []);
  } finally {
    restore();
  }
});

/* ───────────────── DN-2 / NOT-01 : préférences après le filtre PV ───────────────── */

test('P02-NOT-01 / DN-2 — `message.new` désactivé coupe `message.received` sur CE canal seulement', async () => {
  assert.deepEqual(typesDePreference('message.received'), ['message.received', 'message.new']);
  assert.deepEqual(typesDePreference('call.incoming'), ['call.incoming'], 'aucun autre type touché');

  const { fake, restore } = await withFakePrisma(prisma, {
    notification: [],
    notificationPreference: [
      { id: 'p1', userId: A, type: 'message.new', channel: 'IN_APP', enabled: false },
    ],
    profile: [],
    pushDevice: [],
  });
  try {
    await notify({ userId: A, type: 'message.received', title: 'T', channels: ['IN_APP', 'PUSH'], dedupeKey: 'msg:1' });
    const canaux = fake._store.notification.filter((n) => n.userId === A).map((n) => n.channel);
    assert.deepEqual(canaux, ['PUSH'], 'IN_APP coupé par la préférence message.new ; PUSH inchangé');

    // Chemin par lot (notifyMany) : même règle.
    await notifyMany([A, C], { type: 'message.received', title: 'T', channels: ['IN_APP'], dedupeKey: 'msg:2' });
    const lot = fake._store.notification.filter((n) => n.dedupeKey?.startsWith('msg:2'));
    assert.deepEqual(lot.map((n) => n.userId), [C]);
  } finally {
    restore();
  }
});

/* ───────────────── TSEC-06 (structurel) et TSEC-09 ───────────────── */

const fonctionsDe = (couche) => (couche.route?.stack ?? []).map((c) => c.handle);

test('P02-TSEC-06 — inventaire du routeur : GET /blocks est l’exception unique, sans resolveTenant', () => {
  const pile = messagingRouter.stack;
  const indexUse = pile.findIndex((c) => !c.route && c.name !== 'router');
  const gardeGlobale = pile.filter((c) => !c.route);
  // (a) une seule garde de routeur : `router.use(authenticate, resolveTenant)`.
  assert.equal(gardeGlobale.length, 2);
  assert.equal(gardeGlobale[0].handle, authenticate);
  assert.equal(gardeGlobale[1].handle, resolveTenant);

  const routes = pile.map((c, i) => ({ i, c })).filter(({ c }) => c.route);
  const avant = routes.filter(({ i }) => i < indexUse);
  // (b) seule `GET /blocks` est déclarée AVANT la garde.
  assert.deepEqual(avant.map(({ c }) => `${Object.keys(c.route.methods)[0].toUpperCase()} ${c.route.path}`), ['GET /blocks']);
  // (c) sa chaîne : authenticate, authorize('messages.read'), validation stricte — jamais resolveTenant.
  const chaine = fonctionsDe(avant[0].c);
  assert.equal(chaine[0], authenticate);
  assert.equal(chaine.includes(resolveTenant), false);
  assert.equal(chaine.length, 4);

  // (d) POST et DELETE /blocks : APRÈS la garde, avec writeLimiter.
  const ecritures = routes.filter(({ c }) => c.route.path.startsWith('/blocks') && !c.route.methods.get);
  assert.equal(ecritures.length, 2);
  for (const { i, c } of ecritures) {
    assert.ok(i > indexUse, `${c.route.path} après la garde`);
    assert.equal(fonctionsDe(c)[0], writeLimiter, 'writeLimiter présent');
  }
  // Aucune autre route de blocage individuel (aucun accès modérateur, DC-A8).
  assert.equal(routes.filter(({ c }) => c.route.path.includes('blocks')).length, 3);
});

test('P02-TSEC-09 — requireVerifiedForWrites laisse passer un GET ; aucune hypothèse sur req.tenant', () => {
  let suivant = null;
  const req = { method: 'GET', user: { profile: { emailVerifiedAt: null, phoneVerifiedAt: null } } };
  requireVerifiedForWrites(req, {}, (err) => { suivant = err ?? 'ok'; });
  assert.equal(suivant, 'ok');
  assert.equal(req.tenant, undefined);

  let refus = null;
  requireVerifiedForWrites({ ...req, method: 'POST' }, {}, (err) => { refus = err; });
  assert.equal(refus?.status, 403, 'écriture refusée sans vérification (H-07)');
});
