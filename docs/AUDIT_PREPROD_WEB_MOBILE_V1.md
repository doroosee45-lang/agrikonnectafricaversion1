# Audit pré-production V1 — Phase 2 : Web & Mobile

- **Date :** 2026-12-03
- **Base auditée :** commit `9a45616` (branche `main`). Le code applicatif n'a pas été modifié.
- **Méthode :** lecture directe du code (`apps/web/src/`, `apps/Mobile/src/`, `app.json`, `app.config.ts`, `eas.json`, `package.json`, `render.yaml`) et confrontation au backend V1 réel : la fixture `backend/tests/e2e/fixtures/surface-anonyme.json` est générée depuis le routeur Express monté (181 routes).
- **Réserve :** l'arbre de travail contient une modification non commitée de `apps/web/src/pages/public/MapPage.tsx` (527 lignes ajoutées, 794 supprimées, horodatée 14:50). Elle ne vient pas de cet audit. Le build Vite mesuré ci-dessous l'inclut.

## 0. Synthèse

| Gravité | Nombre | Identifiants |
|---|---|---|
| CRITIQUE | 0 | — |
| HAUTE | 4 | W-H1, W-H2, M-H1, M-H2 |
| MOYENNE | 9 | WM-M1 … WM-M9 |
| FAIBLE | 11 | WM-F1 … WM-F11 |
| CONFORME | 16 | C-01 … C-16 |

**Aucun défaut critique.** L'audit n'a trouvé ni puits XSS, ni secret codé en dur, ni route hors V1 dans la navigation, ni jeton Mobile hors du SecureStore.

Quatre défauts **HAUTS** bloquent une mise en production sereine :

1. **W-H1 — Web.** Après l'expiration du jeton (15 min), chaque requête rejouée renvoie des données `undefined`. Mobile a déjà corrigé ce défaut ; le Web ne l'a pas fait.
2. **W-H2 — Web.** La déconnexion ne purge ni le cache React Query ni l'organisation active. Sur un poste partagé, le compte suivant peut voir les données du précédent, et ses requêtes multi-tenant échouent en 404.
3. **M-H1 — Mobile.** L'import CSV de membres est cassé : le client envoie `{ members }`, le serveur exige `{ csv }`, d'où un 422 systématique.
4. **M-H2 — Mobile.** Le profil EAS `production` n'active ni les notifications push ni les appels natifs, contrairement au profil `preview`.

## 1. Preuves d'exécution (sorties brutes)

| Commande | Résultat |
|---|---|
| `npm audit --omit=dev` (apps/web) | `3 high severity vulnerabilities` (ws ← engine.io-client ← socket.io-client), EXIT 1 |
| `npm audit --omit=dev` (apps/Mobile) | `17 vulnerabilities (8 moderate, 9 high)`, EXIT 1 |
| `npx expo-doctor` (apps/Mobile) | `20/20 checks passed. No issues detected!`, EXIT 0 |
| `npx vite build` (apps/web) | `✓ built in 25.62s` ; avertissement `Some chunks are larger than 350 kB` ; EXIT 0 |
| `npx tsc --noEmit` (web puis Mobile) | EXIT 0 / EXIT 0 |
| `node --test --experimental-strip-types tests/*.test.mts` (Mobile, 22 fichiers) | `tests 374 · pass 374 · fail 0` |
| Contrat API (script de confrontation aux 181 routes montées) | Web : 151 appels `api.*`, 3 non appariés ; Mobile : 156 appels, 3 non appariés. Analyse en §3.1 |

Les principaux chunks du build Web :

| Chunk | Taille brute | Taille gzip |
|---|---|---|
| `vendor-livekit` (chargé à la demande) | 536,94 kB | 139,67 kB |
| `i18n` (chargé au démarrage) | 325,84 kB | 110,73 kB |
| `vendor-react` | 203,03 kB | 63,52 kB |
| `vendor-misc` | 148,61 kB | 43,33 kB |
| `index` | 141,89 kB | 39,03 kB |

Le chargement initial, c'est-à-dire les fichiers référencés par `dist/index.html`, pèse **1 119 kB bruts, soit 357 kB gzip**. Le JavaScript total représente 2 143 kB bruts répartis sur 128 fichiers.

