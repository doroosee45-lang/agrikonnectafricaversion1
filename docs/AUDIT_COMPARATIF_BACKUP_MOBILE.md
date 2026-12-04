# AUDIT COMPARATIF — BACKUP MOBILE `Mobile_src_backup_20261031_1901` vs `apps/Mobile/src`

| Élément | Valeur |
|---|---|
| Nature | Analyse comparative **en lecture seule**. **Aucune intégration effectuée.** |
| Date | 2026-12-03 |
| Demande | Rectification de D-C10 : examiner le backup et n'en intégrer que les éléments utiles dans `apps/Mobile/`, sans conserver de second dossier |
| Statut | Rapport livré. **J'attends votre autorisation fichier par fichier.** CA7 reste interdite et la Phase 2 V1 reste ouverte. |

---

## 1. Synthèse

| Catégorie | Nombre | Recommandation |
|---|---|---|
| Fichiers **identiques** au Mobile actif | **17** | Doublons : rien à intégrer |
| Fichiers **différents** du Mobile actif | **137** | **Conserver la version active** dans tous les cas. Le backup est une version **plus ancienne**, et 19 de ces fichiers portent des corrections des commits V1 récents. |
| Fichiers présents **uniquement dans le backup** | **125** | **Ne rien intégrer** : 118 ont été supprimés volontairement lors de l'isolation V1 ou de la remédiation Phase 2, et 7 font doublon avec des routes ou modules actifs |
| Fichiers présents **uniquement dans le Mobile actif** | **120** (sur 274) | Travail postérieur au backup : messagerie, appels, hors-ligne, rôles, etc. À conserver tels quels. |
| **Fichiers recommandés pour intégration** | **0** | — |

