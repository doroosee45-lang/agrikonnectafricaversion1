// Audit M5 — check:trace (guillemets) et périmètre --scope=V1 pour check:trace / check:req.
const fs = require('fs');
const path = require('path');
const racine = process.argv[2];

const patcher = (rel, remplacements) => {
  const f = path.join(racine, rel);
  let s = fs.readFileSync(f, 'utf8');
  const eol = s.includes('\r\n') ? '\r\n' : '\n';
  const N = (t) => t.split('\n').join(eol);
  for (const [a0, b0, attendu = 1] of remplacements) {
    const a = N(a0); const b = N(b0);
    const n = s.split(a).length - 1;
    if (n !== attendu) throw new Error(`${rel} : ancre trouvée ${n} fois (attendu ${attendu}) : ${a.slice(0, 90)}`);
    s = s.split(a).join(b);
  }
  fs.writeFileSync(f, s);
  console.log('OK', rel);
};

patcher('scripts/check-traceability.mjs', [
  // Montages à la racine : guillemets simples OU doubles
  [`  const mounts = [...routerIndexSource.matchAll(/router\\.use\\(\\s*'(\\/?)'\\s*,\\s*(\\w+)\\s*\\)/g)];`,
   `  // Audit M5 : guillemets simples ou doubles (routes/index.js utilise les doubles depuis 0fbbc2a).
  const mounts = [...routerIndexSource.matchAll(/router\\.use\\(\\s*["'](\\/?)["']\\s*,\\s*(\\w+)\\s*\\)/g)];`],
  [`    const file = [...routerIndexSource.matchAll(new RegExp(\`import\\\\s+\${variable}\\\\s+from\\\\s+'([^']+)'\`, 'g'))];`,
   `    const file = [...routerIndexSource.matchAll(new RegExp(\`import\\\\s+\${variable}\\\\s+from\\\\s+["']([^"']+)["']\`, 'g'))];`],
  [`    for (const match of source.matchAll(/router\\.(?:get|post|patch|put|delete)\\(\\s*'\\/([\\w-]+)/g)) {`,
   `    for (const match of source.matchAll(/router\\.(?:get|post|patch|put|delete)\\(\\s*["']\\/([\\w-]+)/g)) {`],
  // Montage d'un préfixe : chercher le segment entre guillemets simples ou doubles
  [`    .every(
      (segment) =>
        routerIndex.includes(\`'/\${segment}\`) ||
        routerIndex.includes(\`/\${segment}'\`) ||
        rootSegments.has(segment),
    );`,
   `    .every(
      (segment) =>
        // Audit M5 : indépendant du type de guillemets.
        ['\\'', '"'].some((q) => routerIndex.includes(\`\${q}/\${segment}\`) || routerIndex.includes(\`/\${segment}\${q}\`)) ||
        rootSegments.has(segment),
    );`],
  // Périmètre
  [`const results = REQUIREMENTS.map((requirement) => {`,
   `/**
 * Audit M5 — \`--scope=V1\` (ou V2…V5) limite le contrôle aux familles de cette
 * version : sans cela, le contrôle échoue par construction sur les modules
 * V2–V5 volontairement absents de la V1.
 */
const scopeArg = process.argv.find((arg) => arg.startsWith('--scope='));
const scope = scopeArg ? scopeArg.slice('--scope='.length).toUpperCase() : null;
const familles = scope ? REQUIREMENTS.filter((requirement) => requirement.version === scope) : REQUIREMENTS;
if (scope && familles.length === 0) {
  console.error(\`Périmètre inconnu : \${scope}\`);
  process.exit(2);
}

const results = familles.map((requirement) => {`],
]);

patcher('scripts/check-requirements.mjs', [
  [`/* ─── Garde-fou : aucun identifiant cité dans le dépôt ne doit être orphelin ─── */`,
   `/**
 * Audit M5 — \`--scope=V1\` (ou V2…V5) : seules les exigences de cette version
 * décident du résultat. Sans cela, le contrôle échoue par construction sur les
 * exigences V2–V5 volontairement absentes de la V1.
 */
const scopeArg = process.argv.find((arg) => arg.startsWith('--scope='));
const scopeVersion = scopeArg ? Number(scopeArg.slice('--scope='.length).replace(/^V/i, '')) : null;
if (scopeArg && ![1, 2, 3, 4, 5].includes(scopeVersion)) {
  console.error(\`Périmètre inconnu : \${scopeArg}\`);
  process.exit(2);
}
const retenus = scopeVersion ? results.filter((r) => r.v === scopeVersion) : results;

/* ─── Garde-fou : aucun identifiant cité dans le dépôt ne doit être orphelin ─── */`],
  [`const total = results.length;
const covered = results.filter((r) => r.gaps.length === 0).length;`,
   `const total = retenus.length;
const covered = retenus.filter((r) => r.gaps.length === 0).length;`],
  [`    ...results.map(
      (r) =>`,
   `    ...retenus.map(
      (r) =>`],
  [`    for (const result of results.filter((r) => r.gaps.length)) {`,
   `    for (const result of retenus.filter((r) => r.gaps.length)) {`],
]);
