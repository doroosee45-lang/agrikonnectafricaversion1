/**
 * MIROIR MOBILE de la barre latérale Web (apps/web/src/lib/space-nav.ts) —
 * données PURES (testées sous Node : tests/space-nav-parity.test.mts).
 *
 * Chaque espace Web a ici les MÊMES entrées, avec la route Mobile équivalente.
 */

export type IdEspace =
  | 'admin'
  | 'farmer'
  | 'organization'
  | 'app'
  | 'super-admin'
  | 'support'
  | 'cooperative'
  | 'cooperative-member'
  | 'company'
  | 'agronomist';

export interface Libelle {
  fr: string;
  en: string;
}

export interface LienEspaceMobile {
  route: string;
  libelle: Libelle;
  icone?: string;
  enfants?: LienEspaceMobile[];
}

export interface EspaceMobile {
  id: IdEspace;
  titre: Libelle;
  /** Action principale de l'espace (bouton vert de l'en-tête Web, `cta`), affichée en tête du tiroir. */
  cta?: { libelle: Libelle; route: string; permission: string };
  groupes: Array<{ titre: Libelle; items: LienEspaceMobile[] }>;
}

/**
 * Route Web → route Mobile quand elles diffèrent (même écran, autre chemin).
 * Espace membre : TABLEAU DE BORD (/app → /espace) et PROFIL (/app/profile →
 * /profil) sont deux écrans distincts, comme sur le Web.
 */
export const EQUIVALENTS_WEB: Readonly<Record<string, string>> = {
  '/app': '/espace',
  '/app/profile': '/profil',
  '/app/verification': '/verification',
  '/app/messages': '/messages',
  '/app/calls': '/calls',
  '/app/notifications': '/notifications',
  '/organization/import': '/organization/member-import',
  '/organization/production': '/organization/production-summary',
  '/app/farms': '/farmer/farms',
  '/app/plots': '/farmer/plots',
  '/app/productions': '/farmer/productions',
  '/app/soil': '/farmer/soil',
  '/app/cooperative': '/organization',
};

const l = (fr: string, en: string): Libelle => ({ fr, en });

