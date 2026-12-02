// Audit M3 — coopératives : écriture + audit atomiques ; import tout-ou-rien.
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

// updateCurrent
rep(`  const updated = await prisma.cooperative.update({
    where: { id: cooperative.id },
    data: {
      ...(payload.legalStatus !== undefined ? { legalStatus: payload.legalStatus } : {}),
      ...(payload.foundedYear !== undefined ? { foundedYear: payload.foundedYear } : {}),
      ...(payload.description !== undefined ? { description: payload.description } : {}),
      ...(payload.province !== undefined ? { province: payload.province } : {}),
      ...(payload.territory !== undefined ? { territory: payload.territory } : {}),
    },
  });

  await audit({
    actorId: req.user.id,
    action: 'cooperative.update',
    resource: 'cooperatives',
    resourceId: cooperative.id,
    req,
    newValue: payload,
  });

  return updated;
};`,
`  // Audit M3 (2026-12-02) — modification et trace d'audit atomiques.
  return prisma.$transaction(async (tx) => {
    const updated = await tx.cooperative.update({
      where: { id: cooperative.id },
      data: {
        ...(payload.legalStatus !== undefined ? { legalStatus: payload.legalStatus } : {}),
        ...(payload.foundedYear !== undefined ? { foundedYear: payload.foundedYear } : {}),
        ...(payload.description !== undefined ? { description: payload.description } : {}),
        ...(payload.province !== undefined ? { province: payload.province } : {}),
        ...(payload.territory !== undefined ? { territory: payload.territory } : {}),
      },
    });

    await audit({
      db: tx,
      actorId: req.user.id,
      action: 'cooperative.update',
      resource: 'cooperatives',
      resourceId: cooperative.id,
      req,
      newValue: payload,
    });

    return updated;
  });
};`);

// addMember
rep(`  // COOP-02 : invitation avec consentement enregistré
  const member = await prisma.cooperativeMember.create({
    data: {
      cooperativeId,
      memberUserId: profile.id,
      status: 'INVITED',
      consentScopes: payload.consentScopes,
      invitedBy: req.user.id,
      joinedAt: payload.joinedAt ?? null,
      consentRecordedAt: new Date(),
    },
  });

  await audit({
    actorId: req.user.id,
    action: 'cooperative.member.invite',
    resource: 'cooperative_members',
    resourceId: member.id,
    req,
    newValue: { cooperativeId, memberUserId: profile.id, consentScopes: payload.consentScopes },
  });

  return member;
};`,
`  // COOP-02 : invitation avec consentement enregistré.
  // Audit M3 (2026-12-02) — invitation et trace d'audit atomiques.
  return prisma.$transaction(async (tx) => {
    const member = await tx.cooperativeMember.create({
      data: {
        cooperativeId,
        memberUserId: profile.id,
        status: 'INVITED',
        consentScopes: payload.consentScopes,
        invitedBy: req.user.id,
        joinedAt: payload.joinedAt ?? null,
        consentRecordedAt: new Date(),
      },
    });

    await audit({
      db: tx,
      actorId: req.user.id,
      action: 'cooperative.member.invite',
      resource: 'cooperative_members',
      resourceId: member.id,
      req,
      newValue: { cooperativeId, memberUserId: profile.id, consentScopes: payload.consentScopes },
    });

    return member;
  });
};`);

// updateMember
rep(`  const updated = await prisma.cooperativeMember.update({
    where: { id: memberId },
    data: {
      ...(payload.status ? { status: payload.status } : {}),
      ...(payload.consentScopes ? { consentScopes: payload.consentScopes, consentRecordedAt: new Date() } : {}),
      ...(payload.status === 'ACTIVE' && !member.joinedAt ? { joinedAt: new Date() } : {}),
    },
  });

  if (payload.status === 'REMOVED') {
    await audit({
      actorId: req.user.id,
      action: 'cooperative.member.remove',
      resource: 'cooperative_members',
      resourceId: memberId,
      req,
    });
  }

  return updated;
};`,
`  // Audit M3 (2026-12-02) — modification et trace d'audit (retrait) atomiques.
  return prisma.$transaction(async (tx) => {
    const updated = await tx.cooperativeMember.update({
      where: { id: memberId },
      data: {
        ...(payload.status ? { status: payload.status } : {}),
        ...(payload.consentScopes ? { consentScopes: payload.consentScopes, consentRecordedAt: new Date() } : {}),
        ...(payload.status === 'ACTIVE' && !member.joinedAt ? { joinedAt: new Date() } : {}),
      },
    });

    if (payload.status === 'REMOVED') {
      await audit({
        db: tx,
        actorId: req.user.id,
        action: 'cooperative.member.remove',
        resource: 'cooperative_members',
        resourceId: memberId,
        req,
      });
    }

    return updated;
  });
};`);

// importMembers : boucle + audit dans une transaction quand ce n'est pas un essai à blanc
rep(`  const results = [];
  const seen = new Set();
  let createdCount = 0;

  for (let i = 1; i < lines.length; i += 1) {`,
`  /*
   * Audit M3 (2026-12-02) — import TOUT-OU-RIEN : hors essai à blanc, lectures,
   * créations et audit sont dans une seule transaction. Avant, une erreur à la
   * ligne N laissait les N-1 premières invitations créées sans trace d'audit.
   */
  const executer = (fn) => (dryRun
    ? fn(prisma)
    : prisma.$transaction(fn, { maxWait: 10_000, timeout: 60_000 }));

  return executer(async (db) => {
  const results = [];
  const seen = new Set();
  let createdCount = 0;

  for (let i = 1; i < lines.length; i += 1) {`);
rep(`    // eslint-disable-next-line no-await-in-loop
    const profile = await prisma.profile.findFirst({
      where: {
        ...(headers.includes('email') ? { email: identifier } : { phone: identifier }),`,
`    // eslint-disable-next-line no-await-in-loop
    const profile = await db.profile.findFirst({
      where: {
        ...(headers.includes('email') ? { email: identifier } : { phone: identifier }),`);
rep(`    // eslint-disable-next-line no-await-in-loop
    const existing = await prisma.cooperativeMember.findUnique({
      where: { cooperativeId_memberUserId: { cooperativeId, memberUserId: profile.id } },
    });

    if (existing) {
      results.push({ line, status: 'duplicate', message: 'Déjà membre de la coopérative', identifier });`,
`    // eslint-disable-next-line no-await-in-loop
    const existing = await db.cooperativeMember.findUnique({
      where: { cooperativeId_memberUserId: { cooperativeId, memberUserId: profile.id } },
    });

    if (existing) {
      results.push({ line, status: 'duplicate', message: 'Déjà membre de la coopérative', identifier });`);
rep(`    if (!dryRun) {
      // eslint-disable-next-line no-await-in-loop
      await prisma.cooperativeMember.create({`,
`    if (!dryRun) {
      // eslint-disable-next-line no-await-in-loop
      await db.cooperativeMember.create({`);
rep(`  if (!dryRun) {
    await audit({
      actorId: req.user.id,
      action: 'cooperative.members.import',
      resource: 'cooperative_members',
      resourceId: cooperativeId,
      req,
      newValue: summary,
    });
  }

  return { summary, results };
};`,
`  if (!dryRun) {
    await audit({
      db,
      actorId: req.user.id,
      action: 'cooperative.members.import',
      resource: 'cooperative_members',
      resourceId: cooperativeId,
      req,
      newValue: summary,
    });
  }

  return { summary, results };
  });
};`);

fs.writeFileSync(f, s);
console.log('OK');
