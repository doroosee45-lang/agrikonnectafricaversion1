import { describe, expect, it } from 'vitest';
import type { ErrorEvent } from '@sentry/react';

import { MASQUE, initialiserSentry, masquerUrl, nettoyerEvenement, nettoyerFilAriane } from '../src/lib/sentry';

describe('Sentry Web — confidentialité', () => {
  it('sans VITE_SENTRY_DSN, Sentry n’est pas initialisé', () => {
    expect(initialiserSentry()).toBe(false);
  });

  it('masque les jetons dans les URL (query et fragment)', () => {
    expect(masquerUrl('https://app/auth/reset?token=abc&lang=fr')).toBe(`https://app/auth/reset?token=${MASQUE}&lang=fr`);
    expect(masquerUrl('https://app/#access_token=xyz&type=recovery')).toBe(`https://app/#access_token=${MASQUE}&type=recovery`);
  });

  it('masque en-têtes, corps sensibles et réduit l’utilisateur à son identifiant', () => {
    const e = nettoyerEvenement({
      type: undefined,
      request: {
        url: 'https://app/x?token=t',
        headers: { Authorization: 'Bearer secret', 'x-mfa-proof': 'p', Accept: 'application/json' },
        data: { password: 'MotDePasse', nom: 'Ferme' },
      },
      user: { id: 'u-1', email: 'awa@example.test', ip_address: '1.2.3.4' },
    } as ErrorEvent);
    expect(e.request?.headers?.Authorization).toBe(MASQUE);
    expect(e.request?.headers?.['x-mfa-proof']).toBe(MASQUE);
    expect(e.request?.headers?.Accept).toBe('application/json');
    expect((e.request?.data as Record<string, unknown>).password).toBe(MASQUE);
    expect((e.request?.data as Record<string, unknown>).nom).toBe('Ferme');
    expect(e.request?.url).toBe(`https://app/x?token=${MASQUE}`);
    expect(e.user).toEqual({ id: 'u-1' });
  });

  it('nettoie les fils d’Ariane de navigation et de requêtes', () => {
    const f = nettoyerFilAriane({ category: 'navigation', data: { from: '/a?token=1', to: '/b?code=2&p=3' } });
    expect(f.data).toEqual({ from: `/a?token=${MASQUE}`, to: `/b?code=${MASQUE}&p=3` });
  });
});
