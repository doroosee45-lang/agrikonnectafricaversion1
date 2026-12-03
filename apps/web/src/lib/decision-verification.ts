/**
 * Levée du bloquant R1 (VER-03) — décision administrative sur une demande de
 * vérification : règles PARTAGÉES par le Web et le Mobile.
 *
 * Fichier PUR et byte-identique : apps/web/src/lib/decision-verification.ts
 * ↔ apps/Mobile/src/lib/decision-verification.ts (contrôlé par
 * apps/Mobile/tests/decision-verification.test.mts).
 *
 * Contrat backend EXISTANT, non modifié (cadrage CADRAGE_VER03, décision D-R1-1) :
 *   - file    : GET  /admin/verifications                       (verifications.review)
 *               réponse `{ data: Verification[], meta: { page, limit, total, totalPages } }`
 *               — le tableau est DIRECTEMENT dans `data` (jamais `data.items`) ;
 *   - décision: POST /admin/operations/verification/:id/moderate (verifications.review — K-7)
 *               corps `{ decision: 'approve' | 'reject', reason: 3..200 }`
 *               → délègue à verification.service#review (PENDING seulement,
 *               instruction par un tiers, audit transactionnel, e-mail) et
 *               ajoute une notification in-app au demandeur.
 * `suspend` est refusé (400) pour les vérifications : il n'est jamais proposé.
 * Le serveur reste l'autorité : ces règles évitent seulement un aller-retour.
 */

export type DecisionVerification = 'approve' | 'reject';
export type Langue = 'fr' | 'en';
type Texte = { fr: string; en: string };

/** Entité de la route `operations` (ENTITES_MODERABLES = ['verification']). */
export const ENTITE_VERIFICATION = 'verification';
/**
 * Permission exigée par la route de décision (admin.operations.routes.js).
 * Audit K-7 (Lot C) : `verifications.review`, la même que la file et que la route
 * PATCH dépréciée — une seule permission pour une même décision (DM-3 : ADMIN, SUPER_ADMIN).
 */
export const PERMISSION_DECISION = 'verifications.review';
/** Seules décisions proposées (aucune suspension). */
export const DECISIONS: readonly DecisionVerification[] = ['approve', 'reject'];
/** Statuts acceptés par le filtre de file (listVerificationsSchema). */
export const STATUTS_FILE = ['PENDING', 'APPROVED', 'REJECTED'] as const;
export type StatutFile = (typeof STATUTS_FILE)[number];

/**
 * Motif : `moderateSchema` impose 3 à 200 caractères pour toute décision ;
 * le module VER impose en plus 5 caractères au refus (verification.schema.js).
 */
export const MOTIF_MIN: Readonly<Record<DecisionVerification, number>> = { approve: 3, reject: 5 };
export const MOTIF_MAX = 200;

export type ProblemeMotif = 'vide' | 'tropCourt' | 'tropLong';

export function verifierMotif(decision: DecisionVerification, motif: string): ProblemeMotif | null {
  const texte = motif.trim();
  if (texte.length === 0) return 'vide';
  if (texte.length < MOTIF_MIN[decision]) return 'tropCourt';
  if (texte.length > MOTIF_MAX) return 'tropLong';
  return null;
}

/** Corps EXACT de `POST /admin/operations/verification/:id/moderate`. */
export function corpsDecision(decision: DecisionVerification, motif: string): { decision: DecisionVerification; reason: string } {
  return { decision, reason: motif.trim() };
}

/** Une action n'est proposée que sur une demande PENDING, à un compte doté de `verifications.review` (K-7). */
export function peutDecider(statut: string | null | undefined, permissions: readonly string[]): boolean {
  return statut === 'PENDING' && (permissions.includes(PERMISSION_DECISION) || permissions.includes('*'));
}

/** File renvoyée par `GET /admin/verifications` : le tableau est `data` lui-même. */
export function lireFileVerifications<T>(data: unknown): T[] {
  return Array.isArray(data) ? (data as T[]) : [];
}

/** Noms des pièces jointes (métadonnées seulement : aucune route V1 ne délivre le fichier — RK1). */
export function nomsPieces(documents: unknown): string[] {
  if (!Array.isArray(documents)) return [];
  return documents
    .map((lien) => (lien as { document?: { name?: unknown } } | null)?.document?.name)
    .filter((nom): nom is string => typeof nom === 'string' && nom.length > 0);
}

/**
 * Le serveur renvoie `notified: true` quand un destinataire a été identifié et
 * la notification in-app émise ; ce n'est PAS une preuve de remise (un échec
 * d'envoi est journalisé côté serveur sans annuler la décision).
 */
export function notificationAdressee(resultat: unknown): boolean {
  return Boolean((resultat as { notified?: unknown } | null)?.notified === true);
}

/** Après 404 (demande disparue) ou 409 (déjà traitée), la file est relue. */
export function doitRafraichirFile(statut: number): boolean {
  return statut === 404 || statut === 409;
}

/**
 * Clés React Query à invalider après une décision : la file elle-même et les
 * compteurs « à vérifier » des tableaux de bord admin (Web et Mobile).
 */
