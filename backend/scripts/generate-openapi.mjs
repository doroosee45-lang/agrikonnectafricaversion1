/**
 * Générateur du contrat OpenAPI 3.0.3 (CDC §13.2).
 *
 * Le contrat est produit à partir du code, pas maintenu à la main : on lit les
 * montages de `src/routes/index.js`, puis chaque route de module pour extraire
 * la méthode, le chemin et la permission exigée. Le résultat est écrit dans
 * `src/docs/openapi.json` et servi par `GET /api/v1/docs/openapi.json`.
 *
 * Usage : node scripts/generate-openapi.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const indexPath = path.join(root, 'src/routes/index.js');

const indexSource = fs.readFileSync(indexPath, 'utf8');

/**
 * Extrait les montages : router.use('/prefix', moduleRoutes).
 * Gère les imports par défaut ET les exports nommés (`import X, { alias }`),
 * pour que les alias de routes soient documentés comme les autres.
 */
const mounts = [];
for (const match of indexSource.matchAll(
  /import\s+([^;]+?)\s+from\s+['"]\.\.\/modules\/([^'"]+)['"];/g,
)) {
  const [, clause, file] = match;
  const [mainPart, bracedPart] = clause.split('{');
  // Export par défaut : `import fooRoutes, { adminRouter as adminRoutes }`
  const main = mainPart.replace(/,/g, '').trim();
  if (main) mounts.push({ local: main, file, exportName: 'default' });
  if (bracedPart) {
    for (const part of bracedPart.replace(/}/g, '').split(',')) {
      const [original, alias] = part.trim().split(/\s+as\s+/);
      if (!original) continue;
      mounts.push({ local: (alias ?? original).trim(), file, exportName: original.trim() });
    }
  }
}
const mountMap = new Map(mounts.map((m) => [m.local, m]));

const mounted = [];
for (const match of indexSource.matchAll(/router\.use\(\s*['"]([^'"]+)['"]\s*,\s*(\w+)\s*\)/g)) {
  const [, prefix, local] = match;
  const entry = mountMap.get(local);
  if (entry) mounted.push({ prefix, file: entry.file, exportName: entry.exportName });
}

/*
 * Sous-routeurs locaux : un module peut monter un routeur défini dans un autre
 * fichier (`router.use('/settings', settingsRouter)` avec
 * `import { settingsRouter } from './admin.settings.routes.js'`). Sans ce
 * suivi, leurs routes échappent au contrat (M3 : paramètres et feature flags).
 * Une seule profondeur suffit : les montages sont de niveau 2 au maximum.
 */
