import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { Card, Chip, ErrorState, LoadingState, ProvenanceTag, Section, Text } from '@/components/ui';
import { HeroCarousel } from '@/components/hero/HeroCarousel';
import { IMAGE_REPLI_AGRICOLE } from '@/components/public/CartePhoto';
import { FormulaireProducteur } from '@/components/public/FormulaireProducteur';
import { publicApi } from '@/services/endpoints';
import { queryKeys } from '@/services/query';
import type { PublicFarm } from '@/services/types';
import { bcpLocale, formatDate } from '@/lib/format';
import { useI18n } from '@/i18n';
import type { TranslationKey } from '@/i18n';
import { COLORS } from '@/theme';
import { VERT } from '@/theme/agrikonnect';

const ANNUAIRE = '/public/farmers';

/** Nom du pays lisible (« République démocratique du Congo ») ; code ISO en repli. */
function nomPays(code: string): string {
  try {
    return new Intl.DisplayNames([bcpLocale()], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** Coordonnée lisible : 4.07° S · 15.53° E (valeurs déjà arrondies par le serveur, PUBLIC_COORD_DECIMALS). */
function coordonnees([lng, lat]: [number, number]): string {
  const f = (v: number) => Math.abs(v).toString();
  return `${f(lat)}° ${lat < 0 ? 'S' : 'N'} · ${f(lng)}° ${lng < 0 ? 'W' : 'E'}`;
}

const estVerifiee = (farm: PublicFarm) => Boolean(farm.verification.verifiedAt) || (farm.verification.status ?? 'UNVERIFIED') !== 'UNVERIFIED';

/**
 * PUBLIC — fiche d'identité agricole d'une exploitation (`/public/farms/:slug`).
 *
 * Hero officiel (photo + voile vert forêt + « ← Retour à l'annuaire »), puis
 * grille 2/3 – 1/3 : colonne principale (visuel, présentation, cultures,
 * parcelles et récoltes publiques) et carte d'identité technique latérale
 * (indicateurs 2×2, localisation, organisation de rattachement, contact).
 * Tout vient de la projection publique du serveur (liste blanche PUB-01).
 */
export default function PublicFarmProfile() {
  const { t, locale } = useI18n();
  const { slug } = useParams<{ slug: string }>();

  const query = useQuery({
    queryKey: queryKeys.public.farm(slug ?? ''),
    queryFn: () => publicApi.farm(slug ?? '').then((result) => result.data),
    enabled: Boolean(slug),
    retry: false,
  });
  const farm = query.data?.farm;
  const typeLibelle = farm?.farmType ? t(`ui.ficheType${farm.farmType}` as TranslationKey) : null;
  const territoire = farm
    ? [nomPays(farm.countryCode), farm.adminPath.province, farm.adminPath.territory].filter(Boolean).join(' · ')
    : '';
  const visuel = farm?.gallery[0]?.url ?? IMAGE_REPLI_AGRICOLE;

  return (
    <div className="public-home">
      <HeroCarousel
        className="home-hero"
        height={440}
        intervalMs={0}
        surtitre={territoire || t('common.appName')}
        complement={
          farm ? (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
              {typeLibelle ? <Chip label={typeLibelle} tone="neutral" size="sm" /> : null}
              <Chip
                label={estVerifiee(farm) ? t('ui.ficheVerifiee') : t('ui.ficheDeclaree')}
                tone={estVerifiee(farm) ? 'success' : 'warning'}
                size="sm"
              />
            </div>
          ) : null
        }
        slides={[{
          image: visuel,
          titre: farm?.name ?? (query.isError ? t('ui.exploitationIntrouvable') : t('ui.fichePublique')),
          sousTitre: farm ? t('ui.miseAJourVueS', { updatedAt: formatDate(farm.updatedAt, locale), viewCount: farm.viewCount }) : '',
          ctaHref: ANNUAIRE,
          ctaLabel: t('ui.ficheRetourAnnuaire'),
        }]}
      />

      <Section dense>
        {query.isLoading ? (
          <LoadingState count={2} height={160} />
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} showRequestId />
        ) : !farm ? (
          <Text preset="bodyMd">{t('ui.exploitationIntrouvable')}</Text>
        ) : (
          <div className="fiche-grid">
            {/* ── Colonne principale (2/3) ── */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0 }}>
              <Bloc titre={t('ui.ficheGalerie')}>
                {farm.gallery.length > 0 ? (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 12 }}>
                    {farm.gallery.slice(0, 6).map((media, index) => (
                      <img
                        key={`${media.url}-${index}`}
                        src={media.url}
                        alt={media.caption ?? farm.name}
                        loading="lazy"
                        decoding="async"
                        style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', borderRadius: 14 }}
                      />
                    ))}
                  </div>
                ) : (
                  <figure style={{ margin: 0 }}>
                    <img
                      src={IMAGE_REPLI_AGRICOLE}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      style={{ width: '100%', aspectRatio: '16 / 7', objectFit: 'cover', borderRadius: 16, display: 'block' }}
                    />
                    <figcaption style={{ marginTop: 8 }}>
                      <Text preset="caption" color={COLORS.slateGray}>{t('ui.ficheVisuelIllustration')}</Text>
                    </figcaption>
                  </figure>
                )}
              </Bloc>

              <Bloc titre={t('ui.fichePresentation')}>
                <Text preset="bodyMd" color={farm.description ? COLORS.textPrimary : COLORS.slateGray} style={{ lineHeight: 1.8, whiteSpace: 'pre-wrap' }}>
                  {farm.description ?? t('ui.ficheAucuneDescription')}
                </Text>
              </Bloc>

              <Bloc titre={t('ui.ficheCultures')}>
                {farm.crops.length === 0 ? (
                  <Text preset="bodySm" color={COLORS.slateGray}>{t('ui.ficheAucuneCulture')}</Text>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 12 }}>
                    {farm.crops.map((crop) => (
                      <div key={crop.slug} style={{ padding: '14px 16px', borderRadius: 14, background: VERT[50], border: `1px solid ${VERT[100]}` }}>
                        <Text preset="h4" color={VERT[800]}>{crop.name}</Text>
                      </div>
                    ))}
                  </div>
                )}
              </Bloc>

              <Bloc titre={t('ui.ficheParcellesProductions')}>
                <Text preset="overline" color={COLORS.forestGreen} style={{ marginBottom: 8 }}>{t('ui.ficheParcelles')}</Text>
                {(farm.plots ?? []).length === 0 ? (
                  <Text preset="bodySm" color={COLORS.slateGray}>{t('ui.ficheAucuneParcelle')}</Text>
                ) : (
                  <Tableau
                    entetes={['PLT', t('ui.ficheSuperficie'), t('ui.ficheCultures'), t('ui.statut')]}
                    lignes={(farm.plots ?? []).map((plot) => [
                      <code key="c" style={{ fontWeight: 700, color: VERT[800] }}>{plot.code}</code>,
                      plot.areaHa !== null ? `${plot.areaHa} ha` : '—',
                      plot.crop?.name ?? '—',
                      plot.status ? t(`ui.ficheStatut${plot.status}` as TranslationKey) : '—',
                    ])}
                  />
                )}
                <Text preset="overline" color={COLORS.forestGreen} style={{ margin: '20px 0 8px' }}>{t('ui.ficheDernieresRecoltes')}</Text>
                {(farm.recentLots ?? []).length === 0 ? (
                  <Text preset="bodySm" color={COLORS.slateGray}>{t('ui.ficheAucuneRecolte')}</Text>
                ) : (
                  <Tableau
                    entetes={['LOT', t('ui.ficheCultures'), t('ui.ficheRecolte'), t('ui.ficheCampagne'), t('ui.ficheParcelleSource')]}
                    lignes={(farm.recentLots ?? []).map((lot) => [
                      <code key="c" style={{ fontWeight: 700, color: VERT[800] }}>{lot.code}</code>,
                      lot.crop?.name ?? '—',
                      lot.harvestedMonth
                        ? new Intl.DateTimeFormat(bcpLocale(), { month: 'long', year: 'numeric' }).format(new Date(`${lot.harvestedMonth}-01T00:00:00Z`))
                        : '—',
                      lot.season ?? '—',
                      lot.plotCode ?? '—',
                    ])}
                  />
                )}
                <Text preset="caption" color={COLORS.slateGray} style={{ marginTop: 12, lineHeight: 1.6 }}>{t('ui.ficheMentionDonnees')}</Text>
              </Bloc>
            </div>

            {/* ── Colonne latérale : carte d'identité technique (1/3) ── */}
            <aside style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0 }}>
              <Bloc titre={t('ui.ficheIdentiteTechnique')}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
                  <Indicateur libelle={t('ui.ficheSuperficie')} valeur={farm.totalAreaHa !== null ? `${farm.totalAreaHa} ha` : '—'} />
                  <Indicateur libelle={t('ui.ficheNombreParcelles')} valeur={String(farm.plotsCount)} />
                  <Indicateur
                    libelle={`${t('ui.ficheCreation')} / ${t('ui.ficheMiseAJour')}`}
                    valeur={farm.foundedYear ? String(farm.foundedYear) : '—'}
                    detail={formatDate(farm.updatedAt, locale)}
                  />
                  <Indicateur
                    libelle={t('ui.ficheVerification')}
                    valeur={estVerifiee(farm) ? '✓' : '—'}
                    detail={estVerifiee(farm) ? t('ui.ficheVerifiee') : t('ui.ficheDeclaree')}
                  />
                </div>
                <div style={{ marginTop: 12 }}>
                  <ProvenanceTag kind={farm.source === 'declared' ? 'DECLARED' : 'MEASURED'} source={farm.source} />
                </div>
              </Bloc>

              <Bloc titre={t('ui.ficheLocalisation')}>
                <dl style={{ margin: 0, display: 'grid', gap: 10 }}>
                  <Ligne libelle={t('ui.ficheProvince')} valeur={farm.adminPath.province} />
                  <Ligne libelle={t('ui.ficheTerritoire')} valeur={farm.adminPath.territory} />
                  <Ligne libelle={t('ui.ficheSecteurVillage')} valeur={[farm.adminPath.sector, farm.adminPath.village].filter(Boolean).join(' / ') || null} />
                  <Ligne
                    libelle={t('ui.ficheCoordonnees')}
                    valeur={farm.location ? coordonnees(farm.location.coordinates) : t('ui.ficheCoordonneesNonPubliees')}
                  />
                </dl>
                <Link className="service-open-button" to="/public/map" style={{ marginTop: 16 }}>
                  {t('ui.ficheVoirCarte')}{' '}<span aria-hidden="true">→</span>
                </Link>
              </Bloc>

              <Bloc titre={t('ui.ficheRattachement')}>
                {farm.organization ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start' }}>
                    <Text preset="h4" color={COLORS.textPrimary}>{farm.organization.name}</Text>
                    <Chip label={t(`ui.ficheOrg${farm.organization.type}` as TranslationKey)} tone="forest" size="sm" />
                    {farm.organization.slug ? (
                      <Link to={`/public/cooperatives/${encodeURIComponent(farm.organization.slug)}`} style={{ color: VERT[700], fontWeight: 700 }}>
                        {t('ui.ficheVoirOrganisation')} →
                      </Link>
                    ) : null}
                  </div>
                ) : (
                  <Text preset="bodySm" color={COLORS.slateGray}>{t('ui.ficheAucunRattachement')}</Text>
                )}
              </Bloc>

              <Card tone="pale">
                <Text preset="caption" color={COLORS.textPrimary} style={{ lineHeight: 1.7 }}>
                  {farm.contact.masked ? t('ui.ficheContactMasque') : t('ui.contactezLeProducteurViaLaMessagerie')}
                </Text>
              </Card>

              {/* « Écrire au producteur » — parité Mobile ; coordonnées du producteur jamais dévoilées. */}
              <FormulaireProducteur slug={farm.slug} />
            </aside>
          </div>
        )}
      </Section>
    </div>
  );
}

