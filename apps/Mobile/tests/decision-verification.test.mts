import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  CLES_A_INVALIDER,
  corpsDecision,
  DECISIONS,
  doitRafraichirFile,
  ENTITE_VERIFICATION,
  lireFileVerifications,
  messageErreurDecision,
  MOTIF_MAX,
  MOTIF_MIN,
  nomsPieces,
  notificationAdressee,
  peutDecider,
  PERMISSION_DECISION,
  STATUTS_FILE,
  verifierMotif,
} from '../src/lib/decision-verification.ts';

/**
 * Levée du bloquant R1 (VER-03) — décision sur les demandes de vérification,
 * Web ET Mobile. Les règles sont confrontées à la SOURCE du backend (non
 * modifié), pas à une copie.
 */
const lire = (chemin: string) => readFileSync(new URL(chemin, import.meta.url), 'utf8');
const BACKEND = '../../../backend/src/modules/';

describe('R1 / VER-03 — module partagé decision-verification.ts', () => {
  it('T8 — byte-identique Web ↔ Mobile', () => {
    assert.equal(lire('../src/lib/decision-verification.ts'), lire('../../web/src/lib/decision-verification.ts'));
  });

  it('T8 — contrat `operations` du backend : entité, permission, décisions, bornes du motif', () => {
    const schema = lire(`${BACKEND}admin/admin.operations.schema.js`);
    assert.match(schema, /ENTITES_MODERABLES = \['verification'\]/);
    assert.equal(ENTITE_VERIFICATION, 'verification');
    assert.match(schema, /decision: z\.enum\(\['approve', 'reject', 'suspend'\]\)/);
    assert.match(schema, new RegExp(`\\.min\\(${MOTIF_MIN.approve}, 'Motif requis`));
    assert.match(schema, new RegExp(`\\.max\\(${MOTIF_MAX}\\)`));

    const routes = lire(`${BACKEND}admin/admin.operations.routes.js`);
    const blocDecision = routes.slice(routes.indexOf("'/:entity/:id/moderate'"));
    assert.match(blocDecision, new RegExp(`authorize\\('${PERMISSION_DECISION}'\\)`));

    // « suspendre » est refusé (400) pour les vérifications : jamais proposé.
    const service = lire(`${BACKEND}admin/admin.operations.service.js`);
    assert.match(service, /decision === 'suspend'[\s\S]{0,80}ApiError\.badRequest/);
    assert.deepEqual([...DECISIONS], ['approve', 'reject']);

    // Refus : 5 caractères au moins, règle du module VER.
    assert.match(lire(`${BACKEND}verification/verification.schema.js`), /d\.reason\.length >= 5/);
    assert.equal(MOTIF_MIN.reject, 5);
    // Statuts du filtre de file = listVerificationsSchema.
    assert.match(lire(`${BACKEND}verification/verification.schema.js`), /status: z\.enum\(\['PENDING', 'APPROVED', 'REJECTED'\]\)\.optional\(\)/);
    assert.deepEqual([...STATUTS_FILE], ['PENDING', 'APPROVED', 'REJECTED']);
  });

  it('T3 — motif : obligatoire, 3..200 pour approuver, 5..200 pour refuser ; corps nettoyé', () => {
    assert.equal(verifierMotif('approve', '   '), 'vide');
    assert.equal(verifierMotif('approve', 'ok'), 'tropCourt');
    assert.equal(verifierMotif('approve', 'abc'), null);
    assert.equal(verifierMotif('reject', 'abcd'), 'tropCourt');
    assert.equal(verifierMotif('reject', 'abcde'), null);
    assert.equal(verifierMotif('reject', 'x'.repeat(MOTIF_MAX)), null);
    assert.equal(verifierMotif('reject', 'x'.repeat(MOTIF_MAX + 1)), 'tropLong');
    assert.deepEqual(corpsDecision('reject', '  Pièce illisible  '), { decision: 'reject', reason: 'Pièce illisible' });
    assert.deepEqual(Object.keys(corpsDecision('approve', 'Conforme')).sort(), ['decision', 'reason']);
  });

  it('T4 — actions seulement sur PENDING et avec `verifications.review` (ou `*`) — K-7', () => {
    assert.equal(PERMISSION_DECISION, 'verifications.review');
    assert.equal(peutDecider('PENDING', ['verifications.review']), true);
    assert.equal(peutDecider('PENDING', ['*']), true);
    // K-7 : `admin.users` seule ne gouverne plus la décision de vérification.
    assert.equal(peutDecider('PENDING', ['admin.users']), false);
    // DM-3 : MODERATOR (reports.review…) n'a aucun droit de décision.
    assert.equal(peutDecider('PENDING', ['reports.review']), false);
    assert.equal(peutDecider('APPROVED', ['verifications.review']), false);
    assert.equal(peutDecider('REJECTED', ['verifications.review']), false);
    assert.equal(peutDecider(undefined, ['verifications.review']), false);
  });

  it('K-7 — les deux chemins de décision exigent `verifications.review` ; la route PATCH est dépréciée, pas supprimée', () => {
    const operations = lire(`${BACKEND}admin/admin.operations.routes.js`);
    const blocDecision = operations.slice(operations.indexOf("'/:entity/:id/moderate'"));
    assert.match(blocDecision, /^'\/:entity\/:id\/moderate',\s*authorize\('verifications\.review'\),/);

    const verification = lire(`${BACKEND}verification/verification.routes.js`);
    const blocPatch = verification.slice(verification.indexOf('adminRouter.patch('));
    assert.match(blocPatch, /^adminRouter\.patch\(\s*'\/:id',\s*authorize\('verifications\.review'\),/);
    assert.match(verification, /DÉPRÉCIÉE, conservée temporairement/);

    // Une seule entité modérable : sa permission est celle de la vérification.
    assert.match(lire(`${BACKEND}admin/admin.operations.schema.js`), /ENTITES_MODERABLES = \['verification'\]/);
  });

  it('T1 — file : le tableau est `data` lui-même (`paginated()` du backend)', () => {
    assert.match(lire('../../../backend/src/shared/http/response.js'), /export const paginated = \(res, data, \{ page, limit, total, message = null \}\) =>\s+success\(res, data,/);
    const demandes = [{ id: 'ver_a' }, { id: 'ver_b' }];
    assert.deepEqual(lireFileVerifications(demandes), demandes);
    assert.deepEqual(lireFileVerifications({ items: demandes }), []); // l'ancien `data.items` n'existe pas
    assert.deepEqual(lireFileVerifications(null), []);
    assert.deepEqual(nomsPieces([{ document: { name: 'a.pdf' } }, { document: {} }, null]), ['a.pdf']);
  });

  it('T5/T6 — erreurs : 409/404 relisent la file ; 403/422 gardent le message serveur ; réseau dédié', () => {
    assert.equal(doitRafraichirFile(409), true);
    assert.equal(doitRafraichirFile(404), true);
    assert.equal(doitRafraichirFile(403), false);
    assert.match(messageErreurDecision(409, 'x', 'fr'), /déjà été traitée/);
    assert.match(messageErreurDecision(404, 'x', 'en'), /not found/);
    assert.equal(messageErreurDecision(403, 'Instruction par un tiers', 'fr'), 'Instruction par un tiers');
    assert.match(messageErreurDecision(403, '', 'fr'), /non autorisée/);
    assert.equal(messageErreurDecision(422, 'Motif requis', 'fr'), 'Motif requis');
    assert.match(messageErreurDecision(0, 'Network Error', 'fr'), /Connexion impossible/);
    // `notified` = destinataire identifié, pas une preuve de remise.
    assert.equal(notificationAdressee({ notified: true }), true);
    assert.equal(notificationAdressee({ notified: false }), false);
    assert.equal(notificationAdressee(undefined), false);
  });

  it('T7 — les clés invalidées couvrent la file et les compteurs des tableaux de bord Web et Mobile', () => {
    const cles = CLES_A_INVALIDER.map((c) => JSON.stringify(c));
    assert.ok(cles.includes('["verifications"]'));
    assert.match(lire('../src/services/query.ts'), /queue: \(params: unknown\) => \['verifications', 'queue', params\]/);
    assert.match(lire('../src/app/admin/dashboard.tsx'), /queryKey: \['admin', 'executive-dashboard'/);
    assert.match(lire('../src/services/query.ts'), /dashboard: \(params: unknown\) => \['admin', 'dashboard', params\]/);
    assert.match(lire('../../web/src/pages/admin/Dashboard.tsx'), /queryKey: \['admin', 'horizon', 'verifications'\]/);
    for (const attendue of ['["admin","dashboard"]', '["admin","executive-dashboard"]', '["admin","horizon","verifications"]']) {
      assert.ok(cles.includes(attendue), attendue);
    }
  });
});

describe('R1 / VER-03 — écrans Web et Mobile', () => {
  const ecrans = {
    mobile: lire('../src/app/admin/verifications.tsx'),
    web: lire('../../web/src/pages/admin/Verifications.tsx'),
  };

  it('T9 — même contrat : `adminApi.moderateOperation(ENTITE_VERIFICATION, …, corpsDecision(…))` sur les deux plateformes', () => {
    for (const [plateforme, source] of Object.entries(ecrans)) {
      assert.match(source, /adminApi\.moderateOperation\(ENTITE_VERIFICATION, id, corpsDecision\(decision, motifs\[id\] \?\? ''\)\)/, plateforme);
      assert.match(source, /from '@\/lib\/decision-verification'/, plateforme);
      assert.match(source, /lireFileVerifications<Verification>\(resultat\.data\)/, plateforme);
      // Accès réel à `.data.items` / `.data?.items` (les commentaires citant l'ancien bug ne comptent pas).
      assert.doesNotMatch(source, /\.data\??\.items/, plateforme);
      assert.doesNotMatch(source, /verificationApi\.decide/, plateforme);
      assert.doesNotMatch(source, /'suspend'|Suspendre/, plateforme);
    }
    for (const fichier of ['../src/services/api/endpoints.ts', '../../web/src/services/endpoints.ts']) {
      assert.match(lire(fichier), /api\.post<Record<string, unknown>>\(`\/admin\/operations\/\$\{entity\}\/\$\{id\}\/moderate`, payload\)/, fichier);
    }
  });

  it('T9 — Mobile : décision EN LIGNE uniquement (aucune mise en file hors ligne) ; statut APPROVED, jamais VERIFIED', () => {
    // Ni import de la file d'écritures hors ligne, ni appel à `ecrireOuMettreEnFile(`.
    assert.doesNotMatch(ecrans.mobile, /from '@\/services\/ecrituresHorsLigne'|ecrireOuMettreEnFile\s*[<(]/);
    assert.doesNotMatch(ecrans.mobile, /'VERIFIED'/);
    assert.match(ecrans.mobile, /statut === 'APPROVED' \? 'success'/);
  });

  it('T9 — anti double soumission : boutons inactifs pendant l’envoi, garde dans le gestionnaire', () => {
    for (const [plateforme, source] of Object.entries(ecrans)) {
      assert.match(source, /if \(decider\.isPending \|\| verifierMotif\(enAttenteDeConfirmation, motif\) !== null\) return;/, plateforme);
      assert.match(source, /disabled=\{decider\.isPending \|\| probleme !== null\}/, plateforme);
    }
  });
});
