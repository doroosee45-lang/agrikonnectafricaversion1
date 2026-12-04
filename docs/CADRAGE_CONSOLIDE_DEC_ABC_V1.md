# Cadrage consolidé V1 — DEC-A, DEC-B, DEC-C et corrections locales

**Version 2** — 04/12/2026. Intègre les décisions complémentaires DC-A1 à DC-A10 et DC-B1 à DC-B8 confirmées par le propriétaire du projet.  
**Version 1** — 04/12/2026, même jour. Elle posait les questions ; ses options et recommandations sont remplacées par les décisions ci-dessous.

**Nature** : cadrage **documentaire**. Le code existant a été lu, sans aucune modification. Aucun code, test, migration, configuration ni base de données n'a été modifié. Aucun commit, push, merge, déploiement ni opération distante n'a été effectué.

**Statut** :
- DEC-A et DEC-B sont **cadrés** sur DC-A1 à DC-A10 et DC-B1 à DC-B8.
- DEC-C est inchangé.
- Les décisions métier **ne valent pas autorisation d'implémentation**. CL-1, CL-2 et toute autre correction restent en attente d'autorisation explicite.
- Phase 2 V1 ouverte et non validée. A12 et A13 ne sont pas exécutées. CA7 reste interdite.

**Légende**

| Marque | Sens |
|---|---|
| **Décision acquise** | Texte confirmé par le propriétaire, reproduit fidèlement. |
| *Proposition technique* | Moyen d'application proposé par l'agent. Il ne vaut **pas** décision et sera validé au moment de l'autorisation d'implémenter. |
| **R-x** | Réserve ou point de mise en œuvre que les décisions ne tranchent pas, ou contradiction relevée. La décision n'est **pas** modifiée ; la question est posée au propriétaire (§ 6). |

---

## 1. Registre des décisions

### 1.1 Décisions de principe

| Réf. | Décision acquise | Date |
|---|---|---|
| DM-6 / D10-b | Push, messagerie et appels audio inclus en V1 | 04/12/2026 |
| **DEC-A** | Option B : blocage **individuel**, réversible, limité à la relation entre deux utilisateurs, appliqué par le Backend, strictement distinct du blocage global de modération (route globale **non réutilisée**) | 04/12/2026 |
| **DEC-B** | Option B : signalements de messages dans `Report`, véritable file de modération, cycle de vie traçable, interfaces Web et Mobile pour les acteurs autorisés, aucune extension implicite de rôle ou de permission | 04/12/2026 |
| **DEC-C** | Option A : CallKeep en mode géré (`selfManaged: false`). Aucune permission native supprimée sans justification ni validation. | 04/12/2026 |

### 1.2 Décisions complémentaires (04/12/2026)

