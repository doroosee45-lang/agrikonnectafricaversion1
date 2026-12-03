import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import pg from 'pg';
import { startHarness } from './support/harness.mjs';

/**
 * CONTACT-01 — contact direct AgriKonnect Africa, sans compte, sur PostgreSQL RÉEL.
 *
 * Banc : PostgreSQL embarqué, chaîne complète de migrations (dont
 * `20261203000000_contact_messages`), API Express, récepteur e-mail (copie à
 * l'équipe par le fournisseur configuré, ici `webhook`).
 *
 * Prouvé ici :
 *   - envoi anonyme `POST /public/contact` → 201, ligne en base, trace d'audit
 *     sans donnée personnelle, copie e-mail à CONTACT_NOTIFY_EMAIL ;
 *   - alerte in-app + push de chaque SUPER_ADMIN / ADMIN actif (jamais d'un
 *     compte suspendu ni d'un non-administrateur), sans donnée personnelle ;
 *     un échec de notification ne fait jamais échouer l'envoi ;
 *   - validation (422, rien n'est écrit) et pot de miel ;
 *   - anti-spam : plafond par adresse e-mail → 429 `CONTACT_RATE_LIMITED` ;
 *   - consultation : 401 sans jeton, 403 pour un producteur, 200 pour ADMIN ;
 *     suivi de statut audité ; 404 sur un identifiant inconnu ;
 *   - migration idempotente : rejouée sur la base, elle ne casse rien.
 */

const EQUIPE = 'equipe-contact@agrikonnect.test';
const PASSWORD = 'MotDePasse!2026';
let h;
const comptes = {};

const VISITEUR = {
  fullName: 'Coopérative Lukala',
  email: 'Direction@Lukala.test',
  phone: '+243 812 345 678',
  subject: 'PARTNERSHIP',
  message: 'Bonjour, nous souhaitons étudier un partenariat pour 120 producteurs.',
};

