import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import * as web from '../../web/src/lib/redirects.ts';
import * as mobile from '../src/lib/redirects.ts';
import { EQUIVALENTS_WEB } from '../src/lib/space-nav.ts';

/**
 * Parité de l'ATTERRISSAGE par rôle : pour chaque rôle, la destination Mobile
 * est la route Web, traduite par la table d'équivalences (même écran, autre
 * chemin). Aucune exception.
 */
const ROLES = [
  'SUPER_ADMIN', 'ADMIN', 'MODERATOR', 'SUPPORT_AGENT', 'FARMER', 'COOPERATIVE_ADMIN', 'COOPERATIVE_MEMBER',
  'AGRICULTURAL_COMPANY', 'BUYER', 'SUPPLIER', 'TRANSPORTER', 'AGRONOMIST', 'INVESTOR', 'LAB_PARTNER', 'API_CLIENT',
  'PUBLIC_USER', 'VERIFIER', 'COUNTRY_ADMIN', 'DATA_STEWARD', 'STUDENT', 'PROFESSOR', 'RESEARCHER', 'UNIVERSITY_ADMIN',
  'LIBRARIAN', 'ACADEMIA_ADMIN',
];

// Plus d'exception : l'espace d'attente Web /app/verification a son écran Mobile (/verification).
const versMobile = (route: string) => EQUIVALENTS_WEB[route] ?? route;
const utilisateur = (role: string, complet = true) => ({
  status: 'ACTIVE',
  email: 'x@example.org',
  emailVerified: true,
  firstName: complet ? 'A' : null,
  lastName: complet ? 'B' : null,
  organizations: [{ id: 'o1', roles: [role] }],
});

describe('atterrissage par rôle — Mobile = Web (via équivalences)', () => {
  for (const role of ROLES) {
    for (const permissions of [['admin.dashboard'], []]) {
      it(`${role} ${permissions.length ? 'avec' : 'sans'} admin.dashboard`, () => {
        const w = web.getUserInitialRoute({ user: utilisateur(role), permissions });
        const m = mobile.getUserInitialRoute({ user: utilisateur(role), permissions });
        assert.equal(m.route, versMobile(w.route), `${role} : web ${w.route} (${w.reason}) / mobile ${m.route} (${m.reason})`);
      });
    }
  }
  for (const role of ROLES) {
    it(`${role} identité incomplète → même écran de configuration`, () => {
      const w = web.getUserInitialRoute({ user: utilisateur(role, false), permissions: ['admin.dashboard'] });
      const m = mobile.getUserInitialRoute({ user: utilisateur(role, false), permissions: ['admin.dashboard'] });
      assert.equal(m.route, versMobile(w.route), `${role} : web ${w.route} / mobile ${m.route}`);
    });
  }
  it('compte suspendu et e-mail non vérifié : mêmes parcours', () => {
    const suspendu = { ...utilisateur('FARMER'), status: 'SUSPENDED' };
    assert.equal(mobile.getUserInitialRoute({ user: suspendu }).route, versMobile(web.getUserInitialRoute({ user: suspendu }).route));
    const nonVerifie = { ...utilisateur('FARMER'), emailVerified: false };
    assert.equal(mobile.getUserInitialRoute({ user: nonVerifie }).route, web.getUserInitialRoute({ user: nonVerifie }).route);
  });
});
