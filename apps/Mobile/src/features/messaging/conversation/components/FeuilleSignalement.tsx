import { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useMutation } from '@tanstack/react-query';

import { Button, Text } from '@/components/ui';
import { useI18n } from '@/i18n';
import { messagingApi } from '@/services/api/endpoints';
import { COLORS } from '@/theme/colors';
import { RADIUS, SPACING } from '@/theme/space';

import { composerMotif, MOTIFS_SIGNALEMENT, MOTIF_MAX, type CodeMotif } from '../../moderation';

/**
 * AG-02 — signalement d'un message reçu (appui long sur la bulle).
 * Route serveur existante : `POST /messaging/messages/:id/report` (motif de 5 à
 * 500 caractères, participant de la conversation seulement). Parité Web :
 * pages/app/Messages.tsx, mêmes motifs (features/messaging/moderation.ts).
 */
export function FeuilleSignalement({ messageId, apercu, onFermer }: { messageId: string | null; apercu: string; onFermer: () => void }) {
  const { locale } = useI18n();
  const fr = locale !== 'en';
  const [code, setCode] = useState<CodeMotif>('SPAM');
  const [precision, setPrecision] = useState('');
  const motif = composerMotif(code, precision);

  const fermer = () => {
    setCode('SPAM');
    setPrecision('');
    onFermer();
  };

  const envoi = useMutation({
    mutationFn: (reason: string) => messagingApi.reportMessage(messageId as string, { reason }),
    onSuccess: () => {
      fermer();
      Alert.alert(
        fr ? 'Signalement envoyé' : 'Report sent',
        fr ? 'Signalement transmis à la modération. Le message est conservé pour analyse.' : 'Report sent to moderation. The message is kept for review.',
      );
    },
    onError: () =>
      Alert.alert(fr ? 'Signalement non envoyé' : 'Report not sent', fr ? 'Vérifie ta connexion puis réessaie.' : 'Check your connection and try again.'),
  });

  return (
    <Modal visible={Boolean(messageId)} transparent animationType="slide" onRequestClose={fermer}>
      <View style={styles.fond}>
        <View style={styles.feuille}>
          <View style={styles.entete}>
            <Text preset="h3" color={COLORS.forestGreen}>{fr ? 'Signaler ce message' : 'Report this message'}</Text>
            <Pressable onPress={fermer} accessibilityRole="button" accessibilityLabel={fr ? 'Annuler' : 'Cancel'} hitSlop={10}>
              <Ionicons name="close" size={24} color={COLORS.slateGray} />
            </Pressable>
          </View>
          <Text preset="caption" color={COLORS.slateGray} numberOfLines={2}>« {apercu.slice(0, 120)} »</Text>
          <ScrollView style={styles.liste} keyboardShouldPersistTaps="handled">
            {MOTIFS_SIGNALEMENT.map((m) => {
              const choisi = m.code === code;
              return (
                <Pressable
                  key={m.code}
                  onPress={() => setCode(m.code)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: choisi }}
                  style={[styles.motif, choisi && styles.motifChoisi]}
                >
                  <Ionicons name={choisi ? 'radio-button-on' : 'radio-button-off'} size={18} color={COLORS.forestGreen} />
                  <Text preset="bodySm" color={COLORS.textPrimary}>{fr ? m.fr : m.en}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <TextInput
            value={precision}
            onChangeText={setPrecision}
            maxLength={MOTIF_MAX - 60}
            multiline
            placeholder={fr ? 'Précision (obligatoire pour « Autre motif »)' : 'Details (required for “Other reason”)'}
            accessibilityLabel={fr ? 'Précision du signalement' : 'Report details'}
            style={styles.saisie}
          />
          <Button
            label={fr ? 'Envoyer le signalement' : 'Send report'}
            onPress={() => motif && messageId && envoi.mutate(motif)}
            disabled={!motif || envoi.isPending}
            loading={envoi.isPending}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fond: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  feuille: { backgroundColor: COLORS.pureWhite, borderTopLeftRadius: RADIUS.lg, borderTopRightRadius: RADIUS.lg, padding: SPACING.lg, gap: SPACING.sm },
  entete: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  liste: { maxHeight: 260 },
  motif: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, paddingVertical: SPACING.sm, paddingHorizontal: SPACING.xs, borderRadius: RADIUS.md },
  motifChoisi: { backgroundColor: COLORS.paleGreen },
  saisie: { minHeight: 64, borderWidth: 1, borderColor: '#E2E8F0', borderRadius: RADIUS.md, padding: SPACING.sm, textAlignVertical: 'top' },
});
