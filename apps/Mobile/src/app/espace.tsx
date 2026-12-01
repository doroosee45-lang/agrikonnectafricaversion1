import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';

import { AppHeader } from '@/components/app/AppHeader';
import {
  AuthGate,
  Button,
  ErrorState,
  LoadingState,
  MobileHorizonAreaCard,
  MobileHorizonDonutCard,
  MobileHorizonOverviewCard,
  MobileHorizonTrackCard,
  Screen,
  Section,
} from '@/components/ui';
import type { MobileHorizonKpi, MobileHorizonTrack } from '@/components/ui';
import { useI18n } from '@/i18n';
import { formatNumber } from '@/lib/format';
import { aProfilProfessionnel, getUserSettingsRoute, resolveActiveContext } from '@/lib/redirects';
import { raccourciAutorise, serieMensuelle, valeurTuile } from '@/lib/tableau-de-bord';
import { authApi, dashboardApi, messagingApi, notificationApi, verificationApi } from '@/services/api/endpoints';
import { queryKeys } from '@/services/query';
import { useAuthStore } from '@/store/auth';
import { COLORS } from '@/theme/colors';
import { SPACING } from '@/theme/space';

/**
 * ESPACE MEMBRE — tableau de bord (/espace), miroir de /app sur le Web
 * (apps/web/src/pages/app/Dashboard.tsx), bloc par bloc :
 *  1. Vue d'ensemble : complétude, conversations, notifications, surface & dossiers ;
 *  2. Conversations actives ;
 *  3. Raccourcis & indicateurs (parcelles, cultures, fils, vérifications) ;
 *  4. État du dossier (anneau) ;
 *  5. Activité mensuelle du compte (notifications horodatées).
 * Mêmes sources : GET /me (complétude adaptée au rôle), GET /dashboard,
 * conversations, notifications, vérifications. Rôles servis : acheteur,
 * fournisseur, transporteur, agronome, laboratoire, investisseur, agent
 * d'appui, client API, utilisateur public (et les rôles sans espace métier).
 * Aucune tuile « Commandes » : le Backend V1 n'expose pas /orders.
 * Le PROFIL est un écran distinct (/profil).
 */
