import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

import { PERMISSIONS, can } from '../../../backend/src/shared/permissions.js';
import { getUserInitialRoute } from '../src/lib/redirects.ts';
import { barreEspaceMasquee } from '../src/components/navigation/barreBasse.ts';

/**
 * Dès la connexion, le tableau de bord de CHAQUE rôle V1 affiche une barre de
 * navigation basse, sans autre navigation :
 * - producteur : la barre des onglets producteur (FarmerTabBar), donc un
 *   atterrissage DANS le navigateur à onglets (`/farmer`) ;
 * - tous les autres : la barre de l'espace connecté (RolePersistentNav), montée
 *   à la racine sous la pile, non masquée sur leur tableau de bord.
 * Règles vérifiées : destinations et règles d'affichage — pas le rendu sur appareil.
 */
const lire = (chemin: string) => readFileSync(new URL(chemin, import.meta.url), 'utf8');
const permissionsDe = (role: string) => Object.keys(PERMISSIONS).filter((p) => can([role], p));
const utilisateur = (role: string) => ({
  status: 'ACTIVE', email: 'x@example.org', emailVerified: true, firstName: 'A', lastName: 'B',
  organizations: [{ id: 'o1', roles: [role] }],
});

const ROLES_V1 = [
  'SUPER_ADMIN', 'ADMIN', 'MODERATOR', 'SUPPORT_AGENT', 'FARMER', 'COOPERATIVE_ADMIN', 'COOPERATIVE_MEMBER',
  'AGRICULTURAL_COMPANY', 'AGRONOMIST', 'BUYER', 'SUPPLIER', 'TRANSPORTER', 'LAB_PARTNER', 'INVESTOR', 'API_CLIENT', 'PUBLIC_USER',
];

describe('Barre de navigation basse visible dès l’arrivée sur le tableau de bord', () => {
  for (const role of ROLES_V1) {
    it(role, () => {
      const { route } = getUserInitialRoute({ user: utilisateur(role), permissions: permissionsDe(role) });
      if (role === 'FARMER') {
        assert.equal(route, '/farmer/dashboard');
        return; // vérifié ci-dessous : redirection vers les onglets.
      }
      assert.equal(barreEspaceMasquee(route), false, `${role} → ${route} : barre de l’espace masquée`);
    });
  }

  it('producteur : /farmer/dashboard redirige vers les onglets (/farmer), où FarmerTabBar est montée', () => {
    const ecran = lire('../src/app/farmer/dashboard.tsx');
    assert.match(ecran, /<Redirect href="\/farmer" \/>/);
    assert.ok(existsSync(new URL('../src/app/farmer/(tabs)/index.tsx', import.meta.url)));
    assert.match(lire('../src/app/farmer/(tabs)/_layout.tsx'), /tabBar=\{\(props\) => <FarmerTabBar/);
    // L'espace producteur garde SA barre : pas de seconde barre par-dessus.
    assert.equal(barreEspaceMasquee('/farmer'), true);
    assert.equal(barreEspaceMasquee('/farmers'), false, 'liste publique des exploitations ≠ espace producteur');
  });

  it('barre de l’espace connecté montée à la racine, sous la pile de tous les écrans', () => {
    const racine = lire('../src/app/_layout.tsx');
    assert.ok(racine.indexOf('</Stack>') < racine.indexOf('<RolePersistentNav />'));
    assert.match(lire('../src/components/app/RolePersistentNav.tsx'), /if \(barreEspaceMasquee\(pathname\)\) return null;/);
  });
});
