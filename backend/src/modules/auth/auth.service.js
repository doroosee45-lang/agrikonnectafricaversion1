/**
 * Exigences CDC couvertes : AUTH-01, AUTH-02, AUTH-03, AUTH-04, AUTH-05, AUTH-06, AUTH-07, NFR-01.
 *
 * Chaque identifiant renvoie à la règle appliquée dans ce fichier ; la preuve
 * exécutable correspondante est référencée dans `tests/` (voir docs/TRACEABILITY.md).
 */
import { prisma } from '../../config/prisma.js';
import { supabase, supabaseAdmin } from '../../config/supabase.js';
import { env } from '../../config/env.js';
import { ApiError } from '../../shared/errors/ApiError.js';
import { resolveId } from '../../shared/ids.js';
import { generateOtp, generateToken, sha256 } from '../../shared/crypto.js';
import { sendSms, otpMessage } from '../../integrations/sms.js';
import { validateE164 } from '../../integrations/twilio.js';
import { sendOtpSms } from '../smsDelivery/smsDelivery.service.js';
// Liens web centralisés : voir `src/shared/links.js` pour le tableau des
// chemins et le test qui les confronte aux routes réelles du client.
import { lienMotDePasseOublie, lienVerificationEmail } from '../../shared/links.js';
import { audit } from '../../shared/audit.js';
import { logger } from '../../shared/http/logger.js';
import { SELF_SERVICE_ACCOUNT_TYPES, CHAMPS_IDENTITE, identiteRecuperationSchema } from './auth.schema.js';
import { borneAttenteVerrou } from '../../shared/verrous.js';
import { refusAccesProfil } from '../../middleware/auth.js';

const isEmail = (value) => String(value).includes('@');

/**
 * AUTH-01 — correspondance type de compte → type d'organisation (tenant).
 * Une coopérative a son propre tenant ; les autres acteurs commerciaux et les
 * investisseurs opèrent dans une organisation de type COMPANY.
 */
export const ORGANIZATION_TYPE_BY_ACCOUNT = {
  FARMER: 'INDIVIDUAL',
  COOPERATIVE_ADMIN: 'COOPERATIVE',
  AGRICULTURAL_COMPANY: 'COMPANY',
  SUPPORT_AGENT: 'INDIVIDUAL',
  BUYER: 'COMPANY',
  SUPPLIER: 'COMPANY',
  TRANSPORTER: 'COMPANY',
  AGRONOMIST: 'INDIVIDUAL',
  INVESTOR: 'COMPANY',
};

/**
 * TX-1 — type de compte demandé à l'inscription, conservé côté Supabase dans
 * `app_metadata` (écrit par la clé de service, NON modifiable par
 * l'utilisateur, contrairement à `user_metadata`). Il permet de récupérer un
 * compte orphelin avec son rôle d'origine, sans jamais lire un rôle saisi par
 * le client.
 */
export const CLE_INSCRIPTION = 'agrikonnect_registration';

/** Statut d'un profil recréé sans rôle d'origine fiable : connexion refusée, support requis. */
export const STATUT_RECUPERATION = 'RECOVERY_PENDING';

/** Adresse technique d'un compte inscrit par téléphone seul : règle UNIQUE (inscription et récupération). */
const emailTechnique = (phone) => `${String(phone).replace(/\+/g, '')}@phone.agrikonnect.local`;

/**
 * Organisation, adhésion (et coopérative) d'un nouveau compte : règle UNIQUE,
 * partagée par l'inscription et par la récupération d'un compte orphelin.
 */
export const creerEspaceDuCompte = async (tx, { profile, accountType, firstName, lastName, countryCode, cooperativeName }) => {
  const organization = await tx.organization.create({
    data: {
      id: resolveId(),
      type: ORGANIZATION_TYPE_BY_ACCOUNT[accountType] ?? 'INDIVIDUAL',
      name:
        accountType === 'COOPERATIVE_ADMIN' && cooperativeName
          ? cooperativeName
          : [firstName, lastName].filter(Boolean).join(' ') || 'Mon exploitation',
      countryCode,
      createdBy: profile.id,
    },
  });

  const membership = await tx.membership.create({
    data: {
      userId: profile.id,
      organizationId: organization.id,
      roles: [accountType],
      status: 'ACTIVE',
      createdBy: profile.id,
    },
  });

  // COOP-01 : la coopérative est créée en même temps que son organisation
  if (accountType === 'COOPERATIVE_ADMIN') {
    await tx.cooperative.create({
      data: {
        id: resolveId(),
        organizationId: organization.id,
        description: null,
      },
    });
  }
  return { organization, membership };
};

/** Sérialise un utilisateur pour l'API (jamais de hash ni de donnée interne). */
export const publicUser = (profile, memberships = []) => ({
  id: profile.id,
  email: profile.email,
  phone: profile.phone,
  firstName: profile.firstName,
  lastName: profile.lastName,
  whatsapp: profile.whatsapp,
  locale: profile.locale,
  countryCode: profile.countryCode,
  status: profile.status,
  avatarUrl: profile.avatarUrl,
  professionalProfile: profile.professionalProfile ?? null,
  accountPreferences: profile.accountPreferences ?? null,
  emailVerified: Boolean(profile.emailVerifiedAt),
  phoneVerified: Boolean(profile.phoneVerifiedAt),
  organizations: memberships.map((m) => ({
    id: m.organization.id,
    type: m.organization.type,
    name: m.organization.name,
    slug: m.organization.slug,
    roles: m.roles,
  })),
});

/**
 * AUTH-01 / AUTH-06 — Inscription.
 * Crée : utilisateur Supabase Auth → profil applicatif → organisation
 * individuelle (tenant, CDC D2) → appartenance avec rôle.
 * En cas d'échec après création Supabase, on compense pour ne pas laisser
 * de compte orphelin.
 */
