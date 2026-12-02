# AGRIKONNECT AFRICA V1 — Rapport consolidé de complétude et de validation

- **Date :** 2026-12-02
- **Branche :** `main` @ `1d310f1`
- **Cadre :** autorisation de modifications locales du 2026-12-02 : pas de commit, pas de push, pas de merge, pas de branche, aucune opération distante.

---

## 0. Verdict

**Le travail V1 n'est PAS terminé.**

| État | Contenu |
|---|---|
| **Terminé et vérifié** | Corrections d'audit backend E1, E2, M1, M2, M3, M4, M5 ; contrat OpenAPI réaligné ; vulnérabilités corrigibles sans rupture (backend 4/5, web 3/6) ; parité de navigation FARMER et SUPER_ADMIN (tests) |
| **Terminé, non vérifié** | Comportement réel en navigateur (web) et sur appareil (mobile) : aucune exécution d'interface dans cette session |
| **Partiel** | Matrice de traçabilité V1 (§2) : établie par domaine V1 de `V1.md`, pas encore par champ de formulaire du CDC-02 · documentation V1 non actualisée (emplacement `medoc/` non validé) |
| **Bloqué, décision requise** | 14 décisions listées au §7, dont 9 tests mobiles en échec et plusieurs contradictions documentaires |
| **Hors autorisation** | Base de production Render non identifiée ; migration `v1_form_parity` absente de `uatx***` (§8) |

---

## 1. État initial (avant toute modification)

Instantané : `scratchpad/etat-initial/` (`status.txt`, `diff-mobile.patch`, `correspondance.tsv`, `references-anciens-chemins.txt`).

| Élément | Constat | Auteur |
|---|---|---|
| `HEAD` | `1d310f1`. Aucune branche locale ou distante n'a de commit absent de `main`. Ni remise (stash) ni copie de travail annexe. | — |
| Mobile `package.json` / `package-lock.json` | Montée Expo SDK 58.1 (préservée) | Pas moi |
| Mobile `app.json` | `edgeToEdgeEnabled` retiré, **`usesCleartextTraffic: true` ajouté (fichier modifié à 08:43)**, plugin `expo-status-bar` ajouté (préservé) | Pas moi |
| 70 documents suivis | Déplacés de `docs/` et `backend/docs/` vers `medoc/` à 09:08 | Pas moi |
| `medoc/` | 132 fichiers : les 70 déplacés, `GUIDE_TEST_RECETTE_V1.md` (non suivi auparavant), 62 captures PNG | Pas moi |
| `app.json` vide à la racine | Créé par ma commande `eas env:list` (08:37) | **Moi**, supprimé après vérification |

### 1.1 Inventaire de `medoc/` (aucun déplacement ni suppression effectué)

- **69/70 documents identiques octet pour octet** à `HEAD` (empreinte Git).
- **1 écrasement par collision de nom.** `DOC-TECH-1.md` existait en deux versions : `docs/` (228 lignes) et `backend/docs/` (182 lignes, blob `ff5fd0b`). `medoc/DOC-TECH-1.md` est la version `docs/`. **La version `backend/docs/` n'existe plus dans la copie de travail**, mais elle reste intacte dans `HEAD` (récupérable par `git show HEAD:backend/docs/DOC-TECH-1.md`).
- **Références aux anciens chemins :** 146 hors cache Metro, dont 6 lues ou écrites à l'exécution, à corriger si `medoc/` est validé :

| Script | Chemin attendu | Usage |
|---|---|---|
| `backend/package.json` (`docs:requirements`) | `docs/REQUIREMENTS.md` | écriture |
| `backend/scripts/check-cdc.mjs` | `docs/CDC-INVENTAIRE.md`, `docs/NFR.md` | lecture → **cassé** |
| `backend/scripts/check-hardware-doc.mjs`, `recalibrate-hardware-doc.mjs` | `docs/GEOSPATIAL_BACKEND_CONFIGURATION.md` | lecture → **cassé** |
| `backend/scripts/check-requirements.mjs` | `docs/API.md`, `docs/ACCEPTANCE.md` | lecture facultative |
| `backend/scripts/check-traceability.mjs` (`--md`) | `docs/TRACEABILITY.md` | écriture |

