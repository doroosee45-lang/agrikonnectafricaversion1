/**
 * Exigences CDC couvertes : MSG-01, MSG-02, MSG-03, MSG-04.
 *
 * Chaque identifiant renvoie à la règle appliquée dans ce fichier ; la preuve
 * exécutable correspondante est référencée dans `tests/` (voir docs/TRACEABILITY.md).
 */
import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { supabaseAdmin } from '../../config/supabase.js';
import { env } from '../../config/env.js';
import { ApiError } from '../../shared/errors/ApiError.js';
import { isClientId, resolveId } from '../../shared/ids.js';
import { estCleDeLOrganisation, estCleStockageConforme, prefixeStockage } from '../../shared/storageKeys.js';
import { logger } from '../../shared/http/logger.js';
import { audit } from '../../shared/audit.js';
import { notifyMany } from '../../shared/events.js';
import { ensureBusinessConversationDetaille, cleVerrouSujet, SUBJECT_TYPES } from '../../shared/conversations.js';
import { borneAttenteVerrou } from '../../shared/verrous.js';
import {
  emitToConversation,
  emitToConversationExcept,
  emitToOrganizations,
  retirerOrganisationDuFil,
} from '../../realtime/bus.js';
import {
  bloqueursDe,
  filtreMessagesVisibles,
  relationBloquee,
  toutesRelationsBloquees,
  utilisateursBloquesPar,
} from '../../shared/userBlocks.js';

/**
 * P-02 / AC-13 (P02-I-5) — accusés masqués dans les deux sens : `readBy` ne
 * révèle pas, à un lecteur, la lecture d'une personne avec qui il est en
 * relation bloquée (PR). Simple masquage de la réponse : rien n'est modifié en base.
 */
const masquerAccuses = (messages, relations) => {
  if (!relations || relations.size === 0) return messages;
  return messages.map((m) => ({ ...m, readBy: (m.readBy ?? []).filter((id) => !relations.has(id)) }));
};

/**
 * MSG-01 → MSG-04 — Messagerie rattachée à un objet métier.
 *
 * Règles :
 *  - aucune conversation « libre » : `subjectType` + `subjectId` obligatoires ;
 *  - les participants doivent être parties au dossier ;
 *  - un message n'est jamais supprimé (signalement conservé pour modération) ;
 *  - pagination par curseur (`before`) adaptée au défilement d'un fil ;
 *  - les accusés de lecture sont stockés par utilisateur (`readBy`).
 */

/**
 * Délégué Prisma par type d'objet métier. Résolu **au moment de l'appel**
 * (`prisma[name]`) et non à l'import, pour rester testable avec un double.
 */
const SUBJECT_MODEL = {
  LISTING: 'listing',
  ORDER: 'order',
  TRANSPORT: 'transportRequest',
  DISPUTE: 'dispute',
  PROJECT: 'project',
};

/** Champs qui identifient une partie selon le type de dossier. */
const partiesOf = (subject) =>
  [
    subject.organizationId,
    subject.buyerOrgId,
    subject.sellerOrgId,
    subject.requesterOrgId,
    subject.openedByOrgId,
    subject.ownerOrgId,
  ].filter(Boolean);

/**
 * Annuaire de la messagerie (audit M-08).
 *
 * Avant : toute organisation du pays était listée, avec le prénom et le nom
 * d'un de ses membres (jointure `profiles`) — un annuaire nominatif ouvert à
 * tout compte. Désormais :
 * - seules les organisations dont le profil public est ACTIVÉ
 *   (`settings.publicProfile = true`, même règle que les pages publiques)
 *   sont listées aux comptes ordinaires ; les administrateurs de la plateforme
 *   (modération) voient toutes les organisations actives ;
 * - le nom affiché est celui de l'organisation, jamais celui d'une personne.
 */