export const register = async (payload, req) => {
  const {
    accountType, firstName, lastName, email, phone, password,
    locale, countryCode, province, city, whatsapp, cooperativeName, consentReference,
  } = payload;

  // 1. Création de l'utilisateur côté Supabase (source de vérité pour l'auth)
  const created = await supabaseAdmin.auth.admin.createUser({
    email,
    phone,
    password,
    email_confirm: false,
    phone_confirm: false,
    user_metadata: { firstName, lastName, locale, countryCode },
    // TX-1 : source fiable du rôle d'origine en cas de compte orphelin.
    app_metadata: {
      [CLE_INSCRIPTION]: {
        accountType,
        cooperativeName: accountType === 'COOPERATIVE_ADMIN' ? cooperativeName ?? null : null,
      },
    },
  });

  if (created.error || !created.data?.user) {
    const message = created.error?.message ?? 'Création du compte impossible';
    if (/already|exists|registered/i.test(message)) {
      throw ApiError.conflict('Un compte existe déjà avec cet email ou ce téléphone');
    }
    throw ApiError.badRequest(message);
  }

  const authUser = created.data.user;

  let result;
  try {
    // 2. Phase B — profil + organisation + appartenance (transaction atomique)
    result = await prisma.$transaction(async (tx) => {
      const profile = await tx.profile.create({
        data: {
          id: authUser.id,
          email: email ?? emailTechnique(phone),
          phone: phone ?? null,
          firstName,
          lastName,
          whatsapp: whatsapp ?? null,
          locale,
          countryCode,
          accountPreferences: {
            ...(province ? { province } : {}),
            ...(city ? { city } : {}),
            acceptedTerms: payload.acceptedTerms === true,
            language: locale,
          },
        },
      });

      const { organization, membership } = await creerEspaceDuCompte(tx, {
        profile, accountType, firstName, lastName, countryCode, cooperativeName,
      });

      // 3. Traçabilité du consentement pour l'inscription assistée (AUTH-07) :
      // écriture métier, donc dans la même transaction (TX-1).
      if (consentReference) {
        await tx.token.create({
          data: {
            userId: authUser.id,
            identifier: consentReference,
            tokenHash: sha256(generateToken()),
            purpose: 'AGENT_CONSENT',
            expiresAt: new Date(Date.now() + 365 * 24 * 3600 * 1000),
            metadata: { agentId: req?.user?.id ?? null },
          },
        });
      }

      return { profile, organization, membership };
    });
  } catch (error) {
    /*
     * Compensation de la phase B (TX-1). Supabase Auth et PostgreSQL sont deux
     * systèmes distincts : aucune transaction ne les couvre ensemble. Ici, la
     * transaction PostgreSQL est ANNULÉE (rien n'a été validé) : on supprime
     * l'utilisateur Supabase pour ne pas laisser de compte sans profil.
     *
     * Si la compensation échoue, il reste un utilisateur Supabase sans profil :
     * l'échec est journalisé (audit `auth.register.compensation_failed`, avec
     * le type de compte demandé) ; le compte est récupéré à la connexion avec
     * son rôle d'origine (voir `recupererCompteOrphelin`) et identifié par
     * `scripts/reconcilier-comptes.mjs`.
     */
    // supabase-js ne lève PAS d'exception sur une erreur HTTP : il renvoie { error }.
    const compensation = await supabaseAdmin.auth.admin
      .deleteUser(authUser.id)
      .then((r) => r, (erreur) => ({ error: erreur }));
    if (compensation?.error) {
      logger.error(
        `[inscription] compensation échouée : utilisateur Supabase ${authUser.id} sans profil applicatif`,
        compensation.error?.message ?? compensation.error,
      );
      // Trace exploitable par la réconciliation (scripts/reconcilier-comptes.mjs).
      await audit({
        actorId: null,
        action: 'auth.register.compensation_failed',
        resource: 'auth_users',
        resourceId: authUser.id,
        req,
        newValue: {
          message: String(compensation.error?.message ?? compensation.error).slice(0, 300),
          // TX-1 : second témoin du rôle d'origine, écrit par le serveur.
          accountType,
          cooperativeName: accountType === 'COOPERATIVE_ADMIN' ? cooperativeName ?? null : null,
        },
      });
    }
    if (error instanceof ApiError) throw error;
    logger.error('Échec de création du profil après inscription :', error);
    throw ApiError.internal('Inscription impossible, réessaie dans un instant');
  }

  /*
   * Phase C — après validation de la transaction. Le compte existe dans les
   * DEUX systèmes : aucune étape ci-dessous ne doit déclencher la compensation
   * (sinon profil validé + utilisateur Supabase supprimé = adresse bloquée,
   * TX-1). Chaque étape est donc non bloquante et journalisée en cas d'échec.
   */
  const nonBloquant = async (etape, fn) => {
    try {
      return await fn();
    } catch (erreur) {
      logger.warn(`[inscription] étape « ${etape} » en échec (compte créé, non bloquant) :`, erreur?.message ?? erreur);
      return null;
    }
  };

  await nonBloquant('audit', () => audit({
    actorId: authUser.id,
    action: 'auth.register',
    resource: 'profiles',
    resourceId: authUser.id,
    req,
    newValue: { accountType, countryCode, organizationId: result.organization.id },
  }));

  /*
   * 4. Lien de vérification d'adresse. `admin.createUser` n'envoie aucun
   * e-mail : sans cet appel, le lien ne partait que si l'utilisateur pensait
   * à cliquer « Renvoyer ». L'adresse de retour est celle du site qui a fait
   * la demande (`PUBLIC_WEB_URL`). Un échec d'envoi (quota du fournisseur)
   * ne fait pas échouer l'inscription : l'écran de vérification propose le
   * renvoi.
   */
  if (email) {
    const envoi = await nonBloquant('lien de vérification', () =>
      supabase.auth.resend({
        type: 'signup',
        email,
        options: { emailRedirectTo: lienVerificationEmail() },
      }),
    );
    if (envoi?.error) logger.warn('Envoi du lien de vérification après inscription :', envoi.error.message);
  }

  // 5. Session immédiate si l'email est fourni (sinon vérification requise)
  let session = null;
  if (email) {
    const signIn = await nonBloquant('ouverture de session', () => supabase.auth.signInWithPassword({ email, password }));
    session = signIn?.data?.session ?? null;
    // Même report qu'à la connexion : une adresse déjà confirmée côté Supabase
    // (projet sans « Confirm email ») est vérifiée pour l'application (H-07).
    // Non bloquant : reportée à la prochaine connexion si elle échoue ici.
    const confirmeeLe = signIn?.data?.user?.email_confirmed_at;
    if (confirmeeLe) {
      await nonBloquant('report de la confirmation d’adresse', () =>
        prisma.profile.updateMany({
          where: { id: result.profile.id, emailVerifiedAt: null },
          data: { emailVerifiedAt: new Date(confirmeeLe) },
        }),
      );
    }
  }

  return {
    user: publicUser(result.profile, [{ ...result.membership, organization: result.organization }]),
    organization: {
      id: result.organization.id,
      type: result.organization.type,
      name: result.organization.name,
    },
    session: session
      ? {
          accessToken: session.access_token,
          refreshToken: session.refresh_token,
          expiresIn: session.expires_in,
        }
      : null,
    nextSteps: email ? ['verify-email', 'verify-phone'] : ['verify-phone'],
  };
};

