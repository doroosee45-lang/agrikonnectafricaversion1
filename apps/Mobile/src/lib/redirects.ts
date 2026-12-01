/**
 * Parcours d authentification - destination initiale CENTRALISEE (CAA section 9).
 *
 * MIROIR DU MODULE WEB (apps/web/src/lib/redirects.ts) : meme logique, meme
 * ordre, memes priorites. SEULE LA TABLE DES DESTINATIONS change : elle cite
 * les ROUTES MOBILES REELLES (arborescence src/app), validees le 2026-11-05.
 * Aucune route n est inventee ici.
 *
 * Une seule fonction decide ou un utilisateur authentifie doit atterrir :
 *
 *   statut -> verification e-mail -> role (contexte actif) -> permission ->
 *   configuration initiale si identite manquante -> espace metier.
 *
 * Regles du cahier des charges :
 *  - jamais de redirection vers le site public apres authentification ;
 *  - le role vient de la source fiable (API : user.organizations[].roles),
 *    jamais d une valeur forgee par l application ;
 *  - MODERATOR n accede a /admin/dashboard que si la permission reelle
 *    admin.dashboard est accordee - aucune elevation de privileges ;
 *  - multi-roles / multi-organisations : le CONTEXTE ACTIF tranche
 *    (activeOrganizationId explicite ou priorite documentee) ;
 *  - un compte suspendu, sans role valide, ou de role inconnu n atterrit
 *    jamais dans un espace arbitraire : ecrans sures uniquement ;
 *  - aucune configuration facultative ne bloque l acces : seules des
 *    informations strictement obligatoires (identite) renvoient vers l ecran
 *    de configuration du role.
 *
 * NOTES DE PLATEFORME (mobile) :
 *  - TRANSPORTER, BUYER, SUPPLIER, INVESTOR : en V1, ni le Web ni le Backend
 *    n ont d espace transport, commandes, annonces ou investissement (aucune
 *    route /transport, /orders, /listings, /investment). Leur espace V1 est
 *    l espace membre ci-dessous ; aucun ecran sans API n est propose (V2).
 *  - espace membre (BUYER, SUPPLIER, TRANSPORTER, AGRONOMIST, LAB_PARTNER,
 *    INVESTOR, SUPPORT_AGENT, API_CLIENT, PUBLIC_USER) = /espace, tableau de
 *    bord (web : /app) ; le profil est un écran distinct, /profil (web :
 *    /app/profile). Audit des rôles 2026-11-26 : /profil servait aux deux.
 *  - ecran sur = /profil (web : /app/profile) ; espace d attente d un compte
 *    non actif = /verification (web : /app/verification).
 *  - le contexte actif est porte par activeOrganizationId (parametre ou
 *    stockage) ; sans stockage (React Native), le repli prioritaire s applique.
 */

export type CompletenessItem = { key: string; label?: string; done: boolean };

export type UserLike = {
  status?: string | null;
  email?: string | null;
  emailVerified?: boolean | null;
  firstName?: string | null;
  lastName?: string | null;
  organizations?: { id: string; roles?: string[] | null }[] | null;
};

export type RedirectInput = {
  user: UserLike | null;
  permissions?: string[] | null;
  /** Completeness optionnelle : jamais bloquante hors identite. */
  completeness?: CompletenessItem[] | null;
  /** Contexte actif explicite (organisation choisie). */
  activeOrganizationId?: string | null;
};

export type RedirectResult = { route: string; reason: string };

/** Ordre de priorite pour les comptes multi-roles (documente au rapport). */
const ROLE_PRIORITY: string[] = [
  'SUPER_ADMIN',
  'ADMIN',
  'MODERATOR',
  'COOPERATIVE_ADMIN',
  'AGRICULTURAL_COMPANY',
  'FARMER',
  'BUYER',
  'SUPPLIER',
  'TRANSPORTER',
  'AGRONOMIST',
  'LAB_PARTNER',
  'INVESTOR',
  'SUPPORT_AGENT',
  'COOPERATIVE_MEMBER',
  'API_CLIENT',
  'PUBLIC_USER',
];

/** Role -> espace metier MOBILE (routes reelles de src/app, 2026-11-05). */
const ESPACE_PAR_ROLE: Record<string, string> = {
  SUPER_ADMIN: '/super-admin/dashboard',
  ADMIN: '/admin/dashboard',
  MODERATOR: '/admin/dashboard',
  FARMER: '/farmer/dashboard',
  COOPERATIVE_ADMIN: '/cooperative/dashboard',
  COOPERATIVE_MEMBER: '/cooperative-member/dashboard',
  AGRICULTURAL_COMPANY: '/company/dashboard',
  // Espace membre : TABLEAU DE BORD dédié (web /app), distinct du profil (/profil).
  BUYER: '/espace',
  SUPPLIER: '/espace',
  TRANSPORTER: '/espace',
  AGRONOMIST: '/agronomist/dashboard',
  LAB_PARTNER: '/espace',
  INVESTOR: '/espace',
  SUPPORT_AGENT: '/support/dashboard',
  API_CLIENT: '/espace',
  PUBLIC_USER: '/espace',
};

