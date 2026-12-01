import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Text } from '@/components/ui';
import { useI18n } from '@/i18n';
import { abonnerEcritures } from '@/services/ecrituresHorsLigne';
import { enAttentePour, type EcritureEnAttente } from '@/services/fileEcritures';
import { COLORS } from '@/theme/colors';
import { RADIUS, SPACING } from '@/theme/space';

/** Créations vers `url` encore sur le téléphone (hors ligne), pour les afficher dans la liste. */
export function useEnAttente(url: string): EcritureEnAttente[] {
  const [file, setFile] = useState<EcritureEnAttente[]>([]);
  useEffect(() => abonnerEcritures(setFile), []);
  return enAttentePour(file, url);
}

/**
 * Bloc « En attente d'envoi » en tête d'une liste (exploitations, parcelles,
 * récoltes) : ce qui a été saisi hors ligne reste visible tant qu'il n'est
 * pas arrivé sur le serveur. Rien n'est affiché si la file est vide.
 */
export function EnAttenteDEnvoi({ url }: { url: string }) {
  const { locale } = useI18n();
  const fr = locale !== 'en';
  const items = useEnAttente(url);
  if (items.length === 0) return null;
  return (
    <View style={styles.bloc} accessibilityRole="summary">
      <Text preset="caption" color={COLORS.slateGray} style={styles.titre}>
        {(fr ? 'En attente d’envoi' : 'Waiting to upload').toUpperCase()}
      </Text>
      {items.map((e) => (
        <View key={e.id} style={styles.ligne}>
          <Ionicons
            name={e.refusDefinitif ? 'alert-circle' : 'cloud-upload-outline'}
            size={16}
            color={e.refusDefinitif ? COLORS.error : COLORS.forestGreen}
          />
          <View style={styles.flex}>
            <Text preset="bodySm" color={COLORS.textPrimary} numberOfLines={2}>{e.libelle}</Text>
            <Text preset="caption" color={COLORS.slateGray} numberOfLines={2}>
              {e.refusDefinitif
                ? `${fr ? 'Refusé' : 'Rejected'} : ${e.erreur ?? ''}`
                : fr
                  ? 'Enregistré sur le téléphone — envoi au retour du réseau'
                  : 'Saved on the phone — sent when back online'}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bloc: { gap: SPACING.xs, padding: SPACING.md, borderRadius: RADIUS.lg, backgroundColor: '#E4EEF8' },
  titre: { letterSpacing: 0.6 },
  ligne: { flexDirection: 'row', gap: SPACING.sm, alignItems: 'flex-start' },
  flex: { flex: 1 },
});
