import { tr } from '@/i18n';
/**
 * Catalogue des services de la plateforme.
 *
 * Source : le périmètre fonctionnel du cahier des charges (V1 → V5) et le
 * routage réel du backend. `requiresAuth` reflète la présence du middleware
 * `authenticate` sur la route correspondante — ce n'est pas une intention,
 * c'est l'état du serveur.
 */
export interface PlatformService {
  id: string;
  icon: string;
  title: string;
  body: string;
  detail: string;
  href: string;
  requiresAuth: boolean;
  tone: 'forest' | 'gold' | 'living' | 'info';
  /** Exigences du cahier des charges couvertes par le service. */
  cdc: string[];
}

export const SERVICES: PlatformService[] = [
  {
    id: 'cooperative',
    icon: 'people-outline',
    get title() { return tr('ui.cooperatives'); },
    get body() { return tr('ui.regroupementDeProducteursVolumesConsolidesEt'); },
    get detail() { return tr('ui.gestionDesMembresConsentementExpliciteVolumes'); },
    href: '/public/cooperatives',
    requiresAuth: true,
    tone: 'forest',
    cdc: ['COO-01', 'COO-02', 'COO-03'],
  },
];
