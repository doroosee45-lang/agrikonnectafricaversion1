import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { AuthGate, Button, Card, ErrorState, LoadingState, Section, Text } from '@/components/ui';
import { OBJETS_CONTACT, tx } from '@/lib/contenu-public';
import { useI18n } from '@/i18n';
import { adminApi } from '@/services/endpoints';
import { queryKeys } from '@/services/query';
import type { AdminContactMessage, ContactMessageStatus } from '@/services/types';
import { useAuthStore } from '@/store/auth';
import { COLORS, RADIUS } from '@/theme';
import { TERRE, VERT } from '@/theme/agrikonnect';

type Filtre = ContactMessageStatus | 'ALL';

const LIBELLES_STATUT: Record<ContactMessageStatus, { fr: string; en: string }> = {
  NEW: { fr: 'Nouveau', en: 'New' },
  READ: { fr: 'Lu', en: 'Read' },
  ARCHIVED: { fr: 'Archivé', en: 'Archived' },
};

const T = {
  titre: { fr: 'Messages de contact', en: 'Contact messages' },
  sousTitre: { fr: 'Messages envoyés sans compte depuis la page Contact publique. Répondez directement par e-mail.', en: 'Messages sent without an account from the public Contact page. Reply directly by e-mail.' },
  connexion: { fr: 'Connectez-vous pour consulter les messages de contact.', en: 'Sign in to read contact messages.' },
  interdit: { fr: 'Votre compte ne dispose pas de la permission de consulter les messages de contact.', en: 'Your account is not allowed to read contact messages.' },
  tous: { fr: 'Tous', en: 'All' },
  aucun: { fr: 'Aucun message pour ce filtre.', en: 'No message for this filter.' },
  nonLus: { fr: 'non traité(s)', en: 'unhandled' },
  repondre: { fr: 'Répondre par e-mail', en: 'Reply by e-mail' },
  marquerLu: { fr: 'Marquer comme lu', en: 'Mark as read' },
  archiver: { fr: 'Archiver', en: 'Archive' },
  rouvrir: { fr: 'Remettre à traiter', en: 'Mark as unhandled' },
  telephone: { fr: 'Tél. / WhatsApp', en: 'Phone / WhatsApp' },
} as const;

/**
 * ADMIN — messages du contact direct (`/admin/contact-messages`).
 * Lecture et suivi (NEW → READ → ARCHIVED) ; le serveur exige `admin.contact`
 * (SUPER_ADMIN, ADMIN) et journalise chaque changement de statut.
 */