/** AUTH-02 — Connexion par email ou téléphone + mot de passe. */
export const login = async ({ identifier, password, mfaCode }, req) => {
  const credentials = isEmail(identifier) ? { email: identifier } : { phone: identifier };

  // Anti brute force (CDC AUTH-02 : 5 échecs → blocage temporaire)
  const existing = await prisma.profile.findFirst({
    where: isEmail(identifier) ? { email: identifier } : { phone: identifier },
    select: { id: true, lockedUntil: true, failedLoginAttempts: true, status: true },
  });

  if (existing?.lockedUntil && existing.lockedUntil > new Date()) {
    const minutes = Math.ceil((existing.lockedUntil.getTime() - Date.now()) / 60000);
    throw ApiError.tooManyRequests(
      `Trop de tentatives. Réessaie dans ${minutes} minute(s) ou réinitialise ton mot de passe.`,
    );
  }

  // D5 : AUCUN statut n'est signalé avant la vérification du mot de passe
  // (avant : « Compte suspendu » révélait le statut à qui connaît l'adresse).
  // La règle unique `refusAccesProfil` s'applique plus bas, après le mot de passe.

  const { data, error } = await supabase.auth.signInWithPassword({ ...credentials, password });

  /*
   * Adresse non confirmée (option « Confirm email » de Supabase Auth). GoTrue
   * ne renvoie ce code qu'après avoir validé le mot de passe : le signaler ne
   * révèle pas l'existence d'un compte à qui ne le possède pas. Ce n'est pas
   * un échec d'identifiants : aucune tentative n'est décomptée, et l'écran
   * peut proposer le renvoi du lien au lieu d'un « Identifiants incorrects ».
   */
  if (error?.code === 'email_not_confirmed') {
    throw ApiError.forbidden(
      'Adresse e-mail non vérifiée : ouvre le lien reçu par e-mail ou demandes-en un nouveau.',
      { emailNotConfirmed: true },
    );
  }

  if (error || !data?.session) {
    if (existing) {
      const attempts = existing.failedLoginAttempts + 1;
      const shouldLock = attempts >= env.LOGIN_MAX_ATTEMPTS;
      await prisma.profile.update({
        where: { id: existing.id },
        data: {
          failedLoginAttempts: shouldLock ? 0 : attempts,
          lockedUntil: shouldLock ? new Date(Date.now() + env.LOGIN_LOCK_MINUTES * 60000) : null,
        },
      });
      await audit({
        actorId: existing.id,
        action: shouldLock ? 'auth.login.locked' : 'auth.login.failed',
        resource: 'profiles',
        resourceId: existing.id,
        req,
      });
    }
    throw ApiError.unauthorized('Identifiants incorrects');
  }

  const userId = data.user.id;

  /*
   * Revue TX1-RC3a — le profil trouvé par identifiant appartient à un AUTRE
   * utilisateur Supabase (profil dont l'utilisateur Supabase a disparu, puis
   * adresse réutilisée côté Supabase). Avant : la connexion se poursuivait
   * avec `existing` (profil A) et l'identifiant de B, puis échouait en 404 sans
   * trace. Désormais : aucune action sur le profil A, conflit tracé une fois,
   * session de B fermée, 409.
   */
  if (existing && existing.id !== userId) {
    await prisma.$transaction(async (tx) => {
      await borneAttenteVerrou(tx);
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`auth:recuperation:${userId}`}, 0))`;
      await tracerUneFois(tx, 'auth.profile.recovery_conflict', { id: userId }, { origine: 'login', champs: [isEmail(identifier) ? 'email' : 'phone'] }, req);
    });
    await revoquerSessionRefusee(data.session.access_token);
    throw ApiError.conflict('Ce compte doit être rapproché par le support : son adresse ou son téléphone est déjà utilisé.');
  }

  // NFR-01 — la MFA n'est pas décorative : sans second facteur valide, aucune
  // session n'est délivrée (le mot de passe seul ne suffit plus).
  const enrolled = await prisma.mfaSecret.findUnique({ where: { userId } });
  if (enrolled?.confirmedAt) {
    if (!mfaCode) {
      throw ApiError.unauthorized('Code de double authentification requis', {
        mfaRequired: true,
        method: enrolled.method ?? 'TOTP',
      });
    }
    const { assertMfa } = await import('./mfa.service.js');
    try {
      await assertMfa(userId, mfaCode);
    } catch (mfaError) {
      // Un code faux est comptabilisé comme un échec de connexion (anti-force brute).
      const attempts = (existing?.failedLoginAttempts ?? 0) + 1;
      const shouldLock = attempts >= env.LOGIN_MAX_ATTEMPTS;
      await prisma.profile.update({
        where: { id: userId },
        data: {
          failedLoginAttempts: shouldLock ? 0 : attempts,
          lockedUntil: shouldLock ? new Date(Date.now() + env.LOGIN_LOCK_MINUTES * 60000) : null,
        },
      });
      await audit({
        actorId: userId,
        action: 'auth.login.mfa_failed',
        resource: 'profiles',
        resourceId: userId,
        req,
      });
      throw mfaError;
    }
  }

  /*
   * Supabase Auth est la source de vérité de la confirmation d'adresse. Une
   * adresse confirmée par un autre chemin que `POST /auth/verify-email` (lien
   * au format par défaut de Supabase, confirmation par un administrateur dans
   * le tableau de bord) est reportée sur le profil, une seule fois.
   */
  if (data.user?.email_confirmed_at) {
    await prisma.profile.updateMany({
      where: { id: userId, emailVerifiedAt: null },
      data: { emailVerifiedAt: new Date(data.user.email_confirmed_at) },
    });
  }

  /*
   * TX-1 — compte orphelin (utilisateur Supabase sans profil : compensation
   * échouée ou arrêt du serveur pendant l'inscription). La connexion répondait
   * 404 (P2025) et le compte était inutilisable. Le profil est recréé avec
   * son rôle d'origine, ou placé en récupération contrôlée (voir
   * `recupererCompteOrphelin`).
   */
  try {
    if (!existing) {
      await recupererCompteOrphelin(
        {
          id: userId,
          email: data.user?.email ?? null,
          phone: data.user?.phone ?? null,
          appMetadata: data.user?.app_metadata ?? {},
          emailConfirmedAt: data.user?.email_confirmed_at ?? null,
        },
        data.user?.user_metadata ?? {},
        { req, origine: 'login' },
      );
    }
    // D5 — règle UNIQUE d'accès (middleware, connexion, refresh) sur le profil de CET
    // utilisateur Supabase : récupération en attente, suspendu, supprimé → refus.
    // Avant : un compte DELETED (e-mail remplacé par `deleteMe`) se connectait (200).
    const etatProfil = await prisma.profile.findUnique({ where: { id: userId }, select: { status: true, deletedAt: true } });
    const refus = refusAccesProfil(etatProfil);
    // D1 : un compte en récupération qui vient de prouver la possession du compte
    // ouvre (une fois par cycle) une demande pour la procédure contrôlée.
    if (refus && etatProfil?.status === STATUT_RECUPERATION) await enregistrerDemandeRecuperation(data.user, req);
    if (refus) throw refus;
  } catch (erreur) {
    // Accès refusé (récupération en attente, identité invalide, conflit) : la
    // session ouverte par `signInWithPassword` est fermée côté Supabase.
    if (erreur instanceof ApiError && [403, 409].includes(erreur.status)) await revoquerSessionRefusee(data.session.access_token, porteeRevocation(erreur));
    throw erreur;
  }

  const profile = await prisma.profile.update({
    where: { id: userId },
    data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() },
    include: {
      memberships: {
        where: { status: 'ACTIVE' },
        include: { organization: { select: { id: true, type: true, name: true, slug: true } } },
      },
    },
  });

  await audit({
    actorId: userId,
    action: 'auth.login',
    resource: 'profiles',
    resourceId: userId,
    req,
  });

  /*
   * Audit C-03 — le second facteur vient d'être vérifié POUR CETTE SESSION :
   * preuve liée à son `session_id`, à renvoyer en `X-MFA-Proof`.
   */
  let mfaProof = null;
  if (enrolled?.confirmedAt) {
    const { emettrePreuveMfa, sessionIdDuJeton } = await import('./mfaProof.js');
    mfaProof = emettrePreuveMfa({ userId, sessionId: sessionIdDuJeton(data.session.access_token) });
  }

  return {
    user: publicUser(profile, profile.memberships),
    session: {
      accessToken: data.session.access_token,
      refreshToken: data.session.refresh_token,
      expiresIn: data.session.expires_in,
      tokenType: data.session.token_type,
      ...(mfaProof ? { mfaProof } : {}),
    },
  };
};

/** AUTH-05 — Rafraîchissement du jeton d'accès (refresh rotatif géré par Supabase). */
export const refresh = async ({ refreshToken }, req = null) => {
  const { data, error } = await supabase.auth.refreshSession({ refresh_token: refreshToken });
  if (error || !data?.session) throw ApiError.unauthorized('Session expirée, reconnecte-toi');

  /*
   * D5 — contrôle strict : la session n'est renouvelée que pour un profil
   * applicatif présent et autorisé (même règle que le middleware et la
   * connexion). Avant : n'importe quel compte (suspendu, supprimé, en
   * récupération, sans profil) obtenait de nouveaux jetons. En cas de refus,
   * la session qui vient d'être émise est fermée côté Supabase et la réponse
   * reste générique (aucun statut divulgué).
   */
  const userId = data.user?.id ?? data.session.user?.id ?? null;
  const etatProfil = userId
    ? await prisma.profile.findUnique({ where: { id: userId }, select: { status: true, deletedAt: true } })
    : null;
  const refusRefresh = refusAccesProfil(etatProfil);
  if (refusRefresh) {
    await revoquerSessionRefusee(data.session.access_token, porteeRevocation(refusRefresh));
    if (userId) {
      await audit({ actorId: null, action: 'auth.refresh.refused', resource: 'profiles', resourceId: userId, req, newValue: { statut: etatProfil?.status ?? null } });
    }
    throw ApiError.unauthorized('Session expirée, reconnecte-toi');
  }

  return {
    session: {
      accessToken: data.session.access_token,
      refreshToken: data.session.refresh_token,
      expiresIn: data.session.expires_in,
    },
  };
};

/** AUTH-05 — Déconnexion et révocation de la session. */
export const logout = async (accessToken) => {
  /*
   * Revue TX1-RC1 — portée `local` : seule la session de CET appareil est
   * fermée. Sans portée, `admin.signOut` vaut `global` (auth-js 2.109.0) et
   * révoquait toutes les sessions de l'utilisateur sur tous ses appareils, à
   * l'inverse de l'intention testée (RV-1 : l'appareil 2 reste connecté). Le
   * défaut était masqué par le faux GoTrue, qui ignorait la portée.
   */
  const { error } = await supabase.auth.admin.signOut(accessToken, 'local');
  if (error) logger.warn('Déconnexion Supabase :', error.message);
  return { success: true };
};

// ─────────────────────────────────────────────────────────────
// AUTH-03 — Vérification du téléphone par OTP
// ─────────────────────────────────────────────────────────────

export const sendPhoneOtp = async (req) => {
  const brut = req.body.phone ?? req.user?.phone;
  if (!brut) throw ApiError.badRequest('Numéro de téléphone requis');

  /*
   * Format E.164 vérifié **avant** tout envoi.
   *
   * Sans ce contrôle, un numéro mal formé part chez le fournisseur, qui le
   * refuse et **facture** la tentative. Vérifier côté serveur coûte rien ;
   * `validateE164` existe déjà dans `integrations/twilio.js`, il n'était
   * simplement pas appelé sur ce chemin.
   */
  const phone = String(brut).trim();
  if (!validateE164(phone)) {
    throw ApiError.badRequest(
      'Numéro de téléphone invalide : le format E.164 est attendu '
      + '(« + » suivi de l’indicatif pays puis du numéro, par exemple +243810000000).',
    );
  }

  /*
   * Double plafond : par numéro **et** par utilisateur.
   *
   * Le plafond par numéro seul ne borne rien contre un compte qui demande des
   * codes vers des numéros différents : cinq envois par heure et par numéro,
   * multipliés par autant de numéros que voulu. Le plafond par utilisateur
   * borne ce que **son propre compte** peut coûter.
   */
  const depuis = new Date(Date.now() - 3600 * 1000);
  const sent = await prisma.otpCode.count({
    where: { identifier: phone, purpose: 'PHONE_VERIFICATION', createdAt: { gte: depuis } },
  });
  if (sent >= env.OTP_MAX_SENDS_PER_HOUR) {
    throw ApiError.tooManyRequests('Trop de codes envoyés. Réessaie dans une heure.');
  }
  if (req.user?.id) {
    const parUtilisateur = await prisma.otpCode.count({
      where: { userId: req.user.id, purpose: 'PHONE_VERIFICATION', createdAt: { gte: depuis } },
    });
    if (parUtilisateur >= env.OTP_MAX_SENDS_PER_HOUR) {
      throw ApiError.tooManyRequests('Trop de codes envoyés depuis ce compte. Réessaie dans une heure.');
    }
  }

  const code = generateOtp();
  await prisma.otpCode.create({
    data: {
      identifier: phone,
      userId: req.user?.id ?? null,
      codeHash: sha256(code),
      purpose: 'PHONE_VERIFICATION',
      expiresAt: new Date(Date.now() + env.OTP_TTL_MINUTES * 60000),
    },
  });

  /*
   * Le code passe par le même chemin que les alertes : enregistrement dans
   * `sms_messages`, plafond quotidien, suivi de remise. Avant, il partait par
   * `sendSms()` directement et échappait au journal — pour le message le plus
   * sensible de l'application, celui qui ouvre un compte.
   *
   * Ce qui **ne change pas** : la durée de vie (`OTP_TTL_MINUTES`), le nombre
   * de tentatives et le plafond horaire vérifié plus haut
   * (`OTP_MAX_SENDS_PER_HOUR`). Rien ici n'y touche.
   */
  const membership = await prisma.membership.findFirst({
    where: { userId: req.user?.id ?? null },
    select: { organizationId: true },
  });
  const corps = otpMessage(code, env.OTP_TTL_MINUTES);
  // `envoi` et non `sent` : ce nom est déjà pris plus haut par le compteur
  // horaire, dans cette même fonction.
  let envoi;
  if (membership?.organizationId) {
    envoi = await sendOtpSms({
      organizationId: membership.organizationId,
      userId: req.user?.id ?? null,
      phone,
      body: corps,
    });
  } else {
    /*
     * Sans organisation, la ligne de journal n'a pas de locataire à porter.
     * On envoie quand même — refuser un code de vérification bloquerait
     * l'accès au compte — mais on le dit au lieu de le taire. Limitation
     * écrite dans `docs/PERIMETRE-BACKEND.md`.
     */
    logger.warn('[OTP] aucun locataire résolu : envoi hors journal');
    envoi = await sendSms(phone, corps);
  }

  return {
    sent: envoi?.sent === true,
    ...(envoi?.skipReason ? { skipReason: envoi.skipReason } : {}),
    expiresInMinutes: env.OTP_TTL_MINUTES,
    // En développement uniquement : facilite les tests sans agrégateur SMS.
    devCode: env.isProd ? undefined : code,
  };
};

export const verifyPhone = async ({ phone, code }, req) => {
  const brut = phone ?? req.user?.phone;
  if (!brut) throw ApiError.badRequest('Numéro de téléphone requis');
  const target = String(brut).trim();

  /*
   * Le numéro confirmé doit être **celui du profil concerné**.
   *
   * Sans ce contrôle, un compte déjà pourvu d'un numéro pouvait en faire
   * confirmer un autre : la vérification perd son sens, puisqu'elle ne prouve
   * plus que le numéro **du profil** appartient à son titulaire. Un changement
   * de numéro passe par la mise à jour du profil d'abord, puis par une nouvelle
   * vérification — dans cet ordre.
   */
  if (req.user?.id) {
    const profil = await prisma.profile.findUnique({
      where: { id: req.user.id },
      select: { phone: true },
    });
    if (profil?.phone && profil.phone !== target) {
      throw ApiError.badRequest(
        'Le code ne correspond pas au numéro du profil. Mets à jour ton numéro '
        + 'avant de le vérifier.',
      );
    }
  }

  const otp = await prisma.otpCode.findFirst({
    where: {
      identifier: target,
      purpose: 'PHONE_VERIFICATION',
      consumedAt: null,
      expiresAt: { gte: new Date() },
    },
    orderBy: { createdAt: 'desc' },
  });

  if (!otp) throw ApiError.badRequest('Code expiré ou introuvable. Demande un nouveau code.');
  if (otp.attempts >= 5) throw ApiError.tooManyRequests('Trop d\'essais. Demande un nouveau code.');
  if (otp.codeHash !== sha256(code)) {
    await prisma.otpCode.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
    throw ApiError.badRequest('Code invalide');
  }

  /*
   * `phone` est unique en base : si le numéro appartient déjà à un autre
   * profil, `profile.update` lèverait une contrainte d'unicité, qui remonterait
   * en 500. C'est une situation attendue — deux comptes ne peuvent pas
   * partager un numéro — et elle mérite une réponse lisible.
   */
  if (req.user) {
    const dejaPris = await prisma.profile.findFirst({
      where: { phone: target, id: { not: req.user.id } },
      select: { id: true },
    });
    if (dejaPris) {
      throw ApiError.conflict('Ce numéro est déjà rattaché à un autre compte.');
    }
  }

  await prisma.$transaction([
    prisma.otpCode.update({ where: { id: otp.id }, data: { consumedAt: new Date() } }),
    req.user
      ? prisma.profile.update({
          where: { id: req.user.id },
          data: { phone: target, phoneVerifiedAt: new Date() },
        })
      : prisma.profile.updateMany({ where: { phone: target }, data: { phoneVerifiedAt: new Date() } }),
  ]);

  await audit({
    actorId: req.user?.id ?? null,
    action: 'auth.phone.verified',
    resource: 'profiles',
    resourceId: req.user?.id ?? null,
    req,
  });

  return { verified: true };
};

// ─────────────────────────────────────────────────────────────
// AUTH-03 — Vérification de l'email
// ─────────────────────────────────────────────────────────────

export const resendEmailVerification = async (email) => {
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email,
    options: { emailRedirectTo: lienVerificationEmail() },
  });
  if (error) throw ApiError.badRequest(error.message);
  return { sent: true };
};

export const verifyEmail = async ({ tokenHash }, req) => {
  const { data, error } = await supabase.auth.verifyOtp({ type: 'email', token_hash: tokenHash });
  if (error || !data?.user) throw ApiError.badRequest('Lien de vérification invalide ou expiré');

  await prisma.profile.updateMany({
    where: { id: data.user.id },
    data: { emailVerifiedAt: new Date() },
  });

  await audit({
    actorId: data.user.id,
    action: 'auth.email.verified',
    resource: 'profiles',
    resourceId: data.user.id,
    req,
  });

  return { verified: true };
};

// ─────────────────────────────────────────────────────────────
// AUTH-04 — Mot de passe oublié / réinitialisation
// ─────────────────────────────────────────────────────────────

export const forgotPassword = async (email) => {
  const profile = await prisma.profile.findUnique({ where: { email } });

  // Réponse identique dans tous les cas : pas d'énumération de comptes (§13.1)
  if (profile) {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: lienMotDePasseOublie(),
    });
    if (error) logger.warn('Envoi du lien de réinitialisation :', error.message);

    // L'e-mail de récupération est envoyé exclusivement par Supabase Auth
    // (source de vérité des e-mails d'authentification) : aucun envoi
    // Resend en double — décision audit e-mails 2026-11-04.
  }

  return { sent: true };
};

export const resetPassword = async ({ tokenHash, password }, req) => {
  const { data, error } = await supabase.auth.verifyOtp({ type: 'recovery', token_hash: tokenHash });
  if (error || !data?.user) throw ApiError.badRequest('Lien de réinitialisation invalide ou expiré');

  const updated = await supabaseAdmin.auth.admin.updateUserById(data.user.id, { password });
  if (updated.error) throw ApiError.badRequest(updated.error.message);

  await prisma.profile.update({
    where: { id: data.user.id },
    data: { failedLoginAttempts: 0, lockedUntil: null },
  });

  await audit({
    actorId: data.user.id,
    action: 'auth.password.reset',
    resource: 'profiles',
    resourceId: data.user.id,
    req,
  });

  return { reset: true };
};

export const erreurRecuperationEnAttente = () =>
  ApiError.forbidden(
    'Compte en cours de récupération : son type de compte doit être confirmé. Contacte le support.',
    { recoveryPending: true },
  );

/** Type de compte valide et attribuable en libre-service, sinon `null`. */
const typeLibreService = (valeur) => (SELF_SERVICE_ACCOUNT_TYPES.includes(valeur) ? valeur : null);

/**
 * TX-1 — rôle d'origine d'un compte orphelin, UNIQUEMENT depuis des sources
 * écrites par le serveur :
 *  1. `app_metadata[CLE_INSCRIPTION]` (clé de service, à l'inscription) ;
 *  2. le dernier audit `auth.register.compensation_failed` du compte.
 * `user_metadata` n'est jamais lu pour le rôle (modifiable par l'utilisateur).
 * Une valeur hors des types en libre-service est ignorée (pas d'élévation).
 */
const roleOrigineFiable = async (db, authUser) => {
  const inscription = authUser.appMetadata?.[CLE_INSCRIPTION];
  const depuisSupabase = typeLibreService(inscription?.accountType);
  if (depuisSupabase) {
    return { accountType: depuisSupabase, cooperativeName: inscription.cooperativeName ?? null, source: 'app_metadata' };
  }
  const trace = await db.auditLog.findFirst({
    where: { action: 'auth.register.compensation_failed', resourceId: authUser.id },
    orderBy: { createdAt: 'desc' },
    select: { newValue: true },
  });
  const depuisAudit = typeLibreService(trace?.newValue?.accountType);
  if (depuisAudit) {
    return { accountType: depuisAudit, cooperativeName: trace.newValue.cooperativeName ?? null, source: 'audit' };
  }
  return null;
};

/**
 * Revue TX1-RC4 — audit STRICT dans une transaction. `audit()` avale ses
 * erreurs (il ne doit jamais faire échouer une action métier hors
 * transaction) ; mais dans une transaction PostgreSQL, un INSERT en échec
 * ANNULE la transaction : l'erreur avalée, Prisma validait une transaction
 * déjà annulée sans rien signaler, et la récupération était annoncée réussie
 * alors que rien n'était enregistré (mesure : connexion 404 ensuite). Ici,
 * l'échec remonte : réparation et trace sont validées ensemble, ou pas du tout.
 */
export const auditerDansTransaction = (tx, { actorId = null, action, resource, resourceId, req = null, newValue = null }) =>
  tx.auditLog.create({
    data: {
      actorId,
      action,
      resource,
      resourceId,
      // Audit M4 — IP résolue par Express (`trust proxy`), jamais l'en-tête brut du client.
      ip: req?.ip ?? null,
      device: req?.headers?.['user-agent'] ?? null,
      newValue: newValue ?? undefined,
    },
  });

/** D1 — étapes de la récupération contrôlée, tracées dans `audit_logs` (registre en ajout seul). */
export const ACTIONS_RECUPERATION = {
  DEMANDE: 'auth.recovery.requested',
  APPROUVE: 'auth.recovery.approved',
  REFUSE: 'auth.recovery.refused',
  RESOLU: 'auth.recovery.resolved',
};

/** Verrou transactionnel du compte (même clé que la récupération automatique), attente bornée. */
export const verrouillerCompte = async (tx, userId) => {
  await borneAttenteVerrou(tx);
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`auth:recuperation:${userId}`}, 0))`;
};

