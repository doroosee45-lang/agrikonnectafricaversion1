# Audit de parité des rôles, espaces, tableaux de bord, profils et menus — Web ↔ Mobile (V1)

Date : 2026-11-26 · Branche : `feature/push-fcm` (base `0676118`, rien de committé) · Référence fonctionnelle : le Web.

> **Seconde passe (Partie 2, en fin de document)** : audit approfondi rôle par rôle ; elle corrige plusieurs conclusions de la première passe (voir §P2-0) et fait foi en cas de désaccord.
>
> Ce document a été écrit en deux temps : la **matrice avant corrections** (§3) a été établie à partir du code, avant toute modification ; l'état **après corrections** est au §6.

## 1. Sources inspectées

- **Rôles et permissions** : enum `Role` (Prisma) et `backend/src/shared/permissions.js`, avec l'ensemble des permissions calculé pour chacun des 25 rôles (§2).
- **API réellement montées** : `backend/src/routes/index.js`. Aucune route `/orders`, `/listings`, `/transport`, `/investment`, `/lots`.
- **Web** :
  - routes : `apps/web/src/App.tsx` ;
  - atterrissage : `lib/redirects.ts` ;
  - barre latérale : `lib/space-nav.ts` et `components/layout/AppLayout.tsx` ;
  - tableaux de bord : `pages/*/index.tsx` et `pages/app/Dashboard.tsx`.
- **Mobile** :
  - écrans : arborescence `apps/Mobile/src/app` ;
  - routage : `lib/redirects.ts` et `lib/space-nav.ts` ;
  - navigation : `components/app/RolePersistentNav.tsx` (barre du bas), `MenuEspace.tsx`, `AppHeader.tsx` et `components/farmer/FarmerHeader.tsx`.
- **Liens morts** : analyse de chaque `to`, `href` et `navigate` du Web, comparés aux routes de `App.tsx` ; analyse de chaque `router.push` et `route:` du Mobile, comparés aux écrans existants.

## 2. Ce que le système définit réellement

**Espaces V1 du Web** : `admin`, `farmer`, `organization` et `app`. Il n'existe **aucun** espace Transporteur, Acheteur, Fournisseur, Investisseur ou Académique, ni sur le Web, ni dans le Backend V1 :

- les permissions `transport.*`, `orders.*` et `listings.*` sont déclarées dans `permissions.js` ;
- mais aucun module ni aucune route ne les sert.

L'espace `app` du Web est l'**espace membre** des rôles sans espace métier. Il distingue :

| Entrée de la barre latérale | Route | Nature |
|---|---|---|
| Tableau de bord | `/app` | **Tableau de bord** (conversations, notifications, vérifications, complétude) |
| Mon profil | `/app/profile` | **Profil** (identité, informations personnelles modifiables, permissions, sécurité) |
| Messages | `/app/messages` | Messagerie |
| Notifications | `/app/notifications` | Notifications |

S'y ajoute `/app/verification` (mes vérifications), lié depuis la barre latérale (carte d'état) et depuis le tableau de bord.

**Permissions effectives par rôle** (extrait des domaines V1) :

| Rôle | Permissions métier V1 notables |
|---|---|
| SUPER_ADMIN, ADMIN | toutes les permissions `admin.*`, réseau agricole en lecture, coopératives |
| MODERATOR | `admin.dashboard`, modération, lecture du réseau agricole |
| FARMER, AGRICULTURAL_COMPANY | exploitations, parcelles, productions, sol (lecture et écriture) ; `organizations.write` |
| COOPERATIVE_ADMIN | idem, plus `cooperatives.write` et `cooperatives.members` |
| COOPERATIVE_MEMBER, SUPPORT_AGENT | exploitations, parcelles, productions, sol ; **pas** `organizations.write` |
| BUYER, SUPPLIER | `listings.*`, `orders.*`, `transport.*` (**V2, sans API**), messagerie, appels |
| TRANSPORTER | `transport.*`, `orders.read` (**V2, sans API**), messagerie, appels |
| AGRONOMIST, LAB_PARTNER | messagerie, appels (+ `soil.recommend` pour AGRONOMIST) |
| INVESTOR, VERIFIER | `projects.*` (**V2, sans API**) |
| API_CLIENT, PUBLIC_USER, COUNTRY_ADMIN, DATA_STEWARD, rôles académiques | aucune permission métier V1 (lecture publique uniquement) |

**Conclusion structurante** : pour TRANSPORTER, BUYER, SUPPLIER, INVESTOR et les rôles académiques, le **véritable espace V1 est l'espace membre** (`/app`). Il a un tableau de bord dédié, distinct du profil. Créer un espace Transporteur ou Acheteur sur Mobile reviendrait à créer des écrans sans API, donc de **fausses fonctionnalités** (interdit). Ces espaces métier relèvent de la V2.

## 3. Matrice AVANT corrections

### 3.1 Synthèse par rôle

| Rôle | Atterrissage Web | Atterrissage Mobile | Tableau de bord Mobile | Profil Mobile | Bouton « Espace » (barre du bas) | Écart |
|---|---|---|---|---|---|---|
| SUPER_ADMIN, ADMIN | `/admin/dashboard` | `/admin/dashboard` | dédié | `/profil` | `/admin` | ✔ (liens V2 morts : §3.3) |
| MODERATOR (avec `admin.dashboard`) | `/admin/dashboard` | `/admin/dashboard` | dédié | `/profil` | `/admin` | ✔ |
| FARMER | `/farmer` | `/farmer` | dédié | `/farmer/profile` | **`/organization`** | **BROKEN** : hors de `/farmer`, « Espace » et « Menu » ouvrent l'espace coopérative (FARMER a `organizations.write`) ; « Profil » → `/profil` au lieu de `/farmer/profile` |
| COOPERATIVE_ADMIN, AGRICULTURAL_COMPANY | `/organization` | `/organization` | dédié | `/organization/profile` | `/organization` | ✔ (« Profil » du bas → `/profil`) |
| COOPERATIVE_MEMBER | `/organization` | `/organization` | dédié | `/organization/profile` | **`/profil`** | **BROKEN** : « Espace » et « Menu » ne mènent pas à son espace (pas de `organizations.write`) |
| BUYER, SUPPLIER, TRANSPORTER, AGRONOMIST, LAB_PARTNER | `/app` (tableau de bord) | **`/profil`** | **aucun** : `/profil` sert à la fois de tableau de bord et de profil | `/professional/profile` (Mobile seul) ; `/app/profile` sur le Web | `/profil` | **PARTIAL** : espace, tableau de bord et profil confondus |
| INVESTOR, API_CLIENT, PUBLIC_USER, SUPPORT_AGENT | `/app` | **`/profil`** | aucun | `/profil` **sans formulaire** : identité non modifiable sur Mobile | `/profil` | **PARTIAL** : confusion, et profil non modifiable |
| VERIFIER, COUNTRY_ADMIN, DATA_STEWARD, STUDENT, PROFESSOR, RESEARCHER, UNIVERSITY_ADMIN, LIBRARIAN, ACADEMIA_ADMIN | `/app/profile` (écran sûr, rôle sans espace) | `/profil` | — | `/profil` sans formulaire | `/profil` | PARTIAL : profil non modifiable |
| Compte suspendu | `/app/verification` | `/profil` | — | — | — | PARTIAL : aucun écran « Mes vérifications » sur Mobile |

### 3.2 Détail des éléments, rôles de l'espace membre (BUYER, TRANSPORTER…)

| Élément | Web | Mobile | Conforme ? | Correction requise |
|---|---|---|---|---|
| Atterrissage | `/app`, tableau de bord | `/profil`, profil | Non | Atterrir sur un vrai tableau de bord |
| Espace principal | Espace membre (4 entrées) | Menu « Mon espace » (3 entrées, tableau de bord = profil) | Non | Mêmes 4 entrées, tableau de bord distinct |
| Tableau de bord | conversations, notifications, vérifications, complétude, conversations récentes ; **plus** une tuile Commandes vers `/orders` (API absente) et des liens morts `/app/orders` et `/app/verifications` | carte d'activité intégrée au profil | Partiel | Écran de tableau de bord dédié ; Web : retirer la tuile Commandes V2 et corriger les liens morts |
| Barre latérale / menu | bouton ☰ en haut à gauche, tiroir à gauche | « Menu » dans la barre du bas, feuille par le bas | Partiel | Même bouton ☰ en haut à gauche et même tiroir à gauche |
| Profil | `/app/profile` : formulaire d'informations personnelles | `/profil` : lecture seule | Non | Formulaire sur `/profil` (avec la file hors ligne) |
| Paramètres | aucun dans l'espace `app` (préférences de notification) | `/professional/settings` ou `/settings` | Mobile en plus | Conservé (écrans réels) |
| Vérifications | `/app/verification` | absent | Non | Écran « Mes vérifications » |
| Fonctions métier (commandes, transport, annonces) | absentes (V2) | absentes | Conforme (V1) | Aucune : pas de faux accès |

### 3.3 Liens morts constatés (Web)

Sur 38 liens internes sans route, **36** sont de vrais liens morts. Les 2 autres sont des faux positifs de l'analyse (`/` et `/#services`).

| Espace | Lien mort | Emplacement |
|---|---|---|
| Producteur | `/farmer/harvests/new`, `/farmer/alerts`, `/farmer/lots`, `/farmer/documents`, `/farmer/onboarding` | `pages/farmer/index.tsx` |
| Organisation | `/organization/collection` (×5), `/organization/group-sales` (×3), `/organization/governance` | `pages/organization/index.tsx`, `Overview.tsx` |
| Espace membre | `/app/orders`, `/app/verifications` (×2 ; la route est `/app/verification`) | `pages/app/Dashboard.tsx` |
| Admin | `/admin/marketplace`, `/admin/jobs` | `pages/admin/Dashboard.tsx` |
| Admin (index `/admin`) | 18 modules sans route : investors, partners, lots, marketplace, orders, prices, projects, devices, moderation, messages, api-clients, ai-usage, data-products, rules, agronomic-ranges, jobs, operations, sync | `pages/admin/Admin.tsx` |
| Profil | `/investment/profile` (INVESTOR) | `lib/redirects.ts` (`getProfileRoute`) |
| Site public | `/public/map`, `/public/data`, `/public/lots/demo`, `/public/projects`, `/market`, `/investment`, `/insights`, `/ai/assistant` | Header, Footer, `Home.tsx`, `lib/platform.ts` — **hors périmètre** des espaces ; `Home.tsx` est en cours de modification par un autre contributeur |

**Mobile** : 0 lien mort. En revanche, le tableau de bord Admin Mobile ouvre `/admin/marketplace` et `/admin/orders`. Ces écrans existent, mais ils appellent `/listings` et `/orders`, qui n'existent pas dans le Backend V1 : ils affichent une erreur (**BROKEN**).

### 3.4 Position du menu (barre latérale)

| | Web, tous espaces | Mobile, Producteur | Mobile, autres espaces |
|---|---|---|---|
| Bouton | ☰ **en haut à gauche**, toujours | ☰ **à droite**, au milieu de 4 icônes | « Menu » dans la barre du **bas** |
| Panneau | colonne à gauche (ordinateur) ; tiroir glissant depuis la gauche (mobile, tablette) | tiroir à gauche, **sans glissement** (fondu) | feuille montant par le bas |
| Contenu | `space-nav.ts` | liste codée à part : sans « Nouvelle parcelle », sans sous-entrées, avec un groupe vide « Commerce et projets » filtré | `space-nav.ts` (miroir Mobile) |

Écart : la navigation n'est pas au même endroit selon l'espace sur Mobile, ni au même endroit que sur le Web. Le Producteur a deux menus différents (en-tête et barre du bas).

### 3.5 Tableaux de bord : données

| Espace | Web | Mobile | Écart |
|---|---|---|---|
| Admin | `adminApi` (indicateurs plateforme) | identique | Liens V2 (marketplace, commandes) sur les deux |
| Producteur | `/dashboard`, `/me`, exploitations, parcelles, productions ; lots (V2) | identique (passage précédent), lots exclus | Liens morts côté Web |
| Organisation | `organizationApi.list`, `cooperativeApi.*` | identique (passage précédent) | Liens morts côté Web |
| Espace membre | `/dashboard`, conversations, notifications, vérifications ; `orderApi` (**404**) | intégré au profil | Écran dédié manquant ; tuile Commandes Web sans API |