export default function AdminContactMessagesPage() {
  const { locale } = useI18n();
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated');
  const autorise = useAuthStore((state) => state.can('admin.contact'));
  const queryClient = useQueryClient();
  const [filtre, setFiltre] = useState<Filtre>('NEW');

  const params = { limit: 100, ...(filtre === 'ALL' ? {} : { status: filtre }) };
  const messages = useQuery({
    queryKey: queryKeys.admin.contactMessages(params),
    queryFn: () => adminApi.contactMessages(params),
    enabled: isAuthenticated && autorise,
  });

  const statut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: ContactMessageStatus }) => adminApi.updateContactMessage(id, status),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.admin.contactMessagesAll }),
  });

  const objet = (message: AdminContactMessage) =>
    tx(OBJETS_CONTACT.find((o) => o.id === message.subject)?.libelle ?? { fr: message.subject, en: message.subject }, locale);
  const liste = messages.data?.data ?? [];
  const nonLus = messages.data?.meta?.unread;

  return (
    <Section style={{ maxWidth: 1080, margin: '0 auto', padding: '40px 24px 80px' }}>
      <AuthGate isAuthenticated={isAuthenticated} title={tx(T.titre, locale)} description={tx(T.connexion, locale)} icon="✉️">
        <Text preset="h1" style={{ marginBottom: 8 }}>{tx(T.titre, locale)}</Text>
        <Text preset="bodyMd" color={COLORS.slateGray} style={{ marginBottom: 20 }}>
          {tx(T.sousTitre, locale)}
          {typeof nonLus === 'number' ? ` — ${nonLus} ${tx(T.nonLus, locale)}` : ''}
        </Text>

        {!autorise ? (
          <Card tone="white"><Text preset="bodyMd" color={COLORS.slateGray}>{tx(T.interdit, locale)}</Text></Card>
        ) : (
          <>
            <div role="tablist" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 20 }}>
              {(['NEW', 'READ', 'ARCHIVED', 'ALL'] as Filtre[]).map((f) => (
                <Button
                  key={f}
                  role="tab"
                  aria-selected={filtre === f}
                  size="sm"
                  variant={filtre === f ? 'primary' : 'outline'}
                  label={f === 'ALL' ? tx(T.tous, locale) : tx(LIBELLES_STATUT[f], locale)}
                  onClick={() => setFiltre(f)}
                />
              ))}
            </div>

            {messages.isLoading ? <LoadingState count={3} height={120} /> : null}
            {messages.isError ? <ErrorState error={messages.error} onRetry={() => void messages.refetch()} showRequestId /> : null}
            {statut.isError ? <ErrorState error={statut.error} showRequestId /> : null}
            {!messages.isLoading && !messages.isError && liste.length === 0 ? (
              <Card tone="white"><Text preset="bodyMd" color={COLORS.slateGray}>{tx(T.aucun, locale)}</Text></Card>
            ) : null}

            <div style={{ display: 'grid', gap: 14 }}>
              {liste.map((m) => (
                <Card tone="white" key={m.id} style={{ display: 'grid', gap: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'baseline' }}>
                    <Text preset="h4">{m.fullName}</Text>
                    <span style={{
                      fontSize: 12, fontWeight: 700, padding: '3px 10px', borderRadius: RADIUS.pill,
                      backgroundColor: m.status === 'NEW' ? TERRE[100] : VERT[50],
                      color: m.status === 'NEW' ? TERRE[800] : VERT[800],
                    }}>
                      {tx(LIBELLES_STATUT[m.status], locale)}
                    </span>
                  </div>
                  <Text preset="bodySm" color={COLORS.slateGray}>
                    {objet(m)} · {new Date(m.createdAt).toLocaleString(locale === 'en' ? 'en-GB' : 'fr-FR')}
                  </Text>
                  <Text preset="bodySm" color={COLORS.textPrimary}>
                    <a href={`mailto:${m.email}`} style={{ color: COLORS.forestGreen, fontWeight: 600 }}>{m.email}</a>
                    {m.phone ? ` · ${tx(T.telephone, locale)} : ${m.phone}` : ''}
                  </Text>
                  <Text preset="bodyMd" color={COLORS.textPrimary} style={{ whiteSpace: 'pre-wrap' }}>{m.message}</Text>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <a href={`mailto:${m.email}?subject=${encodeURIComponent(`AgriKonnect Africa — ${objet(m)}`)}`} style={{ textDecoration: 'none' }}>
                      <Button size="sm" label={tx(T.repondre, locale)} type="button" />
                    </a>
                    {m.status === 'NEW' ? (
                      <Button size="sm" variant="outline" label={tx(T.marquerLu, locale)} disabled={statut.isPending} onClick={() => statut.mutate({ id: m.id, status: 'READ' })} />
                    ) : null}
                    {m.status !== 'ARCHIVED' ? (
                      <Button size="sm" variant="outline" label={tx(T.archiver, locale)} disabled={statut.isPending} onClick={() => statut.mutate({ id: m.id, status: 'ARCHIVED' })} />
                    ) : (
                      <Button size="sm" variant="ghost" label={tx(T.rouvrir, locale)} disabled={statut.isPending} onClick={() => statut.mutate({ id: m.id, status: 'NEW' })} />
                    )}
                  </div>
                </Card>
              ))}
            </div>
          </>
        )}
      </AuthGate>
    </Section>
  );
}
