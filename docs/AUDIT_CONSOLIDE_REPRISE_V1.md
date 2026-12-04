# AUDIT CONSOLIDÉ DE REPRISE — AGRIKONNECT AFRICA V1 (BACKEND, WEB, MOBILE)

| Élément | Valeur |
|---|---|
| Date | 2026-12-03 |
| Nature | Audit de cadrage **en lecture seule**. Aucune modification de code, de configuration, de base ni d'environnement distant. |
| Base | `HEAD` = `1dbbb3e8bbbeef164d7c9dca124554047f128e33` (`main`, 3 commits locaux non poussés : `a057385` R1/VER-03, `3b82324` N1, `1dbbb3e` N2/A-B — **gelés**) |
| Sources | Charte d'architecture ; `RAPPORT_CONSOLIDE_V1_2026-12-02` ; `RAPPORT_EXECUTION_ARBITRAGES_V1_2026-12-02` ; `RAPPORT_CLOTURE_V1_2026-12-02` ; `AUDIT_PREPROD_BACKEND_DB_V1` ; `AUDIT_PREPROD_WEB_MOBILE_V1` ; cadrages VER-03, N2, CA7 ; relecture ciblée du code actuel |
| **Statut** | **V1 NON CLÔTURÉE. Phase 2 OUVERTE, NON VALIDÉE.** Aucune recette globale n'a eu lieu. |

> **Principe de lecture.** Un test automatisé vert prouve le comportement d'un module dans un environnement contrôlé. **Il ne prouve pas** qu'un parcours fonctionne dans un navigateur réel (A12) ou sur un appareil Android réel (A13). Aucun des deux n'a été exécuté à ce jour. Tout élément marqué « terminé » ci-dessous l'est **au niveau du code et des tests automatisés**, sauf mention contraire.

---

## 0. Synthèse

| Catégorie | Nombre | Éléments |
|---|---|---|
| Bloquantes pour la recette V1 | 4 | N4, A12, A13, R2 |
| Majeures | 6 | R10, R9, RK1, F-10, prod DB non identifiée, R4 |
| Moyennes | 9 | R8, R6, RK3, K-7, F-04, WM-F2, WM-F8, R13, K-4/A17 |
| Mineures | 7 | F-02, F-09, WM-F1, WM-F10, WM-F11, R5 (si hors V1), avertissement `MODULE_TYPELESS_PACKAGE_JSON` |
| Décisions métier en attente | 11 | §4 |
| Déjà corrigées | H-01..H-03, M-01..M-13, F-01, F-03, F-05..F-08, W-H1/W-H2, M-H1/M-H2, WM-M1..M9, WM-F3..F7, WM-F9, R1/VER-03, N1, N2, D1..D14, R7 (code) | §1 |

---

## 1. Ce qui est réellement terminé

### 1.1 Preuves mesurées pendant cet audit

| Contrôle | Résultat | Portée réelle |
|---|---|---|
| `npm run test:v1` (backend), partie unitaire/intégration, 48 fichiers | **565 tests : 564 réussis, 0 échec, 1 ignoré** (QR lot — V3, hors V1) | Logique backend, contrats, signatures webhook, liens web |
| `npm run test:v1`, partie bout en bout (PostgreSQL embarqué, 5 fichiers) | **39/39 réussis**, 0 échec ; commande complète : **code 0** | Parcours API sur base réelle embarquée |
| Mobile `tsc --noEmit` (TypeScript 6.0.3) | **0 erreur**, 273 fichiers | Typage uniquement |
| Mobile `node --test` | **402/402**, 62 suites | Logique, parité de navigation, périmètre V1 |
| Web (mesuré au commit `1dbbb3e`, code inchangé depuis) | vitest **96/96**, `tsc` 0, `vite build` 0 | Typage, logique, compilation |

### 1.2 Fonctions V1 terminées au niveau code (matrice V1-F01..F13)