/**
 * D1 — cycle courant d'un dossier : tout ce qui suit le dernier refus ou la
 * dernière résolution. Renvoie la demande de l'utilisateur et les approbations
 * de ce cycle (lu dans la transaction appelante).
 */
export const cycleDeRecuperation = async (tx, userId) => {
  const cloture = await tx.auditLog.findFirst({
    where: { resourceId: userId, action: { in: [ACTIONS_RECUPERATION.REFUSE, ACTIONS_RECUPERATION.RESOLU] } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    select: { createdAt: true },
  });
  const depuis = cloture ? { gt: cloture.createdAt } : undefined;
  const [demande, approbations] = await Promise.all([
    tx.auditLog.findFirst({ where: { resourceId: userId, action: ACTIONS_RECUPERATION.DEMANDE, ...(depuis ? { createdAt: depuis } : {}) }, orderBy: { createdAt: 'desc' } }),
    tx.auditLog.findMany({ where: { resourceId: userId, action: ACTIONS_RECUPERATION.APPROUVE, ...(depuis ? { createdAt: depuis } : {}) }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] }),
  ]);
  return { debutCycle: cloture?.createdAt ?? null, demande, approbations };
};

/**
 * D1 — demande de récupération : enregistrée quand un compte RECOVERY_PENDING
 * prouve la possession du compte (mot de passe vérifié par Supabase à
 * l'instant). Canaux confirmés relevés à ce moment-là, côté Supabase. Une
 * seule demande par cycle (répétition sans doublon).
 */