export const listContacts = async (req) => {
  const myOrgId = req.tenant.organizationId;
  const myCountry = req.tenant.organization?.countryCode ?? "";
  const isPlatformAdmin = (req.tenant.effectiveRoles ?? []).some((r) => ["SUPER_ADMIN", "ADMIN", "MODERATOR"].includes(r));

  const rows = isPlatformAdmin
    ? await prisma.$queryRaw`
        SELECT o.id, o.name AS "orgName", o.type::text AS type, o.country_code AS "countryCode"
        FROM organizations o
        WHERE o.deleted_at IS NULL AND o.id <> ${myOrgId}
        ORDER BY o.name ASC
        LIMIT 100
      `
    : await prisma.$queryRaw`
        SELECT o.id, o.name AS "orgName", o.type::text AS type, o.country_code AS "countryCode"
        FROM organizations o
        WHERE o.deleted_at IS NULL
          AND o.id <> ${myOrgId}
          AND o.country_code = ${myCountry}
          AND (o.settings ->> 'publicProfile') = 'true'
        ORDER BY o.name ASC
        LIMIT 100
      `;

  return rows
    .map((r) => ({
      id: r.id,
      name: r.orgName,
      agency: r.orgName,
      role: r.type,
      type: r.type,
      countryCode: r.countryCode,
      avatarUrl: null,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
};

const validateAllowedOrgs = async (orgIds, req) => {
  const myCountry = req?.tenant?.organization?.countryCode;
  const isPlatformAdmin = (req?.tenant?.effectiveRoles ?? []).some((r) => ["SUPER_ADMIN", "ADMIN", "MODERATOR"].includes(r));
  return prisma.organization.findMany({
    where: { id: { in: orgIds }, deletedAt: null, ...(!isPlatformAdmin && myCountry ? { countryCode: myCountry } : {}) },
    select: { id: true, name: true },
  });
};

const loadSubject = async (subjectType, subjectId, organizationId, participantOrgIds = [], req = null) => {
  if (subjectType === "DIRECT" || subjectType === "GROUP") {
    const others = await validateAllowedOrgs(participantOrgIds, req);
    if (others.length === 0) throw ApiError.forbidden("Destinataire introuvable ou hors de votre périmètre géographique autorisé");
    return { subject: { id: subjectId }, parties: [...new Set([organizationId, ...others.map((o) => o.id)])] };
  }
  if (!SUBJECT_TYPES.includes(subjectType)) {
    throw ApiError.badRequest(`Objet métier invalide. Valeurs acceptées : ${SUBJECT_TYPES.join(', ')}`);
  }
  /*
   * `ORGANIZATION`, `COOPERATIVE` et `FARM` sont acceptés par le schéma mais
   * n'ont aucun modèle associé : `prisma[undefined]` levait une TypeError et la
   * route répondait 500. Refus explicite tant qu'aucune règle de parties n'est
   * spécifiée pour ces objets.
   */
  if (!SUBJECT_MODEL[subjectType]) {
    throw ApiError.badRequest(`Conversation sur un objet « ${subjectType} » non prise en charge`, [
      { field: 'subjectType', code: 'unsupported' },
    ]);
  }

  const subject = await prisma[SUBJECT_MODEL[subjectType]].findUnique({ where: { id: subjectId } });
  if (!subject) throw ApiError.notFound('Objet métier introuvable');

  const parties = partiesOf(subject);
  if (!parties.includes(organizationId)) throw ApiError.notFound('Objet métier introuvable');

  return { subject, parties: [...new Set(parties)] };
};

const estUrl = (valeur) => /^https?:\/\//i.test(valeur);

export { prefixeStockage };

/**
 * Validation des pièces jointes d'un NOUVEAU message (A3).
 *
 *  - seules les clés de stockage produites par le serveur sont acceptées
 *    (`shared/storageKeys.js`) : `..`, segments vides, formes libres refusés ;
 *  - URL externes refusées (hameçonnage, fuite d'adresse IP au préchargement,
 *    contenu non contrôlé) : aucun client V1 n'en produit ;
 *  - la clé doit appartenir à l'organisation de l'EXPÉDITEUR (D3) : la lecture
 *    du fil signe ces clés pour les destinataires.
 * Les pièces jointes déjà enregistrées ne sont pas modifiées (voir signature).
 */
export const assertAttachments = (attachments = [], senderOrgId = null) => {
  if (!Array.isArray(attachments)) {
    throw ApiError.badRequest('Pièces jointes invalides (liste attendue)', [{ field: 'attachments', code: 'invalid' }]);
  }
  for (const attachment of attachments) {
    if (typeof attachment === 'string' && estUrl(attachment)) {
      throw ApiError.badRequest(
        'Pièce jointe refusée : les liens externes ne sont pas acceptés (dépose le fichier sur la plateforme)',
        [{ field: 'attachments', code: 'external_url_refused' }],
      );
    }
    if (!estCleStockageConforme(attachment)) {
      throw ApiError.badRequest(
        `Pièce jointe invalide : ${String(attachment).slice(0, 40)}… (clé de stockage de la plateforme attendue)`,
        [{ field: 'attachments', code: 'invalid_storage_key' }],
      );
    }
    if (senderOrgId && !estCleDeLOrganisation(attachment, senderOrgId)) {
      throw ApiError.badRequest(
        'Pièce jointe refusée : ce fichier n\'appartient pas à ton organisation',
        [{ field: 'attachments', code: 'foreign_storage_key' }],
      );
    }
  }
  return attachments;
};

/** Bucket d'une clé : `<org>/documents/…` → privé, `<org>/media/…` → médias. */
const bucketDeCle = (cle) =>
  cle.split('/')[1] === 'documents' ? env.SUPABASE_BUCKET_PRIVATE : env.SUPABASE_BUCKET_MEDIA;

/**
 * Ajoute `attachmentUrls` (aligné sur `attachments`) : URL signée fraîche pour
 * chaque clé CONFORME appartenant à une organisation PARTICIPANTE ; `null`
 * sinon. Compatibilité des données antérieures (A3) : `attachments` est
 * renvoyé tel quel, mais une ancienne URL externe ou une clé non conforme
 * (traversée, forme libre) n'est jamais signée ni relayée comme lien.
 * Ne fait jamais échouer la lecture du fil.
 */
export const signerPiecesJointes = async (messages, participantOrgIds = []) => {
  const parBucket = new Map();
  for (const message of messages) {
    for (const piece of message.attachments ?? []) {
      // A3-X : seule une clé de l'organisation EXPÉDITRICE (participante) est signée.
      // Une clé d'un autre participant, présente dans un ancien message, ne l'est jamais.
      if (!participantOrgIds.includes(message.senderOrgId) || !estCleDeLOrganisation(piece, message.senderOrgId)) continue;
      const bucket = bucketDeCle(piece);
      if (!parBucket.has(bucket)) parBucket.set(bucket, new Set());
      parBucket.get(bucket).add(piece);
    }
  }

  const signees = new Map();
  if (supabaseAdmin && parBucket.size > 0) {
    for (const [bucket, cles] of parBucket) {
      try {
        const { data, error } = await supabaseAdmin.storage
          .from(bucket)
          .createSignedUrls([...cles], env.SIGNED_URL_TTL_SECONDS);
        if (error) throw error;
        for (const entree of data ?? []) {
          if (entree?.signedUrl && entree.path) signees.set(entree.path, entree.signedUrl);
        }
      } catch (erreur) {
        logger.warn('[messaging] signature des pièces jointes impossible :', erreur?.message ?? erreur);
      }
    }
  }

  return messages.map((message) => ({
    ...message,
    attachmentUrls: (message.attachments ?? []).map((piece) =>
      participantOrgIds.includes(message.senderOrgId) && estCleDeLOrganisation(piece, message.senderOrgId)
        ? signees.get(piece) ?? null
        : null,
    ),
  }));
};

export const startConversation = async ({ subjectType, subjectId, participantOrgIds = [], firstMessage }, req) => {
  const { parties } = await loadSubject(subjectType, subjectId, req.tenant.organizationId, participantOrgIds, req);

  const participants = [...new Set([req.tenant.organizationId, ...participantOrgIds])];
  if (participants.length < 2) {
    throw ApiError.badRequest('Une conversation requiert au moins deux organisations participantes');
  }
  if (participants.some((p) => !parties.includes(p))) {
    throw ApiError.forbidden('Chaque participant doit être partie à l\'objet métier');
  }

  const existing = await prisma.conversation.findFirst({
    where: { subjectType, subjectId, participantOrgIds: { hasEvery: participants }, status: 'OPEN' },
  });
  if (existing) return { conversation: existing, replayed: true };

  // TX-2 : création sérialisée par sujet ; `created` faux si une requête
  // concurrente l'a créé entre-temps (alors : rejeu, ni audit ni émission).
  const { conversation, created } = await ensureBusinessConversationDetaille({
    subjectType,
    subjectId,
    participantOrgIds: participants,
    firstMessage: firstMessage ? String(firstMessage).trim() : null,
    actorUserId: req.user.id,
    // Audit M-01 : trace écrite dans la transaction de création.
    surCreation: (cree, tx) => audit({
      actorId: req.user.id,
      action: 'conversation.create',
      resource: 'conversations',
      resourceId: cree.id,
      req,
      newValue: { subjectType, subjectId, participants },
      db: tx,
    }),
  });
  if (!created) return { conversation, replayed: true };

  if (firstMessage) {
    // P02-BLK-05 — l'aperçu porte du contenu : PV par destinataire avant diffusion.
    emitToConversationExcept(conversation.id, 'message:new', {
      conversationId: conversation.id,
      preview: String(firstMessage).slice(0, 120),
    }, await bloqueursDe(req.user.id));
    emitToOrganizations(participants.filter((p) => p !== req.tenant.organizationId), 'conversation:new', {
      conversationId: conversation.id,
      subjectType,
      subjectId,
    });
  }

  return { conversation, replayed: false };
};


/**
 * TX-3 — identité d'un groupe, comparée de façon déterministe.
 *
 * Attributs qui déterminent l'identité (règle EXISTANTE, inchangée) :
 *  - le type `GROUP` et le statut `OPEN` ;
 *  - le nom, sans les espaces de début et de fin (`subjectId = GRP:<nom>`),
 *    sensible à la casse et aux espaces internes ;
 *  - l'organisation administratrice (`participantOrgIds[0]`) ;
 *  - l'ENSEMBLE des organisations membres, comparé comme un ensemble
 *    mathématique : ordre indifférent, identifiants normalisés (`trim`), et
 *    doublons TOLÉRÉS. Un tableau stocké `[A, B, B]` désigne les membres
 *    {A, B} : il est identique à une demande {A, B}. Une organisation ne peut
 *    pas être membre « deux fois » (aucun rôle ni droit n'est attaché à la
 *    répétition) ; `addGroupMember` déduplique déjà. Les données ne sont ni
 *    corrigées ni nettoyées. À ARBITRER si les doublons stockés devaient au
 *    contraire rendre le groupe invalide.
 * La description n'en fait pas partie. Les membres comparés sont ceux
 * AUTORISÉS par `validateAllowedOrgs` (les autres sont écartés en amont,
 * comportement préexistant). Toute autre règle (casse, espaces internes,
 * unicité en base) relève d'une décision métier non prise : aucune contrainte
 * d'unicité n'est ajoutée.
 */
const normaliserIdsOrg = (ids) => [...new Set(ids.map((id) => String(id ?? '').trim()).filter(Boolean))];
const memesMembres = (a, b) => {
  const x = normaliserIdsOrg(a).sort();
  const y = normaliserIdsOrg(b).sort();
  return x.length === y.length && x.every((id, i) => id === y[i]);
};
/** Clé du verrou : l'administrateur en fait partie (deux locataires ne s'attendent plus). */
export const cleVerrouGroupe = (adminOrgId, nom) => cleVerrouSujet('GROUP', `${String(adminOrgId).trim()}:${nom}`);

export const createGroup = async ({ name, description, participantOrgIds = [] }, req) => {
  const admin = String(req.tenant.organizationId).trim();
  /*
   * D2 — création PARTIELLE autorisée : les participants non retenus sont
   * renvoyés au client (`rejectedParticipantOrgIds`, identifiants qu'IL a
   * envoyés, normalisés et dédupliqués), SANS motif : la réponse ne permet pas
   * de savoir si une organisation existe, est supprimée, ni son pays.
   * L'administrateur lui-même n'est jamais compté comme participant demandé.
   * Aucun participant retenu → aucun groupe (un groupe réduit au créateur est
   * inutilisable) : refus, comme avant.
   */
  const demandes = normaliserIdsOrg(participantOrgIds).filter((id) => id !== admin);
  const allowed = demandes.length ? await validateAllowedOrgs(demandes, req) : [];
  const retenus = new Set(allowed.map((o) => o.id));
  const rejectedParticipantOrgIds = demandes.filter((id) => !retenus.has(id));
  if (allowed.length === 0) throw ApiError.forbidden("Aucun membre autorisé sélectionné");
  // L'administrateur reste en tête (`participantOrgIds[0]` = administrateur).
  const participants = normaliserIdsOrg([admin, ...allowed.map((o) => o.id)]);
  const intro = description?.trim() ? `Groupe « ${name.trim()} » créé — ${description.trim()}` : `Groupe « ${name.trim()} » créé`;
  const subjectId = `GRP:${name.trim()}`;

  /*
   * Rejeu (double envoi) : on ne renvoie un groupe existant que s'il est
   * IDENTIQUE — même nom, même administrateur (premier participant), mêmes
   * membres. `ensureBusinessConversation` cherche un sur-ensemble
   * (`hasEvery`) : créer « Famille » avec A et B renvoyait le « Famille »
   * d'un autre administrateur contenant aussi C, et les messages partaient à
   * un membre que le créateur n'avait pas choisi.
   */
  // TX-2 (étude createGroup) : recherche du groupe identique et création dans
  // UNE transaction, sérialisée par un verrou. Sans cela, deux envois
  // simultanés créaient deux groupes identiques.
  // TX-3 : la clé du verrou inclut l'organisation administratrice
  // (`conversation:GROUP:<admin>:GRP:<nom>`). Deux groupes identiques ont
  // forcément le même administrateur : l'exclusion est conservée, et deux
  // locataires distincts ne se sérialisent plus entre eux.
  const { conversation, created } = await prisma.$transaction(async (tx) => {
    // Attente bornée (shared/verrous.js) : au-delà, 503 DB_LOCK_TIMEOUT réessayable, la connexion est rendue.
    await borneAttenteVerrou(tx);
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${cleVerrouGroupe(admin, subjectId)}, 0))`;
    const candidats = await tx.conversation.findMany({
      where: { subjectType: "GROUP", subjectId, status: "OPEN", participantOrgIds: { hasEvery: participants } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    // Comparaison d'ENSEMBLES normalisés et triés (et plus seulement du nombre
    // de membres) : un membre en plus ou en moins → groupe différent ; un
    // doublon stocké ou un identifiant non normalisé ne change pas l'ensemble
    // (doublons tolérés, voir la règle ci-dessus). Premier créé = déterministe.
    const identique = candidats.find(
      (c) => String(c.participantOrgIds[0] ?? '').trim() === admin && memesMembres(c.participantOrgIds, participants),
    );
    if (identique) return { conversation: identique, created: false };

    const cree = await tx.conversation.create({
      data: { id: resolveId(), subjectType: "GROUP", subjectId, participantOrgIds: participants, status: "OPEN" },
    });
    await tx.message.create({
      data: {
        id: resolveId(),
        conversationId: cree.id,
        senderId: req.user.id,
        senderOrgId: req.tenant.organizationId,
        body: intro,
        attachments: [],
        readBy: [req.user.id],
      },
    });
    await audit({
      actorId: req.user.id,
      action: "conversation.create",
      resource: "conversations",
      resourceId: cree.id,
      req,
      newValue: { subjectType: "GROUP", subjectId, participants },
      db: tx,
    });
    return { conversation: cree, created: true };
  });
  /*
   * D3 — création et réutilisation distinguées : `reused` (la route répond
   * 200 si réutilisé, 201 si créé). D2 — `partial` et la liste des non-retenus.
   * `participantOrgIds` est celui ENREGISTRÉ (réponse fidèle à la base).
   */
  const resultat = { ...conversation, reused: !created, partial: rejectedParticipantOrgIds.length > 0, rejectedParticipantOrgIds };
  if (!created) return resultat;

  emitToOrganizations(participants.filter((id) => id !== req.tenant.organizationId), "conversation:new", { conversationId: conversation.id, subjectType: "GROUP", title: name.trim() });
  return resultat;
};

/**
 * TX-3 §7.4 — modification des membres SÉRIALISÉE avec la création : même
 * verrou d'identité que `createGroup` (administrateur + nom), attente bornée,
 * puis relecture du groupe DANS la transaction. Avant : lecture puis écriture
 * du tableau entier hors transaction — 6 ajouts simultanés confirmés (200)
 * n'en gardaient que 2 (perte de mise à jour), et une création identique
 * pouvait réutiliser un groupe en cours de modification.
 * `transformer(membres)` renvoie la nouvelle liste, ou `null` si rien ne change.
 */
const modifierMembresGroupe = async (conversationId, req, controler, transformer, auditer) => {
  const conv = await prisma.conversation.findUnique({ where: { id: conversationId } });
  if (!conv || conv.subjectType !== "GROUP" || !conv.participantOrgIds.includes(req.tenant.organizationId)) throw ApiError.notFound("Groupe introuvable");
  return prisma.$transaction(async (tx) => {
    await borneAttenteVerrou(tx);
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${cleVerrouGroupe(conv.participantOrgIds[0], conv.subjectId)}, 0))`;
    const actuel = await tx.conversation.findUnique({ where: { id: conversationId } });
    if (!actuel || actuel.subjectType !== "GROUP" || !actuel.participantOrgIds.includes(req.tenant.organizationId)) throw ApiError.notFound("Groupe introuvable");
    controler(actuel);
    const membres = transformer(actuel.participantOrgIds);
    if (!membres) return { conversation: actuel, modifie: false };
    const conversation = await tx.conversation.update({ where: { id: conversationId }, data: { participantOrgIds: membres } });
    // Audit M-01 : la trace partage la transaction de la modification.
    await auditer(tx);
    return { conversation, modifie: true };
  });
};

const estAdministrateurGroupe = (conv, req) =>
  conv.participantOrgIds[0] === req.tenant.organizationId || (req.tenant.effectiveRoles ?? []).some((r) => ["SUPER_ADMIN", "ADMIN", "MODERATOR"].includes(r));

export const addGroupMember = async (conversationId, orgId, req) => {
  // Ordre des contrôles inchangé : groupe (404) et administrateur (403) AVANT
  // l'organisation ajoutée, pour qu'un non-membre ne puisse rien sonder.
  const prealable = await prisma.conversation.findUnique({ where: { id: conversationId } });
  if (!prealable || prealable.subjectType !== "GROUP" || !prealable.participantOrgIds.includes(req.tenant.organizationId)) throw ApiError.notFound("Groupe introuvable");
  if (!estAdministrateurGroupe(prealable, req)) throw ApiError.forbidden("Seul l'administrateur du groupe peut ajouter des membres");
  const allowed = await validateAllowedOrgs([orgId], req);
  if (allowed.length === 0) throw ApiError.forbidden("Organisation non autorisée");
  const { conversation, modifie } = await modifierMembresGroupe(
    conversationId,
    req,
    (conv) => { if (!estAdministrateurGroupe(conv, req)) throw ApiError.forbidden("Seul l'administrateur du groupe peut ajouter des membres"); },
    (membres) => (membres.includes(orgId) ? null : [...new Set([...membres, orgId])]),
    (tx) => audit({
      actorId: req.user.id,
      action: 'conversation.member.add',
      resource: 'conversations',
      resourceId: conversationId,
      req,
      newValue: { addedOrganizationId: orgId },
      db: tx,
    }),
  );
  // Membre déjà présent : aucun effet, aucun message système répété.
  if (!modifie) return conversation;
  await postMessage(conversationId, { body: `+ ${allowed[0].name} a rejoint le groupe`, attachments: [] }, req);
  // Le nouveau membre n'est dans aucune room de ce fil : on le prévient pour
  // qu'il la rejoigne (`conversation:join`, qui revérifie l'appartenance).
  emitToOrganizations([orgId], 'conversation:new', { conversationId, subjectType: 'GROUP', title: conversation.subjectId?.startsWith('GRP:') ? conversation.subjectId.slice(4) : null });
  return conversation;
};

export const removeGroupMember = async (conversationId, orgId, req) => {
  const { conversation: updated, modifie } = await modifierMembresGroupe(
    conversationId,
    req,
    (conv) => {
      if (!estAdministrateurGroupe(conv, req) && orgId !== req.tenant.organizationId) throw ApiError.forbidden("Seul l'administrateur du groupe peut retirer un membre");
      if (orgId === conv.participantOrgIds[0]) throw ApiError.badRequest("L'administrateur principal ne peut pas être retiré");
    },
    (membres) => (membres.includes(orgId) ? membres.filter((id) => id !== orgId) : null),
    (tx) => audit({
      actorId: req.user.id,
      action: 'conversation.member.remove',
      resource: 'conversations',
      resourceId: conversationId,
      req,
      newValue: { removedOrganizationId: orgId },
      db: tx,
    }),
  );
  // Organisation déjà absente : aucun effet, aucune trace répétée.
  if (!modifie) return updated;
  const restants = updated.participantOrgIds;
  /*
   * Le retrait doit aussi valoir en temps réel : sans cela, les sockets de
   * l'organisation retirée restaient dans la room et continuaient de recevoir
   * le contenu des nouveaux messages jusqu'à leur déconnexion.
   */
  await retirerOrganisationDuFil(conversationId, orgId, restants);
  return updated;
};

/**
 * Colonnes de `conversations` lues par la liste et le fil : celles du socle,
 * présentes dans toute base de production. Les colonnes P-02
 * (`initiator_user_id`, `target_user_id`, migration 20261204120400) ne sont
 * pas lues ici : une base où cette migration manque répondait 500 (P2022,
 * colonne inexistante) sur ces deux lectures. Elles restent utilisées à la
 * création d'une conversation directe.
 */
export const COLONNES_CONVERSATION = {
  id: true,
  subjectType: true,
  subjectId: true,
  participantOrgIds: true,
  status: true,
  createdAt: true,
  updatedAt: true,
};

/** Message tolérant aux anciennes données (tableaux NULL en base). */
const messageTolerant = (m) => (m ? { ...m, readBy: m.readBy ?? [], attachments: m.attachments ?? [] } : m);

export const listConversations = async (query, req) => {
  const { page, limit } = query;
  const where = { participantOrgIds: { has: req.tenant.organizationId } };
  // P02-BLK-04 — PV (i) : dernier message et non-lus calculés sur les seuls messages visibles.
  const visibles = filtreMessagesVisibles(await utilisateursBloquesPar(req.user.id));

  const [items, total] = await Promise.all([
    prisma.conversation.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { updatedAt: 'desc' },
      select: { ...COLONNES_CONVERSATION, messages: { where: visibles, orderBy: { createdAt: 'desc' }, take: 1 } },
    }),
    prisma.conversation.count({ where }),
  ]);

  // Comptage réel des non-lus par conversation (une seule requête groupée)
  const unreadGroups = await prisma.message.groupBy({
    by: ['conversationId'],
    where: {
      conversationId: { in: items.map((c) => c.id) },
      senderOrgId: { not: req.tenant.organizationId },
      NOT: { readBy: { has: req.user.id } },
      ...visibles,
    },
    _count: { _all: true },
  });
  const unreadByConversation = new Map(unreadGroups.map((g) => [g.conversationId, g._count._all]));

  const allOrgIds = [...new Set(items.flatMap((c) => c.participantOrgIds ?? []).filter(Boolean))];
  const orgRows = allOrgIds.length > 0
    ? await prisma.$queryRaw`SELECT id, name, type::text AS type, country_code AS "countryCode", NULL AS "avatarUrl" FROM organizations WHERE id = ANY(${allOrgIds}::text[])`
    : [];
  const orgMap = new Map(orgRows.map((o) => [o.id, o]));
  const relations = new Set(await toutesRelationsBloquees(req.user.id));
  return {
    items: items.map((brute) => {
      // Anciennes données : participants ou messages NULL en base → listes vides.
      const conversation = {
        ...brute,
        participantOrgIds: brute.participantOrgIds ?? [],
        messages: (brute.messages ?? []).map(messageTolerant),
      };
      const unread = unreadByConversation.get(conversation.id) ?? 0;
      const otherIds = conversation.participantOrgIds.filter((id) => id !== req.tenant.organizationId);
      const participants = conversation.participantOrgIds.map((id) => orgMap.get(id) ?? { id, name: "Membre", type: "INDIVIDUAL", countryCode: "", avatarUrl: null });
      const primaryPeer = orgMap.get(otherIds[0]) ?? participants[0];
      const isGroup = conversation.subjectType === "GROUP";
      const title = isGroup && conversation.subjectId?.startsWith("GRP:") ? conversation.subjectId.slice(4) : isGroup ? (conversation.subjectId || "Groupe") : (primaryPeer?.name ?? "Discussion");
      const { messages: _messagesVisibles, ...sansMessages } = conversation;
      return {
        ...sansMessages,
        messages: _messagesVisibles.map((m) => masquerAccuses([m], relations)[0]),
        title,
        subtitle: isGroup ? `${participants.length} participants` : `${primaryPeer?.type ?? "ACTIF"} · ${primaryPeer?.countryCode ?? ""}`,
        avatarUrl: isGroup ? null : (primaryPeer?.avatarUrl ?? null),
        adminOrgId: isGroup ? conversation.participantOrgIds[0] : null,
        participants,
        unread,
        unreadCount: unread,
        lastMessage: conversation.messages[0]
          ? masquerAccuses([conversation.messages[0]], relations)[0]
          : null,
        otherParticipants: otherIds,
      };
    }),
    total,
    page,
    limit,
    totalUnread: [...unreadByConversation.values()].reduce((acc, n) => acc + n, 0),
  };
};

