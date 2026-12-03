import type { Ionicons } from '@expo/vector-icons';
import { tr } from '@/i18n';

/**
 * Catalogue des services de la plateforme.
 *
 * V1 : seuls les modules dont l'écran existe sont listés (cartographie, sol,
 * projets). Traçabilité, prix, météo, marché, transport et appels d'offres
 * (V2-V5) ont été retirés avec leurs écrans : leurs liens menaient à une page
 * introuvable.
 *
 * Source : le périmètre fonctionnel du cahier des charges (V1 → V5) et le
 * routage réel du backend. `requiresAuth` reflète la présence du middleware
 * `authenticate` sur la route correspondante — ce n'est pas une intention,
 * c'est l'état du serveur.
 */
export interface PlatformService {
  id: string;
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  body: string;
  detail: string;
  href: string;
  requiresAuth: boolean;
  tone: 'forest' | 'gold' | 'living' | 'info';
  /** Exigences du cahier des charges couvertes par le service. */
  cdc: string[];
}

export const PLATFORM_SERVICES: PlatformService[] = [
  {
    id: 'mapping',
    icon: 'map-outline',
    get title() { return tr('ui.cartographieDesParcelles'); },
    get body() { return tr('ui.delimitationSurfaceEtHistoriqueCultural'); },
    get detail() { return tr('ui.lesParcellesSontCreeesParPoint'); },
    href: '/explore',
    requiresAuth: false,
    tone: 'living',
    cdc: ['MAP-01', 'MAP-02', 'MAP-03', 'MAP-04'],
  },
  {
    id: 'soil',
    icon: 'flask-outline',
    get title() { return tr('ui.diagnosticDeSol'); },
    get body() { return tr('ui.fusionPondereeDesAnalysesCapteursEt'); },
    get detail() { return tr('ui.leMoteurGeospatialPondereChaqueSource'); },
    href: '/farmer/soil',
    requiresAuth: true,
    tone: 'gold',
    cdc: ['SOIL-01', 'SOIL-15', 'SOIL-16', 'AI-10'],
  },
];

/** Rôles ouvrables en libre-service (les rôles de gouvernance sont attribués). */
export const SELF_SERVICE_ROLES = [
  { id: 'FARMER', get label() { return tr('ui.producteur'); } },
  { id: 'COOPERATIVE_ADMIN', get label() { return tr('ui.cooperative'); } },
  { id: 'AGRICULTURAL_COMPANY', get label() { return tr('ui.societeAgricole'); } },
] as const;

/*
 * Audit WM-M7 — l'ancien `RELEASE_TRACK` (V1 → V5 présentées comme « périmètre
 * livré ») est supprimé : la page À propos et l'accueil lisent la feuille de
 * route V1 → V10 via `versionsAPropos()` (src/lib/contenu-public.ts).
 */