---

## 2. Sécurité client

### W-H2 — HAUTE — Déconnexion Web incomplète : cache et organisation active survivent au compte

**Preuves :**
- `apps/web/src/store/auth.ts:145-155`. `logout()` efface les jetons et le profil, mais n'appelle **ni** `queryClient.clear()` **ni** `setActiveOrganizationId(null)`. Le gestionnaire de session perdue (`auth.ts:55-58`) a le même manque.
- `apps/web/src/pages/app/Profile.tsx:234`. Le bouton « Se déconnecter » appelle `logout()` seul. Seule la suppression de compte vide le cache (`components/settings/AccountSettingsPanel.tsx:82`).
- `apps/web/src/lib/redirects.ts:105-121`. L'organisation active est conservée dans le `localStorage` sous la clé `agrikonnect.activeOrganizationId`.
- `apps/web/src/components/layout/AppLayout.tsx:198-200`. À la connexion suivante, la valeur sauvegardée est **reprise en priorité**.
- `apps/web/src/services/http.ts:64-67`. Cette valeur part dans l'en-tête `X-Organization-Id` de chaque requête.
- `backend/src/middleware/tenant.js:38-42`. Une organisation dont l'utilisateur n'est pas membre renvoie `404 Organisation introuvable`.
- `apps/web/src/services/query.ts`. Avec `staleTime: 60_000` et `gcTime: 10 min`, les données en cache restent affichées sans nouvelle requête pendant 60 s.

**Impact :**
- Sur un poste partagé (cybercafé, poste de coopérative), l'utilisateur B qui se connecte moins de 60 s après A voit les écrans en cache de A : profil, exploitations, tableau de bord.
- Toutes les routes multi-tenant de B répondent ensuite 404, tant que l'organisation n'est pas changée manuellement.

**Référence conforme :** Mobile purge tout à la déconnexion (`apps/Mobile/src/store/auth.ts:154-174`) : file hors ligne, cache, jetons push, puis `choisirOrganisationActive(null)`.

**Correctif :**
- Dans `logout()` et dans le gestionnaire de session perdue : `queryClient.clear()`, `setActiveOrganizationId(null)` et `realtime.disconnect()`.
- Dans `AppLayout`, ignorer une organisation sauvegardée qui ne figure pas dans `user.organizations`.

### WM-M1 — MOYENNE — Jetons Web persistés dans `localStorage`, contrairement à ce que dit le code

