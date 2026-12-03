import { useLocalSearchParams } from 'expo-router';

import { PageFiliere } from '@/components/public-site/contenu/PagesContenu';

/** Page de lecture d'une filière (parité Web `/public/filieres/:slug`). */
export default function FiliereDetail() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  return <PageFiliere slug={String(slug ?? '')} />;
}
