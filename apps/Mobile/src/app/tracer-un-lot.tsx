import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';

import { PageHeader, PublicShell } from '@/components/public-site/PublicShell';
import { Button, Card, Input, Section, Text } from '@/components/ui';
import { useI18n } from '@/i18n';
import { EXEMPLE_CODE_LOT, estCodeLot, normaliserCodeLot } from '@/lib/codeLot';
import { COLORS, TINTS } from '@/theme/colors';
import { RADIUS, SPACING } from '@/theme/space';

type Locale = 'fr' | 'en';
const T = {
  surtitre: { fr: 'Traçabilité', en: 'Traceability' },
  titre: { fr: 'Tracer un lot', en: 'Trace a lot' },
  sousTitre: {
    fr: 'Saisissez le code inscrit sur l’étiquette du lot (LOT-CD-…) pour vérifier sa provenance publique.',
    en: 'Enter the code printed on the lot label (LOT-CD-…) to check its public origin.',
  },
  dispoTitre: { fr: 'Consultation publique des lots : bientôt disponible', en: 'Public lot lookup: coming soon' },
  dispoTexte: {
    fr: 'La vérification publique d’un lot n’est pas encore ouverte dans cette version d’AgriKonnect. Vous pouvez déjà contrôler la forme du code ; aucune information de lot n’est affichée tant que le service n’est pas ouvert.',
    en: 'Public lot verification is not yet open in this version of AgriKonnect. You can already check the code format; no lot information is shown until the service opens.',
  },
  champ: { fr: 'Code du lot', en: 'Lot code' },
  aide: { fr: 'Exemple : ', en: 'Example: ' },
  verifier: { fr: 'Vérifier', en: 'Check' },
  vide: { fr: 'Saisissez un code de lot.', en: 'Enter a lot code.' },
  format: {
    fr: 'Ce code n’a pas la forme d’un code de lot (LOT-CD-2026-XXXXXXXX).',
    en: 'This is not a valid lot code format (LOT-CD-2026-XXXXXXXX).',
  },
  resultatTitre: { fr: 'Code au bon format', en: 'Valid code format' },
  resultatTexte: {
    fr: 'La consultation publique des informations de ce lot n’est pas encore disponible. Pour toute question sur sa provenance, contactez l’équipe AgriKonnect.',
    en: 'Public lookup of this lot’s information is not yet available. For any question about its origin, contact the AgriKonnect team.',
  },
  contacter: { fr: 'Contacter l’équipe', en: 'Contact the team' },
} as const;

/**
 * « Tracer un lot » (`/tracer-un-lot`) — onglet de la barre basse publique.
 *
 * Le Core API V1 n'expose AUCUNE consultation publique de lot (route publique des lots
 * retirée du périmètre, audit WM-F7 ; la traçabilité certifiée relève d'une
 * version ultérieure). L'écran valide donc seulement la forme du code et affiche
 * clairement l'état de disponibilité : aucun appel réseau, aucune donnée inventée.
 */
export default function TracerUnLot() {
  const { locale } = useI18n();
  const l: Locale = locale === 'en' ? 'en' : 'fr';
  const [saisie, setSaisie] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [codeVerifie, setCodeVerifie] = useState<string | null>(null);

  const verifier = () => {
    const code = normaliserCodeLot(saisie);
    if (!code) {
      setErreur(T.vide[l]);
      setCodeVerifie(null);
      return;
    }
    if (!estCodeLot(code)) {
      setErreur(T.format[l]);
      setCodeVerifie(null);
      return;
    }
    setErreur(null);
    setSaisie(code);
    setCodeVerifie(code);
  };

  return (
    <PublicShell active="tracer-un-lot">
      <PageHeader compact eyebrow={T.surtitre[l]} title={T.titre[l]} subtitle={T.sousTitre[l]} />

      <Section compact background={COLORS.naturalWhite} bare contentStyle={styles.section}>
        <View accessibilityRole="summary" style={styles.dispo} testID="tracer-lot-disponibilite">
          <Ionicons name="information-circle-outline" size={22} color={COLORS.info} style={styles.icone} />
          <View style={styles.dispoCorps}>
            <Text preset="bodyMedium" color={COLORS.textPrimary}>{T.dispoTitre[l]}</Text>
            <Text preset="bodySm" color={COLORS.slateGray}>{T.dispoTexte[l]}</Text>
          </View>
        </View>

        <Card tone="white" style={styles.formulaire}>
          <Input
            label={T.champ[l]}
            value={saisie}
            onChangeText={(v) => {
              setSaisie(v);
              if (erreur) setErreur(null);
              if (codeVerifie) setCodeVerifie(null);
            }}
            error={erreur}
            helper={`${T.aide[l]}${EXEMPLE_CODE_LOT}`}
            icon="qr-code-outline"
            placeholder={EXEMPLE_CODE_LOT}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={60}
            returnKeyType="search"
            onSubmitEditing={verifier}
          />
          <Button label={T.verifier[l]} onPress={verifier} variant="primary" icon="search-outline" fullWidth />
        </Card>

        {codeVerifie ? (
          <Card tone="pale" style={styles.resultat} testID="tracer-lot-resultat">
            <View style={styles.resultatTete}>
              <Ionicons name="checkmark-circle-outline" size={20} color={COLORS.forestGreen} />
              <Text preset="bodyMedium" color={COLORS.forestGreen}>{T.resultatTitre[l]}</Text>
            </View>
            <Text preset="bodyMedium" color={COLORS.textPrimary} selectable>{codeVerifie}</Text>
            <Text preset="bodySm" color={COLORS.slateGray}>{T.resultatTexte[l]}</Text>
            <Button label={T.contacter[l]} variant="outline" size="sm" icon="mail-outline" onPress={() => router.navigate('/contact' as never)} />
          </Card>
        ) : null}
      </Section>
    </PublicShell>
  );
}

const styles = StyleSheet.create({
  section: { paddingTop: 32, paddingBottom: 56, gap: SPACING.lg },
  dispo: {
    flexDirection: 'row',
    gap: SPACING.md,
    padding: SPACING.lg,
    borderRadius: RADIUS.md,
    backgroundColor: TINTS.infoBg,
    borderWidth: 1,
    borderColor: COLORS.lightBorder,
  },
  dispoCorps: { flex: 1, gap: SPACING.xs },
  icone: { marginTop: 2 },
  formulaire: { gap: SPACING.md },
  resultat: { gap: SPACING.sm },
  resultatTete: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
});
