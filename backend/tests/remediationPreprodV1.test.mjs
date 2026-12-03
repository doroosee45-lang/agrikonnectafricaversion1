/**
 * Remédiation pré-production V1 — preuves unitaires (sans base de données).
 * Référence : docs/AUDIT_PREPROD_BACKEND_DB_V1.md (H-01, H-03, M-03 à M-08, F-01, F-03, F-05, F-08).
 */
import './helpers/pinTestEnv.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

import { inspecterEntree, PROFONDEUR_MAX_ENTREE } from '../src/middleware/validate.js';
import { createPlotSchema, MAX_SOMMETS_ANNEAU, MAX_ANNEAUX_POLYGONE } from '../src/modules/plots/plots.schema.js';
import { estHttpsUrl } from '../src/shared/httpsUrl.js';
import { updateCooperativeSchema } from '../src/modules/cooperatives/cooperatives.schema.js';
import { analyserImport, MAX_LIGNES_IMPORT } from '../src/modules/cooperatives/cooperatives.service.js';
import { updateOrganizationSchema } from '../src/modules/organizations/organizations.schema.js';
import { updateMeSchema } from '../src/modules/users/users.schema.js';
import { listMediaSchema, uploadUrlSchema } from '../src/modules/media/media.schema.js';
import { verifierCleParametres, verifierSecuriteProduction, LONGUEUR_MIN_CLE } from '../src/config/settingsKey.js';
import { positionContractuelle } from '../src/modules/integration/integration.service.js';
import { ENTITES_MODERABLES } from '../src/modules/admin/admin.operations.schema.js';

/** Anneau fermé régulier de `n` sommets distincts (+ point de fermeture). */
const anneau = (n, cx = 15.3, cy = -4.3, r = 0.01) => {
  const points = [];
  for (let i = 0; i < n; i += 1) {
    const a = (2 * Math.PI * i) / n;
    points.push([+(cx + r * Math.cos(a)).toFixed(6), +(cy + r * Math.sin(a)).toFixed(6)]);
  }
  points.push(points[0]);
  return points;
};
const parcelle = (coordinates) => ({
  farmId: 'farm_0000000000000001',
  name: 'Parcelle test',
  geometry: { type: 'Polygon', coordinates },
});

/* ── M-04 : profondeur d'imbrication ─────────────────────────────────────── */

test('M-04 : 400 000 niveaux imbriqués → TOO_DEEP, sans dépassement de pile', () => {
  let profond = [];
  for (let i = 0; i < 400_000; i += 1) profond = [profond];
  assert.equal(inspecterEntree(profond), 'TOO_DEEP');
  assert.equal(inspecterEntree(JSON.parse(`${'['.repeat(400_000)}${']'.repeat(400_000)}`)), 'TOO_DEEP');
});

test('M-04 : profondeur maximale acceptée, opérateurs toujours refusés', () => {
  let limite = {};
  for (let i = 1; i < PROFONDEUR_MAX_ENTREE; i += 1) limite = { a: limite };
  assert.equal(inspecterEntree(limite), null, `${PROFONDEUR_MAX_ENTREE} niveaux acceptés`);
  assert.equal(inspecterEntree({ a: limite }), 'TOO_DEEP', 'un niveau de plus refusé');
  assert.equal(inspecterEntree({ filtre: { $ne: 1 } }), 'OPERATOR');
  assert.equal(inspecterEntree({ ['a\u0000b']: 1 }), 'OPERATOR');
  assert.equal(inspecterEntree({ nom: 'Awa', tags: ['a', 'b'] }), null);
});

/* ── H-03 / M-05 : polygones bornés ──────────────────────────────────────── */

test('M-05 : un anneau de plus de 2 000 sommets est refusé', () => {
  assert.equal(createPlotSchema.safeParse(parcelle([anneau(MAX_SOMMETS_ANNEAU - 1)])).success, true, '2 000 points acceptés');
  const refus = createPlotSchema.safeParse(parcelle([anneau(MAX_SOMMETS_ANNEAU + 1)]));
  assert.equal(refus.success, false);
});

