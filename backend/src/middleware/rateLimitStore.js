/**
 * Audit M-11 — magasin de compteurs PARTAGÉ pour `express-rate-limit`.
 *
 * Le magasin mémoire par défaut est remis à zéro à chaque redémarrage ou
 * déploiement, et chaque instance Render a le sien : un plafond de 10 essais
 * devient 10 × N instances, et un redéploiement efface les compteurs
 * anti-bruteforce. Ici, les compteurs vivent dans PostgreSQL (table
 * `rate_limit_hits`, RLS activée, aucun accès anon/authenticated) : une seule
 * requête atomique (`INSERT … ON CONFLICT … RETURNING`) par appel limité.
 *
 * Réservé aux limiteurs SENSIBLES (authentification, contact, import) : le
 * limiteur global reste en mémoire pour ne pas ajouter un aller-retour SQL à
 * chaque requête de l'API.
 *
 * Panne de la base : `passOnStoreError` laisse passer la requête (journalisée
 * par express-rate-limit) plutôt que de bloquer toute connexion.
 */
import { prisma } from '../config/prisma.js';

/** Purge des compteurs expirés : environ une fois tous les 500 incréments. */
const PROBABILITE_PURGE = 1 / 500;

export class PostgresRateLimitStore {
  /** @param {string} prefixe espace de noms du limiteur (deux limiteurs ne partagent jamais un compteur) */
  constructor(prefixe, db = prisma) {
    this.prefix = `${prefixe}:`;
    this.db = db;
    this.localKeys = false;
    this.windowMs = 60_000;
  }

  init(options) {
    this.windowMs = options.windowMs;
  }

  cle(key) {
    return `${this.prefix}${key}`;
  }

  async increment(key) {
    const [ligne] = await this.db.$queryRaw`
      INSERT INTO rate_limit_hits (key, hits, reset_at)
      VALUES (${this.cle(key)}, 1, now() + (${this.windowMs} * interval '1 millisecond'))
      ON CONFLICT (key) DO UPDATE SET
        hits = CASE WHEN rate_limit_hits.reset_at <= now() THEN 1 ELSE rate_limit_hits.hits + 1 END,
        reset_at = CASE WHEN rate_limit_hits.reset_at <= now() THEN EXCLUDED.reset_at ELSE rate_limit_hits.reset_at END
      RETURNING hits, reset_at`;
    if (Math.random() < PROBABILITE_PURGE) {
      this.db.$executeRaw`DELETE FROM rate_limit_hits WHERE reset_at < now() - interval '1 hour'`.catch(() => {});
    }
    return { totalHits: Number(ligne.hits), resetTime: new Date(ligne.reset_at) };
  }

  async get(key) {
    const [ligne] = await this.db.$queryRaw`
      SELECT hits, reset_at FROM rate_limit_hits WHERE key = ${this.cle(key)} AND reset_at > now()`;
    return ligne ? { totalHits: Number(ligne.hits), resetTime: new Date(ligne.reset_at) } : undefined;
  }

  async decrement(key) {
    await this.db.$executeRaw`
      UPDATE rate_limit_hits SET hits = GREATEST(hits - 1, 0) WHERE key = ${this.cle(key)}`;
  }

  async resetKey(key) {
    await this.db.$executeRaw`DELETE FROM rate_limit_hits WHERE key = ${this.cle(key)}`;
  }
}