export const ESPACES_MOBILE: EspaceMobile[] = [
  {
    id: 'admin',
    titre: l('Administration', 'Administration'),
    groupes: [
      {
        titre: l('Cockpit exécutif', 'Executive cockpit'),
        items: [
          { route: '/admin/dashboard', libelle: l('Tableau de bord opérationnel', 'Operations dashboard'), icone: 'grid-outline' },
          { route: '/admin/verifications', libelle: l('Utilisateurs à vérifier', 'Users to verify'), icone: 'shield-checkmark-outline' },
          { route: '/admin/cooperatives', libelle: l('Organisations en attente', 'Organizations pending'), icone: 'business-outline' },
          { route: '/admin/audit', libelle: l('Journaux autorisés', 'Authorized logs'), icone: 'document-text-outline' },
          { route: '/admin/contact-messages', libelle: l('Messages de contact', 'Contact messages'), icone: 'mail-outline' },
          { route: '/profil', libelle: l('Mon profil', 'My profile'), icone: 'person-outline' },
          { route: '/messages', libelle: l('Messages', 'Messages'), icone: 'chatbubbles-outline' },
          { route: '/calls', libelle: l('Appels', 'Calls'), icone: 'call-outline' },
          { route: '/notifications', libelle: l('Notifications', 'Notifications'), icone: 'notifications-outline' },
        ],
      },
    ],
  },
  {
    id: 'farmer',
    titre: l('Mon exploitation', 'My farm'),
    groupes: [
      {
        titre: l('Mon exploitation', 'My farm'),
        items: [
          { route: '/farmer/dashboard', libelle: l('Tableau de bord producteur', 'Farmer dashboard'), icone: 'grid-outline' },
          { route: '/farmer/farms', libelle: l('Mes exploitations', 'My farms'), icone: 'leaf-outline' },
          { route: '/farmer/plots', libelle: l('Mes parcelles', 'My plots'), icone: 'map-outline' },
          { route: '/farmer/productions', libelle: l('Mes récoltes', 'My harvests'), icone: 'stats-chart-outline' },
          { route: '/organization', libelle: l('Ma coopérative', 'My cooperative'), icone: 'people-outline' },
          { route: '/farmer/soil', libelle: l('Observations & sols', 'Observations & soils'), icone: 'flask-outline' },
          { route: '/farmer/profile', libelle: l('Mon profil', 'My profile'), icone: 'person-outline' },
          { route: '/messages', libelle: l('Messages', 'Messages'), icone: 'chatbubbles-outline' },
          { route: '/calls', libelle: l('Appels', 'Calls'), icone: 'call-outline' },
          { route: '/notifications', libelle: l('Notifications', 'Notifications'), icone: 'notifications-outline' },
        ],
      },
    ],
  },
  {
    id: 'organization',
    titre: l('Mon organisation', 'My organization'),
    cta: { libelle: l('Inviter un membre', 'Invite a member'), route: '/organization/invitations', permission: 'cooperatives.members' },
    groupes: [
      {
        titre: l('Menu principal', 'Main menu'),
        items: [
          { route: '/organization', libelle: l('Tableau de bord', 'Dashboard'), icone: 'grid-outline' },
          { route: '/organization/overview', libelle: l('Agrégats consolidés', 'Consolidated figures'), icone: 'layers-outline' },
          {
            route: '/organization/members',
            libelle: l('Gestion des membres', 'Members'),
            icone: 'people-outline',
            enfants: [
              { route: '/organization/members', libelle: l('Répertoire des membres', 'Member directory') },
              { route: '/organization/invitations', libelle: l('Invitations en cours', 'Pending invitations') },
              { route: '/organization/member-import', libelle: l('Import CSV en lot', 'CSV import') },
            ],
          },
          { route: '/organization/farms', libelle: l('Réseau de production', 'Production network'), icone: 'leaf-outline' },
          { route: '/organization/production-summary', libelle: l('Productions déclarées', 'Declared productions'), icone: 'stats-chart-outline' },
        ],
      },
      {
        titre: l('Compte et conformité', 'Account & compliance'),
        items: [
          { route: '/messages', libelle: l('Messages', 'Messages'), icone: 'chatbubbles-outline' },
          { route: '/calls', libelle: l('Appels', 'Calls'), icone: 'call-outline' },
          { route: '/organization/profile', libelle: l('Mon profil', 'My profile'), icone: 'person-outline' },
          { route: '/organization/verification', libelle: l('Vérification KYC', 'KYC verification'), icone: 'shield-checkmark-outline' },
          { route: '/organization/settings', libelle: l('Paramètres', 'Settings'), icone: 'settings-outline' },
        ],
      },
    ],
  },
  {
    id: 'app',
    titre: l('Mon espace', 'My space'),
    groupes: [
      {
        titre: l('Menu principal', 'Main menu'),
        items: [
          { route: '/espace', libelle: l('Tableau de bord', 'Dashboard'), icone: 'grid-outline' },
          { route: '/profil', libelle: l('Mon profil', 'My profile'), icone: 'person-outline' },
          { route: '/messages', libelle: l('Messages', 'Messages'), icone: 'chatbubbles-outline' },
          { route: '/calls', libelle: l('Appels', 'Calls'), icone: 'call-outline' },
          { route: '/notifications', libelle: l('Notifications', 'Notifications'), icone: 'notifications-outline' },
        ],
      },
    ],
  },
  {
    id: 'super-admin',
    titre: l('Administration suprême', 'Super administration'),
    groupes: [{
      titre: l('Cockpit exécutif', 'Executive cockpit'),
      items: [
        { route: '/super-admin/dashboard', libelle: l('Vue globale', 'Overview'), icone: 'grid-outline' },
        { route: '/admin/users', libelle: l('Utilisateurs et comptes', 'Users and accounts'), icone: 'people-outline' },
        { route: '/admin/verifications', libelle: l('Comptes à vérifier', 'Accounts to verify'), icone: 'shield-checkmark-outline' },
        { route: '/admin/producers', libelle: l('Organisations (validation)', 'Organizations (validation)'), icone: 'business-outline' },
        { route: '/admin/audit', libelle: l('Journaux d’audit', 'Audit logs'), icone: 'document-text-outline' },
        { route: '/admin/security', libelle: l('Sécurité et sessions', 'Security and sessions'), icone: 'shield-checkmark-outline' },
        { route: '/admin/contact-messages', libelle: l('Messages de contact', 'Contact messages'), icone: 'mail-outline' },
        { route: '/profil', libelle: l('Mon profil', 'My profile'), icone: 'person-outline' },
        { route: '/messages', libelle: l('Messages', 'Messages'), icone: 'chatbubbles-outline' },
        { route: '/calls', libelle: l('Appels', 'Calls'), icone: 'call-outline' },
        { route: '/notifications', libelle: l('Notifications', 'Notifications'), icone: 'notifications-outline' },
      ],
    }],
  },
  {
    id: 'support',
    titre: l('Assistance', 'Support'),
    groupes: [{
      titre: l('Tickets', 'Tickets'),
      items: [
        { route: '/support/dashboard', libelle: l('Tableau de bord tickets', 'Ticket dashboard'), icone: 'grid-outline' },
        { route: '/profil', libelle: l('Mon profil', 'My profile'), icone: 'person-outline' },
        { route: '/messages', libelle: l('Messages', 'Messages'), icone: 'chatbubbles-outline' },
        { route: '/calls', libelle: l('Appels', 'Calls'), icone: 'call-outline' },
        { route: '/notifications', libelle: l('Notifications', 'Notifications'), icone: 'notifications-outline' },
      ],
    }],
  },
  {
    id: 'cooperative',
    titre: l('Ma coopérative', 'My cooperative'),
    groupes: [{
      titre: l('Collectif', 'Collective'),
      items: [
        { route: '/cooperative/dashboard', libelle: l('Vue globale coopérative', 'Cooperative overview'), icone: 'grid-outline' },
        { route: '/organization/members', libelle: l('Membres et adhésions', 'Members and memberships'), icone: 'people-outline' },
        { route: '/organization/invitations', libelle: l('Invitations', 'Invitations'), icone: 'person-add-outline' },
        { route: '/organization/farms', libelle: l('Exploitations rattachées', 'Linked farms'), icone: 'leaf-outline' },
        { route: '/organization/production-summary', libelle: l('Productions consolidées', 'Consolidated productions'), icone: 'stats-chart-outline' },
        { route: '/organization/profile', libelle: l('Profil et documents coopérative', 'Cooperative profile and documents'), icone: 'business-outline' },
        { route: '/organization/production-summary', libelle: l('Rapports V1', 'V1 reports'), icone: 'stats-chart-outline' },
        { route: '/profil', libelle: l('Mon profil', 'My profile'), icone: 'person-outline' },
        { route: '/messages', libelle: l('Messages', 'Messages'), icone: 'chatbubbles-outline' },
        { route: '/calls', libelle: l('Appels', 'Calls'), icone: 'call-outline' },
        { route: '/notifications', libelle: l('Notifications', 'Notifications'), icone: 'notifications-outline' },
      ],
    }],
  },
  {
    id: 'cooperative-member',
    titre: l('Mon espace membre', 'Member space'),
    groupes: [{
      titre: l('Mes activités', 'My activity'),
      items: [
        { route: '/cooperative-member/dashboard', libelle: l('Mon espace membre', 'Member space'), icone: 'grid-outline' },
        { route: '/farmer/farms', libelle: l('Mes exploitations', 'My farms'), icone: 'leaf-outline' },
        { route: '/farmer/plots', libelle: l('Mes parcelles', 'My plots'), icone: 'map-outline' },
        { route: '/farmer/productions', libelle: l('Mes récoltes déclarées', 'Declared harvests'), icone: 'stats-chart-outline' },
        { route: '/organization', libelle: l('Informations collectives et membres', 'Collective information and members'), icone: 'people-outline' },
        { route: '/profil', libelle: l('Mon profil', 'My profile'), icone: 'person-outline' },
        { route: '/messages', libelle: l('Messages', 'Messages'), icone: 'chatbubbles-outline' },
        { route: '/calls', libelle: l('Appels', 'Calls'), icone: 'call-outline' },
        { route: '/notifications', libelle: l('Notifications', 'Notifications'), icone: 'notifications-outline' },
      ],
    }],
  },
  {
    id: 'company',
    titre: l('Mon entreprise', 'My company'),
    groupes: [{
      titre: l('Opérations', 'Operations'),
      items: [
        { route: '/company/dashboard', libelle: l('Tableau de bord entreprise', 'Company dashboard'), icone: 'grid-outline' },
        { route: '/organization/farms', libelle: l('Multi-exploitations', 'Multi-farms'), icone: 'leaf-outline' },
        { route: '/organization/farms', libelle: l('Parcelles', 'Plots'), icone: 'map-outline' },
        { route: '/organization/production-summary', libelle: l('Campagnes et cultures', 'Campaigns and crops'), icone: 'leaf-outline' },
        { route: '/organization/production-summary', libelle: l('Productions et stocks V1', 'Productions and stocks V1'), icone: 'stats-chart-outline' },
        { route: '/organization/members', libelle: l('Collaborateurs autorisés', 'Authorized collaborators'), icone: 'people-outline' },
        { route: '/organization/production-summary', libelle: l('Rapports V1', 'V1 reports'), icone: 'stats-chart-outline' },
        { route: '/organization/profile', libelle: l('Mon profil', 'My profile'), icone: 'person-outline' },
        { route: '/messages', libelle: l('Messages', 'Messages'), icone: 'chatbubbles-outline' },
        { route: '/calls', libelle: l('Appels', 'Calls'), icone: 'call-outline' },
        { route: '/notifications', libelle: l('Notifications', 'Notifications'), icone: 'notifications-outline' },
      ],
    }],
  },
  {
    id: 'agronomist',
    titre: l('Espace agronome', 'Agronomist space'),
    groupes: [{
      titre: l('Suivi technique', 'Technical follow-up'),
      items: [
        { route: '/agronomist/dashboard', libelle: l('Tableau de bord agronome', 'Agronomist dashboard'), icone: 'grid-outline' },
        { route: '/farmer/farms', libelle: l('Exploitations autorisées', 'Authorized farms'), icone: 'leaf-outline' },
        { route: '/farmer/plots', libelle: l('Parcelles suivies', 'Monitored plots'), icone: 'map-outline' },
        { route: '/farmer/soil', libelle: l('Observations et sols V1', 'Observations and soils V1'), icone: 'flask-outline' },
        { route: '/farmer/soil', libelle: l('Diagnostics techniques', 'Technical diagnostics'), icone: 'shield-checkmark-outline' },
        { route: '/profil', libelle: l('Mon profil', 'My profile'), icone: 'person-outline' },
        { route: '/messages', libelle: l('Messages', 'Messages'), icone: 'chatbubbles-outline' },
        { route: '/calls', libelle: l('Appels', 'Calls'), icone: 'call-outline' },
        { route: '/notifications', libelle: l('Notifications', 'Notifications'), icone: 'notifications-outline' },
      ],
    }],
  },
];

