import { useState, type ReactNode } from 'react';
import { Linking, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';

import { PageHeader, PublicShell } from '@/components/public-site/PublicShell';
import { Button, Card, ErrorState, FilterChip, Input, Reveal, Section, Text, TextArea } from '@/components/ui';
import {
  COORDONNEES_OFFICIELLES,
  LIBELLES_CONTACT as L,
  OBJETS_CONTACT,
  tx,
  validerContact,
  type ErreursContact,
  type ValeursContact,
} from '@/lib/contenu-public';
import { useI18n } from '@/i18n';
import { publicApi } from '@/services/api/endpoints';
import { COLORS } from '@/theme/colors';
import { RADIUS, SPACING } from '@/theme/space';

const VIDE: ValeursContact = { fullName: '', email: '', phone: '', subject: '', message: '' };

/**
 * Contact direct AgriKonnect Africa (`/contact`), sans compte — parité Web `/public/contact`.
 *
 * Hero officiel (`PageHeader` vert forêt, bouton « ← Retour à l'accueil »), puis
 * coordonnées officielles et formulaire, empilés (côte à côte sur grand écran).
 * Envoi : `POST /public/contact` — enregistré en base et transmis à l'équipe.
 * Textes et validation partagés avec le Web (`lib/contenu-public.ts`).
 *
 * Écrire à un producteur reste possible depuis sa fiche publique (PUB-06).
 */
export default function Contact() {
  const { locale } = useI18n();
  const { width } = useWindowDimensions();
  const large = width >= 900;
  const [valeurs, setValeurs] = useState<ValeursContact>(VIDE);
  const [erreurs, setErreurs] = useState<ErreursContact>({});

  const envoi = useMutation({
    mutationFn: () => publicApi.contact({
      fullName: valeurs.fullName.trim(),
      email: valeurs.email.trim(),
      phone: valeurs.phone.trim() || undefined,
      subject: valeurs.subject as Exclude<ValeursContact['subject'], ''>,
      message: valeurs.message.trim(),
      // Pot de miel : toujours vide depuis l'application (validation côté serveur).
      website: '',
    }),
    onSuccess: () => {
      setValeurs(VIDE);
      setErreurs({});
    },
  });

  const changer = (champ: keyof ValeursContact) => (valeur: string) => {
    setValeurs((courant) => ({ ...courant, [champ]: valeur }));
    if (erreurs[champ]) setErreurs((courant) => ({ ...courant, [champ]: undefined }));
  };

  const soumettre = () => {
    const trouvees = validerContact(valeurs);
    setErreurs(trouvees);
    if (Object.keys(trouvees).length > 0) return;
    envoi.mutate();
  };

  const erreur = (champ: keyof ValeursContact) => (erreurs[champ] ? tx(erreurs[champ]!, locale) : null);

  return (
    <PublicShell active="contact">
      <PageHeader compact eyebrow={tx(L.surtitre, locale)} title={tx(L.titre, locale)} subtitle={tx(L.sousTitre, locale)}>
        <Pressable accessibilityRole="link" onPress={() => router.push('/accueil' as never)} style={styles.retourHero}>
          <Text preset="bodyMedium" color="#ffffff">{tx(L.retourAccueil, locale)}</Text>
        </Pressable>
      </PageHeader>

      <Section compact background={COLORS.naturalWhite} bare contentStyle={styles.section}>
        <View style={[styles.disposition, large ? styles.dispositionLarge : null]}>
          {/* 1. Coordonnées officielles */}
          <Reveal variant="left" style={large ? styles.colonneCoordonnees : null}>
            <Card tone="forest" style={styles.coordonnees}>
              <Text preset="h3" color="#ffffff">{tx(L.coordonneesTitre, locale)}</Text>
              <Coordonnee icone="location-outline" titre={tx(L.adresse, locale)}>
                <Text preset="body" color="#ffffff">{tx(COORDONNEES_OFFICIELLES.adresse, locale)}</Text>
              </Coordonnee>
              <Coordonnee icone="mail-outline" titre={tx(L.email, locale)}>
                <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(`mailto:${COORDONNEES_OFFICIELLES.email}`)}>
                  <Text preset="bodyMedium" color="#ffffff" style={styles.souligne}>{COORDONNEES_OFFICIELLES.email}</Text>
                </Pressable>
              </Coordonnee>
              <Coordonnee icone="time-outline" titre={tx(L.horaires, locale)}>
                <Text preset="body" color="#ffffff">{tx(COORDONNEES_OFFICIELLES.horaires, locale)}</Text>
              </Coordonnee>
              <View style={styles.liens}>
                <Text preset="overline" color="rgba(255,255,255,0.75)">{tx(L.liensTitre, locale)}</Text>
                <LienUtile libelle={tx(L.inscription, locale)} vers="/auth/register" />
                <LienUtile libelle={tx(L.opportunites, locale)} vers="/opportunites" />
                <LienUtile libelle={tx(L.producteur, locale)} vers="/farmers" />
              </View>
            </Card>
          </Reveal>

          {/* 2. Formulaire sans compte */}
          <Reveal index={1} variant="right" style={large ? styles.colonneFormulaire : null}>
            <Card tone="white" style={styles.formulaire}>
              <Text preset="h3" color={COLORS.textPrimary}>{tx(L.formulaireTitre, locale)}</Text>
              <Text preset="bodySm" color={COLORS.slateGray}>{tx(L.formulaireSousTitre, locale)}</Text>

              {envoi.isSuccess ? (
                <View accessibilityRole="alert" style={styles.succes}>
                  <View style={styles.succesTete}>
                    <Ionicons name="checkmark-circle" size={22} color={COLORS.success} />
                    <Text preset="h3" color={COLORS.forestGreen}>{tx(L.succesTitre, locale)}</Text>
                  </View>
                  <Text preset="body" color={COLORS.textPrimary}>{tx(L.succesTexte, locale)}</Text>
                  <Button label={tx(L.nouveauMessage, locale)} variant="outline" size="sm" onPress={() => envoi.reset()} />
                </View>
              ) : (
                <>
                  <Input
                    label={tx(L.champNom, locale)}
                    value={valeurs.fullName}
                    onChangeText={changer('fullName')}
                    error={erreur('fullName')}
                    icon="person-outline"
                    autoCapitalize="words"
                    maxLength={160}
                  />
                  <Input
                    label={tx(L.champEmail, locale)}
                    value={valeurs.email}
                    onChangeText={changer('email')}
                    error={erreur('email')}
                    icon="mail-outline"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoComplete="email"
                    maxLength={254}
                  />
                  <Input
                    label={tx(L.champTelephone, locale)}
                    optionalLabel={tx(L.facultatif, locale)}
                    value={valeurs.phone}
                    onChangeText={changer('phone')}
                    error={erreur('phone')}
                    icon="call-outline"
                    keyboardType="phone-pad"
                    placeholder="+243 …"
                    maxLength={30}
                  />
                  <View style={styles.objet}>
                    <Text preset="bodyMedium" color={COLORS.textPrimary}>{tx(L.champObjet, locale)}</Text>
                    <View style={styles.objets}>
                      {OBJETS_CONTACT.map((objet) => (
                        <FilterChip
                          key={objet.id}
                          label={tx(objet.libelle, locale)}
                          active={valeurs.subject === objet.id}
                          onPress={() => changer('subject')(objet.id)}
                        />
                      ))}
                    </View>
                    {erreurs.subject ? <Text preset="caption" color={COLORS.error}>{erreur('subject')}</Text> : null}
                  </View>
                  <TextArea
                    label={tx(L.champMessage, locale)}
                    value={valeurs.message}
                    onChangeText={changer('message')}
                    error={erreur('message')}
                    helper={tx(L.aideMessage, locale)}
                    maxLength={5000}
                    minHeight={140}
                  />

                  {envoi.isError ? <ErrorState error={envoi.error} /> : null}

                  <Button
                    label={envoi.isPending ? tx(L.envoi, locale) : tx(L.envoyer, locale)}
                    onPress={soumettre}
                    variant="primary"
                    icon="send-outline"
                    fullWidth
                    loading={envoi.isPending}
                    disabled={envoi.isPending}
                  />
                  <Text preset="caption" color={COLORS.slateGray}>{tx(L.confidentialite, locale)}</Text>
                </>
              )}
            </Card>
          </Reveal>
        </View>
      </Section>
    </PublicShell>
  );
}

