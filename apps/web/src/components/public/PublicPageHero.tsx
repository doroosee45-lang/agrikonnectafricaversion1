import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { TERRE, VERT } from '@/theme/agrikonnect';

/**
 * Bandeau (Hero) COMPACT des pages publiques — charte AGRIKONNECT AFRICA
 * (vert forêt, accent terre). Utilisé entre la barre de navigation publique
 * et le contenu ; le pied de page public est rendu par `AppLayout`.
 */
export interface PublicPageHeroProps {
  /** Sur-titre (rubrique, date…). */
  surtitre?: ReactNode;
  titre: string;
  sousTitre?: string;
  /** Bouton de retour, toujours visible en tête du bandeau. */
  retour?: { libelle: string; vers: string };
}

export function PublicPageHero({ surtitre, titre, sousTitre, retour }: PublicPageHeroProps) {
  return (
    <header
      className="public-page-hero"
      style={{
        background: `linear-gradient(135deg, ${VERT[900]} 0%, ${VERT[800]} 60%, ${VERT[700]} 100%)`,
        color: '#ffffff',
        padding: 'clamp(24px, 4vw, 40px) clamp(16px, 4vw, 24px)',
      }}
    >
      <div style={{ maxWidth: 1200, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {retour ? (
          <Link
            to={retour.vers}
            style={{
              alignSelf: 'flex-start',
              color: '#ffffff',
              border: '1px solid rgba(255,255,255,.45)',
              borderRadius: 999,
              padding: '6px 14px',
              fontSize: 14,
              fontWeight: 600,
              textDecoration: 'none',
            }}
          >
            {retour.libelle}
          </Link>
        ) : null}
        {surtitre ? (
          <span style={{ color: TERRE[300], fontSize: 12, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase' }}>
            {surtitre}
          </span>
        ) : null}
        <h1 style={{ margin: 0, fontSize: 'clamp(26px, 3.4vw, 40px)', lineHeight: 1.15, color: '#ffffff' }}>{titre}</h1>
        {sousTitre ? (
          <p style={{ margin: 0, maxWidth: 760, color: 'rgba(255,255,255,.85)', fontSize: 16, lineHeight: 1.6 }}>{sousTitre}</p>
        ) : null}
      </div>
    </header>
  );
}