export default function EspaceMembre() {
  const { t, locale } = useI18n();
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated');
  const user = useAuthStore((state) => state.user);
  const permissions = useAuthStore((state) => state.permissions);
  const roles = resolveActiveContext(user).roles;

  const me = useQuery({
    queryKey: queryKeys.me,
    queryFn: () => authApi.me().then((r) => r.data),
    enabled: isAuthenticated,
  });
  const dashboard = useQuery({
    queryKey: queryKeys.dashboard.farmer,
    queryFn: () => dashboardApi.farmer().then((r) => r.data as Record<string, unknown>),
    enabled: isAuthenticated,
    retry: false,
  });
  // Mêmes clés de cache que les écrans Messages, Notifications et Vérifications : consultable hors ligne.
  const conversations = useQuery({
    queryKey: queryKeys.messaging.conversations,
    queryFn: () => messagingApi.conversations({ limit: 80 }).then((r) => r.data),
    enabled: isAuthenticated,
    retry: false,
  });
  const notifications = useQuery({
    queryKey: queryKeys.notifications.list({ limit: 15 }),
    queryFn: () => notificationApi.list({ limit: 15 }).then((r) => r.data),
    enabled: isAuthenticated,
    retry: false,
  });
  const verifications = useQuery({
    queryKey: queryKeys.verifications.mine,
    queryFn: () => verificationApi.mine().then((r) => r.data),
    enabled: isAuthenticated,
    retry: false,
  });

  // Tuiles `{ value, unit, source }` du Backend (Number(tuile) valait toujours 0).
  const tiles = ((dashboard.data ?? {}).tiles ?? {}) as Record<string, unknown>;
  const surfaceHa = valeurTuile(tiles.totalAreaHa);
  const parcelles = valeurTuile(tiles.plots);
  const cultures = valeurTuile(tiles.activeCrops);
  const convItems = conversations.data?.items ?? [];
  const unreadMessages = conversations.data?.totalUnread ?? 0;
  const notifItems = notifications.data?.items ?? [];
  const unreadNotifs = notifications.data?.unreadCount ?? 0;
  const verifCount = (verifications.data ?? []).length;
  // Complétude de /me : critères adaptés au rôle (comme le Web, barre latérale et profil).
  const completeness = me.data?.completeness;
  const faits = completeness?.done ?? 0;
  const total = completeness?.total ?? 0;
  const pourcentage = total > 0 ? Math.round((faits / total) * 100) : 0;

  const conversationsRecentes: MobileHorizonTrack[] = useMemo(
    () =>
      convItems.slice(0, 4).map((c) => {
        const sujet = c.subjectType ?? 'DISCUSSION';
        return {
          id: c.id,
          code: `${sujet.slice(0, 5)}-${c.id.slice(0, 4).toUpperCase()}`,
          subtitle: t('ui.nonLuS', { unread: c.unread }),
          statusLabel: c.unread > 0 ? t('ui.nouveau') : t('ui.suivi'),
          tone: c.unread > 0 ? 'amber' : 'green',
          leftCode: sujet,
          rightCode: t('ui.messagerie'),
          progressPct: c.unread > 0 ? 50 : 100,
          icon: 'chatbubbles-outline',
          onPress: () => router.push(`/messages/${c.id}` as never),
        };
      }),
    [convItems, t],
  );

  const activite = useMemo(() => serieMensuelle(notifItems, (n) => n.createdAt), [notifItems]);

  // Raccourcis : un raccourci n'ouvre un écran que si le compte peut le lire
  // (un acheteur n'a pas `plots.read` : l'écran serait refusé par le serveur).
  const vers = (permission: string | undefined, route: string) =>
    raccourciAutorise(permission, permissions) ? () => router.push(route as never) : undefined;
  const raccourcis: MobileHorizonKpi[] = [
    {
      id: 'a-farms',
      label: t('ui.parcellesRattachees'),
      value: formatNumber(parcelles, locale),
      subtitle: t('ui.parcelles'),
      tone: 'green',
      icon: 'map-outline',
      onPress: vers('plots.read', '/farmer/plots'),
    },
    {
      id: 'a-crops',
      label: t('ui.culturesSuivies'),
      value: formatNumber(cultures, locale),
      subtitle: t('ui.productions'),
      tone: 'blue',
      icon: 'leaf-outline',
      onPress: vers('productions.read', '/farmer/productions'),
    },
    {
      id: 'a-msg',
      label: t('ui.filsDeDiscussion'),
      value: formatNumber(convItems.length, locale),
      subtitle: t('ui.messagerie'),
      tone: 'amber',
      icon: 'chatbubbles-outline',
      onPress: vers(undefined, '/messages'),
    },
    {
      id: 'a-ver',
      label: t('ui.demandesVerification'),
      value: formatNumber(verifCount, locale),
      subtitle: t('ui.mesVerifications'),
      tone: 'green',
      icon: 'shield-checkmark-outline',
      onPress: vers(undefined, '/verification'),
    },
  ];

  const chargement = me.isLoading && conversations.isLoading;

  return (
    <Screen background={COLORS.naturalWhite}>
      <AppHeader title={t('ui.monEspaceAgrikonnect')} subtitle={t('ui.vueDEnsembleDeVotreCompte')} back={false} />
      <Section bare contentStyle={styles.section}>
        <AuthGate isAuthenticated={isAuthenticated} title={t('ui.monEspaceAgrikonnect')} icon="grid-outline">
          {chargement ? (
            <LoadingState count={2} height={120} />
          ) : me.isError && conversations.isError ? (
            <ErrorState error={me.error} onRetry={() => void me.refetch()} />
          ) : (
            <View style={styles.stack}>
              <MobileHorizonOverviewCard
                title={t('ui.vueDEnsembleDeVotreCompte')}
                items={[
                  {
                    id: 'completude',
                    label: t('ui.completudeVerification'),
                    value: total > 0 ? `${faits}/${total}` : '—',
                    // Pas de pastille : elle écrasait la valeur sur un écran étroit ; le % passe en sous-titre.
                    subtitle: total > 0 ? `${pourcentage}% · ${t('ui.monProfil')}` : t('ui.monProfil'),
                    tone: total > 0 && faits >= total ? 'green' : 'amber',
                    icon: 'shield-outline',
                    onPress: () => router.push('/profil' as never),
                  },
                  {
                    id: 'messages',
                    label: t('ui.conversationsMetier'),
                    value: formatNumber(convItems.length, locale),
                    subtitle: t('ui.messageSNonLuS', { unreadMessages: formatNumber(unreadMessages, locale) }),
                    badge: unreadMessages > 0 ? t('ui.nouv', { unreadMessages }) : t('ui.aJour'),
                    tone: unreadMessages > 0 ? 'amber' : 'blue',
                    icon: 'chatbubbles-outline',
                    onPress: () => router.push('/messages' as never),
                  },
                  {
                    id: 'notifs',
                    label: t('ui.notificationsSysteme'),
                    value: formatNumber(unreadNotifs, locale),
                    subtitle: t('ui.evenementSRecents', { length: formatNumber(notifItems.length, locale) }),
                    badge: unreadNotifs > 0 ? t('ui.aLire') : t('ui.nothingToReport'),
                    tone: unreadNotifs > 0 ? 'amber' : 'green',
                    icon: 'notifications-outline',
                    onPress: () => router.push('/notifications' as never),
                  },
                  {
                    id: 'dossiers',
                    label: t('ui.surfaceDossiers'),
                    value: `${formatNumber(surfaceHa, locale, surfaceHa % 1 === 0 ? 0 : 1)} ha`,
                    subtitle: t('ui.parcelleSVerif', {
                      value: formatNumber(parcelles, locale),
                      verifCount: formatNumber(verifCount, locale),
                    }),
                    tone: 'green',
                    icon: 'shield-checkmark-outline',
                    onPress: () => router.push('/verification' as never),
                  },
                ]}
              />

              <MobileHorizonTrackCard
                title={t('ui.conversationsActives')}
                items={conversationsRecentes}
                emptyMessage={t('ui.aucuneConversation')}
              />

              <MobileHorizonOverviewCard title={t('ui.raccourcisIndicateurs')} items={raccourcis} />

              <MobileHorizonDonutCard
                title={t('ui.etatDuDossierCompte')}
                totalValue={total > 0 ? `${faits}/${total}` : '—'}
                totalLabel={t('ui.criteres')}
                segments={[
                  { label: t('ui.criteresValides'), value: faits, tone: 'green' },
                  { label: t('ui.restants'), value: Math.max(0, total - faits), tone: 'amber' },
                  { label: t('ui.verifications'), value: verifCount, tone: 'blue' },
                ]}
              />

              <MobileHorizonAreaCard
                title={t('ui.activiteMensuelleDuCompte')}
                seriesLabel={t('ui.evenements')}
                points={activite}
                emptyMessage={t('ui.aucuneActiviteHorodateeRecenteSurVotre')}
              />

              {/* Raccourcis de l'espace : chaque bouton ouvre un écran réel. */}
              <View style={styles.raccourcis}>
                <Button label={t('ui.monProfilSecurite')} icon="person-outline" variant="outline" onPress={() => router.push('/profil' as never)} fullWidth />
                {aProfilProfessionnel(roles) ? (
                  <Button label="Profil professionnel" icon="briefcase-outline" variant="outline" onPress={() => router.push('/professional/profile' as never)} fullWidth />
                ) : null}
                <Button label={t('ui.mesVerifications')} icon="shield-checkmark-outline" variant="outline" onPress={() => router.push('/verification' as never)} fullWidth />
                <Button
                  label={t('ui.parametres_ef8f0')}
                  icon="settings-outline"
                  variant="ghost"
                  onPress={() => router.push(getUserSettingsRoute(roles, permissions) as never)}
                  fullWidth
                />
              </View>
            </View>
          )}
        </AuthGate>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { paddingTop: SPACING.sm, paddingBottom: SPACING.xxl, gap: SPACING.md },
  stack: { gap: SPACING.md },
  raccourcis: { gap: SPACING.sm },
});
