import { useQuery } from '@tanstack/react-query';

import { EmptyState, ErrorState, LoadingState, Section, Text } from '@/components/ui';
import { HeroCarousel } from '@/components/hero/HeroCarousel';
import { CarteExploitation } from '@/components/public/CarteExploitation';
import { publicApi } from '@/services/endpoints';
import { queryKeys } from '@/services/query';
import { useI18n } from '@/i18n';
import { COLORS } from '@/theme';

const IMAGE_HERO_ANNUAIRE = new URL('../../assets/hero/terres-aeriennes.jpg', import.meta.url).href;

/**
 * PUBLIC — annuaire des exploitations publiées (PUB-01).
 *
 * Hero officiel des pages publiques (photo, voile vert forêt, « ← Retour à
 * l'accueil »), puis grille de cartes illustrées identiques au Mobile.
 */
export default function PublicFarmers() {
  const { t } = useI18n();

  const farms = useQuery({
    queryKey: queryKeys.public.farms({ limit: 50 }),
    queryFn: () => publicApi.farms({ limit: 50 }).then((result) => result.data),
  });

  const items = farms.data ?? [];

  return (
    <div className="public-home">
      <HeroCarousel
        className="home-hero"
        height={440}
        intervalMs={0}
        surtitre={t('ui.annuaireSurtitre')}
        slides={[{
          image: IMAGE_HERO_ANNUAIRE,
          titre: t('ui.annuaireTitre'),
          sousTitre: t('ui.annuaireSousTitre'),
          ctaHref: '/',
          ctaLabel: t('ui.actuRetourALAccueil'),
        }]}
      />

      <Section dense>
        {farms.isLoading ? (
          <LoadingState count={3} height={320} />
        ) : farms.isError ? (
          <ErrorState error={farms.error} onRetry={() => void farms.refetch()} showRequestId />
        ) : items.length === 0 ? (
          <EmptyState title={t('ui.annuaireAucuneExploitation')} description={t('ui.aucuneExploitationNAEncoreChoisi')} icon="🏡" />
        ) : (
          <>
            <Text preset="caption" color={COLORS.slateGray} style={{ marginBottom: 16 }}>
              {t('ui.annuaireNombre', { count: items.length })}
            </Text>
            <div className="annuaire-grid">
              {items.map((farm) => (
                <CarteExploitation key={farm.slug} farm={farm} />
              ))}
            </div>
          </>
        )}
      </Section>
    </div>
  );
}
