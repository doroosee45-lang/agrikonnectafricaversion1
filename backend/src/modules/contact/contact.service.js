/**
 * Contact direct AgriKonnect Africa — page publique /contact (sans compte).
 *
 * Chaîne : formulaire public (Web /public/contact, Mobile /contact)
 *   → POST /public/contact (limiteurs IP + e-mail, validation Zod, pot de miel)
 *   → `submitContactMessage` : message + trace d'audit dans UNE transaction
 *   → copie e-mail à l'équipe (CONTACT_NOTIFY_EMAIL, fournisseur EMAIL_PROVIDER),
 *     APRÈS validation de la transaction et sans pouvoir l'annuler.
 *
 * Consultation : GET / PATCH /admin/contact-messages, permission `admin.contact`
 * (SUPER_ADMIN, ADMIN).
 *
 * Pas d'événement `domain_events` : le message porte des données personnelles
 * de visiteurs (e-mail, téléphone) et n'est pas un fait métier destiné aux
 * Blocs 2 et 3 ; l'outbox est lue par des services tiers.
 */
import { prisma } from '../../config/prisma.js';
import { env } from '../../config/env.js';
import { audit, auditAs } from '../../shared/audit.js';
import { ApiError } from '../../shared/errors/ApiError.js';
import { logger } from '../../shared/http/logger.js';
import { sendEmail } from '../../integrations/email.js';

/** Libellés français des objets, pour l'e-mail adressé à l'équipe. */
const LIBELLES_OBJET = {
  PARTNERSHIP: 'Partenariat',
  SUPPORT: 'Support / Assistance',
  COOPERATIVE_PRODUCER: 'Coopérative / Producteur',
  GENERAL_INFORMATION: 'Information générale',
  OTHER: 'Autre',
};

const adminSelect = {
  id: true,
  fullName: true,
  email: true,
  phone: true,
  subject: true,
  message: true,
  locale: true,
  status: true,
  handledById: true,
  handledAt: true,
  createdAt: true,
  updatedAt: true,
};

/** Copie e-mail à l'équipe : best effort, ne fait jamais échouer l'envoi du visiteur. */
const notifierEquipe = async (contact) => {
  if (!env.CONTACT_NOTIFY_EMAIL) return false;
  try {
    await sendEmail({
      to: env.CONTACT_NOTIFY_EMAIL,
      subject: `AgriKonnect Africa — Contact : ${LIBELLES_OBJET[contact.subject]} — ${contact.fullName}`,
      text: [
        'Nouveau message reçu depuis la page Contact publique.',
        '',
        `Nom / structure : ${contact.fullName}`,
        `E-mail de réponse : ${contact.email}`,
        `Téléphone / WhatsApp : ${contact.phone ?? 'non renseigné'}`,
        `Objet : ${LIBELLES_OBJET[contact.subject]}`,
        `Reçu le : ${contact.createdAt.toISOString()}`,
        '',
        contact.message,
        '',
        `Référence : ${contact.id} — à traiter dans l'administration (Messages de contact).`,
      ].join('\n'),
    });
    return true;
  } catch (error) {
    // Le message est déjà enregistré : l'échec du fournisseur est journalisé, pas masqué.
    logger.error(`Contact direct ${contact.id} : copie e-mail non envoyée —`, error?.message ?? error);
    return false;
  }
};

/** Enregistre le message d'un visiteur (sans compte) et prévient l'équipe. */
export const submitContactMessage = async (input, req) => {
  const contact = await prisma.$transaction(async (tx) => {
    const cree = await tx.contactMessage.create({
      data: {
        fullName: input.fullName,
        email: input.email,
        phone: input.phone ?? null,
        subject: input.subject,
        message: input.message,
        locale: req?.locale ?? null,
      },
      select: adminSelect,
    });
    // Trace atomique, sans donnée personnelle (ni nom, ni e-mail, ni contenu).
    await audit({
      db: tx,
      action: 'public.contact_message.create',
      resource: 'contact_messages',
      resourceId: cree.id,
      req,
      newValue: { subject: cree.subject, locale: cree.locale },
    });
    return cree;
  });

  await notifierEquipe(contact);

  return { id: contact.id, receivedAt: contact.createdAt };
};

/** Liste paginée, plus récents d'abord, filtrable par statut et par objet. */
export const listContactMessages = async ({ page = 1, limit = 20, status, subject } = {}) => {
  const where = {
    ...(status ? { status } : {}),
    ...(subject ? { subject } : {}),
  };
  const [items, total, nonLus] = await Promise.all([
    prisma.contactMessage.findMany({
      where,
      select: adminSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.contactMessage.count({ where }),
    prisma.contactMessage.count({ where: { status: 'NEW' } }),
  ]);
  return { items, total, page, limit, unread: nonLus };
};

/** Changement de statut (lu, archivé, ou remis à « nouveau »), audité dans la même transaction. */
export const updateContactMessageStatus = async (id, status, req) => prisma.$transaction(async (tx) => {
  const avant = await tx.contactMessage.findUnique({ where: { id }, select: { id: true, status: true } });
  if (!avant) throw ApiError.notFound('Message introuvable');

  const traite = status !== 'NEW';
  const apres = await tx.contactMessage.update({
    where: { id },
    data: {
      status,
      handledById: traite ? req.user?.id ?? null : null,
      handledAt: traite ? new Date() : null,
    },
    select: adminSelect,
  });
  await auditAs(req, {
    db: tx,
    action: 'admin.contact_message.status',
    resource: 'contact_messages',
    resourceId: id,
    oldValue: { status: avant.status },
    newValue: { status: apres.status },
  });
  return apres;
});