const enregistrerDemandeRecuperation = async (authUser, req) => prisma.$transaction(async (tx) => {
  await verrouillerCompte(tx, authUser.id);
  const { demande } = await cycleDeRecuperation(tx, authUser.id);
  if (demande) return;
  await auditerDansTransaction(tx, {
    actorId: authUser.id,
    action: ACTIONS_RECUPERATION.DEMANDE,
    resource: 'profiles',
    resourceId: authUser.id,
    req,
    newValue: {
      preuve: 'mot de passe vérifié par Supabase',
      canauxConfirmes: { email: Boolean(authUser.email_confirmed_at), phone: Boolean(authUser.phone_confirmed_at) },
    },
  });
});

/** Trace d'un refus de récupération, écrite UNE seule fois par compte (sous le verrou du compte). */
const tracerUneFois = async (tx, action, authUser, newValue, req) => {
  const deja = await tx.auditLog.findFirst({ where: { action, resourceId: authUser.id }, select: { id: true } });
  if (deja) return;
  await auditerDansTransaction(tx, { action, resource: 'auth_users', resourceId: authUser.id, req, newValue });
};

/** GoTrue renvoie le téléphone sans « + » : forme E.164 de l'inscription. */
const telephoneE164 = (phone) => {
  if (!phone) return undefined;
  const brut = String(phone).trim();
  return brut.startsWith('+') ? brut : `+${brut}`;
};

