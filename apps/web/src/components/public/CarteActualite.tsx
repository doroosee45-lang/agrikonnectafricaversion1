import { useState } from 'react';
import { Link } from 'react-router-dom';

import { Card, Text } from '@/components/ui';
import type { BlogPostSummary } from '@/services/types';
import { COLORS } from '@/theme';
import { useI18n } from '@/i18n';

/** Visuel de repli AGRIKONNECT AFRICA si l'image de couverture est absente ou injoignable. */
export const IMAGE_REPLI_ACTUALITE = new URL('../../assets/hero/champs-manioc.jpg', import.meta.url).href;

/** Image d'actualité avec repli automatique. */
export function ImageActualite({ src, alt, hauteur }: { src?: string | null; alt: string; hauteur: number | string }) {
  const [enErreur, setEnErreur] = useState(false);
  return (
    <img
      src={!src || enErreur ? IMAGE_REPLI_ACTUALITE : src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setEnErreur(true)}
      style={{ display: 'block', width: '100%', height: hauteur, objectFit: 'cover' }}
    />
  );
}

/**
 * Carte d'actualité — IDENTIQUE sur l'accueil et sur `/public/blog` (et sur le
 * Mobile) : image de couverture (ratio uniforme), titre, extrait limité à
 * 5 lignes, bouton « Lire l'actualité » vers la page de lecture dédiée.
 */
export function CarteActualite({ article }: { article: BlogPostSummary }) {
  const { t } = useI18n();
  return (
    <Card tone="white" hover style={{ height: '100%', padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      <div style={{ aspectRatio: '16 / 9', overflow: 'hidden' }}>
        <ImageActualite src={article.imageUrl} alt={article.title} hauteur="100%" />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 18, flex: 1 }}>
        <Text preset="h4" color={COLORS.textPrimary}>{article.title}</Text>
        <p
          className="actualite-extrait"
          style={{
            margin: 0,
            flex: 1,
            color: COLORS.slateGray,
            lineHeight: 1.6,
            display: '-webkit-box',
            WebkitLineClamp: 5,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {article.summary}
        </p>
        <Link className="service-open-button" style={{ alignSelf: 'flex-start' }} to={`/public/blog/${encodeURIComponent(article.slug)}`}>
          {t('ui.actuLireLActualite')}
        </Link>
      </div>
    </Card>
  );
}