for (let i = 0; i < mounted.length; i += 1) {
  const entry = mounted[i];
  const source = fs.readFileSync(path.join(root, 'src/modules', entry.file), 'utf8');
  for (const match of source.matchAll(/(\w+)\.use\(\s*['"]([^'"]+)['"]\s*,\s*(\w+)\s*\)/g)) {
    const [, , subPrefix, subName] = match;
    const importMatch = source.match(
      new RegExp(`import\\s*{[^}]*\\b${subName}\\b[^}]*}\\s*from\\s*['"]([^'"]+)['"]`),
    );
    if (!importMatch) continue;
    const resolved = path.posix
      .join(path.posix.dirname(entry.file), importMatch[1].replace(/^\.\//, ''))
      .replace(/\\/g, '/');
    mounted.push({
      prefix: `${entry.prefix === '/' ? '' : entry.prefix}${subPrefix}`,
      file: resolved,
      exportName: subName,
    });
  }
}

/**
 * Suffixes de chemins → tags métier. Les règles V2 à V5 ne correspondent plus à
 * aucune route montée (D2) : elles restent pour qu'un module réintroduit soit
 * immédiatement signalé par son étiquette de version, jamais confondu avec la V1.
 */
const TAG_RULES = [
  [/^\/auth/, 'V1 — Auth'],
  [/^\/me(\/|$)/, 'V1 — Profil'],
  [/^\/organizations/, 'V1 — Organisations'],
  [/^\/crops/, 'V1 — Référentiel cultures'],
  [/^\/countries/, 'V1 — Pays'],
  [/^\/farms/, 'V1 — Exploitations'],
  [/^\/plots/, 'V1 — Parcelles & sol'],
  [/^\/productions/, 'V1 — Productions'],
  [/^\/cooperatives/, 'V1 — Coopératives'],
  [/^\/media/, 'V1 — Médias'],
  [/^\/dashboard/, 'V1 — Tableau de bord'],
  [/^\/verifications/, 'V1 — Vérification'],
  [/^\/reports/, 'V1 — Signalements'],
  [/^\/admin/, 'V1 — Administration'],
  // Contrat du socle V1 consommé par les Blocs 2 (GeoAI/IoT/IA) et 3 (conformité, partenaires).
  [/^\/integration/, 'V1 — Contrat inter-blocs'],
  // R-13 (D2) : montés dans la V1 (routes/index.js) — étiquetés V1. Les appels
  // et leur webhook sont montés mais leur rattachement fonctionnel reste à arbitrer.
  [/^\/messaging/, 'V1 — Messagerie'],
  [/^\/notifications/, 'V1 — Notifications'],
  [/^\/calls/, 'V1 — Appels (classement à arbitrer)'],
  [/^\/webhooks\/livekit/, 'V1 — Appels (classement à arbitrer)'],
  [/^\/public\/lots/, 'V3 — Traçabilité (public)'],
  [/^\/public/, 'V1 — Public'],
  [/^\/listings/, 'V2 — Annonces'],
  [/^\/purchase-requests/, 'V2 — Demandes d\'achat'],
  [/^\/market/, 'V2 — Offres'],
  [/^\/orders/, 'V2 — Commandes'],
  [/^\/inventory/, 'V2 — Stocks'],
  [/^\/reviews/, 'V2 — Avis'],
  [/^\/transport/, 'V2 — Transport'],
  [/^\/billing/, 'V2 — Facturation'],
  [/^\/sync/, 'V3 — Synchronisation'],
  [/^\/ai/, 'V3 — IA assistée'],
  [/^\/weather/, 'V3 — Météo'],
  [/^\/prices/, 'V3 — Prix'],
  [/^\/lots/, 'V3 — Traçabilité'],
  [/^\/certifications/, 'V3 — Certifications'],
  [/^\/iot/, 'V3 — IoT'],
  [/^\/geodata/, 'V3 — Géodonnées'],
  [/^\/projects/, 'V4 — Projets'],
  [/^\/dataroom/, 'V4 — Data room'],
  [/^\/funding/, 'V4 — Financement'],
  [/^\/investors/, 'V4 — Investisseurs'],
  [/^\/precision/, 'V4 — Précision'],
  [/^\/invest/, 'V4 — Tableau de bord investisseur'],
  [/^\/tenders/, 'V5 — Appels d\'offres'],
  [/^\/exports/, 'V5 — Export'],
  [/^\/api-clients/, 'V5 — Clients API'],
  [/^\/data/, 'V5 — Produits de données'],
  [/^\/public-api/, 'V5 — API publique'],
];

const tagFor = (fullPath) => {
  const relative = fullPath.replace('/api/v1', '');
  for (const [rule, tag] of TAG_RULES) {
    if (rule.test(relative)) return tag;
  }
  return 'Autres';
};

const PUBLIC_PREFIXES = ['/api/v1/public', '/api/v1/countries', '/api/v1/public-api'];


/**
 * Détermine les routers d'un fichier et le nom exporté par défaut.
 * Un fichier peut exposer plusieurs routeurs (`router` + `adminRouter`) : sans
 * cette distinction, chaque montage héritait de toutes les routes du fichier et
 * le contrat annonçait des chemins qui n'existent pas.
 */
const parseRouters = (source) => {
  const names = [...source.matchAll(/(?:export\s+)?const\s+(\w+)\s*=\s*Router\s*\(/g)].map((match) => match[1]);
  const defaultMatch = source.match(/export\s+default\s+(\w+)\s*;?/);
  return { names, defaultName: defaultMatch ? defaultMatch[1] : 'router' };
};

/** Extrait les routes d'un routeur donné, en appariant les parenthèses (multi-lignes). */
const extractRoutes = (src, routerName = 'router') => {
  const routes = [];
  const pattern = new RegExp(`(?:^|[^\\w])${routerName}\\.(get|post|patch|put|delete)\\(`, 'g');
  for (const match of src.matchAll(pattern)) {
    const startParen = match.index + match[0].length - 1;
    let depth = 0;
    let end = -1;
    for (let i = startParen; i < src.length; i += 1) {
      if (src[i] === '(') depth += 1;
      else if (src[i] === ')') {
        depth -= 1;
        if (depth === 0) { end = i; break; }
      }
    }
    if (end === -1) continue;
    const args = src.slice(startParen + 1, end);
    const pathMatch = args.match(/^\s*['"]([^'"]*)['"]/);
    if (!pathMatch) continue;
    routes.push({ method: match[1], routePath: pathMatch[1], middle: args });
  }
  return routes;
};

const paths = {};

/**
 * R-13 (D2) : statut(s) de succès. Le gestionnaire écrit EN LIGNE dans la route
 * fait foi (`created(` → 201, `success(` → 200, les deux → 200 et 201 : création
 * ou réutilisation). Pour un contrôleur externe, la règle historique s'applique
 * (POST → 201, sinon 200) : limite connue, signalée dans la description.
 */
const statutsSucces = (method, middle) => {
  const ok = { $ref: '#/components/responses/Success' };
  const cree = /\bcreated\(/.test(middle);
  const succes = /\bsuccess\(/.test(middle);
  if (cree && succes) return { 200: ok, 201: ok };
  if (cree) return { 201: ok };
  if (succes) return { 200: ok };
  return method === 'post' ? { 201: ok } : { 200: ok };
};

for (const { prefix, file, exportName = 'default' } of mounted) {
  const source = fs.readFileSync(path.join(root, 'src/modules', file), 'utf8');
  const { names, defaultName } = parseRouters(source);
  const routerName = exportName === 'default' ? defaultName : exportName;
  if (!names.includes(routerName)) continue;
  // On limite l'analyse au corps du routeur concerné : les routes d'un autre
  // routeur du même fichier ne doivent pas être attribuées à ce montage.
  const startIndex = source.search(new RegExp(`(?:export\\s+)?const\\s+${routerName}\\s*=\\s*Router\\s*\\(`));
  const nextRouterIndex = names
    .map((name) => source.search(new RegExp(`(?:export\\s+)?const\\s+${name}\\s*=\\s*Router\\s*\\(`)))
    .filter((index) => index > startIndex)
    .sort((a, b) => a - b)[0];
  const body = source.slice(startIndex, nextRouterIndex ?? source.length);

  for (const route of extractRoutes(body, routerName)) {
    const { method, routePath, middle } = route;
    const mountPrefix = prefix === '/' ? '' : prefix;
    const fullPath =
      `/api/v1${mountPrefix}${routePath === '/' ? '' : routePath}`.replace(/\/{2,}/g, '/').replace(/\/$/, '') ||
      '/api/v1';

    // `requireSuperAdmin` sans `authorize(...)` : palier 2 (SUPER_ADMIN + MFA).
    const superAdmin = /requireSuperAdmin/.test(middle);
    const permission =
      middle.match(/authorize\(\s*['"]([^'"]+)['"]/)?.[1] ??
      (superAdmin ? 'SUPER_ADMIN (palier 2, MFA)' : null);
    const tenantScoped = /resolveTenant/.test(source);
    const isPublic = PUBLIC_PREFIXES.some((p) => fullPath.startsWith(p)) && !tenantScoped;

    const parameters = [];
    for (const param of fullPath.matchAll(/:(\w+)/g)) {
      parameters.push({ name: param[1], in: 'path', required: true, schema: { type: 'string' } });
    }

    if (/validate\([^)]*'query'\)/.test(middle)) {
      parameters.push({
        name: 'page',
        in: 'query',
        required: false,
        schema: { type: 'integer', minimum: 1, default: 1 },
        description: 'Pagination — voir aussi limit, sort, order',
      });
    }

/**
 * Notes sémantiques par route.
 *
 * Le générateur déduit méthode, chemin et permission du code, mais il ne peut
 * pas deviner la **sémantique d'un champ de réponse**. Ces notes complètent la
 * description générée ; elles sont vérifiées par `tests/openapiNotes.test.mjs`,
 * qui échoue si une note vise une route inexistante — sinon la documentation
 * dériverait en silence.
 */
const ROUTE_NOTES = {
  'get /api/v1/integration/events': [
    '**Outbox des événements de domaine du Bloc 1 (lecture seule, jeton de service).** '
    + 'Lecture par curseur exclusif : renvoyer `nextAfter` dans `after` au prochain appel ; '
    + 'ordre strict par `sequence`, livraison au moins une fois (le consommateur déduplique par `id`). '
    + 'Types : farm.created|updated|archived|visibility_changed, plot.created|updated|boundary_changed|archived, '
    + 'harvest.declared|updated|archived, membership.roles_changed. Aucune donnée personnelle dans `payload`.',
  ],
  'get /api/v1/integration/harvests/:id': [
    '**Récolte au contrat stable (`contractVersion`).** Le bloc `publication` pré-remplit une offre '
    + '(V2), un contrat à terme (V5) ou un lot certifié (V9) sans ressaisie, référencé par '
    + '`harvestId` + `lotCode`.',
  ],
  'post /api/v1/messaging/groups': [
    '**Création ou réutilisation (D3).** Un groupe OUVERT de même administrateur, de même '
    + 'nom et de même ENSEMBLE de membres est **réutilisé** : réponse **200**, `reused: true`. '
    + 'Sinon **201**, `reused: false`. **Création partielle (D2)** : `partial: true` et '
    + '`rejectedParticipantOrgIds` (identifiants envoyés par le client, normalisés) listent '
    + 'les participants non retenus, SANS motif. Aucun participant retenu : 403, rien écrit.',
  ],
  'post /api/v1/messaging/conversations': [
    '**Ouverture idempotente.** Si la conversation existe déjà entre les mêmes '
    + 'organisations, elle est **réutilisée** : réponse **200**. Une nouvelle conversation '
    + 'répond **201**.',
  ],
  'post /api/v1/admin/recoveries/:id/approvals': [
    '**Récupération contrôlée d\'un compte `RECOVERY_PENDING` (D1).** SUPER_ADMIN avec preuve '
    + 'MFA de session, et `mfaCode` vérifié à la requête. **Double approbation** par deux '
    + 'administrateurs distincts sur la même proposition : la première répond `etat: '
    + 'EN_ATTENTE_SECONDE_APPROBATION`, la seconde résout le dossier (`etat: RESOLU`). Toute répétition est '
    + 'refusée sans rien écrire. R-04 : un code TOTP n\'est accepté qu\'une fois (401 au rejeu).',
  ],
  'post /api/v1/auth/mfa/verify': [
    '**Anti-rejeu TOTP (R-04, D1).** Un code n\'est accepté qu\'**une seule fois**, toutes '
    + 'opérations confondues (connexion, vérification, désactivation, opérations '
    + 'privilégiées) : un code déjà consommé, ou d\'un pas antérieur au dernier consommé, '
    + 'répond 401 ; il faut attendre le code suivant. Un code de secours est à usage unique, '
    + 'y compris en cas de requêtes simultanées.',
  ],
  'patch /api/v1/admin/verifications/:id': [
    '**DÉPRÉCIÉE (audit K-7).** Conservée temporairement pour compatibilité ; ne pas '
    + 'l\'utiliser. Chemin de décision officiel (Web et Mobile) : '
    + '`POST /api/v1/admin/operations/verification/:id/moderate`, corps '
    + '`{ decision: approve|reject, reason }`. Les deux routes exigent `verifications.review` '
    + 'et appliquent les mêmes règles (demande PENDING, instruction par un tiers, motif de refus).',
  ],
};

/**
 * Audit K-7 — opérations dépréciées : `deprecated: true` dans le contrat (OpenAPI 3.0).
 * Une route dépréciée reste montée tant que sa suppression n'est pas autorisée.
 */
const ROUTES_DEPRECIEES = new Set([
  'patch /api/v1/admin/verifications/:id',
]);

      paths[fullPath] = paths[fullPath] ?? {};
    paths[fullPath][method] = {
      tags: [tagFor(fullPath)],
      summary: `${method.toUpperCase()} ${fullPath}`,
      description: [
        permission ? `Permission requise : \`${permission}\`.` : 'Aucune permission spécifique (route publique).',
        tenantScoped ? "Isolation tenant : filtre sur l'organisation active." : null,
        /idempotency\(/.test(middle) ? 'Requiert l\'en-tête `Idempotency-Key`.' : null,
        ...(ROUTE_NOTES[`${method} ${fullPath}`] ?? []),
      ].filter(Boolean).join(' '),
      ...(ROUTES_DEPRECIEES.has(`${method} ${fullPath}`) ? { deprecated: true } : {}),
      ...(parameters.length > 0 ? { parameters } : {}),
      ...(fullPath.startsWith('/api/v1/integration')
        ? { security: [{ serviceAuth: [] }] }
        : isPublic ? { security: [] } : { security: [{ bearerAuth: [] }] }),
      responses: {
        ...statutsSucces(method, middle),
        400: { $ref: '#/components/responses/ValidationError' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        404: { $ref: '#/components/responses/NotFound' },
        409: { $ref: '#/components/responses/Conflict' },
        413: { $ref: '#/components/responses/PayloadTooLarge' },
        422: { $ref: '#/components/responses/ValidationError' },
        429: { $ref: '#/components/responses/RateLimited' },
        503: { $ref: '#/components/responses/ServiceUnavailable' },
      },
      'x-permission': permission,
    };
  }
}

const spec = {
  openapi: '3.0.3',
  info: {
    title: 'AGRIKONNECT AFRICA — API V1',
    version: '1.0.0-V1',
    description:
      'Contrat du Backend V1 tel qu\'il est MONTÉ (routes/index.js), généré depuis le code ' +
      '(routes + permissions). Les opérations des versions V2 à V5, absentes du code monté, ne ' +
      'figurent pas ici : elles sont archivées, à titre historique et non disponibles, dans ' +
      '`docs/contrat-historique/OPENAPI_HORS_V1_HISTORIQUE.json`.\n\n' +
      'Toutes les réponses suivent l\'enveloppe du CDC A.5 : ' +
      '`{ success, message?, data, meta }` en succès, `{ success: false, message, errors[], requestId }` en erreur.',
    contact: { name: 'AGRIKONNECT AFRICA', url: 'https://agrikonnect.africa' },
  },
  servers: [{ url: 'https://api.agrikonnect.africa', description: 'Production' }, { url: 'http://localhost:4000', description: 'Développement' }],
  tags: [...new Set(Object.values(paths).flatMap((p) => Object.values(p).map((op) => op.tags[0])))].map((name) => ({ name })),
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'Supabase JWT' },
      apiKeyAuth: { type: 'apiKey', in: 'header', name: 'X-API-Key' },
      serviceAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'Jeton de service (INTEGRATION_SERVICE_TOKENS)' },
    },
    parameters: {
      OrganizationId: {
        name: 'X-Organization-Id',
        in: 'header',
        required: false,
        description: 'Organisation active. Le serveur vérifie l\'appartenance (404 sinon).',
        schema: { type: 'string' },
      },
      IdempotencyKey: {
        name: 'Idempotency-Key',
        in: 'header',
        required: true,
        description: 'Requis sur les créations sensibles (commandes, mouvements de stock, IA). Rejoue la réponse en cas de retry.',
        schema: { type: 'string', minLength: 8 },
      },
    },
    schemas: {
      SuccessEnvelope: {
        type: 'object',
        required: ['success', 'data'],
        properties: {
          success: { type: 'boolean', example: true },
          message: { type: 'string' },
          data: {},
          meta: {
            type: 'object',
            properties: {
              page: { type: 'integer' },
              limit: { type: 'integer' },
              total: { type: 'integer' },
              totalPages: { type: 'integer' },
            },
          },
        },
      },
      ErrorEnvelope: {
        type: 'object',
        required: ['success', 'code', 'message', 'requestId'],
        properties: {
          success: { type: 'boolean', example: false },
          /*
           * Code machine de l'erreur. Toujours présent, `null` si l'erreur n'en
           * porte pas. Le statut HTTP seul ne distingue pas deux causes de même
           * statut — 422 couvre aussi bien un champ manquant qu'un type de
           * fichier refusé — et comparer des messages écrits pour des humains
           * n'est pas un contrat.
           */
          code: {
            type: 'string',
            nullable: true,
            description:
              'Code machine stable : VALIDATION_ERROR, NOT_FOUND, CONFLICT, '
              + 'PAYLOAD_TOO_LARGE, TOO_MANY_REQUESTS, UNAUTHORIZED, FORBIDDEN, '
              + 'INTERNAL_ERROR…',
            example: 'VALIDATION_ERROR',
          },
          message: { type: 'string' },
          errors: {
            type: 'array',
            items: {
              type: 'object',
              properties: { field: { type: 'string', nullable: true }, code: { type: 'string' } },
            },
          },
          requestId: { type: 'string', format: 'uuid' },
        },
      },
    },
    responses: {
      Success: { description: 'Succès', content: { 'application/json': { schema: { $ref: '#/components/schemas/SuccessEnvelope' } } } },
      PayloadTooLarge: { description: 'Charge utile trop volumineuse, ou quota de stockage dépassé (413)', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorEnvelope' } } } },
      ValidationError: { description: 'Entrée invalide (400/422)', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorEnvelope' } } } },
      Unauthorized: { description: 'Authentification requise (401)', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorEnvelope' } } } },
      Forbidden: { description: 'Permission insuffisante (403)', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorEnvelope' } } } },
      NotFound: { description: 'Ressource introuvable ou hors tenant (404)', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorEnvelope' } } } },
      Conflict: { description: 'Conflit d\'état (409)', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorEnvelope' } } } },
      RateLimited: { description: 'Quota ou débit dépassé (429)', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorEnvelope' } } } },
      ServiceUnavailable: {
        description:
          'Indisponibilité temporaire de la base (503, D6). `code` : DB_LOCK_TIMEOUT, DB_DEADLOCK, '
          + 'DB_SERIALIZATION, DB_STATEMENT_TIMEOUT, DB_UNAVAILABLE, DB_POOL_EXHAUSTED, '
          + 'DB_TRANSACTION_TIMEOUT, DB_CONNECTION_LOST. L\'en-tête `Retry-After` n\'est posé que '
          + 'lorsqu\'un nouvel essai est sûr (jamais pour DB_CONNECTION_LOST : issue inconnue).',
        headers: { 'Retry-After': { schema: { type: 'integer' }, description: 'Secondes avant un nouvel essai (si présent)' } },
        content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorEnvelope' } } },
      },
    },
  },
  paths,
};

const outPath = path.join(root, 'src/docs/openapi.json');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, `${JSON.stringify(spec, null, 2)}\n`);

const opCount = Object.values(paths).reduce((acc, p) => acc + Object.keys(p).length, 0);
console.log(`OpenAPI généré : ${outPath}`);
console.log(`Chemins : ${Object.keys(paths).length} — Opérations : ${opCount} — Tags : ${spec.tags.length}`);
