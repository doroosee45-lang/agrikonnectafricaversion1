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
export const verifierCleParametres = ({ NODE_ENV, SETTINGS_SECRET_KEY } = {}) => {
  const erreurs = [];
  if (NODE_ENV === 'production' && !String(SETTINGS_SECRET_KEY ?? '').trim()) {
    erreurs.push('SETTINGS_SECRET_KEY est requise en production (chiffrement des paramètres secrets).');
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
