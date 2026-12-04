/**
 * Signalement d'un message et archivage d'une discussion — règles partagées
 * Web / Mobile (copie identique : apps/Mobile/src/features/messaging/moderation.ts,
 * parité vérifiée par les tests des deux applications).
 *
 * Elles reprennent SANS les modifier les règles du serveur :
 *  - `POST /messaging/messages/:id/report` (permission `messages.write`) :
 *    motif obligatoire de 5 à 500 caractères ; seul un participant de la
 *    conversation peut signaler (sinon 404) ;
 *  - `POST /messaging/conversations/:id/archive` (permission `messages.write`) :
 *    la discussion passe à `ARCHIVED` pour TOUS les participants, aucun message
 *    ne peut plus y être envoyé (409), et aucune route ne la rouvre ;
 *  - `BLOCKED` : posé par la modération (`messages.moderate`), même effet.
 */

export const MOTIF_MIN = 5;
export const MOTIF_MAX = 500;

export type CodeMotif = 'SPAM' | 'HARCELEMENT' | 'FRAUDE' | 'CONTENU' | 'AUTRE';

export const MOTIFS_SIGNALEMENT: ReadonlyArray<{ code: CodeMotif; fr: string; en: string }> = [
  { code: 'SPAM', fr: 'Spam ou publicité', en: 'Spam or advertising' },
  { code: 'HARCELEMENT', fr: 'Harcèlement ou propos injurieux', en: 'Harassment or abuse' },
  { code: 'FRAUDE', fr: 'Fraude ou arnaque', en: 'Fraud or scam' },
  { code: 'CONTENU', fr: 'Contenu inapproprié', en: 'Inappropriate content' },
  { code: 'AUTRE', fr: 'Autre motif', en: 'Other reason' },
];

/**
 * Motif transmis au serveur : code stable entre crochets (tri par la
 * modération), libellé français, précision facultative — sauf pour « Autre »,
 * où la précision est le motif lui-même. `null` si le motif serait refusé.
 */
export function composerMotif(code: CodeMotif, precision = ''): string | null {
  const motif = MOTIFS_SIGNALEMENT.find((m) => m.code === code);
  if (!motif) return null;
  const detail = precision.trim().replace(/\s+/g, ' ');
  if (code === 'AUTRE' && detail.length < MOTIF_MIN) return null;
  const texte = detail ? `[${code}] ${motif.fr} — ${detail}` : `[${code}] ${motif.fr}`;
  return texte.length > MOTIF_MAX ? texte.slice(0, MOTIF_MAX) : texte;
}

/** On ne signale que le message d'un autre, déjà connu du serveur. */
export function peutSignaler(message: { senderId?: string | null; serverId?: string | null }, moi: string | null | undefined): boolean {
  return Boolean(message.serverId) && Boolean(moi) && message.senderId !== moi;
}

/** Seule une discussion ouverte accepte de nouveaux messages. */
export const discussionOuverte = (status: string | null | undefined): boolean => !status || status === 'OPEN';

/** Libellé de l'état d'une discussion fermée (bannière à la place de la saisie). */
export function libelleDiscussionFermee(status: string | null | undefined, fr: boolean): string | null {
  if (discussionOuverte(status)) return null;
  if (status === 'BLOCKED') {
    return fr
      ? 'Discussion bloquée par la modération : plus aucun message ne peut y être envoyé.'
      : 'Conversation blocked by moderation: no more messages can be sent.';
  }
  return fr
    ? 'Discussion archivée : plus aucun message ne peut y être envoyé.'
    : 'Conversation archived: no more messages can be sent.';
}