test('M-05 : plus de 10 anneaux refusés ; anneau dégénéré refusé', () => {
  const onze = Array.from({ length: MAX_ANNEAUX_POLYGONE + 1 }, () => anneau(8));
  assert.equal(createPlotSchema.safeParse(parcelle(onze)).success, false);
  const plat = [[15.3, -4.3], [15.31, -4.3], [15.32, -4.3], [15.3, -4.3]];
  assert.equal(createPlotSchema.safeParse(parcelle([plat])).success, false, 'aire nulle');
  const repete = [[15.3, -4.3], [15.3, -4.3], [15.31, -4.3], [15.3, -4.3]];
  assert.equal(createPlotSchema.safeParse(parcelle([repete])).success, false, 'moins de 3 sommets distincts');
  assert.equal(createPlotSchema.safeParse(parcelle([anneau(4)])).success, true);
});

/* ── M-06 : URL https uniquement ─────────────────────────────────────────── */

test('M-06 : javascript:, data:, http: et identifiants intégrés refusés', () => {
  for (const url of ['javascript:alert(1)', 'data:text/html,<b>x</b>', 'http://exemple.cd', 'https://user:pass@exemple.cd', 'ftp://x.cd', '']) {
    assert.equal(estHttpsUrl(url), false, url);
  }
  assert.equal(estHttpsUrl('https://agrikonnect.africa/logo.png'), true);
  const site = updateOrganizationSchema.safeParse({ profileDetails: { website: 'javascript:alert(document.cookie)' } });
  assert.equal(site.success, false);
  assert.match(JSON.stringify(site.error.issues), /https/, 'refus motivé par le schéma https');
  assert.equal(updateOrganizationSchema.safeParse({ profileDetails: { website: 'https://awa.exemple.cd' } }).success, true);
  assert.equal(updateOrganizationSchema.safeParse({ logoUrl: 'javascript:alert(1)' }).success, false);
  assert.equal(updateMeSchema.safeParse({ avatarUrl: 'javascript:alert(1)' }).success, false);
  assert.equal(updateMeSchema.safeParse({ avatarUrl: 'https://cdn.exemple.cd/a.png' }).success, true);
});

/* ── M-03 : PATCH /cooperatives/current strict ───────────────────────────── */

test('M-03 : schéma de mise à jour coopérative strict et borné', () => {
  assert.equal(updateCooperativeSchema.safeParse({ foundedYear: 'abc' }).success, false);
  assert.equal(updateCooperativeSchema.safeParse({ description: 'd'.repeat(3001) }).success, false);
  assert.equal(updateCooperativeSchema.safeParse({ organizationId: 'autre' }).success, false, 'champ inconnu refusé');
  assert.equal(updateCooperativeSchema.safeParse({}).success, false, 'au moins un champ');
  assert.equal(updateCooperativeSchema.safeParse({ foundedYear: 1700 }).success, false);
  assert.equal(updateCooperativeSchema.safeParse({ description: 'Coopérative de maïs', foundedYear: 2015 }).success, true);
});

/* ── H-01 : analyse du CSV sans consultation de la base ──────────────────── */

test('H-01 : l’analyse du CSV ne signale que des erreurs de format', () => {
  const lignes = ['email,consentScopes', 'a@x.cd,profile|plots', '', 'a@x.cd,profile', ',profile', 'b@x.cd,inconnu'];
  const { champ, retenues, problemes } = analyserImport(lignes.filter(Boolean));
  assert.equal(champ, 'email');
  assert.deepEqual(retenues.map((r) => r.identifier), ['a@x.cd', 'b@x.cd']);
  assert.deepEqual(retenues[0].consentScopes, ['profile', 'plots']);
  assert.deepEqual(retenues[1].consentScopes, ['profile'], 'périmètre inconnu → profil seul');
  assert.deepEqual(problemes.map((p) => p.status), ['duplicate', 'error']);
  for (const p of problemes) assert.equal(Object.hasOwn(p, 'identifier'), false, 'aucun identifiant renvoyé');
  assert.equal(MAX_LIGNES_IMPORT, 500);
});

