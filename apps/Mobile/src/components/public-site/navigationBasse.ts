/**
 * Barre de navigation BASSE des écrans publics (PublicShell) — logique pure,
 * testée par tests/navigation-basse-publique.test.mts.
 *
 * La barre du HAUT (Navbar) est conservée telle quelle ; cette barre donne un
 * accès direct en un geste aux cinq destinations publiques principales.
 */

// Apparence (couleurs, hauteur, SafeArea) : commune à toutes les barres basses,
// voir components/navigation/barreBasse.ts.

export type CleOngletPublic = 'accueil' | 'exploitations' | 'actualites' | 'tracer' | 'contact';

export interface OngletPublic {
  cle: CleOngletPublic;
  /** Libellés courts (français, anglais). */
  libelle: { fr: string; en: string };
  /** Nom d'icône Ionicons (contour / plein quand l'onglet est actif). */
  icone: string;
  iconeActive: string;
  /** Destination ouverte par l'onglet. */
  route: string;
  /** Préfixes de chemin pour lesquels l'onglet est actif (`$` final : chemin exact). */
  prefixes: readonly string[];
}

export const ONGLETS_PUBLICS: readonly OngletPublic[] = [
  {
    cle: 'accueil',
    libelle: { fr: 'Accueil', en: 'Home' },
    icone: 'home-outline',
    iconeActive: 'home',
    // `/` redirige vers `/accueil` (src/app/index.tsx) : on ouvre directement la page.
    route: '/accueil',
    prefixes: ['/$', '/accueil', '/public-site$'],
  },
  {
    cle: 'exploitations',
    libelle: { fr: 'Exploitations', en: 'Farms' },
    icone: 'leaf-outline',
    iconeActive: 'leaf',
    // Fiches agricoles publiques ; la carte (/explore) et les producteurs y sont rattachés.
    route: '/farmers',
    prefixes: ['/farmers', '/explore', '/producteurs', '/public-site/farmers', '/public-site/farm', '/public-site/producteurs'],
  },
  {
    cle: 'actualites',
    libelle: { fr: 'Actualités', en: 'News' },
    icone: 'newspaper-outline',
    iconeActive: 'newspaper',
    route: '/actualites',
    prefixes: ['/actualites', '/public-site/actualites'],
  },
  {
    cle: 'tracer',
    libelle: { fr: 'Tracer un lot', en: 'Trace a lot' },
    icone: 'qr-code-outline',
    iconeActive: 'qr-code',
    route: '/tracer-un-lot',
    prefixes: ['/tracer-un-lot'],
  },
  {
    cle: 'contact',
    libelle: { fr: 'Contact', en: 'Contact' },
    icone: 'mail-outline',
    iconeActive: 'mail',
    route: '/contact',
    prefixes: ['/contact', '/public-site/contact'],
  },
];

const correspond = (chemin: string, prefixe: string) =>
  prefixe.endsWith('$') ? chemin === prefixe.slice(0, -1) : chemin === prefixe || chemin.startsWith(`${prefixe}/`);

/**
 * Onglet actif pour un chemin : le préfixe le plus long l'emporte
 * (`/public-site/farm/x` → Exploitations, pas Accueil). Null si aucun.
 */
export function ongletActif(chemin: string): CleOngletPublic | null {
  let meilleur: { cle: CleOngletPublic; longueur: number } | null = null;
  for (const onglet of ONGLETS_PUBLICS) {
    for (const prefixe of onglet.prefixes) {
      if (correspond(chemin, prefixe) && (!meilleur || prefixe.length > meilleur.longueur)) {
        meilleur = { cle: onglet.cle, longueur: prefixe.length };
      }
    }
  }
  return meilleur?.cle ?? null;
}

/**
 * Pages RACINES du site public : les destinations de la barre basse. La barre
 * du haut n'y affiche pas de bouton retour ; toute autre page publique (À propos,
 * Services, fiche producteur, détail d'actualité…) est secondaire et en a un.
 */
export const RACINES_PUBLIQUES: readonly string[] = ['/', '/accueil', '/public-site', ...ONGLETS_PUBLICS.map((o) => o.route)];

export const afficherRetourPublic = (chemin: string) => !RACINES_PUBLIQUES.includes(chemin);
