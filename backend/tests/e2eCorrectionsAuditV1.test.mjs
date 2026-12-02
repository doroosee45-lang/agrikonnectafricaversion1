import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { startHarness } from './e2e/support/harness.mjs';

/**
 * Corrections de l'audit backend V1 (2026-12-02) — preuves sur PostgreSQL RÉEL.
 *
 * Banc : `tests/e2e/support/harness.mjs` (PostgreSQL embarqué, chaîne complète
 * de migrations, seed, API Express). Les tests à faux Prisma ne prouvent ni
 * l'atomicité ni la résistance à la concurrence : ceux-ci le font.
 *
 *   E2 — rôles de gouvernance : deux révocations simultanées ne retirent pas le
 *        dernier SUPER_ADMIN ; un échec d'outbox annule le changement de rôle.
 *   M1 — création sans Idempotency-Key : un échec d'outbox annule la création.
 *   M2 — décision KYC : deux décisions simultanées → une seule appliquée (409).
 *   M3 — signalements : décision conditionnelle ; création + audit atomiques.
 *
 * Pour provoquer un échec d'écriture réel, une table est renommée le temps
 * d'un appel, puis restaurée (base embarquée jetable uniquement).
 */

const PASSWORD = 'MotDePasse!2026';
let h;
let admin;
let verification;
let reports;
const comptes = {};

