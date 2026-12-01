import { router } from 'expo-router';

import { AppHeader } from '@/components/app/AppHeader';
import { AuthGate, Button, Card, Screen, Section, Text } from '@/components/ui';
import { useAuthStore } from '@/store/auth';
import { COLORS } from '@/theme/colors';
import { SPACING } from '@/theme/space';

export default function SupportDashboard() {
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated');

  return (
    <Screen background={COLORS.naturalWhite}>
      <AppHeader title="Assistance & Support" subtitle="Espace agent" />
      <Section bare contentStyle={styles.section}>
        <AuthGate isAuthenticated={isAuthenticated} title="Assistance & Support" icon="headset-outline">
          <Card tone="white" style={styles.notice}>
            <Text preset="h3" color={COLORS.livingGreen}>Espace Assistance & Support V1</Text>
            <Text preset="bodySm" color={COLORS.textPrimary}>
              Votre profil agent et vos notifications système sont actifs. Le module complet de gestion des files de tickets et résolutions sera activé lors du déploiement de la V2.
            </Text>
          </Card>
          <Button label="Mon profil" variant="outline" icon="person-outline" onPress={() => router.push('/profil')} />
          <Button label="Notifications" variant="outline" icon="notifications-outline" onPress={() => router.push('/notifications')} />
        </AuthGate>
      </Section>
    </Screen>
  );
}

const styles = {
  section: { paddingHorizontal: SPACING.lg, paddingTop: SPACING.sm, paddingBottom: SPACING.xxl, gap: SPACING.md },
  notice: { gap: SPACING.sm, borderLeftWidth: 4, borderLeftColor: '#BC4749' },
};