/** Espace affiché : d'après l'écran courant (comme `resolveEspace` du Web), sinon d'après le rôle. */
export function espaceCourant(chemin: string, espaceDuRole: IdEspace): IdEspace {
  if (chemin.startsWith('/admin')) return espaceDuRole === 'super-admin' ? 'super-admin' : 'admin';
  if (chemin.startsWith('/farmer')) return 'farmer';
  if (chemin.startsWith('/cooperative-member')) return 'cooperative-member';
  if (chemin.startsWith('/company')) return 'company';
  if (chemin.startsWith('/agronomist')) return 'agronomist';
  if (chemin.startsWith('/support')) return 'support';
  if (chemin.startsWith('/super-admin')) return 'super-admin';
  const roleSpecific = espaceDuRole !== 'app' && espaceDuRole !== 'organization';
  if (chemin.startsWith('/organization')) return roleSpecific ? espaceDuRole : 'organization';
  if (
    chemin.startsWith('/app')
    || chemin.startsWith('/notifications')
    || chemin.startsWith('/messages')
    || chemin.startsWith('/calls')
    || chemin.startsWith('/profil')
    || chemin.startsWith('/verification')
  ) return roleSpecific ? espaceDuRole : espaceDuRole === 'organization' ? 'organization' : 'app';
  return espaceDuRole;
}

