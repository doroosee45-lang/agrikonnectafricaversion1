import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

/**
 * Parité des TABLEAUX DE BORD Web ↔ Mobile : chaque appel API (V1) du tableau
 * de bord Web doit être fait par l'écran Mobile équivalent. Les fonctions V2
 * (marketplace, commandes, lots, offres groupées) sont exclues explicitement.
 */
const ici = dirname(fileURLToPath(import.meta.url));
const racine = resolve(ici, '../../..');
const lire = (chemin: string) => readFileSync(resolve(racine, chemin), 'utf8');
const appels = (source: string) => new Set([...source.matchAll(/\b(\w+Api)\.(\w+)\(/g)].map((m) => `${m[1]}.${m[2]}`));

/**
 * Écritures passées par la file hors ligne (ecrireOuMettreEnFile) : même requête
 * HTTP que l'appel Web, sans passer par la fonction d'API. Table explicite.
 */
const ECRITURES_FILE: Array<[RegExp, string]> = [
  [/methode: 'PATCH',\s*url: '\/me'/, 'authApi.updateMe'],
  [/methode: 'PATCH',\s*url: `\/organizations\/\$\{organizationId\}`/, 'organizationApi.update'],
  [/methode: 'POST',\s*url: '\/farms'/, 'farmApi.create'],
  [/methode: 'POST',\s*url: '\/plots'/, 'plotApi.create'],
  [/methode: 'POST',\s*url: '\/productions'/, 'productionApi.create'],
];
const appelsMobile = (source: string) => {
  const s = appels(source);
  for (const [motif, nom] of ECRITURES_FILE) if (motif.test(source)) s.add(nom);
  return s;
};

// Offres groupées : GET /cooperatives/:id/group-offers EST une route V1 (cooperatives.routes.js) —
// elle était exclue à tort comme V2 ; le Mobile la lit désormais comme le Web.
const V2 = new Set(['orderApi.list', 'lotApi.list', 'listingApi.list']);

const PAIRES: Array<{ web: string; mobile: string; exclus?: string[] }> = [
  { web: 'apps/web/src/pages/organization/index.tsx', mobile: 'apps/Mobile/src/app/organization/index.tsx' },
  // Espace membre : tableau de bord /app (Web) ↔ /espace (Mobile), DISTINCT du profil.
  { web: 'apps/web/src/pages/app/Dashboard.tsx', mobile: 'apps/Mobile/src/app/espace.tsx' },
  // Profil de l'espace membre : /app/profile (Web) ↔ /profil (Mobile).
  { web: 'apps/web/src/pages/app/Profile.tsx', mobile: 'apps/Mobile/src/app/profil.tsx' },
  // Mes vérifications : /app/verification (Web) ↔ /verification (Mobile).
  { web: 'apps/web/src/pages/app/Verification.tsx', mobile: 'apps/Mobile/src/app/verification.tsx' },
  // SuperAdmin / Admin : volontairement HORS parité — cockpit exécutif compact (D9, voir plus bas).
  { web: 'apps/web/src/pages/farmer/index.tsx', mobile: 'apps/Mobile/src/app/farmer/(tabs)/index.tsx' },
];

describe('tableaux de bord — mêmes sources de données que le Web', () => {
  for (const { web, mobile, exclus = [] } of PAIRES) {
    it(`${mobile} ⊇ ${web} (hors V2)`, () => {
      const attendus = [...appels(lire(web))].filter((a) => !V2.has(a) && !exclus.includes(a));
      const presents = appelsMobile(lire(mobile));
      const manquants = attendus.filter((a) => !presents.has(a));
      assert.deepEqual(manquants, [], `appels du Web absents sur Mobile : ${manquants.join(', ')}`);
    });
  }
});

/**
 * Parité BLOC PAR BLOC : chaque carte d'un tableau de bord Web (titre ui.*) a
 * sa carte sur Mobile. Les titres diffèrent parfois pour la même carte : la
 * table d'équivalences ci-dessous est EXPLICITE (rien n'est accepté en silence).
 */
const cartesWeb = (s: string) => [...s.matchAll(/<Horizon(\w+?)Card\s+title=\{(?:[\w.]+\s*\?\s*)?t\('ui\.(\w+)'/g)].map((m) => m[2]);
const cartesMobile = (s: string) => new Set([...s.matchAll(/<MobileHorizon(\w+?)Card\s+title=\{(?:[\w.]+\s*\?\s*)?t\('ui\.(\w+)'/g)].map((m) => m[2]));
const EQUIVALENTS_CARTES: Record<string, string> = {
  // Producteur : la grille « État opérationnel » (exploitations, parcelles, vues) est dans la vue d'ensemble Mobile (6 indicateurs).
  vueDEnsembleDeLExploitation: 'vueDEnsembleAgricole',
  etatOperationnelDuDomaine: 'vueDEnsembleAgricole',
  // Liste des récoltes : le Web n'affiche plus de « lots » (V3, `/lots` absent du Core API V1) ;
  // même carte « dernières récoltes » que le Mobile (titre Mobile plus court).
  dernieresRecoltesEnregistrees: 'recoltes',
  // Organisation : ventes groupées.
  ventesGroupeesEnCours: 'offresGroupees',
  // Admin : mêmes séries, mêmes données (titres Mobile plus courts).
  dynamiqueDesInscriptions12Mois: 'dynamiqueDesInscriptions',
  fileDeVerificationEnCours: 'fileDeVerification',
  structureDesOrganisations: 'repartitionDesOrganisations',
  // Agrégats consolidés.
  recoltesConsolideesParFiliere: 'recoltesConsolidees',
};
/** Grille Admin « Indicateurs métier & sécurité » : grille de StatCard sur Mobile (mêmes 4 indicateurs, + 2). */
const GRILLES_STATCARD: Record<string, string[]> = {
  indicateursMetierSecurite: ['recoltesEnregistrees', 'analysesDeSol', 'eMailsNonVerifies', 'comptesSuspendus'],
};

describe('tableaux de bord — mêmes cartes que le Web (bloc par bloc)', () => {
  const paires = PAIRES.filter((p) => /index\.tsx|Dashboard\.tsx|Overview\.tsx/.test(p.web)).concat([
    { web: 'apps/web/src/pages/organization/Overview.tsx', mobile: 'apps/Mobile/src/app/organization/overview.tsx' },
  ]);
  for (const { web, mobile } of paires) {
    it(`${mobile} : chaque carte de ${web}`, () => {
      const sourceMobile = lire(mobile);
      const presentes = cartesMobile(sourceMobile);
      const manquantes = cartesWeb(lire(web)).filter((cle) => {
        if (GRILLES_STATCARD[cle]) return !GRILLES_STATCARD[cle].every((k) => sourceMobile.includes(`t('ui.${k}')`));
        return !presentes.has(cle) && !presentes.has(EQUIVALENTS_CARTES[cle] ?? '');
      });
      assert.deepEqual(manquantes, [], `cartes Web sans équivalent Mobile : ${manquantes.join(', ')}`);
    });
  }
});

describe('tableaux de bord — tuiles de GET /dashboard lues correctement', () => {
  it('le Backend renvoie des tuiles OBJETS { value, … } (dashboard.service.js)', () => {
    const service = lire('backend/src/modules/dashboard/dashboard.service.js');
    for (const tuile of ['totalAreaHa', 'plots', 'activeCrops', 'productionKg', 'profileViews']) {
      assert.match(service, new RegExp(`${tuile}: \\{\\s*value:`), tuile);
    }
  });
  it('aucun écran Mobile ne convertit une tuile par Number(tiles.x) (valait toujours 0)', () => {
    for (const f of ['apps/Mobile/src/app/espace.tsx', 'apps/Mobile/src/app/farmer/(tabs)/index.tsx']) {
      const s = lire(f);
      assert.doesNotMatch(s, /Number\(tiles\./, f);
      assert.match(s, /valeurTuile\(tiles\./, f);
    }
  });
  it('le tableau de bord Web /app normalise ses tuiles (affichait « NaN »)', () => {
    const s = lire('apps/web/src/pages/app/Dashboard.tsx');
    assert.match(s, /valeurTuile\(tuiles\.totalAreaHa\)/);
    assert.doesNotMatch(s, /dashboard\.data\?\.tiles \?\? \{\};\n\s*const convItems/);
  });
});

/**
 * D9 (arbitrage du 2026-12-02) — orientation produit « Web-first » pour
 * l'administration lourde : le Mobile garde un COCKPIT EXÉCUTIF COMPACT
 * (SUPER_ADMIN, ADMIN), validé le 2026-12-01 (commit 2c0fa38). Il n'est donc
 * plus tenu de reprendre tout le tableau de bord Web ; ce test garde à la
 * place le contenu minimal du cockpit et liste EXPLICITEMENT ce qui reste
 * réservé au Web (rien n'est exclu en silence).
 */
describe('tableau de bord Admin Mobile — cockpit exécutif compact (Web-first)', () => {
  const WEB = 'apps/web/src/pages/admin/Dashboard.tsx';
  const MOBILE = 'apps/Mobile/src/app/admin/dashboard.tsx';
  const COCKPIT = ['adminApi.dashboard', 'verificationApi.adminQueue', 'adminApi.audit'];
  const RESERVES_AU_WEB = ['adminApi.dashboardExport', 'farmApi.list', 'referenceApi.countries'];

  it('le cockpit Mobile lit ses sources (indicateurs, file de vérification, audit récent)', () => {
    const presents = appels(lire(MOBILE));
    for (const a of COCKPIT) assert.ok(presents.has(a), `cockpit : ${a} absent`);
  });
  it('tout appel du tableau de bord Web est soit dans le cockpit, soit explicitement réservé au Web', () => {
    const presents = appels(lire(MOBILE));
    const nonTraites = [...appels(lire(WEB))].filter((a) => !presents.has(a) && !RESERVES_AU_WEB.includes(a));
    assert.deepEqual(nonTraites, [], `appels Web ni dans le cockpit ni réservés au Web : ${nonTraites.join(', ')}`);
  });
});

