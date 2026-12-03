import { useLocalSearchParams } from 'expo-router';

import { PageOpportunites } from '@/components/public-site/contenu/PagesContenu';

/** Opportunités V1 → V10 (parité Web `/public/opportunites`) ; `?profil=` met en avant un profil. */
export default function Opportunites() {
  const { profil } = useLocalSearchParams<{ profil?: string }>();
  return <PageOpportunites profil={typeof profil === 'string' ? profil : undefined} />;
}