/**
 * TX-1 — récupération d'un utilisateur Supabase sans profil applicatif
 * (compensation échouée, arrêt du serveur pendant l'inscription, inscription
 * faite directement depuis le client Supabase).
 *
 *  1. Identité contrôlée avec les MÊMES règles qu'à l'inscription
 *     (`identiteRecuperationSchema`) : prénom, nom, langue, pays, e-mail,
 *     téléphone. Aucune valeur de secours (plus de pays « CD » par défaut,
 *     plus de troncature « COD » → « CO »). Identité invalide → AUCUN profil,
 *     trace `auth.profile.recovery_rejected` (noms des champs, jamais leurs
 *     valeurs), refus 403 `recoveryPending`.
 *  2. Rôle d'origine depuis une source serveur fiable uniquement
 *     (`roleOrigineFiable`) ; `cooperativeName` validé, et seulement pour
 *     COOPERATIVE_ADMIN.
 *  3. E-mail ou téléphone déjà portés par un autre profil → aucune fusion,
 *     trace `auth.profile.recovery_conflict`, refus 409.
 *  4. Rôle fiable → profil, organisation, adhésion recréés (même règle qu'à
 *     l'inscription). Rôle indéterminable → profil seul `RECOVERY_PENDING`,
 *     sans organisation ni rôle.
 *  - Idempotent et sûr en concurrence : verrou transactionnel par compte, avec
 *    attente BORNÉE (`lock_timeout`, 503 réessayable au-delà), puis
 *    revérification ; une seconde exécution ne crée rien et n'audite rien.
 *  - Toute trace est écrite DANS la transaction de la décision (tout ou rien).
 *
 * @returns {{ created: boolean, statut: string|null, profile, organization? }}
 * @throws 403 `recoveryPending` (identité invalide), 409 (conflit d'identité)
 */
