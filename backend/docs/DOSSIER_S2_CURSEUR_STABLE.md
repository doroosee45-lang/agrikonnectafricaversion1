# Dossier S2 : curseur de synchronisation stable (conception, NON implémentée)

**Branche :** `correction/backend-v1`. **Statut :** conception et mesures sur le banc. Aucune ligne de l'application n'est modifiée et aucune migration n'est créée ni appliquée.

**Niveaux de preuve :**
- **TESTÉ** : mesuré sur PostgreSQL 18.4 embarqué, sur des tables de démonstration `s2d_*` et `s2_demo`.
- **ANALYSÉ** : raisonnement sur la documentation et le code, sans mesure.
- **VALIDÉ** : aucun point ne l'est. Rien n'a été exécuté sur Supabase.

Tests : [tests/e2e/curseurStableS2.e2e.test.mjs](../tests/e2e/curseurStableS2.e2e.test.mjs) (S2-a, S2-b) et [tests/e2e/curseurStableS2Dossier.e2e.test.mjs](../tests/e2e/curseurStableS2Dossier.e2e.test.mjs) (S2-0 à S2-h).
Journaux :
- 35 : premier prototype ;
- 49 : premier passage du dossier, avec trois défauts du banc, voir §12 ;
- 50 : 11/11 ;
- 51 : trois répétitions des tests concurrents, toutes à 0 perte et 0 doublon.

---

## 1. Le défaut

