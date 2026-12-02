# AGRIKONNECT AFRICA V1 — Rapport de clôture du 2026-12-02 (décisions finales)

- **Suite de :** [RAPPORT_EXECUTION_ARBITRAGES_V1_2026-12-02.md](RAPPORT_EXECUTION_ARBITRAGES_V1_2026-12-02.md) (commit `0188754`)
- **Décisions appliquées :** les 4 décisions finales du responsable du 2026-12-02

---

## 1. Décisions appliquées

| # | Décision | Réalisé | Preuve |
|---|---|---|---|
| 1 | `check-hardware-doc` retiré du périmètre V1 (Bloc 2) | Le script n'était appelé par aucun script npm, ni par `test:v1`, ni par la CI : il est désormais annoté « hors périmètre V1, contrôle du Bloc 2 ». `medoc/GEOSPATIAL_BACKEND_CONFIGURATION.md` porte en tête une mention d'archive Bloc 2 (numéros de ligne non tenus à jour). **Aucun recalibrage.** | `backend/scripts/check-hardware-doc.mjs`, `medoc/GEOSPATIAL_BACKEND_CONFIGURATION.md` |
| 2 | Charte alignée sur D10-e et points d'ancrage V1 → V10 | Temps réel Socket.IO dès la V1 (diffusion, plus `send_message` encadré par `sendGuard`). Points d'ancrage décrits, avec leurs limites connues. | `AGRIKONNECT_ARCHITECTURE_CHARTER.md` §1 |
| 3 | Nettoyage des fichiers non suivis | `archi.md` et `audittableau.md` **supprimés** (jamais suivis par Git). `backend/scripts/seed-v1-pilote-rdc.mjs` **ajouté** au dépôt, après contrôle : 7 adresses pilotes `@agrikonnect.africa`, aucun téléphone, mots de passe écrits seulement dans `backend/tmp/` (ignoré). | `git status` |
| 4 | Migration `20260919000000_v1_form_parity` sur `uatx***`, puis push | Migration appliquée (`prisma migrate deploy`), **0 dérive**, push de `main` | §2 |

## 2. Migration de la base V1 `uatx***`

| Étape | Résultat |
|---|---|
| `prisma migrate status` (avant) | 27 migrations dans le dépôt, **1 non appliquée** : `20260919000000_v1_form_parity` |
| `prisma migrate deploy` | « All migrations have been successfully applied », sortie 0 |
| `prisma migrate diff --from-schema-datasource … --to-schema-datamodel … --exit-code` | **« No difference detected », sortie 0 : 0 dérive** |
| `prisma migrate status` (après) | « Database schema is up to date! » (27/27) |
| Recoupement en lecture seule (colonnes du client Prisma comparées à `information_schema`) | 0 colonne manquante (les 7 colonnes `farm_type`, `manager_name`, `photos`, `soil_type`, `description`, `losses_quantity`, `observations` sont présentes) · RLS 112/112 · 0 droit `anon`/`authenticated` — `preuves-v1-2026-12-02/journaux/verif-uatx-apres-migration.json` |

**Réserve maintenue :** `uatx***` est la base V1 désignée le 2026-12-01. L'audit du 2026-12-02 a montré que l'API Render de production utilise **très probablement une autre base**, toujours non identifiée. Cette migration **ne vaut donc pas mise à niveau de la production**.

## 3. Points d'ancrage du socle V1 pour V2 → V10

**Vérifié dans le code de `main` :**
- `Membership.roles` est de type `Role[]` (plusieurs rôles par adhésion). Les rôles effectifs sont limités à l'organisation active (`resolveTenant`, test de bout en bout d'isolation inter-organisations).
- Isolation territoriale : `Organization.countryCode`, `province`, `currency`, avec un index `(countryCode, province)`. `country_code` et `province` sont recopiés sur parcelles et récoltes.
- Codes traçables uniques `PLT-<pays>-<8>` et `LOT-<pays>-<année>-<8>` (`backend/src/shared/traceCodes.js`, index uniques `plots_code_key` et `productions_lot_code_key`).
- Outbox `domain_events` (curseur `BIGSERIAL`, `schemaVersion`), écrite **dans la même transaction** que la donnée (tests de bout en bout 7 et M1).
- API d'intégration en lecture seule : `GET /api/v1/integration/events`, `/farms/:id`, `/plots/:id`, `/harvests/:id`, réservée aux jetons de service.

**Ce qui ne peut pas être prouvé aujourd'hui :** l'adéquation « à 100 % » aux versions V2 à V10. Leurs spécifications détaillées ne sont pas implémentées, donc aucun test ne peut le démontrer. Ce qui est établi : les ancrages existent, sont testés pour la V1, et les **limites connues ci-dessous se corrigent toutes par ajout**, sans modification destructrice du schéma ni des contrats existants :
1. authentification inter-services par jetons statiques (`INTEGRATION_SERVICE_TOKENS`), et non encore JWT/HMAC + Idempotency-Key comme prévu par la charte pour le Bloc 2 ;
2. catalogue d'événements limité aux exploitations, parcelles, récoltes et rôles ;
3. code de repli posé par la base (`agk_trace_code`, hors API) sans le pays ;
4. `config/hardware.js` (Bloc 2) encore validé au démarrage de l'API (mode `NONE`).

## 4. Vérifications après ces ajustements

Ces ajustements ne touchent aucun code exécuté par l'API ni par les clients : commentaire d'en-tête d'un script hors V1, documentation, charte, ajout d'un script autonome. La suite complète passée avant le commit `0188754` reste donc valable (`test:v1` 531/535 + 13/13 ; web 64/64 ; mobile 348/348 ; `expo-doctor` 20/20 ; `check:trace:v1` 59/59 ; `check:req:v1` 82/82). Contrôles relancés pour ce commit : `node --check` des deux scripts modifiés ou ajoutés.

## 5. Statut de la V1

| Statut | Contenu |
|---|---|
| ✔ Terminé et vérifié | Corrections d'audit, arbitrages D1 à D14, décisions finales 1 à 4, base `uatx***` à jour (0 dérive) |
| ◐ Non vérifié | Fonctionnement en navigateur (V1-A12) et sur appareil (V1-A13) |
| Réserves | Base de production Render non identifiée ; `SETTINGS_SECRET_KEY` à vérifier sur Render avant redéploiement ; vérification `trust proxy` en production (D14) |

**Le travail V1 n'est pas déclaré terminé** tant que V1-A12 et V1-A13 ne sont pas vérifiés et que la base de production n'est pas identifiée.