export const recupererCompteOrphelin = async (authUser, metadata = {}, { req = null, origine = 'login' } = {}) => {
  const identite = identiteRecuperationSchema.safeParse({
    firstName: metadata.firstName ?? undefined,
    lastName: metadata.lastName ?? undefined,
    locale: metadata.locale ?? undefined,
    countryCode: metadata.countryCode ?? undefined,
    email: authUser.email ?? undefined,
    phone: telephoneE164(authUser.phone),
  });

  const issue = await prisma.$transaction(async (tx) => {
    await borneAttenteVerrou(tx);
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`auth:recuperation:${authUser.id}`}, 0))`;
    const deja = await tx.profile.findUnique({ where: { id: authUser.id } });
    if (deja) return { created: false, statut: deja.status, profile: deja };

    const role = await roleOrigineFiable(tx, authUser);
    const champsInvalides = identite.success ? [] : identite.error.issues.map((i) => String(i.path[0] ?? 'identite'));
    let cooperativeName = null;
    if (role?.accountType === 'COOPERATIVE_ADMIN' && role.cooperativeName != null) {
      const nom = CHAMPS_IDENTITE.cooperativeName.safeParse(role.cooperativeName);
      if (nom.success) cooperativeName = nom.data;
      else champsInvalides.push('cooperativeName');
    }
    if (champsInvalides.length > 0) {
      await tracerUneFois(tx, 'auth.profile.recovery_rejected', authUser, { origine, champsInvalides: [...new Set(champsInvalides)].sort() }, req);
      return { refus: 'identite' };
    }

    const d = identite.data;
    const email = d.email ?? emailTechnique(d.phone);
    const occupe = await tx.profile.findFirst({
      where: { id: { not: authUser.id }, OR: [{ email }, ...(d.phone ? [{ phone: d.phone }] : [])] },
      select: { id: true },
    });
    if (occupe) {
      await tracerUneFois(tx, 'auth.profile.recovery_conflict', authUser, { origine, champs: d.phone ? ['email', 'phone'] : ['email'] }, req);
      return { refus: 'conflit' };
    }

    const profile = await tx.profile.create({
      data: {
        id: authUser.id,
        email,
        phone: d.phone ?? null,
        firstName: d.firstName,
        lastName: d.lastName,
        locale: d.locale,
        countryCode: d.countryCode,
        // Confirmation d'adresse portée par Supabase (source de vérité), reportée.
        emailVerifiedAt: authUser.emailConfirmedAt ? new Date(authUser.emailConfirmedAt) : null,
        ...(role ? {} : { status: STATUT_RECUPERATION }),
      },
    });

    if (!role) {
      await auditerDansTransaction(tx, {
        actorId: authUser.id,
        action: 'auth.profile.recovery_pending',
        resource: 'profiles',
        resourceId: authUser.id,
        req,
        newValue: { origine, motif: 'type de compte d’origine introuvable dans une source fiable' },
      });
      return { created: true, statut: STATUT_RECUPERATION, profile };
    }

    const { organization } = await creerEspaceDuCompte(tx, {
      profile,
      accountType: role.accountType,
      firstName: d.firstName,
      lastName: d.lastName,
      countryCode: d.countryCode,
      cooperativeName,
    });
    await auditerDansTransaction(tx, {
      actorId: authUser.id,
      action: 'auth.profile.recovered',
      resource: 'profiles',
      resourceId: authUser.id,
      req,
      newValue: { origine, accountType: role.accountType, source: role.source, organizationId: organization.id },
    });
    return { created: true, statut: profile.status, profile, organization };
  });

  if (issue.refus === 'identite') throw erreurRecuperationEnAttente();
  if (issue.refus === 'conflit') {
    throw ApiError.conflict('Ce compte doit être rapproché par le support : son adresse ou son téléphone est déjà utilisé.');
  }
  return issue;
};

/**
 * TX-1 — ferme la session Supabase ouverte par la vérification du mot de passe
 * quand l'accès est refusé : aucun jeton n'est renvoyé, et celui émis côté
 * Supabase ne reste pas valable. Échec de révocation journalisé, non bloquant.
 */
/**
 * Portée de la révocation selon le MOTIF du refus :
 *  - compte NON RÉSOLU (récupération en attente, sans profil, conflit
 *    d'identité) → `global` : aucune session de ce compte n'est légitime
 *    (revue TX1-RC1a : une session antérieure ne doit plus servir) ;
 *  - compte SUSPENDU ou SUPPRIMÉ → `local` : seule la session ouverte par la
 *    tentative refusée est fermée. Ses autres jetons restent refusés par la
 *    règle d'accès (403 « suspendu »), sans révocation massive déclenchée par
 *    une simple tentative de connexion.
 */
export const porteeRevocation = (erreur) =>
  (erreur?.status === 409 || erreur?.details?.recoveryPending || erreur?.details?.profileSyncRequired ? 'global' : 'local');

const revoquerSessionRefusee = async (accessToken, portee = 'global') => {
  if (!accessToken || !supabaseAdmin) return;
  const r = await supabaseAdmin.auth.admin.signOut(accessToken, portee).then((x) => x, (e) => ({ error: e }));
  if (r?.error) logger.warn('[connexion] révocation de la session refusée impossible :', r.error?.message ?? r.error);
};

export const syncProfile = async (req) => {
  const authUser = req.user;
  if (!authUser?.needsSync) throw ApiError.conflict('Profil déjà synchronisé');

  const { data } = await supabase.auth.getUser(req.token);
  let resultat;
  try {
    resultat = await recupererCompteOrphelin(
      { id: authUser.id, email: authUser.email, phone: authUser.phone, appMetadata: data?.user?.app_metadata ?? {}, emailConfirmedAt: data?.user?.email_confirmed_at ?? null },
      data?.user?.user_metadata ?? {},
      { req, origine: 'sync-profile' },
    );
    if (resultat.statut === STATUT_RECUPERATION) throw erreurRecuperationEnAttente();
  } catch (erreur) {
    if (erreur instanceof ApiError && [403, 409].includes(erreur.status)) await revoquerSessionRefusee(req.token, porteeRevocation(erreur));
    throw erreur;
  }
  if (!resultat.organization) throw ApiError.conflict('Profil déjà synchronisé');

  return {
    user: publicUser(resultat.profile, []),
    organization: { id: resultat.organization.id, type: resultat.organization.type, name: resultat.organization.name },
  };
};
