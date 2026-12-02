// Audit M3 — signalements, médias, dépôt KYC : écriture + audit atomiques.
const fs = require('fs');
const path = require('path');
const racine = process.argv[2];

const patcher = (rel, remplacements) => {
  const f = path.join(racine, rel);
  let s = fs.readFileSync(f, 'utf8');
  const eol = s.includes('\r\n') ? '\r\n' : '\n';
  const N = (t) => t.split('\n').join(eol);
  for (const [a0, b0] of remplacements) {
    const a = N(a0); const b = N(b0);
    const n = s.split(a).length - 1;
    if (n !== 1) throw new Error(`${rel} : ancre trouvée ${n} fois : ${a.slice(0, 90)}`);
    s = s.replace(a, () => b);
  }
  fs.writeFileSync(f, s);
  console.log('OK', rel);
};

patcher('src/modules/reports/reports.service.js', [
[`export const create = async (payload, req) => {
  const report = await prisma.report.create({
    data: {
      id: resolveId(),
      reporterId: req.user.id,
      subjectType: payload.subjectType,
      subjectId: payload.subjectId,
      reason: payload.reason,
      details: payload.details ?? null,
    },
  });

  await audit({
    actorId: req.user.id,
    action: 'report.create',
    resource: 'reports',
    resourceId: report.id,
    req,
    newValue: { subjectType: payload.subjectType, subjectId: payload.subjectId, reason: payload.reason },
  });

  return report;
};`,
`export const create = async (payload, req) =>
  // Audit M3 (2026-12-02) — signalement et trace d'audit atomiques.
  prisma.$transaction(async (tx) => {
    const report = await tx.report.create({
      data: {
        id: resolveId(),
        reporterId: req.user.id,
        subjectType: payload.subjectType,
        subjectId: payload.subjectId,
        reason: payload.reason,
        details: payload.details ?? null,
      },
    });

    await audit({
      db: tx,
      actorId: req.user.id,
      action: 'report.create',
      resource: 'reports',
      resourceId: report.id,
      req,
      newValue: { subjectType: payload.subjectType, subjectId: payload.subjectId, reason: payload.reason },
    });

    return report;
  });`],
[`  const updated = await prisma.report.update({
    where: { id },
    data: {
      status,
      decision: decision ?? null,
      moderatorId: req.user.id,
      decidedAt: status === 'REVIEWING' ? null : new Date(),
    },
  });

  await audit({
    actorId: req.user.id,
    action: 'report.review',
    resource: 'reports',
    resourceId: id,
    req,
    oldValue: { status: report.status },
    newValue: { status, decision: decision ?? null },
  });

  return updated;
};`,
`  /*
   * Audit M3 (2026-12-02) — décision CONDITIONNELLE (signalement encore
   * ouvert) et audit dans la même transaction : deux modérateurs simultanés ne
   * peuvent plus clore deux fois le même signalement.
   */
  return prisma.$transaction(async (tx) => {
    const decisionPrise = await tx.report.updateMany({
      where: { id, status: { notIn: ['RESOLVED', 'REJECTED'] } },
      data: {
        status,
        decision: decision ?? null,
        moderatorId: req.user.id,
        decidedAt: status === 'REVIEWING' ? null : new Date(),
      },
    });
    if (decisionPrise.count !== 1) throw ApiError.conflict('Ce signalement est déjà clos');
    const updated = await tx.report.findUnique({ where: { id } });

    await audit({
      db: tx,
      actorId: req.user.id,
      action: 'report.review',
      resource: 'reports',
      resourceId: id,
      req,
      oldValue: { status: report.status },
      newValue: { status, decision: decision ?? null },
    });

    return updated;
  });
};`],
]);

patcher('src/modules/media/media.service.js', [
[`  const updated = await prisma.media.update({ where: { id }, data: { url } });

  await audit({
    actorId: req.user.id,
    action: 'media.confirm',
    resource: 'media',
    resourceId: media.id,
    req,
  });

  return updated;
};`,
`  // Audit M3 (2026-12-02) — confirmation et trace d'audit atomiques
  // (l'URL signée est obtenue AVANT : aucun appel réseau dans la transaction).
  return prisma.$transaction(async (tx) => {
    const updated = await tx.media.update({ where: { id }, data: { url } });

    await audit({
      db: tx,
      actorId: req.user.id,
      action: 'media.confirm',
      resource: 'media',
      resourceId: media.id,
      req,
    });

    return updated;
  });
};`],
[`  await prisma.media.update({ where: { id }, data: { deletedAt: new Date() } });
  await audit({ actorId: req.user.id, action: 'media.delete', resource: 'media', resourceId: id, req });
  return { deleted: true };`,
`  // Audit M3 (2026-12-02) — suppression logique et trace d'audit atomiques.
  await prisma.$transaction(async (tx) => {
    await tx.media.update({ where: { id }, data: { deletedAt: new Date() } });
    await audit({ db: tx, actorId: req.user.id, action: 'media.delete', resource: 'media', resourceId: id, req });
  });
  return { deleted: true };`],
]);

patcher('src/modules/verification/verification.service.js', [
[`  const verification = await prisma.verification.create({
    data: {
      id: resolveId(),
      subjectType: payload.subjectType,
      subjectId,
      organizationId: req.tenant.organizationId,
      level: payload.level,
      status: 'PENDING',
      documents: payload.documentIds.length
        ? { create: payload.documentIds.map((documentId) => ({ documentId })) }
        : undefined,
    },
    include: { documents: { include: { document: true } } },
  });

  await audit({
    actorId: req.user.id,
    action: 'verification.submit',
    resource: 'verifications',
    resourceId: verification.id,
    req,
    newValue: { level: payload.level, subjectType: payload.subjectType, documents: payload.documentIds.length },
  });

  return verification;
};`,
`  // Audit M3 (2026-12-02) — dépôt de la demande et trace d'audit atomiques.
  return withTransaction(async (tx) => {
    const verification = await tx.verification.create({
      data: {
        id: resolveId(),
        subjectType: payload.subjectType,
        subjectId,
        organizationId: req.tenant.organizationId,
        level: payload.level,
        status: 'PENDING',
        documents: payload.documentIds.length
          ? { create: payload.documentIds.map((documentId) => ({ documentId })) }
          : undefined,
      },
      include: { documents: { include: { document: true } } },
    });

    await audit({
      db: tx,
      actorId: req.user.id,
      action: 'verification.submit',
      resource: 'verifications',
      resourceId: verification.id,
      req,
      newValue: { level: payload.level, subjectType: payload.subjectType, documents: payload.documentIds.length },
    });

    return verification;
  });
};`],
]);
