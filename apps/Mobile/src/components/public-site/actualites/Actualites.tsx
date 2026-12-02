import { useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import type { ImageStyle, StyleProp } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';

import { PageHeader, PublicShell } from '@/components/public-site/PublicShell';
import { Button, Card, EmptyState, ErrorState, LoadingState, Section, Text } from '@/components/ui';
import { publicApi } from '@/services/api/endpoints';
import { queryKeys } from '@/services/query';
import type { BlogPostSummary } from '@/services/api/types';
import { COLORS } from '@/theme/colors';
import { ENCRE } from '@/theme/agrikonnect';
import { SPACING } from '@/theme/space';
import { formatDate } from '@/lib/format';
import { useI18n } from '@/i18n';

/** Visuel de repli AGRIKONNECT AFRICA (même image que le Web). */
const IMAGE_REPLI_ACTUALITE = require('../../../../assets/hero/champs-manioc.jpg');

/** Nombre strict d'actualités sur l'accueil (parité Web : ACTUALITES_ACCUEIL). */
export const ACTUALITES_ACCUEIL = 3;
const PAGE_SIZE = 20;

/** Base des routes d'actualités : `/actualites` ou le miroir `/public-site/actualites`. */
export type BaseActualites = '/actualites' | '/public-site/actualites';

const estIntrouvable = (error: unknown) =>
  typeof error === 'object' && error !== null && 'status' in error && (error as { status?: number }).status === 404;

function useColonnes(): number {
  const { width } = useWindowDimensions();
  return width >= 1000 ? 3 : width >= 640 ? 2 : 1;
}

/** Image d'actualité avec repli automatique (absente ou injoignable). */
export function ImageActualite({ uri, alt, style }: { uri?: string | null; alt: string; style: StyleProp<ImageStyle> }) {
  const [enErreur, setEnErreur] = useState(false);
  return (
    <Image
      source={!uri || enErreur ? IMAGE_REPLI_ACTUALITE : { uri }}
      contentFit="cover"
      style={style}
      accessibilityLabel={alt}
      transition={200}
      onError={() => setEnErreur(true)}
    />
  );
}

/**
 * Carte d'actualité — identique sur l'accueil et sur la liste (parité Web
 * `CarteActualite`) : image 16/9, titre, extrait limité à 5 lignes, bouton
 * « Lire l'actualité » vers la page de lecture dédiée.
 */
export function CarteActualite({ article, base = '/actualites' }: { article: BlogPostSummary; base?: BaseActualites }) {
  const { t } = useI18n();
  return (
    <Card tone="white" style={styles.card}>
      <ImageActualite uri={article.imageUrl} alt={article.title} style={styles.cardImage} />
      <View style={styles.cardBody}>
        <Text preset="h3" color={ENCRE[900]}>{article.title}</Text>
        <Text preset="bodySm" color={COLORS.slateGray} numberOfLines={5} style={styles.cardText}>{article.summary}</Text>
        <Button
          label={t('ui.actuLireLActualite')}
          variant="outline"
          size="sm"
          style={styles.cardButton}
          onPress={() => router.push(`${base}/${encodeURIComponent(article.slug)}` as never)}
        />
      </View>
    </Card>
  );
}

/** Grille responsive de cartes (1, 2 ou 3 colonnes). */
export function GrilleActualites({ articles, base }: { articles: BlogPostSummary[]; base?: BaseActualites }) {
  const colonnes = useColonnes();
  return (
    <View style={styles.grid}>
      {articles.map((article) => (
        <View key={article.id} style={[styles.cell, { width: `${100 / colonnes}%` }]}>
          <CarteActualite article={article} base={base} />
        </View>
      ))}
    </View>
  );
}

/**
 * Section Actualités de l'accueil — les 3 articles publiés les plus récents
 * (tri `publishedAt` décroissant par l'API) + « Voir toutes les actualités ».
 */
export function SectionActualitesAccueil({ base = '/actualites' }: { base?: BaseActualites }) {
  const { t } = useI18n();
  const posts = useQuery({
    queryKey: queryKeys.public.blogPosts({ limit: ACTUALITES_ACCUEIL }),
    queryFn: () => publicApi.blogPosts({ limit: ACTUALITES_ACCUEIL }).then((result) => result.data ?? []),
    staleTime: 60_000,
  });
  return (
    <Section
      compact
      centered
      eyebrow={t('ui.ressources')}
      title={t('ui.actualitesEtConseilsAgricoles')}
      subtitle={t('ui.retrouvezLesArticlesAgricolesPubliesPar')}
    >
      {posts.isLoading ? <LoadingState count={3} height={180} /> : null}
      {posts.isError ? <ErrorState error={posts.error} onRetry={() => void posts.refetch()} /> : null}
      {!posts.isLoading && !posts.isError && (posts.data?.length ?? 0) === 0 ? (
        <Card tone="white"><Text preset="bodySm" color={COLORS.slateGray}>{t('ui.aucunArticlePubliePourLeMoment')}</Text></Card>
      ) : null}
      {posts.data && posts.data.length > 0 ? (
        <GrilleActualites articles={posts.data.slice(0, ACTUALITES_ACCUEIL)} base={base} />
      ) : null}
      <View style={styles.centre}>
        <Button label={t('ui.actuVoirToutesLesActualites')} variant="primary" size="sm" onPress={() => router.push(base as never)} />
      </View>
    </Section>
  );
}

/** Toutes les actualités publiées, des plus récentes aux plus anciennes (ordre de l'API). */
async function toutesLesActualites(): Promise<BlogPostSummary[]> {
  const tout: BlogPostSummary[] = [];
  for (let page = 1; ; page += 1) {
    const result = await publicApi.blogPosts({ page, limit: PAGE_SIZE });
    const lot = result.data ?? [];
    tout.push(...lot);
    if (lot.length < PAGE_SIZE) return tout;
  }
}

/** Page 1 — Toutes les actualités (parité Web `/public/blog`) : Hero compact + retour accueil, grille, pied de page. */
export function PageListeActualites({ base = '/actualites', accueil = '/accueil' }: { base?: BaseActualites; accueil?: string }) {
  const { t } = useI18n();
  const posts = useQuery({
    queryKey: queryKeys.public.blogPosts({ page: 1, limit: PAGE_SIZE }),
    queryFn: toutesLesActualites,
    staleTime: 60_000,
  });
  return (
    <PublicShell active="actualites">
      <PageHeader compact eyebrow={t('common.appName')} title={t('ui.actuHeroTitre')} subtitle={t('ui.actuHeroSousTitre')}>
        <RetourHero libelle={t('ui.actuRetourALAccueil')} vers={accueil} />
      </PageHeader>
      <Section compact background={COLORS.naturalWhite} bare contentStyle={styles.section}>
        {posts.isLoading ? <LoadingState count={3} height={180} /> : null}
        {posts.isError ? <ErrorState error={posts.error} onRetry={() => void posts.refetch()} /> : null}
        {!posts.isLoading && !posts.isError && (posts.data?.length ?? 0) === 0 ? (
          <Card tone="white"><Text preset="bodySm" color={COLORS.slateGray}>{t('ui.aucunArticlePubliePourLeMoment')}</Text></Card>
        ) : null}
        {posts.data && posts.data.length > 0 ? <GrilleActualites articles={posts.data} base={base} /> : null}
      </Section>
    </PublicShell>
  );
}

/**
 * Page 2 — Lire l'actualité (parité Web `/public/blog/:slug`) : Hero compact
 * (rubrique · date, titre, retour), image grand format, métadonnées, texte
 * intégral, retour en fin d'article. Pas de champ « catégorie » dans le
 * modèle : la rubrique affichée est « Actualité ».
 */
export function PageLectureActualite({ slug, base = '/actualites' }: { slug: string; base?: BaseActualites }) {
  const { t, locale } = useI18n();
  const post = useQuery({
    queryKey: queryKeys.public.blogPost(slug),
    queryFn: () => publicApi.blogPost(slug).then((result) => result.data),
    enabled: Boolean(slug),
    staleTime: 60_000,
  });
  const date = post.data?.publishedAt ? formatDate(post.data.publishedAt, locale, 'long') : null;
  const introuvable = post.isError && estIntrouvable(post.error);

  return (
    <PublicShell active="actualites">
      <PageHeader
        compact
        eyebrow={date ? `${t('ui.actuRubrique')} · ${date}` : t('ui.actuRubrique')}
        title={post.data?.title ?? (introuvable ? t('ui.actuIntrouvable') : t('ui.actuHeroTitre'))}
      >
        <RetourHero libelle={t('ui.actuRetourAuxActualites')} vers={base} />
      </PageHeader>
      <Section compact background={COLORS.naturalWhite} bare contentStyle={[styles.section, styles.lecture]}>
        {post.isLoading ? <LoadingState count={2} height={180} /> : null}
        {introuvable ? (
          <EmptyState title={t('ui.actuIntrouvable')} description={t('ui.actuIntrouvableDetail')} icon="newspaper-outline" />
        ) : null}
        {post.isError && !introuvable ? <ErrorState error={post.error} onRetry={() => void post.refetch()} /> : null}
        {post.data ? (
          <View style={styles.article}>
            <Card tone="white" style={styles.imageCadre}>
              <ImageActualite uri={post.data.imageUrl} alt={post.data.title} style={styles.imageGrande} />
            </Card>
            <Text preset="bodySm" color={COLORS.slateGray}>
              {post.data.authorName}
              {date ? ` · ${t('ui.actuPublieeLe')} ${date}` : ''}
            </Text>
            <Text preset="bodyMedium" color={COLORS.textPrimary} style={styles.chapo}>{post.data.summary}</Text>
            <Text preset="body" color={COLORS.textPrimary} style={styles.contenu}>{post.data.content}</Text>
          </View>
        ) : null}
        <Button
          label={t('ui.actuRetourAuxActualites')}
          variant="outline"
          size="sm"
          style={styles.cardButton}
          onPress={() => router.push(base as never)}
        />
      </Section>
    </PublicShell>
  );
}

/** Bouton de retour en pilule claire, dans le bandeau vert (parité Web `PublicPageHero`). */
function RetourHero({ libelle, vers }: { libelle: string; vers: string }) {
  return (
    <Pressable accessibilityRole="link" onPress={() => router.push(vers as never)} style={styles.retourHero}>
      <Text preset="bodyMedium" color="#ffffff">{libelle}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { paddingTop: SPACING.lg, paddingBottom: SPACING.xxl, gap: SPACING.lg },
  lecture: { maxWidth: 880, width: '100%', alignSelf: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -SPACING.sm },
  cell: { paddingHorizontal: SPACING.sm, paddingBottom: SPACING.lg },
  card: { flex: 1, overflow: 'hidden', padding: 0 },
  cardImage: { width: '100%', aspectRatio: 16 / 9 },
  cardBody: { gap: SPACING.sm, padding: SPACING.lg, flex: 1 },
  cardText: { flex: 1, lineHeight: 21 },
  cardButton: { alignSelf: 'flex-start', marginTop: SPACING.xs },
  centre: { alignItems: 'center', marginTop: SPACING.sm },
  article: { gap: SPACING.md },
  imageCadre: { padding: 0, overflow: 'hidden' },
  imageGrande: { width: '100%', aspectRatio: 16 / 9, maxHeight: 520 },
  chapo: { lineHeight: 26 },
  contenu: { lineHeight: 28 },
  retourHero: {
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.45)',
    borderRadius: 999,
  },
});
