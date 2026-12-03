import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import About from '@/pages/public/About';
import { FEUILLE_DE_ROUTE, ROLES_ATTRIBUES_V1, versionsAPropos } from '@/lib/contenu-public';

vi.mock('@/services/endpoints', () => ({
  publicApi: {
    farms: vi.fn(() => Promise.resolve({ data: [], meta: { total: 0 } })),
    map: vi.fn(() => Promise.resolve({ data: { type: 'FeatureCollection', features: [], meta: { count: 0 } } })),
    soilStats: vi.fn(() => Promise.resolve({ data: { rows: [] } })),
  },
}));

/**
 * Audit WM-M7 — la page À propos présente la feuille de route V1 → V10 (source
 * unique contenu-public.ts, partagée avec le Mobile) : V1 seule en service,
 * V2 → V10 prévues ; rôles attribués en V1 limités à ADMIN et MODERATOR.
 */
describe('WM-M7 — À propos : 10 versions, V1 seule en service', () => {
  it('versionsAPropos expose les 10 versions de la feuille de route, dans l’ordre', () => {
    for (const locale of ['fr', 'en'] as const) {
      const versions = versionsAPropos(locale);
      expect(versions).toHaveLength(10);
      expect(versions.map((v) => v.tag)).toEqual(['V1', 'V2', 'V3', 'V4', 'V5', 'V6', 'V7', 'V8', 'V9', 'V10']);
      expect(versions.filter((v) => v.disponible).map((v) => v.tag)).toEqual(['V1']);
      for (const v of versions) {
        expect(v.name.length).toBeGreaterThan(0);
        expect(v.body.length).toBeGreaterThan(0);
      }
    }
    expect(FEUILLE_DE_ROUTE).toHaveLength(10);
  });

  it('les rôles attribués en V1 sont exactement ADMIN et MODERATOR', () => {
    expect([...ROLES_ATTRIBUES_V1]).toEqual(['ADMIN', 'MODERATOR']);
  });

  it('la page rend 10 versions (1 en service, 9 prévues) et les seuls rôles V1', () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { container } = render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <About />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const versions = container.querySelectorAll('.about-release');
    expect(versions).toHaveLength(10);
    expect(container.querySelectorAll('.about-release[data-disponible="oui"]')).toHaveLength(1);
    expect(container.querySelectorAll('.about-release[data-disponible="non"]')).toHaveLength(9);
    expect(within(versions[0] as HTMLElement).getByText('V1')).toBeInTheDocument();
    expect(within(versions[9] as HTMLElement).getByText('V10')).toBeInTheDocument();

    const roles = [...container.querySelectorAll('.about-chips span')].map((el) => el.textContent);
    expect(roles).toEqual(['ADMIN', 'MODERATOR']);
    // Plus aucun rôle hors V1 (anciennes puces : AGRONOMIST, INVESTOR…).
    expect(screen.queryByText('INVESTOR')).toBeNull();
  });
});
