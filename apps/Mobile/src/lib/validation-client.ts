/**
 * Audit WM-F6 — validations client alignées sur le serveur.
 *
 * Miroir EXACT de :
 *  - backend/src/shared/httpsUrl.js (`estHttpsUrl`) : seul `https:` est accepté,
 *    avec un hôte réel et sans identifiants intégrés (refuse `javascript:`,
 *    `data:`, `http:`, `https://user:pass@…`) ;
 *  - backend/src/modules/plots/plots.schema.js : un anneau compte 4 à 2 000
 *    sommets et doit être fermé ; un polygone compte au plus 10 anneaux.
 *
 * Le serveur reste l'autorité (zero trust) : ce module évite seulement un
 * aller-retour 422 et donne un message clair avant l'envoi.
 * Fichier PUR, byte-identique Web ↔ Mobile (test de parité).
 */

export const MESSAGE_HTTPS_URL = 'Adresse https:// attendue';
export const MAX_SOMMETS_ANNEAU = 2000;
export const MAX_ANNEAUX_POLYGONE = 10;
const MIN_SOMMETS_ANNEAU = 4;

/** Vrai si `valeur` est une URL `https:` exploitable (même règle que le serveur). */
export function estHttpsUrl(valeur: unknown): boolean {
  if (typeof valeur !== 'string') return false;
  try {
    const url = new URL(valeur.trim());
    return url.protocol === 'https:' && Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

/**
 * Valeur d'un champ URL facultatif, nettoyée : chaîne vide acceptée, sinon
 * `https://` exigé — lève une `Error` lisible (« libellé : Adresse https:// attendue »).
 */
export function urlHttps(libelle: string, valeur: string | null | undefined): string {
  const texte = (valeur ?? '').trim();
  if (texte && !estHttpsUrl(texte)) throw new Error(`${libelle} : ${MESSAGE_HTTPS_URL}`);
  return texte;
}

/** Liste d'URL (ex. documents) : chaque entrée non vide doit être `https://`. */
export function urlsHttps(libelle: string, valeurs: readonly string[]): string[] {
  return valeurs.map((valeur) => urlHttps(libelle, valeur)).filter(Boolean);
}

const estPosition = (point: unknown): boolean =>
  Array.isArray(point) &&
  point.length >= 2 &&
  Number.isFinite(Number(point[0])) &&
  Number.isFinite(Number(point[1])) &&
  Math.abs(Number(point[0])) <= 180 &&
  Math.abs(Number(point[1])) <= 90;

/** Message d'erreur pour une géométrie GeoJSON refusée par le serveur, `null` si conforme. */
export function problemeGeometrie(geometrie: unknown): string | null {
  if (!geometrie || typeof geometrie !== 'object') return 'La géométrie doit être un objet GeoJSON.';
  const { type, coordinates } = geometrie as { type?: unknown; coordinates?: unknown };
  if (type === 'Point') return estPosition(coordinates) ? null : 'Point GeoJSON invalide (longitude, latitude).';
  if (type !== 'Polygon') return 'Seuls les types GeoJSON Point et Polygon sont acceptés.';
  if (!Array.isArray(coordinates) || coordinates.length === 0) return 'Le polygone doit contenir au moins un anneau.';
  if (coordinates.length > MAX_ANNEAUX_POLYGONE) return `Un polygone compte au plus ${MAX_ANNEAUX_POLYGONE} anneaux.`;
  for (const anneau of coordinates) {
    if (!Array.isArray(anneau) || anneau.length < MIN_SOMMETS_ANNEAU) return `Un anneau compte au moins ${MIN_SOMMETS_ANNEAU} sommets.`;
    if (anneau.length > MAX_SOMMETS_ANNEAU) return `Un anneau compte au plus ${MAX_SOMMETS_ANNEAU} sommets (${anneau.length} reçus).`;
    if (!anneau.every(estPosition)) return 'Coordonnées hors bornes (longitude ±180, latitude ±90).';
    const premier = anneau[0] as unknown[];
    const dernier = anneau[anneau.length - 1] as unknown[];
    if (Number(premier[0]) !== Number(dernier[0]) || Number(premier[1]) !== Number(dernier[1])) return 'Le polygone GeoJSON doit être fermé.';
  }
  return null;
}

/** Analyse le texte GeoJSON saisi et le valide ; lève une `Error` au message lisible. */
export function lireGeometrie(texte: string): unknown {
  let geometrie: unknown;
  try {
    geometrie = JSON.parse(texte);
  } catch {
    throw new Error('La géométrie doit être un GeoJSON valide.');
  }
  const probleme = problemeGeometrie(geometrie);
  if (probleme) throw new Error(probleme);
  return geometrie;
}
