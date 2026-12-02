import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';

import { Card, EmptyState, ErrorState, LoadingState, Section, Text } from '@/components/ui';
import { IMAGE_REPLI_AGRICOLE } from '@/components/public/CartePhoto';
import { HeroCarousel } from '@/components/hero/HeroCarousel';
import { publicApi } from '@/services/endpoints';
import { queryKeys } from '@/services/query';
import { COLORS } from '@/theme';
import { useI18n } from '@/i18n';
import { bcpLocale } from '@/lib/format';

const estIntrouvable = (error: unknown) =>
  typeof error === 'object' && error !== null && 'status' in error && (error as { status?: number }).status === 404;

/**
 * Page 2 — Lire l'actualité (`/public/blog/:slug`) : Hero officiel (rubrique,
 * date, titre, retour aux actualités), image grand format, métadonnées,
 * texte intégral, retour en fin d'article ; pied de page public (AppLayout).
 * Le modèle d'article n'a pas de champ « catégorie » : la rubrique affichée
 * est « Actualité ».
 */
export default function PublicBlogPostPage() {
  const { t } = useI18n();
  const { slug = '' } = useParams();
  const post = useQuery({
    queryKey: queryKeys.public.blogPost(slug),
    queryFn: () => publicApi.blogPost(slug).then((result) => result.data),
    enabled: Boolean(slug),
    staleTime: 60_000,
  });
  const date = post.data?.publishedAt
    ? new Intl.DateTimeFormat(bcpLocale(), { dateStyle: 'long' }).format(new Date(post.data.publishedAt))
    : null;
  const retour = { libelle: t('ui.actuRetourAuxActualites'), vers: '/public/blog' };

  return (
    <div className="public-home">
      {/* Hero officiel des pages publiques : photo de l'article + voile vert forêt + « Retour aux actualités ». */}
      <HeroCarousel
        className="home-hero"
        height={440}
        intervalMs={0}
        surtitre={date ? `${t('ui.actuRubrique')} · ${date}` : t('ui.actuRubrique')}
        slides={[{
          image: post.data?.imageUrl || IMAGE_REPLI_AGRICOLE,
          titre: post.data?.title ?? (post.isError && estIntrouvable(post.error) ? t('ui.actuIntrouvable') : t('ui.actuHeroTitre')),
          sousTitre: post.data?.authorName ?? '',
          ctaHref: retour.vers,
          ctaLabel: retour.libelle,
        }]}
      />
      <Section dense contentStyle={{ maxWidth: 880 }}>
        {post.isLoading ? <LoadingState count={2} height={180} /> : null}
        {post.isError && estIntrouvable(post.error) ? (
          <EmptyState title={t('ui.actuIntrouvable')} description={t('ui.actuIntrouvableDetail')} />
        ) : null}
        {post.isError && !estIntrouvable(post.error) ? (
          <ErrorState error={post.error} onRetry={() => void post.refetch()} showRequestId />
        ) : null}
        {post.data ? (
          <article>
            <Card tone="white" style={{ padding: 0, overflow: 'hidden', marginBottom: 20 }}>
              <div style={{ aspectRatio: '16 / 9', maxHeight: 520, overflow: 'hidden' }}>
                <img
                  src={post.data.imageUrl || IMAGE_REPLI_AGRICOLE}
                  alt={post.data.title}
                  decoding="async"
                  onError={(event) => {
                    if (event.currentTarget.src !== IMAGE_REPLI_AGRICOLE) event.currentTarget.src = IMAGE_REPLI_AGRICOLE;
                  }}
                  style={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover' }}
                />
              </div>
            </Card>
            <p style={{ color: COLORS.slateGray, margin: '0 0 16px', lineHeight: 1.7 }}>
              {t('ui.par')}{' '}<strong>{post.data.authorName}</strong>
              {post.data.publishedAt && date ? (
                <> · {t('ui.actuPublieeLe')} <time dateTime={post.data.publishedAt}>{date}</time></>
              ) : null}
            </p>
            <Text preset="bodyLg" color={COLORS.textPrimary} style={{ marginBottom: 20, lineHeight: 1.8, fontWeight: 600 }}>
              {post.data.summary}
            </Text>
            <div
              className="public-blog-content"
              style={{ color: COLORS.textPrimary, whiteSpace: 'pre-wrap', lineHeight: 1.9, fontSize: 17, overflowWrap: 'anywhere' }}
            >
              {post.data.content}
            </div>
          </article>
        ) : null}
        <div style={{ marginTop: 28 }}>
          <Link className="service-open-button" to={retour.vers}>{retour.libelle}</Link>
        </div>
      </Section>
    </div>
  );
}