Aucun de ces scripts ne fait partie de `test:v1`. Les 140 autres références sont des commentaires ou de la documentation. La table de correspondance complète est dans `correspondance.tsv`.

---

## 2. Matrice de traçabilité V1 (`V1.md` → code → tests)

Sources : `V1.md` §3, §4.2, §6.5 et §14 ; CDC-02 §6 à §13 ; CDC stratégique §4.

| ID | Exigence (`V1.md`) | Backend | Web | Mobile | Données | Tests / preuves | Statut |
|---|---|---|---|---|---|---|---|
| V1-F01 | Socle technique | Express, Prisma, 179 opérations | React/Vite | Expo 58.1 | 111 modèles, 27 migrations | `npm run check`, build web, typecheck mobile, bundle Android | ✔ vérifié (compilation, typecheck, bundle) |
| V1-F02 | Identité : inscription, connexion, session, réinitialisation, e-mail, téléphone, MFA | `/auth` (16), `/me` (9) | `/auth/*`, `/app/profile` | `auth/*`, `profil` | Profile, OtpCode, Token, MfaSecret | `test:v1` (AUTH, MFA, OTP), e2e étape 1, `authRateLimitV1` | ✔ backend · interfaces non exécutées |
| V1-F03 | Organisations | `/organizations` (4) | `/organization/*` | `organization/*` | Organization, Membership | e2e étape 1, `families-v1` | ✔ backend · statuts ORG-002 (DRAFT→APPROVED) **à confirmer** |
| V1-F04 | Rôles et permissions | `permissions.js`, `authorize`, `resolveTenant` | `space-nav` | `space-nav` | Membership.roles | `check:perms` (0 manquante), e2e étape 6 (404 inter-tenant) | ✔ vérifié |
| V1-F05 | Producteurs | `/me`, `/farms` | `/farmer/*` | `farmer/*` | Profile, Farm | parité de navigation (tests) | ✔ routes et écrans · interfaces non exécutées |
| V1-F06 | Exploitations | 6 opérations (`V1.md` §3.6 : 6/6) | liste, création, détail | liste, création, détail, édition | Farm | e2e étape 2, e2e M1 | ✔ vérifié |
| V1-F07 | Parcelles | 8 opérations (§3.7 : 8/8) | liste, création, détail | idem + sols | Plot, PlotCropHistory | e2e étapes 3 et 4 | ✔ vérifié |
| V1-F08 | Cultures | 4 opérations (§3.8 : 4/4) | admin cultures | admin cultures | Crop | `check:trace:v1` (CROP) | ✔ backend |
| V1-F09 | Productions | 6 opérations (§3.9 : 6/6) | `/farmer/productions` | `farmer/productions` | Production | e2e étape 5 | ✔ vérifié |
| V1-F10 | Coopératives (fondations) | 12 opérations (§3.10 : 7/7) | `/organization/members`, `/invitations` | idem + `member-import` | Cooperative, CooperativeMember | COOP (`test:v1`) | ✔ · invitations et import **présents alors que `V1.md` §3.10 demande confirmation** |
| V1-F11 | Accès mobile | — | — | 121 écrans, typecheck, bundle | — | 339/348 tests mobiles | ⚠️ **9 tests en échec** (§7, D8 et D9) · appareil non vérifié |
| V1-F12 | Fondations Academia | aucune route ; permissions définies non utilisées | — | — | 4 tables `academic_*` | — | ⚠️ **conflit** charte (V2) / `V1.md` (fondations V1), décision D10 |
| V1-F13 | Qualité | `test:v1`, `check:*` | vitest | `node --test` | `check:migrations` | §5 | ⚠️ partiel : documentation non actualisée |
| — | Messagerie, appels, notifications push | `/messaging` (13), `/calls` (12), `/notifications` (7) | `/app/messages`, `/app/calls` | `messages`, `calls` | Conversation, Message, CallSession, PushDevice | `test:v1` (messaging, calls, push) | ✔ backend · **absents de `V1.md` §3** (décision D10) |

