/**
 * Exigences CDC couvertes : SEC-01.
 *
 * Chaque identifiant renvoie à la règle appliquée dans ce fichier ; la preuve
 * exécutable correspondante est référencée dans `tests/` (voir docs/TRACEABILITY.md).
 */
import { createHash } from 'node:crypto';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { MagasinPartageAvecRepli } from './rateLimitStore.js';

const QUINZE_MINUTES = 15 * 60 * 1000;

/**
 * Audit M-11 — limiteurs sensibles adossés à un magasin partagé (PostgreSQL)
 * quand `env.rateLimitStore === 'postgres'` (défaut en production). En cas de
 * panne de la base, repli AUTOMATIQUE sur un magasin mémoire (fail-safe) :
 * la protection anti-bruteforce n'est jamais désactivée. `passOnStoreError`
 * reste à `false` : même une erreur imprévue du repli bloque la requête (500)
 * plutôt que de la laisser passer sans limite.
 */
const magasinPartage = (prefixe) =>
  env.rateLimitStore === 'postgres'
    ? { store: new MagasinPartageAvecRepli(prefixe), passOnStoreError: false }
    : {};

/** Empreinte courte : aucune valeur sensible (identifiant, jeton) n'est conservée en clair dans les compteurs. */
const empreinte = (valeur) => createHash('sha256').update(String(valeur)).digest('hex').slice(0, 24);

/**
 * Identifiant visé par une requête d'authentification publique, normalisé.
 * Connexion : `identifier` (e-mail ou téléphone) ; inscription, renvoi, oubli :
 * `email` ; vérification d'e-mail, réinitialisation : `tokenHash`.
 */
export const identifiantVise = (req) => {
  const corps = req.body ?? {};
  const brut = corps.identifier ?? corps.email ?? corps.phone ?? corps.tokenHash ?? '';
  return String(brut).trim().toLowerCase();
};

/**
 * Audit E1 — clé de comptage « IP + identifiant visé ».
 *
 * Avant : un seul compteur par IP pour toutes les routes d'authentification
 * (10 / 15 min en production). Derrière une IP partagée (NAT d'opérateur
 * mobile, connexion d'une coopérative), quelques personnes suffisaient à
 * bloquer tout le monde. Désormais chaque couple (IP, compte visé) a son
 * propre compteur : la recherche de mot de passe sur un compte reste limitée,
 * sans pénaliser les autres personnes derrière la même IP.
 */
export const cleIpEtIdentifiant = (req) => `${req.ip}|${empreinte(identifiantVise(req))}`;

/**
 * Clé « utilisateur authentifié » (codes MFA/OTP) : à monter APRÈS
 * `authenticate`. Sans utilisateur (montage incorrect ou test isolé), repli
 * sur l'IP : le limiteur reste actif.
 */
export const cleUtilisateur = (req) => (req.user?.id ? `user:${req.user.id}` : `ip:${req.ip}`);

/**
 * Corps d'erreur des limiteurs.
 *
 * `code` est exposé **au niveau racine**, comme le fait désormais
 * `errorHandler.js` : sans cela, une erreur de débit serait la seule du contrat
 * à ne porter son code que dans `errors[0].code`, et un client devrait connaître
 * deux emplacements. Le `code` dans `errors` est conservé — ajout, pas
 * remplacement.
 */
const errorBody = (code, message) => ({
  success: false,
  code,
  message,
  errors: [{ field: null, code }],
});

/**
 * Limite globale sur l'API (SEC-01), par IP.
 *
 * D3 (arbitrage du 2026-12-02) : 1 000 requêtes / 15 min en production (au lieu
 * de 300), pour ne pas bloquer en 429 les utilisateurs derrière un NAT partagé
 * (coopératives, opérateurs mobiles), en attendant un stockage partagé (Redis).
 */
export const LIMITE_GLOBALE_PRODUCTION = 1_000;
export const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.isProd ? LIMITE_GLOBALE_PRODUCTION : 10_000,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: errorBody('RATE_LIMITED', 'Trop de requêtes, réessaie plus tard'),
});

/**
 * Limite stricte de vérification de code (MFA TOTP, OTP téléphone) : 10 essais
 * par 15 min **par compte** (Audit M-02). À monter après `authenticate`.
 */
export const authLimiter = rateLimit({
  ...magasinPartage('authLimiter'),
  windowMs: QUINZE_MINUTES,
  limit: env.isProd ? 10 : 1_000,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: cleUtilisateur,
  message: errorBody('AUTH_RATE_LIMITED', 'Trop de tentatives, réessaie dans quelques minutes'),
});

/**
 * Audit E1 — routes publiques d'authentification (connexion, inscription,
 * vérification d'e-mail, renvoi, mot de passe oublié, réinitialisation) :
 * 10 tentatives par 15 min par couple (IP, compte visé).
 */
export const authIdentifiantLimiter = rateLimit({
  ...magasinPartage('authIdentifiantLimiter'),
  windowMs: QUINZE_MINUTES,
  limit: env.isProd ? 10 : 1_000,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: cleIpEtIdentifiant,
  message: errorBody('AUTH_RATE_LIMITED', 'Trop de tentatives, réessaie dans quelques minutes'),
});