function Coordonnee({ icone, titre, children }: { icone: keyof typeof Ionicons.glyphMap; titre: string; children: ReactNode }) {
  return (
    <View style={styles.coordonnee}>
      <Ionicons name={icone} size={20} color="#ffffff" style={styles.icone} />
      <View style={styles.coordonneeCorps}>
        <Text preset="overline" color="rgba(255,255,255,0.75)">{titre}</Text>
        {children}
      </View>
    </View>
  );
}

function LienUtile({ libelle, vers }: { libelle: string; vers: string }) {
  return (
    <Pressable accessibilityRole="link" onPress={() => router.push(vers as never)} style={styles.lien}>
      <Ionicons name="arrow-forward" size={16} color="#ffffff" />
      <Text preset="bodyMedium" color="#ffffff">{libelle}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { paddingTop: 32, paddingBottom: 56 },
  retourHero: {
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.45)',
    borderRadius: 999,
    marginTop: SPACING.md,
  },
  disposition: { gap: SPACING.lg },
  dispositionLarge: { flexDirection: 'row', alignItems: 'flex-start' },
  colonneCoordonnees: { flex: 1 },
  colonneFormulaire: { flex: 1.4 },
  coordonnees: { gap: SPACING.lg },
  coordonnee: { flexDirection: 'row', gap: SPACING.md, alignItems: 'flex-start' },
  coordonneeCorps: { flex: 1, gap: 2 },
  icone: { marginTop: 2 },
  souligne: { textDecorationLine: 'underline' },
  liens: { gap: SPACING.sm, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.18)', paddingTop: SPACING.md },
  lien: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, minHeight: 44 },
  formulaire: { gap: SPACING.md },
  objet: { gap: SPACING.sm },
  objets: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  succes: {
    gap: SPACING.md,
    padding: SPACING.lg,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.paleGreen,
  },
  succesTete: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
});
