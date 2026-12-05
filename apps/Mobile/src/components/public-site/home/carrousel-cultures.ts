/**
 * Carrousel VERTICAL « Produits agricoles et productions » de l'accueil
 * mobile — logique PURE (testée : tests/carrousel-cultures.test.mts).
 *
 * Une fenêtre de la hauteur d'UNE rangée de deux cartes côte à côte ; toutes
 * les 2 s, la rangée suivante monte (translateY). Boucle fluide : une copie de
 * la première rangée est placée après la dernière ; l'animation y glisse, puis
 * la position revient instantanément à la vraie première rangée (invisible).
 */

/** Intervalle du défilement automatique (ms). */
export const INTERVALLE_CARROUSEL_MS = 2000;

/** Durée de la montée d'une rangée (ms), plus courte que l'intervalle. */
export const DUREE_TRANSITION_MS = 450;

/** Cartes par rangée (« deux par deux »). */
export const CARTES_PAR_RANGEE = 2;

/** Espace entre les deux cartes d'une rangée (px). */
export const ECART_CARTES = 10;

/** Découpe une liste en rangées de `taille` éléments (la dernière peut être incomplète). */
export function enRangees<T>(elements: readonly T[], taille = CARTES_PAR_RANGEE): T[][] {
  const rangees: T[][] = [];
  for (let i = 0; i < elements.length; i += taille) rangees.push(elements.slice(i, i + taille));
  return rangees;
}

/** Rangées affichées dans la colonne animée : les rangées, puis la copie de la première (boucle). */
export const rangeesAvecBoucle = <T>(rangees: readonly T[][]): T[][] =>
  rangees.length > 1 ? [...rangees, rangees[0]] : [...rangees];

/** Position visée par la prochaine montée (au plus la copie, index `nombre`). */
export const positionSuivante = (position: number, nombre: number) => (nombre <= 1 ? 0 : Math.min(position + 1, nombre));

/** Après l'animation : la copie de la première rangée redevient la vraie première rangée. */
export const positionApresAnimation = (position: number, nombre: number) => (position >= nombre ? 0 : position);

/** Rangée à signaler par les points (la copie compte comme la première). */
export const rangeeAffichee = (position: number, nombre: number) => (nombre <= 0 ? 0 : position % nombre);

/** Décalage vertical (translateY) d'une position. */
export const decalageVertical = (position: number, hauteurRangee: number) => 0 - position * hauteurRangee;
