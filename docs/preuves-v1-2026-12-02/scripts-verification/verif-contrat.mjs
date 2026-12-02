// Contrôle de contrat : appels HTTP des clients Web/Mobile ↔ opérations OpenAPI du backend.
import fs from 'node:fs';
import path from 'node:path';

const racine = process.argv[2];
const spec = JSON.parse(fs.readFileSync(path.join(racine, 'backend/src/docs/openapi.json'), 'utf8'));
const norm = (p) => p.replace(/^\/api\/v1/, '').replace(/\{[^}]+\}|:[A-Za-z_]+|\$\{[^}]+\}/g, '{}').replace(/\?.*$/, '').replace(/\/+$/, '') || '/';
const ops = new Set();
for (const [p, o] of Object.entries(spec.paths)) for (const m of Object.keys(o)) ops.add(`${m.toUpperCase()} ${norm(p)}`);

const fichiers = {
  web: ['apps/web/src/services/endpoints.ts'],
  mobile: ['apps/Mobile/src/services/api/endpoints.ts'],
};
// Autres appels directs éventuels hors couche d'endpoints
const extra = (dir) => {
  const out = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) { if (!/node_modules|\.metro-cache|dist/.test(f)) walk(f); }
      else if (/\.(ts|tsx)$/.test(e.name) && !/\.test\./.test(e.name)) out.push(f);
    }
  };
  walk(path.join(racine, dir));
  return out;
};
fichiers.web = extra('apps/web/src');
fichiers.mobile = extra('apps/Mobile/src');

const re = /\b(?:api|http|client)\.(get|post|put|patch|delete)\s*(?:<[^>()]*(?:<[^>]*>[^>()]*)*>)?\s*\(\s*([`'"])(\/[^`'"]*)\2/g;
const res = {};
for (const [app, liste] of Object.entries(fichiers)) {
  const appels = new Map();
  for (const f of liste) {
    const src = fs.readFileSync(f, 'utf8');
    for (const m of src.matchAll(re)) {
      const cle = `${m[1].toUpperCase()} ${norm(m[3])}`;
      if (!appels.has(cle)) appels.set(cle, path.relative(racine, f).replace(/\\/g, '/'));
    }
  }
  const absents = [...appels].filter(([k]) => !ops.has(k));
  res[app] = { appels: appels.size, absentsDuBackend: absents.map(([k, f]) => `${k}  (${f})`) };
}
const w = new Set(Object.keys(Object.fromEntries([])));
console.log(JSON.stringify(res, null, 2));