**Routes web de `V1.md` §4.2 : 31/31 présentes**, chacune liée à une vraie page, aucune redirection.

**Contrat (écart corrigé ici) :** `GET /cooperatives/memberships/me` était exposé par le code mais absent d'`openapi.json`. Le contrat est régénéré : 179 opérations.

**Clients ↔ backend :** 144 appels distincts côté web, 144 côté mobile. 0 appel vers une route inexistante qui soit atteignable depuis un écran. Les 4 non-résolutions sont 3 faux positifs (chemins concaténés) et `GET /public/lots/:code`, appelé seulement par `TraceSection`, un composant V3 jamais affiché (conservé conformément à `V1.md` §15).

### 2.1 Critères d'acceptation (`V1.md` §14)

| Critère | Statut | Preuve ou manque |
|---|---|---|
| A01 Architecture respectée | ✔ | Revue de l'audit (rapport du 2026-12-02) |
| A02 Authentification | ✔ backend | `test:v1`, e2e |
| A03 Profils et organisations | ✔ backend | e2e étape 1 |
| A04 Permissions côté backend | ✔ | `check:perms`, tests 401/403 |
| A05 Isolation organisationnelle | ✔ | e2e étape 6 (404 sur chaque ressource) |
| A06 Parcours producteur de bout en bout | ✔ API | e2e 1→5 ; **interface non démontrée** |
| A07 à A10 Exploitations, parcelles, cultures, productions | ✔ | e2e, `check:trace:v1` 50/50 |
| A11 Coopératives | ✔ backend | COOP |
| **A12 Web fonctionnel dans un navigateur** | ✘ **non vérifié** | aucun procès-verbal d'exécution navigateur dans cette session |
| **A13 Mobile vérifié sur appareil** | ✘ **non vérifié** | APK compilé ce matin, **non testé sur appareil** |
| A14 Contrats API cohérents | ✔ | OpenAPI régénéré, contrôle client ↔ backend |
| A15 Migrations maîtrisées | ✔ sur base vierge · ⚠️ base cible | `check:migrations` OK ; `uatx***` sans `v1_form_parity` |
| A16 Tests automatisés | ⚠️ | backend vert ; **mobile 9 échecs** (§5) |
| **A17 Documentation à jour** | ✘ | emplacement `medoc/` non validé, documentation non actualisée |
| A18 Aucun secret publié | ✔ | clé Firebase ignorée et absente de l'historique · adresse e-mail personnelle dans `bootstrap-super-admin.sql` (pas un secret) |

---

## 3. Corrections réalisées (code local, non commité)

