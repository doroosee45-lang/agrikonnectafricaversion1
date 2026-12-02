# AGRIKONNECT AFRICA V1 — Rapport d'exécution des arbitrages D1 à D14

- **Date :** 2026-12-02
- **Branche :** `main` (avant commit : `1d310f1`)
- **Décisions appliquées :** arbitrages officiels du responsable du 2026-12-02, sur la base du [dossier de décisions](DOSSIER_DECISIONS_V1_D1-D14_2026-12-02.md)
- **Preuves :** [preuves-v1-2026-12-02/](preuves-v1-2026-12-02/)

---

## 0. Verdict

| Statut | Contenu |
|---|---|
| **✔ Terminé et vérifié** | D10-a à D10-h ; D1, D2, D3, D5, D7, D8, D9, D11, D12 ; D13 (F1, F2, F3, M6) ; D4, D6, D14 (décisions sans changement de code, documentées) |
| **⚠️ Contrôle en échec, antérieur et non arbitré** | `check-hardware-doc` : 76 références de ligne invalides dans `medoc/GEOSPATIAL_BACKEND_CONFIGURATION.md` (voir §3) |
| **◐ Terminé, non vérifié** | Comportement en navigateur (V1-A12) et sur appareil (V1-A13) : aucune exécution d'interface |
| **Hors autorisation (inchangé)** | Base Render non identifiée ; migration `20260919000000_v1_form_parity` à appliquer sur `uatx***` ; push ; déploiement |

**Les arbitrages sont appliqués et vérifiés.** La V1 n'est pas pour autant déclarée terminée : les critères V1-A12 et V1-A13 (vérifications en navigateur et sur appareil) et les réserves de production restent ouverts.

---

## 1. Décisions appliquées

### D10 — Contradictions documentaires

| Réf. | Décision | Implémentation | Fichiers |
|---|---|---|---|
| D10-a | (A) Fondations Academia en V1, sans route ni activation | Charte amendée : les tables de fondation et les permissions sont en V1, les routes et interfaces en V2 | `AGRIKONNECT_ARCHITECTURE_CHARTER.md` |
| D10-b | (A) Messagerie, appels et push en V1 | `MSG` et `NOTIF` en V1 dans les deux catalogues (`MSG-01…04`, `NOTIF-01…04`) | `backend/scripts/check-traceability.mjs`, `check-requirements.mjs` |
| D10-c | (A) MFA en V1 | Famille `MFA` en V1 (`NFR-01` y était déjà dans le catalogue par identifiant) | `check-traceability.mjs` |
| D10-d | (A) NFR-04 en V2 | Reclassement | `check-requirements.mjs` |
| D10-e | (B) Écriture par socket conservée | `NFR-07` amendée : « temps réel sans écriture directe en base ; envoi `send_message` délégué au service REST sous `sendGuard` » ; citation ajoutée dans `sendGuard.js` | `check-requirements.mjs`, `backend/src/realtime/sendGuard.js` |
| D10-f | (A) Catalogage d'`ID-10` et `PROD-05` | Entrées ajoutées, citations d'implémentation dans `idempotency.js` (ID-10) et `productions.service.js` (PROD-05). **Libellé de PROD-05 tiré du test existant** : « seules les récoltes déclarées par l'utilisateur sont éditables (`canEdit`) ». Ton message le décrivait comme « traçabilité lot/récolte », ce qui ne correspond pas à ce que le test vérifie. | `check-requirements.mjs`, `src/middleware/idempotency.js`, `src/modules/productions/productions.service.js` |
| D10-g | (A) Campagnes, activités, inventaire hors V1 | Inscrit dans la charte | `AGRIKONNECT_ARCHITECTURE_CHARTER.md` |
| D10-h | (A) Invitations et import confirmés en V1 | Inscrit dans la charte ; aucun changement de code | `AGRIKONNECT_ARCHITECTURE_CHARTER.md` |

**Écarts avec les chiffres attendus dans ta consigne.** Ils découlent directement de D10-b et D10-c :
- `check:trace:v1` donne **59/59** sur 14 familles, et non 50/50 : `MSG` (4), `NOTIF` (4) et `MFA` (1) entrent dans la V1.
- `check:req:v1` donne **82/82**, et non 73/73 : les 8 exigences `MSG` et `NOTIF` entrent dans la V1, NFR-04 en sort, ID-10 et PROD-05 y entrent.

### D1 à D14 — Arbitrages techniques