| Id | Fonction | État code | Ce qui manque pour être « réellement terminée » |
|---|---|---|---|
| V1-F01 | Socle (Express, Prisma, React/Vite, Expo 58.1, 27 migrations) | ✔ | Base de production à identifier |
| V1-F02 | Identité : inscription, connexion, session, MFA, reset | ✔ | Parcours navigateur / appareil ; e-mails Supabase Auth hors `EMAIL_PROVIDER` (F2 CA7) |
| V1-F03 | Organisations | ✔ backend | Interfaces non exécutées |
| V1-F04 | Rôles et permissions (`check:perms` 0 manquante, 404 inter-tenant) | ✔ | RK3 (MODERATOR) |
| V1-F05..F09 | Producteurs, exploitations, parcelles, cultures, productions | ✔ (e2e étapes 2-5) | Interfaces non exécutées |
| V1-F10 | Coopératives (fondations), import de membres | ✔ ; R7 : import en deux temps (`dryRun`) présent dans `MemberImport.tsx` | Vérification navigateur |
| V1-F11 | Accès mobile | ✔ tests 402/402 (les 9 échecs du 02/12 sont résolus) | **Appareil jamais testé (A13)** |
| V1-F12 | Fondations Academia | Hors travaux (interdit) | Conflit charte / `V1.md` non tranché |
| V1-F13 | Qualité | ✔ tests verts | Documentation (A17) |
| VER-03 | Décision de vérification Web et Mobile (R1) | ✔ `a057385` | Recette réelle |
| N1 / N2 | Carte file de vérification ; statut APPROVED | ✔ `3b82324`, `1dbbb3e` | Recette réelle |

### 1.3 Corrections d'audit déjà appliquées

- Backend (`c7a2050`, `9a45616`) : H-01..H-03, M-01..M-13, F-01, F-03, F-05..F-08 ; limiteur fail-safe (M-11) ; fixture de surface anonyme (181 routes).
- Web/Mobile (`5dcd636`) : W-H1, W-H2, M-H1, M-H2, WM-M1..M9, WM-F3..F7, WM-F9.
- Arbitrages D1..D14 appliqués (`RAPPORT_EXECUTION_ARBITRAGES`), sauf D14 (`trust proxy`) qui reste à vérifier sur Render.
- Hygiène : backup Mobile retiré localement (tsc 528 → 0) ; commit de retrait en attente (AUT-R6).

---

## 2. Ce qui reste à développer

| Id | Élément | Backend | Web | Mobile | Classe |
|---|---|---|---|---|---|
| **N4** | Écran de **dépôt** d'une demande de vérification par le producteur (VER-01). Aujourd'hui une demande ne peut être créée que par API. | Route existante | **à créer** | **à créer** | **Bloquante** (VER-01 non opérationnelle) |
| RK1 | Pièces jointes d'une demande non servies à l'administrateur qui décide | **à créer** (lecture signée Storage, contrôle de permission) | affichage | affichage | Majeure |
| R6 | Pause / reprise des tâches planifiées sans interface | existant | **à créer** (admin) | facultatif | Moyenne |
| RK2 | `review()` ne propage APPROVED que pour FARM (`verification.service.js:224`) | à étendre **après décision** | — | — | Selon décision (§4) |
| R5 | Carte publique réduite (sans diagnostic multi-source, NDVI, territoire). La carte actuelle (`MapPage.tsx`, 323 lignes) affiche des positions approchées depuis `GET /public/map`. | selon décision | selon décision | — | Mineure si hors V1, majeure sinon |

---

## 3. Ce qui nécessite une correction