### 3.6 Écarts découverts pendant les corrections (ajoutés à la matrice)

| Rôle | Écart | Comment il a été trouvé |
|---|---|---|
| SUPERADMIN | Le tableau de bord Admin Web lit aussi la file de vérification, les exploitations récentes et l'export CSV ; le Mobile ne les lit pas | Test de parité des appels API étendu au tableau de bord Admin |
| COOPERATIVE_ADMIN | « Agrégats consolidés » : le Web présente la consolidation coopérative (consentements, surfaces, volumes par culture) ; le Mobile ne présente que les compteurs du compte | Comparaison des appels API de chaque page de barre latérale |
| Espace membre (Web) | L'espace s'intitule « Mon profil » : le fil d'Ariane affiche « Mon profil / Tableau de bord » (même confusion espace/profil côté Web) | Capture d'écran Web |
| Tous (Mobile) | Ajouter le ☰ tronquait le titre des en-têtes (« Mon es… ») et faisait sortir une icône de l'écran sur les écrans avec bouton d'action | Captures d'écran Mobile |
| Espace membre (Web) | Libellé affiché en clé brute (`ui.completudeDuDossier`), introduit par ma propre correction puis corrigé | Capture d'écran Web, puis test des clés de traduction |

## 4. Règles retenues (déduites du code, du Backend et des permissions)

1. **Espace** : l'environnement fonctionnel du rôle, défini par la table rôle → espace (identique Web et Mobile). Les espaces V1 sont Administration, Producteur, Organisation et l'espace membre.
2. **Tableau de bord** : la première entrée de chaque espace (`/admin/dashboard`, `/farmer`, `/organization`, `/espace`). Il n'est jamais remplacé par le profil.
3. **Profil** : une destination distincte, accessible par le menu, l'en-tête et la barre du bas :
   - Producteur : `/farmer/profile` ;
   - Organisation : `/organization/profile` ;
   - espace membre : `/profil`, plus `/professional/profile` pour les métiers professionnels.
4. **TRANSPORTER, BUYER, SUPPLIER, INVESTOR** : pas d'espace métier dédié en V1 (ni page Web, ni API Backend). Leur espace est l'espace membre, avec un vrai tableau de bord. Aucun écran Transport, Commandes ou Annonces n'est créé : ce serait une fausse fonctionnalité.
5. **Menu** : le bouton ☰ est toujours en haut à gauche et le tiroir glisse depuis la gauche. Ses entrées, son ordre et ses règles de droits sont ceux de la barre latérale Web (`space-nav`).

## 5. Corrections effectuées

| # | Rôle(s) | Fichier(s) | Anomalie initiale | Correction | Impact | Preuve |
|---|---|---|---|---|---|---|
| C1 | BUYER, SUPPLIER, TRANSPORTER, AGRONOMIST, LAB_PARTNER, INVESTOR, SUPPORT_AGENT, API_CLIENT, PUBLIC_USER | `Mobile/src/app/espace.tsx` (nouveau), `lib/redirects.ts`, `lib/space-nav.ts` | Atterrissage sur le profil ; pas de tableau de bord | Écran **tableau de bord** `/espace` (miroir de `/app`) : conversations, notifications, surface et dossiers, complétude, conversations actives, raccourcis | Chaque rôle a un tableau de bord distinct de son profil | T-ESP, T-DASH, captures |
| C2 | idem | `Mobile/src/app/profil.tsx` | Profil en lecture seule, sur la coque du site public | **Profil** (miroir de `/app/profile`) : formulaire d'informations personnelles (`PATCH /me`, file hors ligne avec garde de conflit), permissions, organisations, accès au profil professionnel et aux paramètres | INVESTOR, PUBLIC_USER, API_CLIENT… peuvent modifier leur identité sur Mobile | T-DASH, capture |
| C3 | tous (espace membre), compte non actif | `Mobile/src/app/verification.tsx` (nouveau), `redirects.ts` | Pas d'écran « Mes vérifications » ; compte suspendu dirigé vers `/profil` | Écran `/verification` (miroir de `/app/verification`) ; espace d'attente = `/verification`, comme le Web | Exception de parité supprimée | T-ROLE (plus d'exception) |
| C4 | FARMER | `Mobile/src/components/app/RolePersistentNav.tsx`, `redirects.ts` (`getEspaceRoute`) | Hors de `/farmer`, « Espace » et « Menu » ouvraient l'**espace coopérative** (déduit de `organizations.write`) ; « Profil » → `/profil` | « Espace » et « Profil » dérivés du **rôle** (même table que l'atterrissage) | Le producteur reste dans son espace | T-ESP (permissions réelles du Backend) |
| C5 | COOPERATIVE_MEMBER | idem | « Espace » → `/profil` (pas de `organizations.write`) | idem | Le membre retrouve l'espace organisation | T-ESP |
| C6 | FARMER | `Mobile/src/components/farmer/FarmerHeader.tsx`, `components/app/MenuEspace.tsx` | ☰ à droite au milieu des icônes ; tiroir en fondu ; liste codée à part (sans « Nouvelle parcelle » ni sous-entrées) | ☰ **en haut à gauche** ; tiroir partagé **glissant depuis la gauche** (300 px, comme le Web) ; contenu = miroir de la barre latérale Web, filtré par les droits producteur | Menu identique au Web, même emplacement | T-ESP (ordre, position), captures |
| C7 | tous les espaces | `Mobile/src/components/app/AppHeader.tsx`, `RolePersistentNav.tsx` | Menu accessible seulement depuis « Menu » en bas (feuille montant du bas) | ☰ en haut à gauche dans tous les en-têtes ; « Menu » du bas ouvre le même tiroir ; titre sur sa propre ligne ; bouton d'action à droite du titre | Même navigation dans tous les espaces | T-ESP, captures |
| C8 | MODERATOR, ADMIN partiel | `Mobile/src/lib/space-nav.ts` (`menuPour`) | Menu Admin Mobile non filtré par les droits (le Web filtre) | Même table `ADMIN_NAV_PERMISSIONS` et même règle que le Web | Un modérateur ne voit que le tableau de bord, comme sur le Web | T-ESP |
| C9 | INVESTOR | `Web/src/lib/redirects.ts`, `Mobile/src/lib/redirects.ts` | Profil → `/investment/profile` (page inexistante, Web et Mobile) | Profil de l'espace membre | Plus de lien mort | T-WEB, T-DEST |
| C10 | Espace membre (Web) | `Web/src/pages/app/Dashboard.tsx`, `lib/space-nav.ts` | Tuile Commandes vers `/orders` (API absente) et lien `/app/orders` ; liens `/app/verifications` ; espace intitulé « Mon profil » | Tuile Commandes remplacée par la complétude ; liens corrigés vers `/app/verification` ; titre « Mon espace » | Plus de faux accès V2, plus de confusion espace/profil | T-WEB, capture |
| C11 | FARMER (Web) | `Web/src/pages/farmer/index.tsx` | 5 liens morts (`harvests/new`, `alerts`, `lots`, `documents`, `onboarding`) | Vers les pages V1 réelles (`productions`, `public-profile`, `profile`) ou lien retiré (alertes, lots : pas de page) | Contenu du tableau de bord inchangé | T-WEB |
| C12 | Organisation (Web) | `Web/src/pages/organization/index.tsx`, `Overview.tsx` | 9 liens morts (`collection`, `group-sales`, `governance`) | Vers `/organization/production` et `/organization/profile` ; ventes groupées sans page → lien retiré | — | T-WEB |
| C13 | SUPERADMIN (Web) | `Web/src/pages/admin/Dashboard.tsx`, `Admin.tsx` | Liens `/admin/marketplace` et `/admin/jobs` ; 18 modules V2 sans page sur `/admin` | Liens retirés ; index limité aux 19 modules réels (ordre conservé) | Plus de page 404 ; rien d'autre ne change | T-WEB, capture |
| C14 | SUPERADMIN (Mobile) | `Mobile/src/app/admin/dashboard.tsx` | Tuiles vers les écrans V2 `/admin/marketplace` et `/admin/orders` (API absentes → erreur) ; 3 sources Web absentes | Liens V2 retirés ; **ajout** en fin d'écran : file de vérification, exploitations récentes, export CSV (partage natif). Blocs existants inchangés | Parité avec le tableau de bord Web | T-DASH, T-ESP, capture |
| C15 | COOPERATIVE_ADMIN | `Mobile/src/app/organization/overview.tsx` | Consolidation coopérative absente | Ajout de la consolidation (`cooperativeApi.current` / `overview`) au-dessus du contenu existant | Parité avec le Web | Comparaison des appels API |

## 6. Matrice APRÈS corrections

| Rôle | Atterrissage | Espace / menu | Tableau de bord | Profil | Paramètres | Données / API | Statut |
|---|---|---|---|---|---|---|---|
| SUPER_ADMIN, ADMIN | `/admin/dashboard` = Web | Administration, menu identique et filtré comme le Web | Parité Web, plus 3 sources ajoutées | `/profil` = `/app/profile` | `/admin/settings` (avec `admin.settings`) | Mêmes appels que le Web | COMPLIANT — AUTOMATED + vérifié visuellement (rendu web) · UNVERIFIED — DEVICE |
| MODERATOR | `/admin/dashboard` = Web | Menu filtré (tableau de bord seul), comme le Web | idem Admin | `/profil` | `/settings` | idem | COMPLIANT — AUTOMATED · UNVERIFIED — DEVICE |
| FARMER | `/farmer` = Web | ☰ en haut à gauche, tiroir à gauche, entrées et ordre du Web ; « Espace » → `/farmer` depuis tous les écrans | Inchangé (déjà conforme) ; liens morts Web corrigés | `/farmer/profile` | `/farmer/settings` | Mêmes appels (alertes et lots : API absentes en V1, voir §9) | COMPLIANT — AUTOMATED + vérifié visuellement · UNVERIFIED — DEVICE |
| COOPERATIVE_ADMIN, AGRICULTURAL_COMPANY | `/organization` = Web | Organisation, menu = Web | Parité Web (passage précédent) ; agrégats consolidés ajoutés | `/organization/profile` | `/settings` (personnels) ; `/organization/settings` (organisation) | Mêmes appels | COMPLIANT — AUTOMATED · UNVERIFIED — DEVICE |
| COOPERATIVE_MEMBER | `/organization` = Web | « Espace » → `/organization` (corrigé) | idem | `/organization/profile` | `/settings` | idem | COMPLIANT — AUTOMATED + vérifié visuellement · UNVERIFIED — DEVICE |
| BUYER, SUPPLIER, TRANSPORTER, AGRONOMIST, LAB_PARTNER | `/espace` = `/app` | Mon espace : Tableau de bord, Mon profil, Messages, Notifications (= Web) | `/espace` dédié | `/profil` (formulaire) + profil professionnel | `/professional/settings` | Mêmes appels que `/app`, sans Commandes (V2) | COMPLIANT — AUTOMATED + vérifié visuellement · UNVERIFIED — DEVICE |
| INVESTOR, SUPPORT_AGENT, API_CLIENT, PUBLIC_USER | `/espace` = `/app` | idem | `/espace` | `/profil` (formulaire) | `/settings` | idem | COMPLIANT — AUTOMATED · UNVERIFIED — DEVICE |
| VERIFIER, COUNTRY_ADMIN, DATA_STEWARD, STUDENT, PROFESSOR, RESEARCHER, UNIVERSITY_ADMIN, LIBRARIAN, ACADEMIA_ADMIN | écran sûr `/profil` = `/app/profile` | Mon espace | Pas d'espace V1 (aucune permission métier V1) | `/profil` | `/settings` | — | COMPLIANT — AUTOMATED (comportement V1 voulu ; espaces dédiés = V2) |
| Compte non actif | `/verification` = `/app/verification` | — | — | — | — | `GET /verifications/me` | COMPLIANT — AUTOMATED |

Écarts **restants** :
- **PARTIAL** — Admin, page **Rapports** : le Web affiche en plus un résumé d'indicateurs. Non ajouté, pour ne pas modifier le SuperAdmin au-delà du nécessaire.
- **NOT_APPLICABLE** — Admin, Conformité : `certificationApi`, API V2 absente du Backend.

## 7. Bilans des rôles prioritaires