const inscrire = async (cle, phone) => {
  const email = `${cle}-audit-v1@agrikonnect.test`;
  const r = await h.request('POST', '/auth/register', {
    body: {
      accountType: 'FARMER', firstName: cle, lastName: 'Audit', email, phone,
      password: PASSWORD, confirmPassword: PASSWORD, acceptedTerms: true,
      countryCode: 'CD', province: 'Kinshasa', city: 'Kinshasa', locale: 'fr',
    },
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const id = r.body.data.user.id;
  await h.prisma.profile.update({ where: { id }, data: { emailVerifiedAt: new Date() } });
  const c = await h.request('POST', '/auth/login', { body: { identifier: email, password: PASSWORD } });
  assert.equal(c.status, 200, JSON.stringify(c.body));
  comptes[cle] = { id, email, organizationId: r.body.data.organization.id, token: c.body.data.session.accessToken };
  return comptes[cle];
};

/** Requête « service » minimale : utilisateur, rôles, organisation active. */
const reqDe = (cle, roles) => ({
  user: { id: comptes[cle].id, email: comptes[cle].email, roles },
  tenant: { organizationId: comptes[cle].organizationId, roles, effectiveRoles: roles },
  headers: { 'user-agent': 'e2e-corrections-audit' },
  ip: '127.0.0.1',
  locale: 'fr',
});

/** Rend une table indisponible le temps de `fn`, puis la restaure. */
const sansTable = async (table, fn) => {
  await h.prisma.$executeRawUnsafe(`ALTER TABLE "${table}" RENAME TO "${table}_hors_service"`);
  try {
    return await fn();
  } finally {
    await h.prisma.$executeRawUnsafe(`ALTER TABLE "${table}_hors_service" RENAME TO "${table}"`);
  }
};

const porteursSuperAdmin = () =>
  h.prisma.membership.count({ where: { status: 'ACTIVE', roles: { has: 'SUPER_ADMIN' } } });

before(async () => {
  h = await startHarness();
  admin = await import('../src/modules/admin/admin.service.js');
  verification = await import('../src/modules/verification/verification.service.js');
  reports = await import('../src/modules/reports/reports.service.js');
  await inscrire('ada', '+243820000001');
  await inscrire('bilal', '+243820000002');
  await inscrire('chloe', '+243820000003');
}, { timeout: 300_000 });

after(async () => {
  await h?.stop?.();
});

test('E2 — deux révocations simultanées ne retirent jamais le dernier SUPER_ADMIN', async () => {
  // Exactement deux titulaires sur la plateforme : Ada et Bilal.
  await h.prisma.membership.updateMany({ where: { roles: { has: 'SUPER_ADMIN' } }, data: { roles: [] } });
  for (const cle of ['ada', 'bilal']) {
    await h.prisma.membership.updateMany({ where: { userId: comptes[cle].id }, data: { roles: ['FARMER', 'SUPER_ADMIN'] } });
  }
  assert.equal(await porteursSuperAdmin(), 2);

  // Chacun révoque l'autre au même instant.
  const resultats = await Promise.allSettled([
    admin.revokeRole(comptes.bilal.id, 'SUPER_ADMIN', reqDe('ada', ['SUPER_ADMIN'])),
    admin.revokeRole(comptes.ada.id, 'SUPER_ADMIN', reqDe('bilal', ['SUPER_ADMIN'])),
  ]);
  const reussites = resultats.filter((r) => r.status === 'fulfilled');
  const refus = resultats.filter((r) => r.status === 'rejected');
  assert.equal(reussites.length, 1, 'une seule révocation passe');
  assert.equal(refus.length, 1, 'la seconde est refusée');
  assert.equal(refus[0].reason.status, 409, String(refus[0].reason?.message));
  assert.equal(await porteursSuperAdmin(), 1, 'il reste exactement un SUPER_ADMIN');

  const traces = await h.prisma.auditLog.count({ where: { action: 'admin.superadmin.revoked' } });
  const evenements = await h.prisma.domainEvent.count({ where: { type: 'membership.roles_changed' } });
  assert.equal(traces, 1, 'une seule trace d’audit : celle de la révocation appliquée');
  assert.equal(evenements, 1, 'un seul événement d’outbox');
});

test('E2 — un échec d’outbox annule entièrement la révocation de rôle', async () => {
  await h.prisma.membership.updateMany({ where: { userId: comptes.chloe.id }, data: { roles: ['FARMER', 'MODERATOR'] } });
  const tracesAvant = await h.prisma.auditLog.count({ where: { action: 'admin.role.revoked', resourceId: { not: null } } });
  const titulaire = (await h.prisma.membership.findMany({ where: { roles: { has: 'SUPER_ADMIN' } } }))[0];
  const cleActeur = titulaire.userId === comptes.ada.id ? 'ada' : 'bilal';

  await sansTable('domain_events', async () => {
    await assert.rejects(() => admin.revokeRole(comptes.chloe.id, 'MODERATOR', reqDe(cleActeur, ['SUPER_ADMIN'])));
  });

  const apres = await h.prisma.membership.findMany({ where: { userId: comptes.chloe.id } });
  assert.ok(apres.some((m) => m.roles.includes('MODERATOR')), 'le rôle n’a pas été retiré');
  const tracesApres = await h.prisma.auditLog.count({ where: { action: 'admin.role.revoked', resourceId: { not: null } } });
  assert.equal(tracesApres, tracesAvant, 'aucune trace d’audit orpheline');

  // Outbox rétablie : la même révocation passe, avec trace et événement.
  await admin.revokeRole(comptes.chloe.id, 'MODERATOR', reqDe(cleActeur, ['SUPER_ADMIN']));
  const final = await h.prisma.membership.findMany({ where: { userId: comptes.chloe.id } });
  assert.ok(final.every((m) => !m.roles.includes('MODERATOR')));
});

test('D12 — suspensions successives ou simultanées : il reste toujours un SUPER_ADMIN actif', async () => {
  // Deux titulaires, comptes actifs.
  await h.prisma.membership.updateMany({ where: { roles: { has: 'SUPER_ADMIN' } }, data: { roles: ['FARMER'] } });
  for (const cle of ['ada', 'bilal']) {
    await h.prisma.membership.updateMany({ where: { userId: comptes[cle].id }, data: { roles: ['FARMER', 'SUPER_ADMIN'] } });
    await h.prisma.profile.update({ where: { id: comptes[cle].id }, data: { status: 'ACTIVE' } });
  }
  const superAdminsActifs = async () => {
    const ids = (await h.prisma.membership.findMany({ where: { status: 'ACTIVE', roles: { has: 'SUPER_ADMIN' } } })).map((m) => m.userId);
    return h.prisma.profile.count({ where: { id: { in: ids }, status: 'ACTIVE', deletedAt: null } });
  };
  const acteur = reqDe('chloe', ['SUPER_ADMIN']);

  // Successives : A suspendu, puis B (dernier compte actif) → refus. Avant D12, A suspendu restait compté.
  await admin.updateUserStatus(comptes.ada.id, { status: 'SUSPENDED', reason: 'recette D12' }, acteur);
  await assert.rejects(
    () => admin.updateUserStatus(comptes.bilal.id, { status: 'SUSPENDED', reason: 'recette D12' }, acteur),
    (e) => e.status === 409,
  );
  assert.equal(await superAdminsActifs(), 1);

  // Simultanées : deux titulaires actifs, deux suspensions au même instant → une seule passe.
  await h.prisma.profile.update({ where: { id: comptes.ada.id }, data: { status: 'ACTIVE' } });
  const resultats = await Promise.allSettled([
    admin.updateUserStatus(comptes.ada.id, { status: 'SUSPENDED', reason: 'recette D12' }, acteur),
    admin.updateUserStatus(comptes.bilal.id, { status: 'SUSPENDED', reason: 'recette D12' }, acteur),
  ]);
  assert.equal(resultats.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal(resultats.find((r) => r.status === 'rejected')?.reason?.status, 409);
  assert.equal(await superAdminsActifs(), 1);

  // Remise en état pour les tests suivants.
  for (const cle of ['ada', 'bilal']) await h.prisma.profile.update({ where: { id: comptes[cle].id }, data: { status: 'ACTIVE' } });
});

test('M1 — sans Idempotency-Key, un échec d’outbox annule la création d’exploitation', async () => {
  const corps = {
    name: `Ferme atomique ${randomUUID().slice(0, 6)}`, farmType: 'FAMILIALE', countryCode: 'CD',
    province: 'Kinshasa', territory: 'Kinshasa', latitude: -4.32, longitude: 15.31, totalAreaHa: 3,
  };
  const avant = await h.prisma.farm.count({ where: { organizationId: comptes.chloe.organizationId } });

  const echec = await sansTable('domain_events', () =>
    h.request('POST', '/farms', { token: comptes.chloe.token, body: corps }));
  assert.equal(echec.status, 500, JSON.stringify(echec.body));
  assert.equal(
    await h.prisma.farm.count({ where: { organizationId: comptes.chloe.organizationId } }),
    avant,
    'aucune exploitation créée sans son événement d’outbox',
  );
  assert.equal(await h.prisma.auditLog.count({ where: { action: 'farm.create', newValue: { path: ['name'], equals: corps.name } } }), 0);

  const ok = await h.request('POST', '/farms', { token: comptes.chloe.token, body: corps });
  assert.equal(ok.status, 201, JSON.stringify(ok.body));
  const farmId = ok.body.data.id;
  assert.ok(await h.prisma.auditLog.findFirst({ where: { action: 'farm.create', resourceId: farmId } }), 'audit écrit');
  assert.ok(await h.prisma.domainEvent.findFirst({ where: { type: 'farm.created', aggregateId: farmId } }), 'événement écrit');
});

test('M2 — décision KYC : deux décisions simultanées, une seule appliquée', async () => {
  const id = `ver-${randomUUID()}`;
  await h.prisma.verification.create({
    data: { id, subjectType: 'PROFILE', subjectId: comptes.chloe.id, organizationId: comptes.chloe.organizationId, level: 'PROFILE_VERIFIED' },
  });
  const instructeur = (cle) => reqDe(cle, ['ADMIN']);

  const resultats = await Promise.allSettled([
    verification.review(id, { status: 'APPROVED' }, instructeur('ada')),
    verification.review(id, { status: 'REJECTED', reason: 'Pièce illisible' }, instructeur('bilal')),
  ]);
  assert.equal(resultats.filter((r) => r.status === 'fulfilled').length, 1);
  const refus = resultats.find((r) => r.status === 'rejected');
  assert.equal(refus?.reason?.status, 409, String(refus?.reason?.message));

  const finale = await h.prisma.verification.findUnique({ where: { id } });
  const gagnante = resultats.find((r) => r.status === 'fulfilled').value;
  assert.equal(finale.status, gagnante.status, 'la décision en base est celle qui a été annoncée comme appliquée');
  const traces = await h.prisma.auditLog.count({ where: { resourceId: id, action: { in: ['verification.approve', 'verification.reject'] } } });
  assert.equal(traces, 1, 'une seule décision tracée');
});

test('M3 — signalement : création et audit atomiques ; décision conditionnelle', async () => {
  const req = reqDe('chloe', ['FARMER']);
  const avant = await h.prisma.report.count();
  await sansTable('audit_logs', async () => {
    await assert.rejects(() => reports.create({ subjectType: 'FARM', subjectId: 'f-1', reason: 'SPAM' }, req));
  });
  assert.equal(await h.prisma.report.count(), avant, 'aucun signalement sans sa trace d’audit');

  const cree = await reports.create({ subjectType: 'FARM', subjectId: 'f-1', reason: 'SPAM' }, req);
  const resultats = await Promise.allSettled([
    reports.review(cree.id, { status: 'RESOLVED', decision: 'Retiré' }, reqDe('ada', ['ADMIN'])),
    reports.review(cree.id, { status: 'REJECTED', decision: 'Sans objet' }, reqDe('bilal', ['ADMIN'])),
  ]);
  assert.equal(resultats.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal(resultats.find((r) => r.status === 'rejected')?.reason?.status, 409);
  assert.equal(await h.prisma.auditLog.count({ where: { action: 'report.review', resourceId: cree.id } }), 1);
});