| Réf. | Décision acquise |
|---|---|
| DC-A1 | Le blocage vise un **utilisateur** (`userId` / `senderId`), pas une organisation. Bloquer un membre ne bloque pas les autres membres de son organisation. |
| DC-A2 | Option A : messages du bloqué **masqués pour le seul bloqueur**, conservés dans la conversation, visibles des autres participants. Aucune notification au bloqueur pour ces messages. |
| DC-A3 | Option B : le bloqué est **explicitement informé** du blocage, sans révélation d'autre donnée privée sur le bloqueur. |
| DC-A4 | Option A : le masquage s'applique **aussi aux groupes**, sans perturber les groupes pour les autres participants. |
| DC-A5 | Option A : pendant le blocage, plus de conversation directe, plus d'invitation et plus d'appel entre les deux utilisateurs, **dans les deux sens**. Les autres membres des organisations ne sont pas concernés. |
| DC-A6 | Option A : permission existante **`messages.write`**. Aucune permission nouvelle (pas de `messages.block`), aucune extension de rôle. |
| DC-A7 | Option A : après déblocage, les messages envoyés pendant le blocage **redeviennent visibles**. L'historique est conservé. |
| DC-A8 | Option A : aucun motif obligatoire. Audit `message.user.block` et `message.user.unblock`. Les modérateurs **ne consultent pas** les listes personnelles de blocage. La traçabilité ne doit pas devenir un accès général aux relations privées. |
| DC-A9 | Option A : au plus **500 blocages actifs** par utilisateur, avec le limiteur de requêtes **existant**, sans autre mécanisme non justifié. |
| DC-A10 | Les journaux `message.user.block` et `message.user.unblock` sont conservés pour une **durée indéterminée**, sans suppression automatique. Toute contrainte légale est signalée séparément. La politique globale de conservation des autres données n'est pas modifiée. |
| DC-B1 | Option B : nouveau motif **`HARASSMENT`**, intégré au contrat Backend et à sa validation, aux formulaires Web et Mobile et à la file de modération. Motifs existants conservés. Le harcèlement est distinct de `INAPPROPRIATE_CONTENT`. |
| DC-B2 | Option A : le message signalé **seul** par défaut. Consultation **explicite** du contexte précédent si nécessaire, journalisée par `report.context.view`. Jamais toute la conversation automatiquement. |
| DC-B3 | Option A : **instantané** du message dans `Report.evidence` (JSON), limité au nécessaire, preuve stable même si l'original est modifié ou supprimé. Toute migration est documentée avant autorisation. |
| DC-B4 | Option A : le modérateur peut **prendre en examen, résoudre, rejeter avec justification, transmettre à un administrateur**. Il ne peut **pas** masquer définitivement un message pour tous ni suspendre un compte. Permissions non élargies. |
| DC-B5 | Option A : **un seul signalement ouvert** par utilisateur et par message. Un doublon renvoie l'existant ou est refusé proprement. Plusieurs utilisateurs différents peuvent signaler le même message. Unicité garantie côté Backend, y compris en concurrence. |
| DC-B6 | Option A : le déclarant est **informé** du traitement ou du rejet, sans information confidentielle sur d'éventuelles sanctions. |
| DC-B7 | Option A : **script de reprise locale** `AuditLog` (`message.report`) → `Report`, préservant l'historique et la traçabilité, sans doublon, avec les cas non convertibles documentés. Il est préparé et testé localement seulement après autorisation d'implémentation. Aucune exécution distante sans autorisation distincte. |
| DC-B8 | Option A : **conserver** `POST /messaging/messages/:id/report` et `messages.write`. La route enregistre dans `Report`. Pas de bascule vers `POST /reports`. |

---

## 2. Constats techniques (lecture seule du code)

