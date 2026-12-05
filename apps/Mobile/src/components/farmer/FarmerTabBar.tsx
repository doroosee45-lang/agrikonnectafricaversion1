import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';

import { BarreOngletsBasse } from '@/components/navigation/BarreOngletsBasse';
import { iconePleine } from '@/components/navigation/barreBasse';
import { tr } from '@/i18n';
import { messagingApi } from '@/services/api/endpoints';
import { queryKeys } from '@/services/query';

import { appuyerOnglet, ongletsVisibles, type NavigationOnglets } from './farmerTabs';

/**
 * Props réellement reçues d'Expo Router 58 : `navigateToTab` et `emitter`
 * (pas de `navigation`, voir farmerTabs.ts).
 */
export interface TabBarProps extends NavigationOnglets {
  state: { index: number; routes: Array<{ name: string; key: string }> };
  descriptors: Record<string, { options: { title?: string; tabBarIcon?: unknown } }>;
}

const ICONS: Record<string, string> = {
  index: 'grid-outline',
  farms: 'home-outline',
  plots: 'map-outline',
  productions: 'leaf-outline',
  soil: 'flask-outline',
};

const LABELS: Record<string, string> = {
  get index() { return tr('ui.accueil'); },
  get farms() { return tr('ui.exploitations'); },
  get plots() { return tr('ui.parcelles'); },
  get productions() { return tr('ui.productions'); },
  get soil() { return tr('ui.sols'); },
};

/**
 * Barre d'onglets de l'espace producteur : même rendu que toutes les barres
 * basses (`BarreOngletsBasse` : onglet actif vert forêt #1B4332, indicateur
 * or #D6A64F, marge SafeArea, masquée quand le clavier est ouvert).
 *
 * Seuls les cinq onglets de `farmerTabs.ts` sont affichés (filtre défensif ;
 * le groupe `(tabs)` ne contient plus que ceux-là), suivis de Messages.
 */
export function FarmerTabBar({ state, emitter, navigateToTab, navigation }: TabBarProps) {
  const router = useRouter();
  const convQ = useQuery({ queryKey: queryKeys.messaging.conversations, queryFn: () => messagingApi.conversations({ limit: 30 }).then((r) => r.data), refetchInterval: 8000 });
  const unread = (convQ.data as { totalUnread?: number } | undefined)?.totalUnread ?? 0;
  const { onglets, actif } = ongletsVisibles(state.routes, state.index);

  return (
    <BarreOngletsBasse
      testID="navigation-basse-producteur"
      onglets={[
        ...onglets.map((route, index) => {
          const icone = ICONS[route.name] ?? 'ellipse-outline';
          return {
            cle: route.key,
            libelle: LABELS[route.name] ?? route.name,
            icone,
            iconeActive: iconePleine(icone),
            actif: index === actif,
            onPress: () => appuyerOnglet(route, index === actif, { emitter, navigateToTab, navigation }),
          };
        }),
        {
          cle: 'messages',
          libelle: 'Messages',
          icone: 'chatbubbles-outline',
          iconeActive: 'chatbubbles',
          actif: false,
          badge: unread,
          role: 'button' as const,
          onPress: () => router.push('/messages' as never),
        },
      ]}
    />
  );
}
