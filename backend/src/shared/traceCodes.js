/**
 * Codes traçables du socle V1 (architecture 3 blocs).
 *
 * Une parcelle et une récolte reçoivent, en plus de leur identifiant technique
 * (ULID), un code lisible, unique et imprimable en QR :
 *   - parcelle : `PLT-CD-7K3M9Q2X`
 *   - récolte  : `LOT-CD-2026-7K3M9Q2X`
 *
 * Ce code est la clé partagée avec la Marketplace (V2), les contrats à terme
 * (V5) et la traçabilité certifiée (V9) : il ne change jamais après création.
 * L'alphabet Crockford exclut I, L, O et U pour éviter les erreurs de lecture
 * sur le terrain. Si une autre voie d'insertion omet le code, la base en
 * attribue un par défaut (voir la migration `socle_v1_consolidation`).
 */
import { randomInt } from 'node:crypto';

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

const randomPart = (length = 8) => {
  let out = '';
  for (let i = 0; i < length; i += 1) out += ALPHABET[randomInt(ALPHABET.length)];
  return out;
};

const countryPart = (countryCode) =>
  /^[A-Za-z]{2}$/.test(String(countryCode ?? '')) ? String(countryCode).toUpperCase() : 'XX';

export const plotCode = (countryCode) => `PLT-${countryPart(countryCode)}-${randomPart()}`;

export const lotCode = (countryCode, harvestedAt = new Date()) => {
  const year = new Date(harvestedAt).getUTCFullYear();
  return `LOT-${countryPart(countryCode)}-${Number.isFinite(year) ? year : new Date().getUTCFullYear()}-${randomPart()}`;
};

/** Format accepté en lecture (codes serveur et codes de repli SQL). */
export const isTraceCode = (value) =>
  typeof value === 'string' && /^(PLT|LOT)-[A-Z0-9-]{6,40}$/.test(value);
