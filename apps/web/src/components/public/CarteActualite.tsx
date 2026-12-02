import { CartePhoto } from '@/components/public/CartePhoto';
import type { BlogPostSummary } from '@/services/types';
import { useI18n } from '@/i18n';

/**
 * Carte d'actualité — IDENTIQUE sur l'accueil et sur `/public/blog` (et sur le
 * Mobile), au style des cartes de la page Services : photo de couverture (repli
 * automatique), titre, extrait limité à 5 lignes, bouton « Lire l'actualité ».
 */
export function CarteActualite({ article }: { article: BlogPostSummary }) {
  const { t } = useI18n();
  return (
    <CartePhoto
      image={article.imageUrl}
      alt={article.title}
      titre={article.title}
      resume={article.summary}
      lignesResume={5}
      vers={`/public/blog/${encodeURIComponent(article.slug)}`}
      libelleBouton={t('ui.actuLireLActualite')}
    />
  );
}
