/**
 * Audit F-04 (Lot C, Phase 2 V1) — notifications multiples par lots, sur
 * PostgreSQL embarqué (contrainte réelle `@@unique([dedupeKey])`).
 *
 *   - déduplication : un second envoi du même événement ne crée rien et ne
 *     renvoie rien (comme le P2002 ignoré de `notify`) ; un destinataire déjà
 *     servi est sauté, les autres sont servis ;
 *   - équivalence : mêmes lignes (titre, corps, canal, langue, dedupeKey) que
 *     l'ancien chemin `notify` appelé destinataire par destinataire ;
 *   - volume : 1 000 destinataires × 2 canaux en un temps borné.
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { startHarness } from './support/harness.mjs';

// Aucun import de src/ en tête : `config/env.js` doit être chargé APRÈS startHarness().

let h;
let notify;
let notifyMany;
let TITRE_FR;
let TITRE_EN;

const PROFILS = [];

before(async () => {
  h = await startHarness();
  ({ notify, notifyMany } = await import('../../src/shared/events.js'));
  const { MESSAGES_EN } = await import('../../src/shared/i18n/messages.en.js');
  [TITRE_FR, TITRE_EN] = MESSAGES_EN.find(([fr, , p]) => !p?.length && fr.length < 60);

  for (const [i, locale] of ['fr', 'en', 'fr', 'en'].entries()) {
    const id = crypto.randomUUID();
    await h.prisma.profile.create({
      data: { id, email: `f04-${i}-${id.slice(0, 8)}@agrikonnect.test`, countryCode: 'CD', locale },
    });
    PROFILS.push(id);
  }
});

after(async () => {
  await h?.stop();
});

const lignes = (where) => h.prisma.notification.findMany({ where, orderBy: [{ userId: 'asc' }, { channel: 'asc' }] });

test('F-04 — déduplication réelle : second envoi = 0 ligne ; destinataire déjà servi sauté', async () => {
  const evenement = { type: 'test.f04.dedupe', title: 'Annonce F-04', body: 'Corps', channels: ['IN_APP'], dedupeKey: `f04:${crypto.randomUUID()}` };

  // Le destinataire 0 a déjà reçu l'événement (par le chemin unitaire).
  const deja = await notify({ ...evenement, userId: PROFILS[0] });
  assert.equal(deja.length, 1);

  const premier = await notifyMany(PROFILS, evenement);
  assert.deepEqual(premier.map((n) => n.userId), PROFILS.slice(1), 'seuls les destinataires non servis sont créés et renvoyés');

  const second = await notifyMany(PROFILS, evenement);
  assert.deepEqual(second, [], 'aucune ligne nouvelle, aucun push à déclencher');

  const toutes = await lignes({ type: 'test.f04.dedupe' });
  assert.equal(toutes.length, PROFILS.length, 'exactement une notification par destinataire');
});

test('F-04 — équivalence avec l’ancien chemin `notify` (destinataire par destinataire)', async () => {
  const commun = { title: TITRE_FR, body: TITRE_FR, channels: ['IN_APP', 'EMAIL'], payload: { k: 1 } };
  const cle = crypto.randomUUID();

  for (const userId of PROFILS) await notify({ ...commun, userId, type: 'test.f04.ancien', dedupeKey: `${cle}:a` });
  await notifyMany(PROFILS, { ...commun, type: 'test.f04.nouveau', dedupeKey: `${cle}:n` });

  const forme = (n) => ({ userId: n.userId, channel: n.channel, title: n.title, body: n.body, payload: n.payload, dedupe: n.dedupeKey.split(':').slice(-2).join(':') });
  const ancien = (await lignes({ type: 'test.f04.ancien' })).map(forme);
  const nouveau = (await lignes({ type: 'test.f04.nouveau' })).map(forme);
  assert.equal(ancien.length, PROFILS.length * 2);
  assert.deepEqual(nouveau, ancien);

  // La langue de chaque destinataire est respectée.
  const en = nouveau.filter((n) => n.userId === PROFILS[1]);
  assert.ok(en.every((n) => n.title === TITRE_EN && n.body === TITRE_EN));
  const fr = nouveau.filter((n) => n.userId === PROFILS[0]);
  assert.ok(fr.every((n) => n.title === TITRE_FR));
});

test('F-04 — préférence désactivée en base : canal sauté pour ce seul destinataire', async () => {
  await h.prisma.notificationPreference.create({
    data: { id: `pref_${crypto.randomUUID()}`, userId: PROFILS[2], type: 'test.f04.pref', channel: 'IN_APP', enabled: false },
  });
  const creees = await notifyMany(PROFILS, { type: 'test.f04.pref', title: 'Pref', channels: ['IN_APP'] });
  assert.deepEqual(creees.map((n) => n.userId).sort(), PROFILS.filter((_, i) => i !== 2).sort());
});

test('F-04 — volume : 1 000 destinataires × 2 canaux, temps borné', async () => {
  const ids = Array.from({ length: 1000 }, () => crypto.randomUUID());
  const debut = performance.now();
  const creees = await notifyMany(ids, { type: 'test.f04.volume', title: 'Annonce', channels: ['IN_APP', 'EMAIL'], dedupeKey: `vol:${crypto.randomUUID()}` });
  const duree = performance.now() - debut;

  assert.equal(creees.length, 2000);
  assert.equal(await h.prisma.notification.count({ where: { type: 'test.f04.volume' } }), 2000);
  console.log(`F-04 — 1 000 destinataires × 2 canaux : ${duree.toFixed(0)} ms`);
  assert.ok(duree < 5000, `durée ${duree.toFixed(0)} ms`);
});
