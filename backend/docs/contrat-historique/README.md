# Contrat historique — opérations HORS V1 (archive, NON disponibles)

**Statut : ANALYSÉ (D2 / R-13).** Mission « Stabilisation finale du Backend V1 — D1 à D6 », 2026-11-27.

## Pourquoi ce dossier

Jusqu'à cette mission, `backend/src/docs/openapi.json` (servi par `GET /api/v1/docs/openapi.json`)
annonçait **434 opérations**, dont **262 n'existent pas** dans le Backend V1 monté
(`backend/src/routes/index.js`) : modules V2 à V5 retirés de la V1, ou routes V1 retirées. À l'inverse,
**12 opérations montées n'étaient pas documentées** (10 signalées par `check:mounts` + 2 membres de groupe
masquées par une entrée manuelle).

Cause racine (REPRODUIT) : `scripts/generate-openapi.mjs` n'acceptait que des apostrophes dans
ses expressions, alors que `routes/index.js` importe et monte avec des guillemets doubles ; le générateur
produisait **0 opération** et le contrat versionné n'était plus régénéré depuis le retrait des modules.

Décision D2 (option A) : le contrat servi décrit la **V1 réelle** ; les opérations hors V1 sont **isolées
ici, sans suppression aveugle** : leur description d'origine (y compris les notes sémantiques de
`/seasons/stats` et `/geospatial/imports`) est conservée intégralement.

## Contenu

| Fichier | Rôle |
|---|---|
| `OPENAPI_HORS_V1_HISTORIQUE.json` | Les 262 opérations retirées du contrat servi, **telles qu'elles figuraient** dans l'ancien contrat, + `x-statut-v1` et `x-consommateurs-detectes`. **Non servi, non contractuel.** |
| `README.md` | Ce document : méthode, classement, matrice des consommateurs. |

Empreinte SHA-256 (12 premiers caractères) de l'ancien `openapi.json` dont elles sont extraites : `b4201707fc4a`.

## Méthode (lecture seule)

1. Opérations de l'ancien contrat absentes du contrat **généré depuis le code monté** → archive.
2. Consommateurs : recherche du chemin (paramètres remplacés par un joker) dans
   `apps/web/src/services/endpoints.ts` et `apps/Mobile/src/services/api/endpoints.ts`, **en lecture seule**
   (aucune modification du Web ni du Mobile). Méthode approchée : un chemin construit dynamiquement
   peut échapper à la recherche (faux négatif) ; la méthode HTTP n'est pas comparée.

## Constat principal (OBSERVÉ)

**173 des 262 opérations hors V1 sont encore appelées par les deux clients** (Web et Mobile, mêmes
chemins : parité des deux fichiers `endpoints.ts`). En V1, ces appels reçoivent **404**. Ce n'est pas un
défaut du Backend V1 (les routes ne sont pas montées, conformément au périmètre) ; c'est un point pour
les clients, **HORS PÉRIMÈTRE** de cette mission (Web/Mobile non modifiables). À arbitrer : masquer les
écrans correspondants en V1 ou les garder derrière un indicateur.

## Classement par module