### SUPERADMIN
- **Non-régression vérifiée.** Le test fige le menu Admin complet (permissions « * » et permissions réelles) : il est inchangé. L'atterrissage reste `/admin/dashboard`. Le bouton « Espace » du bas ouvre toujours `/admin`. Captures Web et Mobile contrôlées.
- **Modifications** :
  - retrait de liens menant à des pages inexistantes (Web) ou à des écrans dont l'API n'existe pas (Mobile) ;
  - ajout en fin d'écran Mobile de 3 blocs déjà présents sur le Web.
- **Rien d'autre ne change** : aucun élément déplacé, aucune permission modifiée.
- **Reste** : le résumé d'indicateurs de la page Rapports (PARTIAL, mineur).

### FARMER
- **Tableau de bord** : inchangé sur Mobile ; seuls les liens morts du Web sont corrigés.
- **Menu** : le ☰ est passé de la droite (milieu des icônes) au **coin supérieur gauche**, comme sur le Web. Le tiroir **glisse depuis la gauche** sur 300 px, comme le tiroir Web. Le contenu est le miroir exact de la barre latérale Web « Mon exploitation », avec « Nouvelle parcelle » et les sous-entrées.
- **Mesures dans le rendu** : bouton ☰ à x = 20 px, y = 8 px ; tiroir à x = 0, sur 300 × 844 px.
- **Bug corrigé** : hors de `/farmer` (Messages…), « Espace » et « Menu » ouvraient l'espace coopérative.
- **Hors ligne, données et autres composants** : non touchés.

### TRANSPORTER
- **Web** : aucun espace Transporteur. Le Backend V1 n'a aucune route `/transport`, alors que la permission `transport.*` existe. Le Web oriente le Transporteur vers l'espace membre `/app`, avec un tableau de bord et un profil distincts.
- **Mobile avant** : atterrissage sur `/profil`, qui faisait office à la fois de tableau de bord et de profil.
- **Mobile après** : atterrissage sur `/espace` (tableau de bord). Le menu « Mon espace » reprend les 4 entrées du Web. `/profil` est un vrai profil, avec formulaire et accès au profil professionnel. Les paramètres professionnels sont accessibles.
- **Pas de faux espace Transport** : il n'existe aucune API pour le servir.
- **Statut** : COMPLIANT — AUTOMATED, vérifié visuellement (rendu web) ; UNVERIFIED — DEVICE.

### BUYER
Même situation que le Transporteur : `listings.*` et `orders.*` ne correspondent à aucune API V1. Incohérences corrigées :
- atterrissage sur le profil (C1) ;
- profil non modifiable (C2) ;
- tableau de bord Web avec une tuile Commandes sans API et des liens morts (C10) ;
- espace Web intitulé « Mon profil » (C10).

Le BUYER a désormais, sur Web comme sur Mobile :
- un espace « Mon espace » ;
- un tableau de bord dédié ;
- un profil distinct ;
- un profil professionnel ;
- des paramètres professionnels ;
- aucun faux accès aux commandes.

**Statut** : COMPLIANT — AUTOMATED, vérifié visuellement ; UNVERIFIED — DEVICE.

## 8. Tests

| Suite | Exécutés | Réussis | Échecs | Notes |
|---|---|---|---|---|
| Mobile `node --test` (17 fichiers) | 254 | 254 | 0 | dont T-ESP `roles-espaces.test.mts` : 25 rôles avec les permissions réelles du Backend, espace membre, FARMER, COOPERATIVE_*, SUPERADMIN, en-têtes et barre du bas |
| Web `vitest` | 53 | 52 | **1** | Échec `home.test.tsx` (« au moins 15 sections ») : **antérieur** à cette mission (présent dans la mesure de référence avant toute modification) ; il vient de `Home.tsx`, en cours de modification par un autre contributeur. Non touché. |
| — dont T-WEB `roles-navigation.test.ts` (nouveau) | 31 | 31 | 0 | 0 lien mort dans les espaces ; barres latérales ; 25 rôles (atterrissage et profil vers des pages existantes) ; index Admin ; clés de traduction des espaces |
| `tsc --noEmit` Mobile et Web | 2 | 2 | 0 | |
| Bundle Android (`expo export`) | 1 | 1 | 0 | |
| Analyse des liens morts | Mobile : 0 ; Web, espaces : 0 | | | Liens restants : site public uniquement (hors périmètre) |
| Régressions | 0 | | | Tests existants adaptés aux changements voulus, avec justification en commentaire : profil d'un agronome → `/profil` ; menu producteur lu depuis `space-nav` ; exception « espace d'attente » supprimée |

Tests **non réalisés** : aucun test sur téléphone (voir §10).

**APK** : build EAS `83d1d507-f066-4045-a190-2250d2c2d39d` (profil `preview`, base `0676118` + corrections non committées), terminé ; sha256 `f98bff78…c811e4b34e`. Contenu vérifié dans l'artefact téléchargé : code de cette mission (`getEspaceRoute`, `ADMIN_NAV_PERMISSIONS`, tiroir « Menu de l’espace », nouvel en-tête), corrections hors ligne précédentes, ressources Firebase, permissions notifications et micro.

## 9. Validation visuelle

Le Web (Vite) et le Mobile (Expo web, react-native-web) ont été lancés en local face à une **API fictive locale** : données de démonstration, aucun accès au Backend ni à Supabase. Chrome sans interface, piloté par le protocole DevTools, a ensuite pris les captures. Elles sont dans `docs/captures-parite-roles/`.

| Contrôle | Résultat |
|---|---|
| Web, Producteur, ordinateur (1440 px) | Barre latérale en colonne à gauche (272 px), le contenu est poussé et rien ne se chevauche ; fermée, le bouton ☰ est en haut à gauche |
| Web, Producteur, tablette (820 px) | Tiroir depuis la gauche, fond assombri ; mêmes entrées |
| Web, Transporteur `/app/profile`, SuperAdmin | Fil d'Ariane « Mon espace / Mon profil » ; tableau de bord Admin intact |
| Mobile (390 × 844), 6 espaces | ☰ en haut à gauche (x = 20 px) dans **tous** les espaces ; tiroir depuis la gauche (x = 0, 300 px, pleine hauteur) ; entrées identiques au Web |
| Mobile, Acheteur et Transporteur | `/espace` (tableau de bord) et `/profil` (formulaire) distincts ; barre du bas « Espace » et « Profil » correctes |
| Défauts trouvés à l'œil puis corrigés | Titres tronqués, icône hors écran, « 60 % » coupé, clé de traduction brute (Web) |

Limites :
- **Rendu web, pas natif.** Le Mobile a été rendu par react-native-web, ce qui ne remplace pas un appareil. Exemple : l'espace vide d'environ 64 px sous les en-têtes vient d'une différence de priorité entre `paddingVertical` et `paddingTop` sous react-native-web. Il touche aussi les écrans existants et doit être vérifié sur appareil.
- **Capture non refaite.** La capture Web `/app` de l'Acheteur, prise avant la correction du libellé, n'est pas conservée ; ce libellé est prouvé par le test des traductions.
- **Anomalie antérieure.** L'export web du Mobile (`npm run bundle:web`) échoue sur le fichier `.wasm` d'`expo-sqlite`. Pour les captures, j'ai utilisé une copie temporaire, depuis supprimée, avec une configuration Metro adaptée. La configuration du projet n'a pas été modifiée.

## 10. Restant à vérifier sur téléphone (APK)

1. Avec chaque rôle (SUPER_ADMIN, MODERATOR, FARMER, COOPERATIVE_ADMIN, COOPERATIVE_MEMBER, AGRICULTURAL_COMPANY, BUYER, TRANSPORTER, INVESTOR, PUBLIC_USER) :
   - l'écran d'atterrissage ;
   - le ☰ en haut à gauche, qui ouvre le tiroir depuis la gauche ;
   - les entrées du menu, comparées à la barre latérale Web du même compte ;
   - la barre du bas : « Espace » → espace du rôle, « Profil » → profil du rôle.
2. Producteur : ouvrir Messages puis « Espace » → retour à `/farmer`, et non à l'organisation.
3. Acheteur ou Transporteur : vérifier que `/espace` et `/profil` sont bien distincts, puis modifier le téléphone dans `/profil`, en ligne puis en mode avion.
4. SuperAdmin : tableau de bord complet (filtres, file de vérification, exploitations) et « Exporter CSV » ouvre la feuille de partage.
5. Espacement sous les en-têtes (point du §9).

## 11. Verdict