| Réf. | Décision | Implémentation | Preuve |
|---|---|---|---|
| D1 | (C) Rapports dans `docs/`, référentiel dans `medoc/` | 6 scripts redirigés vers `medoc/` : `check-cdc` (2 lectures), `check-hardware-doc`, `recalibrate-hardware-doc`, `check-requirements` (corpus), `check-traceability --md` (écriture), `package.json` `docs:requirements`. `.gitignore` : exception pour les journaux `docs/preuves-*/`, captures `medoc/captures-parite-roles/` toujours exclues (décision de `e033623`). | `check:cdc` OK ; `check-hardware-doc` lit bien `medoc/` |
| D2 | (A) Restaurer DOC-TECH-1 backend | `medoc/DOC-TECH-1-backend.md`, extrait de `HEAD` | empreinte `ff5fd0b…` identique, 182 lignes |
| D3 | (B) Limiteur global à 1 000 / 15 min / IP | `LIMITE_GLOBALE_PRODUCTION = 1_000` | `tests/authRateLimitV1.test.mjs` (D3) |
| D4 | (B) `zod` 3 conservé | aucun changement | `npm audit` : 1 high (`zod`), risque accepté |
| D5 | (A) SDK 58.1 validé + `npm audit fix` mobile | `apps/Mobile/package-lock.json` (`package.json` inchangé par la correction). Vulnérabilités : 18 → 14, **la critique (`cross-spawn`) est corrigée** ; les 14 restantes exigent des changements majeurs. | `expo-doctor` 20/20 |
| D6 | (B) `ws` web accepté | aucun changement | `VITE_REALTIME_ENABLED=false` en production |
| D7 | (A) Retrait de `usesCleartextTraffic` | `apps/Mobile/app.json` | `expo-doctor` **20/20** |
| D8 | (A) Filtrage par permission | `PERMISSIONS_COMMUNICATION` + `filtrerCommunication`, appliqués à tous les espaces, web (`AppLayout.tsx`) et mobile (`menuPour`). Résultat : BUYER, SUPPLIER, TRANSPORTER et LAB_PARTNER voient Messages et Appels ; INVESTOR, API_CLIENT et PUBLIC_USER ne les voient plus (plus de 403). | `roles-espaces.test.mts` (attendus explicites par rôle, plus contrôle de cohérence route ↔ permission), `roles-navigation.test.ts` 37/37 |
| D9 | (B) Cockpit admin mobile compact | Le tableau de bord admin sort de la parité « mobile ⊇ web ». Un test dédié garde le cockpit (`adminApi.dashboard`, `verificationApi.adminQueue`, `adminApi.audit`) et liste explicitement ce qui est réservé au web (`dashboardExport`, `farmApi.list`, `referenceApi.countries`). | `dashboard-parity.test.mts` 14/14 |
| D11 | (A) Audit des consentements | `cooperative.member.update` (ancien et nouveau statut et consentement) dans la transaction ; le retrait garde `cooperative.member.remove` | tests COOP, `test:v1` |
| D12 | (A) Garde transactionnelle étendue | Suspension et suppression : transaction, verrou de gouvernance, garde rejouée sous le verrou. **Défaut supplémentaire corrigé**, inhérent à la garde : elle comptait les adhésions portant le rôle sans regarder le statut du **compte**. Un Super Admin suspendu restait compté, si bien qu'on pouvait suspendre successivement tous les titulaires. Seuls les comptes `ACTIVE` et non supprimés comptent désormais. | e2e PostgreSQL réel : suspensions successives → 409 au dernier ; suspensions simultanées → une seule passe ; il reste toujours 1 titulaire actif |
| D13-F1 | (A) `SUPPORT_AGENT` hors `PRODUCER` | `SUPPORT_AGENT` : 97 → 20 permissions (celles ouvertes à tous, plus `messages.*` et `calls.*`, conservées pour les 8 rôles V1). Aucun autre rôle ne perd la messagerie ni les appels. | `roles-parite-fonctionnelle.test.mts` mis à jour (plus de raccourci parcelles ou récoltes pour l'agent d'appui) |
| D13-F2 | (A) `SETTINGS_SECRET_KEY` exigée en production | `src/config/settingsKey.js` : refus de démarrer en production sans la clé ; plus de repli sur la clé de service en production | `tests/settingsKeyV1.test.mjs` 4/4 ; `publicWebUrl.test.mjs` mis à jour (clé fournie au démarrage simulé) |
| D13-F3 | (A) 13 scripts hors du suivi Git | `git rm --cached` (fichiers conservés sur le disque) et entrées `.gitignore` | aucune référence dans `src/`, `scripts/`, `tests/`, `package.json` |
| D13-M6 | (A) Métadonnées 1.0.0-V1, parseurs morts retirés | `GET /` et `GET /docs` : `version: 1.0.0-V1`, `scope: V1 FONDATION`, routes publiques réellement montées ; parseurs `/geospatial/imports` et imports devenus inutiles supprimés | `npm run check` OK, contrat OpenAPI inchangé (179 opérations) |
| D14 | (A) `trust proxy 1` conservé | aucun changement de code | vérification en production à faire (§4) |

---

## 2. Résultats de la suite de contrôle

