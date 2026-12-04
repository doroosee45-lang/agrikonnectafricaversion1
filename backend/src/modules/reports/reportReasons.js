/**
 * P-02 — motifs de signalement (P02-MOD-01, P02-MOD-03).
 *
 * Décisions appliquées :
 *  - R-3 / DC-B1 / D-6 : six motifs pour un MESSAGE, dont HARASSMENT ;
 *    HARASSMENT est accepté par le contrat partagé ;
 *  - QC-7 / AC-14 : FAKE_PROFILE réservé aux signalements de profil (USER) ;
 *  - D-5 : correspondances FERMÉES des anciens codes (formulaire AG-02) ;
 *  - Q-6 (option A) : normalisation insensible à la casse et aux accents ;
 *  - Q-7 (option A) : même normalisation pour la reprise historique ;
 *  - jamais de conversion arbitraire vers OTHER : une valeur non reconnue est
 *    refusée (422) par l'API, ou consignée en anomalie par la reprise ;
 *  - Q-8 (option C) : compatibilité maintenue sans retrait automatique ; la
 *    date de réévaluation reste à documenter (réserve O-11).
 */

/** Motifs de référence (R-3) proposés pour un message. */
export const MOTIFS_MESSAGE = Object.freeze([
  'SPAM',
  'HARASSMENT',
  'FRAUD',
  'INAPPROPRIATE_CONTENT',
  'FALSE_INFORMATION',
  'OTHER',
]);

/** Contrat partagé de `POST /reports` (D-6 : HARASSMENT y est accepté). */
export const MOTIFS_COMMUNS = Object.freeze([
  'FAKE_PROFILE',
  'FALSE_INFORMATION',
  'INAPPROPRIATE_CONTENT',
  'SPAM',
  'FRAUD',
  'HARASSMENT',
  'OTHER',
]);

/** QC-7 — sujets pour lesquels FAKE_PROFILE est admis. */
export const SUJETS_FAUX_PROFIL = Object.freeze(['USER']);

/**
 * D-5 — anciens codes du formulaire AG-02 (`composerMotif`) et correspondance
 * certaine. Liste fermée : aucun autre ancien code n'est reconnu.
 */
export const ANCIENS_CODES = Object.freeze({
  SPAM: 'SPAM',
  HARCELEMENT: 'HARASSMENT',
  FRAUDE: 'FRAUD',
  CONTENU: 'INAPPROPRIATE_CONTENT',
  AUTRE: 'OTHER',
});

/** Q-6 — majuscules, sans accents, espaces de bord retirés. */
export const normaliserCode = (valeur) =>
  String(valeur ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toUpperCase();

/** Format AG-02 : « [CODE] libellé — précision ». */
const FORMAT_AG02 = /^\s*\[([^\]\n]{1,40})\]/;

/**
 * Normalise le motif d'un signalement de MESSAGE.
 * Renvoie `{ ok: true, reason, legacy }` ou `{ ok: false, code }` :
 *  - `FAKE_PROFILE_NOT_ALLOWED` : FAKE_PROFILE pour un message (QC-7) ;
 *  - `UNKNOWN_REASON` : valeur impossible à normaliser (jamais OTHER par défaut).
 * `legacy` vaut vrai quand un ancien format a été converti (traçabilité Q-8).
 */
export const normaliserMotifMessage = (brut) => {
  const texte = String(brut ?? '');
  const direct = normaliserCode(texte);

  if (MOTIFS_MESSAGE.includes(direct)) return { ok: true, reason: direct, legacy: false };
  if (direct === 'FAKE_PROFILE') return { ok: false, code: 'FAKE_PROFILE_NOT_ALLOWED' };
  if (Object.hasOwn(ANCIENS_CODES, direct)) return { ok: true, reason: ANCIENS_CODES[direct], legacy: true };

  const ag02 = FORMAT_AG02.exec(texte);
  if (ag02) {
    const code = normaliserCode(ag02[1]);
    if (Object.hasOwn(ANCIENS_CODES, code)) return { ok: true, reason: ANCIENS_CODES[code], legacy: true };
    if (MOTIFS_MESSAGE.includes(code)) return { ok: true, reason: code, legacy: true };
    if (code === 'FAKE_PROFILE') return { ok: false, code: 'FAKE_PROFILE_NOT_ALLOWED' };
  }
  return { ok: false, code: 'UNKNOWN_REASON' };
};

/** QC-7 — FAKE_PROFILE n'est admis que pour un signalement de profil. */
export const motifAdmisPourSujet = (reason, subjectType) =>
  reason !== 'FAKE_PROFILE' || SUJETS_FAUX_PROFIL.includes(subjectType);