**Preuves :**
- `apps/web/src/services/session.ts:39-46` et `84-92`. Les jetons d'accès, de rafraîchissement et la preuve MFA sont écrits **à la fois** dans `sessionStorage` et `localStorage`.
- Les commentaires `session.ts:6` (« mémoire + `sessionStorage` ») et `lib/secure-storage.ts:4-7` (« uniquement pour la durée de l'onglet ») sont **inexacts**.

**Impact :** le jeton de rafraîchissement (rotatif) survit à la fermeture du navigateur. Toute injection de script deviendrait une prise de session durable. Ce risque est atténué par C-01 (aucun puits XSS) mais aggravé par WM-M2 (pas de CSP).

**Correctif :**
- Option 1 : `sessionStorage` seul, et mettre les commentaires en accord.
- Option 2 (cible) : jeton de rafraîchissement en cookie `HttpOnly; Secure; SameSite=Strict`, ce qui demande un changement backend.

### WM-M2 — MOYENNE — Aucun en-tête de sécurité sur le site statique

**Preuves :** `render.yaml:118-149`. Le service `agrikonnectweb` ne déclare pas de bloc `headers:`. `apps/web/index.html` ne contient pas de `<meta http-equiv="Content-Security-Policy">`.

**Impact :** pas de CSP, de `X-Frame-Options`/`frame-ancestors` (clickjacking), de `Referrer-Policy` ni de `Permissions-Policy`.

**Correctif :** ajouter les `headers:` Render (`/*`) suivants :
- `Content-Security-Policy` : `default-src 'self'`. `connect-src` liste l'API et le temps réel, plus les domaines Sentry et LiveKit. `img-src` liste `'self' data: blob:`, le stockage Supabase et les tuiles cartographiques. `frame-ancestors 'none'`.
- `X-Content-Type-Options: nosniff`.
- `Referrer-Policy: strict-origin-when-cross-origin`.

### WM-F1 — FAIBLE — Vulnérabilités `npm audit` : aucune n'est exploitable à l'exécution

- **Web, 3 HIGH, `ws` 8.0.0-8.22.2 (GHSA-37g9-w4hg-h9qr).** `ws` est un module Node. Le champ `browser` d'`engine.io-client@6.6.8` remplace `websocket.node.js` par `websocket.js` (WebSocket natif), et aucune trace de `ws` n'apparaît dans `apps/web/dist/assets/*.js`.
- **Mobile, 9 HIGH et 8 MODERATE.**
  - `@grpc/grpc-js` vient du SDK `firebase@13.3.0`, dépendance JS de `@react-native-firebase/app`. Il n'est pas exécuté par le runtime natif.
  - `glob` et `minimatch` ne servent qu'au build (Sentry bundler, `@expo/fingerprint`).
  - `ws` : même analyse que pour le Web (Metro résout le champ `browser`).
- **Correctif :** aucun `npm audit fix --force`, qui rétrograderait vers `socket.io-client@4.2.0` et `@react-native-firebase/app@20.1.0`. Suivre les mises à jour amont (socket.io-client avec ws ≥ 8.22.3, RN Firebase) et revérifier avant chaque build.

### WM-F2 — FAIBLE — Cache hors ligne Mobile non chiffré

**Preuves :** `apps/Mobile/src/services/stockageLocal.ts:5,44` et `cacheHorsLigne.ts:33-52`. Le cache React Query persisté se trouve dans `expo-sqlite/kv-store`, en clair dans le bac à sable de l'application.

**Atténuations :** les jetons ne s'y trouvent pas (SecureStore), et le cache est effacé à la déconnexion (`store/auth.ts:163`).

**Correctif :** acceptable en V1. À chiffrer, ou à exclure les données personnelles, si l'application vise des terminaux partagés ou rootés.

### WM-F3 — FAIBLE — `X-Client` du Web annoncé comme Mobile

**Preuve :** `apps/web/src/services/http.ts:45`. La valeur `mobile/${APP.version}-web` fait passer le trafic Web pour du trafic Mobile dans les journaux.

**Correctif :** `web/${APP.version}`.

---

## 3. Contrat API, erreurs, multi-tenant, hors ligne

### W-H1 — HAUTE — Web : requête rejouée après rafraîchissement du jeton → `data` = `undefined`

**Preuves :**
- `apps/web/src/services/http.ts:97-109`. `replay()` renvoie `response.data`, c'est-à-dire l'**enveloppe**.
- `http.ts:120` : l'intercepteur résout la promesse avec cette valeur.
- `http.ts:134-142` : `request()` lit `response.data`, puis `.data`. Le résultat est `enveloppe.data.data`, donc **`undefined`**.
- Le Web n'a pas de rafraîchissement préventif : `sessionStore.isFresh()` (`session.ts:79`) n'est appelé nulle part. Le chemin « 401 → refresh → replay » est donc emprunté à chaque expiration (15 min) et après chaque rechargement de page avec un jeton expiré.

**Référence corrigée :** `apps/Mobile/src/services/api/http.ts:98-117`. `replay()` y renvoie la `AxiosResponse` complète ; le commentaire décrit exactement ce défaut.

**Impact :** écrans vides ou erreurs d'exécution (`Cannot read properties of undefined`). Des mutations réussies côté serveur paraissent échouées côté client.

**Correctif :** aligner sur Mobile (`return axios.request(...)` sans `.data`). Ajouter un test unitaire du client HTTP Web.

### WM-F4 — FAIBLE — Erreur d'une requête rejouée non normalisée (Web et Mobile)

**Preuves :** `apps/web/src/services/http.ts:101` et `apps/Mobile/src/services/api/http.ts:110`. `axios.request` passe hors de l'instance `http` : une erreur au rejeu (403, 422…) remonte en `AxiosError` brute, et non en `RequestError`, ce qui fait perdre `family` et le message serveur.

**Correctif :** `try { … } catch (e) { throw toRequestError(e as AxiosError); }` dans `replay()`.

### M-H1 — HAUTE — Mobile : import CSV de membres toujours refusé (422)

**Preuves :**
- `apps/Mobile/src/app/organization/member-import.tsx:36-46`. Le client construit `{ members: [{ email, firstName, lastName }] }`.
- `backend/src/modules/cooperatives/cooperatives.schema.js:51-55`. Le serveur exige `csv: z.string().min(5)` (et `dryRun` en option).
- La réponse serveur a la forme `{ summary, results }`. Le type client `{ imported: number; skipped: number }` est faux sur les deux plateformes : `apps/Mobile/src/services/api/endpoints.ts:485-486` et `apps/web/src/services/endpoints.ts:493-494`. Le Web le contourne par un cast (`apps/web/src/pages/organization/MemberImport.tsx:76-79`).
- Parité : le Web propose un aperçu (`dryRun`), pas Mobile.

**Correctif :**
- Envoyer `{ csv: raw, dryRun }`, avec l'en-tête `email,firstName,lastName` ou le format serveur (`email | phone | firstName | lastName | consentScopes`).
- Corriger le type de retour partagé et afficher le rapport `summary/results` comme le Web.

### WM-M3 — MOYENNE — Export admin des exploitations : toujours 401 (Web et Mobile)

**Preuves :**
- `apps/web/src/pages/admin/Reports.tsx:40` utilise `window.open(adminApi.exportFarms())` (`apps/web/src/services/endpoints.ts:661`).
- `apps/Mobile/src/app/admin/reports.tsx:28` utilise `Linking.openURL(adminApi.exportFarms())` (`apps/Mobile/src/services/api/endpoints.ts:646`).
- `backend/src/middleware/auth.js:12` n'accepte le jeton **que** dans l'en-tête `Authorization`. Un onglet ou un navigateur externe ne l'envoie pas.

**Correctif :** télécharger via `api.get(..., { responseType: 'blob' })`, puis un `URL.createObjectURL` sur le Web, comme `AccountSettingsPanel.tsx:65-75`, et `expo-file-system` avec `expo-sharing` sur Mobile.

### WM-M4 — MOYENNE — Web : changement d'organisation sans invalidation de cache

**Preuves :** `apps/web/src/pages/organization/index.tsx:161` appelle `setActiveOrganizationId(org.id)` **sans** invalider le cache. Ailleurs, l'invalidation est bien faite :
- `AppLayout.tsx:203-207` appelle `queryClient.invalidateQueries()` ;
- Mobile fait de même (`apps/Mobile/src/app/organization/index.tsx:53`).

**Impact :** les écrans continuent d'afficher l'organisation A alors que les écritures partent sous l'en-tête de B. Les identifiants affichés appartiennent à A, ce qui provoque des 404 côté serveur. Il n'y a pas de fuite de données, puisque le serveur isole, mais l'incohérence est visible.

**Correctif :** utiliser le même `changerOrganisation` partout, via un hook commun.

### WM-M5 — MOYENNE — Web : création ou modification de récolte sans invalidation

**Preuves :** `apps/web/src/pages/farmer/Productions/Create.tsx:53-83`. `onSuccess` ne met à jour que l'état local. Mobile invalide `queryKeys.productions.all` et `queryKeys.me` (`apps/Mobile/src/app/farmer/(tabs)/productions.tsx:198-199`).

**Impact :** la liste des récoltes et le tableau de bord restent périmés jusqu'à 60 s.

**Correctif :** ajouter ces deux invalidations.

**Méthode :** 40 mutations Web et 50 Mobile ont été analysées par script. Les 11 Web et 14 Mobile sans invalidation sont légitimes (authentification, contact, export, OTP), à l'exception de WM-M5 et de M-H1.

### WM-F5 — FAIBLE — Pièces jointes Web : envoi non vérifié, branche `publicUrl` morte

**Preuves :**
- `apps/web/src/pages/app/Messages.tsx:167`. Le résultat du `fetch(uploadUrl, PUT)` n'est pas contrôlé, alors que Mobile le contrôle (`apps/Mobile/src/services/OfflineSyncEngine.ts:178`).
- `Messages.tsx:169` essaie `confirmed.data.publicUrl` en premier. Le serveur renvoie une ligne `Media` dotée de `url`, sans `publicUrl` (`backend/prisma/schema.prisma`, modèle `Media`), et refuse toute URL (`backend/src/modules/messaging/messaging.service.js:166-171`, `external_url_refused`). Le code fonctionne parce qu'il retombe sur `storageKey`, par chance plutôt que par contrat.

**Correctif :** `if (!res.ok) throw …`, puis envoyer **uniquement** `presign.data.media.storageKey`.

### WM-F6 — FAIBLE — Limites serveur non anticipées côté client (https, polygones)

**Preuves :**
- Champs URL sans contrôle `https://` :
  - Web : `organization/Profile.tsx:139,161`, `organization/Create.tsx:72`, `farmer/Profile.tsx:105` ;
  - Mobile : `organization/profile.tsx:168,187`, `organization/create.tsx:83`, `farmer/profile.tsx:110`, `professional/profile.tsx:84`.
- Géométrie saisie en GeoJSON brut (`JSON.parse`), sans contrôle du nombre de sommets (2 000) ni d'anneaux (10) : Web `farmer/Plots/Create.tsx:55`, Mobile `farmer/plots/create.tsx:77,135`.

Le serveur refuse proprement (422, durcissement Phase 1 M-05/M-06). Il s'agit donc d'ergonomie, pas de sécurité.

**Correctif :** répliquer `estHttpsUrl` et `MAX_SOMMETS_ANNEAU` dans un module partagé client, et afficher les `errors[]` du 422 par champ.

### Hypothèses de la mission vérifiées et **non confirmées**

- **`publicApi.soilStats` dans `About.tsx:34` :** la route `GET /public/soil-stats` est **montée** en V1 et répond 200 sans jeton (fixture, ligne « GET /public/soil-stats »). L'appel est donc correct.
- **`public/lots` :** les fonctions existent (`apps/web/src/services/endpoints.ts:211` et `apps/Mobile/src/services/api/endpoints.ts:202`), mais **aucun écran ne les appelle**. Côté Mobile, `TraceSection` (`components/public-site/home/DataSections.tsx:38`) n'est importée nulle part : `accueil.tsx:4` n'importe que `SoilSection`. C'est du code mort (voir WM-F7), pas un appel réel à une route démontée.

### 3.1 Confrontation automatique client ↔ routes V1

Les appels `api.get/post/patch/put/delete` ont été confrontés aux 181 routes montées. Pour chaque plateforme, les 3 appels non appariés se répartissent ainsi :
- **2 faux positifs**, des chemins construits par concaténation `'/media/' + id + '/confirm'` et `'/messaging/conversations/' + id + '/members/' + orgId` (routes `POST /media/:id/confirm` et `DELETE /messaging/conversations/:id/members/:orgId` présentes) ;
- **1 route absente**, `GET /public/lots/:code`, en code mort.

**Aucun écran actif n'appelle une route démontée.**

---

## 4. Configuration Mobile (EAS, Expo, permissions)

### M-H2 — HAUTE — Profil EAS `production` sans push ni appels natifs

**Preuves :**
- `apps/Mobile/eas.json:32-37`. Le profil `production` ne définit que `SENTRY_DISABLE_AUTO_UPLOAD`.
- `eas.json:20-31`. Le profil `preview` définit `EXPO_PUBLIC_PUSH=true` et `EXPO_PUBLIC_NATIVE_CALLS=true`.
- `app.config.ts:37-39`. Sans drapeau, la configuration renvoyée est **exactement** `app.json` : pas de Firebase, pas d'`expo-notifications`, pas de LiveKit/CallKeep, ni les permissions `POST_NOTIFICATIONS` et `RECORD_AUDIO`.

**Impact :** la version publiée sur le Store perdrait silencieusement les notifications, les sonneries et les appels validés en `preview`.

**Correctif :** ajouter les deux drapeaux au profil `production`, ou les déclarer dans l'environnement EAS `production` et le documenter. Il faut aussi fournir `GOOGLE_SERVICES_JSON` comme variable fichier EAS. Rappel : sans `android.buildType`, le profil `production` produit un **AAB** (Play Store). L'**APK** distribuable vient du profil `preview`.

### WM-M6 — MOYENNE — URL d'API Mobile : repli silencieux sur `http://localhost`

**Preuves :**
- `apps/Mobile/src/lib/config.ts:12-15`. Le repli est `http://localhost:4000/api/v1`.
- `eas.json` ne fixe pas `EXPO_PUBLIC_API_BASE_URL`. La valeur dépend de l'environnement EAS distant, que le dépôt ne permet pas de vérifier.
- Le `apps/Mobile/.env` local pointe vers une URL `http://`. Un build local active donc `usesCleartextTraffic` (`app.config.ts:98`).
- `app.json` → `extra.apiBaseUrl` vaut `http://localhost:4000/api/v1` et n'est lu nulle part, ce qui prête à confusion.

**Impact :** un APK construit sans la variable démarre, mais n'atteint aucun serveur.

**Correctif :** dans `app.config.ts`, faire échouer le build si `EAS_BUILD_PROFILE ∈ {preview, production}` et que l'URL est absente ou n'est pas en `https://`. Supprimer `extra.apiBaseUrl`.

### WM-F8 — FAIBLE — Cartes de source Sentry jamais envoyées

**Preuve :** `eas.json:17,29,35`. `SENTRY_DISABLE_AUTO_UPLOAD=true` est défini dans tous les profils, y compris `production`. Les traces d'erreur de production resteront minifiées.

**Correctif :** activer l'envoi en `production`, avec `SENTRY_AUTH_TOKEN` en secret EAS.

### WM-F9 — FAIBLE — Mobile tente le temps réel alors que le serveur l'a désactivé

**Preuves :**
- `render.yaml:46-47` : `REALTIME_ENABLED=false` côté API.
- Le Web suit avec `VITE_REALTIME_ENABLED=false` (`render.yaml:137-138`, `apps/web/src/lib/config.ts:35`).
- Mobile n'a pas de drapeau équivalent : `apps/Mobile/src/services/realtime.ts:74-79` tente 8 reconnexions par session, qui échouent en 404.

**Correctif :** ajouter `EXPO_PUBLIC_REALTIME_ENABLED` en miroir.

---

## 5. Périmètre V1, parité, contenu public

### WM-M7 — MOYENNE — Page « À propos » : feuille de route V1→V5 et rôles hors V1

**Preuves :**
- **Web.** `apps/web/src/pages/public/About.tsx:22-28` : le tableau `RELEASES` ne contient que **5** versions (V1 « Farm » à V5 « International »). La source de vérité `apps/web/src/lib/contenu-public.ts` (feuille de route, à partir de la ligne 524) en contient **10** (V1 → V10).
- **Mobile.** `apps/Mobile/src/lib/platform.ts:62-63` : `RELEASE_TRACK` contient 5 versions et le commentaire « Calendrier fonctionnel V1 → V5 **(périmètre livré)** » est faux. Il est utilisé par `apps/Mobile/src/app/a-propos.tsx:108` et `app/public-site/a-propos.tsx:5`.
- **Rôles affichés.** `About.tsx:137` (Web) et `apps/Mobile/src/app/a-propos.tsx:151-155` affichent `VERIFIER`, `LAB_PARTNER` et `API_CLIENT`, qui ne font pas partie des 8 espaces V1 (FARMER, COOPERATIVE_ADMIN, COOPERATIVE_MEMBER, AGRICULTURAL_COMPANY, AGRONOMIST, SUPPORT_AGENT, ADMIN, SUPER_ADMIN).

**Impact :** une information publique inexacte, qui contredit la page « Opportunités » (V1→V10).

**Correctif :** dériver `RELEASES`/`RELEASE_TRACK` de `contenu-public.ts`, avec les 10 versions et le statut `disponible`. Limiter les rôles affichés à `ADMIN` et `MODERATOR` (attribués par l'administrateur en V1).

### WM-M8 — MOYENNE — Carte publique Web : appels directs à des API tierces depuis le navigateur

**Preuves :**
- `apps/web/src/pages/public/MapPage.tsx` (version de travail) appelle depuis le navigateur :
  - `power.larc.nasa.gov` (l.263) ;
  - `rest.isric.org/soilgrids` (l.303) ;
  - `api.open-meteo.com` (l.352) ;
  - `api.open-elevation.com` (l.372).
  La version commitée appelait déjà NASA POWER.
- La page est routée deux fois : `/public/map` et `/MapPage` (`apps/web/src/App.tsx`).

**Impact :**
- L'IP et les coordonnées du visiteur partent chez des tiers non déclarés dans la politique de confidentialité.
- L'analyse climat et sols relève du périmètre V3 (GeoAI).
- Ces services n'offrent aucun SLA.
- La page n'a pas d'équivalent Mobile.

**Correctif :**
- Décider du périmètre : retirer ces analyses en V1, ou les passer par le backend avec cache et mention légale.
- Supprimer la route `/MapPage`.
- Attention : un fichier est en cours de modification chez vous.

### WM-F7 — FAIBLE — Écrans Mobile orphelins ou vides, sans équivalent Web

**Preuves :**
- `apps/Mobile/src/app/admin/compliance.tsx` et `admin/moderation.tsx` affichent du texte statique, sans données.
- `admin/jobs.tsx`, `admin/operations.tsx` et `admin/messages.tsx` ne sont reliés à aucune entrée de menu (`apps/Mobile/src/lib/space-nav.ts:71-75,163-169`). Seul un lien profond `agrikonnect://admin/...` y mène.
- Le Web n'a ni page `jobs` ni page `operations` (`apps/web/src/pages/admin/`). Il les référence pourtant dans sa table de permissions (`AppLayout.tsx:34,37`).
- `TraceSection` (`DataSections.tsx:38`) est morte (voir §3).

Les permissions serveur s'appliquent ; ce n'est pas une faille.

**Correctif :** supprimer ces écrans, ou les relier aux menus sur les deux plateformes.

### Parité des 8 espaces et des pages publiques

Les tests Mobile de parité passent : 374/374, dont `space-nav-parity`, `roles-parite-fonctionnelle`, `role-routing-parity`, `contenu-public-parite`, `perimetre-v1` et `public-navigation`.

Écarts hors tests relevés par cet audit :
- import CSV (M-H1) ;
- export admin (WM-M3) ;
- invalidations (WM-M4, WM-M5) ;
- déconnexion (W-H2) ;
- rejeu HTTP (W-H1) ;
- carte publique (WM-M8) ;
- écrans admin (WM-F7).

---

## 6. Performance

### WM-M9 — MOYENNE — Chargement initial Web lourd pour des réseaux 3G

**Preuves :**
- Le premier affichage charge 357 kB gzip (1 119 kB bruts).
- `i18n` (326 kB brut, 111 kB gzip) charge les **deux** dictionnaires au démarrage (`apps/web/src/i18n/index.ts:7-8` importe `en` et `fr`).
- Les 4 chunks `vendor-motion` sont préchargés.
- Images d'accueil JPEG de 330 à 410 kB, sans WebP/AVIF ni `srcset` : `apps/web/src/assets/hero/{champs-manioc,cooperative,investissement-projet,marche,recolte,terres-aeriennes}.jpg`.

**Points conformes :** LiveKit (537 kB) n'est chargé qu'à l'appel (`apps/web/src/features/calls/useCalls.ts:78`, `await import('livekit-client')`), et toutes les pages sont en `lazy()` (`App.tsx`).

**Correctif :** charger la langue active seulement (`import()` du dictionnaire), convertir les images en WebP/AVIF avec `srcset`, et différer `motion` hors de l'accueil.

### WM-F10 — FAIBLE — Poids des ressources Mobile

**Preuves :** `apps/Mobile/assets/` contient :
- `logo.png` : 888 kB ;
- `splash-icon.png` : 675 kB ;
- `icon.png` : 631 kB ;
- `android-icon-foreground.png` : 491 kB ;
- 6 JPEG d'accueil pour environ 2,1 MB.

**Correctif :** compresser (pngquant/WebP). Gain estimé : plusieurs mégaoctets sur l'APK.

### WM-F11 — FAIBLE — Listes Mobile rendues par `.map()`

**Preuve :** seuls 8 usages de `FlatList` existent dans `apps/Mobile/src`. Les écrans d'administration et de listes rendent jusqu'à 100 éléments par page dans un `ScrollView` (`.map()`). C'est acceptable à 100 éléments, mais à passer en `FlatList` si la pagination augmente.

---

## 7. Constats CONFORMES (vérifiés)

| # | Constat | Preuve |
|---|---|---|
| C-01 | Aucun `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `eval`, `new Function` ni `document.write` | Recherche dans `apps/web/src` et `apps/Mobile/src` : 0 résultat |
| C-02 | Aucune redirection ouverte (`window.location = …`, `location.assign/replace`) | 0 résultat ; un seul `window.open` d'URL constante (WM-M3) |
| C-03 | `href` dynamiques maîtrisés : `mailto:` sur des e-mails serveur, pièces jointes signées par le serveur (URL externes refusées) | `ContactMessages.tsx:117,122`, `Messages.tsx:397`, `messaging.service.js:166-171` |
| C-04 | Jetons Mobile exclusivement dans SecureStore (Keystore/Keychain) | `apps/Mobile/src/lib/secure-storage.ts:9-44`, `services/api/session.ts:57-58,83-85` |
| C-05 | Déconnexion Mobile complète (push, file hors ligne, cache, organisation active) | `apps/Mobile/src/store/auth.ts:154-174` |
| C-06 | Aucun secret codé en dur ; `.env`, `google-services.json` et `GoogleService-Info.plist` ignorés par Git | `apps/.gitignore:8`, `apps/Mobile/.gitignore:44-45`, `git ls-files` |
| C-07 | `usesCleartextTraffic` activé seulement si l'API est en `http://` | `apps/Mobile/app.config.ts:98` |
| C-08 | Permissions Android proportionnées et conditionnées aux drapeaux | `app.json` (android.permissions), `app.config.ts:44-61` |
| C-09 | `expo-doctor` 20/20 | §1 |
| C-10 | Aucune route ni aucun écran V2-V5 (Marketplace, Academia, GeoAI, IoT, Finance) dans `App.tsx` ou `apps/Mobile/src/app/` | Inventaire des 104 routes Web et 125 écrans Mobile |
| C-11 | Aucun écran actif n'appelle une route démontée (307 appels confrontés à 181 routes) | §3.1 |
| C-12 | Familles d'erreur 401, 403, 404, 409, 422 et 429 identiques Web/Mobile ; pas de nouvel essai sur 4xx | `apps/web/src/services/types.ts:71-78`, `apps/Mobile/src/services/api/types.ts:76-83`, `services/query.ts` (×2) |
| C-13 | En-tête `X-Organization-Id` injecté de façon centralisée ; serveur en confiance zéro (404 sur une organisation étrangère) | `apps/web/src/services/http.ts:64-67`, `backend/src/middleware/tenant.js:38-42` |
| C-14 | File d'écritures hors ligne Mobile : nouvel essai sur 0/408/409/425/429/5xx, envoi puis purge à la déconnexion, clé d'idempotence | `apps/Mobile/src/services/fileEcritures.ts:125-128`, `store/auth.ts:161-162` |
| C-15 | Abonnements nettoyés : Socket.IO (`removeAllListeners`), appels (`arreter()`), AppState/NetInfo, minuteries ; aucun `useEffect` suspect au balayage | `apps/web/src/services/realtime.ts:138-142`, `apps/Mobile/src/features/calls/useCalls.ts:181-225`, `apps/web/src/App.tsx:130-139` |
| C-16 | Typecheck Web et Mobile, build Vite et 374 tests Mobile au vert | §1 |

## 8. Plan de correction proposé (Phase 2 — remédiation)

| Priorité | Constats | Contenu |
|---|---|---|
| 1, avant la production | W-H1, W-H2, M-H1, M-H2 | Rejeu HTTP Web ; déconnexion Web complète ; import CSV Mobile ; drapeaux EAS `production` |
| 2 | WM-M1, WM-M2, WM-M3, WM-M4, WM-M5, WM-M6 | Stockage des jetons Web ; en-têtes CSP ; export admin ; invalidations ; garde-fou de l'URL d'API |
| 3 | WM-M7, WM-M8, WM-M9 | Page À propos ; périmètre de la carte publique ; poids du bundle |
| 4 | WM-F1 … WM-F11 | Petites corrections et suivi des dépendances |

Chaque correctif devra être prouvé par : `tsc` Web et Mobile, `vite build`, tests Mobile `node --test`, plus un test unitaire dédié pour W-H1, W-H2 et M-H1.
