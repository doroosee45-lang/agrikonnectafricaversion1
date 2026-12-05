/**
 * Carrousel HORIZONTAL de l'accueil mobile — logique PURE (testée :
 * tests/carrousel-filieres.test.mts, tests/carrousel-opportunites.test.mts,
 * tests/carrousel-services.test.mts).
 *
 * Pages de N cartes côte à côte, défilement automatique, retour au début après
 * la dernière page. Utilisé par « Filières » (2 par page, 4 s) et
 * « Opportunités » et « Services » (1 par page, 5 s).
 */

/** Intervalle du défilement automatique des filières (ms). */
export const INTERVALLE_FILIERES_MS = 4000;

/** Intervalle du défilement automatique des opportunités (ms). */
export const INTERVALLE_OPPORTUNITES_MS = 5000;

/** Intervalle du défilement automatique des services (ms). */
export const INTERVALLE_SERVICES_MS = 5000;

/** Cartes par page (« deux par deux »). */
export const CARTES_PAR_PAGE = 2;

/** Espace entre les deux cartes d'une page (px). */
export const ECART_PAGE = 12;

/** Découpe une liste en pages de `taille` éléments (la dernière peut être incomplète). */
export function enPages<T>(elements: readonly T[], taille = CARTES_PAR_PAGE): T[][] {
  const pages: T[][] = [];
  for (let i = 0; i < elements.length; i += taille) pages.push(elements.slice(i, i + taille));
  return pages;
}

/** Page suivante, en boucle : après la dernière, retour à la première. */
export const pageSuivante = (page: number, nombrePages: number) => (nombrePages <= 0 ? 0 : (page + 1) % nombrePages);

/** Page affichée d'après le décalage horizontal (page la plus proche, bornée). */
export function pageDuDecalage(decalage: number, largeurPage: number, nombrePages: number): number {
  if (largeurPage <= 0 || nombrePages <= 0) return 0;
  return Math.min(nombrePages - 1, Math.max(0, Math.round(decalage / largeurPage)));
}

/** Largeur d'une carte : `parPage` cartes et leurs écarts remplissent exactement la page. */
export const largeurCarte = (largeurPage: number, parPage = CARTES_PAR_PAGE, ecart = ECART_PAGE) =>
  Math.max(0, (largeurPage - ecart * (Math.max(1, parPage) - 1)) / Math.max(1, parPage));
