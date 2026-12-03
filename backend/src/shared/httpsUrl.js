/**
 * Validateur d'URL publique (audit pré-production M-06).
 *
 * `z.string().url()` (Zod 3) accepte tout schéma qu'analyse `new URL` :
 * `javascript:alert(1)`, `data:text/html,…`, `file:…`. Ces valeurs, stockées
 * puis rendues en lien ou en image par un client (Web, Mobile, Blocs 2/3),
 * deviennent une XSS stockée. Seul `https:` est accepté, avec un hôte réel et
 * sans identifiants intégrés (`https://user:pass@…`).
 */
import { z } from 'zod';

export const MESSAGE_HTTPS_URL = 'Adresse https:// attendue';

/** Vrai si `valeur` est une URL `https:` exploitable (pur, testé). */
export const estHttpsUrl = (valeur) => {
  if (typeof valeur !== 'string') return false;
  try {
    const url = new URL(valeur);
    return url.protocol === 'https:' && Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
};

/** Chaîne `https://…` bornée (2 048 caractères par défaut). */
export const httpsUrl = (max = 2048) =>
  z.string().trim().max(max).refine(estHttpsUrl, MESSAGE_HTTPS_URL);
