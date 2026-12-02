import { useState } from 'react';
import { Link } from 'react-router-dom';

import { Reveal } from '@/components/ui/Reveal';

/** Visuel de repli AGRIKONNECT AFRICA si l'image est absente ou injoignable. */
export const IMAGE_REPLI_AGRICOLE = new URL('../../assets/hero/champs-manioc.jpg', import.meta.url).href;

export interface CartePhotoProps {
  image?: string | null;
  alt: string;
  titre: string;
  resume?: string | null;
  /** Nombre maximal de lignes du résumé (5 pour les actualités). */
  lignesResume?: number;
  vers: string;
  libelleBouton: string;
  /** Pastille numérotée en haut à gauche, comme sur la page Services. */
  numero?: number;
}

/**
 * Carte photo au style EXACT des cartes de la page Services (`.service-card`) :
 * photo pleine hauteur, voile vert sombre, titre, résumé et bouton terre en
 * surimpression. Partagée par les actualités et les exploitations de l'accueil.
 */
export function CartePhoto({ image, alt, titre, resume, lignesResume = 3, vers, libelleBouton, numero }: CartePhotoProps) {
  const [enErreur, setEnErreur] = useState(false);
  return (
    <Reveal>
      <article className="service-card">
        <div className="service-card-photo">
          <img
            src={!image || enErreur ? IMAGE_REPLI_AGRICOLE : image}
            alt={alt}
            loading="lazy"
            decoding="async"
            onError={() => setEnErreur(true)}
          />
          {numero !== undefined ? <span className="service-card-number">{String(numero).padStart(2, '0')}</span> : null}
          <div className="service-photo-content">
            <h3 className="service-photo-title">{titre}</h3>
            {resume ? (
              <p
                className="service-photo-summary"
                style={{ display: '-webkit-box', WebkitLineClamp: lignesResume, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}
              >
                {resume}
              </p>
            ) : null}
            <Link className="service-open-button" to={vers}>
              {libelleBouton}{' '}<span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
      </article>
    </Reveal>
  );
}
