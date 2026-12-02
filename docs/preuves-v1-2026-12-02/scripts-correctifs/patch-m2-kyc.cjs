// Audit M2 — décision KYC conditionnelle et audit atomique.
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

rep(`  // NFR-03 — décision + répercussion sur la ressource : une seule transaction.
  const updated = await withTransaction(async (tx) => {
    const result = await tx.verification.update({
      where: { id },
      data: {
        status,
        reason: reason ?? null,
        reviewedBy: req.user.id,
        reviewedAt: new Date(),
      },
    });
`,
`  // NFR-03 — décision + répercussion sur la ressource : une seule transaction.
  const updated = await withTransaction(async (tx) => {
    /*
     * Audit M2 (2026-12-02) — décision CONDITIONNELLE : seule une demande
     * encore PENDING peut être tranchée. Deux instructeurs simultanés : le
     * second ne trouve plus de ligne PENDING et reçoit 409, au lieu d'écraser
     * la première décision.
     */
    const decision = await tx.verification.updateMany({
      where: { id, status: 'PENDING' },
      data: {
        status,
        reason: reason ?? null,
        reviewedBy: req.user.id,
        reviewedAt: new Date(),
      },
    });
    if (decision.count !== 1) throw ApiError.conflict('Cette demande a déjà été traitée');
    const result = await tx.verification.findUnique({ where: { id } });
`);

rep(`    return result;
  });

  // Notification de l'utilisateur (VER-03)`,
`    // Audit M2 — la trace de la décision est atomique avec la décision.
    await audit({
      db: tx,
      actorId: req.user.id,
      action: status === 'APPROVED' ? 'verification.approve' : 'verification.reject',
      resource: 'verifications',
      resourceId: id,
      req,
      oldValue: { status: 'PENDING' },
      newValue: { status, reason: reason ?? null },
    });

    return result;
  });

  // Notification de l'utilisateur (VER-03)`);

rep(`    await sendEmail({ to: profile.email, ...tpl });
  }

  await audit({
    actorId: req.user.id,
    action: status === 'APPROVED' ? 'verification.approve' : 'verification.reject',
    resource: 'verifications',
    resourceId: id,
    req,
    oldValue: { status: 'PENDING' },
    newValue: { status, reason: reason ?? null },
  });

  return updated;`,
`    await sendEmail({ to: profile.email, ...tpl });
  }

  return updated;`);

fs.writeFileSync(f, s);
console.log('OK');
