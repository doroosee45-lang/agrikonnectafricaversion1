import { useState } from 'react';
import { usePathname, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';

import { MenuEspace } from '@/components/app/MenuEspace';
import { useBarrePubliqueAffichee } from '@/components/public-site/barrePubliqueActive';
import { BarreOngletsBasse } from '@/components/navigation/BarreOngletsBasse';
import { getEspaceRoute, getUserProfileRoute, resolveActiveContext } from '@/lib/redirects';
import { espaceCourant, espaceDeRoute } from '@/lib/space-nav';
import { messagingApi } from '@/services/api/endpoints';
import { queryKeys } from '@/services/query';
import { useAuthStore } from '@/store/auth';

/**
 * Barre basse des espaces connectés (coopérative, administration, espaces
 * génériques) et de la liste de messagerie (`/messages`). Même rendu que la
 * barre publique et celle du producteur (`BarreOngletsBasse`).
 *
 * Masquée dans un fil de discussion ouvert (`/messages/…` : la zone de saisie
 * occupe le bas de l'écran) et, partout, tant que le clavier est ouvert.
 */
export function RolePersistentNav() {
  const pathname = usePathname();
  const router = useRouter();
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);
  const permissions = useAuthStore((s) => s.permissions);

  const canMessage = permissions.includes('messages.read') || permissions.includes('*');
  const [menuOuvert, setMenuOuvert] = useState(false);
  // Page publique à l'écran : sa barre basse (Accueil, Exploitations…) remplace celle-ci.
  const barrePublique = useBarrePubliqueAffichee();

  const convQuery = useQuery({
    queryKey: queryKeys.messaging.conversations,
    queryFn: () => messagingApi.conversations({ limit: 50 }).then((r) => r.data),
    enabled: status === 'authenticated' && canMessage,
    refetchInterval: 8000,
  });

  if (status !== 'authenticated' || !user) return null;
  if (barrePublique) return null;
  if (pathname.startsWith('/auth') || pathname.startsWith('/farmer')) return null;
  // Dans une discussion, la barre de saisie occupe le bas de l'écran (comme une messagerie).
  if (pathname.startsWith('/messages/')) return null;

  // « Espace » = l'espace métier du RÔLE (même table que l'atterrissage, comme le Web).
  // Auparavant déduit des permissions d'écriture : un producteur (organizations.write)
  // était envoyé dans l'espace coopérative, un membre de coopérative vers /profil.
  const roles = resolveActiveContext(user).roles;
  // SuperAdmin inchangé : « Espace » ouvre toujours l'index d'administration (/admin).
  const espaceRole = getEspaceRoute(roles, permissions);
  const homeRoute = espaceRole === '/admin/dashboard' ? '/admin' : espaceRole;
  const profileRoute = getUserProfileRoute(roles);
  const espace = espaceCourant(pathname, espaceDeRoute(homeRoute));

  const unread = (convQuery.data as { totalUnread?: number } | undefined)?.totalUnread ?? 0;

  const aller = (route: string) => () => router.push(route as never);
  const onglets = [
    { cle: 'home', libelle: 'Espace', icone: 'grid-outline', iconeActive: 'grid', route: homeRoute, actif: pathname === homeRoute },
    ...(canMessage
      ? [{ cle: 'messages', libelle: 'Messages', icone: 'chatbubbles-outline', iconeActive: 'chatbubbles', route: '/messages', actif: pathname.startsWith('/messages'), badge: unread }]
      : []),
    { cle: 'notifs', libelle: 'Alertes', icone: 'notifications-outline', iconeActive: 'notifications', route: '/notifications', actif: pathname.startsWith('/notifications') },
    { cle: 'profil', libelle: 'Profil', icone: 'person-outline', iconeActive: 'person', route: profileRoute, actif: pathname === profileRoute },
  ].map(({ route, ...onglet }) => ({ ...onglet, onPress: aller(route) }));

  return (
    <BarreOngletsBasse
      testID="navigation-basse-espace"
      onglets={[
        ...onglets,
        // Menu = barre latérale Web de l'espace (toutes ses rubriques).
        { cle: 'menu', libelle: 'Menu', icone: 'menu-outline', iconeActive: 'menu', actif: menuOuvert, role: 'button', onPress: () => setMenuOuvert(true) },
      ]}
    >
      <MenuEspace espace={espace} visible={menuOuvert} onFermer={() => setMenuOuvert(false)} />
    </BarreOngletsBasse>
  );
}
