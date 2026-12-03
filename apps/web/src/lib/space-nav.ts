import { tr } from '@/i18n';

export interface LienEspace {
  to: string;
  label: string;
  icone?: string;
  badge?: string | number;
  children?: LienEspace[];
}

export interface GroupeEspace {
  titre: string;
  items: LienEspace[];
}

export interface CtaEspace {
  label: string;
  to: string;
}

export interface EspaceDef {
  id: string;
  titre: string;
  cta?: CtaEspace;
  groupes: GroupeEspace[];
}

export const ESPACES: EspaceDef[] = [
  {
    id: 'admin',
    get titre() { return tr('ui.administration'); },
    groupes: [
      {
        get titre() { return 'Administration V1'; },
        items: [
          { to: '/admin/dashboard', label: 'Tableau de bord opérationnel', icone: 'graphe' },
          { to: '/admin/verifications', label: 'Utilisateurs à vérifier', icone: 'verification' },
          { to: '/admin/cooperatives', label: 'Organisations en attente', icone: 'utilisateurs' },
          { to: '/admin/crops', label: 'Référentiel des cultures', icone: 'feuille' },
          { to: '/admin/audit', label: 'Journaux autorisés', icone: 'clef' },
          { to: '/admin/reports', label: 'Rapports V1', icone: 'graphe' },
          { to: '/admin/contact-messages', label: 'Messages de contact', icone: 'message' },
          { to: '/app/profile', label: 'Mon profil', icone: 'personne' },
          { to: '/app/messages', label: 'Messages', icone: 'message' },
          { to: '/app/calls', label: 'Appels', icone: 'appel' },
          { to: '/app/notifications', label: 'Notifications', icone: 'cloche' },
        ],
      },
    ],
  },
  {
    id: 'farmer',
    get titre() { return tr('ui.monExploitation'); },
    groupes: [
      {
        get titre() { return 'Mon exploitation'; },
        items: [
          { to: '/farmer/dashboard', label: 'Tableau de bord producteur', icone: 'graphe' },
          { to: '/farmer/farms', label: 'Mes exploitations', icone: 'feuille' },
          { to: '/farmer/plots', label: 'Mes parcelles', icone: 'carte' },
          { to: '/farmer/productions', label: 'Mes récoltes', icone: 'graphe' },
          { to: '/app/cooperative', label: 'Ma coopérative', icone: 'utilisateurs' },
          { to: '/farmer/soil', label: 'Observations & sols', icone: 'feuille' },
          { to: '/farmer/profile', label: 'Mon profil', icone: 'personne' },
          { to: '/app/messages', label: 'Messages', icone: 'message' },
          { to: '/app/calls', label: 'Appels', icone: 'appel' },
          { to: '/app/notifications', label: 'Notifications', icone: 'cloche' },
        ],
      },
    ],
  },
  {
    id: 'organization',
    get titre() { return tr('ui.monOrganisation'); },
    cta: { get label() { return tr('ui.inviterUnMembre'); }, to: '/organization/invitations' },
    groupes: [
      {
        get titre() { return tr('ui.menuPrincipal'); },
        items: [
          { to: '/organization', get label() { return tr('ui.tableauDeBord'); }, icone: 'graphe' },
          { to: '/organization/overview', get label() { return tr('ui.agregatsConsolides'); }, icone: 'couches' },
          {
            to: '/organization/members',
            get label() { return tr('ui.gestionDesMembres'); },
            icone: 'utilisateurs',
            children: [
              { to: '/organization/members', get label() { return tr('ui.repertoireMembres'); } },
              { to: '/organization/invitations', get label() { return tr('ui.invitationsEnCours'); } },
              { to: '/organization/import', get label() { return tr('ui.importCsvLot'); } },
            ],
          },
          { to: '/organization/farms', get label() { return tr('ui.reseauProduction'); }, icone: 'feuille' },
          { to: '/organization/production', get label() { return tr('ui.productionsDeclarees'); }, icone: 'graphe' },
        ],
      },
      {
        get titre() { return tr('ui.compteConformite'); },
        items: [
          { to: '/app/messages', get label() { return 'Messages'; }, icone: 'message' },
          { to: '/app/calls', get label() { return 'Appels'; }, icone: 'appel' },
          { to: '/organization/profile', get label() { return tr('ui.monProfil'); }, icone: 'personne' },
          { to: '/organization/verification', get label() { return tr('ui.verificationKyc'); }, icone: 'verification' },
          { to: '/organization/settings', get label() { return tr('ui.parametres_ef8f0'); }, icone: 'reglages' },
        ],
      },
    ],
  },
  {
    id: 'app',
    // Espace membre : son titre est l'ESPACE (« Mon espace »), pas le profil (entrée « Mon profil »).
    get titre() { return tr('ui.monEspace'); },
    groupes: [
      {
        get titre() { return tr('ui.menuPrincipal'); },
        items: [
          { to: '/app', get label() { return tr('ui.tableauDeBord'); }, icone: 'graphe' },
          { to: '/app/profile', get label() { return tr('ui.monProfil'); }, icone: 'personne' },
          { to: '/app/messages', get label() { return 'Messages'; }, icone: 'message' },
          { to: '/app/calls', get label() { return 'Appels'; }, icone: 'appel' },
          { to: '/app/notifications', get label() { return tr('ui.notifications'); }, icone: 'cloche' },
        ],
      },
    ],
  },
  {
    id: 'super-admin',
    get titre() { return tr('ui.administration'); },
    groupes: [
      {
        get titre() { return 'Système & sécurité'; },
        items: [
          { to: '/super-admin/dashboard', label: 'Vue globale', icone: 'graphe' },
          { to: '/admin/users', label: 'Utilisateurs & comptes', icone: 'utilisateurs' },
          { to: '/admin/users', label: 'Administrateurs', icone: 'personne' },
          { to: '/admin/roles', label: 'Rôles & permissions', icone: 'clef' },
          { to: '/admin/producers', label: 'Organisations (validation)', icone: 'couches' },
          { to: '/admin/settings', label: 'Modules & Feature Flags', icone: 'reglages' },
          { to: '/admin/settings', label: 'Paramètres globaux', icone: 'reglages' },
          { to: '/admin/audit', label: 'Journaux d’audit', icone: 'clef' },
          { to: '/admin/security', label: 'Sécurité & sessions', icone: 'verification' },
          { to: '/admin/contact-messages', label: 'Messages de contact', icone: 'message' },
          { to: '/app/profile', label: 'Mon profil', icone: 'personne' },
          { to: '/app/messages', label: 'Messages', icone: 'message' },
          { to: '/app/calls', label: 'Appels', icone: 'appel' },
          { to: '/app/notifications', label: 'Notifications', icone: 'cloche' },
        ],
      },
    ],
  },
  {
    id: 'support',
    get titre() { return 'Assistance'; },
    groupes: [
      {
        get titre() { return 'Assistance'; },
        items: [
          { to: '/support/dashboard', label: 'Tableau de bord tickets', icone: 'graphe' },
          { to: '/app/profile', label: 'Mon profil', icone: 'personne' },
          { to: '/app/messages', label: 'Messages', icone: 'message' },
          { to: '/app/calls', label: 'Appels', icone: 'appel' },
          { to: '/app/notifications', label: 'Notifications', icone: 'cloche' },
        ],
      },
    ],
  },
  {
    id: 'cooperative',
    get titre() { return 'Ma coopérative'; },
    groupes: [
      {
        get titre() { return 'Collectif'; },
        items: [
          { to: '/cooperative/dashboard', label: 'Vue globale coopérative', icone: 'graphe' },
          { to: '/organization/members', label: 'Membres & adhésions', icone: 'utilisateurs' },
          { to: '/organization/invitations', label: 'Invitations', icone: 'utilisateurs' },
          { to: '/organization/farms', label: 'Exploitations rattachées', icone: 'feuille' },
          { to: '/organization/production', label: 'Productions consolidées', icone: 'graphe' },
          { to: '/organization/profile', label: 'Profil & documents coopérative', icone: 'personne' },
          { to: '/organization/production', label: 'Rapports V1', icone: 'graphe' },
          { to: '/app/profile', label: 'Mon profil', icone: 'personne' },
          { to: '/app/messages', label: 'Messages', icone: 'message' },
          { to: '/app/calls', label: 'Appels', icone: 'appel' },
          { to: '/app/notifications', label: 'Notifications', icone: 'cloche' },
        ],
      },
    ],
  },
  {
    id: 'cooperative-member',
    get titre() { return tr('ui.monEspace'); },
    groupes: [
      {
        get titre() { return tr('ui.menuPrincipal'); },
        items: [
          { to: '/cooperative-member/dashboard', label: 'Mon espace membre', icone: 'graphe' },
          { to: '/app/farms', label: 'Mes exploitations', icone: 'feuille' },
          { to: '/app/plots', label: 'Mes parcelles', icone: 'carte' },
          { to: '/app/productions', label: 'Mes récoltes déclarées', icone: 'graphe' },
          { to: '/app/cooperative', label: 'Informations collectives & membres', icone: 'utilisateurs' },
          { to: '/app/profile', label: 'Mon profil', icone: 'personne' },
          { to: '/app/messages', label: 'Messages', icone: 'message' },
          { to: '/app/calls', label: 'Appels', icone: 'appel' },
          { to: '/app/notifications', label: 'Notifications', icone: 'cloche' },
        ],
      },
    ],
  },
  {
    id: 'company',
    get titre() { return tr('ui.monOrganisation'); },
    groupes: [
      {
        get titre() { return tr('ui.menuPrincipal'); },
        items: [
          { to: '/company/dashboard', label: 'Tableau de bord entreprise', icone: 'graphe' },
          { to: '/organization/farms', label: 'Multi-exploitations', icone: 'feuille' },
          { to: '/organization/farms', label: 'Parcelles', icone: 'carte' },
          { to: '/organization/production', label: 'Campagnes & cultures', icone: 'feuille' },
          { to: '/organization/production', label: 'Productions & stocks V1', icone: 'graphe' },
          { to: '/organization/members', label: 'Collaborateurs autorisés', icone: 'utilisateurs' },
          { to: '/organization/production', label: 'Rapports V1', icone: 'graphe' },
          { to: '/organization/profile', label: 'Mon profil', icone: 'personne' },
          { to: '/app/messages', label: 'Messages', icone: 'message' },
          { to: '/app/calls', label: 'Appels', icone: 'appel' },
          { to: '/app/notifications', label: 'Notifications', icone: 'cloche' },
        ],
      },
    ],
  },
  {
    id: 'agronomist',
    get titre() { return 'Espace agronome'; },
    groupes: [
      {
        get titre() { return tr('ui.menuPrincipal'); },
        items: [
          { to: '/agronomist/dashboard', label: 'Tableau de bord agronome', icone: 'graphe' },
          { to: '/app/farms', label: 'Exploitations autorisées', icone: 'feuille' },
          { to: '/app/plots', label: 'Parcelles suivies', icone: 'carte' },
          { to: '/app/soil', label: 'Observations & sols V1', icone: 'feuille' },
          { to: '/app/soil', label: 'Diagnostics techniques', icone: 'verification' },
          { to: '/app/profile', label: 'Mon profil', icone: 'personne' },
          { to: '/app/messages', label: 'Messages', icone: 'message' },
          { to: '/app/calls', label: 'Appels', icone: 'appel' },
          { to: '/app/notifications', label: 'Notifications', icone: 'cloche' },
        ],
      },
    ],
  },
];

