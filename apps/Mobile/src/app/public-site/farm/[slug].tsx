import { useState } from 'react';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useMutation, useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';

import { PageHeader, PublicShell } from '@/components/public-site/PublicShell';
import { IMAGE_REPLI_AGRICOLE } from '@/components/public-site/CartePhoto';
import {
  AppImage,
  Button,
  Card,
  Chip,
  Divider,
  ErrorState,
  Input,
  LoadingState,
  PressableScale,
  ProvenanceTag,
  Reveal,
  Section,
  TextArea,
  Text,
} from '@/components/ui';
import { useI18n } from '@/i18n';
import type { TranslationKey } from '@/i18n';
import { bcpLocale, formatDate, formatNumber } from '@/lib/format';
import { publicApi } from '@/services/api/endpoints';
import type { PublicFarm } from '@/services/api/types';
import { queryKeys } from '@/services/query';
import { COLORS, DARK, TINTS } from '@/theme/colors';
import { RADIUS, SPACING } from '@/theme/space';
import { VERT } from '../../../theme/agrikonnect';

const ANNUAIRE = '/farmers';

const estVerifiee = (farm: PublicFarm) => Boolean(farm.verification.verifiedAt) || (farm.verification.status ?? 'UNVERIFIED') !== 'UNVERIFIED';