| Réf. | Correction | Fichiers | Preuve |
|---|---|---|---|
| **E1** | Fin du limiteur d'authentification unique partagé par IP. Routes publiques : plafond IP de 100 / 15 min, puis compteur par (IP, compte visé) de 10 / 15 min. `/auth/refresh` : limiteur dédié de 200 / 15 min. Codes MFA/OTP : `authLimiter` placé **après** l'authentification, compté par utilisateur. Identifiant haché dans les clés de comptage. | `src/middleware/rateLimit.js`, `src/modules/auth/auth.routes.js` | `tests/authRateLimitV1.test.mjs` (8 tests, dont HTTP réel : le compte A est limité, le compte B derrière la même IP reste servi) · `auditLot3` M-02 vert |
| **E2** | Attribution et révocation de rôles : une seule `prisma.$transaction`, verrou consultatif `pg_advisory_xact_lock`, rôles relus après le verrou, garde « dernier SUPER_ADMIN » dans la transaction, audit et outbox en `db: tx` (stricts). | `src/modules/admin/admin.service.js` | e2e PostgreSQL réel : 2 révocations simultanées → 1 réussite et 1 refus 409, 1 seul titulaire restant, 1 seule trace · outbox indisponible → rôle intact, aucune trace orpheline · `adminUsers`/`auditLot2` 42/42 |
| **M1** | Créations ferme, parcelle, historique et récolte **toujours** en transaction, avec ou sans `Idempotency-Key`. | `src/middleware/idempotency.js` | e2e : outbox indisponible → 500, aucune exploitation créée ; outbox rétablie → 201 avec audit et événement |
| **M2** | Décision KYC conditionnelle (`updateMany` sur `status = PENDING`, 409 sinon), audit dans la transaction. Dépôt de demande et audit atomiques. | `src/modules/verification/verification.service.js` | e2e : 2 décisions simultanées → 1 appliquée et 1 refus 409, 1 seule trace · 90/90 tests liés |
| **M3** | Écriture et audit atomiques : coopératives (mise à jour, invitation, membre, **import tout-ou-rien**), médias (confirmation, suppression), signalements (création, **décision conditionnelle**). | `cooperatives.service.js`, `media.service.js`, `reports.service.js` | e2e : `audit_logs` indisponible → aucun signalement créé ; 2 décisions simultanées → 1 refus 409 |
| **M4** | IP d'audit = `req.ip` (Express, `trust proxy`), plus l'en-tête `X-Forwarded-For` fourni par le client. | `src/shared/audit.js`, `src/modules/auth/auth.service.js` | aucune lecture de `x-forwarded-for` restante dans `src/` |
| **M5** | `check:trace` : analyse indépendante des guillemets (plus aucun faux négatif V1). Option `--scope=V1` dans les deux contrôles, scripts `check:trace:v1` et `check:req:v1`. Les commandes existantes sont inchangées. | `scripts/check-traceability.mjs`, `scripts/check-requirements.mjs`, `package.json` | `check:trace:v1` : 50/50 (sortie 0) · `check:req:v1` : 71/73 (écarts au §7, D10) |
| **E3** | `npm audit fix` sans rupture. Backend : `body-parser` 1.20.9, `ws` 8.23.1, `engine.io` 6.6.13, `socket.io-adapter` 2.5.9 (5 → 1 vulnérabilité). Web : 6 → 3. | `backend/package-lock.json`, `apps/web/package-lock.json` (`package.json` inchangés) | `npm audit --omit=dev` |
| Contrat | `openapi.json` régénéré (ajout de `GET /cooperatives/memberships/me`) | `backend/src/docs/openapi.json` | `npm run docs:openapi` |
| Tests mobiles | Valeurs attendues des menus FARMER et SUPER_ADMIN alignées sur la barre latérale web réelle (Messages et Appels, décision du 01/12) | `apps/Mobile/tests/roles-espaces.test.mts` | comparaison des menus web et mobile, ordre identique |
| Suite V1 | Ajout de `authRateLimitV1` (unitaires) et `e2eCorrectionsAuditV1` (bout en bout) à `test:v1` | `backend/scripts/test-v1.mjs` | — |

**Limite de preuve :** les tests de concurrence n'ont pas été rejoués sur l'ancien code (contre-épreuve). Pour M1, M2 et M3, l'échec d'origine découle directement du code (écritures hors transaction, mise à jour inconditionnelle). Pour la course E2, l'ancien comportement était non déterministe.

---

## 4. Fichiers modifiés par cette intervention

**Modifiés (18)**
- `backend/package.json`, `backend/package-lock.json`
- `backend/scripts/check-requirements.mjs`, `backend/scripts/check-traceability.mjs`, `backend/scripts/test-v1.mjs`
- `backend/src/docs/openapi.json`
- `backend/src/middleware/idempotency.js`, `backend/src/middleware/rateLimit.js`
- `backend/src/modules/admin/admin.service.js`
- `backend/src/modules/auth/auth.routes.js`, `backend/src/modules/auth/auth.service.js`
- `backend/src/modules/cooperatives/cooperatives.service.js`, `backend/src/modules/media/media.service.js`, `backend/src/modules/reports/reports.service.js`, `backend/src/modules/verification/verification.service.js`
- `backend/src/shared/audit.js`
- `apps/web/package-lock.json`
- `apps/Mobile/tests/roles-espaces.test.mts`

