# Rapport — Contact direct AgriKonnect Africa et « Écrire au producteur » (Web + Mobile, V1)

Date : 2026-12-03 · Branche : `main` · Périmètre : V1 (Bloc 1).

## 1. Deux canaux distincts

| Canal | Destinataire | Web | Mobile | API |
|---|---|---|---|---|
| Contact direct | La structure AgriKonnect Africa (`contact@agrikonnect.africa`) | `/public/contact` | `/contact` | `POST /api/v1/public/contact` (nouveau) |
| Écrire au producteur | L'exploitant d'une fiche publique | `/public/farms/:slug` (formulaire ajouté) | `/public-site/farm/:slug` (formulaire existant, conservé) | `POST /api/v1/public/farms/:slug/contact` (PUB-06, inchangé) |

Le formulaire « Écrire au producteur » ne révèle jamais les coordonnées du producteur : le message est déposé dans ses notifications. L'ancien écran Mobile `/contact` (choix d'un producteur dans une liste) est remplacé par le contact direct ; écrire à un producteur se fait depuis sa fiche, sur les deux plateformes.

## 2. Backend

### 2.1 Persistance — `contact_messages`
- **Pourquoi une table dédiée.** Aucune table existante ne convient :
  - `audit_logs` est un journal immuable ;
  - `notifications` exige un utilisateur destinataire ;
  - `project_contact_requests` est hors V1.
- **Migration `20261203000000_contact_messages`.** Additive et idempotente : `IF NOT EXISTS` partout, prouvé par une double ré-exécution dans le test e2e.
- **Sécurité de la table.** RLS activée, aucun privilège `anon` / `authenticated`. `check:migrations` : 112 tables protégées, aucun drift.
- **Statuts.** `NEW` → `READ` → `ARCHIVED`, avec `handledById` et `handledAt`.

### 2.2 Route publique `POST /public/contact`
1. **Limiteur par IP** (`siteContactLimiter`), placé avant la validation : les requêtes invalides sont aussi comptées.
2. **Validation Zod** (`siteContactSchema`) :
   - champs obligatoires : `fullName` (2 à 160 caractères), `email` (normalisé en minuscules), `subject` (liste fermée de 5 valeurs) et `message` (10 à 5 000 caractères) ;
   - `phone` facultatif (format contrôlé) ;
   - pot de miel `website`, qui doit rester vide ;
   - tout champ inconnu est retiré.
3. **Limiteur par adresse e-mail** (`siteContactPerEmailLimiter`) : la clé est une empreinte de l'adresse, jamais l'adresse en clair.
   - Les plafonds se règlent avec `PUBLIC_CONTACT_MAX_PER_IP_PER_HOUR` et `PUBLIC_CONTACT_MAX_PER_EMAIL_PER_HOUR`.
   - Sans réglage, en production : 5 par IP et 3 par e-mail.
4. **Écriture atomique.** `prisma.$transaction` enregistre le message et la trace `AuditLog` `public.contact_message.create`. Cette trace ne contient aucune donnée personnelle.
5. **Copie e-mail à l'équipe.** Envoyée à `CONTACT_NOTIFY_EMAIL` par le fournisseur `EMAIL_PROVIDER` (Resend en production).
   - Elle part **après** la validation de la transaction.
   - Un échec est journalisé, jamais masqué, et n'annule pas le message.
6. **Réponse** `201 { id, receivedAt }`.

**Pas d'événement `domain_events`.** Le message porte des données personnelles de visiteurs, et l'outbox est lue par des services tiers des Blocs 2 et 3.

### 2.3 Administration — `/admin/contact-messages`
- **Permission `admin.contact`**, réservée à `SUPER_ADMIN` et `ADMIN`. Elle passe après `authenticate` et `resolveTenant`.
- **`GET`** : liste paginée, filtrable par `status` et `subject`, avec `meta.unread`.
- **`PATCH /:id`** `{ status }` : met à jour le statut et l'audit `admin.contact_message.status` dans la même transaction. Un identifiant inconnu renvoie 404.

