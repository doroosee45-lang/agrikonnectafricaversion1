/**
 * D1 — procédure de récupération sécurisée renforcée des comptes
 * `RECOVERY_PENDING` (TX-1). Stabilisation V1, AUCUNE migration.
 *
 * Registre : les étapes sont des entrées du journal d'audit existant
 * (`audit_logs`, en ajout seul), sur le profil concerné :
 *   - `auth.recovery.requested` : l'utilisateur a prouvé la possession du
 *     compte (mot de passe vérifié par Supabase à la connexion) ; canaux
 *     confirmés côté Supabase relevés à cet instant ;
 *   - `auth.recovery.approved`  : approbation d'un SUPER_ADMIN (MFA fraîche) ;
 *   - `auth.recovery.refused`   : refus (clôt le cycle ; une reprise exige une
 *     nouvelle demande et deux nouvelles approbations) ;
 *   - `auth.recovery.resolved`  : résolution (deuxième approbation distincte).
 * Un CYCLE commence après le dernier refus ou la dernière résolution.
 *
 * Invariants :
 *  - SUPER_ADMIN + preuve MFA de session (`requireSuperAdmin`, route) + code
 *    MFA vérifié À LA REQUÊTE (`assertMfa`, comme `grantRole`) ;
 *  - deux administrateurs DISTINCTS, même proposition ; la cible ne s'approuve
 *    jamais elle-même ;
 *  - identité : demande de l'utilisateur dans le cycle, canal confirmé, et
 *    canal de preuve cité par l'administrateur = canal confirmé ;
 *  - historique : profil entré en récupération par le chemin contrôlé
 *    (`auth.profile.recovery_pending`) ;
 *  - type : 7 types en libre-service ; COOPERATIVE_ADMIN exige un nom de
 *    coopérative valide ;
 *  - organisation : création d'une organisation NOUVELLE seulement (aucun
 *    rattachement à une organisation existante) ; profil sans adhésion ni
 *    organisation antérieure ;
 *  - conflits : e-mail ou téléphone portés par un autre profil → refus ;
 *  - une transaction par étape, verrou du compte à attente bornée, audit
 *    STRICT (échec d'audit = annulation) ; répétition sans doublon.
 */
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { ApiError } from '../../shared/errors/ApiError.js';
import { borneAttenteVerrou } from '../../shared/verrous.js';
import { SELF_SERVICE_ACCOUNT_TYPES, CHAMPS_IDENTITE } from '../auth/auth.schema.js';
import { assertMfa } from '../auth/mfa.service.js';
import {
  creerEspaceDuCompte,
  STATUT_RECUPERATION,
  ACTIONS_RECUPERATION as A,
  auditerDansTransaction,
  verrouillerCompte,
  cycleDeRecuperation,
} from '../auth/auth.service.js';

/** Durée de validité d'une approbation en attente de la seconde. */
export const DUREE_APPROBATION_MS = 72 * 3600 * 1000;

export const approbationSchema = z
  .object({
    mfaCode: z.string().trim().min(6).max(14),
    accountType: z.enum(SELF_SERVICE_ACCOUNT_TYPES),
    cooperativeName: CHAMPS_IDENTITE.cooperativeName.optional(),
    /** Interdit : aucune récupération ne rattache à une organisation existante. */
    organizationId: z.never().optional(),
    preuves: z
      .object({
        canal: z.enum(['EMAIL', 'PHONE']),
        reference: z.string().trim().min(3).max(120),
      })
      .strict(),
    motif: z.string().trim().min(3).max(500),
  })
  .strict();

export const refusSchema = z.object({ mfaCode: z.string().trim().min(6).max(14), motif: z.string().trim().min(3).max(500) }).strict();

const proposition = (corps) => ({ accountType: corps.accountType, cooperativeName: corps.cooperativeName ?? null });
const memeProposition = (a, b) => a.accountType === b.accountType && (a.cooperativeName ?? null) === (b.cooperativeName ?? null);

/** État du dossier, calculé DANS la transaction (sous le verrou du compte). */
const lireDossier = async (tx, userId) => {
  const profil = await tx.profile.findUnique({
    where: { id: userId },
    include: { memberships: { select: { id: true } } },
  });
  const cycle = await cycleDeRecuperation(tx, userId);
  return { profil, ...cycle };
};

const controlerPreconditions = async (tx, dossier, req) => {
  const { profil } = dossier;
  if (!profil || profil.deletedAt) throw ApiError.notFound('Compte introuvable');
  if (profil.status !== STATUT_RECUPERATION) throw ApiError.conflict('Compte déjà traité : aucune récupération en attente');
  if (profil.id === req.user.id) throw ApiError.forbidden('Un administrateur ne traite pas sa propre récupération');
  // Historique : entrée en récupération par le chemin contrôlé uniquement.
  const entree = await tx.auditLog.findFirst({ where: { action: 'auth.profile.recovery_pending', resourceId: profil.id }, select: { id: true } });
  if (!entree) throw ApiError.conflict('Historique du compte incohérent : entrée en récupération non tracée');
  // Organisation : aucune adhésion ni organisation antérieure.
  const orgs = await tx.organization.count({ where: { createdBy: profil.id } });
  if (profil.memberships.length > 0 || orgs > 0) throw ApiError.conflict('Contexte organisationnel incohérent : le compte possède déjà une organisation');
};