/* ── F-05 : requête GET /media validée ───────────────────────────────────── */

test('F-05 : GET /media — tableaux, limite > 100 et listingId refusés ou ignorés', () => {
  assert.equal(listMediaSchema.safeParse({ farmId: ['farm_0000000001', 'farm_0000000002'] }).success, false);
  assert.equal(listMediaSchema.safeParse({ limit: '101' }).success, false);
  const ok = listMediaSchema.parse({ farmId: 'farm_0000000001' });
  assert.equal(ok.limit, 100);
  assert.equal(ok.page, 1);
  assert.equal(Object.hasOwn(uploadUrlSchema.parse({ filename: 'a.jpg', mimeType: 'image/jpeg', sizeBytes: 10, listingId: 'lst_0000000001' }), 'listingId'), false, 'F-08 : rattachement à une annonce retiré');
});

/* ── F-01 / F-03 : contrôles de démarrage ────────────────────────────────── */

test('F-03 : clés de chiffrement d’au moins 32 caractères en production', () => {
  const longue = 'k'.repeat(LONGUEUR_MIN_CLE);
  assert.equal(verifierCleParametres({ NODE_ENV: 'production', SETTINGS_SECRET_KEY: 'courte' }).erreurs.length, 1);
  assert.equal(verifierCleParametres({ NODE_ENV: 'production', SETTINGS_SECRET_KEY: longue }).erreurs.length, 0);
  assert.equal(verifierSecuriteProduction({ NODE_ENV: 'production', CORS_ORIGIN: 'https://a.cd' }).erreurs.length, 1, 'MFA absente');
  assert.equal(verifierSecuriteProduction({ NODE_ENV: 'production', MFA_ENCRYPTION_KEY: 'courte', CORS_ORIGIN: 'https://a.cd' }).erreurs.length, 1);
  assert.equal(verifierSecuriteProduction({ NODE_ENV: 'production', MFA_ENCRYPTION_KEY: longue, CORS_ORIGIN: 'https://a.cd' }).erreurs.length, 0);
  assert.equal(verifierSecuriteProduction({ NODE_ENV: 'development' }).erreurs.length, 0, 'hors production : aucun blocage');
});

test('F-01 : CORS_ORIGIN « * » refusé en production', () => {
  const longue = 'k'.repeat(LONGUEUR_MIN_CLE);
  const { erreurs } = verifierSecuriteProduction({ NODE_ENV: 'production', MFA_ENCRYPTION_KEY: longue, CORS_ORIGIN: 'https://a.cd, *' });
  assert.equal(erreurs.length, 1);
  assert.match(erreurs[0], /CORS_ORIGIN/);
  assert.doesNotMatch(erreurs[0], /kkkk/, 'aucune valeur de secret dans le message');
});

/* ── M-07 : position contractuelle d'une exploitation privée ─────────────── */

test('M-07 : exploitation privée → position approchée, jamais exacte', () => {
  const ferme = { latitude: -4.321987, longitude: 15.312345, publicLatitude: null, publicLongitude: null };
  const privee = positionContractuelle({ ...ferme, isPublic: false });
  assert.equal(privee.precision, 'approximate');
  assert.notEqual(privee.latitude, ferme.latitude);
  assert.notEqual(privee.longitude, ferme.longitude);
  assert.deepEqual(
    positionContractuelle({ ...ferme, isPublic: false, publicLatitude: -4.32, publicLongitude: 15.31 }),
    { latitude: -4.32, longitude: 15.31, precision: 'approximate' },
  );
  assert.deepEqual(positionContractuelle({ ...ferme, isPublic: true }), { latitude: ferme.latitude, longitude: ferme.longitude, precision: 'exact' });
  assert.equal(positionContractuelle({ latitude: null, longitude: null, isPublic: false }), null);
});

/* ── F-08 : modération limitée au périmètre V1 ───────────────────────────── */

test('F-08 : seules les vérifications sont modérables en V1', () => {
  assert.deepEqual(ENTITES_MODERABLES, ['verification']);
});
