/**
 * Audit M-H1 — import CSV de membres : contrat EXACT du backend
 * (`POST /cooperatives/:id/members/import`, backend/src/modules/cooperatives/
 * cooperatives.schema.js `importMembersSchema`) :
 *
 *   corps   : { csv: string (5 à 100 000 caractères), dryRun: boolean }
 *   réponse : { summary, results, message }  (ImportMembresResultat)
 *
 * L'écran Mobile envoyait `{ members: [...] }` → 422 systématique. Module PUR
 * (aucune dépendance React Native) : testé sous Node (tests/import-membres.test.mts).
 * Parité Web : apps/web/src/pages/organization/MemberImport.tsx.
 */

/** Plafond serveur (MAX_LIGNES_IMPORT, cooperatives.service.js). */
export const MAX_LIGNES_IMPORT = 500;
/** Taille maximale du champ `csv` (importMembersSchema). */
export const TAILLE_MAX_CSV = 100_000;

/** Même exemple que le Web : colonne `email` (ou `phone`) obligatoire, `consentscopes` facultative. */
export const EXEMPLE_CSV_IMPORT = `email,consentscopes
producteur@example.com,profile|plots
productrice@example.com,profile`;

export type ProblemeCsv = 'vide' | 'entete' | 'aucuneLigne' | 'tropDeLignes' | 'tropLong';

export interface CorpsImportMembres {
  csv: string;
  dryRun: boolean;
}

const lignesUtiles = (csv: string): string[] => csv.split(/\r?\n/).filter((ligne) => ligne.trim().length > 0);

/**
 * Contrôle local AVANT envoi, mêmes règles que le serveur : en-tête avec
 * `email` ou `phone`, au moins une ligne, au plus 500 lignes. `null` = conforme.
 */
export function verifierCsvImport(csv: string): ProblemeCsv | null {
  const texte = csv.trim();
  if (texte.length === 0) return 'vide';
  if (texte.length > TAILLE_MAX_CSV) return 'tropLong';
  const lignes = lignesUtiles(texte);
  const entetes = lignes[0].split(/[,;]/).map((entete) => entete.trim().toLowerCase());
  if (!entetes.includes('email') && !entetes.includes('phone')) return 'entete';
  if (lignes.length < 2) return 'aucuneLigne';
  if (lignes.length - 1 > MAX_LIGNES_IMPORT) return 'tropDeLignes';
  return null;
}

/** Corps de requête au contrat serveur : jamais `members`, toujours `csv` + `dryRun`. */
export function corpsImportMembres(csv: string, dryRun: boolean): CorpsImportMembres {
  return { csv: csv.trim(), dryRun };
}