/**
 * Messages d'une conversation.
 * Pagination par curseur : `?before=<ISO>&limit=30` pour remonter le fil.
 */
export const listMessages = async (conversationId, query, req) => {
  const conversation = await prisma.conversation.findUnique({ where: { id: conversationId }, select: COLONNES_CONVERSATION });
  if (!conversation || !(conversation.participantOrgIds ?? []).includes(req.tenant.organizationId)) {
    throw ApiError.notFound('Conversation introuvable');
  }

  const limit = Math.min(Number(query.limit ?? 30), 100);
  const before = query.before ? new Date(query.before) : null;
  // P02-BLK-04 — PV (i), calculé à chaque requête (INV-15).
  const visibles = filtreMessagesVisibles(await utilisateursBloquesPar(req.user.id));

  const rows = await prisma.message.findMany({
    where: {
      conversationId,
      ...(before && !Number.isNaN(before.getTime()) ? { createdAt: { lt: before } } : {}),
      ...visibles,
    },
    orderBy: { createdAt: 'desc' },
    take: limit + 1,
  });

  const hasMore = rows.length > limit;
  const items = rows.slice(0, limit).reverse().map(messageTolerant);

  // Accusé de lecture : une seule écriture pour tous les messages non lus
  // (P-02 : seulement les messages VISIBLES pour ce lecteur).
  await prisma.message.updateMany({
    where: {
      conversationId,
      senderOrgId: { not: req.tenant.organizationId },
      NOT: { readBy: { has: req.user.id } },
      ...visibles,
    },
    data: { readBy: { push: req.user.id } },
  });

  // P02-BLK-06 (AC-13) — l'accusé est un signal : PR, dans les deux sens.
  const relations = new Set(await toutesRelationsBloquees(req.user.id));
  if (items.length > 0) {
    emitToConversationExcept(conversationId, 'message:read', {
      conversationId,
      userId: req.user.id,
      organizationId: req.tenant.organizationId,
    }, [...relations]);
  }

  // Les messages renvoyés reflètent l'accusé de lecture que l'on vient d'écrire
  const withReadReceipt = await signerPiecesJointes(
    masquerAccuses(items, relations).map((message) =>
      message.readBy?.includes(req.user.id) || message.senderOrgId === req.tenant.organizationId
        ? message
        : { ...message, readBy: [...(message.readBy ?? []), req.user.id] },
    ),
    conversation.participantOrgIds ?? [],
  );

  return {
    conversation: {
      id: conversation.id,
      subjectType: conversation.subjectType,
      subjectId: conversation.subjectId,
      status: conversation.status,
      participants: conversation.participantOrgIds ?? [],
    },
    items: withReadReceipt,
    hasMore,
    nextCursor: hasMore && items.length > 0 ? items[0].createdAt.toISOString() : null,
  };
};