const controlerIdentite = (dossier, corps) => {
  const demande = dossier.demande;
  if (!demande) throw ApiError.forbidden('Preuve d’identité insuffisante : aucune demande de l’utilisateur dans ce cycle');
  const canaux = demande.newValue?.canauxConfirmes ?? {};
  const confirme = corps.preuves.canal === 'EMAIL' ? canaux.email === true : canaux.phone === true;
  if (!confirme) throw ApiError.forbidden('Preuve d’identité insuffisante : le canal cité n’est pas confirmé pour ce compte');
};

const controlerType = (corps) => {
  if (corps.accountType === 'COOPERATIVE_ADMIN' && !corps.cooperativeName) {
    throw ApiError.badRequest('Type de compte incohérent : nom de coopérative requis', [{ field: 'cooperativeName', code: 'required' }]);
  }
  if (corps.accountType !== 'COOPERATIVE_ADMIN' && corps.cooperativeName) {
    throw ApiError.badRequest('Type de compte incohérent : nom de coopérative réservé à COOPERATIVE_ADMIN', [{ field: 'cooperativeName', code: 'not_allowed' }]);
  }
};

const controlerConflits = async (tx, profil) => {
  const occupe = await tx.profile.findFirst({
    where: { id: { not: profil.id }, OR: [{ email: profil.email }, ...(profil.phone ? [{ phone: profil.phone }] : [])] },
    select: { id: true },
  });
  if (occupe) throw ApiError.conflict('Conflit d’identité : l’adresse ou le téléphone est porté par un autre compte');
};

/**
 * Approbation. La première est enregistrée ; la seconde, d'un administrateur
 * DISTINCT et sur la MÊME proposition, résout le dossier dans la même
 * transaction. Toute répétition est refusée sans rien écrire.
 */
export const approuverRecuperation = async (userId, corps, req) => {
  // MFA vérifiée à la requête (fraîche), avant toute lecture du dossier.
  await assertMfa(req.user.id, corps.mfaCode);
  controlerType(corps);

  return prisma.$transaction(async (tx) => {
    await verrouillerCompte(tx, userId);
    const dossier = await lireDossier(tx, userId);
    await controlerPreconditions(tx, dossier, req);
    controlerIdentite(dossier, corps);
    await controlerConflits(tx, dossier.profil);

    const valides = dossier.approbations.filter((a) => Date.now() - a.createdAt.getTime() < DUREE_APPROBATION_MS);
    if (valides.some((a) => a.actorId === req.user.id)) {
      throw ApiError.conflict('Approbation déjà enregistrée pour cet administrateur : une seconde approbation doit venir d’un autre administrateur');
    }
    const prop = proposition(corps);
    const precedente = valides[0];
    if (precedente && !memeProposition(precedente.newValue?.proposition ?? {}, prop)) {
      throw ApiError.conflict('Proposition divergente de la première approbation : refuser le dossier puis recommencer');
    }

    if (!precedente) {
      await auditerDansTransaction(tx, {
        actorId: req.user.id, action: A.APPROUVE, resource: 'profiles', resourceId: userId, req,
        newValue: { proposition: prop, preuves: corps.preuves, motif: corps.motif, demandeId: dossier.demande.id },
      });
      return { etat: 'EN_ATTENTE_SECONDE_APPROBATION', approbations: 1 };
    }

    // Seconde approbation distincte : résolution atomique.
    await auditerDansTransaction(tx, {
      actorId: req.user.id, action: A.APPROUVE, resource: 'profiles', resourceId: userId, req,
      newValue: { proposition: prop, preuves: corps.preuves, motif: corps.motif, demandeId: dossier.demande.id },
    });
    const profil = dossier.profil;
    const { organization } = await creerEspaceDuCompte(tx, {
      profile: profil,
      accountType: prop.accountType,
      firstName: profil.firstName,
      lastName: profil.lastName,
      countryCode: profil.countryCode,
      cooperativeName: prop.cooperativeName,
    });
    await tx.profile.update({ where: { id: userId }, data: { status: 'ACTIVE' } });
    await auditerDansTransaction(tx, {
      actorId: req.user.id, action: A.RESOLU, resource: 'profiles', resourceId: userId, req,
      newValue: { approbateurs: [precedente.actorId, req.user.id], accountType: prop.accountType, organizationId: organization.id, demandeId: dossier.demande.id },
    });
    return { etat: 'RESOLU', approbations: 2, organizationId: organization.id };
  });
};

/** Refus : le compte reste bloqué, le cycle est clos (les approbations en cours tombent). */
export const refuserRecuperation = async (userId, corps, req) => {
  await assertMfa(req.user.id, corps.mfaCode);
  return prisma.$transaction(async (tx) => {
    await verrouillerCompte(tx, userId);
    const dossier = await lireDossier(tx, userId);
    await controlerPreconditions(tx, dossier, req);
    await auditerDansTransaction(tx, {
      actorId: req.user.id, action: A.REFUSE, resource: 'profiles', resourceId: userId, req,
      newValue: { motif: corps.motif, approbationsAnnulees: dossier.approbations.length },
    });
    return { etat: 'REFUSE' };
  });
};

/** Lecture du dossier (support) : aucune donnée d'authentification. */
export const lireRecuperation = async (userId) => prisma.$transaction(async (tx) => {
  const dossier = await lireDossier(tx, userId);
  if (!dossier.profil) throw ApiError.notFound('Compte introuvable');
  return {
    userId,
    statut: dossier.profil.status,
    demande: dossier.demande ? { le: dossier.demande.createdAt, canauxConfirmes: dossier.demande.newValue?.canauxConfirmes ?? {} } : null,
    approbations: dossier.approbations.map((a) => ({ administrateur: a.actorId, le: a.createdAt, proposition: a.newValue?.proposition ?? null })),
    debutCycle: dossier.debutCycle,
  };
});