function Bloc({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <Card tone="white">
      <Text preset="h3" style={{ marginBottom: 14 }}>{titre}</Text>
      {children}
    </Card>
  );
}

function Indicateur({ libelle, valeur, detail }: { libelle: string; valeur: string; detail?: string }) {
  return (
    <div style={{ padding: 14, borderRadius: 14, background: VERT[50], border: `1px solid ${VERT[100]}`, minWidth: 0 }}>
      <Text preset="caption" color={COLORS.slateGray} style={{ marginBottom: 6 }}>{libelle}</Text>
      <Text preset="numeric" color={COLORS.forestGreen}>{valeur}</Text>
      {detail ? <Text preset="caption" color={COLORS.slateGray} style={{ marginTop: 4 }}>{detail}</Text> : null}
    </div>
  );
}

function Ligne({ libelle, valeur }: { libelle: string; valeur: string | null }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, borderBottom: `1px solid ${VERT[50]}`, paddingBottom: 8 }}>
      <dt><Text preset="caption" color={COLORS.slateGray}>{libelle}</Text></dt>
      <dd style={{ margin: 0, textAlign: 'right' }}><Text preset="bodySm" color={COLORS.textPrimary}>{valeur ?? '—'}</Text></dd>
    </div>
  );
}

function Tableau({ entetes, lignes }: { entetes: string[]; lignes: ReactNode[][] }) {
  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
        <thead>
          <tr>
            {entetes.map((entete) => (
              <th key={entete} style={{ textAlign: 'left', padding: '8px 10px', color: COLORS.slateGray, fontWeight: 600, borderBottom: `1px solid ${VERT[100]}` }}>
                {entete}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lignes.map((ligne, i) => (
            <tr key={i}>
              {ligne.map((cellule, j) => (
                <td key={j} style={{ padding: '10px', borderBottom: `1px solid ${VERT[50]}`, color: COLORS.textPrimary }}>{cellule}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
