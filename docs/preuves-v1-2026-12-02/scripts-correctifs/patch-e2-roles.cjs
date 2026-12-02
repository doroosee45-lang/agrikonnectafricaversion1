// Audit E2 — transforme admin.service.js (remplacements exacts, échoue si une ancre manque).
const fs = require('fs');
const f = process.argv[2];
let s = fs.readFileSync(f, 'utf8');
const eol = s.includes('\r\n') ? '\r\n' : '\n';
const N = (t) => t.split('\n').join(eol);
const rep = (a, b) => {
  a = N(a); b = N(b);
  const n = s.split(a).length - 1;
  if (n !== 1) throw new Error(`ancre trouvée ${n} fois : ${a.slice(0, 90)}`);
  s = s.replace(a, () => b);
};

rep(`export const assertNotLastSuperAdmin = async (userId) => {
  const porteurs = await prisma.membership.findMany({`,
`export const assertNotLastSuperAdmin = async (userId, db = prisma) => {
  const porteurs = await db.membership.findMany({`);

rep(`const resolveTargetMembership = async (req, userId, organizationId) => {
  const memberships = await prisma.membership.findMany({ where: { userId } });

  if (organizationId) {
    const trouvee = memberships.find((m) => m.organizationId === organizationId);
    if (trouvee) return trouvee;
    const organisation = await prisma.organization.findUnique({ where: { id: organizationId } });
    if (!organisation || organisation.deletedAt) throw ApiError.notFound('Organisation introuvable');
    return prisma.membership.create({`,
`const resolveTargetMembership = async (req, userId, organizationId, db = prisma) => {
  const memberships = await db.membership.findMany({ where: { userId } });

  if (organizationId) {
    const trouvee = memberships.find((m) => m.organizationId === organizationId);
    if (trouvee) return trouvee;
    const organisation = await db.organization.findUnique({ where: { id: organizationId } });
    if (!organisation || organisation.deletedAt) throw ApiError.notFound('Organisation introuvable');
    return db.membership.create({`);

rep(`/**
 * U-M2-3 — résout l'adhésion cible d'une mutation de rôle.`,
`/**
 * Audit E2 — verrou transactionnel (relâché au COMMIT/ROLLBACK) qui sérialise
 * les mutations de rôles de gouvernance. Volume très faible : aucun coût
 * notable, et il rend sûres les gardes « rôle déjà porté » et « dernier
 * SUPER_ADMIN ».
 */
export const CLE_VERROU_ROLES = 'agrikonnect:gouvernance:roles';
const verrouGouvernanceRoles = (tx) =>
  tx.$executeRaw\`SELECT pg_advisory_xact_lock(hashtextextended(\${CLE_VERROU_ROLES}, 0))\`;

/**
 * U-M2-3 — résout l'adhésion cible d'une mutation de rôle.`);

// grantRole
rep(`  const membership = await resolveTargetMembership(req, id, organizationId);
  const avant = [...(membership.roles ?? [])];
  if (avant.includes(role)) throw ApiError.conflict('Ce rôle est déjà attribué à cet utilisateur');
  const apres = [...new Set([...avant, role])];

  await prisma.membership.update({ where: { id: membership.id }, data: { roles: apres } });

  await audit({
    actorId: req.user.id,
    action: role === 'SUPER_ADMIN' ? 'admin.superadmin.granted' : 'admin.role.granted',
    resource: 'memberships',
    resourceId: membership.id,
    req,
    oldValue: { roles: avant },
    newValue: { roles: apres, reason },
  });

  await publishDomainEvent({
    type: DOMAIN_EVENTS.MEMBERSHIP_ROLES_CHANGED,
    aggregateType: 'membership',
    aggregateId: membership.id,
    organizationId: membership.organizationId,
    actorId: req.user.id,
    payload: { userId: id, rolesBefore: avant, rolesAfter: apres },
  });

  return { userId: id, organizationId: membership.organizationId, roles: apres };
};`,
`  /*
   * Audit E2 (2026-12-02) — adhésion, rôles, audit et outbox dans UNE
   * transaction, sérialisée par verrou : un échec d'audit ou d'outbox annule le
   * changement de privilège, et deux mutations simultanées ne peuvent plus
   * s'écraser (lecture des rôles APRÈS le verrou).
   */
  return prisma.$transaction(async (tx) => {
    await verrouGouvernanceRoles(tx);
    const membership = await resolveTargetMembership(req, id, organizationId, tx);
    const avant = [...(membership.roles ?? [])];
    if (avant.includes(role)) throw ApiError.conflict('Ce rôle est déjà attribué à cet utilisateur');
    const apres = [...new Set([...avant, role])];

    await tx.membership.update({ where: { id: membership.id }, data: { roles: apres } });

    await audit({
      db: tx,
      actorId: req.user.id,
      action: role === 'SUPER_ADMIN' ? 'admin.superadmin.granted' : 'admin.role.granted',
      resource: 'memberships',
      resourceId: membership.id,
      req,
      oldValue: { roles: avant },
      newValue: { roles: apres, reason },
    });

    await publishDomainEvent({
      db: tx,
      type: DOMAIN_EVENTS.MEMBERSHIP_ROLES_CHANGED,
      aggregateType: 'membership',
      aggregateId: membership.id,
      organizationId: membership.organizationId,
      actorId: req.user.id,
      payload: { userId: id, rolesBefore: avant, rolesAfter: apres },
    });

    return { userId: id, organizationId: membership.organizationId, roles: apres };
  });
};`);

