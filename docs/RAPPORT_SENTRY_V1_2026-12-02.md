# AGRIKONNECT AFRICA V1 — Intégration de Sentry (backend, web, mobile)

- **Date :** 2026-12-02
- **Base :** `main` @ `8f068f7`, modifications locales **non commitées** au moment du rapport

## 1. Ce qui est en place

| Couche | Paquet | Activation | Fichiers |
|---|---|---|---|
| Backend | `@sentry/node` 11.22.0 | seulement si `SENTRY_DSN` est renseigné | `src/instrument.js` (premier import de `server.js`), `src/shared/observability/{sentryOptions,sentryExpress,sentryScrub}.js`, `src/app.js`, `src/server.js` |
| Web | `@sentry/react` 11.23.0 | seulement si `VITE_SENTRY_DSN` est renseigné **au build** | `src/lib/sentry.ts`, `src/main.tsx`, `src/components/ErreurApplication.tsx` |
| Mobile | `@sentry/react-native` 8.28.1 (`npx expo install`, aligné sur SDK 58) | seulement si `EXPO_PUBLIC_SENTRY_DSN` est fourni au build | `src/lib/sentry.ts`, `src/app/_layout.tsx` (`Sentry.wrap`), `src/components/ui/AppErrorBoundary.tsx`, `app.json` (plugin), `eas.json` |

**Non installé :** `@sentry/profiling-node`, module natif non garanti sous Node 26 (poste local) et coûteux en CPU sur l'offre gratuite de Render.

## 2. Ce qui est signalé

- **Backend :** uniquement ce que l'API renvoie en **5xx**, plus les exceptions et rejets non gérés. Les erreurs 400, 401, 403, 404, 409, 422 et 429 ne sont **jamais** envoyées. La décision utilise **la même classification** que la réponse HTTP (`normaliserErreur` de `errorHandler.js`) : une erreur Prisma de doublon, renvoyée en 409, n'est pas signalée.
- **Web :** erreurs non interceptées, plus les plantages de rendu (`Sentry.ErrorBoundary` global, écran aux couleurs AGRIKONNECT : vert forêt et tons terre). Traces de performance à 10 % en production. Les en-têtes de traçage ne partent **que** vers l'API AgriKonnect.
- **Mobile :** erreurs JS et natives (plugin), plus les erreurs interceptées par `AppErrorBoundary`.

## 3. Écarts avec la consigne et constats faits pendant l'intégration

1. **`Sentry.setupExpressErrorHandler(app)`, demandé, n'est pas utilisé.** En v11, cette API est **dépréciée** et **ignore** l'option `shouldHandleError` (filtre interne sur `error.status`). Elle est remplacée par un middleware du projet (`sentryExpress.js`), placé au même endroit, juste avant `errorHandler`.
2. **L'intégration Express automatique de la v11 doublait les événements.** Elle capture elle-même les erreurs avec son propre filtre. Elle est remplacée par une instance qui ne capture rien. Preuve : une panne donne **1** événement, pas 2.
3. **`sendDefaultPii` n'existe plus en v11** (backend et web). Les valeurs par défaut de `dataCollection` collectent l'utilisateur, les cookies, les en-têtes, **les corps HTTP** et les paramètres d'URL. La collecte est donc restreinte explicitement : aucun corps (un corps d'inscription contient nom, téléphone et e-mail), ni cookies, ni utilisateur automatique, ni en-têtes de réponse, ni données SQL, ni variables des cadres de pile.
4. **Intégrations retirées côté backend :** `LocalVariables` / `LocalVariablesAsync` (valeur des variables locales jointe aux erreurs) et `Console` (lignes de journal en fils d'Ariane).
5. **Mobile :** le SDK React Native (`@sentry/core` 10.75) n'expose pas `dataCollection`. Les protections sont donc `sendDefaultPii: false`, `attachScreenshot: false`, `attachViewHierarchy: false`, sans enregistrement de session, avec un `beforeSend` qui retire le corps et masque en-têtes et URL.
6. **`eas.json` :** `SENTRY_DISABLE_AUTO_UPLOAD=true` dans les 3 profils. Sans jeton `SENTRY_AUTH_TOKEN`, l'envoi automatique des cartes de sources au build ferait échouer le build EAS. Conséquence : les piles d'appels mobiles restent **minifiées** tant que cet envoi n'est pas configuré.
7. **Correction en passant :** `check:env` signalait 1 écart (`SETTINGS_SECRET_KEY`), **introduit par le commit `0188754`** (lecture devenue indirecte). La clé est désormais déclarée dans le schéma de `env.js` : 0 écart.

## 4. Preuves

| Contrôle | Résultat |
|---|---|
| Banc backend sans réseau : **vrai SDK, options de production**, transport factice (`tests/fixtures/sentryTransportFactice.mjs`) | 500 → **1** événement ; 404, 409, 429 → **0** ; `Authorization` et `x-service-token` masqués ; aucun corps ; `token` de query masqué ; aucune variable locale ; mot de passe, jetons, e-mail et téléphone de test **absents** de l'envoi brut |
| `tests/sentryV1.test.mjs` (dans `test:v1`) | 7/7, dont « sans `SENTRY_DSN`, aucune initialisation » |
| `npm run check` / `check:env` | OK / **0 écart** |
| `npm run test:v1` | unitaires **538/542** (0 échec, 4 ignorés) · bout en bout **13/13** |
| Web `tsc --noEmit` / `vite build` | 0 erreur / OK (47,9 s) |
| Web `vitest`, fichier par fichier | **68/68** (dont `sentry.test.ts` 4/4). Lors d'une première passe, `perimetre-v1` a eu 1 échec, puis 5/5 en relance seule : instabilité sous charge, cause non établie. `roles-navigation` n'avait pas démarré (ressources), puis 37/37 seul. |
| Mobile `tsc --noEmit` | 0 erreur |
| Mobile `node --test tests/*.mts` | **354/354** (dont `sentry-config.test.mts` 6/6) |
| Mobile `expo-doctor` | **20/20** |

**Non vérifié :** l'envoi réel vers Sentry (aucun DSN fourni), et le comportement sur appareil ou dans un navigateur réel.

## 5. Variables à renseigner

| Où | Variable | Valeur |
|---|---|---|
| `backend/.env` (local) et Render, service `agrikonnect-api` | `SENTRY_DSN` | DSN du projet Sentry **Node.js / Express** |
| idem | `SENTRY_ENVIRONMENT` | facultatif ; `render.yaml` pose `production` |
| `apps/web/.env` (local) et Render, service `agrikonnectweb` (**avant le build**) | `VITE_SENTRY_DSN` | DSN du projet Sentry **React** |
| `apps/Mobile/.env` (local) et EAS, environnements `development`, `preview`, `production` | `EXPO_PUBLIC_SENTRY_DSN` | DSN du projet Sentry **React Native** |
| EAS (facultatif, plus tard) | `SENTRY_AUTH_TOKEN` (**secret**) + retrait de `SENTRY_DISABLE_AUTO_UPLOAD` | pour des piles mobiles lisibles |
