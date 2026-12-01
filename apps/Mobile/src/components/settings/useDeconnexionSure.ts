import { Alert } from 'react-native';
import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';

import { useI18n } from '@/i18n';
import { listerEcritures, rejouerEcritures } from '@/services/ecrituresHorsLigne';
import { useAuthStore } from '@/store/auth';

/**
 * Déconnexion SÛRE, partagée par les Paramètres et le Profil (bloc Sécurité,
 * comme le Web /app/profile). Les saisies hors ligne pas encore arrivées
 * appartiennent au compte : la déconnexion les efface du téléphone. On tente
 * donc un dernier envoi, puis on prévient s'il en reste.
 */
export function useDeconnexionSure() {
  const { t, locale } = useI18n();
  const logout = useAuthStore((state) => state.logout);
  const fr = locale === 'fr';
  const mutation = useMutation({
    mutationFn: logout,
    onSuccess: () => router.replace('/auth/login'),
  });

  const demander = async () => {
    await rejouerEcritures().catch(() => undefined);
    const restantes = (await listerEcritures()).length;
    if (restantes === 0) {
      mutation.mutate();
      return;
    }
    Alert.alert(
      fr ? 'Envois en attente' : 'Pending uploads',
      fr
        ? `${restantes} saisie(s) faite(s) hors ligne ne sont pas encore arrivées sur le serveur. Se déconnecter les supprimera du téléphone.`
        : `${restantes} offline entr(y/ies) have not reached the server yet. Signing out will delete them from this phone.`,
      [
        { text: t('common.cancel'), style: 'cancel' },
        { text: fr ? 'Se déconnecter quand même' : 'Sign out anyway', style: 'destructive', onPress: () => mutation.mutate() },
      ],
    );
  };

  return { demander, enCours: mutation.isPending, erreur: mutation.error };
}
