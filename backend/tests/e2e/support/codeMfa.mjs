/**
 * R-04 — anti-rejeu TOTP : un même pas n'est accepté qu'une fois. Les recettes
 * qui enchaînent plusieurs saisies MFA demandent donc un code d'un pas
 * STRICTEMENT postérieur au dernier consommé, et attendent si ce pas n'est pas
 * encore dans la fenêtre (±1 pas de 30 s). Aucun contournement : le serveur
 * applique la règle normale.
 */
const PAS_MS = 30_000;
const attendre = (ms) => new Promise((r) => { setTimeout(r, ms); });
const charger = async () => (await import('../../../src/modules/auth/mfa.service.js')).currentCode;

/** Code du premier pas ≥ max(pas courant, `apres` + 1) ; attend que ce pas entre dans la fenêtre. */
const codeApres = async (secret, apres) => {
  const currentCode = await charger();
  for (;;) {
    const actuel = Math.floor(Date.now() / PAS_MS);
    const cible = Math.max(actuel, apres + 1);
    if (cible <= actuel + 1) return { pas: cible, code: currentCode(secret, new Date(cible * PAS_MS + 1_000)) };
    // eslint-disable-next-line no-await-in-loop
    await attendre((actuel + 1) * PAS_MS - Date.now() + 50);
  }
};

/** Variante lue en base : pas postérieur au dernier pas CONSOMMÉ (`mfa_secrets.last_used_at`). */
export const codeMfaSuivant = async (prisma, userId, secret) => {
  const record = await prisma.mfaSecret.findUnique({ where: { userId }, select: { lastUsedAt: true } });
  const dernier = record?.lastUsedAt ? Math.floor(record.lastUsedAt.getTime() / PAS_MS) : -Infinity;
  return (await codeApres(secret, dernier)).code;
};

/**
 * Variante sans base : chaque appel, pour un même secret, rend le code d'un pas
 * strictement postérieur au précédent code RENDU (suivi dans le processus de
 * test). À n'utiliser que si tous les codes du secret passent par cette fonction.
 */
const derniersRendus = new Map();
export const codeFrais = async (secret) => {
  const { pas, code } = await codeApres(secret, derniersRendus.get(secret) ?? -Infinity);
  derniersRendus.set(secret, pas);
  return code;
};