/**
 * D8 (arbitrage du 2026-12-02) — entrées de communication affichées seulement
 * si le serveur les autorisera : un rôle sans `messages.read` / `calls.join`
 * (ex. INVESTOR, API_CLIENT, PUBLIC_USER) ne reçoit plus un lien menant à 403.
 * Même table que le Mobile (`apps/Mobile/src/lib/space-nav.ts`).
 */
export const PERMISSIONS_COMMUNICATION: Readonly<Record<string, string>> = {
  '/app/messages': 'messages.read',
  '/app/calls': 'calls.join',
};

export function filtrerCommunication(groupes: GroupeEspace[], permissions: readonly string[]): GroupeEspace[] {
  const autorise = (to: string) => {
    const requise = PERMISSIONS_COMMUNICATION[to];
    return !requise || permissions.includes('*') || permissions.includes(requise);
  };
  return groupes
    .map((groupe) => ({ ...groupe, items: groupe.items.filter((item) => autorise(item.to)) }))
    .filter((groupe) => groupe.items.length > 0);
}

export function resolveEspace(pathname: string, espaceDuRole?: string): EspaceDef | null {
  const roleSpecific = espaceDuRole && !['app', 'organization'].includes(espaceDuRole);
  if (pathname.startsWith('/admin')) return ESPACES.find((e) => e.id === (espaceDuRole === 'super-admin' ? 'super-admin' : 'admin')) ?? null;
  if (pathname.startsWith('/super-admin')) return ESPACES.find((e) => e.id === 'super-admin') ?? null;
  if (pathname.startsWith('/support')) return ESPACES.find((e) => e.id === 'support') ?? null;
  if (pathname.startsWith('/cooperative-member')) return ESPACES.find((e) => e.id === 'cooperative-member') ?? null;
  if (pathname.startsWith('/company')) return ESPACES.find((e) => e.id === 'company') ?? null;
  if (pathname.startsWith('/agronomist')) return ESPACES.find((e) => e.id === 'agronomist') ?? null;
  if (pathname.startsWith('/cooperative/dashboard')) return ESPACES.find((e) => e.id === 'cooperative') ?? null;
  if (pathname.startsWith('/cooperative-member')) return ESPACES.find((e) => e.id === 'cooperative-member') ?? null;
  if (pathname.startsWith('/farmer')) return ESPACES.find((e) => e.id === 'farmer') ?? null;
  if (pathname.startsWith('/organization')) {
    return ESPACES.find((e) => e.id === (roleSpecific ? espaceDuRole : 'organization')) ?? null;
  }
  if (pathname.startsWith('/app') || pathname.startsWith('/notifications') || pathname.startsWith('/messages')) {
    const espace = roleSpecific ? espaceDuRole : espaceDuRole === 'organization' ? 'organization' : 'app';
    return ESPACES.find((e) => e.id === espace) ?? null;
  }
  return null;
}
