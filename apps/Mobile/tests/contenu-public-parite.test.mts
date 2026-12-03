import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/**
 * Parité Web ↔ Mobile : le contenu éditorial des pages Filières et
 * Opportunités est un seul et même fichier, copié dans les deux applications.
 */
describe('contenu public Filières & Opportunités', () => {
  it('est identique sur le Web et le Mobile', () => {
    const mobile = readFileSync(new URL('../src/lib/contenu-public.ts', import.meta.url), 'utf8');
    const web = readFileSync(new URL('../../web/src/lib/contenu-public.ts', import.meta.url), 'utf8');
    assert.equal(mobile, web, 'apps/Mobile/src/lib/contenu-public.ts doit être une copie exacte de apps/web/src/lib/contenu-public.ts');
  });

  it('couvre les 4 filières, les 5 profils et les 10 versions, en français et en anglais', async () => {
    const { FILIERES, PROFILS_ACTEURS, FEUILLE_DE_ROUTE } = await import('../src/lib/contenu-public.ts');
    assert.deepEqual(FILIERES.map((f) => f.slug), ['vegetales', 'elevage', 'aquaculture', 'perennes-transformation']);
    assert.equal(PROFILS_ACTEURS.length, 5);
    assert.deepEqual(FEUILLE_DE_ROUTE.map((e) => e.version), ['V1', 'V2', 'V3', 'V4', 'V5', 'V6', 'V7', 'V8', 'V9', 'V10']);
    assert.deepEqual(FEUILLE_DE_ROUTE.filter((e) => e.disponible).map((e) => e.version), ['V1'], 'seule la V1 est disponible');
    const textes = JSON.stringify([FILIERES, PROFILS_ACTEURS, FEUILLE_DE_ROUTE]);
    assert.equal(/"(fr|en)":""/.test(textes), false, 'aucun texte vide');
    for (const filiere of FILIERES) assert.ok(filiere.speculations.length >= 2, filiere.slug);
  });
});