const inscrire = async (cle, phone, roles) => {
  const email = `${cle}-contact-v1@agrikonnect.test`;
  const r = await h.request('POST', '/auth/register', {
    body: {
      accountType: 'FARMER', firstName: cle, lastName: 'Contact', email, phone,
      password: PASSWORD, confirmPassword: PASSWORD, acceptedTerms: true,
      countryCode: 'CD', province: 'Kinshasa', city: 'Kinshasa', locale: 'fr',
    },
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const id = r.body.data.user.id;
  await h.prisma.profile.update({ where: { id }, data: { emailVerifiedAt: new Date() } });
  if (roles) await h.prisma.membership.updateMany({ where: { userId: id }, data: { roles } });
  const c = await h.request('POST', '/auth/login', { body: { identifier: email, password: PASSWORD } });
  assert.equal(c.status, 200, JSON.stringify(c.body));
  comptes[cle] = { id, token: c.body.data.session.accessToken };
};

before(async () => {
  // Posés AVANT le chargement de l'application : `config/env.js` est figé ensuite.
  process.env.CONTACT_NOTIFY_EMAIL = EQUIPE;
  process.env.PUBLIC_CONTACT_MAX_PER_EMAIL_PER_HOUR = '2';
  h = await startHarness();
  await inscrire('admin', '+243820000101', ['ADMIN']);
  await inscrire('producteur', '+243820000102', null);
  await inscrire('superadmin', '+243820000103', ['SUPER_ADMIN']);
  // Administrateur dont le compte est suspendu : ne doit recevoir aucune alerte.
  await inscrire('adminSuspendu', '+243820000104', ['ADMIN']);
  await h.prisma.profile.update({ where: { id: comptes.adminSuspendu.id }, data: { status: 'SUSPENDED' } });
}, { timeout: 300_000 });

after(async () => {
  await h?.stop?.();
});

test('CONTACT-01 — un visiteur sans compte envoie un message : 201, enregistré, audité, copie e-mail à l’équipe', async () => {
  h.sink.reset();
  const r = await h.request('POST', '/public/contact', { body: VISITEUR });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(r.body.success, true);
  assert.match(r.body.message, /Message bien reçu/);
  const id = r.body.data.id;
  assert.ok(id);
  assert.deepEqual(Object.keys(r.body.data).sort(), ['id', 'receivedAt'], 'la réponse ne renvoie rien d’autre');

  const ligne = await h.prisma.contactMessage.findUnique({ where: { id } });
  assert.equal(ligne.fullName, 'Coopérative Lukala');
  assert.equal(ligne.email, 'direction@lukala.test', 'e-mail normalisé');
  assert.equal(ligne.phone, '+243 812 345 678');
  assert.equal(ligne.subject, 'PARTNERSHIP');
  assert.equal(ligne.status, 'NEW');
  assert.equal(ligne.locale, 'fr');

  const trace = await h.prisma.auditLog.findFirst({ where: { action: 'public.contact_message.create', resourceId: id } });
  assert.ok(trace, 'trace d’audit écrite');
  assert.equal(trace.actorId, null, 'visiteur anonyme');
  const traceTexte = JSON.stringify(trace.newValue);
  assert.ok(!traceTexte.includes('lukala') && !traceTexte.includes('812'), 'aucune donnée personnelle dans l’audit');

  const copie = h.sink.lastEmailFor(EQUIPE);
  assert.ok(copie, 'copie e-mail reçue par l’équipe');
  assert.match(copie.subject, /Partenariat/);
  assert.match(copie.text, /direction@lukala\.test/);
  assert.match(copie.text, new RegExp(id));

  // Alerte in-app + push des administrateurs actifs (après le commit).
  const alertes = await h.prisma.notification.findMany({ where: { type: 'CONTACT_MESSAGE_NEW', payload: { path: ['contactMessageId'], equals: id } } });
  for (const cle of ['admin', 'superadmin']) {
    const pourLui = alertes.filter((n) => n.userId === comptes[cle].id);
    assert.deepEqual(pourLui.map((n) => n.channel).sort(), ['IN_APP', 'PUSH'], `${cle} : in-app + push`);
    const inApp = pourLui.find((n) => n.channel === 'IN_APP');
    assert.equal(inApp.title, 'Nouveau message de contact');
    assert.equal(inApp.body, 'Une nouvelle demande (Partenariat) a été reçue via le formulaire public.');
    assert.equal(inApp.payload.link, '/admin/contact-messages');
    assert.equal(inApp.readAt, null);
    const texte = `${inApp.title} ${inApp.body} ${JSON.stringify(inApp.payload)}`.toLowerCase();
    assert.ok(!texte.includes('lukala') && !texte.includes('812') && !texte.includes('partenariat pour'), 'aucune donnée personnelle du visiteur');
  }
  for (const cle of ['producteur', 'adminSuspendu']) {
    assert.equal(alertes.filter((n) => n.userId === comptes[cle].id).length, 0, `${cle} : aucune alerte`);
  }

  // Côté client : la notification apparaît dans le centre de notifications de l'ADMIN.
  const centre = await h.request('GET', '/notifications?unread=true', { token: comptes.admin.token });
  assert.equal(centre.status, 200, JSON.stringify(centre.body));
  const recue = centre.body.data.items.find((n) => n.type === 'CONTACT_MESSAGE_NEW' && n.payload?.contactMessageId === id);
  assert.ok(recue, 'notification in-app visible par l’administrateur');
  assert.equal(recue.channel, 'IN_APP');
  assert.ok(centre.body.data.unreadCount >= 1);
});

test('CONTACT-01 — un échec de notification des administrateurs ne fait jamais échouer l’envoi', async () => {
  const avant = await h.prisma.contactMessage.count();
  // Table des adhésions indisponible : la recherche des administrateurs échoue.
  await h.prisma.$executeRawUnsafe('ALTER TABLE "memberships" RENAME TO "memberships_hors_service"');
  let r;
  try {
    r = await h.request('POST', '/public/contact', { body: { ...VISITEUR, email: 'resilience@lukala.test', subject: 'OTHER' } });
  } finally {
    await h.prisma.$executeRawUnsafe('ALTER TABLE "memberships_hors_service" RENAME TO "memberships"');
  }
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(await h.prisma.contactMessage.count(), avant + 1, 'message enregistré malgré l’échec de notification');
  assert.equal(
    await h.prisma.notification.count({ where: { payload: { path: ['contactMessageId'], equals: r.body.data.id } } }),
    0,
    'aucune alerte, échec seulement journalisé',
  );
});

test('CONTACT-01 — validation stricte : champs obligatoires, objet fermé, pot de miel ; rien n’est écrit', async () => {
  const avant = await h.prisma.contactMessage.count();

  const vide = await h.request('POST', '/public/contact', { body: {} });
  assert.equal(vide.status, 422);
  const champs = (vide.body.errors ?? []).map((e) => e.field);
  for (const champ of ['fullName', 'email', 'subject', 'message']) {
    assert.ok(champs.some((f) => String(f).endsWith(champ)), `${champ} signalé : ${JSON.stringify(champs)}`);
  }

  for (const corps of [
    { ...VISITEUR, email: 'pas-un-email' },
    { ...VISITEUR, subject: 'PUBLICITE' },
    { ...VISITEUR, message: 'court' },
    { ...VISITEUR, website: 'https://spam.example' },
  ]) {
    const r = await h.request('POST', '/public/contact', { body: corps });
    assert.equal(r.status, 422, JSON.stringify(corps));
  }

  assert.equal(await h.prisma.contactMessage.count(), avant, 'aucune ligne écrite pour une requête invalide');
});

test('CONTACT-01 — anti-spam : au-delà du plafond par adresse e-mail, 429 sans écriture', async () => {
  // Plafond de la recette : 2 par heure et par e-mail ; le 1er test en a déjà consommé 1.
  const deuxieme = await h.request('POST', '/public/contact', { body: { ...VISITEUR, subject: 'SUPPORT' } });
  assert.equal(deuxieme.status, 201, JSON.stringify(deuxieme.body));
  const avant = await h.prisma.contactMessage.count();

  const troisieme = await h.request('POST', '/public/contact', { body: { ...VISITEUR, email: 'DIRECTION@lukala.test' } });
  assert.equal(troisieme.status, 429, 'même adresse, casse différente : toujours comptée');
  assert.equal(troisieme.body.code ?? troisieme.body.error?.code, 'CONTACT_RATE_LIMITED', JSON.stringify(troisieme.body));
  assert.equal(await h.prisma.contactMessage.count(), avant, 'message refusé non enregistré');

  const autreAdresse = await h.request('POST', '/public/contact', { body: { ...VISITEUR, email: 'autre@lukala.test' } });
  assert.equal(autreAdresse.status, 201, 'une autre adresse n’est pas bloquée');
});

test('CONTACT-01 — consultation réservée à SUPER_ADMIN / ADMIN, suivi de statut audité', async () => {
  const anonyme = await h.request('GET', '/admin/contact-messages');
  assert.equal(anonyme.status, 401);

  const producteur = await h.request('GET', '/admin/contact-messages', { token: comptes.producteur.token });
  assert.equal(producteur.status, 403);

  const liste = await h.request('GET', '/admin/contact-messages?limit=50', { token: comptes.admin.token });
  assert.equal(liste.status, 200, JSON.stringify(liste.body));
  const total = await h.prisma.contactMessage.count();
  assert.equal(liste.body.data.length, total);
  assert.equal(liste.body.meta.total, total);
  assert.equal(liste.body.meta.unread, total, 'tous nouveaux');
  const premier = liste.body.data[0];
  for (const champ of ['fullName', 'email', 'phone', 'subject', 'message', 'status', 'createdAt']) {
    assert.ok(champ in premier, `${champ} visible par l’administrateur`);
  }

  const filtre = await h.request('GET', '/admin/contact-messages?subject=SUPPORT', { token: comptes.admin.token });
  assert.equal(filtre.status, 200);
  assert.ok(filtre.body.data.length >= 1 && filtre.body.data.every((m) => m.subject === 'SUPPORT'));

  const refusEcriture = await h.request('PATCH', `/admin/contact-messages/${premier.id}`, { token: comptes.producteur.token, body: { status: 'READ' } });
  assert.equal(refusEcriture.status, 403);

  const lu = await h.request('PATCH', `/admin/contact-messages/${premier.id}`, { token: comptes.admin.token, body: { status: 'READ' } });
  assert.equal(lu.status, 200, JSON.stringify(lu.body));
  assert.equal(lu.body.data.status, 'READ');
  assert.equal(lu.body.data.handledById, comptes.admin.id);
  assert.ok(lu.body.data.handledAt);
  const trace = await h.prisma.auditLog.findFirst({ where: { action: 'admin.contact_message.status', resourceId: premier.id } });
  assert.equal(trace?.actorId, comptes.admin.id);
  assert.deepEqual(trace.oldValue, { status: 'NEW' });
  assert.deepEqual(trace.newValue, { status: 'READ' });

  const apres = await h.request('GET', '/admin/contact-messages?status=NEW', { token: comptes.admin.token });
  assert.equal(apres.body.meta.unread, total - 1);

  const inconnu = await h.request('PATCH', '/admin/contact-messages/00000000-0000-4000-8000-000000000000', { token: comptes.admin.token, body: { status: 'ARCHIVED' } });
  assert.equal(inconnu.status, 404);
  const statutInvalide = await h.request('PATCH', `/admin/contact-messages/${premier.id}`, { token: comptes.admin.token, body: { status: 'SUPPRIME' } });
  assert.equal(statutInvalide.status, 422);
});

test('CONTACT-01 — la migration est idempotente : rejouée, elle ne casse rien et conserve les messages', async () => {
  const avant = await h.prisma.contactMessage.count();
  const sql = readFileSync(new URL('../../prisma/migrations/20261203000000_contact_messages/migration.sql', import.meta.url), 'utf8');
  const client = new pg.Client({ connectionString: h.urls.databaseUrl });
  await client.connect();
  try {
    await client.query(sql);
    await client.query(sql);
    const rls = await client.query(`SELECT relrowsecurity FROM pg_class WHERE relname = 'contact_messages'`);
    assert.equal(rls.rows[0].relrowsecurity, true, 'RLS toujours active');
  } finally {
    await client.end();
  }
  assert.equal(await h.prisma.contactMessage.count(), avant);
});
