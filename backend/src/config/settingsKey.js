/**
 * D13-F2 (arbitrage du 2026-12-02) — clé de chiffrement des paramètres secrets.
 *
 * En production, `SETTINGS_SECRET_KEY` est OBLIGATOIRE : le repli sur
 * `SUPABASE_SERVICE_ROLE_KEY` liait le chiffrement des paramètres à la clé de
 * service (une rotation de celle-ci rendait les secrets illisibles).
 * Hors production, le repli reste permis pour le développement local.
 *
 * ATTENTION au premier déploiement : des secrets déjà chiffrés avec la clé de
 * service ne seront lisibles que si `SETTINGS_SECRET_KEY` reçoit cette même
 * valeur — sinon ils doivent être ressaisis.
 *
 * Fonctions pures : aucune valeur de secret n'apparaît dans les messages.
 */
/** Audit F-03 — longueur minimale d'une clé de chiffrement en production. */
export const LONGUEUR_MIN_CLE = 32;

export const verifierCleParametres = ({ NODE_ENV, SETTINGS_SECRET_KEY } = {}) => {
  const erreurs = [];
  const cle = String(SETTINGS_SECRET_KEY ?? '').trim();
  if (NODE_ENV === 'production' && !cle) {
    erreurs.push('SETTINGS_SECRET_KEY est requise en production (chiffrement des paramètres secrets).');
  } else if (NODE_ENV === 'production' && cle.length < LONGUEUR_MIN_CLE) {
    erreurs.push(`SETTINGS_SECRET_KEY doit compter au moins ${LONGUEUR_MIN_CLE} caractères en production.`);
  }
  return { erreurs };
};

/**
 * Audit F-01 / F-03 — contrôles de démarrage en production (fonction pure).
 * - `MFA_ENCRYPTION_KEY` obligatoire et d'au moins 32 caractères : sans elle,
 *   la MFA échouait seulement à l'usage (500), pas au démarrage ;
 * - `CORS_ORIGIN` ne peut pas contenir `*` : avec `credentials: true`,
 *   toute origine pourrait appeler l'API au nom d'un utilisateur connecté.
 * Les messages citent les variables, jamais leurs valeurs.
 */
export const verifierSecuriteProduction = ({ NODE_ENV, MFA_ENCRYPTION_KEY, CORS_ORIGIN } = {}) => {
  const erreurs = [];
  if (NODE_ENV !== 'production') return { erreurs };
  const cleMfa = String(MFA_ENCRYPTION_KEY ?? '').trim();
  if (!cleMfa) {
    erreurs.push('MFA_ENCRYPTION_KEY est requise en production (chiffrement des secrets TOTP).');
  } else if (cleMfa.length < LONGUEUR_MIN_CLE) {
    erreurs.push(`MFA_ENCRYPTION_KEY doit compter au moins ${LONGUEUR_MIN_CLE} caractères en production.`);
  }
  const origines = String(CORS_ORIGIN ?? '').split(',').map((o) => o.trim());
  if (origines.includes('*')) {
    erreurs.push('CORS_ORIGIN ne peut pas contenir « * » en production : liste les origines https autorisées.');
  }
  return { erreurs };
};

/** Matière de la clé : dédiée, ou repli sur la clé de service hors production uniquement. */
export const materiauCleParametres = ({ NODE_ENV, SETTINGS_SECRET_KEY, SUPABASE_SERVICE_ROLE_KEY } = {}) => {
  const dediee = String(SETTINGS_SECRET_KEY ?? '').trim();
  if (dediee) return dediee;
  if (NODE_ENV === 'production') return null;
  return SUPABASE_SERVICE_ROLE_KEY || null;
};
