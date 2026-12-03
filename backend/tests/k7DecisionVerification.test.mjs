/**
 * Audit K-7 (Lot C, Phase 2 V1) — deux routes de décision de vérification,
 * une seule permission.
 *
 *   - `POST /admin/operations/verification/:id/moderate` (utilisée par Web et Mobile) ;
 *   - `PATCH /admin/verifications/:id` (DÉPRÉCIÉE, conservée temporairement).
 *
 * Les deux aboutissent à `verification.service#review`. Avant correctif, la
 * première exigeait `admin.users`, la seconde `verifications.review` : mêmes
 * rôles aujourd'hui, mais deux permissions pour une même décision pouvaient
 * diverger en silence. Ce test EXÉCUTE la garde réelle de chaque route (pile
 * Express) pour chaque rôle — DM-3 : ADMIN et SUPER_ADMIN seulement.
 */
import './helpers/pinTestEnv.mjs';

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { operationsRouter } from '../src/modules/admin/admin.operations.routes.js';
import { adminRouter as verificationsAdminRouter } from '../src/modules/verification/verification.routes.js';
import { ENTITES_MODERABLES } from '../src/modules/admin/admin.operations.schema.js';
import { can } from '../src/shared/permissions.js';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Première fonction de la pile d'une route : la garde `authorize(...)`. */
const gardeDe = (router, methode, chemin) => {
  const couche = router.stack.find((c) => c.route?.path === chemin && c.route.methods[methode]);
  assert.ok(couche, `route ${methode.toUpperCase()} ${chemin} introuvable`);
  return couche.route.stack[0].handle;
};

/** Exécute la garde pour des rôles donnés ; renvoie le statut (200 = laissé passer). */
const statutPour = (garde, roles) => {
  let erreur;
  garde({ user: { id: 'u', roles }, tenant: { effectiveRoles: roles } }, {}, (e) => { erreur = e; });
  return erreur ? erreur.statusCode ?? erreur.status : 200;
};

const ROUTES = [
  ['POST /admin/operations/:entity/:id/moderate', () => gardeDe(operationsRouter, 'post', '/:entity/:id/moderate')],
  ['PATCH /admin/verifications/:id (dépréciée)', () => gardeDe(verificationsAdminRouter, 'patch', '/:id')],
];

const ATTENDUS = [
  [['ADMIN'], 200],
  [['SUPER_ADMIN'], 200],
  [['MODERATOR'], 403],
  [['FARMER'], 403],
  [['COOPERATIVE_ADMIN'], 403],
  [['BUYER'], 403],
  [[], 403],
];

for (const [libelle, garde] of ROUTES) {
  test(`K-7 — ${libelle} : ADMIN et SUPER_ADMIN seulement (DM-3)`, () => {
    for (const [roles, statut] of ATTENDUS) {
      assert.equal(statutPour(garde(), roles), statut, `${libelle} — rôles ${JSON.stringify(roles)}`);
    }
  });
}

test('K-7 — les deux gardes réagissent à l’identique pour chaque rôle', () => {
  const [moderate, patch] = ROUTES.map(([, garde]) => garde());
  for (const [roles] of ATTENDUS) {
    assert.equal(statutPour(moderate, roles), statutPour(patch, roles), JSON.stringify(roles));
  }
});

test('K-7 — la décision n’est plus gouvernée par `admin.users` : la garde suit `verifications.review`', () => {
  // Rôles fictifs pour isoler la permission : un rôle doté d'`admin.users` mais pas de
  // `verifications.review` n'existe pas aujourd'hui ; on vérifie donc la source de vérité.
  const source = readFileSync(join(racine, 'src/modules/admin/admin.operations.routes.js'), 'utf8');
  const bloc = source.slice(source.indexOf("'/:entity/:id/moderate'"));
  assert.match(bloc, /^'\/:entity\/:id\/moderate',\s*authorize\('verifications\.review'\),/);
  assert.equal(can(['MODERATOR'], 'verifications.review'), false);
  assert.equal(can(['ADMIN'], 'verifications.review'), true);
});

test('K-7 — une seule entité modérable : `verification` (toute nouvelle entité devra avoir sa permission)', () => {
  assert.deepEqual([...ENTITES_MODERABLES], ['verification']);
});

test('K-7 — OpenAPI : PATCH dépréciée et documentée, moderate sous `verifications.review`', () => {
  const contrat = JSON.parse(readFileSync(join(racine, 'src/docs/openapi.json'), 'utf8'));
  const patch = contrat.paths['/api/v1/admin/verifications/:id']?.patch;
  assert.ok(patch, 'la route PATCH reste montée et documentée (aucune suppression)');
  assert.equal(patch.deprecated, true);
  assert.equal(patch['x-permission'], 'verifications.review');
  assert.match(patch.description, /DÉPRÉCIÉE \(audit K-7\)/);
  assert.match(patch.description, /POST \/api\/v1\/admin\/operations\/verification\/:id\/moderate/);

  const moderate = contrat.paths['/api/v1/admin/operations/:entity/:id/moderate']?.post;
  assert.ok(moderate);
  assert.equal(moderate['x-permission'], 'verifications.review');
  assert.notEqual(moderate.deprecated, true);
});