/**
 * Réémission idempotente (`localTempId`, envoi hors ligne) : on ne renvoie un
 * message existant QUE s'il appartient à ce fil et à cet expéditeur. Un même
 * identifiant déjà pris ailleurs est un conflit (409), jamais un 500 ni une
 * fuite du message d'autrui.
 */
const rejouerSiDejaRecu = async (localTempId, conversationId, req) => {
  if (!localTempId) return null;
  const existing = await prisma.message.findUnique({ where: { id: localTempId } });
  if (!existing) return null;
  if (existing.conversationId === conversationId && existing.senderId === req.user.id) return existing;
  throw ApiError.conflict('Identifiant de message déjà utilisé');
};

export const postMessage = async (conversationId, { body, attachments, localTempId }, req) => {
  if (localTempId !== undefined && localTempId !== null && !isClientId(localTempId)) {
    throw ApiError.badRequest('Identifiant local de message invalide', [{ field: 'localTempId', code: 'invalid' }]);
  }

  // Contrôle d'accès AVANT toute lecture de message, réémission comprise.
  const conversation = await prisma.conversation.findUnique({ where: { id: conversationId } });
  if (!conversation || !conversation.participantOrgIds.includes(req.tenant.organizationId)) {
    throw ApiError.notFound('Conversation introuvable');
  }

  const deja = await rejouerSiDejaRecu(localTempId, conversationId, req);
  if (deja) return deja;

  if (conversation.status !== 'OPEN') throw ApiError.conflict(`Conversation ${conversation.status.toLowerCase()}`);

  /*
   * P02-BLK-03 (QC-2, DC-A5) — conversation directe IDENTIFIABLE (initiateur et
   * cible renseignés, DN-4.4) : envoi refusé dans les deux sens tant que la
   * relation est bloquée ; l'historique est conservé. Une conversation sans
   * cible individuelle (QC-3) n'est pas concernée. Refus neutre (D-1).
   */
  if (
    conversation.subjectType === 'DIRECT'
    && conversation.initiatorUserId
    && conversation.targetUserId
    && [conversation.initiatorUserId, conversation.targetUserId].includes(req.user.id)
    && (await relationBloquee(conversation.initiatorUserId, conversation.targetUserId))
  ) {
    throw ApiError.forbidden('Envoi impossible dans cette conversation');
  }

  const safeAttachments = assertAttachments(attachments ?? [], req.tenant.organizationId);

  let message;
  try {
    message = await prisma.$transaction(async (tx) => {
      const created = await tx.message.create({
        data: {
          id: localTempId || resolveId(),
          conversationId,
          senderId: req.user.id,
          senderOrgId: req.tenant.organizationId,
          body,
          attachments: safeAttachments,
          readBy: [req.user.id],
        },
      });
      await tx.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
      return created;
    });
  } catch (erreur) {
    // Deux envois simultanés du même `localTempId` : le second rejoue le premier.
    if (localTempId && erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === 'P2002') {
      const gagnant = await rejouerSiDejaRecu(localTempId, conversationId, req);
      if (gagnant) return gagnant;
    }
    throw erreur;
  }

  const [signe] = await signerPiecesJointes([message], conversation.participantOrgIds);

  const recipients = await prisma.membership.findMany({
    where: {
      organizationId: { in: conversation.participantOrgIds.filter((id) => id !== req.tenant.organizationId) },
      status: 'ACTIVE',
    },
    select: { userId: true },
  });

  /*
   * P02-BLK-05 / P02-NOT-01 (V3.11 § 4.5.2) — PV par destinataire AVANT R1 :
   * la notification porte un extrait du message ; elle n'est pas créée pour un
   * destinataire qui bloque l'expéditeur. Les autres la reçoivent normalement.
   */
  const destinataires = [...new Set(recipients.map((r) => r.userId))];
  const bloqueurs = await bloqueursDe(req.user.id);
  const exclus = new Set(bloqueurs);
  await notifyMany(destinataires.filter((id) => !exclus.has(id)), {
    type: 'message.received',
    title: 'Nouveau message',
    body: body.slice(0, 120),
    // PUSH : canal Android `agrikonnect-messages` (son, priorité haute) ;
    // désactivable par l'utilisateur via ses préférences (type × canal).
    channels: ['IN_APP', 'PUSH'],
    payload: { conversationId },
    dedupeKey: `msg:${message.id}`,
    push: { genre: 'NOTIFICATION', collapseId: conversationId },
  });

  // Temps réel : le contenu part uniquement vers les membres du fil,
  // jamais vers une session d'un lecteur pour qui il est invisible (PV i).
  emitToConversationExcept(conversationId, 'message:new', {
    conversationId,
    message: {
      id: message.id,
      body: message.body,
      attachments: message.attachments,
      attachmentUrls: signe.attachmentUrls,
      senderId: message.senderId,
      senderOrgId: message.senderOrgId,
      createdAt: message.createdAt,
    },
  }, bloqueurs);

  return signe;
};