**Créés (2) :** `backend/tests/authRateLimitV1.test.mjs`, `backend/tests/e2eCorrectionsAuditV1.test.mjs`

**Supprimé (1) :** `app.json` vide à la racine, créé par ma commande.

**Hors de mon fait (préservés tels quels) :** `apps/Mobile/app.json`, `apps/Mobile/package.json`, `apps/Mobile/package-lock.json`, les 70 documents déplacés dans `medoc/`, `AGRIKONNECT_ARCHITECTURE_CHARTER.md`, `archi.md`, `audittableau.md`, `backend/scripts/seed-v1-pilote-rdc.mjs`.

**Créé lors de la session précédente, à ta demande :** `CLAUDE.md`.

---

## 5. Résultats des tests et contrôles

| Contrôle | Résultat |
|---|---|
| `node --check` (15 fichiers modifiés ou créés) | 15/15 OK |
| `npm run check` (backend) | OK |
| `npm run test:v1` — exécution propre finale | **sortie 0** · unitaires **526/530** (0 échec, 4 ignorés : gel V2/V3) · bout en bout **12/12** (7 parcours V1 + 5 preuves de correction) |
| `test:v1` — exécution précédente, sous charge (builds web et mobile en parallèle) | unitaires 526/530 (0 échec, 4 ignorés) · bout en bout **0/12 : PostgreSQL embarqué injoignable au démarrage**, même port pour les deux fichiers · relancé seul : **12/12** → fragilité du banc sous charge |
| `check:migrations` (base vierge embarquée) | 27 migrations, aucune dérive (exécuté ce matin, aucun schéma modifié depuis) |
| `check:perms` | 0 permission manquante (46 utilisées sur 152 définies) |
| `check:trace:v1` | 11 familles, 50/50, sortie 0 |
| `check:req:v1` | 71/73, sortie 1 (NFR-04, NFR-07 ; identifiants non catalogués ID-10, PROD-05) → D10 |
| Web : `tsc --noEmit` / `vite build` / `vitest` | 0 erreur / OK (2 906 modules) / **64/64** |
| Mobile : `tsc --noEmit` | 0 erreur |
| Mobile : `node --test tests/*.mts` | **339/348, 9 échecs** (préexistants dans `1d310f1`, sources testées identiques à `HEAD`) → D8, D9 |
| Mobile : `expo export --platform android` | OK, bundle Hermes de 10 Mo, Expo **58.1.0** |
| Mobile : `expo-doctor` | **19/20** : `android.usesCleartextTraffic` hors schéma dans `app.json` → D7 |
| Contrat clients ↔ backend | 144 + 144 appels, 0 route inexistante atteignable |
| `npm audit --omit=dev` | backend : 1 high (`zod`, majeur) · web : 3 high (`ws` via `socket.io-client`) · mobile : 18 (1 critique, 11 high) **non traités** → D4, D5, D6 |

**Important :** tous ces tests portent sur des bases embarquées jetables. **Ils ne prouvent pas la conformité de la base de production.**

---

## 6. État exact de `main`

- `HEAD` = `1d310f1`, identique à `origin/main`. **Aucun commit, push, merge ni branche créé.** Aucune opération sur Render, Supabase ou Expo dans cette étape.
- Copie de travail : 21 fichiers modifiés, 70 supprimés (déplacés dans `medoc/`), 8 éléments non suivis.

---

## 7. Décisions requises (opérations arrêtées)

