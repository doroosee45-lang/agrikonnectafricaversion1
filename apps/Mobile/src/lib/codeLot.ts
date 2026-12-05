/**
 * Code de lot (récolte) du socle V1 — lecture côté Mobile.
 *
 * Forme produite par le serveur : `LOT-CD-2026-7K3M9Q2X`
 * (backend/src/shared/traceCodes.js : `lotCode`). Le format accepté en lecture
 * est celui du serveur (`isTraceCode`, restreint aux codes `LOT-`), pour ne pas
 * refuser un code de repli attribué par la base.
 *
 * Aucune consultation publique de lot n'existe dans le Core API V1 (la route
 * `/public/lots` a été retirée du périmètre — test périmètre V1, audit WM-F7) :
 * ce module ne fait que normaliser et valider la saisie.
 */
export const EXEMPLE_CODE_LOT = 'LOT-CD-2026-7K3M9Q2X';

/** Normalise la saisie : espaces retirés, majuscules. */
export const normaliserCodeLot = (saisie: string) => saisie.replace(/\s+/g, '').toUpperCase();

/** Le code (normalisé) a-t-il la forme d'un code de lot ? */
export const estCodeLot = (code: string) => /^LOT-[A-Z0-9-]{6,40}$/.test(code);
