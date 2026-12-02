// D12 — garde « dernier SUPER_ADMIN » transactionnelle (suspension, suppression)
// et titulaires comptés seulement s'ils sont réellement actifs (profil ACTIVE, non supprimé).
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

rep(`export const assertNotLastSuperAdmin = async (userId, db = prisma) => {
  const porteurs = await db.membership.findMany({
    where: { status: 'ACTIVE', roles: { has: 'SUPER_ADMIN' } },
    select: { userId: true },
  });
  const actifs = new Set(porteurs.map((m) => m.userId));
  if (actifs.has(userId) && actifs.size <= 1) {`,
`export const assertNotLastSuperAdmin = async (userId, db = prisma) => {
  const porteurs = await db.membership.findMany({
    where: { status: 'ACTIVE', roles: { has: 'SUPER_ADMIN' } },
    select: { userId: true },
  });
  /*
   * D12 (2026-12-02) — un titulaire n'est « actif » que si son COMPTE l'est :
   * suspendre un compte ne retire pas son rôle. Avant, A suspendu restait
   * compté, et la suspension de B (dernier titulaire réellement actif) passait.
   */
  const ids = [...new Set(porteurs.map((m) => m.userId))];
  const profilsActifs = ids.length
    ? await db.profile.findMany({ where: { id: { in: ids }, status: 'ACTIVE', deletedAt: null }, select: { id: true } })
    : [];
  const actifs = new Set(profilsActifs.map((p) => p.id));
  if (actifs.has(userId) && actifs.size <= 1) {`);

rep(`  // RG-G2 : ne jamais suspendre le dernier SUPER_ADMIN actif.
  if (status === 'SUSPENDED') await assertNotLastSuperAdmin(id);

  const updated = await prisma.profile.update({
    where: { id },
    data: { status },
    select: { id: true, email: true, status: true },
  });

  await audit({
    actorId: req.user.id,
    action: 'admin.user.status',
    resource: 'profiles',
    resourceId: id,
    req,
    oldValue: { status: target.status },
    newValue: { status, reason: motif },
  });
`,
`  /*
   * D12 (2026-12-02) — même protection que E2 : verrou de gouvernance, garde
   * RG-G2 (ne jamais suspendre le dernier SUPER_ADMIN actif) évaluée APRÈS le
   * verrou, statut et audit dans la même transaction.
   */
  const updated = await prisma.$transaction(async (tx) => {
    await verrouGouvernanceRoles(tx);
    if (status === 'SUSPENDED') await assertNotLastSuperAdmin(id, tx);

    const profil = await tx.profile.update({
      where: { id },
      data: { status },
      select: { id: true, email: true, status: true },
    });

    await audit({
      db: tx,
      actorId: req.user.id,
      action: 'admin.user.status',
      resource: 'profiles',
      resourceId: id,
      req,
      oldValue: { status: target.status },
      newValue: { status, reason: motif },
    });
    return profil;
  });
`);

rep(`  const membres = await prisma.membership.findMany({ where: { userId: id }, select: { roles: true } });
  if (membres.some((m) => m.roles.includes('SUPER_ADMIN'))) {
    await assertNotLastSuperAdmin(id);
  }

  // Sessions fermées d'abord : si la révocation échoue, rien n'est supprimé.
  await revokeSessions(id);

  const updated = await prisma.profile.update({
    where: { id },
    data: { status: 'DELETED', deletedAt: new Date() },
    select: { id: true, email: true, status: true, deletedAt: true },
  });

  await audit({
    actorId: req.user.id,
    action: 'admin.user.deleted',
    resource: 'profiles',
    resourceId: id,
    req,
    oldValue: { status: target.status },
    newValue: { status: 'DELETED', reason },
  });
`,
`  const membres = await prisma.membership.findMany({ where: { userId: id }, select: { roles: true } });
  const estSuperAdmin = membres.some((m) => m.roles.includes('SUPER_ADMIN'));
  // Contrôle anticipé : refus immédiat, avant toute révocation de session.
  if (estSuperAdmin) await assertNotLastSuperAdmin(id);

  // Sessions fermées d'abord : si la révocation échoue, rien n'est supprimé.
  await revokeSessions(id);

  /*
   * D12 (2026-12-02) — la garde RG-G2 est REJOUÉE sous le verrou de
   * gouvernance, dans la transaction qui supprime et audite : deux suppressions
   * simultanées ne peuvent plus retirer le dernier SUPER_ADMIN actif.
   */
  const updated = await prisma.$transaction(async (tx) => {
    await verrouGouvernanceRoles(tx);
    if (estSuperAdmin) await assertNotLastSuperAdmin(id, tx);

    const profil = await tx.profile.update({
      where: { id },
      data: { status: 'DELETED', deletedAt: new Date() },
      select: { id: true, email: true, status: true, deletedAt: true },
    });

    await audit({
      db: tx,
      actorId: req.user.id,
      action: 'admin.user.deleted',
      resource: 'profiles',
      resourceId: id,
      req,
      oldValue: { status: target.status },
      newValue: { status: 'DELETED', reason },
    });
    return profil;
  });
`);

fs.writeFileSync(f, s);
console.log('OK');
