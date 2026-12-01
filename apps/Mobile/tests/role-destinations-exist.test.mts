import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { getUserInitialRoute, getUserProfileRoute, getUserSettingsRoute } from '../src/lib/redirects.ts';

/**
 * Aucun rôle ne doit être envoyé vers un écran Mobile INEXISTANT : atterrissage,
 * profil et paramètres, avec et sans permissions d'administration, identité
 * complète ou non. (Régression : INVESTOR → /investment/*, absent.)
 */
const APP = fileURLToPath(new URL('../src/app/', import.meta.url));
const fichiers = (d: string): string[] =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? fichiers(join(d, e.name)) : /\.tsx?$/.test(e.name) ? [join(d, e.name)] : []));
const routes = fichiers(APP)
  .filter((f) => !/_layout\.tsx$/.test(f) && !/\+not-found/.test(f))
  .map((f) => relative(APP, f).split(sep).join('/').replace(/\.tsx?$/, ''))
  .map((r) => r.split('/').filter((s) => !/^\(.*\)$/.test(s)))
  .map((s) => (s[s.length - 1] === 'index' ? s.slice(0, -1) : s));
const existe = (url: string) => {
  const segs = url.split('?')[0].split('/').filter(Boolean);
  return routes.some((r) => r.length === segs.length && r.every((s, i) => /^\[.*\]$/.test(s) || s === segs[i]));
};

const ROLES = [
  'SUPER_ADMIN', 'ADMIN', 'MODERATOR', 'SUPPORT_AGENT', 'FARMER', 'COOPERATIVE_ADMIN', 'COOPERATIVE_MEMBER',
  'AGRICULTURAL_COMPANY', 'BUYER', 'SUPPLIER', 'TRANSPORTER', 'AGRONOMIST', 'INVESTOR', 'LAB_PARTNER', 'API_CLIENT',
  'PUBLIC_USER', 'VERIFIER', 'COUNTRY_ADMIN', 'DATA_STEWARD', 'STUDENT', 'PROFESSOR', 'RESEARCHER', 'UNIVERSITY_ADMIN',
  'LIBRARIAN', 'ACADEMIA_ADMIN',
];

describe('destinations par rôle — écrans Mobile existants', () => {
  for (const role of ROLES) {
    it(role, () => {
      const cibles = new Set<string>([getUserProfileRoute([role]), getUserSettingsRoute([role], ['admin.settings']), getUserSettingsRoute([role])]);
      for (const permissions of [['admin.dashboard'], []]) {
        for (const complet of [true, false]) {
          const user = {
            status: 'ACTIVE', email: 'x@example.org', emailVerified: true,
            firstName: complet ? 'A' : null, lastName: complet ? 'B' : null,
            organizations: [{ id: 'o1', roles: [role] }],
          };
          cibles.add(getUserInitialRoute({ user, permissions }).route);
        }
      }
      assert.deepEqual([...cibles].filter((c) => !existe(c)), [], `${role} : écran(s) absent(s)`);
    });
  }
});