- **Parité des rôles, espaces, tableaux de bord, profils et menus** : **COMPLIANT — AUTOMATED** pour les 25 rôles. Les rôles prioritaires et les espaces principaux sont en plus **vérifiés visuellement en rendu web**.
- **Sur appareil** : **UNVERIFIED — DEVICE**.
- **Écarts restants** :
  - **PARTIAL** : résumé de la page Rapports Admin ;
  - **PARTIAL** : dépendance exploitation → parcelle hors ligne (voir l'audit précédent) ;
  - **NOT_APPLICABLE** : espaces Transport, Commandes, Investissement et Académique (V2, sans API).
- **La parité totale n'est pas déclarée** tant que les scénarios du §10 n'ont pas été exécutés sur téléphone.


---

# PARTIE 2 — Audit approfondi rôle par rôle (seconde passe)

Date : 2026-11-26 · même branche, rien de committé. La première partie (§1 à §11) **n'est pas réécrite** : elle décrit la première passe. Cette partie la complète et, quand elle la contredit, **c'est cette partie qui fait foi** (voir §P2-0).

## P2-0. Ce que la première passe avait mal évalué

La première passe vérifiait des **destinations** (routes, menus) et la **présence d'appels API**. Elle ne comparait ni le **contenu** des tableaux de bord bloc par bloc, ni la **forme réelle des données**. Conséquences, corrigées ici :

| Affirmation de la 1re passe | Réalité constatée | Cause de l'erreur |
|---|---|---|
| Tableau de bord Producteur Mobile « inchangé (déjà conforme) » | Surface, cultures en place, production (kg) et vues de la fiche affichaient **toujours 0** | Le Backend renvoie chaque tuile sous forme d'objet `{ value, unit, source }` ; le Mobile faisait `Number(tuile)` (= NaN → 0). La fausse API des captures renvoyait des **nombres** : le défaut était invisible |
| `/espace` = miroir de `/app` | 3 blocs Web absents (raccourcis et indicateurs, état du dossier, activité mensuelle) ; complétude d'une autre source | Comparaison par appels API seulement |
| BUYER / TRANSPORTER « COMPLIANT » | Le tableau de bord **Web** affichait « NaN » et un dossier bloqué à 3/7 ; deux tuiles menaient à une page refusée (403) ; « Nouvelle demande » menait à un espace qui n'est pas le leur | Le Web, référence, a lui-même des défauts pour ces rôles |
| VERIFIER, COUNTRY_ADMIN, DATA_STEWARD, rôles académiques « COMPLIANT » | « Espace » et « Profil » de la barre du bas ouvraient **le même écran** (`/profil`) | Test qui imposait « Espace = atterrissage » |
| Offres groupées = V2 | Route **V1** existante (`GET /cooperatives/:id/group-offers`) | Exclusion par hypothèse, non vérifiée dans le Backend |

## P2-1. Méthode

Chaque rôle a été vérifié **individuellement**, sans extrapolation : permissions calculées depuis `backend/src/shared/permissions.js`, puis les fonctions réelles des deux applications (`getUserInitialRoute`, `getProfileRoute`, `getEspaceRoute`, `menuPour`…) exécutées pour chacun des 25 rôles. Ensuite :

- comparaison **bloc par bloc** de chaque tableau de bord (titres, indicateurs, calculs, liens, permissions des liens), à la main puis par un test ;
- vérification de la **forme des réponses** dans le code du Backend (`dashboard.service.js`, `verification.service.js`, `users.service.js`, routes) ;
- pour chaque raccourci ou action affiché, vérification de la **permission exigée par la route serveur** ;
- captures comparatives Web / Mobile des 9 rôles prioritaires, face à une API fictive **reproduisant les formes réelles** du Backend.

## P2-2. Matrice AVANT (seconde passe), par rôle

| Rôle | Espace | Tableau de bord | Profil | Menu / tiroir | Écart constaté |
|---|---|---|---|---|---|
| SUPER_ADMIN, ADMIN | Administration | Web : carte géographique + 4 indicateurs « métier & sécurité » ; Mobile : sans carte, 2 indicateurs sur 4 (récoltes, comptes suspendus absents) | `/profil` | Tiroir sans action d'espace ni carte d'état | PARTIAL |
| MODERATOR | Administration (tableau de bord seul) | idem Admin | `/profil` | **Web et Mobile** : « Gérer les comptes » affiché sans `admin.users` | PARTIAL (Web et Mobile) |
| FARMER | Mon exploitation | Mobile : **4 tuiles toujours à 0** ; pas d'historique des récoltes ; pas de carte ; anneau = compteurs au lieu de la complétude | `/farmer/profile` | « Nouvelle parcelle » placée comme rubrique ; pas de carte d'état | **BROKEN** (données) |
| COOPERATIVE_ADMIN | Mon organisation | Mobile : pas d'adhésions par mois, pas de consolidation, pas d'offres groupées, pas de carte, **pas de choix d'organisation** | `/organization/profile` | Pas d'action « Inviter un membre », pas de carte d'état | PARTIAL |
| COOPERATIVE_MEMBER | Mon organisation | idem | `/organization/profile` | **Web** : « Inviter un membre » affiché sans `cooperatives.members` | PARTIAL (Web et Mobile) |
| AGRICULTURAL_COMPANY | Mon organisation | Web : blocs coopérative vides ; Mobile : vue des structures (mêmes données) | `/organization/profile` | **Web** : « Inviter un membre » sans `cooperatives.members` | PARTIAL |
| BUYER, SUPPLIER, TRANSPORTER | Mon espace | **Web** : « NaN ha », complétude 3/7 bloquée (critères exploitation / parcelle / production imposés), tuiles Parcelles / Cultures vers une page refusée (403) ; **Mobile** : 3 blocs absents | Web : **pas de profil professionnel** ; Mobile : pas de bloc Sécurité | Pas de carte d'état sur Mobile | **BROKEN** (Web) / PARTIAL (Mobile) |
| AGRONOMIST | Mon espace | idem | Web : **impossible d'atteindre 100 %** (le Backend exige un profil professionnel, aucun formulaire Web) | idem | **BROKEN** (Web) |
| LAB_PARTNER | Mon espace | idem BUYER | Web : pas de profil professionnel | idem | PARTIAL |
| INVESTOR, API_CLIENT, PUBLIC_USER | Mon espace | idem (sans profil professionnel) | Mobile : pas de bloc Sécurité | idem | PARTIAL |
| SUPPORT_AGENT | Mon espace (droits producteur) | Web : raccourcis Parcelles / Cultures réels ; **Mobile : aucun accès** à ses parcelles depuis son tableau de bord | `/profil` | idem | PARTIAL |
| VERIFIER, COUNTRY_ADMIN, DATA_STEWARD, STUDENT, PROFESSOR, RESEARCHER, UNIVERSITY_ADMIN, LIBRARIAN, ACADEMIA_ADMIN | Mon espace (atterrissage : profil) | Mobile : « Espace » → `/profil` | `/profil` | « Espace » = « Profil » | **BROKEN** (confusion espace / profil) |
| Tout compte multi-organisations | — | **Android : impossible de changer d'organisation active** (`localStorage` absent : en-tête `X-Organization-Id` jamais envoyé) | — | Web : sélecteur d'en-tête | **BROKEN** (Android) |

## P2-3. BUYER et TRANSPORTER — ce qu'ils voient réellement

**Constat de fond, vérifié dans le Backend** : ni le Web ni le Backend V1 n'ont d'espace Acheteur ou Transporteur. Les permissions `orders.*`, `listings.*`, `transport.*` existent dans `permissions.js`, mais **aucune route ne les sert** (`backend/src/routes/index.js`). Leur environnement V1 est donc l'**espace membre**, le même sur les deux applications. Aucun module Transport ou Commandes n'a été créé.

| | Web (après) | Mobile (après) |
|---|---|---|
| Atterrissage | `/app` (tableau de bord) | `/espace` (tableau de bord) |
| Menu | ☰ en haut à gauche ; barre latérale « Mon espace » : Tableau de bord, Mon profil, Messages, Notifications ; carte d'état en bas | ☰ en haut à gauche ; tiroir depuis la gauche : mêmes 4 entrées, même ordre ; même carte d'état ; « Menu » de la barre du bas ouvre le même tiroir |
| Tableau de bord | Vue d'ensemble (complétude 2/4, conversations, notifications, surface & dossiers), conversations actives, raccourcis & indicateurs, état du dossier, activité mensuelle | **Les mêmes 5 blocs**, mêmes valeurs (captures `web-buyer.png` / `mobile-buyer-long.png`) |
| Données / API | `GET /dashboard`, `/me`, conversations, notifications, `/verifications/me` | identiques (test `dashboard-parity`) |
| Raccourcis Parcelles / Cultures | Affichés sans lien (pas de `plots.read` / `productions.read`) | Idem |
| Profil | `/app/profile` : identité, informations personnelles, **profil professionnel** (ajouté), permissions, sécurité | `/profil` : identité, informations personnelles, complétude, organisations, permissions, **sécurité** (ajoutée) ; profil professionnel sur `/professional/profile` |
| Paramètres | Pas d'écran dans l'espace membre Web (préférences de notification par lien) | `/professional/settings` (langue, notifications, mot de passe, MFA, export, suppression) — **plus riche que le Web** |
| Vérifications | Liste ; « Nouvelle demande » **masquée** (pas de `verifications.create`) | Liste, sans bouton de dépôt |
| Fonctions V2 | Aucune | Aucune |

Problèmes rencontrés et corrigés pour ces deux rôles : D1, D2, D3, D4, D7, D8, D10, D11 (§P2-5).

**SUPPLIER** : même parcours que BUYER (mêmes permissions V1). **INVESTOR** : même parcours, sans profil professionnel (rôle non concerné, comme sur le Web) ; aucune API `/investment` en V1.

## P2-4. Anomalies sur les autres rôles

- **FARMER** : tuiles à 0 (D1), anneau qui ne décrivait pas la complétude (D5), historique des récoltes et carte absents (D5, D6).
- **COOPERATIVE_ADMIN / MEMBER** : blocs Web absents (D9) ; choix d'organisation impossible sur Android (D12) ; action « Inviter un membre » montrée au membre (D13).
- **AGRICULTURAL_COMPANY** : action « Inviter un membre » montrée sans droit (D13) ; présentation différente du tableau de bord (§P2-9).
- **MODERATOR** : « Gérer les comptes » sans droit (D13).
- **SUPER_ADMIN / ADMIN** : carte et 2 indicateurs absents sur Mobile (D6, D9) ; aucun élément existant retiré.
- **AGRONOMIST** : complétude impossible sur le Web (D8).
- **SUPPORT_AGENT** : accès à ses parcelles et productions depuis son tableau de bord Mobile (D3).
- **9 rôles sans espace métier** : « Espace » = « Profil » (D4).

## P2-5. Corrections appliquées (seconde passe)

| # | Rôle(s) | Problème réel | Fichier(s) | Correction | Test |
|---|---|---|---|---|---|
| D1 | FARMER, espace membre (tous) | Tuiles `{ value }` lues `Number(tuile)` → 0 (Mobile) ; « NaN » (Web `/app`) | `Mobile/src/lib/tableau-de-bord.ts` (nouveau), `app/farmer/(tabs)/index.tsx`, `app/espace.tsx` ; `web/src/pages/app/Dashboard.tsx` | `valeurTuile()` (même règle que `tileNumber` du Web Producteur) | `dashboard-parity` (forme réelle lue dans `dashboard.service.js`), `roles-parite-fonctionnelle`, `roles-navigation` (Web) |
| D2 | BUYER, TRANSPORTER, SUPPLIER, INVESTOR… | Web `/app` : complétude de `GET /dashboard` (7 critères imposés à tous) → 3/7 bloqué | `web/src/pages/app/Dashboard.tsx` | Complétude de `/me` (adaptée au rôle), comme la barre latérale et le profil Web, et comme le Mobile | `roles-navigation` (Web) |
| D3 | espace membre | Web : tuiles vers `/app/plots` / `/app/productions` refusées (403) sans droit ; Mobile : raccourcis absents | `web/src/pages/app/Dashboard.tsx` ; `Mobile/src/app/espace.tsx` | Lien seulement avec `plots.read` / `productions.read` (permission vérifiée sur la route serveur) ; SUPPORT_AGENT → ses écrans réels | `roles-parite-fonctionnelle` (25 rôles) |
| D4 | VERIFIER, COUNTRY_ADMIN, DATA_STEWARD, 6 rôles académiques, admin sans `admin.dashboard` | « Espace » = « Profil » | `Mobile/src/lib/redirects.ts` (`ESPACE_MEMBRE`) ; test `roles-espaces` ajusté (justification en commentaire) | Atterrissage inchangé (= Web `/app/profile`) ; « Espace » → `/espace` | `roles-espaces`, `roles-parite-fonctionnelle` |
| D5 | espace membre, FARMER | Mobile `/espace` : 3 blocs Web absents ; FARMER : historique des récoltes absent, anneau différent | `Mobile/src/app/espace.tsx` (réécrit), `app/farmer/(tabs)/index.tsx` | Mêmes blocs, même ordre, mêmes calculs (`serieMensuelle` = `buildMonthlySeries`) ; anneau = « Complétude & vérification » du Web | `dashboard-parity` (bloc par bloc), `roles-parite-fonctionnelle` |
| D6 | FARMER, organisations, SUPER_ADMIN | Carte géographique absente sur Mobile | `Mobile/src/components/ui/HorizonGeoMobile.tsx` (nouveau), `lib/tableau-de-bord.ts` (`placerMarqueurs`), 3 tableaux de bord | Même placement que le Web (GPS, ancre du pays, grille), même légende chiffrée ; zones tactiles natives | `roles-parite-fonctionnelle` (positions calculées) |
| D7 | BUYER, SUPPLIER, TRANSPORTER, INVESTOR | Web : « Nouvelle demande » de vérification vers `/organization` (action refusée par le serveur) | `web/src/pages/app/Verification.tsx` | Bouton seulement avec `verifications.create` | `roles-parite-fonctionnelle`, `roles-navigation` |
| D8 | AGRONOMIST, BUYER, SUPPLIER, TRANSPORTER, LAB_PARTNER | Web : aucun formulaire de profil professionnel (l'agronome ne pouvait pas atteindre 100 %) | `web/src/lib/redirects.ts` (`aProfilProfessionnel`, même liste que le Mobile), `web/src/pages/app/Profile.tsx` | Section « Profil professionnel » (même `PATCH /me` que le Mobile) | `roles-parite-fonctionnelle` (listes identiques, 25 rôles), `roles-navigation` |
| D9 | COOPERATIVE_*, SUPER_ADMIN | Mobile : adhésions par mois, consolidation, offres groupées (V1), indicateurs de couverture, partage des données, 2 indicateurs Admin absents | `Mobile/src/app/organization/index.tsx`, `organization/overview.tsx`, `admin/dashboard.tsx` | Blocs ajoutés (lecture seule), rien retiré | `dashboard-parity` (appels + blocs) |
| D10 | tous | Tiroir Mobile sans l'action d'espace ni la carte d'état ; « Nouvelle parcelle » rangée comme rubrique | `Mobile/src/lib/space-nav.ts` (`cta`, `carteEtat`), `components/app/MenuEspace.tsx` | Action en tête du tiroir, carte d'état en bas (même règle que `statusCard`) ; menu = barre latérale Web **à l'identique** | `space-nav-parity` (ordre exact, aucune entrée en plus, même action), `roles-parite-fonctionnelle` |
| D11 | espace membre | Profil Mobile sans bloc Sécurité | `Mobile/src/app/profil.tsx`, `components/settings/useDeconnexionSure.ts` (nouveau), `PersonalSettings.tsx` | Mot de passe + déconnexion sûre (avertit des saisies hors ligne non envoyées), logique partagée avec les paramètres | `roles-parite-fonctionnelle` |
| D12 | comptes multi-organisations | Android : organisation active jamais mémorisée ni envoyée | `Mobile/src/lib/redirects.ts`, `services/organisationActive.ts` (nouveau), `store/auth.ts`, `app/organization/index.tsx` | Mémoire + stockage durable (kv-store), restauré au démarrage, effacé à la déconnexion ; sélecteur comme le Web | `roles-parite-fonctionnelle` (sans `localStorage`) |
| D13 | MODERATOR, COOPERATIVE_MEMBER, AGRICULTURAL_COMPANY | Action d'espace montrée sans le droit (Web et Mobile) | `web/src/components/layout/AppLayout.tsx` (`CTA_PERMISSIONS`), `Mobile/src/lib/space-nav.ts` | Affichée seulement avec `admin.users` / `plots.write` / `cooperatives.members` (permissions des routes serveur) | `roles-parite-fonctionnelle` (7 rôles, table identique au Web) |
| D14 | tous (Mobile) | Vue d'ensemble : la pastille coupait les valeurs (« 2 / 4 », « 58,4 / 0 ha ») | `Mobile/src/components/ui/HorizonMobile.tsx` | Sur écran étroit, pastille sous la valeur ; valeur sur une ligne | Contrôle visuel (captures avant / après) |

## P2-6. Matrice APRÈS (calculée par le code des deux applications)

| Rôle | Web atterrissage | Web profil | Mobile atterrissage | « Espace » | « Profil » | Paramètres | Profil pro | Menu (entrées) | Action d'espace | Parcelles | Déposer vérif. |
|---|---|---|---|---|---|---|---|---|---|---|---|
| SUPER_ADMIN | `/admin/dashboard` | `/app/profile` | `/admin/dashboard` | `/admin/dashboard`¹ | `/profil` | `/admin/settings` | — | Administration (6) | Gérer les comptes | oui | non |
| ADMIN | `/admin/dashboard` | `/app/profile` | `/admin/dashboard` | `/admin/dashboard`¹ | `/profil` | `/admin/settings` | — | Administration (6) | Gérer les comptes | oui | non |
| MODERATOR | `/admin/dashboard` | `/app/profile` | `/admin/dashboard` | `/admin/dashboard`¹ | `/profil` | `/settings` | — | Administration (1) | — (pas `admin.users`) | oui | non |
| SUPPORT_AGENT | `/app` | `/app/profile` | `/espace` | `/espace` | `/profil` | `/settings` | — | Mon espace (4) | — | oui | oui |
| FARMER | `/farmer` | `/farmer/profile` | `/farmer` | `/farmer` | `/farmer/profile` | `/farmer/settings` | — | Mon exploitation (7) | Nouvelle parcelle | oui | oui |
| COOPERATIVE_ADMIN | `/organization` | `/organization/profile` | `/organization` | `/organization` | `/organization/profile` | `/settings` | oui | Mon organisation (9) | Inviter un membre | oui | oui |
| COOPERATIVE_MEMBER | `/organization` | `/organization/profile` | `/organization` | `/organization` | `/organization/profile` | `/settings` | oui | Mon organisation (9) | — (pas `cooperatives.members`) | oui | oui |
| AGRICULTURAL_COMPANY | `/organization` | `/organization/profile` | `/organization` | `/organization` | `/organization/profile` | `/settings` | oui | Mon organisation (9) | — (pas `cooperatives.members`) | oui | oui |
| BUYER | `/app` | `/app/profile` | `/espace` | `/espace` | `/profil` | `/professional/settings` | oui | Mon espace (4) | — | non | non |
| SUPPLIER | `/app` | `/app/profile` | `/espace` | `/espace` | `/profil` | `/professional/settings` | oui | Mon espace (4) | — | non | non |
| TRANSPORTER | `/app` | `/app/profile` | `/espace` | `/espace` | `/profil` | `/professional/settings` | oui | Mon espace (4) | — | non | non |
| AGRONOMIST | `/app` | `/app/profile` | `/espace` | `/espace` | `/profil` | `/professional/settings` | oui | Mon espace (4) | — | non | non |
| INVESTOR | `/app` | `/app/profile` | `/espace` | `/espace` | `/profil` | `/settings` | — | Mon espace (4) | — | non | non |
| LAB_PARTNER | `/app` | `/app/profile` | `/espace` | `/espace` | `/profil` | `/professional/settings` | oui | Mon espace (4) | — | non | non |
| API_CLIENT | `/app` | `/app/profile` | `/espace` | `/espace` | `/profil` | `/settings` | — | Mon espace (4) | — | non | non |
| PUBLIC_USER | `/app` | `/app/profile` | `/espace` | `/espace` | `/profil` | `/settings` | — | Mon espace (4) | — | non | non |
| VERIFIER, COUNTRY_ADMIN, DATA_STEWARD, STUDENT, PROFESSOR, RESEARCHER, UNIVERSITY_ADMIN, LIBRARIAN, ACADEMIA_ADMIN (vérifiés un par un) | `/app/profile` | `/app/profile` | `/profil` | `/espace` | `/profil` | `/settings` | — | Mon espace (4) | — | non | non |

¹ Barre du bas : « Espace » ouvre l'index `/admin` (comportement SuperAdmin conservé) ; le tiroir commence par le tableau de bord `/admin/dashboard`.

Le menu affiché a 7 entrées pour le Producteur : la rubrique « Parcellaire et récoltes » porte 4 sous-entrées, comptées à part. Les entrées du tiroir sont celles de la barre latérale Web, **dans le même ordre, sans entrée en plus** (test `space-nav-parity`).

## P2-7. Comparaison Web ↔ Mobile par dimension (après)

| Dimension | Résultat |
|---|---|
| Espace | Même table rôle → espace sur les deux applications (25 rôles, test). « Espace » n'ouvre jamais le profil (25 rôles, test) |
| Tableau de bord | Mêmes blocs que le Web pour Admin, Producteur, Organisation, Agrégats consolidés, espace membre (test bloc par bloc, table d'équivalences explicite) ; mêmes appels API ; mêmes calculs (tuiles, séries mensuelles, carte) |
| Profil | Espace membre : mêmes informations personnelles, profil professionnel sur les deux, sécurité sur les deux. Producteur et Organisation : inchangés |
| Paramètres | Le Mobile en offre **plus** que le Web pour l'espace membre (le Web n'a pas d'écran de paramètres dans cet espace). Non retiré |
| Menu | ☰ en haut à gauche dans tous les espaces ; tiroir à gauche (300 px) ; entrées, ordre, sous-entrées, action et carte d'état du Web |
| Permissions | Admin filtré comme le Web ; Producteur filtré par droits ; actions d'espace et raccourcis seulement si la route serveur les autorise (même règle Web et Mobile) |

## P2-8. Tests réellement exécutés

| Suite | Exécutés | Réussis | Échecs | Notes |
|---|---|---|---|---|
| Mobile `node --test` (18 fichiers) | 316 | 316 | 0 | +62 tests depuis la 1re passe, dont `roles-parite-fonctionnelle` (nouveau, 25 rôles), parité bloc par bloc, parité stricte des menus |
| Web `vitest` (5 fichiers) | 57 | 56 | 1 | Échec unique : `home.test.tsx`, **antérieur** à ces travaux (page d'accueil d'un autre contributeur) |
| `tsc --noEmit` Mobile et Web | 2 | 2 | 0 | |
| Bundle Android (`expo export`) | 1 | 1 | 0 | Contenu vérifié (`valeurTuile`, `carteEtat`, `ESPACE_MEMBRE`, `useDeconnexionSure`, « Manage accounts »…) |

Tests **modifiés**, avec justification :
- `roles-espaces` : la règle « Espace = atterrissage » est remplacée, pour les rôles sans espace métier, par « Espace = tableau de bord de l'espace membre, jamais le profil ». La liste du menu Producteur ne contient plus « Nouvelle parcelle », qui est désormais l'action de l'espace, comme sur le Web.
- `space-nav-parity` : **durci**. Il compare l'ordre exact, refuse toute entrée en plus et compare l'action à part, alors qu'il acceptait les entrées supplémentaires.
- `dashboard-parity` : les offres groupées ne sont plus exclues comme V2 (route V1 constatée) ; ajout de la comparaison bloc par bloc et des tuiles.

**APK de cette passe** : build EAS `6c7c6896-6586-4611-9cf9-7602a022f638` (profil `preview`, base `0676118` + corrections non committées, dont D13), terminé : https://expo.dev/artifacts/eas/2I1ugDXWZeKAcsNmOGWwTpy-mI1u6bNsSKd3uAqHSHs.apk — sha256 `b9d635a4…e519068b3`. Contenu vérifié dans l'artefact téléchargé : `valeurTuile`, `carteEtat`, `ESPACE_MEMBRE`, `useDeconnexionSure`, `organisationActive`, `pleineLargeur`, `cooperatives.members` (actions d'espace), corrections hors ligne précédentes (`IDEMPOTENCY_REQUEST_IN_PROGRESS`), ressources Firebase (`google_app_id`), permissions `POST_NOTIFICATIONS` et `RECORD_AUDIO`. Un build intermédiaire (`3043a593`), envoyé avant D13, a été **annulé** pour ne livrer que le code final.

Non réalisé : **aucun test sur téléphone**. Aucun test d'intégration contre le vrai Backend (aucun accès autorisé à la base).

## P2-9. Captures comparatives

`docs/captures-parite-roles/passe-2/` : 42 captures avec le code final, sauf D13 (voir ci-dessous). Les 9 rôles prioritaires × (Web ordinateur, Mobile écran, Mobile tiroir ouvert, Mobile page entière), plus les profils Web et Mobile de l'Acheteur, du Transporteur et du Fournisseur. API fictive aux **formes réelles** du Backend. Rendu Mobile par react-native-web (Chrome sans interface, 390 × 844).

Contrôles faits à l'œil sur ces captures :
- ☰ à x = 20 px dans tous les espaces ; tiroir à x = 0, 300 × 844 ;
- valeurs identiques Web / Mobile (ex. Acheteur : 2/4, 2 conversations, 0 ha ; Coopérative : 24 membres, 58,4 ha, 7 000 kg) ;
- défauts trouvés **puis corrigés** : avertissement « Unknown event handler property » (D6), valeurs coupées sur deux lignes et sous-titres débordants (D14).

Limites :
- Les captures précèdent D13 : celles de COOPERATIVE_MEMBER et d'AGRICULTURAL_COMPANY montrent encore « Inviter un membre » dans l'en-tête Web. Son masquage est prouvé par les tests, pas par une capture.
- **Différence de présentation conservée** : pour une entreprise agricole (sans coopérative), le Web affiche les blocs coopérative **vides**, alors que le Mobile affiche ses structures, la carte et la typologie. Aucune donnée n'est perdue de part ou d'autre.
- L'espace vide d'environ 64 px sous les en-têtes Mobile vient du rendu web ; il est à vérifier sur appareil.

## P2-10. Problèmes restants, V2, limites Backend / API

| Statut | Élément |
|---|---|
| PARTIAL | Admin, page Rapports : résumé d'indicateurs du Web non repris sur Mobile |
| PARTIAL | Index `/admin` : grille de 19 modules sur le Web, onglets (tableau de bord, comptes, audit, tâches) sur Mobile. Tous les modules sont accessibles par le tiroir, identique au Web. Structure conservée pour ne pas modifier le parcours SuperAdmin |
| PARTIAL | Carte Mobile : sans champ de recherche (le Web filtre ; 12 marqueurs au plus des deux côtés) |
| PARTIAL | Tableau de bord Producteur Mobile : 8 parcelles chargées pour la carte (20 sur le Web, 12 affichées) |
| PARTIAL | Profil professionnel Mobile : pas les cases « disponible » et « publication publique » du formulaire Producteur Web (valeurs existantes conservées à l'enregistrement) |
| PARTIAL | Dépendance exploitation → parcelle hors ligne (audit précédent) |
| Limite Backend | `GET /dashboard` impose « exploitation, parcelle, production » à tous les rôles ; contourné côté écrans par la complétude de `/me`. Backend non modifié |
| Limite Backend | Tuile « exploitations vérifiées » : `GET /dashboard` ne renvoie pas `verificationStatus`, donc la valeur vaut 0 **sur le Web comme sur le Mobile** |
| Limite Backend | Alertes et lots Producteur : pas d'API V1 (indicateurs à 0 des deux côtés) |
| NOT_APPLICABLE (V2) | Espaces Transport, Commandes, Annonces, Investissement, Académique ; aucune route Backend V1 |

## P2-11. Statut par rôle

Trois niveaux de preuve distincts : **code** (logique vérifiée), **automatisé** (tests), **visuel simulé** (rendu web). Le niveau **appareil** est non vérifié pour tous les rôles.

| Rôle | Code + tests | Visuel simulé | Appareil Android | Statut |
|---|---|---|---|---|
| SUPER_ADMIN | ✔ | ✔ | — | COMPLIANT (code, tests, visuel) · PARTIAL (Rapports, index) · UNVERIFIED — DEVICE |
| ADMIN | ✔ | — | — | COMPLIANT (code, tests) · UNVERIFIED — DEVICE |
| MODERATOR | ✔ | — | — | COMPLIANT (code, tests) · UNVERIFIED — DEVICE |
| FARMER | ✔ | ✔ | — | COMPLIANT (code, tests, visuel) · UNVERIFIED — DEVICE |
| COOPERATIVE_ADMIN | ✔ | ✔ | — | COMPLIANT (code, tests, visuel) · UNVERIFIED — DEVICE |
| COOPERATIVE_MEMBER | ✔ | ✔ (avant D13) | — | COMPLIANT (code, tests) · UNVERIFIED — DEVICE |
| AGRICULTURAL_COMPANY | ✔ | ✔ (avant D13) | — | COMPLIANT fonctionnel, présentation différente (§P2-9) · UNVERIFIED — DEVICE |
| BUYER | ✔ | ✔ | — | COMPLIANT (code, tests, visuel) · UNVERIFIED — DEVICE |
| TRANSPORTER | ✔ | ✔ | — | COMPLIANT (code, tests, visuel) · UNVERIFIED — DEVICE |
| SUPPLIER | ✔ | ✔ | — | COMPLIANT (code, tests, visuel) · UNVERIFIED — DEVICE |
| INVESTOR | ✔ | ✔ | — | COMPLIANT (code, tests, visuel) · UNVERIFIED — DEVICE |
| AGRONOMIST, LAB_PARTNER, SUPPORT_AGENT, API_CLIENT, PUBLIC_USER | ✔ | — | — | COMPLIANT (code, tests) · UNVERIFIED — DEVICE |
| VERIFIER, COUNTRY_ADMIN, DATA_STEWARD, STUDENT, PROFESSOR, RESEARCHER, UNIVERSITY_ADMIN, LIBRARIAN, ACADEMIA_ADMIN | ✔ | — | — | COMPLIANT (code, tests ; aucun espace métier V1) · UNVERIFIED — DEVICE |

Aucun rôle n'est BLOCKED. Aucun n'est déclaré conforme sur appareil.

## P2-12. Scénarios restant à exécuter sur téléphone (APK de cette passe)

1. **Chaque rôle prioritaire** (SUPER_ADMIN, FARMER, BUYER, TRANSPORTER, SUPPLIER, COOPERATIVE_ADMIN, COOPERATIVE_MEMBER, AGRICULTURAL_COMPANY, INVESTOR) :
   - écran d'atterrissage ;
   - ☰ en haut à gauche, puis tiroir depuis la gauche ;
   - entrées, action d'espace et carte d'état, comparées à la barre latérale Web du même compte ;
   - « Espace » et « Profil » de la barre du bas ouvrent deux écrans différents.
2. **Producteur** : les valeurs du tableau de bord (surface, cultures, kg, vues) sont égales à celles du Web pour le même compte ; toucher deux fois un point de la carte ouvre la parcelle.
3. **Acheteur / Transporteur** :
   - `/espace` : les 5 blocs, aucun lien Parcelles ;
   - `/profil` : modifier le téléphone en ligne, puis en mode avion ;
   - profil professionnel ;
   - « Se déconnecter » avec une saisie hors ligne en attente : l'avertissement doit apparaître.
4. **Compte à 2 organisations** : changer d'organisation sur le tableau de bord Organisation, fermer l'application, la rouvrir. L'organisation choisie doit être conservée et les données doivent être les siennes.
5. **Rôle sans espace** (par exemple VERIFIER) : atterrissage sur le profil ; « Espace » ouvre `/espace`.
6. **MODERATOR et COOPERATIVE_MEMBER** : aucune action « Gérer les comptes » ou « Inviter un membre ».
7. **SuperAdmin** : tableau de bord complet (carte, 6 indicateurs, file, exploitations, export CSV) ; rien n'a disparu.
8. Espacement sous les en-têtes ; aucun texte coupé dans les vues d'ensemble.

## P2-13. Verdict de la seconde passe

- Les confusions **espace / tableau de bord / profil** sont corrigées pour les 25 rôles. Les tableaux de bord Mobile ont maintenant **les mêmes blocs, données et calculs** que le Web. Plusieurs **défauts du Web lui-même** (référence) sont corrigés pour les rôles de l'espace membre et pour les actions d'espace.
- **Conformité du code et tests automatisés** : établies (316 / 316 Mobile ; 56 / 57 Web, échec antérieur et hors périmètre).
- **Validation visuelle simulée** (react-native-web) : faite pour les 9 rôles prioritaires, avec les limites du §P2-9.
- **Appareil Android** : **non vérifié**. La parité totale **n'est pas déclarée** tant que les scénarios du §P2-12 n'ont pas été exécutés.

---

# PARTIE 3 — Stabilisation V1 (périmètre V1 exclusivement)

**Date :** 26 novembre 2026.

**Décision du responsable du projet :** stabiliser la V1 seulement. Aucun module V2 ou V3 n'est monté, restauré ou anticipé.

**Rien n'est committé ni poussé.**

Cette partie complète et corrige les parties 1 et 2. Là où elles divergent, la partie 3 fait foi (voir §P3-5, `home.test.tsx`).

## P3-0. Référence de périmètre utilisée

| Source | Ce qu'elle dit | Effet ici |
|---|---|---|
| CDC V1 « Fondation » (19/11/2026), §3 et §15 | Marketplace, commandes, paiements et transport → V2. Sol avancé, conseil agronomique, précision, satellite, IoT → V3. Investissement et export → V4 | Tout accès V1 vers ces fonctions est un défaut |
| CDC V1, §3.7 | « Les cartes avancées, analyses satellitaires, capteurs, zones de gestion de précision et rapports géospatiaux ne doivent pas être ajoutés automatiquement à V1 » | Fiche parcelle limitée au module Sol |
| CDC V1, §12.2 | Le SMS n'est « pas automatiquement requis pour les parcours V1 » | Consentement SMS (§P3-3) |
| Feuille de route V1-V5, §9 | Marketplace et Transport : « Préparation » en V1, « Opérationnel » en V2 | Rien à livrer en V1 |
| `backend/docs/REQUIREMENTS.md` | Exigences numérotées par version : SOIL-01 à 03 en V1 ; TRP, ORD et BIL en V2 ; SYNC en V3 | Classement de chaque écart |

**Backend :** aucun fichier de code n'a été modifié. Seule la matrice générée `backend/docs/REQUIREMENTS.md` a été régénérée (§P3-4).

## P3-1. Méthode et nature des preuves

1. **Core API réel.**
   - Adresse : `http://127.0.0.1:4000/api/v1`. C'est le Backend local du dépôt, branché sur la base Supabase réelle ; c'est aussi l'URL de l'APK preview.
   - Chaque chemin appelé par les clients Web et Mobile a été sondé **sans jeton** : `401` signifie que la route est montée, `404 « Route introuvable »` qu'elle est absente.
   - Sans jeton, aucune écriture n'est possible. Aucune route publique n'a été appelée en écriture.
2. **Relevé écran par écran.** Chaque appel `xxxApi.méthode()` d'un écran est relié au chemin qu'il appelle, puis au résultat du sondage.
3. **Liens internes du Web.** Ils sont comparés aux 87 routes déclarées dans `App.tsx`.
4. **Tests automatisés.** Mobile, Web et Backend, sur des bancs locaux isolés (§P3-5).
5. **Non fait :**
   - connexion authentifiée au Core API par rôle, faute de compte de test fourni ;
   - test sur téléphone Android, le débogage USB n'étant pas activé (§P3-7).

## P3-2. Bugs V1 corrigés (troisième passe)

### S1 — Consentement SMS cassé sur le Web et le Mobile (tous les rôles)

- **Constat :** les écrans appellent `GET`, `POST` et `DELETE /sms/consent`, qui répondent 404 sur le Core API réel. La route n'est plus montée depuis le commit `5dc44fa`.
- **Correction :**
  - accès retirés des Notifications et des Paramètres ;
  - la route redirige vers les Notifications ;
  - l'écran est conservé en export nommé, comme le demande le plan de nettoyage (« CONSERVER-MSG »).
- **Fichiers Web :** `pages/app/SmsConsent.tsx`, `pages/app/Notifications.tsx`, `components/settings/AccountSettingsPanel.tsx`.
- **Fichiers Mobile :** `app/notifications/sms-consent.tsx`, `app/notifications/index.tsx`, `components/settings/PersonalSettings.tsx`.

### S2 — Tableau de bord Producteur Web (FARMER et rôles producteurs)

- **Constat :**
  - `GET /alerts` et `GET /lots` répondent 404 ;
  - la tuile « Alertes » affichait « RAS » en vert, une donnée inventée ;
  - le tableau affichait « 0 lot traçable » et un segment « alertes » dans l'anneau ;
  - la liste des récoltes pointait vers `/farmer/productions/:id`, une page qui n'existe pas.
- **Correction :**
  - appels V3 retirés ;
  - tuile, légende et segment « alertes » retirés ;
  - la case « Lots » est remplacée par « Productions », une donnée V1 réelle ;
  - la liste « Dernières récoltes » pointe vers `/farmer/productions`.
- **Fichier :** `apps/web/src/pages/farmer/index.tsx`.

### S3 — Tableau de bord Producteur Mobile (FARMER)

- **Constat :**
  - même tuile « Alertes » avec « RAS » ;
  - son lien ouvrait l'écran V3 `/farmer/alerts`, lui-même en erreur, puisque `/alerts` répond 404 ;
  - la carte ne chargeait que 8 parcelles, contre 20 sur le Web.
- **Correction :** même traitement que le Web (appel, tuile, légende et segment retirés) ; 20 parcelles chargées.
- **Fichier :** `apps/Mobile/src/app/farmer/(tabs)/index.tsx`.

### S4 — Fiche parcelle Web (FARMER, SUPPORT_AGENT, coopératives)

- **Constat :** les pages `/farmer/plots/:id` et `/app/plots/:id` proposaient 7 boutons vers des pages sans route, qui affichaient la page 404 du site :
  - compatibilité ;
  - rotation ;
  - plan ;
  - précision ;
  - zones ;
  - capteurs ;
  - satellite.
- **Correction :** seul le module V1 « Sol » (exigences SOIL-01 à 03) est proposé.
- **Fichiers :** `pages/farmer/Plots/Detail.tsx`, `pages/app/PlotDetail.tsx`.

### S5 — Fiche parcelle Mobile (FARMER)

- **Constat :** les mêmes 7 boutons ouvraient des écrans V3.
  - 4 appellent des routes qui répondent 404 : zones, précision, satellite, capteurs.
  - 3 appellent des routes V3 encore montées.
- **Correction :** seul « Analyses de sol » est proposé, comme sur le Web. Les écrans V3 sont conservés, mais plus rien n'y mène.
- **Fichier :** `app/farmer/plots/[id].tsx`.

### S6 — Site public Web (visiteurs)

- **Constat :**
  - dans le pied de page, « Catalogue de données » (`/public/data`) et « Traçabilité d'un lot » (`/public/lots/demo`) n'ont pas de route ;
  - « Agriculture par pays », « Pays et cultures » et l'entrée d'en-tête « Cultures en RDC » ouvrent une page en erreur, car `/insights` répond 404.
- **Correction :** liens retirés (colonne « Données » du pied de page et entrée de l'en-tête).
- **Fichiers :** `components/layout/Footer.tsx`, `components/layout/Header.tsx`.

### S7 — Site public Mobile (visiteurs)

- **Constat :**
  - l'entrée « Projets » (barre de navigation, pied de page, index public, Actualités) ouvre un écran en erreur, car `/projects` répond 404 (module V4) ;
  - « Pays et langue » ouvrait la fiche pays, qui appelle `/insights` (404).
- **Correction :** entrées de navigation retirées ; les lignes pays deviennent informatives, comme sur le Web.
- **Fichiers :** `components/public-site/Navbar.tsx`, `PublicFooter.tsx`, `app/public-site/index.tsx`, `app/actualites.tsx`, `app/public-site/country-language.tsx`.

### S8 — Matrice d'exigences (documentation)

- **Constat :** `REQUIREMENTS.md` affichait 223 exigences couvertes sur 223. Le même générateur, relancé sur le code réel, donne **101/223**, dont **71/73 pour la V1**.
- **Correction :** matrice régénérée par `scripts/check-requirements.mjs --md`, séparateurs normalisés en `/`. Aucune exigence modifiée.
- **Fichier :** `backend/docs/REQUIREMENTS.md`.

### S9 — Rapport de la seconde passe

- **Constat :** la partie 2 qualifiait l'échec de `home.test.tsx` d'« antérieur », sans preuve.
- **Correction :** preuve établie et constat corrigé (§P3-5).

### Bilan

Après correction, **aucun** écran V1 n'appelle plus une route absente, à deux exceptions près laissées à votre arbitrage (§P3-10, A1 et A2). C'est vérifié par le sondage du Core API réel et par les tests `perimetre-v1` (Web et Mobile).

## P3-3. Consentement SMS — décision documentée

Pièces examinées :

- **CDC V1 « Fondation » :** il ne mentionne pas le consentement SMS. Son §12.2 indique que le SMS n'est « pas automatiquement requis pour les parcours V1 », et son §3.2 ne prévoit que l'OTP SMS « lorsque le parcours est activé ».
- **Matrice d'exigences :** aucune exigence V1 ne porte sur le consentement SMS. AUTH-03 (OTP SMS) est en V1 et reste fonctionnel (`/auth/send-otp`).
- **Usage réel du consentement :** il autorise les alertes agronomiques par SMS (`ALERT_PURPOSE = 'ALERT'`), une fonction V3 (alertes ; le CDC V3 traite la « gestion des consentements »).
- **Plan de retrait, §3.1 :** `smsDelivery.routes.js` y est classé V3 et n'est jamais chargé.
- **Seul argument contraire :** la feuille de route (§4.2) place le pilier P15 « Communication » en V1, au niveau « Base ». La formulation est générale et ne cite pas le consentement SMS.

**Conclusion :** le consentement SMS est hors V1. Ses accès sont donc désactivés proprement (S1).

La case « Autoriser les communications SMS » des préférences de compte est conservée : elle est enregistrée par `PATCH /me`, une route V1.

Si vous décidez que le consentement SMS relève de la V1, il faudra remonter `/sms` côté Backend. Je ne l'ai pas fait, conformément à votre consigne.

## P3-4. NFR-04 et NFR-07 — matrice d'exigences

### NFR-04 « Pas de survente sous concurrence » (classée V1) — À ARBITRER

- L'implémentation citée, `market/orders/orders.service.js`, a été supprimée le 24/11.
- La seule citation restante, « 5 Mo (NFR-04) » dans `media.schema.js`, est une erreur d'étiquette : elle concerne la limite de taille d'un média.
- La survente n'existe qu'avec des commandes, qui relèvent de la V2.
- **À décider :** reclasser NFR-04 en V2, ou indiquer l'exigence V1 visée.

### NFR-07 « Temps réel en lecture seule » (classée V1) — À ARBITRER

- L'implémentation citée, `channels/channels.service.js`, a été supprimée.
- Depuis le commit `a7a27e5` (24/11), le temps réel écrit en base : l'évènement `send_message` crée un message via `postMessage`.
- Le test V1 passe quand même, car il ne cherche que des appels Prisma directs dans `realtime/index.js`.
- **À décider :** la messagerie par socket, qui doit être préservée, contredit l'exigence telle qu'elle est rédigée.

Faute de correspondance exacte pour ces deux exigences, je ne les ai **pas** modifiées.

## P3-5. Tests exécutés (commandes et résultats réels)

### Mobile

| Commande | Résultat |
|---|---|
| `node --experimental-strip-types --no-warnings --test tests/*.test.mts` | **322/322** réussis, 0 ignoré (19 fichiers) |
| `npx tsc --noEmit` | OK |
| `npx expo export --platform android` (sortie hors dépôt) | OK : 2 692 modules, bundle Hermes de 10 Mo |

### Web

| Commande | Résultat |
|---|---|
| `npm run typecheck` | OK |
| `npx vitest run` | **61/62**. Seul échec : `home.test.tsx`, « au moins 15 sections » |
| `npx vitest run tests/perimetre-v1.test.ts` | 5/5 |

### Backend

| Commande | Résultat |
|---|---|
| `npm run check` | OK |
| `npm run check:perms` | OK : 0 permission manquante (51 utilisées, 152 définies) |
| `npm run check:fields` | OK : 0 problème |
| `npm run check:mounts` | **Échec** (détail ci-dessous) |
| `npm run check:req` | 101/223 ; V1 : 71/73 (NFR-04 et NFR-07 manquantes) |
| `npm run test:unit` (104 fichiers) | 893 tests : 643 réussis, **248 échecs**, 2 ignorés (détail ci-dessous) |
| 27 suites E2E V1 (liste `test:e2e`, PostgreSQL embarqué local) | voir §P3-5 bis |

Détail de `check:mounts` :

- le contrat OpenAPI décrit 260 opérations sans implémentation, issues des modules supprimés ;
- 7 routes V1 n'ont pas de contrat, dont `/me/export`, `/notifications/register-token`, `/notifications/send-test` et `/public/organizations/:slug`.

Détail des 248 échecs de `test:unit` :

- tests de modules V2-V5 supprimés : 30 fichiers ne se chargent plus, et des routes comme `/listings`, `/agronomic-ranges`, `/iot` ou `/sms` répondent 404 ;
- seuils figés avant le 24/11 : `surfacePublique` (≥ 340 routes) et `webLinks` ;
- **deux fichiers V1 ne se chargent plus** : `families-v1.integration`, qui importe `exports.service.js` (V4), et `auditLot1`, qui importe `channels.service.js`.

### Isolation des tests Backend

- `DATABASE_URL`, `DIRECT_URL` et `SUPABASE_URL` sont forcés vers `127.0.0.1:1`, une adresse injoignable.
- SMS et e-mail sont en mode « console ». Les clés Twilio et Resend sont vidées.
- `dotenv` n'écrase pas une variable déjà posée : aucun test ne pouvait atteindre la base Supabase réelle ni un service externe.
- Les E2E utilisent un PostgreSQL embarqué temporaire, dans le scratchpad, supprimé après usage.

### `home.test.tsx` — preuve de l'origine de l'échec

Méthode : des copies de `apps/web` ont été extraites par `git archive HEAD`, hors du dépôt, sans aucune opération Git sur celui-ci.

| Configuration | Résultat |
|---|---|
| A — `HEAD` (`0676118`) pur | 5/5 |
| B — `HEAD` + toutes mes modifications Web, avec le `Home.tsx` du commit | 5/5 ; 57/57 sur l'ensemble de la suite chargée |
| Copie de travail actuelle, avec le `Home.tsx` réécrit par l'autre contributeur (non committé, +565/−578 lignes) | 4/5 |

**Conclusion :** l'échec vient de la réécriture **en cours** de `Home.tsx` par l'autre contributeur. Il n'existait pas au commit `HEAD`. Je n'ai pas touché à ce fichier.

### Tests modifiés, avec justification

- **`apps/Mobile/tests/public-navigation.test.mts`** : `/projets` passe de « exigé » à « interdit » dans la barre publique. Cet écran relève de la V4 et `/projects` répond 404 sur le Core API réel. C'est un durcissement : la même règle s'applique déjà à `/marches`, `/tenders` et `/prices`.
- **`apps/Mobile/tests/dashboard-parity.test.mts`** : l'équivalence de carte `lotsTracabiliteEnCours → recoltes` devient `dernieresRecoltesEnregistrees → recoltes`, puisque le Web n'affiche plus de lots. Aucune exigence n'est relâchée.

### Tests ajoutés

- `apps/Mobile/tests/perimetre-v1.test.mts` (6 tests) et `apps/web/tests/perimetre-v1.test.ts` (5 tests).
- Ils lisent les préfixes réellement montés par `backend/src/routes/index.js`.
- Ils échouent dans trois cas :
  - un écran V1 appelle une route absente ;
  - un lien mène à un écran hors V1 ;
  - un lien Web interne est mort.
- Les exceptions sont listées dans une liste fermée (À ARBITRER, §P3-10).
- Leur première exécution a détecté des liens `/projets` restants : les tests détectent bien les écarts.

### P3-5 bis. E2E V1 du Backend

Banc : PostgreSQL embarqué local, stub GoTrue, API complète, avec l'isolation décrite plus haut. Les 27 suites viennent de la liste `test:e2e`, sans les suites V2 à V5.

**Première exécution (enchaînée) :** 217 tests, dont 125 réussis, 85 échecs, 4 ignorés et 3 « à faire ».

- 73 de ces échecs ont une même cause : `initdb: directory … exists but is not empty`.
- Le harnais partage un seul dossier PostgreSQL entre toutes les suites ; une suite terminée sans nettoyage fait échouer toutes les suivantes.
- C'est un **défaut du banc** de test, pas du code testé.

**Reprise :** les 12 suites touchées ont été relancées une par une, chacune avec un dossier neuf.

| Suite | Tests | Réussis | Échecs | Ignorés / à faire |
|---|---|---|---|---|
| stabilisationV1 | 6 | 6 | 0 | — |
| realtimeStabilisation | 7 | 7 | 0 | — |
| revueContradictoireV1 | 25 | 18 | 0 | 4 / 3 |
| transactionsV1 | 5 | 5 | 0 | — |
| revocationSocketsV1 | 6 | 6 | 0 | — |
| syncMobileV1 | 6 | 6 | 0 | — |
| push | 8 | 8 | 0 | — |
| pushFcmNotifications | 8 | 8 | 0 | — |
| verifyEmail | 10 | 10 | 0 | — |
| curseurStableS2 | 2 | 2 | 0 | — |
| journeys | 17 | 11 | **6** | — |
| adminOperations | 2 | 0 | **2** | — |

Les 15 autres suites ont réussi dès la première exécution : 115 tests sur 115. Elles couvrent notamment `analyseComplementaireV1`, `piecesJointesV1`, `idempotenceV1`, `auditLot3`, `calls`, `ecranDiscussionV1`, `contratClientMobileV1`, `completenessByRole`, `adminSettings`, `adminMonitoring`, `adminNotifications`, `adminSecurity`, `adminUsers`, `mfaLogin` et `otpVerification`.

**Total consolidé : 217 tests — 202 réussis, 8 échecs, 4 ignorés, 3 « à faire ».**

Analyse des 8 échecs, tous dus à des routes V2 à V5 supprimées :

- **`journeys`** : parcours MKT-01/ORD-01, LOT-01, SYNC-01/02, DR-01/02, API-01/02 et MKT-06. Les routes `/listings`, `/lots`, `/sync`, `/dataroom` et `/api-clients` répondent 404.
- **`adminOperations`** : le premier test crée une annonce via `/listings`. Le second, la vérification approuvée puis la suspension refusée (V1), échoue parce qu'il attend cette annonce dans la file de modération.
  - Conséquence : **le parcours V1 d'opérations de vérification n'est plus exercé en E2E** (P1, §P3-11).

Les 4 tests ignorés concernent l'ancien mécanisme d'idempotence, remplacé ; ils renvoient vers `idempotenceV1`. Les 3 tests « à faire » sont les anomalies documentées W11, W12 et S2.

## P3-6. Connexion au Core API réel

| Vérifié | Résultat |
|---|---|
| Disponibilité | `GET /health` → 200, `status: ok`, version `1.0.0-V1` |
| Client Web (305 chemins) | 130 montés. **161 méthodes** visent des routes absentes ; après correction, **aucune** n'est appelée par un écran V1, hors §P3-10 A1 |
| Client Mobile (297 chemins) | 123 montés. **160 méthodes** visent des routes absentes ; **aucune** n'est appelée par un écran V1 accessible (les écrans hors V1 conservés n'ont plus de lien) |
| Protection | Toutes les routes privées sondées répondent **401** sans jeton |
| **Non vérifié** | Connexion réelle, données par rôle et permissions avec jeton, faute de compte de test fourni. La lecture directe de la base a été refusée par le contrôle de permissions ; je ne l'ai pas contournée |

## P3-7. Android réel — UNVERIFIED — DEVICE

| Élément | État |
|---|---|
| Appareil détecté | **Redmi 13C**, branché en USB en mode transfert de fichiers (MTP) et connecté en Bluetooth |
| Outils | Android platform-tools 37.0.3 (`adb` 1.0.41), téléchargés depuis Google dans le scratchpad |
| `adb devices` | **Vide** : débogage USB non activé, empreinte RSA non acceptée |
| APK | `6c7c6896`, de la seconde passe. **Elle ne contient pas les corrections de la partie 3.** Un nouveau build EAS sera nécessaire avant le test sur appareil ; il n'est pas lancé, faute d'appareil pour l'installer |
| Core API visé par l'APK | `http://192.168.100.132:4000/api/v1` (ce PC, sur le réseau local) |
| Rôles testés sur appareil | **Aucun** |

Aucun résultat « Device PASS » n'est déclaré.

## P3-8. Hors ligne — matrice

Niveau de preuve :

- la logique de la file d'écritures est couverte par `tests/offline-writes.test.mts` : ordre FIFO, nouvel essai, garde de conflit, fusion des modifications, classement des erreurs ;
- côté Backend, par les E2E `syncMobileV1` et `idempotenceV1` ;
- **aucun scénario en mode avion n'a été joué sur appareil.**

| Fonction | Statut |
|---|---|
| Profil personnel (`PATCH /me` : `/profil`, `/farmer/profile`, `/professional/profile`) | **PASS — AUTOMATED ONLY** (file d'attente et garde de conflit) |
| Organisation (`PATCH /organizations/:id` : profil, paramètres) | **PASS — AUTOMATED ONLY** |
| Création d'exploitation, de parcelle, de production (`POST /farms`, `/plots`, `/productions`) | **PASS — AUTOMATED ONLY** (créations jamais fusionnées, clé d'idempotence) |
| Parcelle sur une exploitation créée hors ligne | **PARTIAL** : dépendance exploitation → parcelle (audit précédent) |
| Messagerie (file d'envoi, rejeu idempotent) | **PASS — AUTOMATED ONLY**. Anomalie **S2** ouverte : un message peut être perdu avec le curseur temporel (`todo` de la revue contradictoire) |
| Avertissement à la déconnexion quand des écritures sont en attente | **PASS — AUTOMATED ONLY** |
| Vérification (dépôt de pièces), médias, administration, invitations de membres, authentification, MFA | **ONLINE-ONLY** |
| Synchronisation générique `/sync` (exigences SYNC-01 à 05) | **NOT APPLICABLE** : V3, route absente |
| Comportement réel en mode avion, fermeture puis réouverture, retour du réseau | **UNVERIFIED — DEVICE** |

## P3-9. Matrice finale des 25 rôles

Légende :

- **AUTO** = PASS — AUTOMATED ONLY (code et tests) ;
- **VIS** = PASS — VISUAL WEB ONLY. Ces captures datent de la seconde passe et sont antérieures aux corrections S2 à S7 ;
- **DEV** = UNVERIFIED — DEVICE.

Pour tous les rôles, les routes ont été vérifiées sur le Core API réel, mais sans jeton : faute de compte, aucune donnée par rôle n'a été vérifiée.

| Rôle | Espace V1 (Web ↔ Mobile) | Dashboard | Profil (pro) | Navigation | Permissions | Résultat |
|---|---|---|---|---|---|---|
| SUPER_ADMIN | Admin | AUTO, VIS | Profil | AUTO | AUTO | **PARTIAL** (Conformité, A1) · DEV |
| ADMIN | Admin | AUTO | Profil | AUTO | AUTO | **PARTIAL** (A1) · DEV |
| MODERATOR | Admin (sans « Gérer les comptes ») | AUTO | Profil | AUTO | AUTO | **PARTIAL** (A1, si sa permission affiche l'entrée) · DEV |
| SUPPORT_AGENT | Producteur (groupe PRODUCER) | AUTO | Profil | AUTO | AUTO | AUTO · DEV |
| FARMER | Producteur | AUTO, VIS (avant S2) | Profil producteur | AUTO | AUTO | AUTO · DEV |
| COOPERATIVE_ADMIN | Organisation | AUTO, VIS | Profil + pro | AUTO | AUTO | AUTO · DEV |
| COOPERATIVE_MEMBER | Organisation (sans « Inviter un membre ») | AUTO, VIS | Profil + pro | AUTO | AUTO | AUTO · DEV |
| AGRICULTURAL_COMPANY | Organisation | AUTO, VIS | Profil + pro | AUTO | AUTO | AUTO (présentation différente, mêmes données) · DEV |
| BUYER | Mon espace | AUTO, VIS | Profil + pro | AUTO | AUTO | AUTO · DEV |
| SUPPLIER | Mon espace | AUTO, VIS | Profil + pro | AUTO | AUTO | AUTO · DEV |
| TRANSPORTER | Mon espace | AUTO, VIS | Profil + pro | AUTO | AUTO | AUTO · DEV. Transport : NOT APPLICABLE (V2) |
| AGRONOMIST | Mon espace | AUTO | Profil + pro (conservé) | AUTO | AUTO | AUTO · DEV |
| INVESTOR | Mon espace | AUTO, VIS | Profil | AUTO | AUTO | AUTO · DEV. Investissement : NOT APPLICABLE (V4) |
| LAB_PARTNER | Mon espace | AUTO | Profil + pro | AUTO | AUTO | AUTO · DEV |
| VERIFIER | Aucun espace métier → `/espace` | AUTO | Profil | AUTO | AUTO | AUTO · DEV |
| API_CLIENT | Mon espace | AUTO | Profil | AUTO | AUTO | AUTO · DEV |
| PUBLIC_USER | Mon espace | AUTO | Profil | AUTO | AUTO | AUTO · DEV |
| COUNTRY_ADMIN | Aucun espace métier → `/espace` | AUTO | Profil | AUTO | AUTO | AUTO · DEV |
| DATA_STEWARD | Aucun espace métier → `/espace` | AUTO | Profil | AUTO | AUTO | AUTO · DEV |
| STUDENT, PROFESSOR, RESEARCHER, UNIVERSITY_ADMIN, LIBRARIAN, ACADEMIA_ADMIN (6 rôles, vérifiés un par un par `roles-parite-fonctionnelle`) | Aucun espace métier → `/espace` (Academia : fondations seulement en V1) | AUTO | Profil | AUTO | AUTO | AUTO · DEV |

Aucun rôle n'est **FAIL**. Aucun n'est **PASS — VERIFIED** : il faudrait pour cela un compte réel et un appareil.

## P3-10. Sécurité et permissions

| Constat | Statut |
|---|---|
| Routes privées : 401 sans jeton (sondage réel). `check:perms` : 0 permission utilisée sans définition | Conforme (vérifié sans jeton) |
| Actions masquées côté client **et** refusées côté serveur : action d'espace, dépôt de vérification, parcelles | AUTO (parties 2 et 3). Refus avec jeton **non vérifié**, faute de compte |
| **Routes V3 encore montées** dans le Core API V1 : `/plots/:id/suitability`, `/rotation-plans`, `/farming-plans` et `/yield-estimates`, protégées par jeton | À ARBITRER : Backend non modifié (plan de retrait, lot P3) |
| Offres groupées `/cooperatives/:id/group-offers` : classées V2 par le plan de retrait, mais lues par les deux tableaux de bord Organisation | À ARBITRER |
| Temps réel qui écrit en base (NFR-07) | À ARBITRER (§P3-4) |
| 101 permissions définies et inutilisées (V2-V5) | P3 : nettoyage (plan de retrait, lot P5) |

**Points laissés à votre arbitrage :**

- **A1 — Page Admin « Conformité pays » (Web).** Elle figure dans le menu SuperAdmin et appelle `/certifications`, qui relève de la V3 et répond 404. L'écran Mobile du même nom affiche un texte RGPD statique. Je n'ai pas modifié le parcours SuperAdmin, conformément à votre consigne.
- **A2 — Accroches marketing vers « Projets » (V4).**
  - Mobile : accueil public (carrousel, sections, `lib/platform.ts`).
  - Web : `lib/platform.ts` et l'accueil `Home.tsx`, qui appartient à l'autre contributeur.
  - Décision de contenu ouverte (plan de nettoyage, §11.5).
- **A3 — Lien `/public/map`** (en-tête et pied de page Web). La page `MapPage.tsx` est en cours d'écriture chez l'autre contributeur et n'est pas encore routée.

## P3-11. Anomalies restantes, par priorité

### P0

Aucun bug bloquant n'est confirmé dans le code V1 testé. Ce qui **bloque la validation**, c'est l'absence de tests sur appareil et de tests authentifiés par rôle (§P3-12).

### P1

- A1 : la page « Conformité » du Web est en erreur dans le menu SuperAdmin.
- Contrat OpenAPI incohérent (`check:mounts`) : 260 opérations sans implémentation et 7 routes V1 non documentées (critère A14 du CDC V1). Le régénérer modifie le contrat d'API : votre autorisation est nécessaire.
- Deux fichiers de tests V1 ne se chargent plus (`families-v1.integration`, `auditLot1`) : leurs vérifications V1 ne sont plus exécutées.
- Le test E2E `adminOperations` (vérification approuvée puis suspension refusée, V1) dépend d'une annonce créée via `/listings` (V2) : le parcours V1 n'est plus testé.
- Harnais E2E : un seul dossier PostgreSQL partagé entre les suites. Une suite interrompue fait échouer toutes les suivantes (73 faux échecs à la première exécution).
- NFR-04 et NFR-07 (§P3-4).
- Anomalies de la revue contradictoire, restées en `todo` :
  - S2 : un message peut être perdu avec le curseur temporel de synchronisation ;
  - W11/W12 : délai de révocation lors d'une modification directe en base.

### P2

- A2 et A3 : contenus et liens publics.
- Routes V3 encore montées (§P3-10).
- Points repris de la partie 2 :
  - résumé de la page Rapports Admin ;
  - index `/admin` présenté en onglets sur Mobile au lieu d'une grille ;
  - recherche sur la carte ;
  - cases « disponible » et « publication publique » du profil professionnel Mobile ;
  - dépendance exploitation → parcelle hors ligne.
- Tests Backend aux seuils figés avant le 24/11 (`surfacePublique`, `webLinks`), et 30 fichiers de tests V2-V5 qui ne se chargent plus (plan de nettoyage, lot S5).

### P3

- Méthodes de client vers des routes absentes, inutilisées : 161 sur le Web, 160 sur le Mobile.
- Écrans Mobile V2-V5 conservés sans accès (lot S7).
- 101 permissions inutilisées.

## P3-12. Éléments bloqués — intervention requise

1. **Téléphone :** sur le Redmi 13C, activer *Options pour les développeurs → Débogage USB* (et, sur MIUI/HyperOS, « Installer via USB »), puis accepter l'empreinte RSA à l'écran.
2. **Comptes de test réels par rôle**, fournis hors du dépôt :
   - au minimum SUPER_ADMIN, FARMER, COOPERATIVE_ADMIN, COOPERATIVE_MEMBER, AGRICULTURAL_COMPANY, BUYER, SUPPLIER, TRANSPORTER, INVESTOR, AGRONOMIST, et un rôle sans espace ;
   - un compte rattaché à deux organisations, pour tester le sélecteur.
3. **Nouveau build APK** depuis le code de la partie 3 (EAS, profil `preview`), à lancer avec votre accord une fois l'appareil disponible.
4. **Arbitrages :**
   - A1, A2, A3 ;
   - NFR-04 et NFR-07 ;
   - régénération du contrat OpenAPI ;
   - routes V3 encore montées.

## P3-13. Verdict de la troisième passe

- **Corrigé et prouvé par les tests :**
  - aucun écran V1 accessible n'appelle plus une route absente du Core API V1 ;
  - aucun lien interne du Web n'est mort, hors A2 et A3 laissés à votre arbitrage ;
  - les données inventées du tableau de bord Producteur (« RAS », « 0 lot ») ont disparu des deux applications ;
  - le consentement SMS, hors V1, est désactivé proprement.
- **Testé :**
  - Mobile 322/322 ;
  - Web 61/62, avec la cause de l'échec prouvée ;
  - Backend V1 : E2E 202 réussis sur 217, les 8 échecs relevant de routes V2 à V5 ; contrôles statiques (§P3-5 et §P3-5 bis) ;
  - vérification de types et bundle Android.
- **Non validé :** test sur appareil Android (**UNVERIFIED — DEVICE** pour les 25 rôles) et parcours authentifiés sur le Core API réel.
- **Parité Web ↔ Mobile V1 :** **PASS — AUTOMATED ONLY**. Elle n'est **pas** déclarée vérifiée.
