import type { ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';

import { PageHeader, PublicShell } from '@/components/public-site/PublicShell';
import { CartePhoto } from '@/components/public-site/CartePhoto';
import { Button, Card, EmptyState, Section, Text } from '@/components/ui';
import {
  FEUILLE_DE_ROUTE,
  FILIERES,
  LIBELLES,
  PROFILS_ACTEURS,
  trouverFiliere,
  tx,
  type CleImage,
  type IdProfil,
} from '@/lib/contenu-public';
import { useI18n } from '@/i18n';
import { COLORS } from '@/theme/colors';
import { RADIUS, SPACING } from '@/theme/space';
import { TERRE, VERT } from '@/theme/agrikonnect';

/** Images Mobile des pages éditoriales — mêmes visuels que le Web (`imagesContenu.ts`). */
const IMAGES_CONTENU: Record<CleImage, number> = {
  manioc: require('../../../../assets/cultures/manioc.jpg'),
  mais: require('../../../../assets/cultures/mais.jpg'),
  riz: require('../../../../assets/cultures/riz.jpg'),
  haricot: require('../../../../assets/cultures/haricot.jpg'),
  arachide: require('../../../../assets/cultures/arachide.jpg'),
  cacao: require('../../../../assets/cultures/cacao.jpg'),
  cafe: require('../../../../assets/cultures/cafe.jpg'),
  // Pas de visuel « palmier » dans les ressources Mobile : visuel cacao (culture pérenne).
  palmier: require('../../../../assets/cultures/cacao.jpg'),
  bananier: require('../../../../assets/cultures/bananier.jpg'),
  elevage: require('../../../../assets/hero/elevage.jpg'),
  terres: require('../../../../assets/hero/terres-aeriennes.jpg'),
  recolte: require('../../../../assets/hero/recolte.jpg'),
  marche: require('../../../../assets/hero/marche.jpg'),
  cooperative: require('../../../../assets/hero/cooperative.jpg'),
  tracabilite: require('../../../../assets/hero/tracabilite-lot.jpg'),
  formation: require('../../../../assets/partenaires/formation.jpg'),
  technologie: require('../../../../assets/hero/technologie-capteurs.jpg'),
  sol: require('../../../../assets/hero/sol-analyse.jpg'),
  investissement: require('../../../../assets/hero/investissement-projet.jpg'),
  carte: require('../../../../assets/partenaires/carte-parcelle.jpg'),
  champs: require('../../../../assets/hero/champs-manioc.jpg'),
};
export const imageContenu = (cle: CleImage) => IMAGES_CONTENU[cle];

const INSCRIPTION = '/auth/register';

function useColonnes(): number {
  const { width } = useWindowDimensions();
  return width >= 1000 ? 3 : width >= 640 ? 2 : 1;
}

/** Bouton de retour en pilule claire dans le bandeau vert (Hero officiel `PageHeader`). */
function RetourHero({ libelle, vers }: { libelle: string; vers: string }) {
  return (
    <Pressable accessibilityRole="link" onPress={() => router.push(vers as never)} style={styles.retourHero}>
      <Text preset="bodyMedium" color="#ffffff">{libelle}</Text>
    </Pressable>
  );
}

/** Carte illustrée 16/9 (fiche pratique, profil d'acteur) — parité Web `.carte-exploitation`. */
function CarteIllustree({ image, titre, children }: { image: CleImage; titre: string; children: ReactNode }) {
  return (
    <View style={styles.carte}>
      <View style={styles.visuel}>
        <Image source={IMAGES_CONTENU[image]} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityLabel={titre} transition={200} />
        <LinearGradient colors={['rgba(8, 36, 26, 0)', 'rgba(8, 36, 26, 0.78)']} locations={[0.4, 1]} style={StyleSheet.absoluteFill} pointerEvents="none" />
        <Text preset="h3" color={COLORS.pureWhite} style={styles.visuelTitre}>{titre}</Text>
      </View>
      <View style={styles.corps}>{children}</View>
    </View>
  );
}

function Liste({ elements, couleur, coche = false }: { elements: string[]; couleur: string; coche?: boolean }) {
  return (
    <View style={styles.liste}>
      {elements.map((element) => (
        <View key={element} style={styles.ligne}>
          <Text preset="bodyMedium" color={couleur}>{coche ? '✓' : '•'}</Text>
          <Text preset="bodySm" color={COLORS.textPrimary} style={styles.ligneTexte}>{element}</Text>
        </View>
      ))}
    </View>
  );
}

function Grille({ children }: { children: ReactNode[] }) {
  const colonnes = useColonnes();
  return (
    <View style={styles.grille}>
      {children.map((enfant, i) => (
        <View key={i} style={[styles.cellule, { width: `${100 / colonnes}%` }]}>{enfant}</View>
      ))}
    </View>
  );
}

/* ─────────────────────────── Filières : vue d'ensemble ─────────────────────────── */

export function PageFilieres() {
  const { locale } = useI18n();
  return (
    <PublicShell active="filieres">
      <PageHeader compact eyebrow={tx(LIBELLES.filieresSurtitre, locale)} title={tx(LIBELLES.filieresTitre, locale)} subtitle={tx(LIBELLES.filieresSousTitre, locale)}>
        <RetourHero libelle={tx(LIBELLES.retourAccueil, locale)} vers="/accueil" />
      </PageHeader>
      <Section compact background={COLORS.naturalWhite} bare contentStyle={styles.section}>
        <Grille>
          {FILIERES.map((filiere, index) => (
            <CartePhoto
              key={filiere.slug}
              numero={index + 1}
              image={IMAGES_CONTENU[filiere.image]}
              alt={tx(filiere.titre, locale)}
              titre={tx(filiere.titre, locale)}
              resume={tx(filiere.sousTitre, locale)}
              lignesResume={4}
              libelleBouton={tx(LIBELLES.decouvrir, locale)}
              onPress={() => router.push(`/filieres/${filiere.slug}` as never)}
            />
          ))}
        </Grille>
      </Section>
    </PublicShell>
  );
}

/* ─────────────────────────── Filières : page de lecture ─────────────────────────── */

export function PageFiliere({ slug }: { slug: string }) {
  const { locale } = useI18n();
  const filiere = trouverFiliere(slug);
  const { width } = useWindowDimensions();
  const large = width >= 900;

  if (!filiere) {
    return (
      <PublicShell active="filieres">
        <PageHeader compact eyebrow={tx(LIBELLES.filiereSurtitre, locale)} title={tx(LIBELLES.filieresTitre, locale)}>
          <RetourHero libelle={tx(LIBELLES.retourFilieres, locale)} vers="/filieres" />
        </PageHeader>
        <Section compact bare contentStyle={styles.section}>
          <EmptyState title={tx(LIBELLES.filieresTitre, locale)} description={tx(LIBELLES.filieresSousTitre, locale)} icon="leaf-outline" />
        </Section>
      </PublicShell>
    );
  }
  const autres = FILIERES.filter((f) => f.slug !== filiere.slug);
  const avecReperesReferentiel = filiere.slug === 'vegetales' || filiere.slug === 'perennes-transformation';

  return (
    <PublicShell active="filieres">
      <PageHeader compact eyebrow={tx(LIBELLES.filiereSurtitre, locale)} title={tx(filiere.titre, locale)} subtitle={tx(filiere.sousTitre, locale)}>
        <RetourHero libelle={tx(LIBELLES.retourAccueil, locale)} vers="/accueil" />
      </PageHeader>

      <Section compact background={COLORS.naturalWhite} bare contentStyle={styles.section}>
        <Image source={IMAGES_CONTENU[filiere.image]} style={styles.banniere} contentFit="cover" accessibilityLabel={tx(filiere.titre, locale)} />
        <View style={[styles.deuxColonnes, large ? styles.deuxColonnesLarge : null]}>
          <Card tone="white" style={[styles.bloc, styles.flex]}>
            <Text preset="h3" color={COLORS.textPrimary}>{tx(LIBELLES.presentation, locale)}</Text>
            {filiere.presentation.map((paragraphe, i) => (
              <Text key={i} preset="body" color={COLORS.textPrimary} style={styles.lecture}>{tx(paragraphe, locale)}</Text>
            ))}
          </Card>
          <Card tone="white" style={[styles.bloc, styles.flex]}>
            <Text preset="h3" color={COLORS.textPrimary}>{tx(LIBELLES.enjeux, locale)}</Text>
            <Liste elements={filiere.enjeux.map((e) => tx(e, locale))} couleur={TERRE[600]} />
          </Card>
        </View>

        <Card tone="white" style={[styles.bloc, styles.apports]}>
          <Text preset="h3" color={COLORS.textPrimary}>{tx(LIBELLES.apportsV1, locale)}</Text>
          <Liste elements={filiere.apportsV1.map((e) => tx(e, locale))} couleur={VERT[700]} coche />
          {filiere.limiteV1 ? (
            <View style={styles.limite}>
              <Text preset="caption" color={TERRE[700]} style={styles.gras}>{tx(LIBELLES.limiteV1, locale)}</Text>
              <Text preset="bodySm" color={COLORS.textPrimary} style={styles.lecture}>{tx(filiere.limiteV1, locale)}</Text>
            </View>
          ) : null}
        </Card>

        <View style={styles.bloc}>
          <Text preset="h2" color={COLORS.textPrimary}>{tx(LIBELLES.fichesPratiques, locale)}</Text>
          {avecReperesReferentiel ? <Text preset="caption" color={COLORS.slateGray}>{tx(LIBELLES.sourceReperes, locale)}</Text> : null}
        </View>
        <Grille>
          {filiere.speculations.map((speculation) => (
            <CarteIllustree key={speculation.slug} image={speculation.image} titre={tx(speculation.nom, locale)}>
              <Text preset="bodySm" color={COLORS.textPrimary} style={styles.lecture}>{tx(speculation.resume, locale)}</Text>
              <Liste elements={speculation.reperes.map((r) => tx(r, locale))} couleur={VERT[700]} />
              <Button label={tx(LIBELLES.creerExploitation, locale)} variant="primary" fullWidth onPress={() => router.push(INSCRIPTION as never)} style={styles.basCarte} />
            </CarteIllustree>
          ))}
        </Grille>

        <View style={styles.enteteAutres}>
          <Text preset="h2" color={COLORS.textPrimary}>{tx(LIBELLES.autresFilieres, locale)}</Text>
          <Button label={tx(LIBELLES.retourFilieres, locale)} variant="ghost" size="sm" onPress={() => router.push('/filieres' as never)} />
        </View>
        <Grille>
          {autres.map((f) => (
            <CartePhoto
              key={f.slug}
              image={IMAGES_CONTENU[f.image]}
              alt={tx(f.titre, locale)}
              titre={tx(f.titre, locale)}
              resume={tx(f.sousTitre, locale)}
              libelleBouton={tx(LIBELLES.decouvrir, locale)}
              onPress={() => router.push(`/filieres/${f.slug}` as never)}
            />
          ))}
        </Grille>
      </Section>
    </PublicShell>
  );
}

/* ─────────────────────────── Opportunités V1 → V10 ─────────────────────────── */

export function PageOpportunites({ profil }: { profil?: string }) {
  const { locale } = useI18n();
  // Profil ciblé depuis l'accueil (« Commencer ») : affiché en premier et mis en avant.
  const cible = PROFILS_ACTEURS.find((p) => p.id === profil)?.id as IdProfil | undefined;
  const profils = cible ? [...PROFILS_ACTEURS].sort((a, b) => Number(b.id === cible) - Number(a.id === cible)) : PROFILS_ACTEURS;

  return (
    <PublicShell active="opportunites">
      <PageHeader compact eyebrow={tx(LIBELLES.opportunitesSurtitre, locale)} title={tx(LIBELLES.opportunitesTitre, locale)} subtitle={tx(LIBELLES.opportunitesSousTitre, locale)}>
        <RetourHero libelle={tx(LIBELLES.retourAccueil, locale)} vers="/accueil" />
      </PageHeader>

      <Section compact background={COLORS.naturalWhite} bare contentStyle={styles.section}>
        <View style={styles.enteteCentre}>
          <Text preset="h2" color={COLORS.textPrimary} style={styles.centre}>{tx(LIBELLES.profilsTitre, locale)}</Text>
          <Text preset="body" color={COLORS.slateGray} style={styles.centre}>{tx(LIBELLES.profilsSousTitre, locale)}</Text>
        </View>
        <Grille>
          {profils.map((p) => (
            <View key={p.id} style={[styles.flex, p.id === cible ? styles.cible : null]}>
              <CarteIllustree image={p.image} titre={tx(p.titre, locale)}>
                <Text preset="bodyMedium" color={COLORS.textPrimary}>{tx(p.accroche, locale)}</Text>
                <Text preset="caption" color={VERT[700]} style={styles.rubrique}>{tx(LIBELLES.aujourdhui, locale)}</Text>
                <Liste elements={p.aujourdhui.map((e) => tx(e, locale))} couleur={VERT[700]} coche />
                <Text preset="caption" color={TERRE[700]} style={styles.rubrique}>{tx(LIBELLES.ensuite, locale)}</Text>
                <Liste elements={p.ensuite.map((e) => tx(e, locale))} couleur={TERRE[700]} />
              </CarteIllustree>
            </View>
          ))}
        </Grille>
      </Section>

      <Section compact background="#fbfaf6" bare contentStyle={styles.section}>
        <View style={styles.enteteCentre}>
          <Text preset="h2" color={COLORS.textPrimary} style={styles.centre}>{tx(LIBELLES.feuilleDeRouteTitre, locale)}</Text>
          <Text preset="body" color={COLORS.slateGray} style={styles.centre}>{tx(LIBELLES.feuilleDeRouteSousTitre, locale)}</Text>
        </View>
        <Grille>
          {FEUILLE_DE_ROUTE.map((etape) => (
            <View key={etape.version} style={[styles.etape, etape.disponible ? styles.etapeDisponible : null]}>
              <View style={styles.etapeTete}>
                <Text preset="h2" color={etape.disponible ? '#f2d9a5' : VERT[800]} style={styles.version}>{etape.version}</Text>
                <View style={[styles.statut, etape.disponible ? styles.statutDisponible : null]}>
                  <Text preset="caption" color={etape.disponible ? '#1f1a10' : TERRE[700]} style={styles.gras}>
                    {tx(etape.disponible ? LIBELLES.disponibleMaintenant : LIBELLES.evolutionPrevue, locale)}
                  </Text>
                </View>
              </View>
              <Text preset="bodyMedium" color={etape.disponible ? COLORS.pureWhite : COLORS.textPrimary}>{tx(etape.titre, locale)}</Text>
              {etape.points.map((point) => (
                <Text key={point.fr} preset="bodySm" color={etape.disponible ? 'rgba(255,255,255,0.9)' : COLORS.slateGray} style={styles.lecture}>
                  • {tx(point, locale)}
                </Text>
              ))}
            </View>
          ))}
        </Grille>
      </Section>

      <Section compact background={VERT[800]} bare contentStyle={[styles.section, styles.cta]}>
        <Text preset="h2" color={COLORS.pureWhite} style={styles.centre}>{tx(LIBELLES.ctaTitre, locale)}</Text>
        <Text preset="body" color="rgba(255,255,255,0.88)" style={[styles.centre, styles.lecture]}>{tx(LIBELLES.ctaTexte, locale)}</Text>
        <Button label={tx(LIBELLES.creerCompte, locale)} variant="gold" iconRight="arrow-forward" onPress={() => router.push(INSCRIPTION as never)} />
        <RetourHero libelle={tx(LIBELLES.retourAccueil, locale)} vers="/accueil" />
      </Section>
    </PublicShell>
  );
}

const styles = StyleSheet.create({
  section: { paddingTop: SPACING.lg, paddingBottom: SPACING.xxl, gap: SPACING.lg },
  retourHero: {
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.45)',
    borderRadius: 999,
  },
  grille: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -SPACING.sm },
  cellule: { paddingHorizontal: SPACING.sm, paddingBottom: SPACING.lg },
  carte: { flex: 1, overflow: 'hidden', borderRadius: 22, borderWidth: 1, borderColor: 'rgba(18, 76, 52, 0.12)', backgroundColor: COLORS.pureWhite },
  visuel: { width: '100%', aspectRatio: 16 / 9, justifyContent: 'flex-end', padding: SPACING.md, backgroundColor: VERT[50], overflow: 'hidden' },
  visuelTitre: { fontFamily: 'serif' },
  corps: { flex: 1, gap: SPACING.sm, padding: SPACING.md },
  liste: { gap: 6 },
  ligne: { flexDirection: 'row', gap: SPACING.xs, alignItems: 'flex-start' },
  ligneTexte: { flex: 1, lineHeight: 20 },
  banniere: { width: '100%', aspectRatio: 16 / 7, borderRadius: RADIUS.lg },
  deuxColonnes: { gap: SPACING.lg },
  deuxColonnesLarge: { flexDirection: 'row', alignItems: 'stretch' },
  bloc: { gap: SPACING.sm },
  flex: { flex: 1 },
  apports: { backgroundColor: VERT[50] },
  limite: { gap: 4, marginTop: SPACING.sm, padding: SPACING.md, borderLeftWidth: 4, borderLeftColor: TERRE[600], borderRadius: RADIUS.md, backgroundColor: COLORS.pureWhite },
  lecture: { lineHeight: 22 },
  gras: { fontWeight: '700' },
  basCarte: { marginTop: 'auto' },
  enteteAutres: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: SPACING.sm },
  enteteCentre: { gap: SPACING.xs, alignItems: 'center' },
  centre: { textAlign: 'center' },
  cible: { borderRadius: 24, borderWidth: 2, borderColor: TERRE[600] },
  rubrique: { fontWeight: '800', textTransform: 'uppercase', letterSpacing: 1, marginTop: SPACING.xs },
  etape: { flex: 1, gap: SPACING.xs, padding: SPACING.md, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(18, 76, 52, 0.12)', backgroundColor: COLORS.pureWhite },
  etapeDisponible: { backgroundColor: VERT[800], borderColor: VERT[800] },
  etapeTete: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
  version: { fontFamily: 'serif' },
  statut: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: RADIUS.pill, backgroundColor: 'rgba(138, 91, 34, 0.12)' },
  statutDisponible: { backgroundColor: '#d6a64f' },
  cta: { alignItems: 'center' },
});