| # | Sujet | Constat | Options |
|---|---|---|---|
| D1 | Emplacement documentaire | `medoc/` non validé ; 6 scripts pointent vers les anciens chemins, dont 3 cassés | valider `medoc/` (puis corriger les 6 scripts) ou restaurer `docs/` |
| D2 | `backend/docs/DOC-TECH-1.md` | version de 182 lignes écrasée par collision lors du déplacement (intacte dans `HEAD`) | restaurer sous un autre nom, ou abandonner |
| D3 | Limiteur **global** | 300 requêtes / 15 min **par IP** sur toute l'API : un NAT partagé reste un risque (E1 ne couvrait que l'authentification) | relever, compter par utilisateur, ou conserver |
| D4 | `zod` 3 → 4 | seule vulnérabilité backend restante ; changement majeur touchant toutes les validations | planifier, ou accepter le risque (corps limité à 1 Mo) |
| D5 | Dépendances mobile (18, dont 1 critique) | la correction réécrirait `package-lock.json` (montée SDK 58.1 non commitée) | autoriser `npm audit fix` mobile après validation du SDK |
| D6 | Web : `ws` via `socket.io-client` | « correctif » npm = rétrogradation majeure ; temps réel désactivé en production | accepter, ou mettre à jour `socket.io-client` |
| D7 | `app.json` : `usesCleartextTraffic: true` | hors schéma Expo, inclus dans l'APK du matin ; le mécanisme correct existe déjà (`app.config.ts:91`) | retirer, ou conserver |
| D8 | Espace « membre » des rôles non V1 | `/calls` (ajouté par `1d310f1`) et `/messages` affichés à INVESTOR, API_CLIENT et PUBLIC_USER, qui n'ont **pas** les permissions → **403** ; 7 tests en échec | retirer ces entrées pour les rôles sans permission, ou ajuster le test |
| D9 | Tableau de bord admin mobile | réduit par `2c0fa38` (6 cartes et 3 sources du web absentes) ; 2 tests de parité en échec | rétablir la parité, ou accepter un tableau de bord mobile compact (ajuster le test) |
| D10 | **Contradictions documentaires** | **(a)** Academia : fondations V1 (`V1.md` F12, Stratégique §4.3 F) contre V2 (charte), avec tables déjà en base · **(b)** Messagerie, appels, push : en V1 dans la charte, absents de `V1.md` §3, « Communication : base » dans le Stratégique, `MSG`/`NOTIF` classés V2 dans le catalogue · **(c)** MFA : V1 (Stratégique) contre V4 (catalogue) · **(d)** NFR-04 (survente, module `market`) classée V1 dans le catalogue · **(e)** NFR-07 « temps réel en lecture seule » classée V1, alors que le socket accepte `send_message` · **(f)** ID-10 et PROD-05 absents du catalogue · **(g)** Stratégique §4.3 : campagnes agricoles, activités agricoles, inventaire initial → **absents de `main`** et absents de `V1.md` · **(h)** invitations et import de membres présents alors que `V1.md` §3.10 exige confirmation | arbitrage du périmètre, document par document |
| D11 | Audit des consentements de coopérative | les changements de statut et de consentement d'un membre ne sont pas audités (seul le retrait l'est) | ajouter l'audit, ou conserver |
| D12 | Garde « dernier SUPER_ADMIN » | encore hors transaction pour la suspension et la suppression de compte (hors périmètre E2) | étendre la correction E2 |
| D13 | Constats faibles de l'audit | F1 `SUPPORT_AGENT` avec droits d'écriture producteur · F2 `SETTINGS_SECRET_KEY` se rabat sur la clé de service · F3 scripts ponctuels et adresse e-mail dans le dépôt · M6 `/` et `/docs` annoncent la version 5.0.0 | au cas par cas |
| D14 | Hypothèse `trust proxy 1` | suppose un seul proxy devant l'API sur Render | à vérifier sur Render |

---

## 8. Réserves de production (inchangées, aucune opération)

- Base réellement utilisée par Render **non identifiée** ; la production exécute un code antérieur au 2026-11-24.
- Base `uatx***` : 26/27 migrations, **`20260919000000_v1_form_parity` non appliquée**, 7 colonnes absentes (`farms.farm_type`, `manager_name`, `photos` ; `plots.soil_type`, `description` ; `productions.losses_quantity`, `observations`). Le code de `main` y échouerait sur fermes, parcelles et récoltes.
- État réel de la base de production : non vérifié.
- Les tests embarqués ne valent pas preuve de conformité de la production.
