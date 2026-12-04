/**
 * P02-BF-01 — reprise LOCALE des anciens signalements (DC-B7, R-10, Q-7,
 * Q-15, QC-11) sur PostgreSQL EMBARQUÉ. Aucune base distante.
 *
 * Vérifie : simulation sans écriture ; création au statut OPEN avec preuve ;
 * anomalies tracées (déclarant absent ou supprimé, message absent, motif non
 * normalisable, propre message) et jamais exploitables ; aucune conversion vers
 * OTHER ; seconde exécution sans doublon ; garde « base locale » du script.
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness } from './support/harness.mjs';

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let h;
const ids = {};

before(async () => {
  h = await startHarness();
  const org = (suffixe) => ({ id: `org_p02bf_${suffixe}`, name: `Org ${suffixe}`, type: 'INDIVIDUAL', countryCode: 'CD' });
  await h.prisma.organization.createMany({ data: [org('a'), org('b')] });
  ids.awa = randomUUID();
  ids.ben = randomUUID();
  ids.supprime = randomUUID();
  await h.prisma.profile.createMany({
    data: [
      { id: ids.awa, email: 'awa-bf@agrikonnect.test', countryCode: 'CD' },
      { id: ids.ben, email: 'ben-bf@agrikonnect.test', countryCode: 'CD' },
      { id: ids.supprime, email: 'sup-bf@agrikonnect.test', countryCode: 'CD', status: 'DELETED', deletedAt: new Date() },
    ],
  });
  await h.prisma.conversation.create({
    data: { id: 'conv_p02bf_0001', subjectType: 'GROUP', subjectId: 'GRP:BF', participantOrgIds: ['org_p02bf_a', 'org_p02bf_b'] },
  });
  const message = (id, senderId, senderOrgId, body) => ({ id, conversationId: 'conv_p02bf_0001', senderId, senderOrgId, body, attachments: [], readBy: [] });
  await h.prisma.message.createMany({
    data: [
      message('msg_p02bf_0001', ids.ben, 'org_p02bf_b', 'Premier message signalé'),
      message('msg_p02bf_0002', ids.ben, 'org_p02bf_b', 'Second message signalé'),
      message('msg_p02bf_0003', ids.awa, 'org_p02bf_a', 'Message de awa'),
    ],
  });
  // Anciennes traces `message.report` (format de l'ancienne route).
  const trace = (actorId, resourceId, reason, minutes) => ({
    actorId, action: 'message.report', resource: 'messages', resourceId,
    newValue: { reason, conversationId: 'conv_p02bf_0001' },
    createdAt: new Date(Date.UTC(2026, 10, 20, 10, minutes)),
  });
  await h.prisma.auditLog.createMany({
    data: [
      trace(ids.awa, 'msg_p02bf_0001', '[HARCELEMENT] Harcèlement — insultes', 1), // valide (ancien code)
      trace(ids.awa, 'msg_p02bf_0001', '[SPAM] Spam', 2),                          // doublon même déclarant et message
      trace(ids.awa, 'msg_p02bf_0002', 'fraude', 3),                               // valide (code, casse et accents)
      trace(ids.awa, 'msg_p02bf_0002', 'Propos déplacés', 4),                      // motif non normalisable → anomalie
      trace(ids.awa, 'msg_p02bf_absent', '[SPAM] x', 5),                           // message absent → anomalie
      trace(ids.supprime, 'msg_p02bf_0001', '[SPAM] x', 6),                        // déclarant supprimé → anomalie
      // Déclarant introuvable : la clé étrangère d'audit_logs remet `actor_id` à NULL
      // quand le profil disparaît ; c'est la forme réelle de ce cas.
      trace(null, 'msg_p02bf_0001', '[SPAM] x', 7),                                // déclarant introuvable → anomalie
      trace(ids.awa, 'msg_p02bf_0003', '[SPAM] x', 8),                             // propre message → anomalie
    ],
  });
}, { timeout: 240_000 });

after(async () => {
  await h?.stop?.();
});

test('P02-BF-01 — simulation : rapport complet, AUCUNE écriture', async () => {
  const { reprendreSignalements } = await import('../../src/modules/reports/reportBackfill.js');
  const rapport = await reprendreSignalements({ db: h.prisma });
  assert.equal(rapport.mode, 'SIMULATION');
  assert.equal(rapport.examinees, 8);
  assert.equal(rapport.creees, 2);
  assert.equal(rapport.dejaPresentes, 1, 'doublon dans la source');
  assert.deepEqual(rapport.anomalies.map((a) => a.type).sort(), [
    'MESSAGE_MISSING', 'OWN_MESSAGE', 'REASON_NOT_NORMALIZABLE', 'REPORTER_DELETED', 'REPORTER_MISSING',
  ]);
  assert.equal(await h.prisma.report.count(), 0);
  assert.equal(await h.prisma.domainEvent.count({ where: { type: 'report.created' } }), 0);
});

test('P02-BF-01 — application : OPEN, motifs normalisés (Q-7), preuve, historique préservé ; seconde exécution sans doublon', async () => {
  const { reprendreSignalements } = await import('../../src/modules/reports/reportBackfill.js');
  const maintenant = new Date('2026-12-04T12:00:00Z');
  const rapport = await reprendreSignalements({ db: h.prisma, appliquer: true, maintenant });
  assert.equal(rapport.mode, 'APPLICATION');
  assert.equal(rapport.creees, 2);

  const rapports = await h.prisma.report.findMany({ orderBy: { createdAt: 'asc' } });
  assert.equal(rapports.length, 2);
  assert.deepEqual(rapports.map((r) => [r.subjectId, r.reason, r.status]), [
    ['msg_p02bf_0001', 'HARASSMENT', 'OPEN'],
    ['msg_p02bf_0002', 'FRAUD', 'OPEN'],
  ]);
  assert.equal(rapports.some((r) => r.reason === 'OTHER'), false, 'jamais OTHER par défaut');
  assert.equal(rapports[0].createdAt.toISOString(), '2026-11-20T10:01:00.000Z', 'date du signalement d’origine');
  assert.equal(rapports[0].evidence.body, 'Premier message signalé');
  assert.equal(rapports[0].evidence.capturedAt, maintenant.toISOString(), 'preuve reconstituée à la date de reprise');
  assert.equal(rapports[0].details, '[HARCELEMENT] Harcèlement — insultes', 'texte d’origine conservé');
  assert.equal(await h.prisma.domainEvent.count({ where: { type: 'report.created' } }), 2);
  assert.equal(await h.prisma.auditLog.count({ where: { action: 'report.create', newValue: { path: ['backfillOf'], not: null } } }), 2);

  const seconde = await reprendreSignalements({ db: h.prisma, appliquer: true, maintenant });
  assert.equal(seconde.creees, 0);
  assert.equal(seconde.dejaPresentes, 3);
  assert.equal(await h.prisma.report.count(), 2, 'aucun doublon');
});

test('P02-BF-01 — le script refuse toute base non locale (QC-15), sans s’y connecter', () => {
  const script = path.join(racine, 'scripts', 'p02-reprise-signalements.mjs');
  for (const url of [
    'postgresql://u:p@db.exemple.supabase.co:5432/postgres',
    'postgresql://u:p@10.0.0.5:5432/x',
    '',
  ]) {
    const r = spawnSync(process.execPath, [script], {
      cwd: racine, encoding: 'utf8', env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url },
    });
    assert.equal(r.status, 2, `${url} : ${r.stderr}`);
    assert.match(r.stderr, /base LOCALE/);
    assert.equal(r.stderr.includes('supabase.co'), false, 'URL jamais affichée');
  }
});