/*
 * MSG-03 — le signalement d'un message est traité par le module de modération
 * (P02-MOD-02, `reports.service.js#reportMessage`) : il est enregistré dans
 * `Report` avec un instantané, et non plus seulement dans le journal d'audit.
 */

export const archiveConversation = async (conversationId, req) => {
  const conversation = await prisma.conversation.findUnique({ where: { id: conversationId } });
  if (!conversation || !conversation.participantOrgIds.includes(req.tenant.organizationId)) {
    throw ApiError.notFound('Conversation introuvable');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.conversation.update({ where: { id: conversationId }, data: { status: 'ARCHIVED' } });
    await audit({ actorId: req.user.id, action: 'conversation.archive', resource: 'conversations', resourceId: conversationId, req, db: tx });
    return updated;
  });
};

/** Blocage d'un fil (modération) — les parties ne peuvent plus écrire. */
export const blockConversation = async (conversationId, { reason }, req) => {
  const conversation = await prisma.conversation.findUnique({ where: { id: conversationId } });
  if (!conversation) throw ApiError.notFound('Conversation introuvable');

  const updated = await prisma.$transaction(async (tx) => {
    const bloquee = await tx.conversation.update({
      where: { id: conversationId },
      data: { status: 'BLOCKED' },
    });
    await audit({
      actorId: req.user.id,
      action: 'conversation.block',
      resource: 'conversations',
      resourceId: conversationId,
      req,
      newValue: { reason: reason ?? null, participants: conversation.participantOrgIds },
      db: tx,
    });
    return bloquee;
  });

  emitToConversation(conversationId, 'conversation:blocked', { conversationId, reason: reason ?? null });
  return updated;
};