export const CLES_A_INVALIDER: ReadonlyArray<readonly string[]> = [
  ['verifications'],
  ['admin', 'dashboard'],
  ['admin', 'horizon', 'verifications'],
  ['admin', 'executive-dashboard'],
];

export const langueDe = (locale: string | null | undefined): Langue => (locale === 'en' ? 'en' : 'fr');
export const texte = (t: Texte, langue: Langue): string => t[langue];

/** Libellés fonctionnels : identiques sur les deux plateformes. */
export const TEXTES = {
  titre: { fr: 'Vérifications', en: 'Verifications' },
  sousTitre: { fr: 'Demandes de vérification à instruire', en: 'Verification requests to review' },
  avertissement: {
    fr: 'Chaque décision est motivée, auditée et notifiée au demandeur. Une organisation ne peut pas statuer sur sa propre demande.',
    en: 'Every decision is justified, audited and notified to the requester. An organization cannot rule on its own request.',
  },
  filtre: { fr: 'Statut', en: 'Status' },
  PENDING: { fr: 'En attente', en: 'Pending' },
  APPROVED: { fr: 'Approuvées', en: 'Approved' },
  REJECTED: { fr: 'Refusées', en: 'Rejected' },
  fileVide: { fr: 'Aucune demande pour ce statut.', en: 'No request with this status.' },
  total: { fr: 'Demandes', en: 'Requests' },
  niveau: { fr: 'Niveau', en: 'Level' },
  organisation: { fr: 'Organisation', en: 'Organization' },
  deposeeLe: { fr: 'Déposée le', en: 'Submitted on' },
  pieces: { fr: 'Pièces jointes', en: 'Attachments' },
  aucunePiece: { fr: 'Aucune pièce jointe', en: 'No attachment' },
  motifEnregistre: { fr: 'Motif', en: 'Reason' },
  motif: { fr: 'Motif de la décision (obligatoire)', en: 'Reason for the decision (required)' },
  approuver: { fr: 'Approuver', en: 'Approve' },
  refuser: { fr: 'Refuser', en: 'Reject' },
  confirmerApprobation: { fr: 'Confirmer l’approbation de cette demande ?', en: 'Confirm approving this request?' },
  confirmerRefus: { fr: 'Confirmer le refus de cette demande ?', en: 'Confirm rejecting this request?' },
  confirmer: { fr: 'Confirmer', en: 'Confirm' },
  annuler: { fr: 'Annuler', en: 'Cancel' },
  enregistreeNotifiee: {
    fr: 'Décision enregistrée. Une notification a été adressée au demandeur.',
    en: 'Decision recorded. A notification was sent to the requester.',
  },
  enregistreeSansDestinataire: {
    fr: 'Décision enregistrée. Aucun destinataire de notification n’a été identifié.',
    en: 'Decision recorded. No notification recipient was identified.',
  },
  enLigneSeulement: { fr: 'Décision possible en ligne uniquement.', en: 'Decisions can only be made online.' },
} as const satisfies Record<string, Texte>;

export const MESSAGES_MOTIF: Readonly<Record<ProblemeMotif, Texte>> = {
  vide: { fr: 'Le motif est obligatoire.', en: 'A reason is required.' },
  tropCourt: {
    fr: 'Motif trop court : 3 caractères au moins pour approuver, 5 pour refuser.',
    en: 'Reason too short: at least 3 characters to approve, 5 to reject.',
  },
  tropLong: { fr: `Motif trop long : ${MOTIF_MAX} caractères au plus.`, en: `Reason too long: at most ${MOTIF_MAX} characters.` },
};

const ERREURS: Readonly<Record<'reseau' | 'interdit' | 'introuvable' | 'dejaTraitee' | 'invalide' | 'inconnue', Texte>> = {
  reseau: { fr: 'Connexion impossible : la décision n’a pas été envoyée.', en: 'No connection: the decision was not sent.' },
  interdit: { fr: 'Action non autorisée pour ce compte.', en: 'This account is not allowed to perform this action.' },
  introuvable: { fr: 'Demande introuvable : la file a été actualisée.', en: 'Request not found: the queue was refreshed.' },
  dejaTraitee: { fr: 'Cette demande a déjà été traitée : la file a été actualisée.', en: 'This request has already been processed: the queue was refreshed.' },
  invalide: { fr: 'Décision refusée par le serveur : vérifiez le motif.', en: 'Decision refused by the server: check the reason.' },
  inconnue: { fr: 'La décision n’a pas pu être enregistrée.', en: 'The decision could not be recorded.' },
};

/**
 * Message affiché pour une erreur de décision. Le texte du serveur est conservé
 * quand il précise la cause (403 instruction par un tiers, 400/422 motif).
 */
export function messageErreurDecision(statut: number, messageServeur: string | null | undefined, langue: Langue): string {
  const serveur = (messageServeur ?? '').trim();
  if (statut === 0) return ERREURS.reseau[langue];
  if (statut === 404) return ERREURS.introuvable[langue];
  if (statut === 409) return ERREURS.dejaTraitee[langue];
  if (statut === 403) return serveur || ERREURS.interdit[langue];
  if (statut === 400 || statut === 422) return serveur || ERREURS.invalide[langue];
  return serveur || ERREURS.inconnue[langue];
}
