// Arbitrages D10 (2026-12-02) — catalogues d'exigences et citations d'implémentation.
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
    if (n !== 1) throw new Error(`${rel} : ancre trouvée ${n} fois : ${a.slice(0, 100)}`);
    s = s.replace(a, () => b);
  }
  fs.writeFileSync(f, s);
  console.log('OK', rel);
};

// D10-b (MSG, NOTIF → V1) et D10-c (MFA → V1) — catalogue des familles.
patcher('scripts/check-traceability.mjs', [
  [`  { family: 'MSG', version: 'V2',`, `  // D10-b (arbitrage du 2026-12-02) : messagerie, appels et notifications en V1 (CHARTE §1).
  { family: 'MSG', version: 'V1',`],
  [`  { family: 'NOTIF', version: 'V2',`, `  { family: 'NOTIF', version: 'V1',`],
  [`  { family: 'MFA', version: 'V4',`, `  // D10-c (arbitrage du 2026-12-02) : MFA en V1 (V1.md §3.2, STRAT §4.3 A).
  { family: 'MFA', version: 'V1',`],
]);

// D10-b, D10-d, D10-e, D10-f — catalogue par identifiant.
patcher('scripts/check-requirements.mjs', [
  [`  { id: 'PROD-04', v: 1, title: 'Provenance déclarée vs vérifiée', module: 'productions' },`,
   `  { id: 'PROD-04', v: 1, title: 'Provenance déclarée vs vérifiée', module: 'productions' },
  // D10-f (arbitrage du 2026-12-02) : identifiant déjà prouvé par tests/families-v1.integration.test.mjs.
  { id: 'PROD-05', v: 1, title: 'Seules les récoltes déclarées par l’utilisateur sont éditables (canEdit)', module: 'productions' },`],
  [`  { id: 'NFR-04', v: 1, title: 'Pas de survente sous concurrence', module: 'market' },`,
   `  // D10-d (arbitrage du 2026-12-02) : survente = marketplace, V2 (V1.md §15).
  { id: 'NFR-04', v: 2, title: 'Pas de survente sous concurrence', module: 'market' },`],
  [`  { id: 'NFR-07', v: 1, title: 'Temps réel en lecture seule', module: 'realtime' },`,
   `  // D10-e (arbitrage du 2026-12-02) : écriture par socket conservée (hors ligne mobile), encadrée par sendGuard.
  { id: 'NFR-07', v: 1, title: 'Temps réel sans écriture directe en base ; envoi send_message délégué au service REST sous sendGuard', module: 'realtime' },
  // D10-f (arbitrage du 2026-12-02) : identifiant déjà prouvé par tests/e2e/idempotenceV1.e2e.test.mjs.
  { id: 'ID-10', v: 1, title: 'Création sans Idempotency-Key : comportement standard, transactionnel', module: 'shared' },`],
  [`  { id: 'MSG-01', v: 2,`, `  // D10-b (arbitrage du 2026-12-02) : messagerie et notifications en V1.
  { id: 'MSG-01', v: 1,`],
  [`  { id: 'MSG-02', v: 2,`, `  { id: 'MSG-02', v: 1,`],
  [`  { id: 'MSG-03', v: 2,`, `  { id: 'MSG-03', v: 1,`],
  [`  { id: 'MSG-04', v: 2,`, `  { id: 'MSG-04', v: 1,`],
  [`  { id: 'NOTIF-01', v: 2,`, `  { id: 'NOTIF-01', v: 1,`],
  [`  { id: 'NOTIF-02', v: 2,`, `  { id: 'NOTIF-02', v: 1,`],
  [`  { id: 'NOTIF-03', v: 2,`, `  { id: 'NOTIF-03', v: 1,`],
  [`  { id: 'NOTIF-04', v: 2,`, `  { id: 'NOTIF-04', v: 1,`],
]);

// Citations d'implémentation (le contrôle exige que l'identifiant soit cité là où la règle est appliquée).
patcher('src/realtime/sendGuard.js', [
  [`/**
 * Envoi de message par WebSocket (\`send_message\`) — mêmes règles que le REST.
`,
   `/**
 * Envoi de message par WebSocket (\`send_message\`) — mêmes règles que le REST.
 *
 * NFR-07 (amendée, arbitrage D10-e du 2026-12-02) : la couche temps réel
 * n'écrit jamais directement en base ; l'envoi par socket, conservé pour le
 * mode hors ligne mobile, passe par ce garde puis par le service REST.
`],
]);
patcher('src/middleware/idempotency.js', [
  [`    /*
     * Audit M1 (2026-12-02) — sans \`Idempotency-Key\`, la création reste`,
   `    /*
     * ID-10 — sans en-tête : comportement standard (deux envois = deux créations).
     * Audit M1 (2026-12-02) — sans \`Idempotency-Key\`, la création reste`],
]);
patcher('src/modules/productions/productions.service.js', [
  [`      canEdit: item.source === 'declared' && item.createdBy === req.user.id,`,
   `      // PROD-05 — seules les récoltes déclarées par l'utilisateur sont éditables.
      canEdit: item.source === 'declared' && item.createdBy === req.user.id,`],
]);