/** Nom du pays lisible ; code ISO en repli (Intl.DisplayNames absent de certains moteurs). */
function nomPays(code: string): string {
  try {
    return new Intl.DisplayNames([bcpLocale()], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** 4.07° S · 15.53° E — valeurs déjà arrondies par le serveur (PUBLIC_COORD_DECIMALS). */
const coordonnees = ([lng, lat]: [number, number]) =>
  `${Math.abs(lat)}° ${lat < 0 ? 'S' : 'N'} · ${Math.abs(lng)}° ${lng < 0 ? 'W' : 'E'}`;

/**
 * Fiche d'identité agricole d'une exploitation (`GET /public/farms/:slug`) —
 * parité Web `/public/farms/:slug` : Hero officiel (PageHeader vert forêt,
 * territoire, type, vérification, « ← Retour à l'annuaire »), colonne
 * principale (visuel, présentation, cultures, parcelles et récoltes publiques)
 * et carte d'identité technique (indicateurs 2×2, localisation, organisation
 * de rattachement, contact). Empilées sur téléphone, côte à côte dès 900 px.
 * Tout vient de la projection publique du serveur (liste blanche PUB-01).
 */
export default function FarmProfile() {
  const { t, locale } = useI18n();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { width } = useWindowDimensions();
  const wide = width >= 900;

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [touched, setTouched] = useState(false);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: queryKeys.public.farm(slug ?? ''),
    queryFn: () => publicApi.farm(slug as string).then((result) => result.data),
    enabled: Boolean(slug),
  });

  const contact = useMutation({
    mutationFn: () =>
      publicApi.contactFarm(slug as string, {
        name: name.trim() || undefined,
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        message: message.trim(),
        website: '',
      }),
    onSuccess: () => {
      setMessage('');
      setTouched(false);
    },
  });

  const farm = data?.farm;
  const messageError = touched && message.trim().length < 10 ? t('ui.messageTropCourt10CaracteresMinimum') : null;
  const territoire = farm ? [nomPays(farm.countryCode), farm.adminPath.province, farm.adminPath.territory].filter(Boolean).join(' · ') : '';

  return (
    <PublicShell active="farmers">
      <PageHeader
        compact
        eyebrow={territoire || t('ui.fichePublique')}
        title={farm?.name ?? (isError ? t('ui.exploitationIntrouvable') : t('ui.fichePublique'))}
        subtitle={farm ? t('ui.miseAJourVues', { updatedAt: formatDate(farm.updatedAt, locale), viewCount: formatNumber(farm.viewCount, locale) }) : undefined}
      >
        <View style={styles.heroActions}>
          {farm ? (
            <View style={styles.chips}>
              {farm.farmType ? <Chip label={t(`ui.ficheType${farm.farmType}` as TranslationKey)} tone="neutral" size="sm" /> : null}
              <Chip
                label={estVerifiee(farm) ? t('ui.ficheVerifiee') : t('ui.ficheDeclaree')}
                tone={estVerifiee(farm) ? 'success' : 'warning'}
                icon={estVerifiee(farm) ? 'shield-checkmark' : 'document-text-outline'}
                size="sm"
              />
            </View>
          ) : null}
          <Pressable accessibilityRole="link" onPress={() => router.push(ANNUAIRE as never)} style={styles.retourHero}>
            <Text preset="bodyMedium" color="#ffffff">{t('ui.ficheRetourAnnuaire')}</Text>
          </Pressable>
        </View>
      </PageHeader>

      {isLoading ? (
        <Section compact contentStyle={styles.section}>
          <LoadingState count={2} height={200} />
        </Section>
      ) : isError ? (
        <Section compact contentStyle={styles.section}>
          <ErrorState error={error} onRetry={() => void refetch()} />
        </Section>
      ) : farm ? (
        <Section compact background={COLORS.naturalWhite} bare contentStyle={styles.section}>
          <View style={[styles.layout, wide ? styles.layoutWide : null]}>
            {/* ── Colonne principale ── */}
            <Reveal variant="left" style={styles.main}>
              <Bloc titre={t('ui.ficheGalerie')}>
                {farm.gallery.length > 0 ? (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.gallery}>
                    {farm.gallery.map((media, index) => (
                      <AppImage key={`${media.url}-${index}`} uri={media.url} style={styles.galleryImage} />
                    ))}
                  </ScrollView>
                ) : (
                  <View style={styles.block}>
                    <Image source={IMAGE_REPLI_AGRICOLE} style={styles.visuelRepli} contentFit="cover" accessibilityLabel={farm.name} />
                    <Text preset="caption" color={COLORS.slateGray}>{t('ui.ficheVisuelIllustration')}</Text>
                  </View>
                )}
              </Bloc>

              <Bloc titre={t('ui.fichePresentation')}>
                <Text preset="body" color={farm.description ? COLORS.textPrimary : COLORS.slateGray} style={styles.lecture}>
                  {farm.description ?? t('ui.ficheAucuneDescription')}
                </Text>
              </Bloc>

              <Bloc titre={t('ui.ficheCultures')}>
                {farm.crops.length === 0 ? (
                  <Text preset="bodySm" color={COLORS.slateGray}>{t('ui.ficheAucuneCulture')}</Text>
                ) : (
                  <View style={styles.cultures}>
                    {farm.crops.map((crop) => (
                      <View key={crop.slug} style={styles.culture}>
                        <Ionicons name="leaf-outline" size={16} color={VERT[700]} />
                        <Text preset="bodyMedium" color={VERT[800]}>{crop.name}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </Bloc>

              <Bloc titre={t('ui.ficheParcellesProductions')}>
                <Text preset="overline" color={COLORS.livingGreen}>{t('ui.ficheParcelles')}</Text>
                {(farm.plots ?? []).length === 0 ? (
                  <Text preset="bodySm" color={COLORS.slateGray}>{t('ui.ficheAucuneParcelle')}</Text>
                ) : (
                  (farm.plots ?? []).map((plot) => (
                    <View key={plot.code} style={styles.ligneTrace}>
                      <Text preset="bodyMedium" color={VERT[800]} style={styles.code}>{plot.code}</Text>
                      <Text preset="bodySm" color={COLORS.textPrimary}>
                        {[plot.areaHa !== null ? `${formatNumber(plot.areaHa, locale, 2)} ha` : null, plot.crop?.name, plot.status ? t(`ui.ficheStatut${plot.status}` as TranslationKey) : null]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    </View>
                  ))
                )}
                <Text preset="overline" color={COLORS.livingGreen} style={styles.sousTitre}>{t('ui.ficheDernieresRecoltes')}</Text>
                {(farm.recentLots ?? []).length === 0 ? (
                  <Text preset="bodySm" color={COLORS.slateGray}>{t('ui.ficheAucuneRecolte')}</Text>
                ) : (
                  (farm.recentLots ?? []).map((lot) => (
                    <View key={lot.code} style={styles.ligneTrace}>
                      <Text preset="bodyMedium" color={VERT[800]} style={styles.code}>{lot.code}</Text>
                      <Text preset="bodySm" color={COLORS.textPrimary}>
                        {[
                          lot.crop?.name,
                          lot.harvestedMonth
                            ? new Intl.DateTimeFormat(bcpLocale(), { month: 'long', year: 'numeric' }).format(new Date(`${lot.harvestedMonth}-01T00:00:00Z`))
                            : null,
                          lot.season ? `${t('ui.ficheCampagne')} ${lot.season}` : null,
                          lot.plotCode,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    </View>
                  ))
                )}
                <Text preset="caption" color={COLORS.slateGray} style={styles.lecture}>{t('ui.ficheMentionDonnees')}</Text>
              </Bloc>
            </Reveal>

            {/* ── Carte d'identité technique ── */}
            <Reveal index={1} variant="right" style={styles.side}>
              <Bloc titre={t('ui.ficheIdentiteTechnique')}>
                <View style={styles.indicateurs}>
                  <Indicateur libelle={t('ui.ficheSuperficie')} valeur={farm.totalAreaHa !== null ? `${formatNumber(farm.totalAreaHa, locale, 1)} ha` : '—'} />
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
                </View>
                <ProvenanceTag kind={farm.source === 'declared' ? 'declared' : 'verified'} />
              </Bloc>

              <Bloc titre={t('ui.ficheLocalisation')}>
                <Ligne libelle={t('ui.ficheProvince')} valeur={farm.adminPath.province} />
                <Ligne libelle={t('ui.ficheTerritoire')} valeur={farm.adminPath.territory} />
                <Ligne libelle={t('ui.ficheSecteurVillage')} valeur={[farm.adminPath.sector, farm.adminPath.village].filter(Boolean).join(' / ') || null} />
                <Ligne libelle={t('ui.ficheCoordonnees')} valeur={farm.location ? coordonnees(farm.location.coordinates) : t('ui.ficheCoordonneesNonPubliees')} />
                <Button label={t('ui.ficheVoirCarte')} variant="outline" size="sm" icon="map-outline" onPress={() => router.push('/explore' as never)} style={styles.alignStart} />
              </Bloc>

              <Bloc titre={t('ui.ficheRattachement')}>
                {farm.organization ? (
                  <View style={styles.block}>
                    <Text preset="h3" color={COLORS.textPrimary}>{farm.organization.name}</Text>
                    <View style={styles.chips}>
                      <Chip label={t(`ui.ficheOrg${farm.organization.type}` as TranslationKey)} tone="forest" size="sm" />
                    </View>
                  </View>
                ) : (
                  <Text preset="bodySm" color={COLORS.slateGray}>{t('ui.ficheAucunRattachement')}</Text>
                )}
              </Bloc>

              <Card tone="white" style={styles.block}>
                <Text preset="overline" color={COLORS.livingGreen}>{t('ui.contact')}</Text>
                {farm.contact.masked ? (
                  <Text preset="bodySm" color={COLORS.slateGray} style={styles.lecture}>{t('ui.ficheContactMasque')}</Text>
                ) : (
                  <View style={styles.block}>
                    {farm.contact.phone ? <ContactRow icon="call-outline" value={farm.contact.phone} /> : null}
                    {farm.contact.whatsapp ? <ContactRow icon="logo-whatsapp" value={farm.contact.whatsapp} /> : null}
                    {farm.contact.email ? <ContactRow icon="mail-outline" value={farm.contact.email} /> : null}
                  </View>
                )}
                <Divider />
                <Input label={t('ui.votreNom')} value={name} onChangeText={setName} placeholder={t('ui.nomEtPrenom')} icon="person-outline" optionalLabel={t('common.optional')} />
                <Input label={t('ui.eMailDeReponse')} value={email} onChangeText={setEmail} placeholder="vous@exemple.com" icon="mail-outline" optionalLabel={t('common.optional')} keyboardType="email-address" autoCapitalize="none" />
                <Input label={t('ui.telephone_d3b02')} value={phone} onChangeText={setPhone} placeholder="+243 81 000 0000" icon="call-outline" optionalLabel={t('common.optional')} keyboardType="phone-pad" />
                <TextArea
                  label={t('ui.message')}
                  value={message}
                  onChangeText={setMessage}
                  onBlur={() => setTouched(true)}
                  placeholder={t('ui.volumeRecherchePeriodeConditions')}
                  error={messageError}
                />
                <Button
                  label={t('ui.transmettreLeMessage')}
                  variant="primary"
                  icon="send-outline"
                  fullWidth
                  loading={contact.isPending}
                  onPress={() => {
                    setTouched(true);
                    if (message.trim().length < 10) return;
                    contact.mutate();
                  }}
                />
                {contact.isSuccess ? <Text preset="caption" color={COLORS.success}>{t('ui.messageTransmisAuProducteur')}</Text> : null}
                {contact.isError ? <ErrorState error={contact.error} /> : null}
              </Card>

              <Card tone="ink" style={styles.block}>
                <Text preset="overline" color={COLORS.gold}>{t('ui.qrDuProfil')}</Text>
                <View style={styles.qrRow}>
                  <AppImage uri={publicApi.farmQrUrl(farm.slug, 'png', 320)} style={styles.qr} radius={RADIUS.sm} />
                  <View style={styles.qrText}>
                    <Text preset="bodySm" color={DARK.textMuted} style={styles.lecture}>{t('ui.leQrEncodeUniquementLUrl')}</Text>
                    <Text preset="caption" color={DARK.textFaint}>{t('ui.renduProduitParLeServeurPng')}</Text>
                  </View>
                </View>
              </Card>

              <Card tone="pale" style={styles.block}>
                <View style={styles.seoRow}>
                  <Ionicons name={farm.seo.indexable ? 'search-outline' : 'eye-off-outline'} size={16} color={COLORS.forestGreen} />
                  <Text preset="bodySm" color={COLORS.textPrimary} style={styles.lecture}>
                    {farm.seo.indexable ? t('ui.profilVerifieIndexableParLesMoteurs') : t('ui.profilNonVerifieNonIndexePar')}
                  </Text>
                </View>
                <Text preset="caption" color={COLORS.slateGray}>{t('ui.directiveProduiteCoteServeur', { robots: farm.seo.robots })}</Text>
              </Card>
            </Reveal>
          </View>
          <Button label={t('ui.ficheRetourAnnuaire')} variant="outline" size="sm" onPress={() => router.push(ANNUAIRE as never)} style={styles.alignStart} />
        </Section>
      ) : null}
    </PublicShell>
  );
}

function Bloc({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <Card tone="white" style={styles.block}>
      <Text preset="h3" color={COLORS.textPrimary}>{titre}</Text>
      {children}
    </Card>
  );
}

function Indicateur({ libelle, valeur, detail }: { libelle: string; valeur: string; detail?: string }) {
  return (
    <View style={styles.indicateur}>
      <Text preset="caption" color={COLORS.slateGray}>{libelle}</Text>
      <Text preset="h3" color={COLORS.forestGreen}>{valeur}</Text>
      {detail ? <Text preset="caption" color={COLORS.slateGray}>{detail}</Text> : null}
    </View>
  );
}

function Ligne({ libelle, valeur }: { libelle: string; valeur: string | null }) {
  return (
    <View style={styles.ligne}>
      <Text preset="caption" color={COLORS.slateGray}>{libelle}</Text>
      <Text preset="bodySm" color={COLORS.textPrimary} style={styles.ligneValeur}>{valeur ?? '—'}</Text>
    </View>
  );
}

function ContactRow({ icon, value }: { icon: keyof typeof Ionicons.glyphMap; value: string }) {
  return (
    <View style={styles.contactRow}>
      <Ionicons name={icon} size={15} color={COLORS.forestGreen} />
      <Text preset="bodySm" color={COLORS.textPrimary}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { paddingTop: SPACING.lg, paddingBottom: SPACING.xxl, gap: SPACING.lg },
  lecture: { lineHeight: 22 },
  heroActions: { gap: SPACING.sm },
  retourHero: {
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.45)',
    borderRadius: 999,
  },
  layout: { gap: SPACING.lg },
  layoutWide: { flexDirection: 'row', alignItems: 'flex-start' },
  main: { flex: 2, gap: SPACING.md },
  side: { flex: 1, gap: SPACING.md },
  block: { gap: SPACING.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs },
  gallery: { gap: SPACING.sm, paddingRight: SPACING.sm },
  galleryImage: { width: 220, height: 165 },
  visuelRepli: { width: '100%', aspectRatio: 16 / 7, borderRadius: RADIUS.md },
  cultures: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  culture: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.md,
    backgroundColor: VERT[50],
    borderWidth: 1,
    borderColor: VERT[100],
  },
  ligneTrace: { gap: 2, paddingVertical: SPACING.xs, borderBottomWidth: 1, borderBottomColor: TINTS.forestGreenBg },
  code: { fontFamily: 'monospace' },
  sousTitre: { marginTop: SPACING.md },
  indicateurs: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  indicateur: {
    flexBasis: '47%',
    flexGrow: 1,
    gap: 2,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    backgroundColor: VERT[50],
    borderWidth: 1,
    borderColor: VERT[100],
  },
  ligne: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: SPACING.md,
    paddingBottom: SPACING.xs,
    borderBottomWidth: 1,
    borderBottomColor: TINTS.forestGreenBg,
  },
  ligneValeur: { flexShrink: 1, textAlign: 'right' },
  alignStart: { alignSelf: 'flex-start' },
  contactRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  qrRow: { flexDirection: 'row', gap: SPACING.md, alignItems: 'flex-start' },
  qr: { width: 96, height: 96, backgroundColor: COLORS.pureWhite },
  qrText: { flex: 1, gap: SPACING.xs },
  seoRow: { flexDirection: 'row', gap: SPACING.sm, alignItems: 'flex-start' },
});

export const FarmBackButton = PressableScale;
