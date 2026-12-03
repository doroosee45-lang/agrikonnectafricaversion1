import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { AppHeader } from '@/components/app/AppHeader';
import { AuthGate, Button, Card, Chip, EmptyState, ErrorState, FilterChip, LoadingState, Reveal, Screen, Section, Text } from '@/components/ui';
import { useI18n } from '@/i18n';
import { formatDate } from '@/lib/format';
import { OBJETS_CONTACT, tx } from '@/lib/contenu-public';
import { adminApi } from '@/services/api/endpoints';
import type { AdminContactMessage, ContactMessageStatus } from '@/services/api/types';
import { queryKeys } from '@/services/query';
import { useAuthStore } from '@/store/auth';
import { COLORS } from '@/theme/colors';
import { SPACING } from '@/theme/space';

type Filtre = ContactMessageStatus | 'ALL';

const LIBELLES_STATUT: Record<ContactMessageStatus, { fr: string; en: string }> = {
  NEW: { fr: 'Nouveau', en: 'New' },
  READ: { fr: 'Lu', en: 'Read' },
  ARCHIVED: { fr: 'Archivé', en: 'Archived' },
};

const T = {
  titre: { fr: 'Messages de contact', en: 'Contact messages' },
  sousTitre: { fr: 'Envoyés sans compte depuis la page Contact', en: 'Sent without an account from the Contact page' },
  interdit: { fr: 'Votre compte ne dispose pas de la permission de consulter les messages de contact.', en: 'Your account is not allowed to read contact messages.' },
  tous: { fr: 'Tous', en: 'All' },
  aucun: { fr: 'Aucun message', en: 'No message' },
  aucunDetail: { fr: 'Aucun message pour ce filtre.', en: 'No message for this filter.' },
  nonLus: { fr: 'non traité(s)', en: 'unhandled' },
  repondre: { fr: 'Répondre', en: 'Reply' },
  marquerLu: { fr: 'Marquer lu', en: 'Mark read' },
  archiver: { fr: 'Archiver', en: 'Archive' },
  rouvrir: { fr: 'Remettre à traiter', en: 'Mark unhandled' },
} as const;

/**
 * ADMIN — messages du contact direct (parité Web `/admin/contact-messages`).
 * Le serveur exige `admin.contact` (SUPER_ADMIN, ADMIN) et audite chaque changement de statut.
 */
export default function AdminContactMessages() {
  const { locale } = useI18n();
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated');
  const autorise = useAuthStore((state) => state.can('admin.contact'));
  const queryClient = useQueryClient();
  const [filtre, setFiltre] = useState<Filtre>('NEW');

  const params = { limit: 100, ...(filtre === 'ALL' ? {} : { status: filtre }) };
  const query = useQuery({
    queryKey: queryKeys.admin.contactMessages(params),
    queryFn: () => adminApi.contactMessages(params),
    enabled: isAuthenticated && autorise,
    retry: false,
  });

  const statut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: ContactMessageStatus }) => adminApi.updateContactMessage(id, status),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.admin.contactMessagesAll }),
  });

  const objet = (m: AdminContactMessage) =>
    tx(OBJETS_CONTACT.find((o) => o.id === m.subject)?.libelle ?? { fr: m.subject, en: m.subject }, locale);
  const items = query.data?.data ?? [];
  const nonLus = query.data?.meta?.unread;

  return (
    <Screen background={COLORS.naturalWhite}>
      <AppHeader
        title={tx(T.titre, locale)}
        subtitle={typeof nonLus === 'number' ? `${tx(T.sousTitre, locale)} — ${nonLus} ${tx(T.nonLus, locale)}` : tx(T.sousTitre, locale)}
      />
      <Section bare contentStyle={styles.section}>
        <AuthGate isAuthenticated={isAuthenticated} title={tx(T.titre, locale)} icon="mail-outline">
          {!autorise ? (
            <Card tone="white"><Text preset="bodySm" color={COLORS.slateGray}>{tx(T.interdit, locale)}</Text></Card>
          ) : (
            <>
              <View style={styles.filtres}>
                {(['NEW', 'READ', 'ARCHIVED', 'ALL'] as Filtre[]).map((f) => (
                  <FilterChip key={f} label={f === 'ALL' ? tx(T.tous, locale) : tx(LIBELLES_STATUT[f], locale)} active={filtre === f} onPress={() => setFiltre(f)} />
                ))}
              </View>
              {statut.isError ? <ErrorState error={statut.error} /> : null}
              {query.isLoading ? <LoadingState count={3} height={120} /> : query.isError ? (
                <ErrorState error={query.error} onRetry={() => void query.refetch()} />
              ) : items.length === 0 ? (
                <EmptyState title={tx(T.aucun, locale)} description={tx(T.aucunDetail, locale)} icon="mail-outline" />
              ) : (
                <View style={styles.liste}>
                  {items.map((m, index) => (
                    <Reveal key={m.id} index={index} variant="up">
                      <Card tone="white" style={styles.carte}>
                        <View style={styles.tete}>
                          <Text preset="h3" style={styles.flex}>{m.fullName}</Text>
                          <Chip label={tx(LIBELLES_STATUT[m.status], locale)} tone={m.status === 'NEW' ? 'warning' : 'success'} size="sm" />
                        </View>
                        <Text preset="caption" color={COLORS.slateGray}>{objet(m)} · {formatDate(m.createdAt, locale)}</Text>
                        <Text preset="bodySm" color={COLORS.forestGreen}>{m.email}{m.phone ? ` · ${m.phone}` : ''}</Text>
                        <Text preset="bodySm" color={COLORS.textPrimary}>{m.message}</Text>
                        <View style={styles.actions}>
                          <Button size="sm" label={tx(T.repondre, locale)} icon="mail-outline" onPress={() => void Linking.openURL(`mailto:${m.email}?subject=${encodeURIComponent(`AgriKonnect Africa — ${objet(m)}`)}`)} />
                          {m.status === 'NEW' ? (
                            <Button size="sm" variant="outline" label={tx(T.marquerLu, locale)} disabled={statut.isPending} onPress={() => statut.mutate({ id: m.id, status: 'READ' })} />
                          ) : null}
                          {m.status !== 'ARCHIVED' ? (
                            <Button size="sm" variant="outline" label={tx(T.archiver, locale)} disabled={statut.isPending} onPress={() => statut.mutate({ id: m.id, status: 'ARCHIVED' })} />
                          ) : (
                            <Button size="sm" variant="ghost" label={tx(T.rouvrir, locale)} disabled={statut.isPending} onPress={() => statut.mutate({ id: m.id, status: 'NEW' })} />
                          )}
                        </View>
                      </Card>
                    </Reveal>
                  ))}
                </View>
              )}
            </>
          )}
        </AuthGate>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { paddingTop: SPACING.sm, paddingBottom: SPACING.xxl, gap: SPACING.md },
  filtres: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  liste: { gap: SPACING.sm },
  carte: { gap: SPACING.xs },
  tete: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  flex: { flex: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm, marginTop: SPACING.xs },
});