/** Espace d'une route d'atterrissage (barre du bas : « Espace » et « Menu »). */
export function espaceDeRoute(route: string): IdEspace {
  if (route.startsWith('/admin')) return 'admin';
  if (route.startsWith('/super-admin')) return 'super-admin';
  if (route.startsWith('/farmer')) return 'farmer';
  if (route.startsWith('/organization')) return 'organization';
  if (route.startsWith('/cooperative/dashboard')) return 'cooperative';
  if (route.startsWith('/cooperative-member')) return 'cooperative-member';
  if (route.startsWith('/company')) return 'company';
  if (route.startsWith('/agronomist')) return 'agronomist';
  if (route.startsWith('/support')) return 'support';
  if (route.startsWith('/messages') || route.startsWith('/calls')) return 'app';
  return 'app';
}

/**
 * Droits d'affichage des entrées Admin — MÊME table et même règle que le Web
 * (`ADMIN_NAV_PERMISSIONS` et `filtrerItemsAdmin` d'AppLayout.tsx) : une
 * entrée sans droit disparaît ; un parent sans droit mène à son premier enfant
 * autorisé. Les droits restent de toute façon vérifiés par le serveur.
 */
export const ADMIN_NAV_PERMISSIONS: Readonly<Record<string, readonly string[]>> = {
  '/admin': ['admin.dashboard'],
  '/admin/dashboard': ['admin.dashboard'],
  '/admin/users': ['admin.users'],
  '/admin/roles': ['admin.users'],
  '/admin/audit': ['admin.audit'],
  '/admin/operations': ['admin.users'],
  '/admin/notifications': ['admin.users'],
  '/admin/settings': ['admin.settings'],
  '/admin/jobs': ['admin.jobs'],
  '/admin/monitoring': ['admin.jobs'],
  '/admin/contact-messages': ['admin.contact'],
};