| Module | Étiquette d'origine | Opérations | Appelées par le Web | Appelées par le Mobile |
|---|---|---|---|---|
| geospatial | Autres | 21 | 3 | 3 |
| ai | V3 — IA assistée | 13 | 8 | 8 |
| projects | V4 — Projets | 11 | 7 | 7 |
| orders | V2 — Commandes | 10 | 10 | 10 |
| public-api | V1 — Public | 9 | 0 | 0 |
| agronomic-ranges | Autres | 9 | 9 | 9 |
| listings | V2 — Annonces | 9 | 8 | 8 |
| plots | V1 — Parcelles & sol | 8 | 5 | 5 |
| sms | Autres | 8 | 3 | 3 |
| investment | V4 — Tableau de bord investisseur | 8 | 8 | 8 |
| seasons | Autres | 7 | 7 | 7 |
| geodata | V3 — Géodonnées | 7 | 0 | 0 |
| admin | V1 — Administration | 7 | 0 | 0 |
| anomalies | Autres | 6 | 6 | 6 |
| transport | V2 — Transport | 6 | 6 | 6 |
| lots | V3 — Traçabilité | 6 | 6 | 6 |
| certifications | V3 — Certifications | 6 | 6 | 6 |
| iot | V3 — IoT | 6 | 5 | 5 |
| dataroom | V4 — Data room | 6 | 6 | 6 |
| precision | V4 — Précision | 6 | 5 | 5 |
| tenders | V5 — Appels d'offres | 6 | 4 | 4 |
| api-clients | V5 — Clients API | 6 | 6 | 6 |
| data | V5 — Produits de données | 6 | 0 | 0 |
| alerts | Autres | 5 | 5 | 5 |
| purchase-requests | V2 — Demandes d'achat | 5 | 5 | 5 |
| billing | V2 — Facturation | 5 | 0 | 0 |
| exports | V5 — Export | 5 | 5 | 5 |
| recommendations | Autres | 4 | 3 | 3 |
| inventory | V2 — Stocks | 4 | 4 | 4 |
| sync | V3 — Synchronisation | 4 | 4 | 4 |
| weather | V3 — Météo | 4 | 3 | 3 |
| prices | V3 — Prix | 4 | 4 | 4 |
| funding | V4 — Financement | 4 | 4 | 4 |
| insights | Autres | 4 | 4 | 4 |
| satellite | Autres | 3 | 3 | 3 |
| market | V2 — Offres | 3 | 3 | 3 |
| reviews | V2 — Avis | 3 | 3 | 3 |
| investors | V4 — Investisseurs | 3 | 2 | 2 |
| channels | Autres | 3 | 0 | 0 |
| due-diligence | Autres | 2 | 0 | 0 |
| messaging | (entrée manuelle) | 2 | 0 | 0 |
| public | V3 — Traçabilité (public) | 1 | 1 | 1 |
| webhooks | Autres | 1 | 0 | 0 |
| organizations | V1 — Organisations | 1 | 1 | 1 |
| invest | V4 — Tableau de bord investisseur | 1 | 1 | 1 |
| agriculture | Autres | 1 | 0 | 0 |
| regions | Autres | 1 | 0 | 0 |
| market-prices | V2 — Offres | 1 | 0 | 0 |
| farmers | Autres | 1 | 0 | 0 |

Étiquette « Autres » : modules qui n'avaient pas de règle d'étiquetage (saisons, géospatial, SMS, alertes, anomalies…), retirés de la V1. Les 7 opérations `admin` et 1 `organizations` sont des sous-routes de modules V1 non montées dans la V1 (ex. administration de modules V2+).

## Liste complète

