import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';

import { Card, ErrorState, LoadingState, Section, Text } from '@/components/ui';
import { CarteActualite } from '@/components/public/CarteActualite';
import { publicApi } from '@/services/endpoints';
import { queryKeys } from '@/services/query';
import { COLORS } from '@/theme';
import { useI18n } from '@/i18n';

/** Nombre strict d'actualités sur l'accueil : les plus récentes ; les autres restent sur `/public/blog`. */
export const ACTUALITES_ACCUEIL = 3;

/**
 * Section Actualités de l'accueil — les 3 articles publiés les plus récents
 * (l'API trie par `publishedAt` décroissant et masque les articles non publiés
 * ou datés dans le futur) : un nouvel article prend la 1re place, le plus
 * ancien des trois quitte l'accueil et reste consultable sur `/public/blog`.
 */
export function BlogNewsSection() {
  const { t } = useI18n();
  const posts = useQuery({
    queryKey: queryKeys.public.blogPosts({ limit: ACTUALITES_ACCUEIL }),
    queryFn: () => publicApi.blogPosts({ limit: ACTUALITES_ACCUEIL }).then((result) => result.data ?? []),
    staleTime: 60_000,
  });
  return (
    <Section dense>
      <div style={{ textAlign: 'center', marginBottom: 20 }}>
        <Text preset="overline" color={COLORS.forestGreen} style={{ marginBottom: 12 }}>{t('ui.ressources')}</Text>
        <Text preset="h2" style={{ marginBottom: 12 }}>{t('ui.actualitesEtConseilsAgricoles')}</Text>
        <Text preset="bodyMd" color={COLORS.slateGray} style={{ maxWidth: 600, margin: '0 auto' }}>{t('ui.retrouvezLesArticlesAgricolesPubliesPar')}</Text>
      </div>
      {posts.isLoading ? <LoadingState count={3} height={180} /> : null}
      {posts.isError ? <ErrorState error={posts.error} onRetry={() => void posts.refetch()} showRequestId /> : null}
      {!posts.isLoading && !posts.isError && (posts.data?.length ?? 0) === 0 ? (
        <Card tone="white"><Text preset="bodyMd" color={COLORS.slateGray}>{t('ui.aucunArticlePubliePourLeMoment_2b942')}</Text></Card>
      ) : null}
      {posts.data && posts.data.length > 0 ? (
        <div className="home-card-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 20 }}>
          {posts.data.slice(0, ACTUALITES_ACCUEIL).map((post) => <CarteActualite key={post.id} article={post} />)}
        </div>
      ) : null}
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: 20 }}>
        <Link className="service-open-button" to="/public/blog">{t('ui.actuVoirToutesLesActualites')}</Link>
      </div>
    </Section>
  );
}