function filtrerItemsAdmin(items: LienEspaceMobile[], peut: (p: string) => boolean): LienEspaceMobile[] {
  const out: LienEspaceMobile[] = [];
  for (const item of items) {
    const parentOk = (ADMIN_NAV_PERMISSIONS[item.route] ?? ['admin.users']).every(peut);
    const enfants = item.enfants ? filtrerItemsAdmin(item.enfants, peut) : undefined;
    if (parentOk || (enfants && enfants.length > 0)) {
      out.push({ ...item, route: parentOk ? item.route : enfants![0].route, enfants: enfants && enfants.length > 0 ? enfants : undefined });
    }
  }
  return out;
}

/**
 * D8 (arbitrage du 2026-12-02) — entrées de communication affichées seulement
 * si le serveur les autorisera : un rôle sans `messages.read` / `calls.join`
 * (ex. INVESTOR, API_CLIENT, PUBLIC_USER) ne reçoit plus un lien menant à 403.
 * Même table que le Web (`apps/web/src/lib/space-nav.ts`).
 */
export const PERMISSIONS_COMMUNICATION: Readonly<Record<string, string>> = {
  '/messages': 'messages.read',
  '/calls': 'calls.join',
};

export function filtrerCommunication(
  groupes: EspaceMobile['groupes'],
  permissions: readonly string[],
): EspaceMobile['groupes'] {
  const autorise = (route: string) => {
    const requise = PERMISSIONS_COMMUNICATION[route];
    return !requise || permissions.includes('*') || permissions.includes(requise);
  };
  return groupes
    .map((groupe) => ({ ...groupe, items: groupe.items.filter((item) => autorise(item.route)) }))
    .filter((groupe) => groupe.items.length > 0);
}