**Conclusion.** Le backup est **entièrement dépassé** par `apps/Mobile/src`. Il n'apporte aucun élément utile à intégrer. Toute intégration :
- ferait **régresser** des fichiers corrigés depuis (i18n, remédiation Phase 2 `5dcd636`, décisions de vérification `a057385`) ;
- ou **réintroduirait** des écrans V2-V5 retirés volontairement (Marketplace, investissement, international, IA, lots, appels d'offres…), ce qui contredit l'isolation V1 et l'interdiction de modifier Marketplace ;
- ou créerait des **routes expo-router en double**.

La seule action utile qui reste est de **retirer le backup de l'arbre de travail**, sur votre autorisation (§7). Son contenu reste récupérable dans l'historique Git (commit `e10e28c`).

---

## 2. Constat préalable : le dossier a été déplacé une deuxième fois

| Moment | Emplacement du backup |
|---|---|
| Commit `e10e28c` (suivi par Git) | `apps/Mobile_src_backup_20261031_1901/` |
| Passe précédente (état H du complément final) | `Mobile_src_backup_20261031_1901/` (racine du dépôt) |
| **Début de la présente passe** | **`apps/Mobile/Mobile_src_backup_20261031_1901/`** (non suivi) |

Je ne suis à l'origine d'aucun de ces déplacements. Intégrité vérifiée à l'emplacement actuel : **279 fichiers**, **0 fichier absent ou différent** des blobs de `HEAD:apps/Mobile_src_backup_20261031_1901/`, **aucun fichier en plus**.

### 2.1 Conséquence mesurée : le contrôle de types Mobile est cassé

`apps/Mobile/tsconfig.json` inclut `"**/*.ts"` et `"**/*.tsx"`, et n'exclut que `node_modules` et `dist`. Le backup placé **dans** `apps/Mobile/` est donc compilé avec le projet.

| Commande (lecture seule, `--noEmit`) | Résultat |
|---|---|
| `npx tsc --noEmit -p apps/Mobile` | **code 2, 528 erreurs** |
| Erreurs **dans le backup** | **528**, réparties dans 117 fichiers |
| Erreurs **hors backup** (`src/`, `tests/`…) | **0** |
| Codes principaux | `TS7006` (335, paramètres `any` implicites), `TS2305` (102, exports disparus de `@/services/api/...`), `TS18046` (42), `TS2339` (25), `TS2724` (5), `TS2322` (5) |

Le code actif reste sain (0 erreur). En revanche, **tant que le backup reste dans `apps/Mobile/`, la porte `tsc` du Mobile échoue.** Un build EAS enverrait aussi ce dossier : il n'est pas ignoré par Git et il n'y a pas de `.easignore`.

---

## 3. Méthode (lecture seule)

- **Correspondance des chemins.** `apps/Mobile/Mobile_src_backup_20261031_1901/<x>` est comparé à `apps/Mobile/src/<x>`. Les deux arborescences ont la même structure (`app/`, `components/`, `hooks/`, `i18n/`, `lib/`, `services/`, `store/`, `theme/`).
- **Identité.** Comparaison par `git hash-object`, qui normalise les fins de ligne. J'ai vérifié qu'**aucune** des 137 différences ne tient seulement aux espaces ou aux fins de ligne (`git diff --no-index -w --ignore-cr-at-eol --quiet` : 0 fichier).
- **Ancienneté.**
  - Fichiers du backup datés des 2026-10-30 (263) et 2026-10-31 (16).
  - Le commit racine `e10e28c` (2026-11-24, « backup: état complet avant isolation stricte V1 ») contient à la fois le backup et `apps/Mobile/src`. 254 des 279 fichiers y **diffèrent déjà** du backup ; seuls 18 sont égaux.
  - Le backup est donc antérieur à l'état suivi le plus ancien de `src/`.
  - Un seul fichier du backup (`hooks/usePublicData.ts`) correspond exactement à une version passée du fichier actif (`e10e28c`).
- **Corrections récentes.** Pour chaque fichier différent, je relève le nombre de commits sur le fichier actif depuis `e10e28c`, et sa présence dans `5dcd636`, `a057385`, `3b82324` ou `1dbbb3e`.
- **Fichiers du backup seul.** Je relève le commit qui a supprimé le chemin dans `src/` (`git log --diff-filter=D`), et je vérifie que les imports `@/…` se résolvent dans `src/`.
- **Exports perdus.** Je liste les exports présents dans le backup mais absents du fichier actif.
- **Garde-fou du périmètre.** Le test `apps/Mobile/tests/perimetre-v1.test.mts` vérifie qu'aucun écran V1 n'appelle une route absente du Core API V1 et qu'aucun lien ne mène aux écrans V2-V5.

Script utilisé (hors dépôt, lecture seule) : `scratchpad/audit_backup.sh`.

---

## 4. Analyse par catégorie

### 4.1 Fichiers identiques (17) : aucune action

Ces fichiers sont déjà présents à l'identique dans `src/`. Les intégrer ne changerait rien.

### 4.2 Fichiers différents (137) : la version active est plus récente

| Indicateur | Valeur |
|---|---|
| Fichiers actifs modifiés **après** `e10e28c` | 77 (1 à 9 commits chacun) |
| Fichiers actifs inchangés depuis `e10e28c` (ils diffèrent déjà du backup au commit racine) | 60 |
| Fichiers actifs touchés par les **commits V1 récents** | **19** : 18 par `5dcd636`, 2 par `a057385` (dont `services/api/types.ts`, touché par les deux). Liste : `app/a-propos.tsx`, `app/admin/reports.tsx`, `app/admin/verifications.tsx`, `app/farmer/plots/create.tsx`, `app/farmer/profile.tsx`, `app/organization/create.tsx`, `app/organization/member-import.tsx`, `app/organization/profile.tsx`, `app/public-site/a-propos.tsx`, `components/public-site/home/ClosingSections.tsx`, `components/public-site/home/DataSections.tsx`, `hooks/usePublicData.ts`, `lib/config.ts`, `lib/platform.ts`, `services/api/endpoints.ts`, `services/api/http.ts`, `services/api/types.ts`, `services/query.ts`, `services/realtime.ts` |
| Nature typique de l'écart | L'actif a internationalisé les textes (`t('ui.…')` à la place de chaînes en dur ; exemple vérifié : `app/auth/mfa.tsx`), consolidé le thème et l'API, et ajouté des contrôles. Dans la plupart des fichiers, l'actif est plus long (colonne « actif − backup »). |

**Exports présents dans le backup mais absents de l'actif** (seul risque apparent de perte fonctionnelle) :

| Fichier | Exports absents de l'actif | Analyse |
|---|---|---|
| `services/api/endpoints.ts` | `agronomicRangeApi`, `aiApi`, `alertApi`, `anomalyApi`, `apiClientApi`, `certificationApi`, `exportApi`, `geoApi`, `insightsApi`, `inventoryApi`, `investApi`, `iotApi`, `listingApi`, `lotApi`, `orderApi`, `precisionApi`, `priceApi`, `projectApi`, `projectDataApi`, `recommendationApi`, `requestApi`, `reviewApi`, `satelliteApi`, `seasonApi`, `smsConsentApi`, `syncApi`, `tenderApi`, `transportApi`, `weatherApi` | Clients des modules **V2-V5**, retirés volontairement. `perimetre-v1.test.mts` indique que le Core API V1 répond 404 sur `/sms`, `/alerts`, `/lots`, `/projects`, `/insights`… Les réintroduire créerait des appels vers des routes inexistantes. |
| `services/api/types.ts` | `PublicLot` | Traçabilité des lots (V2+) |
| `hooks/usePublicData.ts` | `usePublicLot` | Idem. L'actif = version `e10e28c` moins 12 lignes, retirées par `5dcd636`. |
| `components/public-site/home/DataSections.tsx` | `TraceSection` | Idem. Fichier corrigé par `5dcd636`. |
| `lib/platform.ts` | `RELEASE_TRACK` | Retiré de l'actif ; fichier corrigé par `5dcd636` |
| `app/_layout.tsx`, `app/messages/index.tsx`, `app/notifications/sms-consent.tsx` | `RootLayout`, `Messages`, `SmsConsent` | Seul le **nom** de la fonction par défaut change ; l'écran existe dans l'actif |

→ **Aucun export du backup n'est à réintégrer dans le périmètre V1.**

### 4.3 Fichiers du backup seul (125) : ne pas intégrer

| Commit de suppression | Nombre | Domaines |
|---|---|---|
| `5dc44fa` (2026-11-24, « version 1 fondation complète ») | 62 | IA, annonces, développeurs, certifications, appareils, export, lots, commandes, projets/data room, transport, insights, international, investissement, marchés, Marketplace, prix, demandes, relecteur, appels d'offres, ventes, météo |
| `c015a47` (2026-11-24, « suppression des fichiers orphelins V2-V5 (V1 100% pur) ») | 27 | Agent, galerie, inventaire, avis, retours de saison, enquêtes, synchronisation, pages publiques annonces / lots / carte / marchés / projets / transporteurs / ventes / appels d'offres |
| `0fbbc2a` (2026-12-01, « socle V1 validé — isolé ») | 25 | Admin : plages agronomiques, usage IA, clients API, produits de données, appareils, investisseurs, lots, Marketplace, commandes, partenaires, prix, projets, règles, sync. Agriculteur : alertes et 6 écrans de parcelle (plan, précision, recommandations, rotation, satellite, capteurs, zones). Projets, agriculture par pays, `RecommendationMethod`. |
| `5dcd636` (2026-12-03, remédiation Phase 2) | 3 | `app/admin/compliance.tsx`, `app/admin/messages.tsx`, `app/admin/moderation.tsx` |
| `d7dba62` (2026-12-03, annuaire des exploitations) | 1 | `components/public-site/FarmCard.tsx` (remplacé) |
| **Jamais suivis dans `src/`** | 7 | Voir le tableau ci-dessous : **ce sont des doublons** |

**Les 7 fichiers jamais suivis entreraient en conflit avec l'architecture actuelle :**

| Backup | Équivalent actif | Effet d'une intégration |
|---|---|---|
| `app/farmer/index.tsx` | `src/app/farmer/(tabs)/index.tsx` | Deux écrans pour la route `/farmer` : **conflit expo-router** |
| `app/farmer/farms/index.tsx` | `src/app/farmer/(tabs)/farms.tsx` | Conflit sur `/farmer/farms` |
| `app/farmer/plots/index.tsx` | `src/app/farmer/(tabs)/plots.tsx` | Conflit sur `/farmer/plots` |
| `app/farmer/productions.tsx` | `src/app/farmer/(tabs)/productions.tsx` | Conflit sur `/farmer/productions` |
| `app/farmer/soil.tsx` | `src/app/farmer/(tabs)/soil.tsx` | Conflit sur `/farmer/soil` |
| `app/services.tsx` | `src/app/services/index.tsx` | Conflit sur `/services` |
| `app/service-catalog.ts` | `src/lib/service-catalog.ts` | Un module non-écran placé dans `app/` serait traité comme une route ; le module a été déplacé dans `lib/` |

Un seul fichier du backup seul a un import qui ne se résout plus : `app/farmer/plots/[id]/recommendations.tsx`, qui importe `@/components/farmer/RecommendationMethod`, lui aussi supprimé.

### 4.4 Fichiers du Mobile actif seul (120) : à conserver

Ces fichiers sont postérieurs au backup. Aucune règle ne permet de les supprimer.

| Dossier (`src/…`) | Fichiers |
|---|---|
| `src/app/` | 6 |
| `src/app/admin/` | 6 |
| `src/app/agronomist/` | 1 |
| `src/app/company/` | 1 |
| `src/app/cooperative-member/` | 1 |
| `src/app/cooperative/` | 1 |
| `src/app/farmer/` | 9 |
| `src/app/filieres/` | 1 |
| `src/app/messages/` | 2 |
| `src/app/organization/` | 3 |
| `src/app/professional/` | 2 |
| `src/app/services/` | 1 |
| `src/app/super-admin/` | 1 |
| `src/app/support/` | 1 |
| `src/components/app/` | 6 |
| `src/components/farmer/` | 1 |
| `src/components/public-site/` | 5 |
| `src/components/settings/` | 3 |
| `src/components/ui/` | 6 |
| `src/db/` | 4 |
| `src/features/calls/` | 14 |
| `src/features/messaging/` | 15 |
| `src/hooks/` | 2 |
| `src/i18n/` | 3 |
| `src/lib/` | 11 |
| `src/services/` | 12 |
| `src/theme/` | 1 |
| `src/types/` | 1 |

Liste détaillée : `comm -23` des listes de fichiers (actifs seuls = 274 − 154 communs).

---

## 5. Matrice fichier par fichier (279 fichiers du backup)

Légende : `backup/` = `apps/Mobile/Mobile_src_backup_20261031_1901/` ; `src/` = `apps/Mobile/src/`. « actif − backup +a/-b » : *a* lignes présentes seulement dans l'actif, *b* lignes présentes seulement dans le backup.

| # | Source | Cible | État | Détail | Recommandation |
|---|---|---|---|---|---|
| 1 | `backup/app/+not-found.tsx` | `src/app/+not-found.tsx` | DIFFÉRENT | actif − backup +8/-12 ; 1 commit(s) depuis la racine | CONSERVER ACTIF |
| 2 | `backup/app/_layout.tsx` | `src/app/_layout.tsx` | DIFFÉRENT | actif − backup +91/-129 ; 8 commit(s) depuis la racine | CONSERVER ACTIF |
| 3 | `backup/app/a-propos.tsx` | `src/app/a-propos.tsx` | DIFFÉRENT | actif − backup +38/-54 ; 2 commit(s) depuis la racine ; **corrections V1 : 5dcd636** | CONSERVER ACTIF |
| 4 | `backup/app/accueil.tsx` | `src/app/accueil.tsx` | IDENTIQUE | — | CONSERVER ACTIF (doublon) |
| 5 | `backup/app/actualites.tsx` | `src/app/actualites.tsx` | DIFFÉRENT | actif − backup +3/-93 ; 4 commit(s) depuis la racine | CONSERVER ACTIF |
| 6 | `backup/app/actualites/[id].tsx` | `src/app/actualites/[id].tsx` | DIFFÉRENT | actif − backup +4/-39 ; 2 commit(s) depuis la racine | CONSERVER ACTIF |
| 7 | `backup/app/admin/agronomic-ranges.tsx` | — (absent) | BACKUP SEUL | supprimé par 0fbbc2a (socle V1 isolé) | CONSERVER ACTIF (suppression volontaire) |
| 8 | `backup/app/admin/ai-usage.tsx` | — (absent) | BACKUP SEUL | supprimé par 0fbbc2a (socle V1 isolé) | CONSERVER ACTIF (suppression volontaire) |
| 9 | `backup/app/admin/api-clients.tsx` | — (absent) | BACKUP SEUL | supprimé par 0fbbc2a (socle V1 isolé) | CONSERVER ACTIF (suppression volontaire) |
| 10 | `backup/app/admin/audit.tsx` | `src/app/admin/audit.tsx` | DIFFÉRENT | actif − backup +192/-28 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 11 | `backup/app/admin/compliance.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dcd636 (remédiation Phase 2) | CONSERVER ACTIF (suppression volontaire) |
| 12 | `backup/app/admin/cooperatives.tsx` | `src/app/admin/cooperatives.tsx` | DIFFÉRENT | actif − backup +5/-4 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 13 | `backup/app/admin/countries/[code].tsx` | `src/app/admin/countries/[code].tsx` | DIFFÉRENT | actif − backup +8/-6 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 14 | `backup/app/admin/countries/index.tsx` | `src/app/admin/countries/index.tsx` | DIFFÉRENT | actif − backup +5/-3 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 15 | `backup/app/admin/crops.tsx` | `src/app/admin/crops.tsx` | DIFFÉRENT | actif − backup +109/-19 ; 1 commit(s) depuis la racine | CONSERVER ACTIF |
| 16 | `backup/app/admin/data-products.tsx` | — (absent) | BACKUP SEUL | supprimé par 0fbbc2a (socle V1 isolé) | CONSERVER ACTIF (suppression volontaire) |
| 17 | `backup/app/admin/devices.tsx` | — (absent) | BACKUP SEUL | supprimé par 0fbbc2a (socle V1 isolé) | CONSERVER ACTIF (suppression volontaire) |
| 18 | `backup/app/admin/farmers.tsx` | `src/app/admin/farmers.tsx` | DIFFÉRENT | actif − backup +4/-3 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 19 | `backup/app/admin/farms.tsx` | `src/app/admin/farms.tsx` | DIFFÉRENT | actif − backup +5/-4 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 20 | `backup/app/admin/index.tsx` | `src/app/admin/index.tsx` | DIFFÉRENT | actif − backup +28/-36 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 21 | `backup/app/admin/investors.tsx` | — (absent) | BACKUP SEUL | supprimé par 0fbbc2a (socle V1 isolé) | CONSERVER ACTIF (suppression volontaire) |
| 22 | `backup/app/admin/lots.tsx` | — (absent) | BACKUP SEUL | supprimé par 0fbbc2a (socle V1 isolé) | CONSERVER ACTIF (suppression volontaire) |
| 23 | `backup/app/admin/marketplace.tsx` | — (absent) | BACKUP SEUL | supprimé par 0fbbc2a (socle V1 isolé) | CONSERVER ACTIF (suppression volontaire) |
| 24 | `backup/app/admin/messages.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dcd636 (remédiation Phase 2) | CONSERVER ACTIF (suppression volontaire) |
| 25 | `backup/app/admin/moderation.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dcd636 (remédiation Phase 2) | CONSERVER ACTIF (suppression volontaire) |
| 26 | `backup/app/admin/monitoring.tsx` | `src/app/admin/monitoring.tsx` | DIFFÉRENT | actif − backup +185/-24 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 27 | `backup/app/admin/orders.tsx` | — (absent) | BACKUP SEUL | supprimé par 0fbbc2a (socle V1 isolé) | CONSERVER ACTIF (suppression volontaire) |
| 28 | `backup/app/admin/partners.tsx` | — (absent) | BACKUP SEUL | supprimé par 0fbbc2a (socle V1 isolé) | CONSERVER ACTIF (suppression volontaire) |
| 29 | `backup/app/admin/plots.tsx` | `src/app/admin/plots.tsx` | DIFFÉRENT | actif − backup +4/-3 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 30 | `backup/app/admin/prices.tsx` | — (absent) | BACKUP SEUL | supprimé par 0fbbc2a (socle V1 isolé) | CONSERVER ACTIF (suppression volontaire) |
| 31 | `backup/app/admin/producers.tsx` | `src/app/admin/producers.tsx` | DIFFÉRENT | actif − backup +4/-3 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 32 | `backup/app/admin/productions.tsx` | `src/app/admin/productions.tsx` | DIFFÉRENT | actif − backup +4/-3 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 33 | `backup/app/admin/projects.tsx` | — (absent) | BACKUP SEUL | supprimé par 0fbbc2a (socle V1 isolé) | CONSERVER ACTIF (suppression volontaire) |
| 34 | `backup/app/admin/reports.tsx` | `src/app/admin/reports.tsx` | DIFFÉRENT | actif − backup +42/-11 ; 1 commit(s) depuis la racine ; **corrections V1 : 5dcd636** | CONSERVER ACTIF |
| 35 | `backup/app/admin/rules.tsx` | — (absent) | BACKUP SEUL | supprimé par 0fbbc2a (socle V1 isolé) | CONSERVER ACTIF (suppression volontaire) |
| 36 | `backup/app/admin/settings.tsx` | `src/app/admin/settings.tsx` | DIFFÉRENT | actif − backup +62/-16 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 37 | `backup/app/admin/sync.tsx` | — (absent) | BACKUP SEUL | supprimé par 0fbbc2a (socle V1 isolé) | CONSERVER ACTIF (suppression volontaire) |
| 38 | `backup/app/admin/users.tsx` | `src/app/admin/users.tsx` | DIFFÉRENT | actif − backup +123/-16 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 39 | `backup/app/admin/verifications.tsx` | `src/app/admin/verifications.tsx` | DIFFÉRENT | actif − backup +211/-22 ; 1 commit(s) depuis la racine ; **corrections V1 : a057385** | CONSERVER ACTIF |
| 40 | `backup/app/agent/consent.tsx` | — (absent) | BACKUP SEUL | supprimé par c015a47 (orphelins V2-V5) | CONSERVER ACTIF (suppression volontaire) |
| 41 | `backup/app/agent/index.tsx` | — (absent) | BACKUP SEUL | supprimé par c015a47 (orphelins V2-V5) | CONSERVER ACTIF (suppression volontaire) |
| 42 | `backup/app/agent/registration.tsx` | — (absent) | BACKUP SEUL | supprimé par c015a47 (orphelins V2-V5) | CONSERVER ACTIF (suppression volontaire) |
| 43 | `backup/app/ai/analyses/[id].tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 44 | `backup/app/ai/analyses/index.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 45 | `backup/app/ai/documents.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 46 | `backup/app/ai/index.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 47 | `backup/app/annonces/[id].tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 48 | `backup/app/annonces/creer.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 49 | `backup/app/annonces/index.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 50 | `backup/app/auth/_layout.tsx` | `src/app/auth/_layout.tsx` | IDENTIQUE | — | CONSERVER ACTIF (doublon) |
| 51 | `backup/app/auth/forgot-password.tsx` | `src/app/auth/forgot-password.tsx` | DIFFÉRENT | actif − backup +5/-8 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 52 | `backup/app/auth/login.tsx` | `src/app/auth/login.tsx` | DIFFÉRENT | actif − backup +19/-3 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 53 | `backup/app/auth/mfa.tsx` | `src/app/auth/mfa.tsx` | DIFFÉRENT | actif − backup +21/-40 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 54 | `backup/app/auth/register.tsx` | `src/app/auth/register.tsx` | DIFFÉRENT | actif − backup +141/-41 ; 1 commit(s) depuis la racine | CONSERVER ACTIF |
| 55 | `backup/app/auth/reset-password.tsx` | `src/app/auth/reset-password.tsx` | DIFFÉRENT | actif − backup +8/-6 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 56 | `backup/app/auth/verify-email.tsx` | `src/app/auth/verify-email.tsx` | DIFFÉRENT | actif − backup +54/-22 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 57 | `backup/app/auth/verify-phone.tsx` | `src/app/auth/verify-phone.tsx` | DIFFÉRENT | actif − backup +15/-21 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 58 | `backup/app/contact.tsx` | `src/app/contact.tsx` | DIFFÉRENT | actif − backup +215/-236 ; 2 commit(s) depuis la racine | CONSERVER ACTIF |
| 59 | `backup/app/cooperatives/[slug].tsx` | `src/app/cooperatives/[slug].tsx` | DIFFÉRENT | actif − backup +42/-30 ; 1 commit(s) depuis la racine | CONSERVER ACTIF |
| 60 | `backup/app/cooperatives/index.tsx` | `src/app/cooperatives/index.tsx` | DIFFÉRENT | actif − backup +22/-32 ; 2 commit(s) depuis la racine | CONSERVER ACTIF |
| 61 | `backup/app/developers/docs.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 62 | `backup/app/developers/index.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 63 | `backup/app/developers/keys.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 64 | `backup/app/developers/usage.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 65 | `backup/app/explore.tsx` | `src/app/explore.tsx` | DIFFÉRENT | actif − backup +11/-15 ; 1 commit(s) depuis la racine | CONSERVER ACTIF |
| 66 | `backup/app/faq.tsx` | `src/app/faq.tsx` | DIFFÉRENT | actif − backup +22/-13 ; 1 commit(s) depuis la racine | CONSERVER ACTIF |
| 67 | `backup/app/farmer/_layout.tsx` | `src/app/farmer/_layout.tsx` | DIFFÉRENT | actif − backup +16/-15 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 68 | `backup/app/farmer/alerts.tsx` | — (absent) | BACKUP SEUL | supprimé par 0fbbc2a (socle V1 isolé) | CONSERVER ACTIF (suppression volontaire) |
| 69 | `backup/app/farmer/certifications.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 70 | `backup/app/farmer/devices.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 71 | `backup/app/farmer/export/[id].tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 72 | `backup/app/farmer/export/[id]/documents.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 73 | `backup/app/farmer/export/index.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 74 | `backup/app/farmer/farms/[id].tsx` | `src/app/farmer/farms/[id].tsx` | DIFFÉRENT | actif − backup +58/-12 ; 1 commit(s) depuis la racine | CONSERVER ACTIF |
| 75 | `backup/app/farmer/farms/create.tsx` | `src/app/farmer/farms/create.tsx` | DIFFÉRENT | actif − backup +125/-15 ; 2 commit(s) depuis la racine | CONSERVER ACTIF |
| 76 | `backup/app/farmer/farms/index.tsx` | — (équivalent : `src/app/farmer/(tabs)/farms.tsx`) | BACKUP SEUL | jamais suivi ; doublon de route/module | NE PAS INTÉGRER |
| 77 | `backup/app/farmer/gallery.tsx` | — (absent) | BACKUP SEUL | supprimé par c015a47 (orphelins V2-V5) | CONSERVER ACTIF (suppression volontaire) |
| 78 | `backup/app/farmer/index.tsx` | — (équivalent : `src/app/farmer/(tabs)/index.tsx`) | BACKUP SEUL | jamais suivi ; doublon de route/module | NE PAS INTÉGRER |
| 79 | `backup/app/farmer/inventory.tsx` | — (absent) | BACKUP SEUL | supprimé par c015a47 (orphelins V2-V5) | CONSERVER ACTIF (suppression volontaire) |
| 80 | `backup/app/farmer/lots/[id].tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 81 | `backup/app/farmer/lots/index.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 82 | `backup/app/farmer/notifications.tsx` | `src/app/farmer/notifications.tsx` | DIFFÉRENT | actif − backup +5/-4 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 83 | `backup/app/farmer/orders/[id].tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 84 | `backup/app/farmer/orders/index.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 85 | `backup/app/farmer/orders/invoices.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 86 | `backup/app/farmer/plots/[id].tsx` | `src/app/farmer/plots/[id].tsx` | DIFFÉRENT | actif − backup +24/-16 ; 2 commit(s) depuis la racine | CONSERVER ACTIF |
| 87 | `backup/app/farmer/plots/[id]/plan.tsx` | — (absent) | BACKUP SEUL | supprimé par 0fbbc2a (socle V1 isolé) | CONSERVER ACTIF (suppression volontaire) |
| 88 | `backup/app/farmer/plots/[id]/precision-report.tsx` | — (absent) | BACKUP SEUL | supprimé par 0fbbc2a (socle V1 isolé) | CONSERVER ACTIF (suppression volontaire) |
| 89 | `backup/app/farmer/plots/[id]/recommendations.tsx` | — (absent) | BACKUP SEUL | supprimé par 0fbbc2a (socle V1 isolé) ; import non résolu | CONSERVER ACTIF (suppression volontaire) |
| 90 | `backup/app/farmer/plots/[id]/rotation.tsx` | — (absent) | BACKUP SEUL | supprimé par 0fbbc2a (socle V1 isolé) | CONSERVER ACTIF (suppression volontaire) |
| 91 | `backup/app/farmer/plots/[id]/satellite.tsx` | — (absent) | BACKUP SEUL | supprimé par 0fbbc2a (socle V1 isolé) | CONSERVER ACTIF (suppression volontaire) |
| 92 | `backup/app/farmer/plots/[id]/sensors.tsx` | — (absent) | BACKUP SEUL | supprimé par 0fbbc2a (socle V1 isolé) | CONSERVER ACTIF (suppression volontaire) |
| 93 | `backup/app/farmer/plots/[id]/soil.tsx` | `src/app/farmer/plots/[id]/soil.tsx` | DIFFÉRENT | actif − backup +3/-1 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 94 | `backup/app/farmer/plots/[id]/zones.tsx` | — (absent) | BACKUP SEUL | supprimé par 0fbbc2a (socle V1 isolé) | CONSERVER ACTIF (suppression volontaire) |
| 95 | `backup/app/farmer/plots/create.tsx` | `src/app/farmer/plots/create.tsx` | DIFFÉRENT | actif − backup +148/-16 ; 4 commit(s) depuis la racine ; **corrections V1 : 5dcd636** | CONSERVER ACTIF |
| 96 | `backup/app/farmer/plots/index.tsx` | — (équivalent : `src/app/farmer/(tabs)/plots.tsx`) | BACKUP SEUL | jamais suivi ; doublon de route/module | NE PAS INTÉGRER |
| 97 | `backup/app/farmer/productions.tsx` | — (équivalent : `src/app/farmer/(tabs)/productions.tsx`) | BACKUP SEUL | jamais suivi ; doublon de route/module | NE PAS INTÉGRER |
| 98 | `backup/app/farmer/profile.tsx` | `src/app/farmer/profile.tsx` | DIFFÉRENT | actif − backup +139/-21 ; 3 commit(s) depuis la racine ; **corrections V1 : 5dcd636** | CONSERVER ACTIF |
| 99 | `backup/app/farmer/projects/[id].tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 100 | `backup/app/farmer/projects/[id]/access-log.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 101 | `backup/app/farmer/projects/[id]/dataroom.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 102 | `backup/app/farmer/projects/[id]/reports.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 103 | `backup/app/farmer/projects/index.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 104 | `backup/app/farmer/projects/new.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 105 | `backup/app/farmer/public-profile.tsx` | `src/app/farmer/public-profile.tsx` | DIFFÉRENT | actif − backup +15/-4 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 106 | `backup/app/farmer/reviews.tsx` | — (absent) | BACKUP SEUL | supprimé par c015a47 (orphelins V2-V5) | CONSERVER ACTIF (suppression volontaire) |
| 107 | `backup/app/farmer/season-feedback.tsx` | — (absent) | BACKUP SEUL | supprimé par c015a47 (orphelins V2-V5) | CONSERVER ACTIF (suppression volontaire) |
| 108 | `backup/app/farmer/settings.tsx` | `src/app/farmer/settings.tsx` | DIFFÉRENT | actif − backup +9/-64 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 109 | `backup/app/farmer/soil.tsx` | — (équivalent : `src/app/farmer/(tabs)/soil.tsx`) | BACKUP SEUL | jamais suivi ; doublon de route/module | NE PAS INTÉGRER |
| 110 | `backup/app/farmer/surveys.tsx` | — (absent) | BACKUP SEUL | supprimé par c015a47 (orphelins V2-V5) | CONSERVER ACTIF (suppression volontaire) |
| 111 | `backup/app/farmer/sync.tsx` | — (absent) | BACKUP SEUL | supprimé par c015a47 (orphelins V2-V5) | CONSERVER ACTIF (suppression volontaire) |
| 112 | `backup/app/farmer/sync/conflicts.tsx` | — (absent) | BACKUP SEUL | supprimé par c015a47 (orphelins V2-V5) | CONSERVER ACTIF (suppression volontaire) |
| 113 | `backup/app/farmer/transport.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 114 | `backup/app/farmer/verification.tsx` | `src/app/farmer/verification.tsx` | DIFFÉRENT | actif − backup +8/-7 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 115 | `backup/app/farmers.tsx` | `src/app/farmers.tsx` | DIFFÉRENT | actif − backup +33/-25 ; 2 commit(s) depuis la racine | CONSERVER ACTIF |
| 116 | `backup/app/index.tsx` | `src/app/index.tsx` | IDENTIQUE | — | CONSERVER ACTIF (doublon) |
| 117 | `backup/app/insights/[country]/[region].tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 118 | `backup/app/insights/index.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 119 | `backup/app/international/documents.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 120 | `backup/app/international/index.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 121 | `backup/app/international/orders.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 122 | `backup/app/international/tenders.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 123 | `backup/app/investment/followed.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 124 | `backup/app/investment/index.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 125 | `backup/app/investment/profile.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 126 | `backup/app/investment/projects/[id].tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 127 | `backup/app/investment/requests.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 128 | `backup/app/marches.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 129 | `backup/app/marketplace/[id].tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 130 | `backup/app/marketplace/index.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 131 | `backup/app/marketplace/inventory.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 132 | `backup/app/marketplace/new.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 133 | `backup/app/messages/[conversationId].tsx` | `src/app/messages/[conversationId].tsx` | DIFFÉRENT | actif − backup +23/-60 ; 7 commit(s) depuis la racine | CONSERVER ACTIF |
| 134 | `backup/app/messages/index.tsx` | `src/app/messages/index.tsx` | DIFFÉRENT | actif − backup +306/-104 ; 8 commit(s) depuis la racine | CONSERVER ACTIF |
| 135 | `backup/app/notifications/index.tsx` | `src/app/notifications/index.tsx` | DIFFÉRENT | actif − backup +20/-25 ; 2 commit(s) depuis la racine | CONSERVER ACTIF |
| 136 | `backup/app/notifications/preferences.tsx` | `src/app/notifications/preferences.tsx` | DIFFÉRENT | actif − backup +11/-12 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 137 | `backup/app/notifications/sms-consent.tsx` | `src/app/notifications/sms-consent.tsx` | DIFFÉRENT | actif − backup +8/-273 ; 1 commit(s) depuis la racine | CONSERVER ACTIF |
| 138 | `backup/app/organization/[id].tsx` | `src/app/organization/[id].tsx` | DIFFÉRENT | actif − backup +7/-6 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 139 | `backup/app/organization/create.tsx` | `src/app/organization/create.tsx` | DIFFÉRENT | actif − backup +61/-12 ; 2 commit(s) depuis la racine ; **corrections V1 : 5dcd636** | CONSERVER ACTIF |
| 140 | `backup/app/organization/farms.tsx` | `src/app/organization/farms.tsx` | DIFFÉRENT | actif − backup +6/-5 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 141 | `backup/app/organization/index.tsx` | `src/app/organization/index.tsx` | DIFFÉRENT | actif − backup +367/-22 ; 4 commit(s) depuis la racine | CONSERVER ACTIF |
| 142 | `backup/app/organization/invitations.tsx` | `src/app/organization/invitations.tsx` | DIFFÉRENT | actif − backup +6/-5 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 143 | `backup/app/organization/member-import.tsx` | `src/app/organization/member-import.tsx` | DIFFÉRENT | actif − backup +96/-37 ; 1 commit(s) depuis la racine ; **corrections V1 : 5dcd636** | CONSERVER ACTIF |
| 144 | `backup/app/organization/members.tsx` | `src/app/organization/members.tsx` | DIFFÉRENT | actif − backup +7/-7 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 145 | `backup/app/organization/offers.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 146 | `backup/app/organization/orders.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 147 | `backup/app/organization/overview.tsx` | `src/app/organization/overview.tsx` | DIFFÉRENT | actif − backup +227/-43 ; 3 commit(s) depuis la racine | CONSERVER ACTIF |
| 148 | `backup/app/organization/production-summary.tsx` | `src/app/organization/production-summary.tsx` | DIFFÉRENT | actif − backup +10/-11 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 149 | `backup/app/organization/profile.tsx` | `src/app/organization/profile.tsx` | DIFFÉRENT | actif − backup +198/-31 ; 3 commit(s) depuis la racine ; **corrections V1 : 5dcd636** | CONSERVER ACTIF |
| 150 | `backup/app/organization/transport.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 151 | `backup/app/organization/verification.tsx` | `src/app/organization/verification.tsx` | DIFFÉRENT | actif − backup +10/-9 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 152 | `backup/app/prices/[crop].tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 153 | `backup/app/prices/index.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 154 | `backup/app/producteurs/[slug].tsx` | `src/app/producteurs/[slug].tsx` | DIFFÉRENT | actif − backup +6/-5 ; 1 commit(s) depuis la racine | CONSERVER ACTIF |
| 155 | `backup/app/producteurs/index.tsx` | `src/app/producteurs/index.tsx` | DIFFÉRENT | actif − backup +17/-25 ; 2 commit(s) depuis la racine | CONSERVER ACTIF |
| 156 | `backup/app/profil.tsx` | `src/app/profil.tsx` | DIFFÉRENT | actif − backup +143/-102 ; 2 commit(s) depuis la racine | CONSERVER ACTIF |
| 157 | `backup/app/projets.tsx` | — (absent) | BACKUP SEUL | supprimé par 0fbbc2a (socle V1 isolé) | CONSERVER ACTIF (suppression volontaire) |
| 158 | `backup/app/projets/[id].tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 159 | `backup/app/projets/proposer.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 160 | `backup/app/public-site/a-propos.tsx` | `src/app/public-site/a-propos.tsx` | DIFFÉRENT | actif − backup +18/-12 ; 2 commit(s) depuis la racine ; **corrections V1 : 5dcd636** | CONSERVER ACTIF |
| 161 | `backup/app/public-site/actualites.tsx` | `src/app/public-site/actualites.tsx` | DIFFÉRENT | actif − backup +3/-37 ; 2 commit(s) depuis la racine | CONSERVER ACTIF |
| 162 | `backup/app/public-site/actualites/[id].tsx` | `src/app/public-site/actualites/[id].tsx` | DIFFÉRENT | actif − backup +4/-34 ; 2 commit(s) depuis la racine | CONSERVER ACTIF |
| 163 | `backup/app/public-site/agriculture/[country].tsx` | — (absent) | BACKUP SEUL | supprimé par 0fbbc2a (socle V1 isolé) | CONSERVER ACTIF (suppression volontaire) |
| 164 | `backup/app/public-site/annonces/[id].tsx` | — (absent) | BACKUP SEUL | supprimé par c015a47 (orphelins V2-V5) | CONSERVER ACTIF (suppression volontaire) |
| 165 | `backup/app/public-site/annonces/creer.tsx` | — (absent) | BACKUP SEUL | supprimé par c015a47 (orphelins V2-V5) | CONSERVER ACTIF (suppression volontaire) |
| 166 | `backup/app/public-site/annonces/index.tsx` | — (absent) | BACKUP SEUL | supprimé par c015a47 (orphelins V2-V5) | CONSERVER ACTIF (suppression volontaire) |
| 167 | `backup/app/public-site/conditions.tsx` | `src/app/public-site/conditions.tsx` | DIFFÉRENT | actif − backup +16/-14 ; 1 commit(s) depuis la racine | CONSERVER ACTIF |
| 168 | `backup/app/public-site/confidentialite.tsx` | `src/app/public-site/confidentialite.tsx` | DIFFÉRENT | actif − backup +16/-14 ; 1 commit(s) depuis la racine | CONSERVER ACTIF |
| 169 | `backup/app/public-site/contact.tsx` | `src/app/public-site/contact.tsx` | DIFFÉRENT | actif − backup +7/-37 ; 2 commit(s) depuis la racine | CONSERVER ACTIF |
| 170 | `backup/app/public-site/cooperatives/[slug].tsx` | `src/app/public-site/cooperatives/[slug].tsx` | DIFFÉRENT | actif − backup +5/-4 ; 1 commit(s) depuis la racine | CONSERVER ACTIF |
| 171 | `backup/app/public-site/cooperatives/index.tsx` | `src/app/public-site/cooperatives/index.tsx` | DIFFÉRENT | actif − backup +5/-3 ; 1 commit(s) depuis la racine | CONSERVER ACTIF |
| 172 | `backup/app/public-site/country-language.tsx` | `src/app/public-site/country-language.tsx` | DIFFÉRENT | actif − backup +14/-14 ; 2 commit(s) depuis la racine | CONSERVER ACTIF |
| 173 | `backup/app/public-site/creer-profil.tsx` | `src/app/public-site/creer-profil.tsx` | DIFFÉRENT | actif − backup +7/-7 ; 1 commit(s) depuis la racine | CONSERVER ACTIF |
| 174 | `backup/app/public-site/data.tsx` | — (absent) | BACKUP SEUL | supprimé par c015a47 (orphelins V2-V5) | CONSERVER ACTIF (suppression volontaire) |
| 175 | `backup/app/public-site/faq.tsx` | `src/app/public-site/faq.tsx` | DIFFÉRENT | actif − backup +12/-12 ; 1 commit(s) depuis la racine | CONSERVER ACTIF |
| 176 | `backup/app/public-site/farm/[slug].tsx` | `src/app/public-site/farm/[slug].tsx` | DIFFÉRENT | actif − backup +302/-258 ; 2 commit(s) depuis la racine | CONSERVER ACTIF |
| 177 | `backup/app/public-site/farmers.tsx` | `src/app/public-site/farmers.tsx` | DIFFÉRENT | actif − backup +6/-4 ; 1 commit(s) depuis la racine | CONSERVER ACTIF |
| 178 | `backup/app/public-site/index.tsx` | `src/app/public-site/index.tsx` | DIFFÉRENT | actif − backup +10/-17 ; 3 commit(s) depuis la racine | CONSERVER ACTIF |
| 179 | `backup/app/public-site/lot.tsx` | — (absent) | BACKUP SEUL | supprimé par c015a47 (orphelins V2-V5) | CONSERVER ACTIF (suppression volontaire) |
| 180 | `backup/app/public-site/lot/[code].tsx` | — (absent) | BACKUP SEUL | supprimé par c015a47 (orphelins V2-V5) | CONSERVER ACTIF (suppression volontaire) |
| 181 | `backup/app/public-site/map.tsx` | — (absent) | BACKUP SEUL | supprimé par c015a47 (orphelins V2-V5) | CONSERVER ACTIF (suppression volontaire) |
| 182 | `backup/app/public-site/marches.tsx` | — (absent) | BACKUP SEUL | supprimé par c015a47 (orphelins V2-V5) | CONSERVER ACTIF (suppression volontaire) |
| 183 | `backup/app/public-site/mentions.tsx` | `src/app/public-site/mentions.tsx` | DIFFÉRENT | actif − backup +10/-26 ; 1 commit(s) depuis la racine | CONSERVER ACTIF |
| 184 | `backup/app/public-site/producteurs/[slug].tsx` | `src/app/public-site/producteurs/[slug].tsx` | DIFFÉRENT | actif − backup +9/-8 ; 1 commit(s) depuis la racine | CONSERVER ACTIF |
| 185 | `backup/app/public-site/producteurs/index.tsx` | `src/app/public-site/producteurs/index.tsx` | DIFFÉRENT | actif − backup +6/-4 ; 1 commit(s) depuis la racine | CONSERVER ACTIF |
| 186 | `backup/app/public-site/profil.tsx` | `src/app/public-site/profil.tsx` | DIFFÉRENT | actif − backup +11/-9 ; 1 commit(s) depuis la racine | CONSERVER ACTIF |
| 187 | `backup/app/public-site/projects/[id].tsx` | — (absent) | BACKUP SEUL | supprimé par c015a47 (orphelins V2-V5) | CONSERVER ACTIF (suppression volontaire) |
| 188 | `backup/app/public-site/projects/index.tsx` | — (absent) | BACKUP SEUL | supprimé par c015a47 (orphelins V2-V5) | CONSERVER ACTIF (suppression volontaire) |
| 189 | `backup/app/public-site/projets.tsx` | — (absent) | BACKUP SEUL | supprimé par c015a47 (orphelins V2-V5) | CONSERVER ACTIF (suppression volontaire) |
| 190 | `backup/app/public-site/projets/[id].tsx` | — (absent) | BACKUP SEUL | supprimé par c015a47 (orphelins V2-V5) | CONSERVER ACTIF (suppression volontaire) |
| 191 | `backup/app/public-site/projets/proposer.tsx` | — (absent) | BACKUP SEUL | supprimé par c015a47 (orphelins V2-V5) | CONSERVER ACTIF (suppression volontaire) |
| 192 | `backup/app/public-site/services.tsx` | `src/app/public-site/services.tsx` | DIFFÉRENT | actif − backup +6/-4 ; 1 commit(s) depuis la racine | CONSERVER ACTIF |
| 193 | `backup/app/public-site/sols.tsx` | `src/app/public-site/sols.tsx` | DIFFÉRENT | actif − backup +13/-20 ; 1 commit(s) depuis la racine | CONSERVER ACTIF |
| 194 | `backup/app/public-site/tenders.tsx` | — (absent) | BACKUP SEUL | supprimé par c015a47 (orphelins V2-V5) | CONSERVER ACTIF (suppression volontaire) |
| 195 | `backup/app/public-site/transporters.tsx` | — (absent) | BACKUP SEUL | supprimé par c015a47 (orphelins V2-V5) | CONSERVER ACTIF (suppression volontaire) |
| 196 | `backup/app/public-site/ventes/[id].tsx` | — (absent) | BACKUP SEUL | supprimé par c015a47 (orphelins V2-V5) | CONSERVER ACTIF (suppression volontaire) |
| 197 | `backup/app/public-site/ventes/index.tsx` | — (absent) | BACKUP SEUL | supprimé par c015a47 (orphelins V2-V5) | CONSERVER ACTIF (suppression volontaire) |
| 198 | `backup/app/requests/[id].tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 199 | `backup/app/requests/[id]/matches.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 200 | `backup/app/requests/index.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 201 | `backup/app/requests/new.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 202 | `backup/app/reviewer/checklists/[id].tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 203 | `backup/app/reviewer/index.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 204 | `backup/app/reviewer/missions.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 205 | `backup/app/service-catalog.ts` | — (équivalent : `src/lib/service-catalog.ts`) | BACKUP SEUL | jamais suivi ; doublon de route/module | NE PAS INTÉGRER |
| 206 | `backup/app/services.tsx` | — (équivalent : `src/app/services/index.tsx`) | BACKUP SEUL | jamais suivi ; doublon de route/module | NE PAS INTÉGRER |
| 207 | `backup/app/services/[serviceId].tsx` | `src/app/services/[serviceId].tsx` | DIFFÉRENT | actif − backup +68/-62 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 208 | `backup/app/tenders.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 209 | `backup/app/ventes/[id].tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 210 | `backup/app/ventes/index.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 211 | `backup/app/weather.tsx` | — (absent) | BACKUP SEUL | supprimé par 5dc44fa (fondation V1) | CONSERVER ACTIF (suppression volontaire) |
| 212 | `backup/components/app/AppHeader.tsx` | `src/components/app/AppHeader.tsx` | DIFFÉRENT | actif − backup +91/-16 ; 2 commit(s) depuis la racine | CONSERVER ACTIF |
| 213 | `backup/components/auth/AuthShell.tsx` | `src/components/auth/AuthShell.tsx` | DIFFÉRENT | actif − backup +9/-10 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 214 | `backup/components/farmer/FarmerHeader.tsx` | `src/components/farmer/FarmerHeader.tsx` | DIFFÉRENT | actif − backup +27/-12 ; 4 commit(s) depuis la racine | CONSERVER ACTIF |
| 215 | `backup/components/farmer/FarmerTabBar.tsx` | `src/components/farmer/FarmerTabBar.tsx` | DIFFÉRENT | actif − backup +115/-66 ; 2 commit(s) depuis la racine | CONSERVER ACTIF |
| 216 | `backup/components/farmer/PlotScreenHeader.tsx` | `src/components/farmer/PlotScreenHeader.tsx` | DIFFÉRENT | actif − backup +4/-2 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 217 | `backup/components/farmer/RecommendationMethod.tsx` | — (absent) | BACKUP SEUL | supprimé par 0fbbc2a (socle V1 isolé) | CONSERVER ACTIF (suppression volontaire) |
| 218 | `backup/components/farmer/SoilModule.tsx` | `src/components/farmer/SoilModule.tsx` | DIFFÉRENT | actif − backup +46/-64 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 219 | `backup/components/public-site/FarmCard.tsx` | — (absent) | BACKUP SEUL | supprimé par d7dba62 (annuaire des exploitations) | CONSERVER ACTIF (suppression volontaire) |
| 220 | `backup/components/public-site/Logo.tsx` | `src/components/public-site/Logo.tsx` | IDENTIQUE | — | CONSERVER ACTIF (doublon) |
| 221 | `backup/components/public-site/Navbar.tsx` | `src/components/public-site/Navbar.tsx` | DIFFÉRENT | actif − backup +98/-132 ; 3 commit(s) depuis la racine | CONSERVER ACTIF |
| 222 | `backup/components/public-site/PublicFooter.tsx` | `src/components/public-site/PublicFooter.tsx` | DIFFÉRENT | actif − backup +30/-31 ; 4 commit(s) depuis la racine | CONSERVER ACTIF |
| 223 | `backup/components/public-site/PublicShell.tsx` | `src/components/public-site/PublicShell.tsx` | DIFFÉRENT | actif − backup +19/-14 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 224 | `backup/components/public-site/home/ClosingSections.tsx` | `src/components/public-site/home/ClosingSections.tsx` | DIFFÉRENT | actif − backup +19/-17 ; 2 commit(s) depuis la racine ; **corrections V1 : 5dcd636** | CONSERVER ACTIF |
| 225 | `backup/components/public-site/home/DataSections.tsx` | `src/components/public-site/home/DataSections.tsx` | DIFFÉRENT | actif − backup +23/-223 ; 2 commit(s) depuis la racine ; **corrections V1 : 5dcd636** | CONSERVER ACTIF |
| 226 | `backup/components/public-site/home/Hero.tsx` | `src/components/public-site/home/Hero.tsx` | DIFFÉRENT | actif − backup +44/-39 ; 1 commit(s) depuis la racine | CONSERVER ACTIF |
| 227 | `backup/components/public-site/home/HeroCarousel.tsx` | `src/components/public-site/home/HeroCarousel.tsx` | DIFFÉRENT | actif − backup +28/-63 ; 2 commit(s) depuis la racine | CONSERVER ACTIF |
| 228 | `backup/components/public-site/home/MapAndFarmers.tsx` | `src/components/public-site/home/MapAndFarmers.tsx` | DIFFÉRENT | actif − backup +31/-83 ; 2 commit(s) depuis la racine | CONSERVER ACTIF |
| 229 | `backup/components/public-site/home/ServicesSection.tsx` | `src/components/public-site/home/ServicesSection.tsx` | DIFFÉRENT | actif − backup +10/-26 ; 3 commit(s) depuis la racine | CONSERVER ACTIF |
| 230 | `backup/components/public-site/home/TrustAndStats.tsx` | `src/components/public-site/home/TrustAndStats.tsx` | DIFFÉRENT | actif − backup +13/-15 ; 1 commit(s) depuis la racine | CONSERVER ACTIF |
| 231 | `backup/components/public-site/home/WebHomeSections.tsx` | `src/components/public-site/home/WebHomeSections.tsx` | DIFFÉRENT | actif − backup +124/-220 ; 5 commit(s) depuis la racine | CONSERVER ACTIF |
| 232 | `backup/components/ui/Accordion.tsx` | `src/components/ui/Accordion.tsx` | DIFFÉRENT | actif − backup +7/-5 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 233 | `backup/components/ui/AppImage.tsx` | `src/components/ui/AppImage.tsx` | IDENTIQUE | — | CONSERVER ACTIF (doublon) |
| 234 | `backup/components/ui/Button.tsx` | `src/components/ui/Button.tsx` | IDENTIQUE | — | CONSERVER ACTIF (doublon) |
| 235 | `backup/components/ui/Card.tsx` | `src/components/ui/Card.tsx` | IDENTIQUE | — | CONSERVER ACTIF (doublon) |
| 236 | `backup/components/ui/Chip.tsx` | `src/components/ui/Chip.tsx` | IDENTIQUE | — | CONSERVER ACTIF (doublon) |
| 237 | `backup/components/ui/Divider.tsx` | `src/components/ui/Divider.tsx` | IDENTIQUE | — | CONSERVER ACTIF (doublon) |
| 238 | `backup/components/ui/HeroBackground.tsx` | `src/components/ui/HeroBackground.tsx` | DIFFÉRENT | actif − backup +11/-8 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 239 | `backup/components/ui/Input.tsx` | `src/components/ui/Input.tsx` | DIFFÉRENT | actif − backup +7/-3 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 240 | `backup/components/ui/MapPreview.tsx` | `src/components/ui/MapPreview.tsx` | DIFFÉRENT | actif − backup +16/-18 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 241 | `backup/components/ui/Marquee.tsx` | `src/components/ui/Marquee.tsx` | IDENTIQUE | — | CONSERVER ACTIF (doublon) |
| 242 | `backup/components/ui/PressableScale.tsx` | `src/components/ui/PressableScale.tsx` | DIFFÉRENT | actif − backup +7/-3 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 243 | `backup/components/ui/Progress.tsx` | `src/components/ui/Progress.tsx` | IDENTIQUE | — | CONSERVER ACTIF (doublon) |
| 244 | `backup/components/ui/ProvenanceTag.tsx` | `src/components/ui/ProvenanceTag.tsx` | IDENTIQUE | — | CONSERVER ACTIF (doublon) |
| 245 | `backup/components/ui/Reveal.tsx` | `src/components/ui/Reveal.tsx` | DIFFÉRENT | actif − backup +36/-11 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 246 | `backup/components/ui/Screen.tsx` | `src/components/ui/Screen.tsx` | DIFFÉRENT | actif − backup +3/-2 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 247 | `backup/components/ui/Section.tsx` | `src/components/ui/Section.tsx` | DIFFÉRENT | actif − backup +1/-1 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 248 | `backup/components/ui/Skeleton.tsx` | `src/components/ui/Skeleton.tsx` | IDENTIQUE | — | CONSERVER ACTIF (doublon) |
| 249 | `backup/components/ui/StatCounter.tsx` | `src/components/ui/StatCounter.tsx` | DIFFÉRENT | actif − backup +0/-1 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 250 | `backup/components/ui/States.tsx` | `src/components/ui/States.tsx` | DIFFÉRENT | actif − backup +1/-3 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 251 | `backup/components/ui/Text.tsx` | `src/components/ui/Text.tsx` | DIFFÉRENT | actif − backup +1/-1 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 252 | `backup/components/ui/index.ts` | `src/components/ui/index.ts` | DIFFÉRENT | actif − backup +3/-0 ; 1 commit(s) depuis la racine | CONSERVER ACTIF |
| 253 | `backup/hooks/useMouvementReducit.ts` | `src/hooks/useMouvementReducit.ts` | IDENTIQUE | — | CONSERVER ACTIF (doublon) |
| 254 | `backup/hooks/usePublicData.ts` | `src/hooks/usePublicData.ts` | DIFFÉRENT | actif − backup +0/-12 ; 1 commit(s) depuis la racine ; **corrections V1 : 5dcd636** | CONSERVER ACTIF |
| 255 | `backup/i18n/en.ts` | `src/i18n/en.ts` | DIFFÉRENT | actif − backup +3/-1 ; 1 commit(s) depuis la racine | CONSERVER ACTIF |
| 256 | `backup/i18n/fr.ts` | `src/i18n/fr.ts` | DIFFÉRENT | actif − backup +4/-1 ; 1 commit(s) depuis la racine | CONSERVER ACTIF |
| 257 | `backup/i18n/index.ts` | `src/i18n/index.ts` | DIFFÉRENT | actif − backup +63/-5 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 258 | `backup/lib/config.ts` | `src/lib/config.ts` | DIFFÉRENT | actif − backup +16/-16 ; 2 commit(s) depuis la racine ; **corrections V1 : 5dcd636** | CONSERVER ACTIF |
| 259 | `backup/lib/faq.ts` | `src/lib/faq.ts` | DIFFÉRENT | actif − backup +29/-42 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 260 | `backup/lib/format.ts` | `src/lib/format.ts` | DIFFÉRENT | actif − backup +12/-1 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 261 | `backup/lib/phone.ts` | `src/lib/phone.ts` | DIFFÉRENT | actif − backup +3/-2 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 262 | `backup/lib/platform.ts` | `src/lib/platform.ts` | DIFFÉRENT | actif − backup +20/-129 ; 4 commit(s) depuis la racine ; **corrections V1 : 5dcd636** | CONSERVER ACTIF |
| 263 | `backup/lib/secure-storage.ts` | `src/lib/secure-storage.ts` | DIFFÉRENT | actif − backup +2/-0 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 264 | `backup/lib/service-catalog.ts` | `src/lib/service-catalog.ts` | DIFFÉRENT | actif − backup +21/-20 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 265 | `backup/lib/ulid.ts` | `src/lib/ulid.ts` | IDENTIQUE | — | CONSERVER ACTIF (doublon) |
| 266 | `backup/services/api/endpoints.ts` | `src/services/api/endpoints.ts` | DIFFÉRENT | actif − backup +212/-581 ; 9 commit(s) depuis la racine ; **corrections V1 : 5dcd636** | CONSERVER ACTIF |
| 267 | `backup/services/api/http.ts` | `src/services/api/http.ts` | DIFFÉRENT | actif − backup +37/-13 ; 2 commit(s) depuis la racine ; **corrections V1 : 5dcd636** | CONSERVER ACTIF |
| 268 | `backup/services/api/session.ts` | `src/services/api/session.ts` | DIFFÉRENT | actif − backup +22/-1 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 269 | `backup/services/api/types.ts` | `src/services/api/types.ts` | DIFFÉRENT | actif − backup +312/-27 ; 9 commit(s) depuis la racine ; **corrections V1 : 5dcd636,a057385** | CONSERVER ACTIF |
| 270 | `backup/services/query.ts` | `src/services/query.ts` | DIFFÉRENT | actif − backup +20/-4 ; 6 commit(s) depuis la racine ; **corrections V1 : 5dcd636** | CONSERVER ACTIF |
| 271 | `backup/services/realtime.ts` | `src/services/realtime.ts` | DIFFÉRENT | actif − backup +64/-3 ; 2 commit(s) depuis la racine ; **corrections V1 : 5dcd636** | CONSERVER ACTIF |
| 272 | `backup/store/auth.ts` | `src/store/auth.ts` | DIFFÉRENT | actif − backup +26/-6 ; 5 commit(s) depuis la racine | CONSERVER ACTIF |
| 273 | `backup/theme/agrikonnect.ts` | `src/theme/agrikonnect.ts` | DIFFÉRENT | actif − backup +154/-106 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 274 | `backup/theme/colors.ts` | `src/theme/colors.ts` | DIFFÉRENT | actif − backup +50/-83 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 275 | `backup/theme/index.ts` | `src/theme/index.ts` | IDENTIQUE | — | CONSERVER ACTIF (doublon) |
| 276 | `backup/theme/motion.ts` | `src/theme/motion.ts` | IDENTIQUE | — | CONSERVER ACTIF (doublon) |
| 277 | `backup/theme/shadows.ts` | `src/theme/shadows.ts` | DIFFÉRENT | actif − backup +9/-11 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 278 | `backup/theme/space.ts` | `src/theme/space.ts` | DIFFÉRENT | actif − backup +19/-11 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |
| 279 | `backup/theme/typography.ts` | `src/theme/typography.ts` | DIFFÉRENT | actif − backup +31/-21 ; 0 commit(s) depuis la racine | CONSERVER ACTIF |

---

## 6. Divergences pouvant affecter le fonctionnement (à connaître avant toute décision)

| # | Divergence | Effet si le backup était intégré | Gravité |
|---|---|---|---|
| DV-1 | Les 19 fichiers corrigés par `5dcd636` / `a057385` seraient remplacés par des versions antérieures | Perte de la remédiation Phase 2 (W-H1 à WM-F9) et de la décision de vérification Mobile (levée de R1 / VER-03) | **Bloquante** |
| DV-2 | `services/api/endpoints.ts` du backup (29 clients V2-V5) | Appels vers des routes absentes du Core API V1 ; échec attendu de `perimetre-v1.test.mts` | **Bloquante** |
| DV-3 | 7 routes en double (§4.3) | Conflits de routes expo-router | **Bloquante** |
| DV-4 | 118 écrans V2-V5 retirés volontairement | Rupture de l'isolation V1 ; modification du périmètre Marketplace (interdite) | **Bloquante** |
| DV-5 | Textes en dur du backup à la place des clés i18n | Régression de l'internationalisation (FR/EN) | Élevée |
| DV-6 | **Emplacement actuel** du backup dans `apps/Mobile/` | `tsc` Mobile en échec (528 erreurs) ; dossier envoyé avec un build EAS | **Élevée, déjà présente** |

---

## 7. Recommandations et décisions demandées

| Id | Décision | Recommandation de l'agent |
|---|---|---|
| **DEC-1** | Liste des fichiers à intégrer | **Aucun** : accepter la matrice (§5) telle quelle |
| **DEC-2** | Sort du backup | Le retirer de l'arbre de travail **et** enregistrer le retrait du chemin suivi `apps/Mobile_src_backup_20261031_1901/` par un commit dédié. Le contenu reste récupérable par `e10e28c`. |
| **DEC-3** | Copie de sécurité hors dépôt avant retrait (facultatif) | Oui si vous le souhaitez : archive dans l'espace d'équipe (D-C4), pas dans le dépôt |
| **DEC-4** | Fonctions V2-V5 du backup (Marketplace, lots, investissement, IA…) | Hors périmètre V1 : à traiter, le cas échéant, dans une feuille de route V2+ et **non** par intégration du backup |

### 7.1 Commandes qui seraient nécessaires (NON exécutées, sous autorisation DEC-2/DEC-3)

```powershell
# 0. Pré-contrôles (lecture)
(Get-ChildItem -Recurse -File "apps/Mobile/Mobile_src_backup_20261031_1901").Count   # attendu : 279
git ls-files -d | Measure-Object -Line                                                 # attendu : 279

# 1. (DEC-3, facultatif) copie hors dépôt
Copy-Item -Recurse "apps/Mobile/Mobile_src_backup_20261031_1901" "<ESPACE_ARCHIVE_HORS_DEPOT>/Mobile_src_backup_20261031_1901"

# 2. Retrait du dossier non suivi placé dans apps/Mobile
Remove-Item -Recurse -Force -LiteralPath "apps/Mobile/Mobile_src_backup_20261031_1901"

# 3. Enregistrement du retrait du chemin suivi (les 279 fichiers déjà absents de l'arbre)
git add -A -- apps/Mobile_src_backup_20261031_1901
git commit -m "chore(mobile): retrait du backup Mobile_src_backup_20261031_1901 (dépassé ; conservé dans e10e28c)"

# 4. Post-contrôles (lecture)
git status --porcelain=v1                      # attendu : plus de ligne Mobile_src_backup
npx tsc --noEmit -p apps/Mobile                # attendu : 0 erreur
```

Pour récupérer plus tard un fichier : `git show e10e28c:apps/Mobile_src_backup_20261031_1901/<chemin>`.

---

## 8. Autorisations encore nécessaires

| # | Autorisation |
|---|---|
| AUT-1 | Validation de la matrice et de DEC-1 (aucune intégration) |
| AUT-2 | DEC-2 : suppression locale du dossier et **commit** du retrait (le commit est aujourd'hui interdit) |
| AUT-3 | DEC-3 : copie hors dépôt, si souhaitée |
| — | Les autorisations CA7 (E-1 à E-14 du complément final) restent inchangées et en attente |

---

## 9. Confirmation

- **Aucune intégration, copie, restauration, suppression ni déplacement** de fichier. Le backup est à l'emplacement où je l'ai trouvé.
- **Aucune modification** de code ou de configuration ; **aucun** commit, push, fetch, pull, merge ou rebase.
- **Aucune opération distante** ni action métier ; CA7 non lancée.
- Seule commande d'analyse non triviale : `npx tsc --noEmit` (aucune sortie écrite dans le dépôt). Écritures limitées au scratchpad de session et au présent fichier.

## 10. État Git

| Élément | Avant | Après |
|---|---|---|
| Branche | `main...origin/main [ahead 3]` | `main...origin/main [ahead 3]` |
| HEAD | `1dbbb3e8bbbeef164d7c9dca124554047f128e33` | `1dbbb3e8bbbeef164d7c9dca124554047f128e33` |
| `origin/main` (référence locale) | `5dcd636aff630a58a576fe1f10ba81d77bc02979` | `5dcd636aff630a58a576fe1f10ba81d77bc02979` |
| Indexés | 0 | 0 |
| Suivis supprimés (`apps/Mobile_src_backup_20261031_1901/`) | 279 | 279 |
| Autres modifiés | 0 | 0 |
| Non suivis | 11 : 9 documents `docs/` + `gerenere.md` + `apps/Mobile/Mobile_src_backup_20261031_1901/` | 12 : les mêmes + `docs/AUDIT_COMPARATIF_BACKUP_MOBILE.md` |
| `gerenere.md` (SHA-256) | `ead0fb5c…` | `ead0fb5c…` |
