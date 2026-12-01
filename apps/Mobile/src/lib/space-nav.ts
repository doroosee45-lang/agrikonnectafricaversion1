/**
 * MIROIR MOBILE de la barre latérale Web (apps/web/src/lib/space-nav.ts) —
 * données PURES (testées sous Node : tests/space-nav-parity.test.mts).
 *
 * Chaque espace Web (admin, farmer, organization, app) a ici les MÊMES
 * entrées, avec la route Mobile équivalente. L'espace producteur garde aussi
 * son menu dédié (FarmerHeader), aligné par le même test.
 */

export type IdEspace = 'admin' | 'farmer' | 'organization' | 'app';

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
  '/app/notifications': '/notifications',
  '/organization/import': '/organization/member-import',
  '/organization/production': '/organization/production-summary',
};

const l = (fr: string, en: string): Libelle => ({ fr, en });

export const ESPACES_MOBILE: EspaceMobile[] = [
  {
    id: 'admin',
    titre: l('Administration', 'Administration'),
    cta: { libelle: l('Gérer les comptes', 'Manage accounts'), route: '/admin/users', permission: 'admin.users' },
    groupes: [
      {
        titre: l('Menu principal', 'Main menu'),
        items: [
          { route: '/admin/dashboard', libelle: l('Tableau de bord', 'Dashboard'), icone: 'grid-outline' },
          {
            route: '/admin/farms',
            libelle: l('Réseau agricole', 'Farming network'),
            icone: 'leaf-outline',
            enfants: [
              { route: '/admin/farms', libelle: l('Exploitations', 'Farms') },
              { route: '/admin/plots', libelle: l('Parcelles', 'Plots') },
              { route: '/admin/productions', libelle: l('Productions', 'Productions') },
              { route: '/admin/farmers', libelle: l('Agriculteurs', 'Farmers') },
              { route: '/admin/producers', libelle: l('Organisations', 'Organizations') },
              { route: '/admin/cooperatives', libelle: l('Coopératives', 'Cooperatives') },
              { route: '/admin/crops', libelle: l('Cultures', 'Crops') },
            ],
          },
        ],
      },
      {
        titre: l('Gouvernance et sécurité', 'Governance & security'),
        items: [
          {
            route: '/admin/users',
            libelle: l('Comptes et rôles', 'Accounts & roles'),
            icone: 'people-outline',
            enfants: [
              { route: '/admin/users', libelle: l('Tous les utilisateurs', 'All users') },
              { route: '/admin/roles', libelle: l('Matrice des rôles', 'Role matrix') },
              { route: '/admin/verifications', libelle: l('File de vérification', 'Verification queue') },
              { route: '/admin/reports', libelle: l('Signalements', 'Reports') },
            ],
          },
          {
            route: '/admin/security',
            libelle: l('Sécurité et audit', 'Security & audit'),
            icone: 'key-outline',
            enfants: [
              { route: '/admin/security', libelle: l('Politique de sécurité', 'Security policy') },
              { route: '/admin/audit', libelle: l('Journal d’audit', 'Audit log') },
              { route: '/admin/compliance', libelle: l('Conformité pays', 'Country compliance') },
            ],
          },
          { route: '/admin/notifications', libelle: l('Diffusions et alertes', 'Broadcasts & alerts'), icone: 'notifications-outline' },
          { route: '/admin/settings', libelle: l('Paramètres système', 'System settings'), icone: 'settings-outline' },
        ],
      },
    ],
  },
  {
    id: 'farmer',
    titre: l('Mon exploitation', 'My farm'),
    // « Nouvelle parcelle » est l'ACTION de l'espace sur le Web (bouton d'en-tête), pas une rubrique.
    cta: { libelle: l('Nouvelle parcelle', 'New plot'), route: '/farmer/plots/create', permission: 'plots.write' },
    groupes: [
      {
        titre: l('Menu principal', 'Main menu'),
        items: [
          { route: '/farmer', libelle: l('Tableau de bord', 'Dashboard'), icone: 'grid-outline' },
          {
            route: '/farmer/farms',
            libelle: l('Parcellaire et récoltes', 'Plots & harvests'),
            icone: 'leaf-outline',
            enfants: [
              { route: '/farmer/farms', libelle: l('Mes exploitations', 'My farms') },
              { route: '/farmer/plots', libelle: l('Mes parcelles', 'My plots') },
              { route: '/farmer/productions', libelle: l('Productions déclarées', 'Declared productions') },
              { route: '/farmer/soil', libelle: l('Analyses de sol', 'Soil analyses') },
            ],
          },
        ],
      },
      {
        titre: l('Compte et conformité', 'Account & compliance'),
        items: [
          { route: '/messages', libelle: l('Messages', 'Messages'), icone: 'chatbubbles-outline' },
          { route: '/farmer/profile', libelle: l('Mon profil', 'My profile'), icone: 'person-outline' },
          { route: '/farmer/public-profile', libelle: l('Fiche publique', 'Public profile'), icone: 'globe-outline' },
          { route: '/farmer/verification', libelle: l('Vérification KYC', 'KYC verification'), icone: 'shield-checkmark-outline' },
          { route: '/farmer/settings', libelle: l('Paramètres', 'Settings'), icone: 'settings-outline' },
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
          { route: '/notifications', libelle: l('Notifications', 'Notifications'), icone: 'notifications-outline' },
        ],
      },
    ],
  },
];

/** Espace affiché : d'après l'écran courant (comme `resolveEspace` du Web), sinon d'après le rôle. */
export function espaceCourant(chemin: string, espaceDuRole: IdEspace): IdEspace {
  if (chemin.startsWith('/admin')) return 'admin';
  if (chemin.startsWith('/farmer')) return 'farmer';
  if (chemin.startsWith('/organization')) return 'organization';
  if (chemin === '/espace' || chemin.startsWith('/verification')) return 'app';
  return espaceDuRole;
}

/** Espace d'une route d'atterrissage (barre du bas : « Espace » et « Menu »). */
export function espaceDeRoute(route: string): IdEspace {
  if (route.startsWith('/admin')) return 'admin';
  if (route.startsWith('/farmer')) return 'farmer';
  if (route.startsWith('/organization')) return 'organization';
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
 * Menu affiché pour un utilisateur : l'espace, filtré selon ses droits.
 * - admin : règle du Web (aucun droit admin.* → menu complet, comme le Web) ;
 * - autres espaces : `autoriser(route)` éventuel (ex. espace producteur).
 */
export function menuPour(
  espace: EspaceMobile,
  permissions: readonly string[],
  autoriser?: (route: string) => boolean,
): EspaceMobile {
  let groupes = espace.groupes;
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
