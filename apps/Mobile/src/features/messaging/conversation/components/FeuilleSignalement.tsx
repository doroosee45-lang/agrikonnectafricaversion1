import { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { Button, Text } from '@/components/ui';
import { useI18n } from '@/i18n';
import { blocksApi, messagingApi } from '@/services/api/endpoints';
import { COLORS } from '@/theme/colors';
import { RADIUS, SPACING } from '@/theme/space';

import { construireSignalement, MOTIFS_SIGNALEMENT, peutBloquer, PRECISION_MAX, type CodeMotif } from '../../moderation';

/**
 * AG-02 / P-02 — signalement d'un message reçu (appui long sur la bulle) et
 * blocage de son expéditeur.
 *  - `POST /messaging/messages/:id/report` : `{ reason, details? }`, l'un des
 *    six motifs R-3 ; un doublon (`replayed`) est un succès ; 404 si le message
 *    n'est plus visible ; 422 si le motif est refusé ;
 *  - `POST /messaging/blocks` : blocage individuel de l'expéditeur, confirmé.
 * Parité Web : pages/app/Messages.tsx (features/messaging/moderation.ts).
 */
export function FeuilleSignalement({
  messageId,
  senderId,
  moi,
  apercu,
  onFermer,
}: {
  messageId: string | null;
  senderId?: string | null;
  moi?: string | null;
  apercu: string;
  onFermer: () => void;
}) {
  const { locale } = useI18n();
  const fr = locale !== 'en';
  const qc = useQueryClient();
  const [code, setCode] = useState<CodeMotif>('SPAM');
  const [precision, setPrecision] = useState('');
  const corps = construireSignalement(code, precision);
  const bloquable = peutBloquer(senderId, moi);

  const fermer = () => {
    setCode('SPAM');
    setPrecision('');
    onFermer();
  };

  const envoi = useMutation({
    mutationFn: (payload: { reason: string; details?: string }) => messagingApi.reportMessage(messageId as string, payload),
    onSuccess: () => {
      fermer();
      Alert.alert(
        fr ? 'Signalement envoyé' : 'Report sent',
        fr ? 'Signalement transmis à la modération. Le message est conservé pour analyse.' : 'Report sent to moderation. The message is kept for review.',
      );
    },
    onError: (err) => {
      const status = (err as { status?: number }).status;
      const detail =
        status === 404
          ? fr ? 'Ce message n’est plus disponible.' : 'This message is no longer available.'
          : status === 422
            ? fr ? 'Motif refusé. Choisis l’un des motifs proposés.' : 'Reason refused. Choose one of the listed reasons.'
            : fr ? 'Vérifie ta connexion puis réessaie.' : 'Check your connection and try again.';
      Alert.alert(fr ? 'Signalement non envoyé' : 'Report not sent', detail);
    },
  });

  // P-02 (DN-4.1) — blocage individuel de l'expéditeur, après confirmation.
  const blocage = useMutation({
    mutationFn: () => blocksApi.block(senderId as string),
    onSuccess: () => {
      fermer();
      void qc.invalidateQueries({ queryKey: ['messaging'] });
      Alert.alert(fr ? 'Utilisateur bloqué.' : 'User blocked.');
    },
    onError: () => Alert.alert(fr ? 'Blocage impossible' : 'Blocking failed', fr ? 'Vérifie ta connexion puis réessaie.' : 'Check your connection and try again.'),
  });
  const confirmerBlocage = () =>
    Alert.alert(
      fr ? 'Bloquer l’expéditeur' : 'Block sender',
      fr
        ? 'Bloquer cet utilisateur ? Vous ne verrez plus ses messages. Vous pourrez le débloquer à tout moment depuis la liste des utilisateurs bloqués.'
        : 'Block this user? You will no longer see their messages. You can unblock them at any time from the blocked users list.',
      [
        { text: fr ? 'Annuler' : 'Cancel', style: 'cancel' },
        { text: fr ? 'Confirmer le blocage' : 'Confirm blocking', style: 'destructive', onPress: () => blocage.mutate() },
      ],
    );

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
            maxLength={PRECISION_MAX}
            multiline
            placeholder={fr ? 'Précision (obligatoire pour « Autre motif »)' : 'Details (required for “Other reason”)'}
            accessibilityLabel={fr ? 'Précision du signalement' : 'Report details'}
            style={styles.saisie}
          />
          <Button
            label={fr ? 'Envoyer le signalement' : 'Send report'}
            onPress={() => corps && messageId && envoi.mutate(corps)}
            disabled={!corps || envoi.isPending}
            loading={envoi.isPending}
          />
          {bloquable ? (
            <Button
              label={fr ? 'Bloquer l’expéditeur' : 'Block sender'}
              variant="outline"
              onPress={confirmerBlocage}
              disabled={blocage.isPending}
              loading={blocage.isPending}
            />
          ) : null}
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
