# Audit consolidé post-Lot C et cadrage N4 / RK1 — AgriKonnect Africa V1

**Date :** 2026-12-04 · **Nature :** audit en lecture seule et cadrage · **Branche :** `main` · **HEAD :** `4506de0b22ec571090b1fad21b67ec11234fe75f`

> **Statut.** La Phase 2 V1 reste **ouverte et non validée**. CA7 reste **strictement interdite**. DM-4b option B est une décision métier **acceptée**, mais l'implémentation de N4 et RK1 **n'est pas autorisée** : la partie 5 est une proposition de cadrage, pas un plan exécuté.

**Légende des sources** (utilisée dans tout le document) :

| Marque | Sens |
|---|---|
| **[V]** | Fait vérifié pendant cet audit (commande Git, lecture du code, test exécuté aujourd'hui) |
| **[R]** | Résultat repris d'un rapport ou d'un message de commit antérieur, non ré-exécuté ici |
| **[NV]** | Réserve non vérifiée : nécessite un navigateur, un appareil, ou un accès distant interdit |
| **[P]** | Proposition de cadrage, soumise à autorisation |

---

## Sommaire

1. Vérification Git
2. Audit technique post-Lot C
3. Contrôles réellement exécutés
4. Réserves et recette (A12 / A13)
5. Cadrage N4 et RK1 (DM-4 et DM-4b option B)
6. Décisions demandées et état final

---

## 1. Vérification Git [V]

Commandes Git en lecture seule uniquement : `branch`, `rev-parse`, `rev-list`, `log`, `status`, `diff --name-only`, `ls-files`. Aucun `fetch`, `pull`, `push`, `reset`, `rebase`, `merge` ni nettoyage.

### 1.1 Position

| Élément | Valeur |
|---|---|
| Branche active | `main` |
| HEAD | `4506de0b22ec571090b1fad21b67ec11234fe75f` |
| `origin/main` (référence locale, non rafraîchie) | `5dcd636aff630a58a576fe1f10ba81d77bc02979` |
| Avance sur `origin/main` | **10 commits** (`git rev-list --count origin/main..HEAD`) |
| Index | **vide** (0 fichier indexé) |

### 1.2 Chaîne des 10 commits (du plus ancien au plus récent)

| # | Commit | Parent | Date | Objet |
|---|---|---|---|---|
| 1 | `a057385632b99e6e1e100f783e07bfd4f4d54c95` | `5dcd636` | 2026-12-03 17:54 | R1 / VER-03 (historique) |
| 2 | `3b823241e6f614c08324a90db282c5d8da4a4c5f` | `a057385` | 2026-12-03 18:02 | N1 (historique) |
| 3 | `1dbbb3e8bbbeef164d7c9dca124554047f128e33` | `3b82324` | 2026-12-03 18:17 | N2 / lots A-B (historique) |
| 4 | `808918c34345a01bb79ce79a71fff5bd583a6ffb` | `1dbbb3e` | 2026-12-03 22:35 | C-1 / R8 |
| 5 | `5a6d0a16bcbe8577c30133172a48d89f948855b9` | `808918c` | 2026-12-03 22:36 | C-2 / R9 |
| 6 | `a94b6086522c9632041a6ef2dc2b968daf167f9a` | `5a6d0a1` | 2026-12-03 22:37 | C-3 / R10 |
| 7 | `72ee3bc33c458b1061ecfa87d800de4bc2c91aa6` | `a94b608` | 2026-12-03 22:50 | C-4 / K-7 |
| 8 | `a7fe5bdda318f79b2d460bd22a36291650b8ce48` | `72ee3bc` | 2026-12-03 22:59 | C-5 / F-10 |
| 9 | `7ffa87a224a0731e20b74d5dff543472a4bf7b5a` | `a7fe5bd` | 2026-12-04 11:22 | C-6 / F-09 |
| 10 | `4506de0b22ec571090b1fad21b67ec11234fe75f` | `7ffa87a` | 2026-12-04 11:32 | C-7 / F-04 |

Chaque commit a pour unique parent le commit qui le précède : la chaîne est **linéaire, sans fusion**. Les trois commits historiques sont présents, dans l'ordre, et inchangés (mêmes SHA que dans le cadrage du Lot C). Les sept commits C-1 à C-7 sont présents, un par lot.

### 1.3 Arbre de travail

| Catégorie | Constat |
|---|---|
| Suppressions du backup `apps/Mobile_src_backup_20261031_1901` | **279** fichiers suivis, tous en `D` (supprimés, non indexés) ; le dossier n'existe plus sur disque ; aucun commit ne les inclut. **Inchangé** depuis le cadrage du Lot C (279). Lié à AUT-R6/AUT-R7, non traité. |
| Fichiers suivis modifiés (hors backup) | **0** |
| Fichiers non suivis | **16**, plus le présent rapport (voir ci-dessous) |

Fichiers non suivis avant la rédaction de ce rapport : `gerenere.md` et, dans `docs/`, `AUDIT_COMPARATIF_BACKUP_MOBILE.md`, `AUDIT_CONSOLIDE_REPRISE_V1.md`, `CADRAGE_CA7_RECETTE_PREPROD_PHASE2.md`, `CADRAGE_ENVIRONNEMENT_PREPROD_ISOLE_CA7.md`, `CADRAGE_LOT_C_PHASE2_V1.md`, `CADRAGE_N2_VERIFICATIONQUEUE_PHASE2.md`, `CADRAGE_VER03_LEVEE_BLOQUANT_PHASE2.md`, `COMPLEMENT_CADRAGE_CA7_DERNIERS_CONTROLES.md`, `COMPLEMENT_FINAL_DECISIONS_CA7.md`, `CONTROLE_FINAL_BACKUP_MOBILE_AVANT_DEC2.md`, `RAPPORT_CONTROLE_FINAL_PREREQUIS_CA7_PHASE2.md`, `RAPPORT_CORRECTION_N1_DASHBOARD_ADMIN_V1.md`, `RAPPORT_FINAL_RETRAIT_LOCAL_BACKUP_MOBILE.md`, `RAPPORT_LEVEE_R1_VER03_PHASE2.md`, `RAPPORT_RETRAIT_LOCAL_BACKUP_MOBILE.md`.

### 1.4 Absence de modification hors périmètre

Fichiers touchés par les 10 commits (`git diff --name-only origin/main..HEAD`) : 39 fichiers, tous dans `apps/web`, `apps/Mobile` ou `backend`.

- Aucun fichier sous `prisma/migrations`, ni `schema.prisma`, `render.yaml` ou `eas.json`.
- Aucun fichier ACADEMIA ou Marketplace (aucun chemin `academ*`, `marketplace`, `listing`, `order`).
- Aucun fichier lié aux mots de passe (DM-8).
- **R13 non modifié** : `.metro-cache` compte toujours **9 916** fichiers suivis (`git ls-files | grep -c metro-cache`), et aucun des 10 commits ne touche un chemin `*metro-cache*`.

---

## 2. Audit technique post-Lot C

### 2.1 R8 — Erreurs d'export CSV (C-1)

- **[V] Implémentation.** `lireCorpsErreur()` (`apps/web/src/lib/corps-erreur.ts`, `apps/Mobile/src/lib/corps-erreur.ts`) relit en objet un corps d'erreur JSON reçu en texte. C'est le cas des exports CSV, demandés en `responseType: 'text'`. Le module est branché dans `toRequestError` des deux clients HTTP (`services/http.ts`, `services/api/http.ts`).
- **[V] Parité.** Les deux fichiers sont **identiques octet pour octet** (`cmp`).
- **[V] Robustesse.** Texte non JSON, tableau, valeur scalaire ou corps vide renvoient `{}` : retour au message par défaut, sans exception.
- **[V] Tests.** `apps/web/tests/export-erreur-r8.test.ts` et `apps/Mobile/tests/corps-erreur-r8.test.mts`, verts (§3).
- **[NV] Affichage réel** dans `Reports.tsx` : voir §4.

### 2.2 R9 — Socket d'appels Web sans temps réel (C-2)

- **[V] Implémentation.** `connecterTempsReel()` (`apps/web/src/features/calls/realtime.ts`) renvoie immédiatement si `REALTIME_ENABLED` est faux, **avant** tout `io()`.
- **[V] Autres clients Socket.IO du Web.** Le seul autre appel à `io()`, dans `apps/web/src/services/realtime.ts:75`, était déjà gardé (`if (!REALTIME_ENABLED || indisponible) return;`, l. 65). Aucun troisième client.
- **[V] Configuration.**
  - `REALTIME_ENABLED` vaut `true` **par défaut**, sauf si `VITE_REALTIME_ENABLED` vaut exactement `'false'` (`apps/web/src/lib/config.ts:35`).
  - `render.yaml` le fixe à `"false"` pour le site, en miroir de `REALTIME_ENABLED="false"` côté API.
  - **[NV]** L'état réel du tableau de bord Render n'est pas vérifié (accès distant interdit).
- **[V] Test.** `apps/web/tests/calls-realtime-r9.test.ts`, vert.

### 2.3 R10 — Conversation Mobile ouverte sans temps réel (C-3)

- **[V] Implémentation.** `useConversation` interroge la page serveur récente toutes les **5 000 ms** (`INTERVALLE_SONDAGE_CONVERSATION_MS`), uniquement si les trois conditions de `doitSonderConversation()` sont réunies :
  - pas de socket connecté ;
  - application au premier plan (`AppState === 'active'`) ;
  - pas d'interrogation déjà en cours.

  La minuterie est nettoyée au démontage de l'écran. Les erreurs réseau sont absorbées : l'affichage reste local et la tentative est refaite au tour suivant.
- **[V] Configuration.** `eas.json` fixe `EXPO_PUBLIC_REALTIME_ENABLED: "false"` dans deux profils (l. 30 et 39).
- **[V] Test.** `apps/Mobile/tests/conversation-sondage-r10.test.mts`, vert. Il teste la règle pure, pas la minuterie React Native.
- **Remarque [V].** Le pire délai d'affichage théorique est d'environ 5 s **plus** la durée de la requête. Le critère « moins de 5 s » du cadrage reste donc à mesurer sur appareil (§4).

### 2.4 K-7 — Permissions des deux routes de décision (C-4)

- **[V] Les deux routes sont conservées.**
  - `PATCH /admin/verifications/:id` : `backend/src/modules/verification/verification.routes.js`, sous `authorize('verifications.review')`, commentaire « DÉPRÉCIÉE ».
  - `POST /admin/operations/:entity/:id/moderate` : `admin.operations.routes.js`, passée de `authorize('admin.users')` à `authorize('verifications.review')`.
- **[V] Permission harmonisée.** `verifications.review` = `ADMIN_ROLES` = `['ADMIN','SUPER_ADMIN']` (`backend/src/shared/permissions.js:24,158`).
- **[V] OpenAPI.**
  - PATCH marquée `"deprecated": true`, avec une description qui renvoie vers la route officielle.
  - `moderate` passe à `x-permission: verifications.review`.
- **[V] Clients.** `PERMISSION_DECISION = 'verifications.review'` dans les modules partagés `decision-verification.ts` (Web et Mobile).
- **[R] Consommateurs.** Commit `72ee3bc` : `verificationApi.decide()` (PATCH) n'a aucun appelant, et aucun consommateur externe n'est connu dans le dépôt. **[NV]** Aucun consommateur externe ne peut être exclu hors du dépôt.
- **Écart documenté [V].** Le cadrage du Lot C (§2.5, solution a) proposait de **retirer** la route PATCH. La décision K-7 retenue l'a remplacée par une **conservation avec dépréciation**, et c'est elle qui a été appliquée.
- **[V] Test.** `backend/tests/k7DecisionVerification.test.mjs`, vert : 7 jeux de rôles sur les deux gardes, et contrôles OpenAPI.

### 2.5 F-10 — Réattribution des jetons push (C-5)

- **[V] Implémentation.** `repriseJetonAutorisee()` (`backend/src/modules/push/push.service.js`) n'accepte la reprise d'un jeton existant que dans quatre cas :
  - aucune ligne existante ;
  - le même compte ;
  - une ligne révoquée ;
  - la **même installation**, à condition que son identifiant ne soit pas dérivé du jeton.

  Sinon : `409 PUSH_TOKEN_OWNED`, aucune écriture (contrôle placé avant toute écriture, dans la transaction), et refus audité (`push.device.register.rejected`, suffixe du jeton seulement).
- **[V] Tests.** `pushTokenF10.test.mjs` (unitaire) et `tests/e2e/pushTokenF10.e2e.test.mjs` (6/6, PostgreSQL embarqué, deux chemins d'enregistrement : `/me/push-devices` et `/notifications/register-token`).
- **Réserve technique [V], non bloquante.**
  1. La lecture puis l'`upsert` ne prennent aucun verrou : deux enregistrements concurrents du même jeton par deux comptes ne sont pas sérialisés.
  2. L'identifiant d'installation est **choisi par le client** : un tiers qui connaîtrait à la fois le jeton **et** l'identifiant d'installation de la victime pourrait encore reprendre le jeton.

  Les deux scénarios demandent une connaissance préalable difficile à obtenir. À réexaminer avec le Bloc 3 (sécurité inter-services).
- **Réserve de test [V], antérieure au Lot C.** Voir le constat C1 ci-dessous.

> **Constat C1 — `tests/e2e/push.e2e.test.mjs` échoue 0/8 [V].**
>
> - **Cause.** L'inscription de test est obsolète : `POST /auth/register` renvoie **422**, car `phone`, `confirmPassword`, `acceptedTerms`, `province` et `city` sont manquants. Le schéma d'inscription a été durci au commit `2c0fa38` du 2026-12-01.
> - **Effet.** L'échec se produit dans la préparation, **avant** tout code push. Le fichier n'est **pas** inscrit dans `test:v1` (`backend/scripts/test-v1.mjs`). Le commit C-5 l'avait signalé : « échouait déjà 8/8 avant ce lot (inscription de test obsolète) — non réparé, signalé en réserve » **[R]**.
> - **Conséquence.** L'adaptation F-10 de ce fichier (assertion 409 puis 201) **n'a jamais été exécutée**. La preuve F-10 repose sur `pushTokenF10.e2e.test.mjs` (6/6, vert). Le cadrage du Lot C exigeait `push.e2e.test.mjs` pour F-10 : **ce critère n'est pas rempli à la lettre**.
> - **[P] Correction proposée** (hors autorisation actuelle) : aligner l'inscription de ce fichier sur celle de `pushTokenF10.e2e.test.mjs`, puis l'inscrire dans `test:v1`.

### 2.6 F-09 — Traductions par gabarits (C-6)

- **[V] Implémentation.** `backend/src/shared/i18n/index.js` :
  - **Préfiltre littéral** : avant d'essayer la regex d'un gabarit, le message doit commencer par son préfixe littéral et finir par son suffixe littéral. C'est une condition **nécessaire** de la regex ancrée `^préfixe(…)…suffixe$`. Le préfiltre est donc strictement équivalent : il écarte seulement des gabarits qui ne pouvaient pas correspondre.
  - **Borne de longueur** : au-delà de 1 000 caractères, aucun gabarit n'est essayé. La correspondance exacte (`catalog.exact`) est testée avant cette borne.
- **Écart avec le cadrage [V].** Le cadrage proposait une borne de **500** caractères ; le code retient **1 000**. C'est plus permissif, mais documenté dans le code.
- **Conséquence fonctionnelle [V].** Un message de plus de 1 000 caractères qui correspondrait à un gabarit, par exemple avec un paramètre très long, n'est plus traduit. Les corps de notification sont tronqués à 120 caractères (`messaging.service.js`). Impact jugé négligeable.
- **[V] Test.** `backend/tests/i18nGabaritsF09.test.mjs` : équivalence avec l'algorithme antérieur sous la borne, tout le catalogue, entrée hostile. Vert.

### 2.7 F-04 — Notifications multiples (C-7)

- **[V] Implémentation.** Seule `notifyMany` change (`backend/src/shared/events.js`) ; `notify` est intacte.
  - Une lecture des langues et une lecture des préférences pour tout l'envoi.
  - Une traduction par langue.
  - Insertion par lots de 500 (`createMany` avec `skipDuplicates`), puis relecture des lignes créées.
  - Envois externes avec une concurrence bornée à 10.
  - Si un lot échoue, création une par une.
  - Zéro ou un destinataire : chemin `notify` historique.
- **[V] Contrats des six appelants.** La signature `notifyMany(userIds, event)` est inchangée, et la forme de `event` est la même que pour `notify`.

| Appelant | Fichier | Usage du résultat | Compatible |
|---|---|---|---|
| Modérateurs (jobs) | `src/jobs/index.js:41` | renvoyé tel quel par `notifyModerators` | oui |
| Annonce admin | `src/modules/admin/admin.notifications.service.js:42` | `remises.length` (audit `delivered`) | oui |
| Appel manqué | `src/modules/calls/calls.service.js:231` | ignoré (`.catch` de journalisation) | oui |
| Appel entrant | `src/modules/calls/calls.service.js:464` | ignoré | oui |
| Contact direct | `src/modules/contact/contact.service.js:107` | `creees.length` | oui |
| Messagerie | `src/modules/messaging/messaging.service.js:700` | ignoré | oui |

- **[V] Ordre du tableau renvoyé.** Il est désormais **par canal**, puis par destinataire. Aucun appelant ne dépend de cet ordre : ils n'utilisent que `.length`, ou ignorent le résultat.
- **[V] Changement de comportement assumé.** Pour un appel entrant de groupe, toutes les lignes `IN_APP` sont créées avant les `PUSH`, et les pushes partent par paquets de 10 en parallèle, au lieu de destinataire par destinataire. Les invités sonnent donc plus tôt ; aucune règle métier n'est touchée.
- **[V] Reproductibilité des mesures F-04.**

| Exécution | 1 000 destinataires × 2 canaux | Source |
|---|---|---|
| Session de reprise, test isolé | 225 ms | [R] (rapport C-7) |
| Session de reprise, dans `test:v1` | 165 ms | [R] (rapport C-7) |
| Cet audit, exécution 1 | **284 ms** | [V] |
| Cet audit, exécution 2 | **183 ms** | [V] |

Les quatre mesures sont sous le seuil de 5 000 ms, avec une marge supérieure à ×17. La variation (165 à 284 ms) est celle d'une machine de développement et d'un PostgreSQL embarqué. **[NV]** Le comportement sur Supabase, via le pooler port 6543 avec la latence réseau Render ↔ Supabase, n'est pas mesuré : le nombre de requêtes est constant, mais leur latence unitaire sera plus élevée.

### 2.8 Non-régression R1, N1, N2 [V]

Les tests introduits par les trois commits historiques sont présents et verts (§3) :

| Lot | Tests |
|---|---|
| R1 / VER-03 (`a057385`) | `apps/web/tests/admin-verifications.test.tsx`, `apps/Mobile/tests/decision-verification.test.mts` |
| N1 (`3b82324`) | `apps/web/tests/admin-dashboard-verifications.test.tsx` |
| N2 / A-B (`1dbbb3e`) | `apps/web/tests/admin-dashboard-verifications.test.tsx` (complété), `apps/web/tests/farmer-verification.test.tsx` |
| Backend (approbation APPROVED, VER-01) | inclus dans `test:v1` : « verification : approve → APPROVED ; suspend → refus explicite », « VER-01 : une seconde demande … est refusée » |

---

## 3. Contrôles réellement exécutés

### 3.1 Pendant cet audit [V]

Aucune de ces commandes n'écrit dans le dépôt ni dans une base distante. Les e2e utilisent un PostgreSQL **embarqué local** (`embedded-postgres`, 127.0.0.1).

| Commande | Résultat |
|---|---|
| `node --test` : `k7DecisionVerification`, `pushTokenF10`, `i18nGabaritsF09`, `notifyManyF04`, `i18n`, `push` (backend, unitaires) | **48/48** |
| `node --test tests/e2e/notifyManyF04.e2e.test.mjs` (exécution 1) | **4/4**, 284 ms pour 1 000 × 2 |
| `node --test tests/e2e/notifyManyF04.e2e.test.mjs` (exécution 2) | **4/4**, 183 ms pour 1 000 × 2 |
| `node --test tests/e2e/pushTokenF10.e2e.test.mjs` (seul) | **6/6** |
| `node --test tests/e2e/push.e2e.test.mjs` (seul) | **0/8**, constat C1 (antérieur, hors `test:v1`) |
| Web `npx vitest run` : `export-erreur-r8`, `calls-realtime-r9`, `admin-verifications`, `admin-dashboard-verifications`, `farmer-verification` | **29/29** (5 fichiers) |
| Mobile `node --test` : `corps-erreur-r8`, `conversation-sondage-r10`, `decision-verification` | **23/23** |

**Note de méthode [V].** Une première exécution groupée de `pushTokenF10.e2e` avec `push.e2e` dans le même appel a affiché « 14 tests, 6 pass, 8 fail ». Les 8 échecs sont **tous** ceux de `push.e2e` (constat C1) ; `pushTokenF10.e2e`, relancé seul, passe à 6/6.

### 3.2 Exécutés lors de la session de reprise du Lot C [R]

Ces contrôles ont porté sur un contenu identique à celui du commit `4506de0` (les fichiers committés sont ceux qui avaient été testés). Ils n'ont **pas** été ré-exécutés en entier pendant cet audit.

| Commande | Résultat |
|---|---|
| `npm run check` | OK |
| `npm run test:v1` | unitaires 588/589 (1 ignoré, V3) ; e2e 49/49 ; code 0 |
| Web `npx tsc --noEmit` / `npx vitest run` / `npx vite build` | 0 / 109/109 / 0 |
| Mobile `node_modules/.bin/tsc --noEmit` / `node --test tests/` | 0 / 415/415 |

Les commits C-1 à C-6 déclarent chacun leurs propres preuves dans leur message **[R]**.

---

## 4. Réserves et recette (A12 navigateur / A13 Android)

Aucune de ces validations n'a été exécutée. A12, A13 et CA7 **ne sont pas lancées**. Elles exigent un environnement de préproduction (CA7, interdite à ce jour) et, pour A13, un appareil Android réel. Un test automatisé vert prouve la logique d'un module, **pas** le rendu ni le comportement réseau réel.

| Réf. | Validation à faire | Outil | Préconditions | Critère de réussite | Ce que les tests automatisés couvrent déjà |
|---|---|---|---|---|---|
| **R8-W** | Export CSV refusé sur le Web (ex. compte sans `reports.export`, ou export hors périmètre) | Navigateur réel (A12) | API joignable ; compte sans droit d'export | `Reports.tsx` affiche le **message serveur** (pas « Request failed with status code 403 ») **et** le `requestId` ; le `requestId` affiché correspond à celui de la réponse (onglet Réseau) et des journaux API | Conversion du corps texte en objet ; propagation de `message` et `requestId` dans `RequestError` |
| **R8-M** | Même cas sur Mobile | Appareil Android (A13) | Idem | Message serveur et `requestId` visibles dans l'alerte ou l'écran d'erreur | Même module, testé avec `node --test` |
| **R9** | Aucune connexion Socket.IO quand le temps réel est désactivé | Navigateur réel (A12), outils de développement, onglet Réseau | Build Web avec `VITE_REALTIME_ENABLED=false` ; API avec `REALTIME_ENABLED=false` ; session connectée, module d'appels actif | **Aucune** requête vers `/realtime` (ni polling, ni WebSocket) pendant au moins 2 min, navigation comprise ; console sans erreur Socket.IO ; un appel entrant reste détecté par l'interrogation de `GET /calls` | La garde avant `io()` (test unitaire) |
| **R10** | Conversation ouverte actualisée en moins de 5 s | Appareil Android (A13) + navigateur | Build EAS avec `EXPO_PUBLIC_REALTIME_ENABLED=false` ; deux comptes membres d'une même conversation | Conversation ouverte sur le téléphone, application au premier plan ; l'autre compte écrit depuis le Web ; le message apparaît **sans quitter l'écran**, en **5 s au plus** (chronométré sur 5 essais, en notant le pire cas) ; application en arrière-plan : aucune interrogation (à vérifier dans les journaux API) | La règle « faut-il interroger ? » (fonction pure) ; **pas** la minuterie ni le rendu |

**Autres réserves non vérifiées [NV] :**

- les valeurs effectives sur Render et EAS (seuls `render.yaml` et `eas.json` du dépôt ont été lus) ;
- la latence F-04 sur Supabase ;
- les consommateurs externes éventuels de `PATCH /admin/verifications/:id` ;
- la configuration réelle des buckets Supabase (§5.6).

Les corrections R1, N1 et N2 restent, elles aussi, à confirmer à l'écran en A12 et A13 (`AUDIT_CONSOLIDE_REPRISE_V1.md`, l. 132).

---

## 5. Cadrage N4 et RK1 — DM-4 et DM-4b option B [P]

> **Rappel.** Proposition seulement. **Aucune implémentation n'est autorisée.** Les faits de l'état actuel (§5.1) sont **[V]**. Le reste est **[P]**.

### 5.1 État actuel vérifié [V]

| Sujet | Constat | Emplacement |
|---|---|---|
| Dépôt d'une demande | `POST /verifications` existe : permission `verifications.create` (PRODUCER = `FARMER`, `COOPERATIVE_ADMIN`, `COOPERATIVE_MEMBER`, `AGRICULTURAL_COMPANY`) ; contrôle du sujet (404 si tiers), de l'exploitation, des documents de l'organisation, du doublon `PENDING` (409) ; transaction avec `AuditLog` | `verification.routes.js`, `verification.service.js:42-103`, `permissions.js:14-19,150` |
| **Idempotence du dépôt** | **Absente côté serveur.** Les clients envoient `Idempotency-Key` (`{ idempotent: true }`), mais la route n'est pas montée avec `idempotenceTransactionnelle` (seules `farms`, `plots` et `productions` le sont). Le cadrage du Lot C (§3.1) indiquait à tort « l'idempotence » | `verification.routes.js:15-20`, `middleware/idempotency.js:197` |
| Doublon `PENDING` | Contrôlé **hors** transaction et sans contrainte d'unicité : deux dépôts simultanés peuvent passer | `verification.service.js:69-73` |
| `domain_events` | Le dépôt et la décision de vérification **n'écrivent aucun événement d'outbox** (le catalogue couvre exploitations, parcelles, récoltes et rôles) | `verification.service.js` |
| Création d'un `Document` | **Aucune route** ne crée de ligne `documents`. Le seul autre lecteur est `soil.service.js:132` (`labReportDocumentId`) | recherche dans `backend/src` |
| Pièces jointes au dépôt | `documentIds` : 10 au plus ; contrôle d'existence et d'organisation, **mais pas** de `deletedAt` ni de l'existence réelle du fichier | `verification.schema.js:9`, `verification.service.js:56-67` |
| Modèle `Document` | `id`, `organizationId`, `name`, `category?`, `storageKey`, `mimeType`, `sizeBytes?`, `sha256?`, `confidentiality` (défaut `PRIVATE`), `uploadedBy?`, `createdAt`, `deletedAt?` ; liaison `VerificationDocument` (clé composée, suppression en cascade) | `schema.prisma:681-735` |
| RLS | Activé sur toutes les tables de `public`, en boucle, par la migration `20261031020000_revoke_anon_authenticated_grants` (droits `anon` et `authenticated` retirés) : couvre `documents` et `verification_documents`. **[NV]** L'état réel de la base n'est pas vérifié | `prisma/migrations/20261031020000…/migration.sql:17` |
| Téléversement existant | `/media/upload-url` puis `/media/:id/confirm` crée des **`Media`**, pas des `Document`. `kind: DOCUMENT` range le fichier dans le bucket privé (`SUPABASE_BUCKET_PRIVATE`, défaut `private-documents`) sous `<org>/documents/…`. Taille **déclarée** ≤ 5 Mo, liste blanche MIME **déclarée** | `media.service.js`, `media.schema.js`, `env.js:40` |
| Contrôles absents à la confirmation | `confirm` ne vérifie **ni** l'existence de l'objet, **ni** sa taille réelle, **ni** sa signature binaire ; l'URL signée d'upload ne borne pas la taille | `media.service.js:111-147` |
| Fuite potentielle par la médiathèque | Un média `DOCUMENT` est stocké avec `kind = PHOTO` (`kindEnBase`), il apparaîtrait donc dans `GET /media` comme une photo. **Les justificatifs ne doivent pas passer par `Media`** | `media.service.js:26` |
| Client Web `mediaApi.uploadUrl` | **Sans appelant**, et contrat faux : envoie `size` alors que le serveur attend `sizeBytes` (422 assuré). La messagerie Web et le Mobile appellent la route directement avec `sizeBytes` | `apps/web/src/services/endpoints.ts:674-677` |
| File admin | Expose `document.storageKey` (chemin interne) sans URL lisible | `verification.service.js:166-168` |
| Clients de dépôt | `verificationApi.request()` existe (Web `endpoints.ts:502`, Mobile `endpoints.ts:495`) et n'est appelé nulle part. Écrans de lecture : Web `pages/farmer/Verification.tsx`, `pages/organization/Verification.tsx`, `pages/app/Verification.tsx` ; Mobile `app/farmer/verification.tsx`, `app/organization/verification.tsx`, `app/verification.tsx` | — |
| Mobile, dépendances | `expo-document-picker`, `expo-image-picker` et `expo-file-system` déjà présents : **aucune nouvelle dépendance** | `apps/Mobile/package.json:39-44` |
| URL signées | TTL configurable `SIGNED_URL_TTL_SECONDS` (défaut 300 s) | `env.js:358` |

### 5.2 Architecture proposée

Aucune migration n'est nécessaire : la table `documents` porte déjà tous les champs utiles.

```
Web / Mobile (écran « Ma vérification »)
  1. POST /verifications/documents/upload-url   { filename, mimeType, sizeBytes, category }
       → crée Document (sha256 = NULL : « non confirmé »), renvoie { documentId, uploadUrl, token, expiresInSeconds }
  2. PUT  <uploadUrl signée Supabase, bucket privé>   (fichier → stockage, sans transiter par l'API)
  3. POST /verifications/documents/:id/confirm
       → l'API relit l'objet (≤ 5 Mo), vérifie taille, signature binaire, type ; calcule sha256 ;
         Document confirmé (sha256 renseigné) + AuditLog, dans une transaction
  4. POST /verifications   { subjectType, subjectId?, level, documentIds[] }   (Idempotency-Key)
       → n'accepte que des documents de l'organisation active, confirmés, non supprimés, non déjà liés

Admin (Web / Mobile)
  5. GET /admin/verifications                       (file : plus de storageKey)
  6. GET /admin/verifications/:id/documents/:documentId/url
       → verifications.review ; document lié à CETTE demande ; URL signée 300 s ; AuditLog « vue »
```

**Choix 1 — circuit dédié, et non réutilisation de `Media` (recommandé).** Le circuit `Media` mélangerait des pièces d'identité ou de propriété avec la médiathèque. Un justificatif y apparaîtrait comme `PHOTO` dans `GET /media`, avec une permission de suppression (`media.delete`) étrangère à la vérification. Le circuit dédié réutilise seulement les briques sûres : `nouvelleCleStockage()`, `supabaseAdmin`, `assertOwnership()`, `audit()`, `withTransaction()`.

**Choix 2 — marqueur « non confirmé » sans migration.** Le `Document` est créé à l'étape 1 avec `sha256 = NULL`. Il ne devient utilisable qu'une fois `sha256` renseigné par la confirmation serveur (étape 3). Le dépôt (étape 4) refuse tout document dont `sha256` est nul ou `deletedAt` renseigné.

- *Variante :* un jeton signé (HMAC), sans ligne avant confirmation. Elle évite les lignes orphelines, mais c'est plus de code. Les orphelins de la variante recommandée sont des lignes sans fichier confirmé, purgeables par une tâche ultérieure (hors V1).
- **À valider : décision D-N4-1 (§6).**

**Choix 3 — vérification réelle du fichier côté serveur (étape 3).** L'API télécharge l'objet depuis le bucket privé avec la clé de service, puis :

- refuse avec **422** si l'objet est absent, ou si sa taille réelle dépasse 5 Mo ou diffère de la taille déclarée ;
- contrôle la **signature binaire** (`%PDF-`, JPEG `FF D8 FF`, PNG `89 50 4E 47`), qui doit correspondre au `mimeType` déclaré ; sinon **415** ;
- en cas de refus, **supprime l'objet** du stockage et marque le document `deletedAt`.

La liste blanche des justificatifs est restreinte à **PDF, JPEG et PNG** (ni vidéo, ni audio, ni WebP) : **décision D-N4-2**.

### 5.3 Contrat API proposé

| Méthode et route | Permission | Corps / paramètres (Zod) | Réponses |
|---|---|---|---|
| `POST /verifications/documents/upload-url` | `verifications.create` | `filename` (1-200, nettoyé), `mimeType` ∈ {pdf, jpeg, png}, `sizeBytes` (1 à 5 Mo), `category` ∈ liste fermée (D-N4-3) | 201 `{ documentId, uploadUrl, token, expiresInSeconds }` ; 422 ; 503 si stockage non configuré (erreur explicite, jamais une URL fictive) |
| `POST /verifications/documents/:id/confirm` | `verifications.create` | `id` | 200 `{ id, name, category, mimeType, sizeBytes }` (ni `storageKey` ni URL) ; **404** si le document appartient à une autre organisation ; 409 si déjà confirmé (réponse rejouée si même `Idempotency-Key`) ; 415 ; 422 |
| `DELETE /verifications/documents/:id` *(optionnel)* | `verifications.create` | `id` | 204 si non lié à une demande ; 409 si déjà lié |
| `POST /verifications` *(existante, durcie)* | `verifications.create` | inchangé | en plus : `idempotenceTransactionnelle('verifications.create')` ; documents confirmés, non supprimés, de l'organisation active ; contrôle `PENDING` **dans** la transaction, sous verrou consultatif `pg_advisory_xact_lock(hash(subjectType, subjectId, level))`, sans migration |
| `GET /verifications/me` *(existante)* | `verifications.read` | — | inchangé, sans `storageKey` |
| `GET /admin/verifications` *(existante)* | `verifications.review` | — | **retrait de `storageKey`** dans `documents.document` |
| `GET /admin/verifications/:id/documents/:documentId/url` | `verifications.review` | `id`, `documentId` | 200 `{ url, expiresInSeconds }` avec `Cache-Control: no-store` ; **404** si le document n'est pas lié à **cette** demande (aucune distinction entre « inexistant » et « non lié ») ; 403 pour MODERATOR et les autres rôles |

**Notes de contrat :**

- **Toutes** les nouvelles routes passent par `authenticate` puis `resolveTenant` puis `authorize`, puis `validate` (Zod).
- La propriété est contrôlée par `assertOwnership(document, req.tenant.organizationId)`, qui renvoie **404** pour un tenant tiers.
- Les routes admin ne filtrent pas par organisation : c'est la file de plateforme existante, comme `listForReview`. La garde y est la permission `verifications.review` (DM-3), plus le lien document ↔ demande.
- OpenAPI régénéré (`scripts/generate-openapi.mjs`) ; fixture de **surface anonyme** mise à jour (nouvelles routes : 401 sans jeton).
- Erreurs au format existant `{ success:false, code, message, requestId }`. Codes stables proposés : `VERIF_DOC_TOO_LARGE`, `VERIF_DOC_TYPE`, `VERIF_DOC_NOT_UPLOADED`, `VERIF_DOC_NOT_CONFIRMED`.

### 5.4 Relation Document ↔ demande de vérification

- Liaison par `VerificationDocument`, déjà existante. Un document ne peut être lié qu'à **une seule** demande (contrôle applicatif dans la transaction de dépôt), pour éviter qu'un même justificatif serve à plusieurs sujets sans relecture.
- Pas de rattachement après dépôt en V1 : pour ajouter une pièce, on dépose une nouvelle demande après un refus. Le refus (`REJECTED`) ne supprime pas les pièces, qui restent consultables par l'admin pour l'historique.
- `Document.organizationId` = organisation **active** du déposant. Le sujet (`FARM`, `PROFILE`, `ORGANIZATION`, `COOPERATIVE`) est déjà contrôlé par `sujetAutorise()`.
- **Conservation** des justificatifs après décision : durée et purge à fixer (**D-N4-4**). Aucune purge n'est implémentée en V1 sans cette décision.

### 5.5 Parcours Web et Mobile

Écrans concernés : « Ma vérification », dans les trois espaces existants de chaque client.

1. Choix du **sujet** (profil, organisation, ou exploitation dans la liste `farms` de l'organisation active) et du **niveau**, avec libellés i18n FR/EN et sans code brut. Libellés de niveau partagés avec N3 (DM-1).
2. Ajout de 1 à 10 pièces. Sur le Web : `<input type="file" accept="application/pdf,image/jpeg,image/png">`. Sur Mobile : `expo-document-picker` (PDF) et `expo-image-picker` (photo). Contrôle **côté client** de la taille et du type avant envoi (confort uniquement ; le serveur reste l'autorité).
3. Par pièce : demande d'URL, envoi du fichier, confirmation, avec un état visible (en cours, confirmée, échec avec message serveur et `requestId`, en réutilisant `lireCorpsErreur` de R8). Bouton « réessayer » par pièce.
4. Envoi de la demande avec une `Idempotency-Key` stable pour la tentative (pas une nouvelle clé à chaque clic). Un **409** affiche « Une demande est déjà en cours d'examen pour ce niveau ».
5. Après succès : invalidation de la **même** clé React Query `mine` sur le Web et le Mobile (clé exacte à relever en début de lot, aujourd'hui différente entre les tableaux de bord : `['app','horizon','verifications-me']` sur le Web). Pas de `window.location.reload()`.
6. **Mobile hors ligne :** dépôt **en ligne uniquement** en V1 (message explicite), sans passer par la file `OfflineSyncEngine`. Un justificatif ne doit pas rester en clair dans le stockage local de l'appareil. **Décision D-N4-5.**

**Module partagé**, sur le modèle de `decision-verification.ts` et `corps-erreur.ts` : `depot-verification.ts`, identique octet pour octet sur le Web et le Mobile. Il porte les types autorisés, la taille maximale, le nombre maximal de pièces, les catégories et la correspondance code d'erreur → clé i18n.

**Ne pas utiliser `mediaApi.uploadUrl` (Web).** Son contrat est faux (`size` au lieu de `sizeBytes`). La correction de ce client mort est hors N4, à signaler.

### 5.6 Stockage et contrôle d'accès

- **Bucket privé** `SUPABASE_BUCKET_PRIVATE`, clé `<organizationId>/documents/<aléatoire>.<ext>` via `nouvelleCleStockage()`. Le nom de fichier d'origine n'est **jamais** utilisé dans la clé ; il est conservé, nettoyé, dans `Document.name`.
- Accès en lecture **uniquement** par l'API (clé de service) et par URL signée de 300 s émise à l'admin. Aucune URL stockée en base. Aucune URL publique.
- **[NV] À confirmer avant ouverture** (sans écriture distante dans le lot) :
  - le bucket `private-documents` est bien **privé** ;
  - sa limite de taille et ses types MIME autorisés (le dépôt ne contient aucune configuration de bucket) ;
  - aucune politique `storage.objects` n'ouvre la lecture à `anon` ou `authenticated`.

  Si une correction de bucket est nécessaire, elle fera l'objet d'une **autorisation distincte** (écriture Supabase interdite à ce jour).
- Option : `download: true` sur l'URL signée admin (en-tête `Content-Disposition: attachment`), pour éviter l'affichage dans le navigateur d'un PDF piégé sur le domaine de stockage. **Décision D-N4-6** (confort de lecture contre prudence).

### 5.7 Traçabilité et atomicité

| Action | `AuditLog` (même transaction) | `domain_events` |
|---|---|---|
| Demande d'URL | `verification.document.init` (id, mime, taille, catégorie) | — |
| Confirmation | `verification.document.confirm` (id, sha256, taille réelle) | — |
| Refus à la confirmation | `verification.document.rejected` (motif : taille, type, absent) | — |
| Dépôt | `verification.submit` (existant ; ajouter les identifiants des documents) | **D-N4-7** |
| Consultation admin | `verification.document.view` (demande, document, acteur) | — |

**D-N4-7 — outbox.** Le dépôt et la décision de vérification n'émettent aujourd'hui aucun événement. La charte exige `domain_events` pour les mutations critiques. Mais un événement portant sur des **pièces d'identité** ne doit exposer aucun contenu aux Blocs 2 et 3. Proposition : un événement `verification.submitted` et un `verification.decided`, avec seulement les identifiants, le sujet, le niveau et le statut, sans aucune donnée de document. C'est une extension du catalogue, à arbitrer.

Les appels réseau vers le stockage (URL signée, lecture de l'objet, suppression) sont faits **hors** transaction, comme pour `media.confirm` (Audit M3).

### 5.8 Risques de sécurité et de confidentialité

| # | Risque | Gravité | Parade proposée |
|---|---|---|---|
| S1 | Lecture d'un justificatif d'une autre organisation (IDOR) | Critique | `assertOwnership` (404) sur toutes les routes déposant ; côté admin, contrôle du lien document ↔ **cette** demande ; tests dédiés |
| S2 | Accès d'un MODERATOR ou d'un autre rôle aux pièces | Élevée | `verifications.review` (ADMIN, SUPER_ADMIN) ; tests 403 par rôle (RK3) |
| S3 | Fichier malveillant (exécutable renommé, HTML, polyglotte) | Élevée | liste blanche PDF/JPEG/PNG ; contrôle de signature binaire côté serveur ; `download: true` (D-N4-6) ; jamais servi par l'API elle-même |
| S4 | Contournement de la taille (l'URL signée ne la borne pas) | Moyenne | relecture de la taille réelle à la confirmation ; suppression de l'objet hors limite ; limite au niveau du bucket à confirmer [NV] |
| S5 | Fuite du chemin interne ou d'URL durables | Moyenne | retrait de `storageKey` des réponses (file admin, `submit`, `mine`) ; URL 300 s non stockée ; `Cache-Control: no-store` |
| S6 | Réutilisation d'un document non confirmé ou supprimé | Moyenne | dépôt refusé si `sha256` nul ou `deletedAt` renseigné |
| S7 | Doublons de demandes (double clic, réseau instable) | Moyenne | `idempotenceTransactionnelle` + verrou consultatif dans la transaction |
| S8 | Données personnelles dans les journaux, l'audit ou l'outbox | Moyenne | n'enregistrer ni contenu, ni nom de fichier complet dans l'outbox ; audit avec identifiants et empreinte seulement |
| S9 | Copie locale sur l'appareil Mobile | Moyenne | dépôt en ligne uniquement (D-N4-5) ; fichier temporaire supprimé après envoi |
| S10 | Lignes `Document` orphelines (fichier jamais confirmé) | Faible | exclues de tout usage ; purge à décider (D-N4-4) |
| S11 | Coût de la relecture d'un fichier de 5 Mo dans l'API (Render) | Faible | taille bornée ; une seule relecture ; refus avant calcul complet si l'en-tête est invalide |

### 5.9 Tests nécessaires

**Backend, unitaires (inscrits dans `test:v1`) :**

1. Schémas Zod : types refusés, taille 0 ou supérieure à 5 Mo, catégorie inconnue, plus de 10 documents.
2. Signatures binaires : PDF, JPEG et PNG acceptés ; PNG déclaré PDF refusé ; HTML renommé refusé.
3. `submit` : document non confirmé, supprimé, d'une autre organisation ou déjà lié → refus avec le bon code (404 pour une autre organisation).
4. Retrait de `storageKey` de la file admin.

**Backend, e2e (PostgreSQL embarqué, stockage simulé, inscrits dans `test:v1`) :**

5. Parcours complet : URL, envoi simulé, confirmation, dépôt avec 2 pièces, file admin, URL de consultation, décision par `moderate`.
6. **IDOR** : organisation B demandant confirmation, suppression ou lien d'un document de A → 404 ; admin demandant un document **non lié** à la demande → 404.
7. **RBAC** : `upload-url`, `confirm` et `submit` refusés en 403 aux rôles hors `verifications.create` ; URL de consultation refusée en 403 à MODERATOR, AGRONOMIST, FARMER ; ADMIN et SUPER_ADMIN → 200.
8. Idempotence : même `Idempotency-Key` → une seule demande ; deux dépôts concurrents sans clé → une seule demande `PENDING` (verrou).
9. Confirmation : objet absent → 422 ; taille réelle différente → 422 et objet supprimé ; signature invalide → 415.
10. Audit : une ligne `AuditLog` par action du tableau §5.7, dans la même transaction (échec simulé → aucune ligne).
11. Surface anonyme : nouvelles routes → 401 ; fixture mise à jour.
12. Non-régression : VER-01, R1/VER-03, K-7, N2 (APPROVED) restent verts.

**Web (vitest) :** formulaire (sujet, niveau, pièces), états par pièce, 409 affiché, erreur serveur avec `requestId`, invalidation de la clé `mine` ; bouton « Voir » de l'admin, qui ouvre l'URL renvoyée.

**Mobile (`node --test`) :** module partagé `depot-verification.ts` (égal octet pour octet à celui du Web, test de parité) ; règles de sélection ; correspondance des erreurs ; refus du dépôt hors ligne.

**Contrôles de fin de lot :** `node --check`, `npm run check`, `npm run test:v1`, Web `tsc` + vitest + `vite build`, Mobile `tsc` + `node --test`.

### 5.10 Fichiers concernés (prévision)

| Couche | Fichiers |
|---|---|
| Backend, nouveaux | `src/modules/verification/verification.documents.service.js`, `src/shared/signatureFichier.js` (ou extension de `fileParsers.js` : `lirePng`/`lireJpeg` existent déjà), `tests/verificationDocuments.test.mjs`, `tests/e2e/verificationDocuments.e2e.test.mjs` |
| Backend, modifiés | `verification.routes.js` (nouvelles routes + idempotence), `verification.controller.js`, `verification.schema.js`, `verification.service.js` (durcissement de `submit`, retrait de `storageKey`), `scripts/generate-openapi.mjs`, `src/docs/openapi.json`, fixture de surface anonyme (`tests/e2e/surfacePublique.e2e.test.mjs` et ses données), `scripts/test-v1.mjs`, `src/shared/i18n/messages.en.js` |
| Backend, éventuel (D-N4-7) | `src/shared/` (catalogue `domain_events`) |
| Web | `src/lib/depot-verification.ts` (nouveau), `src/services/endpoints.ts` (`verificationApi` : `documentUploadUrl`, `confirmDocument`, `documentUrl`), `src/services/types.ts`, `pages/farmer/Verification.tsx`, `pages/organization/Verification.tsx`, `pages/app/Verification.tsx`, `pages/admin/Verifications.tsx` (bouton « Voir »), i18n FR/EN, `tests/depot-verification.test.tsx` |
| Mobile | `src/lib/depot-verification.ts` (nouveau, identique), `src/services/api/endpoints.ts`, `src/services/api/types.ts`, `src/app/farmer/verification.tsx`, `src/app/organization/verification.tsx`, `src/app/verification.tsx`, `src/app/admin/verifications.tsx`, i18n FR/EN, `tests/depot-verification.test.mts` |
| **Non concernés** | `prisma/schema.prisma` et migrations (aucune), `media.*` (inchangés), `render.yaml`, `eas.json`, ACADEMIA, Marketplace |

### 5.11 Ordre de réalisation proposé

Un commit local par étape, au format RCA → Impact → Implémentation → Preuves.

| Étape | Contenu | Prérequis |
|---|---|---|
| **N4-0** | Contrôle en **lecture seule** de la configuration réelle du bucket privé et de ses politiques (si l'accès en lecture est autorisé) ; sinon, consigné en réserve | Autorisation d'accès en lecture, ou maintien en [NV] |
| **N4-1** | Backend : durcissement de `POST /verifications` (idempotence, verrou, documents confirmés) et tests | D-N4-1 |
| **N4-2** | Backend : routes `documents/upload-url`, `confirm` (et `DELETE` si retenu), contrôle de signature, audit, OpenAPI, surface anonyme, tests | D-N4-2, D-N4-3 |
| **RK1-1** | Backend : retrait de `storageKey`, route admin d'URL signée, audit `view`, tests IDOR et RBAC | N4-2 ; D-N4-6 |
| **N4-3** | Module partagé `depot-verification.ts` (Web = Mobile) et tests de parité | N4-2 |
| **N4-4** | Web : parcours de dépôt sur les 3 écrans, tests | N4-3 |
| **N4-5** | Mobile : parcours de dépôt sur les 3 écrans, en ligne uniquement, tests | N4-3 ; D-N4-5 |
| **RK1-2** | Web et Mobile admin : bouton « Voir » | RK1-1 |
| *(option)* | Événements `verification.submitted` et `verification.decided` | D-N4-7 |

N3 (libellés de niveau, DM-1) reste un lot séparé. N4 réutilise les libellés de niveau : s'il passe avant N3, il utilise des clés i18n provisoires, reprises par N3.

### 5.12 Critères d'acceptation

1. Un FARMER dépose, sur le Web **et** sur le Mobile, une demande avec 1 à 10 pièces PDF, JPEG ou PNG de 5 Mo au plus. La demande apparaît dans la file admin avec ses pièces (nom, type, taille), **sans** `storageKey`.
2. ADMIN et SUPER_ADMIN ouvrent chaque pièce via une URL signée de 300 s au plus. MODERATOR et les autres rôles reçoivent 403. Un document non lié à la demande consultée renvoie 404. Chaque consultation laisse une ligne `AuditLog`.
3. Une organisation tierce ne peut ni confirmer, ni supprimer, ni lier, ni lire un document d'une autre organisation : **404** dans tous les cas (tests e2e).
4. Un fichier hors limite (taille réelle ou signature) est refusé à la confirmation, et son objet est supprimé du stockage.
5. Double soumission (même clé, ou concurrente) : une seule demande `PENDING`.
6. Chaque mutation écrit son `AuditLog` dans la même transaction (et l'événement d'outbox si D-N4-7 est retenue).
7. OpenAPI régénéré ; surface anonyme verte avec les nouvelles routes en 401.
8. Tous les contrôles de fin de lot sont verts ; non-régression R1, N1, N2, K-7, F-04, F-09, F-10 verte.
9. Aucune migration, aucune écriture Supabase, aucun changement de rôle.
10. **La fin de N4 et RK1 ne vaut pas recette.** Le parcours « dépôt → décision → badge » reste à démontrer en A12 et A13, après N3 et sous autorisation CA7.

---

## 6. Décisions demandées et état final

### 6.1 Décisions nécessaires avant d'implémenter N4 et RK1

| # | Objet | Recommandation |
|---|---|---|
| **AUT-N4** | Autorisation d'implémentation de N4 et RK1 (étapes §5.11) | — |
| D-N4-1 | Création du `Document` à la demande d'URL, avec « `sha256` nul = non confirmé » (sans migration), ou jeton signé sans ligne préalable | Marqueur `sha256` |
| D-N4-2 | Types acceptés pour les justificatifs | PDF, JPEG, PNG ; 5 Mo ; 10 pièces au plus |
| D-N4-3 | Liste fermée des catégories (ex. pièce d'identité, titre foncier ou attestation d'exploitation, statuts d'organisation, autre) | À fixer par le métier |
| D-N4-4 | Durée de conservation des justificatifs après décision, et purge des orphelins | À fixer par le métier (aucune purge en V1 sans décision) |
| D-N4-5 | Dépôt Mobile en ligne uniquement en V1 | Oui |
| D-N4-6 | URL admin en téléchargement forcé (`attachment`) ou en lecture dans le navigateur | Téléchargement forcé |
| D-N4-7 | Événements d'outbox `verification.submitted` et `verification.decided` (identifiants seulement) | Oui, sans aucune donnée de document |
| N4-0 | Lecture seule de la configuration réelle du bucket privé | Recommandée avant ouverture |

### 6.2 Points hors périmètre signalés, à traiter sous autorisation distincte

- **C1** : `tests/e2e/push.e2e.test.mjs` est obsolète (0/8) et n'est pas inscrit dans `test:v1`. Le critère du cadrage F-10 « `push.e2e` vert » n'est pas rempli à la lettre.
- `mediaApi.uploadUrl` (Web) : client sans appelant, avec un contrat faux (`size` au lieu de `sizeBytes`).
- F-10, réserves de concurrence et d'installation choisie par le client (§2.5).
- F-09, borne de 1 000 caractères au lieu de 500 (§2.6).

### 6.3 Confirmation de l'état final de cet audit

- **Aucun code, aucune configuration, aucune donnée modifiés.** Seul fichier créé : `docs/AUDIT_POST_LOT_C_ET_CADRAGE_N4_RK1.md` (non suivi, non commité).
- **Aucun commit**, aucun `fetch`, `pull`, `push`, `merge`, `reset`, `rebase` ni nettoyage. HEAD inchangé : `4506de0`.
- Aucune migration, aucune écriture Supabase, aucune opération Render ou EAS, aucun compte ni donnée distante.
- N3, N4, RK1 et DM-8 non implémentés. R13 non touché. AUT-R6/AUT-R7 non traités (279 suppressions inchangées).
- A12, A13 et **CA7 non exécutées**. ACADEMIA et Marketplace non touchés.
- **La Phase 2 V1 reste ouverte et non validée.**
