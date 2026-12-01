import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { startHarness } from './e2e/support/harness.mjs';

/**
 * Parcours V1 complet — de bout en bout, base PostgreSQL réelle.
 *
 * Banc : `tests/e2e/support/harness.mjs` (PostgreSQL embarqué + toute la chaîne
 * de migrations, référentiels du seed, stub GoTrue, API Express complète).
 * Les étapes s'enchaînent dans l'ordre et partagent leur état : chaque test
 * vérifie à la fois la réponse HTTP et ce qui est réellement écrit en base
 * (audit, outbox), sans aucun double applicatif.
 *
 *   1. inscription + connexion d'un producteur, création de son organisation ;
 *   2. exploitation ;
 *   3. parcelle polygonale : surface calculée, code PLT-CD-… ;
 *   4. bornage modifié : audit ancienne/nouvelle géométrie + plot.boundary_changed ;
 *   5. récolte : code LOT-CD-… + lecture par l'API d'intégration (jeton de service) ;
 *   6. second producteur d'une autre organisation : 404 partout (isolation).
 */

const PASSWORD = 'MotDePasse!2026';
const SERVICE_TOKEN = `e2e-${'s'.repeat(40)}`;

let h;
const comptes = {};
const etat = {};

const inscrire = async (cle) => {
  const email = `${cle}-flux-v1@agrikonnect.test`;
  const r = await h.request('POST', '/auth/register', {
    body: {
      accountType: 'FARMER',
      firstName: cle,
      lastName: 'Flux',
      email,
      phone: cle === 'awa' ? '+243810000001' : '+243810000002',
      password: PASSWORD,
      confirmPassword: PASSWORD,
      acceptedTerms: true,
      countryCode: 'CD',
      province: 'Kinshasa',
      city: 'Kinshasa',
      locale: 'fr',
    },
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const id = r.body.data.user.id;
  // Compte vérifié posé explicitement : la recette ne dépend pas du stub GoTrue.
  await h.prisma.profile.update({ where: { id }, data: { emailVerifiedAt: new Date() } });

  const c = await h.request('POST', '/auth/login', { body: { identifier: email, password: PASSWORD } });
  assert.equal(c.status, 200, JSON.stringify(c.body));
  comptes[cle] = {
    id,
    organizationId: r.body.data.organization.id,
    token: c.body.data.session.accessToken,
    refreshToken: c.body.data.session.refreshToken,
  };
  return comptes[cle];
};

const as = (cle, method, path, opts = {}) => h.request(method, path, { token: comptes[cle].token, ...opts });
const idem = () => ({ 'idempotency-key': randomUUID() });

// Polygones près de Kinshasa (GeoJSON [lng, lat], anneau fermé), coordonnées
// littérales : une addition flottante (15.3 + 0.002) ne survit pas à l'aller-retour JSON.
const PETIT_CARRE = { // ≈ 111 m × 111 m ≈ 1,23 ha
  type: 'Polygon',
  coordinates: [[[15.3, -4.33], [15.301, -4.33], [15.301, -4.329], [15.3, -4.329], [15.3, -4.33]]],
};
const GRAND_CARRE = { // côté doublé → surface × 4 ≈ 4,9 ha
  type: 'Polygon',
  coordinates: [[[15.3, -4.33], [15.302, -4.33], [15.302, -4.328], [15.3, -4.328], [15.3, -4.33]]],
};

before(async () => {
  h = await startHarness();
  // Posé APRÈS le démarrage : le harnais réécrit l'environnement ; le garde
  // `serviceAuth` relit la variable à chaque requête.
  process.env.INTEGRATION_SERVICE_TOKENS = `geo-worker:${SERVICE_TOKEN}`;
  const manioc = await h.prisma.crop.findUnique({ where: { slug: 'manioc' } });
  assert.ok(manioc, 'référentiel des cultures chargé par le seed');
  etat.cropId = manioc.id;
}, { timeout: 300_000 });

after(async () => {
  delete process.env.INTEGRATION_SERVICE_TOKENS;
  await h?.stop?.();
});

test('1 — inscription, connexion et organisation (province, devise)', async () => {
  const awa = await inscrire('awa');
  assert.ok(awa.token, 'jeton d’accès délivré');
  assert.ok(awa.refreshToken, 'jeton de rafraîchissement délivré');

  const moi = await as('awa', 'GET', '/me');
  assert.equal(moi.status, 200, JSON.stringify(moi.body));

  const coop = await as('awa', 'POST', '/organizations', {
    body: {
      type: 'COOPERATIVE',
      name: 'Coopérative Flux V1',
      countryCode: 'CD',
      province: 'Kinshasa',
      city: 'Kinshasa',
      currency: 'CDF',
    },
  });
  assert.equal(coop.status, 201, JSON.stringify(coop.body));
  assert.equal(coop.body.data.province, 'Kinshasa');
  assert.equal(coop.body.data.currency, 'CDF', 'devise normalisée en ISO 4217');

  const enBase = await h.prisma.organization.findUnique({ where: { id: coop.body.data.id } });
  assert.equal(enBase.province, 'Kinshasa');
  assert.equal(enBase.currency, 'CDF');

  const devise = await as('awa', 'POST', '/organizations', {
    body: {
      type: 'COOPERATIVE',
      name: 'Devise invalide',
      countryCode: 'CD',
      province: 'Kinshasa',
      city: 'Kinshasa',
      currency: 'FRANC',
    },
  });
  assert.equal(devise.status, 422, 'une devise hors format ISO 4217 est refusée (erreur de validation)');
});

test('2 — création d’une exploitation (audit + farm.created)', async () => {
  const r = await as('awa', 'POST', '/farms', {
    headers: idem(),
    body: {
      name: 'Ferme du Fleuve',
      farmType: 'FAMILIALE',
      countryCode: 'CD',
      province: 'Kinshasa',
      territory: 'Kinshasa',
      latitude: -4.32,
      longitude: 15.31,
      totalAreaHa: 5,
    },
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  etat.farmId = r.body.data.farm.id;

  const trace = await h.prisma.auditLog.findFirst({ where: { action: 'farm.create', resourceId: etat.farmId } });
  assert.equal(trace?.actorId, comptes.awa.id);
  const evt = await h.prisma.domainEvent.findFirst({ where: { type: 'farm.created', aggregateId: etat.farmId } });
  assert.equal(evt?.organizationId, comptes.awa.organizationId);
  assert.equal(evt?.countryCode, 'CD');
});

test('3 — parcelle polygonale : surface calculée et code traçable PLT-CD-…', async () => {
  etat.geometrieInitiale = PETIT_CARRE;
  const r = await as('awa', 'POST', '/plots', {
    headers: idem(),
    body: { farmId: etat.farmId, name: 'Parcelle Nord', geometry: etat.geometrieInitiale, currentCropId: etat.cropId, status: 'ACTIVE' },
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const { plot, computed } = r.body.data;
  etat.plotId = plot.id;

  assert.match(plot.code, /^PLT-CD-[0-9A-HJKMNP-TV-Z]{8}$/);
  assert.equal(computed.areaSource, 'derived', 'surface dérivée du polygone, pas déclarée');
  assert.ok(plot.areaHa > 1.1 && plot.areaHa < 1.4, `≈ 1,23 ha attendus, reçu ${plot.areaHa}`);
  assert.equal(plot.countryCode, 'CD', 'copie territoriale de l’exploitation');
  assert.equal(plot.province, 'Kinshasa');
  assert.ok(plot.latitude > -4.33 && plot.latitude < -4.329, `centroïde (latitude) dans le polygone : ${plot.latitude}`);
  assert.ok(plot.longitude > 15.3 && plot.longitude < 15.301, `centroïde (longitude) dans le polygone : ${plot.longitude}`);
  assert.equal(plot.geometryType, 'POLYGON');
});

test('4 — bornage modifié : audit ancienne + nouvelle géométrie, événement plot.boundary_changed', async () => {
  const nouvelle = GRAND_CARRE;
  const r = await as('awa', 'PATCH', `/plots/${etat.plotId}`, { body: { geometry: nouvelle, version: 1 } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(r.body.data.areaHa > 4.4 && r.body.data.areaHa < 5.4, `surface recalculée, reçu ${r.body.data.areaHa}`);

  const trace = await h.prisma.auditLog.findFirst({ where: { action: 'plot.boundary.update', resourceId: etat.plotId } });
  assert.ok(trace, 'trace de bornage écrite');
  assert.equal(trace.actorId, comptes.awa.id);
  assert.deepEqual(trace.oldValue.geometry, etat.geometrieInitiale, 'ancienne géométrie conservée');
  assert.deepEqual(trace.newValue.geometry, nouvelle, 'nouvelle géométrie conservée');

  const evt = await h.prisma.domainEvent.findFirst({ where: { type: 'plot.boundary_changed', aggregateId: etat.plotId } });
  assert.ok(evt, 'événement de bornage publié');
  assert.equal(evt.payload.code, r.body.data.code);

  // Concurrence optimiste : une écriture sur une version périmée est refusée sans rien écrire.
  const perime = await as('awa', 'PATCH', `/plots/${etat.plotId}`, { body: { name: 'Écrasement', version: 1 } });
  assert.equal(perime.status, 409);
});

test('5 — récolte : code LOT-CD-…, lue par l’API d’intégration avec jeton de service', async () => {
  const r = await as('awa', 'POST', '/productions', {
    headers: idem(),
    body: {
      farmId: etat.farmId, plotId: etat.plotId, cropId: etat.cropId,
      harvestedAt: '2026-11-15', season: '2026-B', quantity: 1200, unit: 'KG', qualityGrade: 'GRADE_A',
    },
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const { production } = r.body.data;
  etat.productionId = production.id;
  assert.match(production.lotCode, /^LOT-CD-2026-[0-9A-HJKMNP-TV-Z]{8}$/);
  assert.equal(production.countryCode, 'CD');

  // Sans jeton de service, ou avec une session utilisateur : refus.
  const sansJeton = await h.request('GET', '/integration/events');
  assert.equal(sansJeton.status, 401);
  const avecSession = await as('awa', 'GET', '/integration/events');
  assert.equal(avecSession.status, 401, 'une session utilisateur n’ouvre pas l’API d’intégration');

  // Lecture paginée par curseur jusqu'à trouver la récolte.
  let after = '0';
  let declare = null;
  const vus = [];
  for (let page = 0; page < 20 && !declare; page += 1) {
    const ev = await h.request('GET', `/integration/events?after=${after}&limit=50`, { token: SERVICE_TOKEN });
    assert.equal(ev.status, 200, JSON.stringify(ev.body));
    vus.push(...ev.body.data.items.map((e) => e.type));
    declare = ev.body.data.items.find((e) => e.type === 'harvest.declared' && e.aggregateId === etat.productionId);
    if (!ev.body.data.hasMore) break;
    after = ev.body.data.nextAfter;
  }
  assert.ok(declare, `harvest.declared lu via l’API (types vus : ${vus.join(', ')})`);
  assert.equal(declare.payload.lotCode, production.lotCode);
  assert.equal(declare.payload.plotId, etat.plotId);
  assert.ok(!('email' in declare.payload) && !('phone' in declare.payload), 'aucune donnée personnelle');
  for (const attendu of ['farm.created', 'plot.created', 'plot.boundary_changed', 'harvest.declared']) {
    assert.ok(vus.includes(attendu), `${attendu} présent dans l’outbox`);
  }

  // Représentation stable de la récolte, prête pour une publication V2/V5/V9.
  const recolte = await h.request('GET', `/integration/harvests/${etat.productionId}`, { token: SERVICE_TOKEN });
  assert.equal(recolte.status, 200, JSON.stringify(recolte.body));
  assert.equal(recolte.body.data.contractVersion, 1);
  assert.equal(recolte.body.data.lotCode, production.lotCode);
  assert.match(recolte.body.data.origin.plotCode, /^PLT-CD-/);
  assert.equal(recolte.body.data.publication.harvestId, etat.productionId);
  assert.equal(recolte.body.data.publication.quantityKg, 1200);

  const parcelle = await h.request('GET', `/integration/plots/${etat.plotId}`, { token: SERVICE_TOKEN });
  assert.equal(parcelle.status, 200);
  assert.equal(parcelle.body.data.geometry.type, 'Polygon');
});

test('6 — un producteur d’une autre organisation : 404 sur chaque ressource (isolation)', async () => {
  await inscrire('ben');

  for (const chemin of [`/farms/${etat.farmId}`, `/plots/${etat.plotId}`, `/productions/${etat.productionId}`]) {
    const lecture = await as('ben', 'GET', chemin);
    assert.equal(lecture.status, 404, `${chemin} : ${JSON.stringify(lecture.body)}`);
  }

  const modif = await as('ben', 'PATCH', `/plots/${etat.plotId}`, { body: { name: 'Piratage' } });
  assert.equal(modif.status, 404);
  const archive = await as('ben', 'DELETE', `/productions/${etat.productionId}`);
  assert.equal(archive.status, 404);

  // Organisation tierce choisie explicitement : 404, sans en confirmer l'existence.
  const tenantForce = await as('ben', 'GET', '/farms', { headers: { 'x-organization-id': comptes.awa.organizationId } });
  assert.equal(tenantForce.status, 404);

  // Rattachement d'une récolte de Ben à la parcelle d'Awa : refusé.
  const fermeBen = await as('ben', 'POST', '/farms', {
    headers: idem(),
    body: {
      name: 'Ferme de Ben',
      farmType: 'FAMILIALE',
      countryCode: 'CD',
      province: 'Kinshasa',
      territory: 'Kinshasa',
    },
  });
  assert.equal(fermeBen.status, 201, JSON.stringify(fermeBen.body));
  const vol = await as('ben', 'POST', '/productions', {
    headers: idem(),
    body: { farmId: fermeBen.body.data.farm.id, plotId: etat.plotId, cropId: etat.cropId, harvestedAt: '2026-11-20', season: '2026-B', quantity: 1, unit: 'KG' },
  });
  assert.equal(vol.status, 404);

  // Rien n'a été modifié chez Awa.
  const intacte = await h.prisma.plot.findUnique({ where: { id: etat.plotId } });
  assert.equal(intacte.name, 'Parcelle Nord');
  assert.equal(intacte.deletedAt, null);
  const recolte = await h.prisma.production.findUnique({ where: { id: etat.productionId } });
  assert.equal(recolte.deletedAt, null);
});

test('7 — atomicité en base réelle : sans outbox, la modification est entièrement annulée', async () => {
  const avant = await h.prisma.plot.findUnique({ where: { id: etat.plotId } });
  const auditsAvant = await h.prisma.auditLog.count({ where: { resourceId: etat.plotId } });

  // Panne simulée de l'outbox : l'INSERT de l'événement échoue dans la transaction.
  await h.prisma.$executeRawUnsafe('ALTER TABLE "domain_events" RENAME TO "domain_events_hors_service"');
  let r;
  try {
    r = await as('awa', 'PATCH', `/plots/${etat.plotId}`, { body: { name: 'Jamais enregistré', version: avant.version } });
  } finally {
    await h.prisma.$executeRawUnsafe('ALTER TABLE "domain_events_hors_service" RENAME TO "domain_events"');
  }
  assert.equal(r.status, 500, `panne serveur signalée comme telle : ${JSON.stringify(r.body)}`);

  const apres = await h.prisma.plot.findUnique({ where: { id: etat.plotId } });
  assert.equal(apres.name, avant.name, 'la parcelle n’a pas été modifiée');
  assert.equal(apres.version, avant.version, 'version inchangée : transaction annulée');
  const auditsApres = await h.prisma.auditLog.count({ where: { resourceId: etat.plotId } });
  assert.equal(auditsApres, auditsAvant, 'aucune trace d’audit orpheline');

  // L'outbox rétablie, la même modification passe avec audit et événement.
  const ok = await as('awa', 'PATCH', `/plots/${etat.plotId}`, { body: { name: 'Parcelle Nord renommée', version: avant.version } });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.ok(await h.prisma.domainEvent.findFirst({ where: { type: 'plot.updated', aggregateId: etat.plotId } }));
});