### 2.4 Configuration
`.env.example` : ajout de `CONTACT_NOTIFY_EMAIL` (vide = aucune copie e-mail ; le message reste consultable dans l'administration) et des deux plafonds anti-spam.

### 2.5 Alerte in-app et push des administrateurs (ajout du 2026-12-03)
- **Destinataires.** Après le commit de la transaction, en parallèle de la copie e-mail (`Promise.allSettled`), chaque compte **actif et non supprimé** ayant une adhésion `ACTIVE` avec `SUPER_ADMIN` ou `ADMIN` reçoit une notification par `notifyMany` (service `shared/events.js`).
- **Canaux et contenu :**
  - canaux `IN_APP` et `PUSH` (FCM / APNs) ;
  - type `CONTACT_MESSAGE_NEW`, titre « Nouveau message de contact » ;
  - corps « Une nouvelle demande (Partenariat) a été reçue via le formulaire public. », sans nom, e-mail, téléphone ni contenu du visiteur ;
  - `payload` : `{ link: '/admin/contact-messages', contactMessageId, subject }` ;
  - `dedupeKey` par message, par administrateur et par canal.
- **Langue.** Le texte est traduit dans la langue du destinataire (catalogue EN).
- **Échec.** Il est journalisé et n'empêche jamais la réponse 201.
- **Lien d'action.** `payload.link` est suivi s'il s'agit d'un chemin interne (`lienInterne` : jamais d'URL externe) :
  - Mobile : en touchant le push (`cheminPourNotification`) et en touchant la notification ;
  - Web : bouton « Ouvrir → » dans le centre de notifications.

## 3. Web et Mobile

### 3.1 Page Contact
- **Hero officiel.** `HeroCarousel` sur le Web, `PageHeader` sur le Mobile, avec « CONTACT DIRECT », « Contactez AgriKonnect Africa » et « ← Retour à l'accueil ».
- **Coordonnées officielles :**
  - Kinshasa, République démocratique du Congo ;
  - `contact@agrikonnect.africa` ;
  - du lundi au samedi, de 8 h à 18 h (heure de Kinshasa, WAT) ;
  - liens vers l'inscription, les opportunités et l'annuaire des producteurs.
- **Formulaire sans compte :**
  - validation champ par champ et état d'envoi ;
  - confirmation explicite après l'envoi ;
  - erreurs de l'API affichées telles quelles (`ErrorState`), y compris 422 et 429.
- **Disposition.** Deux colonnes sur le Web, empilées sur le Mobile (côte à côte dès 900 px).
- **Navigation.** Lien « Contact » ajouté dans l'en-tête et le pied de page publics du Web. Il était déjà présent dans la barre de navigation et le pied de page du Mobile.
- **Ancienne route Mobile `/public-site/contact`.** C'était un formulaire factice ; elle redirige désormais vers `/contact`.

### 3.2 Parité
- **Textes, objets, coordonnées et validation côté client :** dans `lib/contenu-public.ts`, fichier identique sur les deux plateformes et vérifié octet par octet par un test.
- **Types, appels API et clés React Query :** alignés sur les deux plateformes.

### 3.3 Écrans d'administration
- **Web :** `/admin/contact-messages`.
- **Mobile :** `/admin/contact-messages`.
- **Accès :** entrée de menu dans les espaces Administration et Super-administration, filtrée par `admin.contact`.
- **Actions :** filtres Nouveau / Lu / Archivé / Tous, « Répondre » (`mailto:`), « Marquer lu », « Archiver » et « Remettre à traiter ».

## 4. Preuves
- **`tests/e2e/contactDirectV1.e2e.test.mjs`** (PostgreSQL embarqué, chaîne complète de migrations) :
  - envoi anonyme : 201, ligne en base, audit sans donnée personnelle, copie e-mail ;
  - validation : 422 sans écriture ; pot de miel ;
  - plafond par e-mail : 429 `CONTACT_RATE_LIMITED`, insensible à la casse ;
  - accès : 401, 403, puis 200 pour `ADMIN` ; statut audité ; 404 ;
  - migration idempotente.
- **Alerte des administrateurs** (même fichier e2e) :
  - `ADMIN` et `SUPER_ADMIN` actifs reçoivent la notification `IN_APP` et `PUSH`, visible dans `GET /notifications` ;
  - un administrateur suspendu et un producteur ne reçoivent rien ;
  - la notification ne contient aucune donnée personnelle ;
  - quand la recherche des administrateurs échoue, l'envoi répond quand même 201.
- **`apps/Mobile/tests/push-notifications.test.mts`** : le lien interne est ouvert ; les URL externes et les chemins invalides sont ignorés.
- **`tests/req-v1.integration.test.mjs`** (CONTACT-01) : ordre des middlewares, schéma et matrice de permissions.
- **`apps/Mobile/tests/contenu-public-parite.test.mts`** : séparation des deux canaux sur le Web et le Mobile.
- **`apps/Mobile/tests/roles-espaces.test.mts`** : entrée de menu visible pour `ADMIN`, absente pour `MODERATOR` et `SUPPORT_AGENT`.
- **Référence de surface anonyme** (`tests/e2e/fixtures/surface-anonyme.json`) et **OpenAPI** : 3 routes ajoutées.

## 5. Mise en production
1. Appliquer la migration sur la base Supabase : `npx prisma migrate deploy`, depuis `backend/`.
2. Renseigner `CONTACT_NOTIFY_EMAIL` pour recevoir les copies e-mail. Avec `EMAIL_PROVIDER=resend`, le domaine de `EMAIL_FROM` doit être vérifié chez Resend.