| Opération | Module | Étiquette d’origine | Consommateurs détectés (lecture seule) |
|---|---|---|---|
| `GET /api/v1/public/lots/:code` | public | V3 — Traçabilité (public) | Web, Mobile |
| `GET /api/v1/public-api/v1/products` | public-api | V1 — Public | — |
| `GET /api/v1/public-api/v1/products/:id/aggregates` | public-api | V1 — Public | — |
| `GET /api/v1/public-api/v1/prices` | public-api | V1 — Public | — |
| `GET /api/v1/public-api/v1/agriculture` | public-api | V1 — Public | — |
| `GET /api/v1/public-api/v1/regions` | public-api | V1 — Public | — |
| `GET /api/v1/public-api/v1/crops` | public-api | V1 — Public | — |
| `GET /api/v1/public-api/v1/market-prices` | public-api | V1 — Public | — |
| `GET /api/v1/public-api/v1/projects` | public-api | V1 — Public | — |
| `GET /api/v1/public-api/v1/farmers` | public-api | V1 — Public | — |
| `POST /api/v1/plots/:plotId/soil-diagnosis` | plots | V1 — Parcelles & sol | Web, Mobile |
| `GET /api/v1/plots/:plotId/soil-diagnosis` | plots | V1 — Parcelles & sol | Web, Mobile |
| `GET /api/v1/plots/:plotId/soil-diagnosis/latest` | plots | V1 — Parcelles & sol | Web, Mobile |
| `POST /api/v1/plots/:plotId/recommendations` | plots | V1 — Parcelles & sol | Web, Mobile |
| `GET /api/v1/plots/:plotId/recommendations` | plots | V1 — Parcelles & sol | Web, Mobile |
| `GET /api/v1/recommendations/engine` | recommendations | Autres | — |
| `GET /api/v1/recommendations/:id` | recommendations | Autres | Web, Mobile |
| `GET /api/v1/recommendations/:id/explanation` | recommendations | Autres | Web, Mobile |
| `POST /api/v1/recommendations/:id/decision` | recommendations | Autres | Web, Mobile |
| `GET /api/v1/agronomic-ranges` | agronomic-ranges | Autres | Web, Mobile |
| `POST /api/v1/agronomic-ranges` | agronomic-ranges | Autres | Web, Mobile |
| `GET /api/v1/agronomic-ranges/meta` | agronomic-ranges | Autres | Web, Mobile |
| `GET /api/v1/agronomic-ranges/import/template` | agronomic-ranges | Autres | Web, Mobile |
| `POST /api/v1/agronomic-ranges/import` | agronomic-ranges | Autres | Web, Mobile |
| `GET /api/v1/agronomic-ranges/:id` | agronomic-ranges | Autres | Web, Mobile |
| `PATCH /api/v1/agronomic-ranges/:id` | agronomic-ranges | Autres | Web, Mobile |
| `POST /api/v1/agronomic-ranges/:id/validate` | agronomic-ranges | Autres | Web, Mobile |
| `POST /api/v1/agronomic-ranges/:id/retire` | agronomic-ranges | Autres | Web, Mobile |
| `GET /api/v1/sms/consent` | sms | Autres | Web, Mobile |
| `POST /api/v1/sms/consent` | sms | Autres | Web, Mobile |
| `DELETE /api/v1/sms/consent` | sms | Autres | Web, Mobile |
| `GET /api/v1/sms/settings` | sms | Autres | — |
| `GET /api/v1/sms/messages` | sms | Autres | — |
| `GET /api/v1/sms/messages/:id` | sms | Autres | — |
| `GET /api/v1/sms/batches` | sms | Autres | — |
| `POST /api/v1/sms/test-send` | sms | Autres | — |
| `POST /api/v1/webhooks/twilio/status` | webhooks | Autres | — |
| `GET /api/v1/alerts` | alerts | Autres | Web, Mobile |
| `GET /api/v1/alerts/meta` | alerts | Autres | Web, Mobile |
| `GET /api/v1/alerts/:id` | alerts | Autres | Web, Mobile |
| `POST /api/v1/alerts/:id/read` | alerts | Autres | Web, Mobile |
| `POST /api/v1/alerts/:id/handled` | alerts | Autres | Web, Mobile |
| `POST /api/v1/plots/:plotId/forecasts/:parameter` | plots | V1 — Parcelles & sol | — |
| `POST /api/v1/plots/:plotId/forecasts/:parameter/backtest` | plots | V1 — Parcelles & sol | — |
| `GET /api/v1/plots/:plotId/forecasts` | plots | V1 — Parcelles & sol | — |
| `GET /api/v1/ai/models` | ai | V3 — IA assistée | — |
| `POST /api/v1/ai/models` | ai | V3 — IA assistée | — |
| `GET /api/v1/ai/models/:id` | ai | V3 — IA assistée | — |
| `POST /api/v1/ai/models/:id/promote` | ai | V3 — IA assistée | — |
| `POST /api/v1/ai/models/:id/retire` | ai | V3 — IA assistée | — |
| `GET /api/v1/seasons/stats` | seasons | Autres | Web, Mobile |
| `GET /api/v1/seasons` | seasons | Autres | Web, Mobile |
| `POST /api/v1/seasons` | seasons | Autres | Web, Mobile |
| `GET /api/v1/seasons/:id` | seasons | Autres | Web, Mobile |
| `PATCH /api/v1/seasons/:id` | seasons | Autres | Web, Mobile |
| `DELETE /api/v1/seasons/:id` | seasons | Autres | Web, Mobile |
| `GET /api/v1/seasons/:id/compare` | seasons | Autres | Web, Mobile |
| `POST /api/v1/geospatial/imports` | geospatial | Autres | — |
| `GET /api/v1/geospatial/imports` | geospatial | Autres | — |
| `POST /api/v1/geospatial/imports/upload` | geospatial | Autres | — |
| `POST /api/v1/geospatial/imports/process-pending` | geospatial | Autres | — |
| `GET /api/v1/geospatial/imports/processing` | geospatial | Autres | — |
| `POST /api/v1/geospatial/imports/:id/process` | geospatial | Autres | — |
| `GET /api/v1/geospatial/imports/:id` | geospatial | Autres | — |
| `POST /api/v1/geospatial/interpolations/:plotId/:parameter` | geospatial | Autres | — |
| `POST /api/v1/geospatial/interpolations/:plotId/:parameter/evaluate` | geospatial | Autres | — |
| `GET /api/v1/geospatial/interpolations/:plotId` | geospatial | Autres | — |
| `GET /api/v1/geospatial/interpolations/map/:id` | geospatial | Autres | — |
| `GET /api/v1/satellite/settings` | satellite | Autres | Web, Mobile |
| `POST /api/v1/satellite/plots/:plotId/acquire` | satellite | Autres | Web, Mobile |
| `GET /api/v1/satellite/plots/:plotId/observations` | satellite | Autres | Web, Mobile |
| `GET /api/v1/anomalies/settings` | anomalies | Autres | Web, Mobile |
| `GET /api/v1/anomalies` | anomalies | Autres | Web, Mobile |
| `GET /api/v1/anomalies/:anomalyId` | anomalies | Autres | Web, Mobile |
| `POST /api/v1/anomalies/devices/:deviceId/detect` | anomalies | Autres | Web, Mobile |
| `POST /api/v1/anomalies/plots/:plotId/detect` | anomalies | Autres | Web, Mobile |
| `POST /api/v1/anomalies/:anomalyId/review` | anomalies | Autres | Web, Mobile |
| `GET /api/v1/geospatial/health` | geospatial | Autres | Web, Mobile |
| `GET /api/v1/geospatial/methods` | geospatial | Autres | Web, Mobile |
| `GET /api/v1/geospatial/soil-diagnostics/:id` | geospatial | Autres | Web, Mobile |
| `POST /api/v1/geospatial/texture` | geospatial | Autres | — |
| `POST /api/v1/geospatial/spectral` | geospatial | Autres | — |
| `POST /api/v1/geospatial/imagery` | geospatial | Autres | — |
| `POST /api/v1/geospatial/sensors/quality` | geospatial | Autres | — |
| `POST /api/v1/geospatial/fusion` | geospatial | Autres | — |
| `POST /api/v1/geospatial/subsurface` | geospatial | Autres | — |
| `POST /api/v1/geospatial/spectral/phenology` | geospatial | Autres | — |
| `GET /api/v1/listings` | listings | V2 — Annonces | Web, Mobile |
| `POST /api/v1/listings` | listings | V2 — Annonces | Web, Mobile |
| `GET /api/v1/listings/:id` | listings | V2 — Annonces | Web, Mobile |
| `PATCH /api/v1/listings/:id` | listings | V2 — Annonces | Web, Mobile |
| `DELETE /api/v1/listings/:id` | listings | V2 — Annonces | Web, Mobile |
| `PATCH /api/v1/listings/:id/status` | listings | V2 — Annonces | Web, Mobile |
| `POST /api/v1/listings/:id/contact` | listings | V2 — Annonces | Web, Mobile |
| `POST /api/v1/listings/:id/photos` | listings | V2 — Annonces | Web, Mobile |
| `PATCH /api/v1/listings/:id/moderate` | listings | V2 — Annonces | — |
| `GET /api/v1/purchase-requests` | purchase-requests | V2 — Demandes d'achat | Web, Mobile |
| `POST /api/v1/purchase-requests` | purchase-requests | V2 — Demandes d'achat | Web, Mobile |
| `GET /api/v1/purchase-requests/:id` | purchase-requests | V2 — Demandes d'achat | Web, Mobile |
| `PATCH /api/v1/purchase-requests/:id` | purchase-requests | V2 — Demandes d'achat | Web, Mobile |
| `GET /api/v1/purchase-requests/:id/matches` | purchase-requests | V2 — Demandes d'achat | Web, Mobile |
| `POST /api/v1/market/purchase-requests/:id/offers` | market | V2 — Offres | Web, Mobile |
| `GET /api/v1/market/purchase-requests/:id/offers` | market | V2 — Offres | Web, Mobile |
| `PATCH /api/v1/market/offers/:offerId` | market | V2 — Offres | Web, Mobile |
| `POST /api/v1/orders` | orders | V2 — Commandes | Web, Mobile |
| `GET /api/v1/orders` | orders | V2 — Commandes | Web, Mobile |
| `GET /api/v1/orders/:id` | orders | V2 — Commandes | Web, Mobile |
| `GET /api/v1/orders/:id/events` | orders | V2 — Commandes | Web, Mobile |
| `PATCH /api/v1/orders/:id/status` | orders | V2 — Commandes | Web, Mobile |
| `PATCH /api/v1/orders/:id/payment` | orders | V2 — Commandes | Web, Mobile |
| `POST /api/v1/orders/:id/disputes` | orders | V2 — Commandes | Web, Mobile |
| `GET /api/v1/orders/admin/disputes` | orders | V2 — Commandes | Web, Mobile |
| `PATCH /api/v1/orders/admin/disputes/:id` | orders | V2 — Commandes | Web, Mobile |
| `GET /api/v1/inventory` | inventory | V2 — Stocks | Web, Mobile |
| `POST /api/v1/inventory` | inventory | V2 — Stocks | Web, Mobile |
| `GET /api/v1/inventory/:id/movements` | inventory | V2 — Stocks | Web, Mobile |
| `POST /api/v1/inventory/movements` | inventory | V2 — Stocks | Web, Mobile |
| `POST /api/v1/orders/:orderId/reviews` | orders | V2 — Commandes | Web, Mobile |
| `POST /api/v1/reviews/:id/response` | reviews | V2 — Avis | Web, Mobile |
| `POST /api/v1/reviews/:id/report` | reviews | V2 — Avis | Web, Mobile |
| `POST /api/v1/reviews/:id/moderate` | reviews | V2 — Avis | Web, Mobile |
| `GET /api/v1/organizations/:organizationId/reputation` | organizations | V1 — Organisations | Web, Mobile |
| `GET /api/v1/transport/requests` | transport | V2 — Transport | Web, Mobile |
| `POST /api/v1/transport/requests` | transport | V2 — Transport | Web, Mobile |
| `POST /api/v1/transport/requests/:id/offers` | transport | V2 — Transport | Web, Mobile |
| `POST /api/v1/transport/offers/:id/accept` | transport | V2 — Transport | Web, Mobile |
| `POST /api/v1/transport/requests/:id/proof-of-delivery` | transport | V2 — Transport | Web, Mobile |
| `PATCH /api/v1/transport/requests/:id/status` | transport | V2 — Transport | Web, Mobile |
| `GET /api/v1/billing` | billing | V2 — Facturation | — |
| `POST /api/v1/billing` | billing | V2 — Facturation | — |
| `GET /api/v1/billing/:id` | billing | V2 — Facturation | — |
| `POST /api/v1/billing/:id/settlement` | billing | V2 — Facturation | — |
| `GET /api/v1/billing/:id/pdf` | billing | V2 — Facturation | — |
| `GET /api/v1/sync/collections` | sync | V3 — Synchronisation | Web, Mobile |
| `POST /api/v1/sync/push` | sync | V3 — Synchronisation | Web, Mobile |
| `GET /api/v1/sync/pull` | sync | V3 — Synchronisation | Web, Mobile |
| `GET /api/v1/sync/conflicts` | sync | V3 — Synchronisation | Web, Mobile |
| `POST /api/v1/ai/analyses` | ai | V3 — IA assistée | Web, Mobile |
| `GET /api/v1/ai/analyses` | ai | V3 — IA assistée | Web, Mobile |
| `POST /api/v1/ai/copilot` | ai | V3 — IA assistée | Web, Mobile |
| `POST /api/v1/ai/documents` | ai | V3 — IA assistée | Web, Mobile |
| `GET /api/v1/ai/analyses/:id` | ai | V3 — IA assistée | Web, Mobile |
| `POST /api/v1/ai/analyses/:id/escalate` | ai | V3 — IA assistée | Web, Mobile |
| `POST /api/v1/ai/analyses/:id/review` | ai | V3 — IA assistée | Web, Mobile |
| `POST /api/v1/ai/analyses/:id/feedback` | ai | V3 — IA assistée | Web, Mobile |
| `GET /api/v1/weather/plots/:plotId` | weather | V3 — Météo | Web, Mobile |
| `GET /api/v1/weather/plots/:plotId/history` | weather | V3 — Météo | Web, Mobile |
| `GET /api/v1/weather/plots/:plotId/alerts` | weather | V3 — Météo | Web, Mobile |
| `POST /api/v1/weather` | weather | V3 — Météo | — |
| `GET /api/v1/prices` | prices | V3 — Prix | Web, Mobile |
| `POST /api/v1/prices` | prices | V3 — Prix | Web, Mobile |
| `GET /api/v1/prices/series` | prices | V3 — Prix | Web, Mobile |
| `GET /api/v1/prices/stale-markets` | prices | V3 — Prix | Web, Mobile |
| `GET /api/v1/lots` | lots | V3 — Traçabilité | Web, Mobile |
| `POST /api/v1/lots` | lots | V3 — Traçabilité | Web, Mobile |
| `GET /api/v1/lots/:id` | lots | V3 — Traçabilité | Web, Mobile |
| `POST /api/v1/lots/:id/events` | lots | V3 — Traçabilité | Web, Mobile |
| `PUT /api/v1/lots/:id/public-fields` | lots | V3 — Traçabilité | Web, Mobile |
| `POST /api/v1/lots/:id/recall` | lots | V3 — Traçabilité | Web, Mobile |
| `GET /api/v1/certifications` | certifications | V3 — Certifications | Web, Mobile |
| `POST /api/v1/certifications` | certifications | V3 — Certifications | Web, Mobile |
| `GET /api/v1/certifications/organization/:organizationId` | certifications | V3 — Certifications | Web, Mobile |
| `GET /api/v1/certifications/:id` | certifications | V3 — Certifications | Web, Mobile |
| `DELETE /api/v1/certifications/:id` | certifications | V3 — Certifications | Web, Mobile |
| `PATCH /api/v1/certifications/:id/verify` | certifications | V3 — Certifications | Web, Mobile |
| `POST /api/v1/iot/ingest` | iot | V3 — IoT | — |
| `GET /api/v1/iot/devices` | iot | V3 — IoT | Web, Mobile |
| `POST /api/v1/iot/devices` | iot | V3 — IoT | Web, Mobile |
| `POST /api/v1/iot/devices/:id/rotate-key` | iot | V3 — IoT | Web, Mobile |
| `POST /api/v1/iot/devices/:id/revoke` | iot | V3 — IoT | Web, Mobile |
| `GET /api/v1/iot/devices/:id/readings` | iot | V3 — IoT | Web, Mobile |
| `GET /api/v1/geodata/plots/:plotId/observations` | geodata | V3 — Géodonnées | — |
| `GET /api/v1/geodata/plots/:plotId/satellite` | geodata | V3 — Géodonnées | — |
| `POST /api/v1/geodata/satellite` | geodata | V3 — Géodonnées | — |
| `GET /api/v1/geodata/plots/:plotId/drones` | geodata | V3 — Géodonnées | — |
| `POST /api/v1/geodata/drones` | geodata | V3 — Géodonnées | — |
| `GET /api/v1/geodata/plots/:plotId/lab-results` | geodata | V3 — Géodonnées | — |
| `POST /api/v1/geodata/lab-results` | geodata | V3 — Géodonnées | — |
| `GET /api/v1/projects` | projects | V4 — Projets | Web, Mobile |
| `POST /api/v1/projects` | projects | V4 — Projets | Web, Mobile |
| `GET /api/v1/projects/:id` | projects | V4 — Projets | Web, Mobile |
| `PATCH /api/v1/projects/:id` | projects | V4 — Projets | Web, Mobile |
| `POST /api/v1/projects/:id/submit` | projects | V4 — Projets | — |
| `PATCH /api/v1/projects/:id/review` | projects | V4 — Projets | — |
| `GET /api/v1/dataroom/projects/:projectId/documents` | dataroom | V4 — Data room | Web, Mobile |
| `POST /api/v1/dataroom/projects/:projectId/documents` | dataroom | V4 — Data room | Web, Mobile |
| `POST /api/v1/dataroom/projects/:projectId/access-requests` | dataroom | V4 — Data room | Web, Mobile |
| `PATCH /api/v1/dataroom/access-requests/:id` | dataroom | V4 — Data room | Web, Mobile |
| `GET /api/v1/dataroom/documents/:id` | dataroom | V4 — Data room | Web, Mobile |
| `GET /api/v1/dataroom/projects/:projectId/access-log` | dataroom | V4 — Data room | Web, Mobile |
| `GET /api/v1/projects/:projectId/due-diligence` | projects | V4 — Projets | — |
| `POST /api/v1/projects/:projectId/due-diligence/checklist` | projects | V4 — Projets | — |
| `PATCH /api/v1/due-diligence/:id` | due-diligence | Autres | — |
| `POST /api/v1/due-diligence/:id/evidence` | due-diligence | Autres | — |
| `GET /api/v1/projects/:projectId/reports` | projects | V4 — Projets | Web, Mobile |
| `POST /api/v1/projects/:projectId/progress-reports` | projects | V4 — Projets | Web, Mobile |
| `POST /api/v1/projects/:projectId/impact-reports` | projects | V4 — Projets | Web, Mobile |
| `GET /api/v1/funding/projects/:projectId/funding-requests` | funding | V4 — Financement | Web, Mobile |
| `POST /api/v1/funding/projects/:projectId/funding-requests/consent` | funding | V4 — Financement | Web, Mobile |
| `POST /api/v1/funding/funding-requests/:id/transmit` | funding | V4 — Financement | Web, Mobile |
| `PATCH /api/v1/funding/funding-requests/:id/follow-up` | funding | V4 — Financement | Web, Mobile |
| `GET /api/v1/investors/me` | investors | V4 — Investisseurs | Web, Mobile |
| `PUT /api/v1/investors/me` | investors | V4 — Investisseurs | Web, Mobile |
| `PATCH /api/v1/investors/:userId/verify` | investors | V4 — Investisseurs | — |
| `GET /api/v1/precision/plots/:plotId/management-zones` | precision | V4 — Précision | Web, Mobile |
| `POST /api/v1/precision/plots/:plotId/management-zones` | precision | V4 — Précision | Web, Mobile |
| `GET /api/v1/precision/plots/:plotId/precision-reports` | precision | V4 — Précision | Web, Mobile |
| `POST /api/v1/precision/plots/:plotId/precision-reports` | precision | V4 — Précision | Web, Mobile |
| `PATCH /api/v1/precision/precision-reports/:id/validate` | precision | V4 — Précision | Web, Mobile |
| `GET /api/v1/precision/precision-reports/:id/pdf` | precision | V4 — Précision | — |
| `GET /api/v1/invest` | invest | V4 — Tableau de bord investisseur | Web, Mobile |
| `GET /api/v1/tenders` | tenders | V5 — Appels d'offres | Web, Mobile |
| `POST /api/v1/tenders` | tenders | V5 — Appels d'offres | Web, Mobile |
| `GET /api/v1/tenders/:id` | tenders | V5 — Appels d'offres | Web, Mobile |
| `POST /api/v1/tenders/:id/responses` | tenders | V5 — Appels d'offres | Web, Mobile |
| `POST /api/v1/tenders/:id/award` | tenders | V5 — Appels d'offres | — |
| `POST /api/v1/tenders/:id/close` | tenders | V5 — Appels d'offres | — |
| `GET /api/v1/exports` | exports | V5 — Export | Web, Mobile |
| `POST /api/v1/exports` | exports | V5 — Export | Web, Mobile |
| `GET /api/v1/exports/:id` | exports | V5 — Export | Web, Mobile |
| `POST /api/v1/exports/:id/documents` | exports | V5 — Export | Web, Mobile |
| `PATCH /api/v1/exports/:id/status` | exports | V5 — Export | Web, Mobile |
| `GET /api/v1/api-clients/clients` | api-clients | V5 — Clients API | Web, Mobile |
| `POST /api/v1/api-clients/clients` | api-clients | V5 — Clients API | Web, Mobile |
| `PATCH /api/v1/api-clients/clients/:id/purpose` | api-clients | V5 — Clients API | Web, Mobile |
| `POST /api/v1/api-clients/clients/:id/keys` | api-clients | V5 — Clients API | Web, Mobile |
| `DELETE /api/v1/api-clients/keys/:id` | api-clients | V5 — Clients API | Web, Mobile |
| `GET /api/v1/api-clients/clients/:id/usage` | api-clients | V5 — Clients API | Web, Mobile |
| `GET /api/v1/data` | data | V5 — Produits de données | — |
| `POST /api/v1/data` | data | V5 — Produits de données | — |
| `PATCH /api/v1/data/:id/status` | data | V5 — Produits de données | — |
| `POST /api/v1/data/:id/aggregates` | data | V5 — Produits de données | — |
| `GET /api/v1/data/:id/aggregates` | data | V5 — Produits de données | — |
| `POST /api/v1/data/contracts` | data | V5 — Produits de données | — |
| `GET /api/v1/insights/overview` | insights | Autres | Web, Mobile |
| `GET /api/v1/insights/crops` | insights | Autres | Web, Mobile |
| `GET /api/v1/insights/activity` | insights | Autres | Web, Mobile |
| `GET /api/v1/insights/disclosure-policy` | insights | Autres | Web, Mobile |
| `GET /api/v1/admin/rulesets` | admin | V1 — Administration | — |
| `POST /api/v1/admin/rulesets` | admin | V1 — Administration | — |
| `POST /api/v1/admin/rulesets/:id/validate` | admin | V1 — Administration | — |
| `POST /api/v1/admin/rulesets/:id/retire` | admin | V1 — Administration | — |
| `GET /api/v1/admin/feature-flags` | admin | V1 — Administration | — |
| `PUT /api/v1/admin/feature-flags` | admin | V1 — Administration | — |
| `GET /api/v1/admin/channels/messages` | admin | V1 — Administration | — |
| `POST /api/v1/channels/ussd` | channels | Autres | — |
| `GET /api/v1/channels/whatsapp/webhook` | channels | Autres | — |
| `POST /api/v1/channels/whatsapp/webhook` | channels | Autres | — |
| `GET /api/v1/investment/projects` | investment | V4 — Tableau de bord investisseur | Web, Mobile |
| `GET /api/v1/investment/followed` | investment | V4 — Tableau de bord investisseur | Web, Mobile |
| `POST /api/v1/investment/projects/:id/follow` | investment | V4 — Tableau de bord investisseur | Web, Mobile |
| `DELETE /api/v1/investment/projects/:id/follow` | investment | V4 — Tableau de bord investisseur | Web, Mobile |
| `GET /api/v1/investment/matches` | investment | V4 — Tableau de bord investisseur | Web, Mobile |
| `POST /api/v1/investment/projects/:id/contact` | investment | V4 — Tableau de bord investisseur | Web, Mobile |
| `POST /api/v1/investment/projects/:id/contacts/:requestId/decide` | investment | V4 — Tableau de bord investisseur | Web, Mobile |
| `GET /api/v1/investment/contact-requests` | investment | V4 — Tableau de bord investisseur | Web, Mobile |
| `GET /api/v1/agriculture` | agriculture | Autres | — |
| `GET /api/v1/regions` | regions | Autres | — |
| `GET /api/v1/market-prices` | market-prices | V2 — Offres | — |
| `GET /api/v1/farmers` | farmers | Autres | — |
| `POST /api/v1/messaging/conversations/{id}/members` | messaging |  | — |
| `DELETE /api/v1/messaging/conversations/{id}/members/{orgId}` | messaging |  | — |

**Total : 262 opérations hors V1 ; 173 encore référencées par un client.** Par module : geospatial 21, ai 13, projects 11, orders 10, public-api 9, agronomic-ranges 9, listings 9, plots 8, sms 8, investment 8, seasons 7, geodata 7, admin 7, anomalies 6, transport 6, lots 6, certifications 6, iot 6, dataroom 6, precision 6, tenders 6, api-clients 6, data 6, alerts 5, purchase-requests 5, billing 5, exports 5, recommendations 4, inventory 4, sync 4, weather 4, prices 4, funding 4, insights 4, satellite 3, market 3, reviews 3, investors 3, channels 3, due-diligence 2, messaging 2, public 1, webhooks 1, organizations 1, invest 1, agriculture 1, regions 1, market-prices 1, farmers 1.
