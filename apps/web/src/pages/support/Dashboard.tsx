import { Link } from 'react-router-dom';

import { AuthGate, Button, Card, Section, Text } from '@/components/ui';
import { useAuthStore } from '@/store/auth';

export default function SupportDashboard() {
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated');

  return (
    <Section>
      <AuthGate isAuthenticated={isAuthenticated} title="Assistance & Support" icon="🎧">
        <div style={{ maxWidth: 900, margin: '0 auto' }}>
          <Text preset="h1">Espace Assistance & Support V1</Text>
          <Card tone="white" style={{ marginTop: 20, borderLeft: '4px solid #BC4749' }}>
            <Text preset="bodyMd" color="#1B4332">
              Votre profil agent et vos notifications système sont actifs. Le module complet de gestion des files de tickets et résolutions sera activé lors du déploiement de la V2.
            </Text>
          </Card>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 20 }}>
            <Link to="/app/profile"><Button label="Mon profil" variant="outline" /></Link>
            <Link to="/app/notifications"><Button label="Notifications" variant="outline" /></Link>
          </div>
        </div>
      </AuthGate>
    </Section>
  );
}