| # | Constat | Référence |
|---|---|---|
| T-1 | Conversations, contacts et interlocuteurs sont rattachés à l'**organisation**. Seul `Message.senderId` désigne l'utilisateur. | `schema.prisma` (`Conversation`, `Message`) ; `messaging.service.js:71`, `:905` |
| T-2 | `Report.subjectType` et `Report.reason` sont de type `String` en base. `MESSAGE` et `HARASSMENT` ne demandent **aucune migration** ; seuls les schémas Zod les refusent. | `schema.prisma` (`Report`) ; `reports.schema.js:5-14` |
| T-3 | `Report.status` utilise l'énumération **Postgres** `ReportStatus` (`OPEN`, `REVIEWING`, `RESOLVED`, `REJECTED`). Toute nouvelle valeur exige une migration. | `schema.prisma:145-150` |
| T-4 | `Report` n'a **pas** de colonne `evidence`. | `schema.prisma` (`Report`) |
| T-5 | `reportMessage` n'écrit que dans `AuditLog` (`newValue = { reason, conversationId }`, `resourceId` = identifiant du message). | `messaging.service.js:730-758` |
| T-6 | `GET` et `PATCH /admin/reports` existent (`reports.review` = MODERATOR, ADMIN, SUPER_ADMIN). Aucun écran ne les utilise. Le bouton Mobile « Alertes ouvertes » mène à la page d'exports. | `reports.routes.js:24-41` ; `Mobile/src/app/admin/dashboard.tsx:114` |
| T-7 | La clôture exige déjà une décision motivée (au moins 3 caractères) et ne peut aboutir qu'une fois en concurrence (M3). | `reports.schema.js:18-26` ; `reports.service.js:53-80` |
| T-8 | `audit_logs` est en **ajout seul**, sans aucune purge (contrairement aux notifications, purgées à 90 jours). | `admin.security.service.js:4` ; `jobs/index.js:30,81` |
| T-9 | Le catalogue `DOMAIN_EVENTS` (outbox, contrat entre blocs) ne contient **aucun** événement de messagerie ou de signalement. Sa charge utile exclut toute donnée personnelle. | `shared/domainEvents.js:23-37` |
| T-10 | Limiteurs existants : `globalLimiter` (toute l'API) et `writeLimiter` (écritures). | `middleware/rateLimit.js:84,150` |
| T-11 | Points où le blocage doit s'appliquer :<br>• `listMessages` (`messaging.service.js:572`)<br>• `deltaSync` (`:803`)<br>• `postMessage` → `notifyMany` (`:700`)<br>• accusés de lecture (`:601`)<br>• `startConversation` (`:241`)<br>• `addGroupMember` (`:445`, par **organisation**)<br>• `invitables` et `creerAppel` (`calls.service.js:316`, `:357`) | — |
| T-12 | Mobile conserve les messages dans une **base locale** (`localDb.applyServerDelta`) et se synchronise par curseur temporel (`deltaSync`, `lastPulledAt`). | `features/messaging/conversation/conversationApi.ts:84-100` |
| T-13 | Toute nouvelle table suit la convention : RLS activée sans politique, `REVOKE ALL` à `anon` et `authenticated`, contrôle en CI. | `migrations/20261203000000_contact_messages/migration.sql:43-56` |
| T-14 | Les codes d'erreur exposés sont figés par un test de contrat. | `tests/errorCodeContract.test.mjs` |
| T-15 | Les textes Mobile doivent utiliser **les mêmes fichiers et les mêmes clés** que le Web. | `medoc/I18N.md:11-13` |

---

## 3. DEC-A — blocage individuel : spécification consolidée

### 3.1 Règles métier (acquises)

1. La cible est un **utilisateur** (DC-A1).
2. Ses messages sont **masqués pour le seul bloqueur**, partout : conversations directes, d'organisation et de groupe (DC-A2, DC-A4).
3. Le bloqueur **ne reçoit aucune notification** pour ces messages (DC-A2).
4. Le bloqué est **informé explicitement**, sans autre donnée privée (DC-A3).
5. Dans les deux sens : ni nouvelle conversation directe, ni invitation, ni appel (DC-A5).
6. Permission `messages.write` (DC-A6).
7. Le déblocage rend **de nouveau visibles** les messages de la période (DC-A7).
8. Aucun motif. Audit à chaque blocage et déblocage. Pas d'accès des modérateurs (DC-A8).
9. Au plus 500 blocages actifs. Limiteur existant (DC-A9).
10. Journaux conservés sans durée limite (DC-A10).

### 3.2 Propositions techniques (non décidées)

**Modèle.** Nouvelle table, avec une migration **locale** documentée avant autorisation ; l'application distante relève d'une autorisation distincte :

```
user_blocks (
  id               text primary key,
  blocker_user_id  uuid not null,
  blocked_user_id  uuid not null,
  created_at       timestamp not null default now(),
  unique (blocker_user_id, blocked_user_id),
  check  (blocker_user_id <> blocked_user_id)
)
index (blocked_user_id)
RLS activée, REVOKE ALL anon/authenticated (T-13)
```

- Déblocage = suppression de la ligne. L'historique reste dans `audit_logs`, conservé sans limite (DC-A10, cohérent avec T-8).
- Aucune colonne « motif » (DC-A8).

**Routes** (permission `messages.write`, DC-A6) :

| Méthode | Chemin | Effet |
|---|---|---|
| `GET` | `/messaging/blocks` | Mes blocages (permission `messages.read`) |
| `POST` | `/messaging/blocks` `{ userId }` | Bloquer, de façon idempotente |
| `DELETE` | `/messaging/blocks/:userId` | Débloquer |

**Contrôles Backend :**
- se bloquer soi-même → 400 ;
- cible sans relation de messagerie avec le demandeur → **404** (zero trust, pas d'énumération) ;
- 501ᵉ blocage → 409 ;
- `writeLimiter` existant (T-10).

**Transaction** : `prisma.$transaction` contenant l'écriture et `audit()`. Pour `domain_events`, voir R-9.

**Application** (T-11) :
- `listMessages` et `deltaSync` excluent les messages des utilisateurs bloqués par le lecteur ;
- `postMessage` retire le bloqueur des destinataires de `notifyMany` ;
- les accusés de lecture ne sont pas émis du bloqueur vers le bloqué ;
- `startConversation` (directe), `creerAppel` et `invitables` refusent dans les deux sens.

**Information du bloqué** (DC-A3), sous réserve de R-1 et R-2 :
- toute action refusée par le blocage (conversation directe, appel, invitation, envoi dans la conversation directe avec le bloqueur) renvoie un **code dédié** (par exemple `USER_BLOCKED`), à ajouter au contrat des codes d'erreur (T-14) ;
- le message ne contient que « Cet utilisateur vous a bloqué : vous ne pouvez pas le contacter. », sans nom, date ni motif.

**Mobile hors ligne** (T-12) :
- au blocage, purger de la base locale les messages du bloqué pour ce compte ;
- au déblocage, recharger complètement les conversations concernées, car le curseur `lastPulledAt` ne renverrait pas les messages plus anciens (DC-A7).

**Interfaces** (Web `Messages.tsx` ; Mobile écrans de conversation et paramètres) :
- « Bloquer l'expéditeur » sur un message reçu ;
- « Bloquer » dans l'en-tête d'une conversation directe avec un compte individuel ;
- confirmation rappelant les effets ;
- écran « Personnes bloquées » avec « Débloquer » ;
- côté bloqué, bandeau d'information dans la conversation directe ;
- textes dans `ui.fr.ts` et `ui.en.ts`, mêmes clés Web et Mobile (T-15).

---

## 4. DEC-B — file de modération : spécification consolidée

### 4.1 Règles métier (acquises)

1. Les signalements de messages passent par `POST /messaging/messages/:id/report` (`messages.write`) et sont enregistrés dans `Report` (DC-B8).
2. Le motif `HARASSMENT` s'ajoute aux motifs existants (DC-B1).
3. Le modérateur voit le message seul. Le contexte s'affiche sur demande, journalisé `report.context.view` (DC-B2).
4. Un instantané du message est conservé dans `Report.evidence` (JSON) (DC-B3).
5. Actions du modérateur : examen, résolution, rejet motivé, transmission à un administrateur. Ni masquage global, ni suspension (DC-B4).
6. Un seul signalement ouvert par utilisateur et par message, garanti en concurrence (DC-B5).
7. Le déclarant est informé de l'issue, sans détail sur une éventuelle sanction (DC-B6).
8. Reprise locale des anciens `message.report` (DC-B7).

### 4.2 Propositions techniques (non décidées)

**Modèle** (T-2 à T-4) :
- **migration nécessaire** : `ALTER TABLE reports ADD COLUMN evidence JSONB NULL` (DC-B3). C'est la seule colonne exigée par les décisions ;
- **pas de migration** pour `MESSAGE` ni pour `HARASSMENT` (colonnes texte) ;
- si R-6 (transmission) retient un nouveau statut, il faudrait en plus une migration de l'énumération `ReportStatus` ;
- unicité (DC-B5), deux voies techniques :
  - (i) verrou transactionnel sur `(reporterId, MESSAGE, messageId)`, sans migration, sur le modèle d'AG-18 ;
  - (ii) index unique partiel `(reporter_id, subject_type, subject_id) WHERE status IN ('OPEN','REVIEWING')`, avec migration.

  *Proposition* : (i). Le doublon renvoie le signalement existant (`replayed: true`).

**Contenu proposé de `evidence`** (le nécessaire seulement) :

```
{
  messageId, conversationId,
  senderId, senderOrgId,
  body,
  attachments: [clés de stockage],
  sentAt, capturedAt
}
```

Exclus : noms, téléphones et e-mails (ils restent consultables par identifiant). Pour les pièces jointes, voir R-7.

**Contrat Backend :**

| Élément | Changement |
|---|---|
| `POST /messaging/messages/:id/report` | Le corps passe à `{ reason ∈ énumération, details? }`. Transaction : `Report` + `evidence` + `audit`. Contrôle de participation conservé. Réponse compatible (`reported`, `retention`) et `reportId`. |
| `GET /admin/reports` | Filtre `subjectType` ajouté |
| `GET /admin/reports/:id` *(nouvelle)* | Détail avec `evidence` |
| `GET /admin/reports/:id/context` *(nouvelle)* | N messages précédents (R-5), audit `report.context.view` |
| `PATCH /admin/reports/:id` | Existant. Notification du déclarant à la clôture (DC-B6, R-8). |
| Transmission à un administrateur | Selon R-6 |

**Permissions** : `messages.write` (création) et `reports.review` (file, contexte, actions). **Aucune nouvelle permission.** `messages.moderate` existe mais n'est pas une action de DC-B4 (R-4).

**Interfaces :**
- Web : page « Signalements » dans l'espace d'administration (`reports.review`) ;
- Mobile : écran miroir ; le bouton « Alertes ouvertes » mène à la file, et non plus aux exports ;
- formulaires de signalement Web et Mobile : motifs de l'énumération, dont `HARASSMENT` (R-3) ;
- textes : mêmes clés Web et Mobile.

**Script de reprise** (DC-B7), *proposition* :

| Élément | Règle proposée |
|---|---|
| Source | `audit_logs` où `action = 'message.report'` |
| Correspondance | `actorId` → `reporterId` ; `resourceId` → `subjectId` ; `createdAt` conservé |
| Motif | Code `[CODE]` présent (format AG-02) : `SPAM`, `FRAUDE`→`FRAUD`, `CONTENU`→`INAPPROPRIATE_CONTENT`, `HARCELEMENT`→`HARASSMENT`, `AUTRE`→`OTHER`. Texte libre antérieur : `OTHER`, texte dans `details`. |
| Preuve | Instantané du message **s'il existe encore**, marqué comme reconstitué à la date de reprise. Message disparu : `evidence` absente, cas consigné. |
| Statut | Voir R-10 |
| Doublons | Un seul `Report` par `(actorId, resourceId)`, et aucun s'il en existe déjà un |
| Mode | Simulation obligatoire avant écriture. Rapport des cas non convertibles : acteur supprimé, message disparu, motif illisible. |

---

## 5. Matrice de traçabilité DC-A1 à DC-A10, DC-B1 à DC-B8

Les colonnes « Backend », « Web » et « Mobile » décrivent les impacts **prévus** pour l'implémentation (propositions techniques). Les décisions elles-mêmes figurent au § 1.2.

| DC | Décision (résumé) | Backend | Web | Mobile | Permissions | Migration | Tests à prévoir |
|---|---|---|---|---|---|---|---|
| A1 | Cible = utilisateur | Table `user_blocks` sur `userId` ; filtres sur `senderId` | Action sur l'expéditeur du message | Idem | — | **Oui** : `user_blocks` (locale) | Coopérative à 2 membres : bloquer b1 n'affecte pas b2 |
| A2 | Masqué pour le seul bloqueur, conservé, sans notification | Filtres `listMessages` et `deltaSync` ; bloqueur exclu de `notifyMany` | Fil filtré par le serveur | Fil filtré, purge de la base locale | — | Non (au-delà d'A1) | Message stocké ; invisible pour A ; visible pour C ; aucune notification ou push pour A ; filtré aussi via `sync` |
| A3 | Bloqué informé explicitement | Code dédié sur les actions refusées (contrat des codes) | Bandeau et message d'erreur | Idem | — | Non | Le texte ne révèle ni nom, ni date, ni motif ; test de contrat du code |
| A4 | Masquage dans les groupes | Mêmes filtres sur `GROUP` | Idem | Idem | — | Non | Groupe à 3 : A ne voit pas B, C voit tout ; fonctionnement du groupe intact |
| A5 | Ni conversation directe, ni invitation, ni appel, dans les deux sens | `startConversation` ; `creerAppel` et `invitables` ; invitations de groupe (R-2) | Boutons désactivés ou erreur | Idem | — | Non | A vers B et B vers A refusés ; les autres membres ne sont pas affectés |
| A6 | `messages.write` | `authorize('messages.write')` | Action visible avec `messages.write` | Idem | `messages.write` (existante) | Non | Sans `messages.write` → 403 ; matrice de rôles inchangée |
| A7 | Visibles après déblocage | Suppression de la ligne ; filtres levés | Rechargement du fil | Rechargement **complet** des conversations concernées | — | Non | Messages de la période visibles après déblocage, y compris sur Mobile hors ligne puis en ligne |
| A8 | Pas de motif ; audit ; pas d'accès modérateur | `audit()` block et unblock ; aucune route admin | Aucun écran modérateur | Idem | — | Non | Audits présents ; aucun accès modérateur ; voir R-11 (ADMIN et journal) |
| A9 | 500 au plus ; limiteur existant | Contrôle du nombre en transaction ; `writeLimiter` | Message d'erreur | Idem | — | Non | 501ᵉ refusé ; limiteur actif |
| A10 | Journaux conservés sans durée limite | Aucune purge (état actuel, T-8) | — | — | — | Non | Non-régression : aucun job ne supprime `audit_logs` |
| B1 | `HARASSMENT` | Énumération Zod partagée | Formulaire | Formulaire | — | Non (T-2) | Valeur acceptée ; motifs existants inchangés ; filtre de la file |
| B2 | Message seul ; contexte sur demande, journalisé | `GET …/context` et audit `report.context.view` | Bouton « Voir le contexte » | Idem | `reports.review` | Non | Une consultation = un audit ; aucun contexte par défaut |
| B3 | `Report.evidence` (JSON) | Instantané en transaction | Affichage de la preuve | Idem | `reports.review` | **Oui** : colonne `evidence` | Preuve intacte après suppression du message |
| B4 | Examen, résolution, rejet motivé, transmission ; ni masquage, ni suspension | `PATCH` existant et transmission (R-6) | Actions de la file | Idem | `reports.review` (inchangée) | Selon R-6 | MODERATOR ne peut ni suspendre ni masquer ; rejet sans motif refusé |
| B5 | Un signalement ouvert par utilisateur et par message | Verrou transactionnel (ou index partiel) | Message « déjà signalé » | Idem | — | Non (voie i) / oui (voie ii) | Doublon séquentiel et concurrent → une seule ligne ; deux utilisateurs → deux lignes |
| B6 | Déclarant informé, sans sanction | `notify` à la clôture (R-8) | Notification | Notification | — | Non | Contenu sans sanction ; un seul envoi par clôture |
| B7 | Reprise locale `AuditLog` → `Report` | Script, simulation, rapport | — | — | — | Dépend de B3 | Rejouable sans doublon ; cas non convertibles listés |
| B8 | Route `/messaging/messages/:id/report` conservée | Écriture dans `Report` | Client existant | Client existant | `messages.write` (inchangée) | Non | Non-participant → 404 ; `POST /reports` et `reports.create` inchangés |

---

## 6. Contradictions, réserves et contraintes

Les décisions ne sont pas modifiées. Les points ci-dessous demandent une **précision** du propriétaire avant implémentation, ou sont signalés pour information.

| Réf. | Nature | Constat | Option recommandée (non décidée) |
|---|---|---|---|
| **R-1** | Modalité DC-A3 | DC-A3 ne précise pas **quand** le bloqué est informé : au moment du blocage (notification) ou à sa prochaine tentative d'interaction ? Dans un groupe, ses messages continuent d'être distribués aux autres : doit-il savoir que le bloqueur ne les voit pas ? | Information **à la tentative d'interaction** (conversation directe, appel, invitation) et bandeau dans la conversation directe. Pas de notification au moment du blocage, ni d'indication dans les groupes. |
| **R-2** | Modalité DC-A5 | En V1, une invitation dans un groupe porte sur une **organisation** (`addGroupMember`, T-11), et non sur un utilisateur. Une conversation directe relie aussi deux organisations. La règle « par utilisateur » (DC-A1) ne s'applique sans ambiguïté qu'aux appels. | Appliquer le refus quand l'organisation cible ou demandeuse est l'organisation **individuelle** du bloqué ou du bloqueur. Pour une organisation à plusieurs membres, pas de refus (les autres membres ne sont pas concernés), mais le masquage s'applique. |
| R-3 | Modalité DC-B1 | Quels motifs proposer **pour un message** ? Les motifs existants incluent `FAKE_PROFILE` et `FALSE_INFORMATION`, peu pertinents pour un message. Le schéma de motifs est partagé avec `POST /reports` : `HARASSMENT` y deviendrait aussi disponible. | Proposer pour les messages : `SPAM`, `HARASSMENT`, `FRAUD`, `INAPPROPRIATE_CONTENT`, `FALSE_INFORMATION`, `OTHER`. `HARASSMENT` est ajouté à l'énumération commune. |
| R-4 | Périmètre DC-B4 | La liste des actions n'inclut pas le **blocage global** de la conversation (`messages.moderate`, existant et détenu par MODERATOR). | Ne **pas** exposer le blocage global dans la file, sauf décision contraire. La route reste inchangée. |
| R-5 | Modalité DC-B2 | Nombre de messages du « contexte précédent » non fixé. | 5 messages précédents, sans les suivants. |
| **R-6** | Mécanisme DC-B4 | « Transmettre à un administrateur » n'a **aucun support** aujourd'hui. `ReportStatus` est une énumération Postgres (T-3) ; il n'existe ni champ d'assignation ni file des administrateurs. | (a) Nouveau statut `ESCALATED` : migration, cycle de vie modifié. (b) Statut `REVIEWING` conservé, plus un audit de transmission et une notification aux ADMIN : sans migration, mais la transmission n'est pas filtrable dans la file. **Recommandation : (a)**, à décider : c'est une modification du cycle de vie. |
| R-7 | Modalité DC-B3 | Les pièces jointes ne sont conservées dans `evidence` que sous forme de **clés de stockage**. Le fichier peut être purgé du stockage indépendamment. | Clés seules en V1. La conservation des fichiers est à rattacher à D-N4-4. |
| R-8 | DC-B6 et NOTIF-03 | NOTIF-03 (préférences par type et par canal) permet à l'utilisateur de couper un type de notification. DC-B6 exige que le déclarant soit informé. | Notification in-app soumise aux préférences comme les autres. À trancher si l'information doit être **impérative** (non désactivable). |
| **R-9** | Charte | La charte (§ 88) impose `AuditLog` **et** `domain_events` pour toute « mutation critique ». Le catalogue `DOMAIN_EVENTS` est un contrat entre blocs sans aucun événement de messagerie (T-9). Publier des blocages exposerait des relations privées à d'autres blocs, contre la décision DC-A8. | Considérer blocages et signalements comme **hors outbox** (audit seul), écart documenté. Seule autre option : de nouveaux types dans le contrat entre blocs. **À décider** : c'est une interprétation de la charte. |
| R-10 | Modalité DC-B7 | Statut des signalements repris : ils n'ont jamais été examinés. | `OPEN`. |
| **R-11** | DC-A8 et journal d'audit | Les ADMIN et SUPER_ADMIN (`admin.audit`) peuvent rechercher toute action dans le journal, y compris `message.user.block`. Cela ouvre un accès aux relations privées que DC-A8 veut éviter (la règle ne vise explicitement que les modérateurs). | (a) Accepter : accès ADMIN au journal, exporté et audité. (b) Exclure ces actions de la recherche et de l'export du journal. **À décider.** |
| **L-1** | Contrainte légale (DC-A10) | Une conservation **sans limite** de journaux contenant des identifiants personnels peut contredire le principe de limitation de la durée de conservation présent dans la plupart des cadres de protection des données. C'est notamment le cas du RGPD si des personnes situées dans l'UE sont concernées, et probablement des textes nationaux applicables (pour la RDC, le Code du numérique de 2023). À **faire vérifier par un juriste** pour chaque pays de déploiement. La décision DC-A10 n'est pas modifiée. | Documenter la finalité (preuve en cas de litige ou de harcèlement). Prévoir, sans l'appliquer, une procédure de traitement des demandes d'effacement. |
| L-2 | Contrainte légale (DC-B3, DC-B2) | L'instantané et la consultation du contexte constituent des traitements de données de correspondance privée par la modération. Ils doivent figurer dans la politique de confidentialité et dans la fiche de données de Google Play. Leur durée de conservation n'est pas fixée (D-N4-4, non tranchée). | À rattacher à D-N4-4. |
| T-A | Contrainte technique (DC-A7) | Sur Mobile, le curseur de synchronisation ne renvoie pas les messages anciens. Sans rechargement complet après déblocage, DC-A7 ne serait pas tenue hors ligne (T-12). | Prévu au § 3.2 |
| T-B | Contrainte technique (DC-A2) | Des messages du bloqué déjà présents dans la base locale Mobile resteraient visibles sans purge locale. | Prévu au § 3.2 |

Aucune contradiction avec les documents V1 n'a été relevée sur le fond :
- MSG-03 (message conservé) est respecté par DC-A2, DC-B3 et DC-B4 ;
- V1 § 3.4 (pas d'extension de droits) est respecté par DC-A6, DC-B4 et DC-B8 ;
- V1 § 8.3 (seules les actions autorisées sont présentées) s'applique aux interfaces.

Les seules tensions identifiées sont **R-9** (charte, `domain_events`) et **L-1** (cadre légal).

---

## 7. DEC-C — CallKeep (inchangé)

Mode **géré** conservé. Résumé de l'analyse détaillée en version 1 :

| Permission | Statut en mode géré |
|---|---|
| `MANAGE_OWN_CALLS` | Jamais vérifiée par CallKeep 4.6.1 (`RNCallKeepModule.java:181-184, 443-446`), mais **conservée** (DEC-C). Son retrait éventuel est à vérifier lors de la validation Android (A13, à autoriser). |
| `READ_PHONE_STATE` | Utile : détection d'un appel GSM pendant un appel AgriKonnect |
| `READ_PHONE_NUMBERS`, `CALL_PHONE` | Requises |

---

## 8. AG-28 et AG-29 (inchangés depuis la version 1)

- **AG-28** : `apps/Mobile/eas.json` a été modifié par une autre personne que l'agent (écriture le 04/12 à 12:14:44, compte local `DESKTOP-INJVOO4\ASUS`). La valeur `EXPO_PUBLIC_API_BASE_URL = "https://onrender.com"` n'est l'adresse d'aucun service. L'auteur n'est pas identifiable par Git. Fichier **non modifié** ; aucun build ne doit utiliser cette valeur. Question ouverte au propriétaire.
- **AG-29** : les grilles `apps/{web,Mobile}/scripts/redirects.test.mjs` (20 et 21 échecs sur 29) datent du 05/11. Elles attendent des routes supprimées. Le code suit les huit routes officielles de `medoc/GUIDE_RECETTE_V1.md:48-51`. Correction proposée CL-6 (tests seulement), en attente.

---

## 9. Conformité des lots commités et corrections proposées

| Lot | État vis-à-vis des décisions du jour |
|---|---|
| `7f474b6` AG-18 | Conforme |
| `8d8afdf` AG-02 | Les motifs `HARCELEMENT`, `FRAUDE`, `CONTENU` et `AUTRE` du module partagé doivent être remplacés par les valeurs de l'énumération, dont `HARASSMENT` (DC-B1) → **CL-4**. La route et la permission sont conformes à DC-B8. Le test « aucun appel à la route de blocage global » est conforme à DEC-A. Les textes Mobile doivent passer par les fichiers i18n (T-15) → **CL-3**. |
| `2cf55f6` AG-03 | Conforme ; textes Mobile → **CL-3** |

| # | Correction | Statut |
|---|---|---|
| CL-1 | DEC-A, blocage individuel (§ 3) | En attente d'**autorisation explicite** et des réponses R-1, R-2, R-9, R-11 |
| CL-2 | DEC-B, file de modération et reprise (§ 4) | En attente d'**autorisation explicite** et des réponses R-3 à R-8, R-10 |
| CL-3 | Textes Mobile d'AG-02 et AG-03 dans les fichiers i18n | En attente d'autorisation |
| CL-4 | Motifs alignés sur l'énumération, `HARASSMENT` compris | Avec CL-2 |
| CL-5 | Test local du contrôle d'URL distribuée (AG-28) | En attente d'autorisation |
| CL-6 | Grilles de redirection (AG-29) | En attente d'autorisation |

---

## 10. Opérations soumises à autorisation distincte

- Toute implémentation : CL-1 à CL-6.
- Migrations **locales** (`user_blocks`, `reports.evidence`, éventuellement `ReportStatus`) : à autoriser avec CL-1 et CL-2.
- Migrations **distantes**, exécution distante du script de reprise, toute écriture Supabase ou Render.
- Activation du push et des appels, builds EAS, publication sur Google Play.
- Essais sur appareils (A13), recette A12, CA7 (interdite).
- Push ou merge des 14 commits locaux.
- Hors périmètre : ACADEMIA, Marketplace, les 279 suppressions du backup Mobile, `.metro-cache`.