`deltaSync` ([messaging.service.js:706](../src/modules/messaging/messaging.service.js#L706)) livre les messages `createdAt > lastPulledAt`.
- Quand la page n'est pas pleine, il renvoie `serverTimestamp = Date.now()`.
- Un message dont la transaction a commencé avant le tirage et s'est validée après porte un `createdAt` antérieur au curseur renvoyé. Il n'est donc **jamais livré**.

Test S2-a, TESTÉ : reçu=false avec le curseur temporel, reçu=true avec le curseur de transaction.

## 2. Version PostgreSQL requise

| Élément | Version minimale |
|---|---|
| Type `xid8`, `pg_current_xact_id()`, `pg_current_snapshot()`, `pg_snapshot_xmin()`, `pg_snapshot_xmax()` | **PostgreSQL 13** |
| « Valeur par défaut rapide » (`atthasmissing`, ajout de colonne sans réécriture) | PostgreSQL 11 |

- Banc : 18.4 (S2-0, TESTÉ).
- Supabase : **version non vérifiée**. La lecture `SHOW server_version;` demande une autorisation distincte.

## 3. Fonctionnement exact

- Chaque ligne porte `xid xid8 DEFAULT pg_current_xact_id()`, c'est-à-dire l'identifiant 64 bits de la transaction **principale** qui l'a insérée. Un SAVEPOINT ne change pas cette valeur.
- `xid8` est étendu par l'époque, donc il n'y a **pas de rebouclage**.
- Lecture : `borne = pg_snapshot_xmin(pg_current_snapshot())`, l'identifiant de la plus ancienne transaction encore en cours. Toute transaction dont l'identifiant est inférieur à `borne` est **terminée**.
- Le tirage livre `curseur ≤ xid < borne`, puis le curseur devient `borne`.
- Une ligne d'une transaction encore ouverte a `xid ≥ borne`. Elle est livrée au premier tirage qui suit sa validation.
- Les intervalles `[curseur, borne)` se suivent sans se chevaucher : ni perte ni doublon, et aucune fenêtre de temps arbitraire.
- Une transaction **en lecture seule** n'a pas d'identifiant. Elle ne retient pas la borne (S2-e, TESTÉ).

**Hors périmètre du défaut, mais à traiter avec S2 :** la valeur `xid` change à l'**insertion** seulement.
- Pour synchroniser des modifications (lu par, édition, suppression), il faudrait un déclencheur `BEFORE UPDATE … NEW.xid := pg_current_xact_id()`.
- `deltaSync` renvoie aujourd'hui `updated: []` et `deleted: []`. C'est une limite existante, que ce dossier ne corrige pas.

## 4. Comportement sous PgBouncer en mode transaction

- **Forme recommandée : une seule instruction**, où la borne vient du **même instantané** que la lecture (S2-f : 300 écritures concurrentes, 0 perte, 0 doublon, TESTÉ) :
  ```sql
  WITH s AS (SELECT pg_snapshot_xmin(pg_current_snapshot()) AS borne)
  SELECT t.*, s.borne::text AS borne_txt FROM s
  LEFT JOIN messages t ON t.xid >= $1::xid8 AND t.xid < s.borne AND t.conversation_id = ANY($2)
  ORDER BY t.xid, t.id LIMIT $3;
  ```
  - Le `LEFT JOIN` renvoie la borne même quand aucune ligne n'est livrée.
  - Il n'y a ni état de session ni instruction préparée nommée, ce qui est compatible avec `pgbouncer=true`.
- **Forme en deux instructions** (S2-b, TESTÉ) : elle est correcte aussi, à condition que la borne soit lue **avant** la lecture, même sur un autre serveur derrière PgBouncer.
  - Les identifiants de transaction valent pour tout le cluster, et une transaction est inscrite validée avant de quitter la table des transactions actives (ANALYSÉ).
- **Piège P2**, constaté au premier passage (journal 49) : une borne lue **après** la lecture fait sauter les lignes validées entre les deux.
- **Non mesuré :** aucun PgBouncer sur le banc. Le comportement sous PgBouncer est ANALYSÉ.

## 5. Migration des anciennes lignes

| Option | Mesure (200 000 lignes, 55 Mo) | Décision |
|---|---|---|
| **A**. `ADD COLUMN xid xid8 NOT NULL DEFAULT pg_current_xact_id()` | **3 ms**, aucune réécriture (même filenode), taille inchangée. `pg_current_xact_id` est **STABLE** (`provolatile = s`), donc la valeur est stockée une fois au catalogue (`atthasmissing = true`). Toutes les anciennes lignes portent le xid de la migration ; une nouvelle ligne porte un xid supérieur (S2-c1, TESTÉ). | **Recommandée** |
| B. Colonne nullable, `SET DEFAULT`, rattrapage par lots de 10 000, `CHECK NOT VALID`, `VALIDATE`, `SET NOT NULL` | 2 ms + 2 ms + **5,5 s** (20 lots) + 2 ms + 40 ms + 21 ms. Taille finale **119 Mo**, avec index et lignes mortes (S2-c2, TESTÉ). | Écartée : plus lente et plus volumineuse, sans bénéfice |

- **Hypothèse initiale réfutée :** le dossier supposait une réécriture complète de la table, parce que la fonction était supposée VOLATILE. La mesure (journal 49) a montré le contraire.
- **Toutes les anciennes lignes partagent un seul xid.** La pagination doit donc les départager par `id` (§7).
- **Verrou :** l'`ALTER` prend un verrou ACCESS EXCLUSIVE très bref. S'il attend derrière une transaction ouverte, toutes les lectures de la table font la queue derrière lui.
  - Il faut l'exécuter avec `SET lock_timeout = '500ms'` et le relancer en cas d'échec.
  - S2-c3, TESTÉ : abandon après 871 ms derrière une lecture ouverte, puis 4 ms relancé seul.
- **Index `(xid, id)` :** `CREATE INDEX CONCURRENTLY` prend 450 ms sur 200 000 lignes (S2-c2, TESTÉ).
  - Il ne peut pas s'exécuter dans un bloc de transaction.
  - **À vérifier sur le banc** avant toute migration : Prisma migrate accepte-t-il un fichier de migration contenant uniquement cette instruction ?
  - Le plan d'exécution réel (filtre `conversation_id = ANY(...)` combiné au tri `xid, id`) dépend de la répartition des données. Il est **à mesurer** sur des données représentatives, éventuellement avec un index `(conversation_id, xid, id)`.

## 6. Taille de la table et impact estimé

- Option A : coût **constant**, indépendant du nombre de lignes (aucune réécriture).
- Le seul coût proportionnel est l'index : environ 0,45 s pour 200 000 lignes sur le banc. Ce n'est qu'un ordre de grandeur, qui dépend de la machine.
- **Taille réelle de `messages` sur Supabase : inconnue.** La lecture suivante, non exécutée, demande une autorisation :
  ```sql
  SELECT count(*), pg_size_pretty(pg_total_relation_size('public.messages')) FROM public.messages;
  ```

## 7. Pagination composite

- Le curseur, opaque pour le client, vaut `{ xid, id, borne }`.
- La **borne est figée** à la première page d'un tirage. Les pages suivantes lisent `(xid, id) > (xid_c, id_c) AND xid < borne ORDER BY xid, id`.
- En fin de tirage, le curseur devient `{ xid: borne, id: '' }`.
- S2-d, TESTÉ : 1 000 lignes d'**une seule** transaction (le cas des anciennes lignes après la migration) et 200 lignes concurrentes, en pages de 37 → 1 200/1 200, 0 doublon. Résultat confirmé sur trois répétitions (journal 51).
- **Piège P1**, constaté au premier passage (journal 49) : `SELECT xid::text AS xid … ORDER BY xid` trie sur l'**alias texte** ('1036' < '877'), ce qui donne 86 à 123 pertes. Il faut toujours trier et comparer sur la colonne typée `t.xid`.

## 8. Transactions longues

- **Effet :** un **retard** de livraison égal à la durée de la transaction, sans **perte**. S2-e, TESTÉ : retenue environ 1,5 s, puis les deux lignes sont livrées.
- La borne est commune à **toute la base** : n'importe quelle transaction d'écriture longue la retient, même sur une autre table. Exemples : une migration, un rattrapage, une session `BEGIN` restée ouverte dans l'éditeur SQL.
- Les transactions de lecture seule ne la retiennent pas.
- La transaction des tâches (`runJob`, JOBS-1) n'écrit pas elle-même, donc elle n'a pas d'identifiant (ANALYSÉ).
- **Mesures prévues, non appliquées :**
  - `idle_in_transaction_session_timeout` ;
  - surveillance de `age(backend_xid)` dans `pg_stat_activity` ;
  - alerte si la borne n'avance pas pendant plus de T minutes.

## 9. Reprise après interruption

- Le client enregistre le curseur **après** avoir appliqué la page localement, dans la même transaction SQLite.
- En cas d'arrêt, la page en cours est relivrée et absorbée par l'insertion-ou-mise-à-jour par identifiant serveur (`appliquerMessageServeur` / `cleLocaleExistante` dans [apps/Mobile/src/db/deltaPlan.ts](../../apps/Mobile/src/db/deltaPlan.ts)).
- S2-g, TESTÉ : 115 livraisons, dont 15 relivrées, 100 lignes locales et 0 perte.

## 10. Compatibilité avec les anciens clients

- **Contrat additif :** la requête accepte un `cursor` facultatif ; la réponse ajoute `nextCursor`.
- `lastPulledAt` et `serverTimestamp` restent inchangés. Un ancien client continue comme aujourd'hui, et reste exposé à S2 jusqu'à sa mise à jour.
- **Transition d'un client** (première requête avec `lastPulledAt` et sans `cursor`) :
  1. le serveur lit la borne **avant** la lecture temporelle ;
  2. il renvoie `nextCursor = borne`.
  - Toute ligne avec un xid inférieur à la borne était validée avant cette lecture, donc elle est vue.
  - Les autres seront livrées par le curseur.
  - Les doublons éventuels sont absorbés (§9). ANALYSÉ.
  - Les messages déjà perdus avant la transition ne sont récupérables que par une **resynchronisation complète** (`cursor = 0`).
- Le Web n'utilise pas `/messaging/sync`. Seul le Mobile est concerné ([apps/Mobile/src/services/syncPull.ts](../../apps/Mobile/src/services/syncPull.ts)), et il faut publier une nouvelle version de l'application.

## 11. Stratégie de retour arrière

- **Application :** l'ancienne version ignore la colonne et `nextCursor`. Le client conserve `lastPulledAt` et `cursor`, et revient à `lastPulledAt` si le serveur ne renvoie plus `nextCursor`.
- **Base :**
  - `DROP INDEX CONCURRENTLY` ;
  - `ALTER TABLE messages DROP COLUMN xid`, opération de catalogue sous verrou bref, avec `lock_timeout`.
  - Aucune donnée existante n'est modifiée.
- **Curseur incohérent** (restauration logique, nouveau projet, restauration à un instant antérieur) : un curseur supérieur à `pg_snapshot_xmax` est détectable.
  - S2-h, TESTÉ : le serveur répond « resynchronisation complète ».
  - **Limite (ANALYSÉ) :** après une restauration à un instant antérieur, si assez de transactions passent avant la synchronisation suivante du client, la détection automatique échoue.
  - Une procédure d'exploitation est donc nécessaire : incrémenter une « génération de synchronisation » après toute restauration, ce qui force la resynchronisation.

## 12. Preuves reproductibles

```bash
cd backend
node --test --test-concurrency=1 tests/e2e/curseurStableS2Dossier.e2e.test.mjs tests/e2e/curseurStableS2.e2e.test.mjs
S2_LIGNES=1000000 node --test --test-concurrency=1 tests/e2e/curseurStableS2Dossier.e2e.test.mjs   # volume plus grand
```

**Premier passage (journal 49, conservé) : trois échecs, tous dus au banc ou à une hypothèse, aucun au mécanisme.**
1. Réécriture supposée et réfutée : le défaut est STABLE.
2. Piège P1 : tri sur l'alias texte.
3. Piège P2 : borne relue après une lecture vide.

Les deux pièges sont des erreurs plausibles dans une future implémentation. Ils doivent figurer dans ses tests.

## 13. Opérations soumises à autorisation

1. Lectures Supabase : version PostgreSQL et taille de `messages`.
2. Décision d'architecture : choix de l'option A, du contrat additif et de la procédure de « génération ».
3. Création, puis application, de la migration (hors banc).
4. Publication du client Mobile.

## 14. Complément d'étude (stabilisation V1, 27/11) : documentaire uniquement

**Rappel de la décision :** l'orientation `xid8` est acceptée. Son implémentation, sa migration et son activation restent **interdites**. Ce paragraphe n'ajoute ni code applicatif ni migration.

### 14.1 Pagination actuelle et garanties d'isolation (ANALYSÉ)

- `deltaSync` ([messaging.service.js:738](../src/modules/messaging/messaging.service.js#L738)) lit, en READ COMMITTED (niveau par défaut, aucune transaction explicite), les messages `createdAt > lastPulledAt`, triés par `(createdAt, id)`, par pages de `DELTA_SYNC_PAGE + 1`.
- **Base de temps mixte, point nouveau à vérifier :**
  - le curseur de fin de tirage vient de l'horloge du **serveur Node** (`Date.now()`, lu au début de l'appel) ;
  - `createdAt` vient de `@default(now())`. La migration le déclare `DEFAULT CURRENT_TIMESTAMP` côté **base** (heure de début de la transaction d'insertion), mais Prisma peut aussi fournir la valeur lui-même. **L'origine exacte (base ou moteur Prisma) reste à mesurer sur le banc.**
  - Un écart d'horloge entre l'instance et PostgreSQL peut donc, à lui seul, faire sauter des messages, sans aucune concurrence.
  - C'est ANALYSÉ, non mesuré. Le curseur `xid8` supprime aussi ce risque, puisqu'il ne dépend d'aucune horloge.
- **Page pleine :** le curseur est la date du dernier message livré, sans couper un groupe de même milliseconde. C'est correct pour les lignes déjà validées, et le défaut S2 reste entier pour les transactions en cours.

### 14.2 Exigences V1 sur la modification et la suppression des messages (ANALYSÉ)

- **CdC V1 Fondation, §3.1 :** la seule mention est « Messagerie internet, ofline global ». Aucune exigence de modification ni de suppression de message.
- **Code :** aucune route, aucun service et aucune colonne (`editedAt`, `deletedAt`) ne modifient ou ne suppriment un message. `updated` et `deleted` sont toujours vides dans `deltaSync`.
- **Conséquence pour S2 :** le déclencheur `BEFORE UPDATE … NEW.xid := pg_current_xact_id()` du §3 **n'est pas requis en V1**. Le statut « lu par » (`readBy`) n'est pas synchronisé par ce canal.
- **À ARBITRER :** confirmer qu'aucune modification ni suppression de message n'est attendue en V1, et que l'accusé de lecture hors ligne n'est pas exigé.

### 14.3 Compatibilité PgBouncer et clients (rappel, voir §4 et §10)

- Forme recommandée : lecture en **une instruction**, sans état de session ni instruction préparée nommée.
- **Non mesuré sous PgBouncer :** une mesure sur un environnement de préproduction autorisé est nécessaire avant toute décision.
- Le Web n'utilise pas `/messaging/sync`. Le Mobile doit être republié, et les anciens clients restent exposés au défaut tant qu'ils ne sont pas mis à jour.

### 14.4 Scénarios de test d'intégration préparés (à exécuter lors d'une future implémentation autorisée)

| Code | Scénario | Critère |
|---|---|---|
| S2-I1 | Écriture validée **après** le début d'un tirage concurrent | Livrée au tirage suivant (contre-preuve : S2-a, actuellement perdue) |
| S2-I2 | 300 écritures concurrentes et tirages répétés | 0 perte, 0 doublon (S2-f) |
| S2-I3 | 1 000 anciennes lignes sous un seul xid, pages de 37 | Toutes livrées, départagées par `id` (S2-d) |
| S2-I4 | Tri sur l'alias texte du xid (piège P1) | Test qui doit **échouer** si l'implémentation trie sur le texte |
| S2-I5 | Borne relue après une lecture vide (piège P2) | Test qui doit **échouer** si la borne est relue après |
| S2-I6 | Transaction d'écriture ouverte 2 s sur une autre table | Livraison retardée, jamais perdue (S2-e) |
| S2-I7 | Interruption du client après application, avant l'enregistrement du curseur | Page relivrée et absorbée, 0 doublon local (S2-g) |
| S2-I8 | Curseur supérieur à `pg_snapshot_xmax` (restauration) | Réponse « resynchronisation complète » (S2-h) |
| S2-I9 | Ancien client (`lastPulledAt` seul), puis nouveau client (transition) | Aucune perte après la transition ; ancien client inchangé |
| S2-I10 | Écart d'horloge simulé entre l'instance et la base (§14.1) | Aucune perte avec `xid8` ; contre-preuve avec le curseur temporel |
| S2-I11 | Sous PgBouncer en mode transaction (préproduction autorisée) | Mêmes résultats que S2-I2 |

### 14.5 Plan de migration et de retour arrière (documentaire, NON exécuté)

**Prérequis, chacun soumis à autorisation :**
1. Lecture de la version PostgreSQL de Supabase (≥ 13 requis).
2. Lecture du volume et de la taille de `public.messages`.
3. Décision d'architecture : option A, contrat additif, procédure de « génération ».

**Migration :**
1. Sur le banc, puis en préproduction : `SET lock_timeout = '500ms'`, puis `ALTER TABLE messages ADD COLUMN xid xid8 NOT NULL DEFAULT pg_current_xact_id()`. Relancer en cas d'échec du verrou.
2. `CREATE INDEX CONCURRENTLY` sur `(xid, id)`, ou `(conversation_id, xid, id)` après mesure du plan. Instruction hors bloc de transaction, à valider avec Prisma migrate (§5).
3. Déploiement du serveur : lecture du `cursor` facultatif, réponse `nextCursor`, `lastPulledAt` conservé.
4. Publication du client Mobile.
5. Surveillance : la borne avance, et `age(backend_xid)` reste sous un seuil.

**Retour arrière, dans l'ordre inverse :**
1. Le client revient à `lastPulledAt` si `nextCursor` est absent.
2. Redéploiement de l'ancien serveur.
3. `DROP INDEX CONCURRENTLY`.
4. `ALTER TABLE messages DROP COLUMN xid`, sous `lock_timeout`.

Aucune donnée existante n'est modifiée à aucune étape.

**Risques de restauration :** voir §11 (génération de synchronisation obligatoire après une restauration à un instant antérieur).

## 15. Complément de preuves (lot du 27/11) : mesures, aucune modification de l'application

Tests : [tests/e2e/curseurStableS2Complement.e2e.test.mjs](../tests/e2e/curseurStableS2Complement.e2e.test.mjs) (S2-K1, S2-K2), sur le banc isolé.

### 15.1 Origine de `created_at` : MESURÉE (S2-K1, TESTÉ)

**Protocole :** dans une transaction interactive, lecture de `now()` (début de transaction), puis `pg_sleep(1)`, puis `tx.message.create` sans `createdAt`.

| Écart mesuré | Valeur |
|---|---|
| `created_at` − début de transaction | **1049 ms** et **1247 ms** (deux exécutions) |
| `created_at` − horloge Node juste avant l'insertion | **1 ms** et **5 ms** |

- **Conclusion :** la valeur est fournie par le **moteur Prisma** (`@default(now())` côté client), avec l'horloge du **processus applicatif**, au moment de l'insertion. Ce n'est **pas** le `DEFAULT CURRENT_TIMESTAMP` de la base.
- **Correction du §14.1 :** son hypothèse (« valeur par défaut de la base, début de transaction ») est **réfutée**.
- Le défaut S2 reste entier : la valeur précède toujours la **validation** de la transaction.
- **Conséquence pour la dérive d'horloge :** le curseur (`Date.now()`) et `created_at` viennent de la même horloge **sur une même instance**. Le risque porte sur l'écart **entre instances** : celle qui répond au tirage et celle qui insère le message.

### 15.2 Scénario de dérive d'horloge (S2-K2, TESTÉ)

**Protocole :**
1. L'horloge du serveur qui répond au tirage est avancée de 5 s : `Date.now` est décalé pendant ce seul appel, comme pour une instance en avance.
2. Un message est envoyé **après** le tirage.
3. Le client tire avec le curseur reçu.

| Cas | Livré au tirage suivant |
|---|---|
| Curseur en avance de 5 s | **non** : message **perdu** pour ce client, sans erreur |
| Contre-preuve, curseur sans dérive | **oui** |

- Avec plusieurs instances, toute avance d'horloge d'une instance sur une autre ouvre une fenêtre de perte égale à l'écart. NTP réduit cet écart sans l'annuler.
- Le curseur `xid8` ne dépend d'aucune horloge (ANALYSÉ, §3).

### 15.3 Limites de compatibilité PgBouncer : preuves disponibles

| Point | Preuve | Niveau |
|---|---|---|
| Configuration réelle | `DATABASE_URL` vise le pooler de **transaction** de Supabase (port 6543), avec `pgbouncer=true` et `connection_limit=5`. `DIRECT_URL` vise le pooler de **session** (5432). Paramètres lus dans `.env`, sans secret affiché. | Constaté |
| Version Supabase | **PostgreSQL 17.11** (lecture L1 autorisée) ; `xid8` et `pg_snapshot_*` disponibles (≥ 13) | **Lu sur Supabase** |
| Fonctions de session dans le code | Aucun verrou de session (`pg_advisory_lock`, `unlock`), aucun `SET` de session, aucun `LISTEN`/`NOTIFY`, aucun `PREPARE`, aucune table temporaire. Tous les verrous sont transactionnels (`*_xact_lock`) : `jobs`, `idempotency`, `conversations`, `createGroup`, récupération TX-1. Recherche exhaustive dans `src/`. | ANALYSÉ |
| Requête S2 recommandée | Une instruction, aucun état de session : compatible par construction | ANALYSÉ |
| `pg_snapshot_xmin` derrière le pooler | Les identifiants de transaction valent pour tout le cluster, et le pooler ne change pas de serveur PostgreSQL | ANALYSÉ |
| **Mesure réelle sous PgBouncer** | **Aucune** : pas de PgBouncer sur le banc, et aucun essai autorisé sur Supabase | **Non prouvé** |
| **Pool de 5 connexions et verrous bloquants** (nouveau, voir TX3-7b) | Sur le banc, des requêtes **en attente** d'un verrou transactionnel gardent leur connexion. Au-delà de la taille du pool, toute l'instance répond 503, y compris `GET /me`. Avec `connection_limit=5`, **5 attentes simultanées** sur une même clé suffisent (ANALYSÉ par extrapolation). Le futur tirage S2 ne prend aucun verrou. | TESTÉ (banc) |

### 15.4 Vérification du curseur et de la pagination actuels

| Suite | Résultat (ce lot) |
|---|---|
| `curseurStableS2` | voir le rapport de preuves |
| `curseurStableS2Dossier` | voir le rapport de preuves |
| `syncMobileV1` | voir le rapport de preuves |
| `contratClientMobileV1` | voir le rapport de preuves |

**Constat sur le client Mobile (ANALYSÉ), qui corrige le §9 :**
- `applyServerDelta` ([apps/Mobile/src/db/database.ts:343](../../apps/Mobile/src/db/database.ts#L343)) applique chaque message par une écriture SQLite **autonome** (`runAsync`), **sans transaction**.
- Le curseur est écrit ensuite par un **appel séparé** (`setMeta`, [OfflineSyncEngine.ts:281](../../apps/Mobile/src/services/OfflineSyncEngine.ts#L281)).
- L'affirmation du §9, « dans la même transaction SQLite », est donc **inexacte**.
- L'**ordre** « appliquer, puis enregistrer le curseur » est respecté : un arrêt en cours de page laisse une page partielle, relivrée puis absorbée par l'insertion ou mise à jour par `server_id`. Il n'y a **pas de perte**, mais des écritures répétées.
- **Coût non mesuré :** 500 écritures autonomes par page sur appareil.

### 15.5 Plan de tests sur Expo SQLite (préparé, NON exécuté : appareil requis)

| Code | Scénario | Critère |
|---|---|---|
| X1 | Tirage de 3 pages pleines (500 messages chacune), puis arrêt forcé de l'application pendant la 2e page | Au redémarrage, 1 500 messages locaux, 0 doublon par `server_id`, curseur = fin de la page 3 |
| X2 | Message envoyé hors ligne (`local_temp_id`), puis tirage qui le renvoie avec `server_id` | Une seule ligne locale (fusion OFF-4b) |
| X3 | Coupure réseau pendant `tirer` | Curseur inchangé, nouvel essai au retour du réseau |
| X4 | Base SQLite verrouillée par une écriture de la file hors ligne pendant `applyServerDelta` | Aucune erreur « database is locked » non rattrapée ; aucune perte |
| X5 | Durée d'application d'une page de 500 messages sur l'appareil de référence (Redmi 13C) | Mesure, comparée à une version future en transaction unique |
| X6 | Mise à jour de l'application entre deux tirages (base existante, curseur conservé) | Reprise sans resynchronisation complète ni perte |
| X7 | Avec un futur curseur `xid8` : transition `lastPulledAt` → `cursor` | Aucune perte (scénario S2-I9 côté appareil) |
| X8 | Horloge du téléphone fausse de ± 1 jour | Sans effet : le curseur vient du serveur, jamais de l'horloge locale (à confirmer sur appareil) |

### 15.6 Prérequis à vérifier sur l'environnement cible avant toute implémentation S2

1. Version PostgreSQL ≥ 13 : **vérifié, 17.11**.
2. Taille de `messages` : **vérifiée**, 48 Ko au total, environ 16 lignes (statistique, table jamais analysée). Le comptage exact n'a pas été autorisé.
3. Rôle utilisé par Prisma : droit `ALTER TABLE` sur `messages`, création d'index `CONCURRENTLY` hors bloc de transaction, via `DIRECT_URL`. À vérifier.
4. `lock_timeout` et `statement_timeout` acceptés par la connexion de migration. À vérifier.
5. Transactions longues habituelles (`pg_stat_activity`, `age(backend_xid)`) : à mesurer, car elles retardent la borne.
6. `idle_in_transaction_session_timeout` en place. À vérifier.
7. Synchronisation NTP des instances, et écart toléré (§15.2). À vérifier.
8. Comportement de Prisma migrate avec `CREATE INDEX CONCURRENTLY`. À vérifier sur le banc.
9. Version Mobile minimale publiée, et part des anciens clients encore actifs : ils restent exposés au défaut.
10. Procédure de « génération de synchronisation » après une restauration (§11) : à écrire et approuver.
