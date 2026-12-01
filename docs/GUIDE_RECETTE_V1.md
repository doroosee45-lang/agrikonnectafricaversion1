# Guide de recette V1

## Compte administrateur personnel

Le script `backend/scripts/init-super-admin.mjs` initialise
`oseedoro@gmail.com` avec un profil PostgreSQL complet et un membership
`SUPER_ADMIN` actif. Le mot de passe doit être fourni uniquement via
`SUPER_ADMIN_PASSWORD` dans l’environnement d’exécution ; il n’est pas écrit
dans ce guide ni dans un fichier suivi par Git.

```powershell
$env:SUPER_ADMIN_PASSWORD = "<secret fourni en canal privé>"
Set-Location backend
node scripts/init-super-admin.mjs
Remove-Item Env:SUPER_ADMIN_PASSWORD
```

Le script utilise l’API d’administration Supabase et nécessite les secrets
serveur Supabase configurés. Il a été exécuté sur l’environnement Supabase
configuré : la connexion Auth a réussi et le profil PostgreSQL ainsi que le
membership `SUPER_ADMIN` (`ACTIVE`) ont été vérifiés. Le mot de passe n’est pas
conservé dans le dépôt ni reproduit dans ce guide.

## Périmètre des formulaires

Légende : **OK** = contrat backend, formulaire et parcours de modification
présents sur les deux clients. Les champs marqués `*` sont requis. Les champs
générés sont affichés en lecture seule après leur calcul par l’API.

| Formulaire | Champs vérifiés | Backend (validation/persistance) | Web | Mobile natif |
|---|---|---|---|---|
| **A — Inscription & profil** | `lastName*`, `firstName*`, `email*`, `phone*`, `countryCode*`, `province*`, `city*`, `accountType*`, `password*`, `confirmPassword*`, `acceptedTerms*`; profil : `avatarUrl`, `address`, `language` | **OK** — contrats et profil persisté. Conformément à H-01, l’auto-inscription propose `FARMER`, `COOPERATIVE_ADMIN`, `AGRICULTURAL_COMPANY`; les rôles privilégiés dont `AGRONOMIST` sont attribués par un administrateur. | **OK** — inscription et profil | **OK** — inscription et profil |
| **B — Organisation** | `name*`, `type*`, `countryCode*`, `province*`, `currency*` (`^[A-Z]{3}$`), `city*`, `address`, `phone`, `email`, `logoUrl`, `description`, `documents[]` | **OK** — création, édition et devise ISO majuscule validées | **OK** — création et édition du profil | **OK** — création et édition du profil |
| **C — Exploitation** | `name*`, `farmType*`, `countryCode*`, `province*`, `territory*`, `sector`, `village`, `latitude`, `longitude`, `totalAreaHa`, `managerName`, `description`, `photos[]` | **OK** — validation, persistance et contrôle du couple GPS | **OK** — création, modification et géolocalisation | **OK** — création, modification et GPS natif |
| **D — Parcelle** | générés : `code`, `calculatedAreaHa`; saisis : `farmId*`, `name*`, `geometry*`, `soilType`, `currentCropId`, `status`, `description` | **OK** — GeoJSON fermé, contrôle tenant/exploitation, code, surface et audit de bornage recalculés | **OK** — création, édition et champs calculés | **OK** — création, édition et champs calculés |
| **E — Récolte** | générés : `lotCode`, `yieldPerHa`; saisis : `farmId*`, `plotId`, `cropId*`, `harvestDate*`, `quantity*`, `unit*`, `qualityGrade`, `lossesQuantity`, `observations` | **OK** — unités normalisées, persistance, calcul de rendement et édition limitée à l’auteur d’une déclaration | **OK** — création et modification | **OK** — création et modification, action présentée seulement si l’API autorise l’édition |
| **F — Cultures** | `commonName*`, `scientificName`, `botanicalFamily`, `category`, `cycleDurationDays`, `waterNeeds`, `soilPreferences`, `referenceYield`, `scientificSource` | **OK** — validation et stockage des données agronomiques | **OK** — création et modification | **OK** — création et modification |

`documents[]` et `photos[]` sont des références URL ; le téléversement de
fichiers n’est pas inclus. Le formulaire de parcelle saisit un GeoJSON fermé et
affiche le code et la superficie calculée par le backend ; le dessin interactif
sur carte et la capture multi-points ne sont pas inclus dans cette version.
Les libellés, champs obligatoires, sélecteurs et validations sont maintenus
parallèles entre Web et Mobile.