/** Taille maximale d'une page de synchronisation différée. */
export const DELTA_SYNC_PAGE = 500;

export const deltaSync = async ({ lastPulledAt = 0, roomIds = [] }, req) => {
  const now = Date.now();
  const since = new Date(Number(lastPulledAt) || 0);

  const allowedConvs = await prisma.conversation.findMany({
    where: {
      participantOrgIds: { has: req.tenant.organizationId },
      ...(roomIds.length > 0 ? { id: { in: roomIds } } : {}),
    },
    select: { id: true, participantOrgIds: true },
  });
  const allowedIds = allowedConvs.map((c) => c.id);
  if (allowedIds.length === 0) {
    return { created: [], updated: [], deleted: [], serverTimestamp: now, hasMore: false };
  }

  // P02-BLK-04 — PV (i) : aucun contenu invisible n'est envoyé à l'appareil (DN-1).
  const visibles = filtreMessagesVisibles(await utilisateursBloquesPar(req.user.id));
  const relations = new Set(await toutesRelationsBloquees(req.user.id));

  const fetched = await prisma.message.findMany({
    where: {
      conversationId: { in: allowedIds },
      createdAt: { gt: since },
      ...visibles,
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    take: DELTA_SYNC_PAGE + 1,
  });

  /*
   * Page pleine : le curseur renvoyé est la date du DERNIER message livré, pas
   * « maintenant ». Renvoyer `Date.now()` faisait sauter définitivement tous
   * les messages au-delà de la page à un client resté longtemps hors ligne.
   *
   * On ne coupe jamais au milieu d'un groupe de messages de même milliseconde :
   * le curseur est strict (`gt`), un message laissé de l'autre côté de la
   * coupure ne reviendrait pas.
   */
  let rows = fetched;
  let hasMore = false;
  if (fetched.length > DELTA_SYNC_PAGE) {
    hasMore = true;
    rows = fetched.slice(0, DELTA_SYNC_PAGE);
    const borne = rows[rows.length - 1].createdAt.getTime();
    const premierApres = fetched[DELTA_SYNC_PAGE].createdAt.getTime();
    if (premierApres === borne) {
      rows = rows.filter((m) => m.createdAt.getTime() < borne);
      // Cas extrême : toute la page partage la même milliseconde.
      if (rows.length === 0) {
        rows = await prisma.message.findMany({
          where: { conversationId: { in: allowedIds }, createdAt: new Date(borne), ...visibles },
          orderBy: { id: 'asc' },
        });
      }
    }
  }
  const serverTimestamp = hasMore ? rows[rows.length - 1].createdAt.getTime() : now;

  const participantsParFil = new Map(allowedConvs.map((c) => [c.id, c.participantOrgIds]));
  const signes = [];
  for (const [filId, participants] of participantsParFil) {
    const duFil = rows.filter((m) => m.conversationId === filId);
    if (duFil.length) signes.push(...(await signerPiecesJointes(duFil, participants)));
  }
  const urlsParMessage = new Map(signes.map((m) => [m.id, m.attachmentUrls]));

  const mapped = rows.map((m) => ({
    id: m.id,
    server_id: m.id,
    local_temp_id: m.id,
    room_id: m.conversationId,
    sender_id: m.senderId,
    sender_org_id: m.senderOrgId,
    type: m.attachments?.some((a) => /\.(webm|m4a|mp3|ogg|wav)$/i.test(a)) ? 'AUDIO' : m.attachments?.length ? 'DOCUMENT' : 'TEXT',
    content: m.body,
    remote_media_url: m.attachments?.[0] ?? null,
    attachments: m.attachments ?? [],
    // URL signées de courte durée, pour l'affichage uniquement : ne pas les
    // stocker comme identité du média (`remote_media_url` reste la clé stable).
    attachment_urls: urlsParMessage.get(m.id) ?? [],
    read_by: (m.readBy ?? []).filter((id) => !relations.has(id)),
    created_at: new Date(m.createdAt).getTime(),
    updated_at: new Date(m.createdAt).getTime(),
    deleted_at: null,
  }));

  return {
    created: mapped,
    updated: [],
    deleted: [],
    serverTimestamp,
    hasMore,
  };
};

/* ───────── Fiche contact d'une conversation (en-tête de l'écran de discussion) ───────── */

/** Rôles professionnels affichables publiquement (jamais les rôles d'administration). */
export const ROLES_PROFESSIONNELS = ['FARMER', 'AGRONOMIST', 'RESEARCHER', 'STUDENT', 'PROFESSOR', 'COOPERATIVE_ADMIN', 'COOPERATIVE_MEMBER', 'AGRICULTURAL_COMPANY', 'BUYER', 'SUPPLIER', 'TRANSPORTER', 'LAB_PARTNER'];

/**
 * Interlocuteurs d'une conversation : nom, type, pays, métiers. Réservé aux
 * participants ; aucune donnée de contact (e-mail, téléphone) n'est exposée.
 * L'organisation d'un tiers n'est pas lisible par `GET /organizations/:id`
 * (réservé à ses membres) : c'est la seule vue autorisée sur un interlocuteur.
 */
export const getConversationPeers = async (conversationId, req) => {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { id: true, participantOrgIds: true, subjectType: true },
  });
  if (!conversation || !conversation.participantOrgIds.includes(req.tenant.organizationId)) {
    throw ApiError.notFound('Conversation introuvable');
  }
  const idsPairs = conversation.participantOrgIds.filter((id) => id !== req.tenant.organizationId);
  const organisations = await prisma.organization.findMany({
    where: { id: { in: idsPairs }, deletedAt: null },
    select: {
      id: true, type: true, name: true, slug: true, countryCode: true, createdAt: true,
      memberships: {
        where: { status: 'ACTIVE' },
        orderBy: { joinedAt: 'asc' },
        take: 20,
        select: { roles: true, user: { select: { firstName: true, lastName: true, avatarUrl: true } } },
      },
    },
  });
  const parId = new Map(organisations.map((o) => [o.id, o]));
  return {
    conversationId: conversation.id,
    isGroup: conversation.subjectType === 'GROUP',
    peers: idsPairs.map((id) => {
      const o = parId.get(id);
      if (!o) return { organizationId: id, name: 'Membre', type: 'INDIVIDUAL', countryCode: null, slug: null, roles: [], avatarUrl: null, memberSince: null };
      const premier = o.memberships[0]?.user ?? null;
      const roles = [...new Set(o.memberships.flatMap((m) => m.roles))].filter((r) => ROLES_PROFESSIONNELS.includes(r));
      return {
        organizationId: o.id,
        name: o.name,
        type: o.type,
        countryCode: o.countryCode,
        slug: o.slug,
        roles,
        // Compte individuel : la photo de la personne ; organisation : aucune (pas de logo en V1).
        avatarUrl: o.type === 'INDIVIDUAL' ? (premier?.avatarUrl ?? null) : null,
        memberSince: o.createdAt,
      };
    }),
  };
};
