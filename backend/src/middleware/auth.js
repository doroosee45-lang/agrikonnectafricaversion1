/**
 * Exigences CDC couvertes : SEC-02.
 *
 * Chaque identifiant renvoie à la règle appliquée dans ce fichier ; la preuve
 * exécutable correspondante est référencée dans `tests/` (voir docs/TRACEABILITY.md).
 */
import { supabase } from '../config/supabase.js';
import { prisma } from '../config/prisma.js';
import { ApiError } from '../shared/errors/ApiError.js';

const extractToken = (req) => {
  const header = req.headers.authorization ?? '';
  if (!header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
};

/** Seul statut de profil qui ouvre une session (valeurs écrites par le code : ACTIVE, SUSPENDED, DELETED, RECOVERY_PENDING). */
export const STATUT_SESSION_AUTORISEE = 'ACTIVE';

/**
 * D5 — règle UNIQUE d'accès d'un profil applicatif, partagée par le
 * middleware, la connexion, le renouvellement de session (`/auth/refresh`) et
 * la synchronisation. Renvoie l'erreur à lever, ou `null` si l'accès est permis.
 *  - profil absent → 403 `profileSyncRequired` ;
 *  - `RECOVERY_PENDING` → 403 `recoveryPending` (récupération à résoudre, TX-1) ;
 *  - tout autre statut que `ACTIVE`, ou profil supprimé (`deletedAt`) → 403,
 *    même message pour SUSPENDED et DELETED (aucun détail de statut divulgué).
 */
export const refusAccesProfil = (profile) => {
  if (!profile) {
    return ApiError.forbidden('Profil applicatif absent : la récupération du compte doit être résolue avant tout accès.', {
      profileSyncRequired: true,
    });
  }
  if (profile.status === 'RECOVERY_PENDING') {
    // TX-1 : compte orphelin recréé sans rôle d'origine fiable (auth.service.js).
    return ApiError.forbidden(
      'Compte en cours de récupération : son type de compte doit être confirmé. Contacte le support.',
      { recoveryPending: true },
    );
  }
  if (profile.status !== STATUT_SESSION_AUTORISEE || profile.deletedAt) {
    return ApiError.forbidden('Compte suspendu. Contacte le support.');
  }
  return null;
};

/**
 * Charge l'utilisateur depuis un token Supabase, puis complète avec
 * son profil applicatif et ses appartenances (rôles par organisation).
 */
const resolveUser = async (token) => {
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) throw ApiError.unauthorized('Token invalide ou expiré');

  const authUser = data.user;

  const profile = await prisma.profile.findUnique({
    where: { id: authUser.id },
    include: {
      memberships: {
        where: { status: 'ACTIVE', organization: { deletedAt: null } },
        include: { organization: { select: { id: true, type: true, name: true, slug: true, countryCode: true } } },
      },
    },
  });

  if (!profile) {
    // L'utilisateur existe côté Supabase mais pas côté application : le
    // premier appel à /auth/sync-profile le créera.
    return {
      id: authUser.id,
      email: authUser.email,
      phone: authUser.phone,
      emailConfirmed: Boolean(authUser.email_confirmed_at),
      roles: [],
      memberships: [],
      profile: null,
      needsSync: true,
    };
  }

  const refus = refusAccesProfil(profile);
  if (refus) throw refus;

  const roles = [...new Set(profile.memberships.flatMap((m) => m.roles))];

  return {
    id: profile.id,
    email: profile.email,
    phone: profile.phone,
    emailConfirmed: Boolean(profile.emailVerifiedAt),
    phoneVerified: Boolean(profile.phoneVerifiedAt),
    roles,
    memberships: profile.memberships,
    profile,
    needsSync: false,
  };
};

/**
 * TX-1 — un utilisateur Supabase SANS profil applicatif (`needsSync`) n'a
 * aucun accès applicatif : son identité et son type de compte ne sont pas
 * résolus. Avant ce correctif, un jeton obtenu directement auprès de Supabase
 * ouvrait `/auth/mfa/setup`, `/auth/send-otp` (envoi de SMS) ou
 * `/notifications`. Seules `/auth/sync-profile` (qui applique la récupération
 * contrôlée) et `/auth/logout` l'acceptent (`authenticateSansProfil`).
 */
const refusSansProfil = () => refusAccesProfil(null);

const authentifier = (autoriserSansProfil) => async (req, _res, next) => {
  /*
   * Déjà authentifié en amont : on ne résout pas l'utilisateur deux fois.
   * C'est le cas du dépôt géospatial, où l'authentification est avancée avant
   * le parseur de corps pour qu'une requête sans jeton soit refusée sans que
   * ses (potentiellement 100) Mo soient lus. Seul un middleware
   * d'authentification pose `req.user`, donc ce raccourci ne peut pas être
   * déclenché par le client.
   */
  if (req.user) return next(req.user.needsSync && !autoriserSansProfil ? refusSansProfil() : undefined);
  try {
    const token = extractToken(req);
    if (!token) throw ApiError.unauthorized('Token d\'authentification manquant');

    req.token = token;
    req.user = await resolveUser(token);
    if (req.user.needsSync && !autoriserSansProfil) throw refusSansProfil();
    next();
  } catch (error) {
    next(error);
  }
};

/** Middleware obligatoire : 401 si aucun token valide, 403 si le profil applicatif n'existe pas. */
export const authenticate = authentifier(false);

/** Variante réservée à `/auth/sync-profile` et `/auth/logout` : accepte un compte sans profil. */
export const authenticateSansProfil = authentifier(true);

/** Middleware facultatif : attache req.user si un token est fourni, sinon continue. */
export const optionalAuth = async (req, _res, next) => {
  try {
    const token = extractToken(req);
    if (token) {
      req.token = token;
      req.user = await resolveUser(token);
      // TX-1 : sans profil applicatif, la requête reste anonyme.
      if (req.user.needsSync) {
        delete req.user;
        delete req.token;
      }
    }
    next();
  } catch {
    // Un token invalide sur une route publique n'est pas bloquant (CDC P6).
    next();
  }
};

/** Exige un compte dont l'email ou le téléphone est vérifié. */
export const requireVerified = (req, _res, next) => {
  if (!req.user?.emailConfirmed && !req.user?.phoneVerified) {
    return next(
      ApiError.forbidden('Vérifie ton téléphone ou ton email avant cette action', { accountNotVerified: true }),
    );
  }
  next();
};

const METHODES_ECRITURE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * H-07 — à monter devant un module métier : les LECTURES passent sans
 * condition, les ÉCRITURES exigent une session (`authenticate`, idempotent)
 * puis un compte vérifié. Monté au niveau du routeur principal, il couvre
 * toutes les routes d'écriture du module, y compris celles ajoutées plus tard.
 */
export const requireVerifiedForWrites = (req, res, next) => {
  if (!METHODES_ECRITURE.has(req.method)) return next();
  return authenticate(req, res, (erreur) => {
    if (erreur) return next(erreur);
    return requireVerified(req, res, next);
  });
};