## Espaces, routes et navigation

Les huit routes officielles sont présentes et testées : `/super-admin/dashboard`,
`/admin/dashboard`, `/support/dashboard`, `/farmer/dashboard`,
`/cooperative/dashboard`, `/cooperative-member/dashboard`, `/company/dashboard`
et `/agronomist/dashboard`. Les espaces métier V1 disposent d’écrans dédiés;
le Support affiche explicitement l’état limité de son module V1 au lieu de
présenter des tickets fictifs.

La navigation Mobile de `SUPER_ADMIN` et `ADMIN` est un cockpit exécutif avec
indicateurs issus de l’API, actions rapides, vérifications et événements récents.
Les liens profonds vers les outils Web de gouvernance restent disponibles. Les
dashboards des rôles terrain présentent des données API ou des états vides, sans
valeurs de démonstration. La parité automatisée des destinations et de leur
ordre a passé **42 assertions Mobile**; la suite Mobile de routes, périmètre,
rôles et parité a passé **149 tests**. Les tests Web de navigation et de
périmètre ont passé **40 tests**.

### Matrice officielle de répartition par plateforme

| Rôle | Stratégie V1 / produit | Orientation |
|---|---|---|
| `SUPER_ADMIN` | Web-first | Gouvernance complète sur le Web; cockpit de supervision rapide sur Mobile |
| `ADMIN` | Web-first | Administration détaillée sur le Web; vérifications et alertes rapides sur Mobile |
| `SUPPORT_AGENT` | Web-first | Profil/notifications disponibles; gestion complète des tickets annoncée pour V2 |
| `FARMER` | Hybride, priorité Mobile | GPS, saisies terrain et récoltes sur Mobile; pilotage et consultation sur Web |
| `COOPERATIVE_ADMIN` | Hybride | Membres et opérations sur Web; suivi et actions de terrain sur Mobile |
| `COOPERATIVE_MEMBER` | Mobile-first | Adhésion, exploitations, parcelles et récoltes principalement sur Mobile |
| `AGRICULTURAL_COMPANY` | Hybride | Pilotage multi-exploitations sur Web; consultations terrain sur Mobile |
| `AGRONOMIST` | Hybride | Analyse et suivi agronomique sur les deux plateformes, collecte terrain prioritaire sur Mobile |
| `TRANSPORTER`, `BUYER` (versions futures) | Mobile-first proposé | Parcours de mobilité, collecte et consultation opérationnelle |
| `MODERATOR`, `LAB_PARTNER`, `API_CLIENT`, `INVESTOR` (versions futures) | Web-first proposé | Gouvernance, analyses spécialisées, API et supervision |

La matrice future est une orientation produit, pas une déclaration de modules
déjà livrés. Le contexte `activeOrganizationId` est transmis dans
`X-Organization-Id`; pour les membres multi-organisations, la liste personnelle
d’adhésions vient de l’API et le dashboard requête explicitement le tenant
sélectionné. Il reste recommandé de valider ce scénario avec plusieurs
adhésions réelles sur l’environnement cible.

## Vérifications exécutées

- `npm run test:v1` : **518 tests unitaires/intégration réussis, 0 échec** et
  **7 parcours E2E PostgreSQL réussis, 0 échec**.
- Contrats ciblés des six formulaires : **6 tests réussis** (inclus dans la suite).
- Contrat des adhésions coopératives et permissions d’édition des récoltes :
  tests ciblés réussis; l’API refuse l’édition d’une récolte d’un autre auteur
  ou d’une source mesurée.
- Navigation des rôles Web : **35 tests réussis** (40 avec le contrôle de périmètre).
- Parité de navigation Web/Mobile : **42 assertions réussies**.
- Suite Mobile routes, périmètre, rôles et parité : **149 tests réussis**.
- TypeScript Web et Mobile : **0 erreur** (`npx tsc --noEmit`).
- Build Web : **réussi** (`npx vite build`; avertissement existant de taille de chunks).
- Export Android natif : **réussi**, Metro a compilé **2 657 modules**.

Pour les sept comptes pilotes et leurs parcours, voir
[GUIDE_TEST_RECETTE_V1.md](./GUIDE_TEST_RECETTE_V1.md).
