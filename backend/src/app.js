/**
 * Exigences CDC couvertes : SEC-06, SEC-07, SEC-08.
 *
 * Chaque identifiant renvoie à la règle appliquée dans ce fichier ; la preuve
 * exécutable correspondante est référencée dans `tests/` (voir docs/TRACEABILITY.md).
 */
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { env } from './config/env.js';
import { isOriginAllowed } from './config/cors.js';
import routes from './routes/index.js';
import { settingsEffects } from './middleware/settingsEffects.js';

/**
 * Contrat OpenAPI généré (scripts/generate-openapi.mjs).
 * Lu une seule fois au démarrage : aucune I/O par requête.
 */
const openapiSpec = JSON.parse(
  readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'docs/openapi.json'), 'utf8'),
);
import { requestId } from './shared/http/requestId.js';
import { globalLimiter } from './middleware/rateLimit.js';
import { rejectOperators } from './middleware/validate.js';
import { notFound } from './shared/http/notFound.js';
import * as Sentry from '@sentry/node';
import { errorHandler, normaliserErreur } from './shared/http/errorHandler.js';
import { doitSignaler } from './shared/observability/sentryScrub.js';
import { middlewareErreurSentry } from './shared/observability/sentryExpress.js';
import { ApiError } from './shared/errors/ApiError.js';
import { localeMiddleware } from './shared/i18n/index.js';

export const createApp = () => {
  const app = express();

  // Derrière un proxy (Render, Railway, Fly…) pour un rate-limit fiable.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // ─── Sécurité & parsing (SEC-01) ────────────────────────────
  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        // Sans Origin (Postman, server-to-server), liste CORS_ORIGIN, ou — en
        // développement seulement — origine locale sur n'importe quel port.
        if (isOriginAllowed(origin)) {
          return callback(null, true);
        }
        // F-11 : un refus CORS est un 403, pas une erreur serveur (500).
        return callback(ApiError.forbidden(`Origine non autorisée par CORS : ${origin}`));
      },
      credentials: true,
      exposedHeaders: ['X-Request-Id'],
    }),
  );
  /*
   * Identifiant de corrélation posé **avant** les parseurs : sans cela, un corps
   * refusé par la limite de taille repart sans `X-Request-Id`, et l'utilisateur
   * ne peut rien communiquer au support.
   */
  app.use(requestId);

  /*
   * I18N-01 — langue de la requête (Accept-Language → fr | en, repli fr).
   * Posée avant les parseurs et les routes : les erreurs de corps, de
   * validation et les messages de succès sont rendus dans cette langue.
   */
  app.use(localeMiddleware);

  // WA-01 — le corps brut est requis pour vérifier la signature des webhooks.
  const jsonGlobal = express.json({
    limit: '1mb',
    verify: (req, _res, buf) => {
      if (buf?.length) req.rawBody = buf;
    },
  });

  /*
   * D13-M6 (arbitrage du 2026-12-02) : les parseurs dédiés au dépôt géospatial
   * (`/geospatial/imports`, 100 Mo) sont retirés — ce module (Bloc 2) n'est pas
   * monté dans la V1. Toutes les routes passent par le parseur JSON global (1 Mo).
   */

  /*
   * Webhook LiveKit : corps BRUT indispensable à la vérification officielle
   * (empreinte SHA-256 du corps signée dans l'en-tête `Authorization`). LiveKit
   * envoie `application/webhook+json`, ignoré par `express.json` : ce chemin a
   * donc son propre parseur brut, plafonné, AVANT le parseur JSON global.
   */
  const CHEMIN_WEBHOOK_LIVEKIT = `${env.apiPrefix}/webhooks/livekit`;
  const corpsBrutLiveKit = express.raw({ type: () => true, limit: '64kb' });

  app.use((req, res, next) => {
    if (req.method === 'POST' && req.path === CHEMIN_WEBHOOK_LIVEKIT) {
      return corpsBrutLiveKit(req, res, (erreur) => {
        if (erreur) return next(erreur);
        if (Buffer.isBuffer(req.body)) req.rawBody = req.body;
        req.body = {};
        return next();
      });
    }
    return jsonGlobal(req, res, next);
  });
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(rejectOperators);
  app.use(morgan(env.isProd ? 'combined' : 'dev'));

  // ─── Limitation de débit ────────────────────────────────────
  app.use(env.apiPrefix, globalLimiter);

  // ─── Documentation de l'API ─────────────────────────────────
  // Contrat OpenAPI 3.0.3 généré depuis le code (scripts/generate-openapi.mjs).
  app.get(`${env.apiPrefix}/docs`, (_req, res) => {
    res.json({
      success: true,
      data: {
        // D13-M6 (arbitrage du 2026-12-02) : métadonnées alignées sur la V1 réellement montée.
        openapi: '3.0.3',
        version: '1.0.0-V1',
        specUrl: `${env.apiPrefix}/docs/openapi.json`,
        scope: 'V1 FONDATION',
        publicRoutes: [
          '/public/map',
          '/public/farms',
          '/public/farms/:slug',
          '/public/farms/:slug/qr.:format',
          '/public/farms/:slug/contact',
          '/public/contact',
          '/public/organizations/:slug',
          '/public/soil-stats',
          '/public/blog-posts',
          '/public/blog-posts/:slug',
          '/crops',
          '/countries',
        ],
        authHeader: 'Authorization: Bearer <token Supabase>',
        tenantHeader: 'X-Organization-Id (optionnel : organisation active)',
        idempotencyHeader: 'Idempotency-Key (créations : exploitations, parcelles, historique cultural, récoltes)',
      },
    });
  });

  app.get(`${env.apiPrefix}/docs/openapi.json`, (_req, res) => {
    res.json(openapiSpec);
  });

  // ─── Racine ─────────────────────────────────────────────────
  app.get('/', (_req, res) => {
    res.json({
      success: true,
      data: {
        name: 'AGRIKONNECT AFRICA API',
        version: '1.0.0-V1',
        scope: 'V1 FONDATION',
        docs: `${env.apiPrefix}/docs`,
        health: `${env.apiPrefix}/health`,
      },
    });
  });

  app.use(env.apiPrefix, settingsEffects);
  app.use(env.apiPrefix, routes);

  // ─── 404 & erreurs ──────────────────────────────────────────
  app.use(notFound);
  /*
   * Supervision (Sentry), juste avant notre gestionnaire d'erreurs : seulement
   * si Sentry est initialisé (`src/instrument.js`, `SENTRY_DSN`), et seulement
   * pour les erreurs que l'API renvoie en 5xx — jamais 400, 401, 403, 404, 409,
   * 422 ni 429. Même classification que la réponse HTTP (`normaliserErreur`).
   */
  if (Sentry.isInitialized()) {
    app.use(middlewareErreurSentry((erreur) => doitSignaler(erreur, normaliserErreur)));
  }
  app.use(errorHandler);

  return app;
};