/** Ecran de configuration initiale par role (ecrans de profil EXISTANTS). */
const CONFIG_PAR_ROLE: Record<string, string> = {
  FARMER: '/farmer/profile',
  COOPERATIVE_ADMIN: '/organization/profile',
  COOPERATIVE_MEMBER: '/organization/profile',
  AGRICULTURAL_COMPANY: '/organization/profile',
  
};

/** Ecrans sures (aucun espace metier arbitraire) - mobile : /profil. */
export const ECRAN_ATTENTE = '/verification';
export const ECRAN_SUR = '/profil';
export const ECRAN_CONNEXION = '/auth/login';

const CLE_CONTEXTE = 'agrikonnect.activeOrganizationId';
/**
 * Copie en MÉMOIRE du contexte actif : sur Android/iOS, `localStorage` n'existe
 * pas, le choix était perdu aussitôt (en-tête X-Organization-Id jamais envoyé).
 * La persistance native est assurée par services/organisationActive.ts.
 */
let contexteMemoire: string | null = null;

/** Lecture du contexte actif memorise (organisations multiples). */
export function getActiveOrganizationId(): string | null {
  try {
    return globalThis.localStorage?.getItem(CLE_CONTEXTE) ?? contexteMemoire;
  } catch {
    return contexteMemoire;
  }
}

/** Memorisation du contexte actif (appelee par les espaces multi-organisations). */
export function setActiveOrganizationId(id: string | null): void {
  contexteMemoire = id;
  try {
    if (id === null) globalThis.localStorage?.removeItem(CLE_CONTEXTE);
    else globalThis.localStorage?.setItem(CLE_CONTEXTE, id);
  } catch {
    /* stockage indisponible : la copie en mémoire suffit pour la session */
  }
}

/** Tous les roles de l utilisateur, toutes organisations confondues. */
export function getRoles(user: UserLike | null): string[] {
  const liste = new Set<string>();
  for (const org of user?.organizations ?? []) {
    for (const role of org.roles ?? []) liste.add(role);
  }
  return [...liste];
}

/**
 * Contexte actif : organisation retenue + ses roles.
 *
 * 1. activeOrganizationId explicite (parametre ou memorise) s il est valide ;
 * 2. sinon la premiere organisation selon la priorite de ses roles.
 */
export function resolveActiveContext(
  user: UserLike | null,
  activeOrganizationId?: string | null,
): { organizationId: string | null; roles: string[] } {
  const organisations = user?.organizations ?? [];
  if (organisations.length === 0) return { organizationId: null, roles: [] };

  const souhaite = activeOrganizationId ?? getActiveOrganizationId();
  const explicite = organisations.find((o) => o.id === souhaite);
  if (explicite) {
    return { organizationId: explicite.id, roles: [...(explicite.roles ?? [])] };
  }

  const rang = (roles: string[] | null | undefined): number => {
    let meilleur = Number.POSITIVE_INFINITY;
    for (const role of roles ?? []) {
      const i = ROLE_PRIORITY.indexOf(role);
      if (i !== -1 && i < meilleur) meilleur = i;
    }
    return meilleur;
  };

  const meilleure = [...organisations].sort((a, b) => rang(a.roles) - rang(b.roles))[0];
  return { organizationId: meilleure.id, roles: [...(meilleure.roles ?? [])] };
}

/** Destination du profil individuel (distincte du profil de l’organisation). */
export function getUserProfileRoute(roles: readonly string[]): string {
  // INVESTOR : /investment/* n'existe ni sur Mobile ni sur le Web (V2) → profil général,
  // au lieu d'un écran introuvable (audit de parité 2026-11-26).
  if (roles.includes('FARMER')) return '/farmer/profile';
  // Comme le Web (getProfileRoute) : coopératives et entreprises → profil de l'organisation.
  if (roles.some((role) => ['COOPERATIVE_ADMIN', 'COOPERATIVE_MEMBER', 'AGRICULTURAL_COMPANY'].includes(role))) {
    return '/organization/profile';
  }
  // Comme le Web (/app/profile) : tous les autres rôles ont le profil de l'espace
  // membre. Les métiers professionnels y trouvent l'accès à leur profil professionnel.
  return '/profil';
}

/** Le rôle a-t-il un profil professionnel complémentaire (écran /professional/profile) ? */
export const aProfilProfessionnel = (roles: readonly string[]) =>
  roles.some((role) => ROLES_PROFIL_PROFESSIONNEL.includes(role));

/** Tableau de bord de l'espace membre (miroir de /app sur le Web). */
export const ESPACE_MEMBRE = '/espace';