| Contrôle | Résultat |
|---|---|
| `node --check` (26 fichiers modifiés ou créés) | 26/26 OK |
| `npm run check` | OK |
| `check:perms` | 0 permission manquante |
| `check:trace:v1` | **59/59** (14 familles), sortie 0 |
| `check:req:v1` | **82/82**, sortie 0 |
| `check:cdc` | OK, tous les identifiants du cahier des charges sont couverts |
| `check-hardware-doc` | **ÉCHEC** : 76 références de ligne invalides (§3) |
| Contrat OpenAPI régénéré | inchangé (145 chemins, 179 opérations) |
| `test:v1`, unitaires | **531/535, 0 échec, 4 ignorés** (gel V2/V3) |
| `test:v1`, bout en bout | **13/13** : parcours V1 1 à 7, plus E2 ×2, D12, M1, M2, M3 |
| Web : `tsc --noEmit` / `vite build` | 0 erreur / OK |
| Web : `vitest` | **64/64**, exécuté fichier par fichier : roles-navigation 37, calls-machine 12, perimetre-v1 5, home 5, hero-carousel 3, farmer-plots 2 |
| Mobile : `tsc --noEmit` | 0 erreur |
| Mobile : `node --test tests/*.mts` | **348/348, 0 échec** |
| Mobile : `expo-doctor` | **20/20** |
| `npm audit --omit=dev` | backend 1 high (`zod`, D4) · web 3 high (`ws`, D6) · mobile 14 (5 moderate, 9 high), plus aucune critique |

### Incidents d'exécution (rapportés tels quels)

La machine était saturée : moins de 650 Mo de RAM libre sur 7,9 Go. En cause, des processus qui **ne sont pas de mon fait** : `expo start` (mobile), `node --watch src/server.js` (backend de développement), un `npm ci` lancé à 11:08, et 13 processus PostgreSQL embarqués du projet `V2 propre/agrikonnect-africa-v2-audit`. Conséquences :

1. **`test:v1`, première exécution.** Les unitaires étaient à 530/535 avec **1 échec réel, causé par D13-F2** : le test de démarrage en production ne fournissait pas `SETTINGS_SECRET_KEY`. Il a été corrigé, puis relancé à 531/535 sans échec. Les 13 tests de bout en bout ont expiré à 300 s, **au démarrage** du PostgreSQL embarqué, avant toute assertion.
2. **Relance de bout en bout seule :** même expiration. J'ai alors arrêté deux processus `postgres --single` bloqués en initialisation, que **mes** tests avaient lancés. Je n'ai touché à aucun processus d'un autre projet.
3. **`vitest` groupé :** ses processus de test n'ont pas pu démarrer (délai dépassé). Il a donc été exécuté fichier par fichier : 64/64.
4. **Dernière tentative de bout en bout, une fois la mémoire libérée :** **13/13**.

---

## 3. Point non arbitré : `check-hardware-doc`

- **Constat :** 76 références de ligne de `medoc/GEOSPATIAL_BACKEND_CONFIGURATION.md` ne correspondent plus à `backend/src/config/hardware.js`.
- **Ce n'est pas causé par cette intervention.** Le document est identique à `HEAD` (déplacé tel quel), et `hardware.js` n'a pas été modifié. Le code date du 01/12 (`0fbbc2a`), le document du 24/11 (`e10e28c`).
- **Correction possible :** `node backend/scripts/recalibrate-hardware-doc.mjs` (réécrit les numéros de ligne du document).
- **Non exécutée :** cela modifierait un document du référentiel `medoc/`, hors des arbitrages reçus. **Décision requise.** Ce document relève du Bloc 2 (géospatial et matériel), pas du périmètre fonctionnel V1.

---

## 4. Points d'attention avant tout redéploiement (hors autorisation de cette étape)

1. **D13-F2 :** `SETTINGS_SECRET_KEY` doit exister sur Render, faute de quoi **l'API refuse de démarrer**. Si des paramètres secrets ont été chiffrés jusqu'ici avec la clé de service, `SETTINGS_SECRET_KEY` doit recevoir **cette même valeur**, faute de quoi ces secrets doivent être ressaisis.
2. **Migration `20260919000000_v1_form_parity`** à appliquer sur `uatx***` (`npx prisma migrate deploy`), **après identification de la base réellement utilisée par Render**. Le code de `main` échoue sans les 7 colonnes qu'elle ajoute.
3. **D14 :** vérifier en production que `req.ip` correspond bien au client (un seul proxy Render).
4. **D13-F3 :** l'adresse e-mail de `bootstrap-super-admin.sql` reste dans l'**historique** Git. Retirer le fichier du suivi ne réécrit pas l'historique.
5. **Charte :** elle place toujours « Temps réel Socket.IO » en V2, alors que D10-e conserve l'envoi de messages par socket en V1. Non modifié, à arbitrer si tu le souhaites.
6. **Fichiers non suivis, non commités (pas de mon fait) :** `archi.md`, `audittableau.md`, `backend/scripts/seed-v1-pilote-rdc.mjs`. Ils ne contiennent aucun secret, mais aucun arbitrage ne couvre leur publication.
