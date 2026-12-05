type Insets = { top: number; bottom: number; left: number; right: number };
type Metrics = { navbarHeight: number; screenPadding: number; maxContentWidth: number };

/**
 * Géométrie de la barre du HAUT des écrans publics : barre d'application native,
 * pleine largeur, collée en haut, fond blanc, sous la barre d'état (encoche /
 * barre d'état Android et iOS absorbées par `insets.top`). Miroir de la barre
 * basse : le contenu commence sous la barre (`contentTop`), jamais dessous.
 *
 * `barWidth` / `barLeft` / `barTop` : la barre elle-même (marge SafeArea incluse).
 * Les marges latérales (paysage) sont appliquées à l'intérieur (`paddingLeft/Right`).
 */
export function getNavbarLayout(width: number, height: number, insets: Insets, metrics: Metrics, gap: number) {
  const barHeight = insets.top + metrics.navbarHeight;
  const contentTop = barHeight;
  return {
    barWidth: width,
    barLeft: 0,
    barTop: 0,
    barHeight,
    contentTop,
    paddingLeft: insets.left + metrics.screenPadding / 2,
    paddingRight: insets.right + metrics.screenPadding / 2,
    panelMaxHeight: Math.max(0, height - insets.bottom - contentTop - gap),
  };
}