/**
 * Espace métier du rôle (bouton « Espace » de la barre du bas) : la MÊME table
 * que l'atterrissage, jamais déduite des permissions d'écriture (un producteur
 * a `organizations.write` sur son organisation individuelle : il n'est pas pour
 * autant dans l'espace coopérative).
 *
 * Rôle sans espace métier (VERIFIER, COUNTRY_ADMIN, DATA_STEWARD, rôles
 * académiques, admin sans `admin.dashboard`) : il ATTERRIT sur son profil
 * (écran sûr, comme le Web /app/profile), mais son ESPACE reste l'espace membre,
 * dont la barre latérale Web commence par le tableau de bord /app. « Espace »
 * menait à /profil : Espace et Profil ouvraient alors le même écran.
 */
export function getEspaceRoute(roles: readonly string[], permissions: readonly string[] = []): string {
  const rangs = roles.map((r) => ROLE_PRIORITY.indexOf(r)).filter((i) => i !== -1).sort((a, b) => a - b);
  if (rangs.length === 0) return ESPACE_MEMBRE;
  const destination = ESPACE_PAR_ROLE[ROLE_PRIORITY[rangs[0]]];
  if (!destination) return ESPACE_MEMBRE;
  if (
    ['/admin/dashboard', '/super-admin/dashboard'].includes(destination) &&
    !permissions.includes('admin.dashboard') &&
    !permissions.includes('*')
  ) return ESPACE_MEMBRE;
  return destination;
}

const ROLES_PROFIL_PROFESSIONNEL: readonly string[] = [
  'AGRONOMIST',
  'LAB_PARTNER',
  'BUYER',
  'SUPPLIER',
  'TRANSPORTER',
  'COOPERATIVE_ADMIN',
  'COOPERATIVE_MEMBER',
  'AGRICULTURAL_COMPANY',
];

/** Paramètres personnels; la configuration plateforme exige sa permission dédiée. */
export function getUserSettingsRoute(roles: readonly string[], permissions: readonly string[] = []): string {
  if (roles.some((role) => ['SUPER_ADMIN', 'ADMIN'].includes(role)) && permissions.includes('admin.settings')) {
    return '/admin/settings';
  }
  if (roles.includes('FARMER')) return '/farmer/settings';
  if (roles.some((role) => ['AGRONOMIST', 'LAB_PARTNER', 'BUYER', 'SUPPLIER', 'TRANSPORTER'].includes(role))) {
    return '/professional/settings';
  }
  return '/settings';
}

/**
 * Decision unique de destination initiale.
 *
 * Ordre (CAA section 9) :
 * statut -> verification e-mail -> role du contexte actif -> permission ->
 * configuration initiale si identite manquante -> espace metier.
 */
export function getUserInitialRoute(input: RedirectInput): RedirectResult {
  const user = input.user;
  if (!user) return { route: ECRAN_CONNEXION, reason: 'aucun utilisateur' };

  if (user.status && user.status !== 'ACTIVE') {
    return { route: ECRAN_ATTENTE, reason: `compte ${user.status} - espace d attente` };
  }

  if (user.email && user.emailVerified === false) {
    return {
      route: '/auth/verify-email?email=' + encodeURIComponent(user.email),
      reason: 'adresse e-mail non verifiee - parcours de verification',
    };
  }

  const contexte = resolveActiveContext(user, input.activeOrganizationId);
  const roles = contexte.roles.length > 0 ? contexte.roles : getRoles(user);
  if (roles.length === 0) {
    return { route: ECRAN_SUR, reason: 'aucun role valide - ecran sur' };
  }

  const rangs = roles
    .map((r) => ROLE_PRIORITY.indexOf(r))
    .filter((i) => i !== -1)
    .sort((a, b) => a - b);
  if (rangs.length === 0) {
    return { route: ECRAN_SUR, reason: 'role(s) inconnu(s) - ecran sur' };
  }
  const role = ROLE_PRIORITY[rangs[0]];
  const destination = ESPACE_PAR_ROLE[role];
  if (!destination) return { route: ECRAN_SUR, reason: `role ${role} sans espace - ecran sur` };

  if (['/admin/dashboard', '/super-admin/dashboard'].includes(destination)) {
    const permissions = input.permissions ?? [];
    if (!permissions.includes('admin.dashboard')) {
      return {
        route: ECRAN_SUR,
        reason: `role ${role} sans permission admin.dashboard - aucun acces admin`,
      };
    }
  }

  const identiteComplete = Boolean(user.firstName && user.lastName);
  if (!identiteComplete) {
    return {
      route: CONFIG_PAR_ROLE[role] ?? ECRAN_SUR,
      reason: 'identite obligatoire manquante - configuration initiale',
    };
  }

  return { route: destination, reason: `espace ${role}` };
}
