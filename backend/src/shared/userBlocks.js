/**
 * P-02 — blocage individuel : prédicats PR et PV (cadrage V3.11, § 4.1).
 *
 *  - PR (relation bloquée) : l'une des deux personnes bloque ACTUELLEMENT
 *    l'autre. Ne tient jamais compte des périodes. S'applique aux appels, à la
 *    prise de contact directe et aux signaux (saisie, présence, accusés).
 *  - PV (visibilité d'un message pour un lecteur L) : invisible si
 *    (i) L bloque actuellement l'expéditeur, ou (ii) le message appartient à une
 *    période expirée.
 *
 * ÉTAT D'IMPLÉMENTATION : seul PV (i) est appliqué ici. PV (ii) suppose les
 * structures de périodes de P02-MIG-06, dont les noms et le contrat relèvent
 * de P02-PRE-03 (non tranché) : il est SUSPENDU, aucune règle provisoire n'est
 * créée. Après un déblocage, les messages de la période restent donc visibles
 * (comportement existant) tant que PV (ii) n'est pas autorisé.
 *
 * Le calcul se fait à chaque requête (INV-15) : aucune dépendance à un job.
 */
import { prisma } from '../config/prisma.js';

/** DC-A9 — nombre maximal de blocages actifs par utilisateur. */
export const MAX_BLOCAGES_ACTIFS = 500;

const uniques = (ids) => [...new Set((ids ?? []).filter(Boolean).map(String))];

/** Identifiants des utilisateurs que `lecteurId` bloque actuellement (PV i). */
export const utilisateursBloquesPar = async (lecteurId, db = prisma) => {
  if (!lecteurId) return [];
  const lignes = await db.userBlock.findMany({
    where: { blockerId: lecteurId },
    select: { blockedId: true },
  });
  return lignes.map((l) => l.blockedId);
};

/**
 * Identifiants, parmi `candidats`, des utilisateurs qui bloquent actuellement
 * `expediteurId`. Sert à écarter ces lecteurs d'une diffusion de contenu
 * (PV i, § 4.5.1) et des notifications portant ce contenu (§ 4.5.2).
 * Sans `candidats`, renvoie tous les bloqueurs de l'expéditeur.
 */
export const bloqueursDe = async (expediteurId, candidats = null, db = prisma) => {
  if (!expediteurId) return [];
  const filtre = candidats ? uniques(candidats) : null;
  if (filtre && filtre.length === 0) return [];
  const lignes = await db.userBlock.findMany({
    where: { blockedId: expediteurId, ...(filtre ? { blockerId: { in: filtre } } : {}) },
    select: { blockerId: true },
  });
  return lignes.map((l) => l.blockerId);
};

/** PR — vrai si l'un des deux bloque actuellement l'autre. */
export const relationBloquee = async (a, b, db = prisma) => {
  if (!a || !b || a === b) return false;
  const ligne = await db.userBlock.findFirst({
    where: {
      OR: [
        { blockerId: a, blockedId: b },
        { blockerId: b, blockedId: a },
      ],
    },
    select: { id: true },
  });
  return Boolean(ligne);
};

/**
 * PR en lot — sous-ensemble de `autres` en relation bloquée avec `userId`,
 * dans un sens ou dans l'autre.
 */
export const relationsBloquees = async (userId, autres, db = prisma) => {
  const cibles = uniques(autres).filter((id) => id !== userId);
  if (!userId || cibles.length === 0) return new Set();
  const lignes = await db.userBlock.findMany({
    where: {
      OR: [
        { blockerId: userId, blockedId: { in: cibles } },
        { blockedId: userId, blockerId: { in: cibles } },
      ],
    },
    select: { blockerId: true, blockedId: true },
  });
  return new Set(lignes.map((l) => (l.blockerId === userId ? l.blockedId : l.blockerId)));
};

/**
 * Tous les utilisateurs en relation bloquée avec `userId` (dans les deux sens).
 * Sert aux signaux diffusés dans un salon (PR, § 4.5.1 point 5).
 */
export const toutesRelationsBloquees = async (userId, db = prisma) => {
  if (!userId) return [];
  const lignes = await db.userBlock.findMany({
    where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    select: { blockerId: true, blockedId: true },
  });
  return uniques(lignes.map((l) => (l.blockerId === userId ? l.blockedId : l.blockerId)));
};

/**
 * P02-BLK-08 (QC-14, AC-7) — compte DELETED : relations de blocage supprimées
 * dans les deux sens ; l'audit des blocages passés est conservé (DC-A10). Un
 * compte SUSPENDED garde ses relations. À appeler dans la transaction de
 * suppression du compte.
 */
export const supprimerRelationsDuCompte = (tx, userId) =>
  tx.userBlock.deleteMany({ where: { OR: [{ blockerId: userId }, { blockedId: userId }] } });

/**
 * Filtre Prisma `Message` pour un lecteur : PV (i) seulement (voir l'en-tête).
 * Renvoie `{}` si le lecteur ne bloque personne.
 */
export const filtreMessagesVisibles = (bloquesParLecteur) =>
  bloquesParLecteur && bloquesParLecteur.length > 0
    ? { senderId: { notIn: bloquesParLecteur } }
    : {};
