/**
 * P02-MOD-04 — cycle de vie d'un signalement de MESSAGE (V3.11 § 4.6).
 *
 * Décisions : R-6 / D-3 (ESCALATED), D-3.1 (retour d'escalade par ADMIN ou
 * SUPER_ADMIN, justifié), D-3.2 (transmission justifiée), Q-3 (transmission
 * depuis REVIEWING seulement), Q-4 (les trois rôles transmettent), Q-5 (reprise
 * par les trois rôles après retour), QC-5 (passage obligatoire par REVIEWING),
 * QC-6 (justification d'au moins 10 caractères), DN-7 (réaffectation tracée),
 * DN-11 (justification dans AuditLog, sans colonne).
 *
 * Le cycle des signalements d'autres sujets (FARM, PLOT, PRODUCTION, USER,
 * COOPERATIVE) est INCHANGÉ (DC-B8 : « nouveau cycle pour MESSAGE seulement »).
 *
 * Règles PURES (sans base), testées unitairement.
 */
export const ROLES_CLOTURE_ESCALADE = Object.freeze(['ADMIN', 'SUPER_ADMIN']);
export const JUSTIFICATION_MIN = 10;
export const DECISION_MIN = 3;
export const STATUTS_CLOS = Object.freeze(['RESOLVED', 'REJECTED']);

/**
 * Table des transitions du cycle MESSAGE.
 *  - `roles` : null = tout rôle titulaire de `reports.review` ;
 *  - `exige` : 'decision' ou 'justification' ;
 *  - `moderateur` : 'acteur' (moderatorId = celui qui agit) ou 'conserve'.
 */
const TRANSITIONS_MESSAGE = Object.freeze({
  'OPEN>REVIEWING': { roles: null, exige: null, moderateur: 'acteur' },
  'REVIEWING>REVIEWING': { roles: null, exige: null, moderateur: 'acteur', reaffectation: true },
  'REVIEWING>RESOLVED': { roles: null, exige: 'decision', moderateur: 'acteur' },
  'REVIEWING>REJECTED': { roles: null, exige: 'decision', moderateur: 'acteur' },
  'REVIEWING>ESCALATED': { roles: null, exige: 'justification', moderateur: 'conserve' },
  'ESCALATED>REVIEWING': { roles: ROLES_CLOTURE_ESCALADE, exige: 'justification', moderateur: 'conserve' },
  'ESCALATED>RESOLVED': { roles: ROLES_CLOTURE_ESCALADE, exige: 'decision', moderateur: 'acteur' },
  'ESCALATED>REJECTED': { roles: ROLES_CLOTURE_ESCALADE, exige: 'decision', moderateur: 'acteur' },
});

const longueur = (texte) => String(texte ?? '').trim().length;

/**
 * Évalue une transition demandée pour un signalement de MESSAGE.
 * Renvoie `{ ok: true, regle }` ou `{ ok: false, statut, code }` :
 *  - 409 `TRANSITION_NOT_ALLOWED` : toute autre transition (§ 4.6) ;
 *  - 403 `ROLE_NOT_ALLOWED` : transition réservée à ADMIN ou SUPER_ADMIN ;
 *  - 422 `DECISION_REQUIRED` / `JUSTIFICATION_REQUIRED` : condition non remplie.
 */
export const evaluerTransitionMessage = ({ de, vers, roles = [], decision, justification }) => {
  const regle = TRANSITIONS_MESSAGE[`${de}>${vers}`];
  if (!regle) return { ok: false, statut: 409, code: 'TRANSITION_NOT_ALLOWED' };
  if (regle.roles && !roles.some((r) => regle.roles.includes(r))) {
    return { ok: false, statut: 403, code: 'ROLE_NOT_ALLOWED' };
  }
  if (regle.exige === 'decision' && longueur(decision) < DECISION_MIN) {
    return { ok: false, statut: 422, code: 'DECISION_REQUIRED' };
  }
  if (regle.exige === 'justification' && longueur(justification) < JUSTIFICATION_MIN) {
    return { ok: false, statut: 422, code: 'JUSTIFICATION_REQUIRED' };
  }
  return { ok: true, regle };
};

/** Liste des transitions (preuve de couverture des tests). */
export const transitionsMessage = () => Object.keys(TRANSITIONS_MESSAGE);