/**
 * Menu affiché pour un utilisateur : l'espace, filtré selon ses droits.
 * - admin : règle du Web (aucun droit admin.* → menu complet, comme le Web) ;
 * - autres espaces : `autoriser(route)` éventuel (ex. espace producteur).
 */
export function menuPour(
  espace: EspaceMobile,
  permissions: readonly string[],
  autoriser?: (route: string) => boolean,
): EspaceMobile {
  // D8 — Messages / Appels seulement avec messages.read / calls.join (tous les espaces).
  let groupes = filtrerCommunication(espace.groupes, permissions);
  if (espace.id === 'admin') {
    const aDroitsAdmin = permissions.some((p) => p === '*' || p.startsWith('admin.'));
    if (aDroitsAdmin) {
      const peut = (p: string) => permissions.includes('*') || permissions.includes(p);
      const filtres = groupes.map((g) => ({ ...g, items: filtrerItemsAdmin(g.items, peut) })).filter((g) => g.items.length > 0);
      groupes = filtres.length > 0 ? filtres : groupes;
    }
  } else if (autoriser) {
    groupes = groupes
      .map((g) => ({
        ...g,
        items: g.items
          .filter((i) => autoriser(i.route))
          .map((i) => ({ ...i, enfants: i.enfants?.filter((e) => autoriser(e.route)) })),
      }))
      .filter((g) => g.items.length > 0);
  }
  // Action d'espace : seulement si le serveur l'autorisera (même règle que le Web, CTA_PERMISSIONS).
  const cta = espace.cta && (permissions.includes('*') || permissions.includes(espace.cta.permission)) ? espace.cta : undefined;
  return { ...espace, cta, groupes };
}

/** Toutes les routes d'un espace (entrées et sous-entrées). */
export const routesEspace = (espace: EspaceMobile): string[] =>
  espace.groupes.flatMap((g) => g.items.flatMap((i) => [i.route, ...(i.enfants ?? []).map((e) => e.route)]));

/**
 * Carte d'état du bas de la barre latérale — MÊME règle que `statusCard`
 * d'AppLayout.tsx (Web) : dossier incomplet → « Compléter mon profil » ;
 * sinon compte vérifié (lien profil) ou vérification à faire. Renvoie des clés
 * de traduction `ui.*` (traduites par le tiroir) et la route Mobile.
 */
export interface CarteEtat {
  titre: { cle: string; params?: Record<string, string | number> };
  description: { cle: string; params?: Record<string, string | number> };
  bouton: string;
  route: string;
  verifie: boolean;
}

export function carteEtat(
  user: { emailVerified?: boolean; phoneVerified?: boolean; organizations?: Array<{ name?: string }> } | null,
  completude: { criteria?: Array<{ done: boolean }> } | null | undefined,
  espace: IdEspace,
): CarteEtat | null {
  if (!user) return null;
  const total = completude?.criteria?.length ?? 0;
  const faits = completude?.criteria?.filter((c) => c.done).length ?? 0;
  const verifie = Boolean(user.emailVerified || user.phoneVerified);
  if (total > 0 && faits < total) {
    return {
      titre: { cle: 'ui.dossierComplete', params: { faits, total } },
      description: { cle: 'ui.completezVosInformationsVerifieesPourDebloquer' },
      bouton: 'ui.completerMonProfil',
      route: espace === 'farmer' ? '/farmer/profile' : EQUIVALENTS_WEB['/app/profile'],
      verifie: false,
    };
  }
  const nom = user.organizations?.[0]?.name;
  return {
    titre: { cle: verifie ? 'ui.compteVerifie' : 'ui.verificationDisponible' },
    description: verifie
      ? { cle: 'ui.orgDataTracedRealtime', ...(nom ? { params: { name: nom } } : {}) }
      : { cle: 'ui.validezVotreAdresseEMailOu' },
    bouton: verifie ? 'ui.monProfil' : 'ui.verifierMonCompte',
    route: verifie ? EQUIVALENTS_WEB['/app/profile'] : EQUIVALENTS_WEB['/app/verification'],
    verifie,
  };
}