// revokeRole
rep(`  const porteurs = await prisma.membership.findMany({
    where: { userId: id, roles: { has: role } },
  });
  if (porteurs.length === 0) throw ApiError.notFound('Ce rôle n\\'est pas attribué à cet utilisateur');

  if (role === 'SUPER_ADMIN') await assertNotLastSuperAdmin(id);

  const resultats = [];
  for (const membership of porteurs) {
    const avant = [...membership.roles];
    const apres = avant.filter((r) => r !== role);
    // eslint-disable-next-line no-await-in-loop
    await prisma.membership.update({ where: { id: membership.id }, data: { roles: apres } });
    resultats.push({ organizationId: membership.organizationId, roles: apres });
    // eslint-disable-next-line no-await-in-loop
    await audit({
      actorId: req.user.id,
      action: role === 'SUPER_ADMIN' ? 'admin.superadmin.revoked' : 'admin.role.revoked',
      resource: 'memberships',
      resourceId: membership.id,
      req,
      oldValue: { roles: avant },
      newValue: { roles: apres },
    });
    // eslint-disable-next-line no-await-in-loop
    await publishDomainEvent({
      type: DOMAIN_EVENTS.MEMBERSHIP_ROLES_CHANGED,
      aggregateType: 'membership',
      aggregateId: membership.id,
      organizationId: membership.organizationId,
      actorId: req.user.id,
      payload: { userId: id, rolesBefore: avant, rolesAfter: apres },
    });
  }
`,
`  /*
   * Audit E2 (2026-12-02) — une seule transaction sérialisée : la garde RG-G2
   * (dernier SUPER_ADMIN) est évaluée APRÈS le verrou, donc deux révocations
   * simultanées ne peuvent plus retirer le dernier titulaire ; audit et outbox
   * sont atomiques avec la mutation.
   */
  const resultats = await prisma.$transaction(async (tx) => {
    await verrouGouvernanceRoles(tx);
    const porteurs = await tx.membership.findMany({
      where: { userId: id, roles: { has: role } },
    });
    if (porteurs.length === 0) throw ApiError.notFound('Ce rôle n\\'est pas attribué à cet utilisateur');

    if (role === 'SUPER_ADMIN') await assertNotLastSuperAdmin(id, tx);

    const lignes = [];
    for (const membership of porteurs) {
      const avant = [...membership.roles];
      const apres = avant.filter((r) => r !== role);
      // eslint-disable-next-line no-await-in-loop
      await tx.membership.update({ where: { id: membership.id }, data: { roles: apres } });
      lignes.push({ organizationId: membership.organizationId, roles: apres });
      // eslint-disable-next-line no-await-in-loop
      await audit({
        db: tx,
        actorId: req.user.id,
        action: role === 'SUPER_ADMIN' ? 'admin.superadmin.revoked' : 'admin.role.revoked',
        resource: 'memberships',
        resourceId: membership.id,
        req,
        oldValue: { roles: avant },
        newValue: { roles: apres },
      });
      // eslint-disable-next-line no-await-in-loop
      await publishDomainEvent({
        db: tx,
        type: DOMAIN_EVENTS.MEMBERSHIP_ROLES_CHANGED,
        aggregateType: 'membership',
        aggregateId: membership.id,
        organizationId: membership.organizationId,
        actorId: req.user.id,
        payload: { userId: id, rolesBefore: avant, rolesAfter: apres },
      });
    }
    return lignes;
  });
`);

fs.writeFileSync(f, s);
console.log('OK');