| Id | Constat (vérifié dans le code actuel) | Fichier | Classe |
|---|---|---|---|
| **R10** | Conversation ouverte sur Mobile : rafraîchie seulement à l'ouverture, au retour au premier plan et sur événements temps réel. Avec `REALTIME_ENABLED=false` en production (`render.yaml`), **un message reçu n'apparaît pas tant que l'écran reste ouvert**. La liste des conversations, elle, est interrogée toutes les 6 s. | `apps/Mobile/src/features/messaging/conversation/useConversation.ts:92-95` | **Majeure** |
| **R9** | Socket d'appels Web ouvert sans garde `REALTIME_ENABLED` : tentatives de reconnexion permanentes (jusqu'à 15 s d'intervalle) contre un serveur sans Socket.IO | `apps/web/src/features/calls/realtime.ts` | **Majeure** (bruit réseau, erreurs console, charge) |
| **F-10** | Push : `upsert` sur `(provider, token)` réattribue un jeton actif d'un autre utilisateur à celui qui le présente | `backend/src/modules/push/push.service.js:50-58` | Majeure (sécurité, faible probabilité) ; impact nul tant que `PUSH_ENABLED=false` |
| **R8** | Export CSV : la requête utilise `responseType: 'text'` et `transformResponse` identité. En cas d'erreur, le corps JSON reste une chaîne : `toRequestError` lit `body.message` → `undefined`. **Le message serveur et le `requestId` sont perdus** (message générique d'axios). | `apps/web/src/services/endpoints.ts:668` ; `apps/web/src/services/http.ts:83-95` | Moyenne |
| K-7 | Deuxième route de décision `PATCH /admin/verifications/:id` à côté du flux R1 : deux chemins d'écriture pour une même décision | backend, module vérifications | Moyenne |
| F-04 | `notifyMany` : une requête par destinataire | backend notifications | Moyenne (performance) |
| R13 | `apps/Mobile/.metro-cache` suivi par Git (9 916 fichiers) | dépôt | Moyenne (hygiène, taille) |
| WM-F2 | Cache hors ligne Mobile non chiffré | Mobile | Moyenne |
| WM-F8 | Sourcemaps Sentry jamais envoyées | Web, Mobile | Moyenne (diagnostic production) |
| F-09 | Gabarits regex i18n à groupes paresseux multiples (coût polynomial, entrée ≤ 120 caractères) | `backend/src/shared/i18n/index.js:88-100` | Mineure |
| F-02 | Mot de passe : minimum 8 caractères | `auth.schema.js` | Mineure (dépend d'une décision) |
| WM-F1 | `npm audit` non traité | Web, Mobile | Mineure (à mesurer) |
| WM-F10 / WM-F11 | Poids des assets Mobile ; listes rendues par `.map()` | Mobile | Mineure |
| K-4 / A17 | `GUIDE_RECETTE_V1` et documentation obsolètes | docs | Moyenne (prérequis de recette) |

---

## 4. Ce qui nécessite une décision métier

| # | Décision | Options | Recommandation de l'agent |
|---|---|---|---|
| DM-1 | **N3** : 11 comparaisons `verificationStatus === 'VERIFIED'` (Web + Mobile) alors que le statut de décision est APPROVED | Aligner sur APPROVED / garder VERIFIED comme statut d'exploitation distinct | Trancher le vocabulaire avant toute correction (N3 reste exclue) |
| DM-2 | **RK2** : effet d'une approbation sur les sujets autres que FARM | FARM seul en V1 / tous les sujets | Écrire la règle par type de sujet |
| DM-3 | **RK3** : MODERATOR doit-il avoir `verifications.review` ? | Oui / non | Décision de gouvernance |
| DM-4 | **N4 avant CA7** (D-CA7-1) | (a) CA7 avec données API, N4 reste réserve ; (b) N4 d'abord | (b) : sinon VER-01 n'est pas démontrée |
| DM-5 | **Temps réel en production** | Activer `REALTIME_ENABLED` / rester en interrogation périodique | Si désactivé : corriger R9 et R10 par interrogation |
| DM-6 | **Push en production** (`PUSH_ENABLED=false`) | Activer en V1 / reporter | Si activé : F-10, R3, R4 deviennent bloquants |
| DM-7 | **R5** : périmètre de la carte | Carte simple V1 / restaurer NDVI, territoire | Carte simple en V1, reste en V2 |
| DM-8 | Politique de mot de passe (F-02) | 8 / 10-12 caractères | 10 minimum, ou 8 avec contrôle de fuite |
| DM-9 | Inscription par téléphone seul et SMS (F3, S0 du cadrage CA7) | V1 / V2 | Préciser si exigé en V1 |
| DM-10 | E-mails Supabase Auth hors `EMAIL_PROVIDER` (F2 CA7) | SMTP personnalisé Supabase / accepté | SMTP personnalisé avant production |
| DM-11 | Academia (V1-F12) : fondations V1 ou V2 | — | Hors travaux tant qu'interdit |

### Décisions acquises — registre V1 (mise à jour du 04/12/2026)

Les décisions ci-dessous ont été confirmées par le propriétaire du projet. Le détail et les décisions complémentaires encore ouvertes figurent dans `docs/CADRAGE_CONSOLIDE_DEC_ABC_V1.md`. Ces décisions ne valent **pas** autorisation d'implémentation.

| Réf. | Date | Décision acquise | Portée |
|---|---|---|---|
| DM-6 | 04/12/2026 | **Push inclus en V1.** Lever F-10 et AG-18 avant toute activation effective. | Réserves levées en local (a7fe5bd, 7f474b6). Activation non autorisée. |
| D10-b (rappel) | 04/12/2026 | **Messagerie et appels audio inclus en V1.** | Fonctions et permissions d'appel conservées. |
| DEC-A | 04/12/2026 | **Option B : blocage individuel d'un interlocuteur.** Il ne concerne que la relation entre deux utilisateurs, est réversible (déblocage) et appliqué par le Backend. Il reste distinct du blocage global de modération, dont la route ne doit pas être réutilisée. | Spécification préalable exigée. |
| DEC-B | 04/12/2026 | **Option B : les signalements de messages entrent dans `Report`.** Véritable file de modération, cycle de vie, actions journalisées, interfaces Web et Mobile. Aucune extension implicite de rôle ou de permission. | Spécification préalable exigée. |
| DEC-C | 04/12/2026 | **Option A : CallKeep en mode géré** (`selfManaged: false`). Aucune permission native ne doit être supprimée sans justification ni validation sur appareil. | Pas de changement de code. |

### Décisions complémentaires acquises — DEC-A et DEC-B (04/12/2026)

DEC-A et DEC-B sont **cadrés** sur les points ci-dessous. Le texte complet, la spécification et la matrice de traçabilité sont dans `docs/CADRAGE_CONSOLIDE_DEC_ABC_V1.md` (version 2, § 1.2 et § 5). Ces décisions **ne valent pas autorisation d'implémentation** (CL-1 et CL-2 en attente).

| Réf. | Décision acquise (résumé) |
|---|---|
| DC-A1 | Cible du blocage = utilisateur (`userId` / `senderId`), pas l'organisation |
| DC-A2 | Messages masqués pour le seul bloqueur, conservés, visibles des autres ; aucune notification au bloqueur |
| DC-A3 | Le bloqué est informé explicitement, sans autre donnée privée |
| DC-A4 | Masquage appliqué aussi dans les groupes |
| DC-A5 | Ni conversation directe, ni invitation, ni appel, dans les deux sens |
| DC-A6 | Permission existante `messages.write`, aucune nouvelle permission |
| DC-A7 | Messages de la période visibles après déblocage ; historique conservé |
| DC-A8 | Pas de motif ; audit `message.user.block` / `message.user.unblock` ; aucun accès des modérateurs |
| DC-A9 | 500 blocages actifs au plus ; limiteur existant |
| DC-A10 | Journaux de blocage conservés sans durée limite ; contraintes légales signalées à part |
| DC-B1 | Motif `HARASSMENT` ajouté (Backend, Web, Mobile, file) |
| DC-B2 | Message seul par défaut ; contexte sur demande, audit `report.context.view` |
| DC-B3 | Instantané JSON dans `Report.evidence` |
| DC-B4 | Examen, résolution, rejet motivé, transmission à un administrateur ; ni masquage global ni suspension |
| DC-B5 | Un seul signalement ouvert par utilisateur et par message, garanti en concurrence |
| DC-B6 | Déclarant informé de l'issue, sans détail de sanction |
| DC-B7 | Script de reprise locale `AuditLog` → `Report` (exécution distante soumise à autorisation) |
| DC-B8 | Route `POST /messaging/messages/:id/report` et permission `messages.write` conservées |

### Points de mise en œuvre encore ouverts (04/12/2026)

Ces points ne remettent pas en cause les décisions ci-dessus. Ils doivent être précisés avant l'implémentation (détail au § 6 du cadrage consolidé).

| Réf. | Question |
|---|---|
| R-1 | À quel moment le bloqué est-il informé (DC-A3) ? |
| R-2 | Portée de DC-A5 sur les conversations directes et les groupes, qui sont rattachés à des organisations |
| R-3 | Motifs proposés pour un message ; `HARASSMENT` partagé avec `POST /reports` |
| R-4 | Le blocage global doit-il apparaître dans la file de modération ? |
| R-5 | Nombre de messages du contexte (DC-B2) |
| R-6 | Mécanisme de transmission à un administrateur : nouveau statut `ESCALATED` (avec migration) ou non |
| R-7 | Pièces jointes dans la preuve |
| R-8 | L'information du déclarant est-elle soumise aux préférences de notification (NOTIF-03) ? |
| R-9 | Charte : `domain_events` pour les blocages et les signalements ? |
| R-10 | Statut des signalements repris |
| R-11 | Accès des ADMIN aux événements de blocage dans le journal d'audit |
| L-1 | Conservation sans limite (DC-A10) : vérification juridique à faire |
| L-2 | Preuve et contexte : politique de confidentialité, fiche de données Google Play, durée de conservation (D-N4-4) |

Autorisations de gouvernance également en attente : AUT-R6 (commit de retrait du backup), AUT-R7 (suppression de la quarantaine), push des 3 commits locaux, autorisations CA7 (A-1..A-10, E-1..E-14).

---

## 5. Ce qui nécessite une vérification sur environnement réel

| Id | Vérification | Classe | Prérequis |
|---|---|---|---|
| **A12** | Parcours Web complets dans un navigateur (inscription → exploitation → parcelle → production → vérification → messagerie → export) | **Bloquante** | Environnement de préproduction (CA7) |
| **A13** | Mobile sur appareil Android réel | **Bloquante** | R2 |
| **R2** | Build Android/EAS jamais produit pour la version actuelle ; `android/` local obsolète | **Bloquante** | Profil `ca7` proposé, non appliqué |
| R3 | Variables EAS non vérifiées | Majeure | Accès EAS |
| R4 | Push, appels natifs, partage CSV, temps réel jamais testés sur appareil | Majeure (selon DM-5/DM-6) | R2 |
| — | **Base de données réellement utilisée par Render non identifiée** ; état de ses migrations inconnu | **Majeure** | Accès lecture Render/Supabase |
| D14 | `trust proxy` derrière Render (IP client, limiteur) | Moyenne | Render |
| — | `SETTINGS_SECRET_KEY` présente sur Render | Majeure | Render (sans afficher la valeur) |
| R11 | Permissions Android sensibles déclarées sur Play | Moyenne | Console Play |
| R12 | CSP mesurée en conditions réelles | Moyenne | Préproduction |
| R7, R1, N1, N2 | Corrections vérifiées par tests, à confirmer à l'écran | Moyenne | A12/A13 |

---

## 6. Dépendances Backend / Web / Mobile

| Chaîne | Dépendance |
|---|---|
| N4 | Route backend de dépôt (existante) → écran Web + écran Mobile → recette VER-01 → CA7 |
| RK1 | Backend (lecture contrôlée des pièces jointes) → affichage Web et Mobile admin |
| RK2 / RK3 / N3 | Décision métier → backend (propagation, permissions seed) → libellés Web + Mobile (module partagé `decision-verification.ts`) |
| R9 / R10 | Décision DM-5 (flag backend `REALTIME_ENABLED`) → garde Web + interrogation Mobile |
| Push | DM-6 → backend FCM (F-10) → `google-services.json` + EAS (R2, R3) → appareil (R4) |
| R8 | Format d'erreur backend (JSON) ↔ lecture Web en mode texte |
| Toute recette | Préproduction isolée (CA7) → base identifiée et migrée → Web déployé → APK installé |

---

## 7. Ordre recommandé pour terminer V1

| Étape | Contenu | Prérequis |
|---|---|---|
| 0 | Décisions DM-1 à DM-10 ; AUT-R6 ; décision de push des 3 commits | — |
| 1 | **Lot C — corrections sans décision** : R8, R9, R10, F-10, K-7, F-04, F-09, R13 (retrait du suivi `.metro-cache`) | Autorisation d'implémentation |
| 2 | **Lot D — développements** : N4 (Web + Mobile), RK1, puis RK2/RK3/N3 selon décisions | Étape 0 |
| 3 | Mise à jour de `GUIDE_RECETTE_V1` et de la documentation (K-4, A17) | Étapes 1-2 |
| 4 | Identification de la base de production ; vérification Render (variables, `trust proxy`) en lecture | Accès |
| 5 | Préproduction isolée (CA7) et build EAS `ca7` | Autorisations CA7 |
| 6 | **Recette globale** A12 (navigateur) et A13 (appareil), avec procès-verbaux | Étape 5 |
| 7 | Correction des anomalies de recette, puis décision de clôture V1 | Étape 6 |

Chaque lot sera livré au format RCA → Impact → Implémentation → Preuves, avec `node --check`, `npm run check`, `npm run test:v1`, `tsc` + `vite build` (Web) et `tsc` (Mobile).

---

## 8. État Git et confirmation

| Élément | Avant l'audit | Après |
|---|---|---|
| Branche | `main...origin/main [ahead 3]` | identique |
| HEAD | `1dbbb3e8…` | identique |
| Indexés | 0 | 0 |
| Suivis supprimés (backup, AUT-R6 en attente) | 279 | 279 |
| Autres modifiés | 0 | 0 |
| Non suivis | 14 | 15 (+ le présent rapport) |
| `gerenere.md` | `ead0fb5c…` | inchangé |

- Aucune modification de code, configuration, base, Supabase, Render ou EAS. Aucun commit, push ni déploiement. CA7 non lancée. ACADEMIA et Marketplace non touchés. Le backup n'a fait l'objet d'aucun travail supplémentaire.
- **V1 n'est pas clôturée ; la Phase 2 n'est pas terminée.**
