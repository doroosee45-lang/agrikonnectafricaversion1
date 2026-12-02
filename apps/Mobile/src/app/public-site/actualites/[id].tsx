import { useLocalSearchParams } from 'expo-router';

import { PageLectureActualite } from '@/components/public-site/actualites/Actualites';

/** Miroir `/public-site/actualites/:slug` : même page que `/actualites/:slug`. */
export default function PublicSiteActualiteDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PageLectureActualite slug={String(id ?? '')} base="/public-site/actualites" />;
}
