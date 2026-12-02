/**
 * Banc Sentry SANS RÉSEAU : vrai SDK, MÊMES options que la production
 * (`sentryOptions.js`, intégrations par défaut comprises), vraie application
 * Express câblée comme `src/app.js` ; seul le transport est factice : il
 * capture les envois au lieu de les émettre. Bilan JSON sur la dernière ligne.
 *
 * Sentry est initialisé AVANT l'import d'Express, comme dans `src/server.js`.
 */
import * as Sentry from '@sentry/node';

import { optionsSentry } from '../../src/shared/observability/sentryOptions.js';

const envois = [];
Sentry.init({
  ...optionsSentry({ dsn: 'https://0123456789abcdef0123456789abcdef@o0.ingest.sentry.io/1', environment: 'test' }),
  transport: () => ({
    send: async (enveloppe) => {
      envois.push(enveloppe);
      return {};
    },
    flush: async () => true,
  }),
});

const express = (await import('express')).default;
const { errorHandler, normaliserErreur } = await import('../../src/shared/http/errorHandler.js');
const { doitSignaler } = await import('../../src/shared/observability/sentryScrub.js');
const { middlewareErreurSentry } = await import('../../src/shared/observability/sentryExpress.js');
const { ApiError } = await import('../../src/shared/errors/ApiError.js');

const app = express();
app.use(express.json());
app.post('/panne', () => { throw new Error('panne serveur imprévue'); });
app.get('/absent', () => { throw ApiError.notFound('Ressource introuvable'); });
app.get('/conflit', () => { throw ApiError.conflict('Doublon'); });
app.get('/limite', () => { throw new ApiError(429, 'Trop de requêtes'); });
// Même câblage que src/app.js.
app.use(middlewareErreurSentry((e) => doitSignaler(e, normaliserErreur)));
app.use(errorHandler);

const serveur = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
const base = `http://127.0.0.1:${serveur.address().port}`;
const entetes = { authorization: 'Bearer jeton-tres-secret', cookie: 'sb=secret', 'x-service-token': 'service-secret', 'content-type': 'application/json' };
const statuts = {};
statuts['/panne'] = (await fetch(`${base}/panne?token=query-secret`, {
  method: 'POST', headers: entetes, body: JSON.stringify({ password: 'MotDePasse-secret', email: 'awa-donnee-perso@example.test', phone: '+243899999991', nom: 'Ferme' }),
})).status;
for (const chemin of ['/absent', '/conflit', '/limite']) statuts[chemin] = (await fetch(base + chemin, { headers: entetes })).status;
await Sentry.flush(2000);
serveur.close();

const evenements = envois
  .flatMap((env) => env[1])
  .filter(([entete]) => entete.type === 'event')
  .map(([, charge]) => charge);
const brut = JSON.stringify(evenements);
const e = evenements[0] ?? {};
console.log(JSON.stringify({
  statuts,
  nbEvenements: evenements.length,
  messages: evenements.map((x) => x.exception?.values?.[0]?.value ?? null),
  authorization: e.request?.headers?.authorization ?? null,
  cookie: e.request?.headers?.cookie ?? null,
  serviceToken: e.request?.headers?.['x-service-token'] ?? null,
  corpsCollecte: e.request?.data !== undefined,
  query: e.request?.query_string ?? null,
  variablesLocales: brut.includes('"vars"'),
  fuite: ['jeton-tres-secret', 'sb=secret', 'service-secret', 'MotDePasse-secret', 'query-secret', 'awa-donnee-perso@example.test', '+243899999991'].filter((s) => brut.includes(s)),
}));
process.exit(0);