/**
 * Audit E1 — plafond large par IP sur ces mêmes routes publiques : freine le
 * bourrage d'identifiants (une IP qui essaie de nombreux comptes) sans bloquer
 * une coopérative ou un réseau mobile partagé en usage normal.
 */
export const authIpLimiter = rateLimit({
  ...magasinPartage('authIpLimiter'),
  windowMs: QUINZE_MINUTES,
  limit: env.isProd ? 100 : 10_000,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: errorBody('AUTH_RATE_LIMITED', 'Trop de tentatives depuis ce réseau, réessaie dans quelques minutes'),
});

/**
 * Audit E1 — renouvellement de session (`/auth/refresh`), appelé
 * automatiquement par le Web et le Mobile : compteur distinct de la connexion,
 * par IP, dimensionné pour un réseau partagé. Le jeton de renouvellement est
 * lui-même vérifié par Supabase.
 */
export const refreshLimiter = rateLimit({
  windowMs: QUINZE_MINUTES,
  limit: env.isProd ? 200 : 10_000,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: errorBody('AUTH_RATE_LIMITED', 'Trop de renouvellements de session, réessaie dans quelques minutes'),
});

/** Limite pour les écritures lourdes (uploads, imports). */
export const writeLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: env.isProd ? 30 : 1_000,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: errorBody('WRITE_RATE_LIMITED', 'Trop d\'écritures, réessaie dans une minute'),
});

/**
 * Limite dédiée aux routes publiques non authentifiées (ex. fiche publique
 * d'un lot via QR code) : plus stricte, par IP.
 */
export const publicRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.isProd ? 60 : 2_000,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: errorBody('PUBLIC_RATE_LIMITED', 'Trop de consultations, réessaie plus tard'),
});

/**
 * M-06 — formulaire de contact public (sans compte) : un visiteur ne peut pas
 * inonder les producteurs de messages. Deux plafonds complémentaires :
 * - par IP : quelques messages par heure ;
 * - par ferme ciblée : protège un producteur même si l'émetteur change d'IP.
 */
export const contactLimiter = rateLimit({
  ...magasinPartage('contactLimiter'),
  windowMs: 60 * 60 * 1000,
  limit: env.isProd ? 5 : 1_000,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: errorBody('CONTACT_RATE_LIMITED', 'Trop de messages envoyés, réessaie dans une heure'),
});

/**
 * Contact direct AgriKonnect Africa (`POST /public/contact`, sans compte).
 * Deux plafonds complémentaires, réglables par l'environnement :
 * - par IP : un poste ne peut pas inonder la boîte de l'équipe ;
 * - par adresse e-mail déclarée (empreinte, jamais en clair) : protège même si
 *   l'émetteur change d'IP. Placé APRÈS la validation Zod (e-mail normalisé).
 */
export const siteContactLimiter = rateLimit({
  ...magasinPartage('siteContactLimiter'),
  windowMs: 60 * 60 * 1000,
  limit: () => env.PUBLIC_CONTACT_MAX_PER_IP_PER_HOUR ?? (env.isProd ? 5 : 1_000),
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: errorBody('CONTACT_RATE_LIMITED', 'Trop de messages envoyés, réessaie dans une heure'),
});

export const siteContactPerEmailLimiter = rateLimit({
  ...magasinPartage('siteContactPerEmailLimiter'),
  windowMs: 60 * 60 * 1000,
  limit: () => env.PUBLIC_CONTACT_MAX_PER_EMAIL_PER_HOUR ?? (env.isProd ? 3 : 1_000),
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => `contact-email:${empreinte(String(req.body?.email ?? '').trim().toLowerCase())}`,
  message: errorBody('CONTACT_RATE_LIMITED', 'Trop de messages envoyés depuis cette adresse, réessaie dans une heure'),
});

export const contactPerFarmLimiter = rateLimit({
  ...magasinPartage('contactPerFarmLimiter'),
  windowMs: 60 * 60 * 1000,
  limit: env.isProd ? 20 : 1_000,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => `farm:${String(req.params?.slug ?? '').toLowerCase()}`,
  message: errorBody('CONTACT_RATE_LIMITED', 'Ce producteur a reçu trop de messages, réessaie plus tard'),
});

/**
 * Audit H-01 — import CSV de membres d'une coopérative : chaque ligne vise un
 * compte, l'endpoint ne doit pas servir à sonder la base. Compteur PAR
 * UTILISATEUR (monter après `authenticate`), indépendant de l'IP.
 */
export const importMembersLimiter = rateLimit({
  ...magasinPartage('importMembersLimiter'),
  windowMs: 60 * 60 * 1000,
  limit: env.isProd ? 10 : 1_000,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => `coop-import:${cleUtilisateur(req)}`,
  message: errorBody('IMPORT_RATE_LIMITED', 'Trop d\'imports de membres, réessaie dans une heure'),
});
