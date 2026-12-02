import { useQuery } from '@tanstack/react-query';

import { Card, ErrorState, LoadingState, Section, Text } from '@/components/ui';
import { CarteActualite } from '@/components/public/CarteActualite';
import { IMAGE_REPLI_AGRICOLE } from '@/components/public/CartePhoto';
import { HeroCarousel } from '@/components/hero/HeroCarousel';
import { publicApi } from '@/services/endpoints';
import { queryKeys } from '@/services/query';
import type { BlogPostSummary } from '@/services/types';
import { COLORS } from '@/theme';
import { useI18n } from '@/i18n';

const PAGE_SIZE = 20;

/** Toutes les actualités publiées, des plus récentes aux plus anciennes (ordre de l'API). */
async function fetchAllPublishedPosts(): Promise<BlogPostSummary[]> {
  const allPosts: BlogPostSummary[] = [];
  for (let page = 1; ; page += 1) {
    const result = await publicApi.blogPosts({ page, limit: PAGE_SIZE });
    const pagePosts = result.data ?? [];
    allPosts.push(...pagePosts);
    if (pagePosts.length < PAGE_SIZE) return allPosts;
  }
}

/**
 * Page 1 — Toutes les actualités (`/public/blog`) : barre de navigation
 * publique et pied de page (AppLayout), Hero officiel avec retour à l'accueil,
 * grille complète (mêmes cartes que l'accueil, style des cartes Services).
 */
export default function PublicBlogPage() {
  const { t } = useI18n();
  const posts = useQuery({
    queryKey: queryKeys.public.blogPosts({ page: 1, limit: PAGE_SIZE }),
    queryFn: fetchAllPublishedPosts,
    staleTime: 60_000,
  });

  return (
    <div className="public-home">
      {/* Hero officiel des pages publiques (Services, À propos) : photo + voile vert forêt + bouton « Retour ». */}
      <HeroCarousel
        className="home-hero"
        height={440}
        intervalMs={0}
        slides={[{
          image: IMAGE_REPLI_AGRICOLE,
          titre: t('ui.actuHeroTitre'),
          sousTitre: t('ui.actuHeroSousTitre'),
          ctaHref: '/',
          ctaLabel: t('ui.actuRetourALAccueil'),
        }]}
      />
      <Section dense>
        {posts.isLoading ? <LoadingState count={3} height={180} /> : null}
        {posts.isError ? <ErrorState error={posts.error} onRetry={() => void posts.refetch()} showRequestId /> : null}
        {!posts.isLoading && !posts.isError && (posts.data?.length ?? 0) === 0 ? (
          <Card tone="white">
            <Text preset="bodyMd" color={COLORS.slateGray}>{t('ui.aucunArticlePubliePourLeMoment')}</Text>
          </Card>
        ) : null}
        {posts.data && posts.data.length > 0 ? (
          <div className="services-grid">
            {posts.data.map((post) => <CarteActualite key={post.id} article={post} />)}
          </div>
        ) : null}
      </Section>
    </div>
  );
}
