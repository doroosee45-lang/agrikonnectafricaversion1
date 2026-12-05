/**
 * Design system UNIQUE des barres de navigation basses Mobile — logique pure,
 * testée par tests/barres-basses-harmonisees.test.mts.
 *
 * Une seule apparence pour toutes les barres du bas : site public
 * (BottomNavigation), espaces connectés (RolePersistentNav : coopérative,
 * administration, espaces génériques, messagerie) et espace producteur
 * (FarmerTabBar). Le rendu commun est `BarreOngletsBasse`.
 */

/** Onglet actif : icône et libellé vert forêt, indicateur or au-dessus. */
export const COULEUR_ACTIVE = '#1B4332';
export const COULEUR_INDICATEUR = '#D6A64F';

/** Hauteur de la barre, hors marge de sécurité basse (SafeArea) de l'appareil. */
export const HAUTEUR_BARRE_BASSE = 64;

/** Largeur maximale de la rangée d'onglets (tablette : onglets centrés). */
export const LARGEUR_MAX_BARRE = 560;

/** Marge basse sous les onglets : zone de gestes Android / barre d'accueil iOS, 6 px minimum. */
export const margeSecuriteBarre = (insetBas: number) => Math.max(insetBas, 6);

/**
 * Espace total occupé par la barre en bas de l'écran. La barre est dans le flux
 * de mise en page (jamais en position absolue) : le contenu défilant s'arrête
 * au-dessus d'elle et n'est jamais masqué.
 */
export const margeBasseContenu = (insetBas: number) => HAUTEUR_BARRE_BASSE + Math.max(0, insetBas);

/** Pastille de non-lus : « 99+ » au-delà de 99, rien à zéro. */
export const texteBadge = (n: number | undefined) => (!n || n <= 0 ? null : n > 99 ? '99+' : String(n));

/** Icône pleine de l'onglet actif à partir de l'icône contour (`home-outline` → `home`). */
export const iconePleine = (icone: string) => icone.replace(/-outline$/, '');

/**
 * La barre de l'espace connecté (RolePersistentNav : Espace, Messages, Alertes,
 * Profil, Menu) est-elle masquée sur ce chemin ?
 * - `/auth…` : écrans de connexion ;
 * - `/farmer` et `/farmer/…` : l'espace producteur a sa propre barre (FarmerTabBar) ;
 * - `/messages/…` : fil de discussion ouvert, la zone de saisie occupe le bas.
 * Partout ailleurs (tableaux de bord coopérative, administration, espaces
 * génériques, liste /messages…), elle s'affiche dès l'arrivée sur l'écran.
 */
export const barreEspaceMasquee = (chemin: string) =>
  chemin.startsWith('/auth') || chemin === '/farmer' || chemin.startsWith('/farmer/') || chemin.startsWith('/messages/');
