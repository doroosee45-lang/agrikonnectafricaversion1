import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { AuthGate, Button, Card, Chip, EmptyState, ErrorState, Input, LoadingState, Section, Text } from '@/components/ui';
import { moderationApi, type StatutSignalement } from '@/services/endpoints';
import { useAuthStore } from '@/store/auth';
import { formatRelative } from '@/lib/format';
import { useI18n } from '@/i18n';
import { COLORS } from '@/theme';
import {
  actionsPossibles,
  DECISION_MIN,
  exigence,
  JUSTIFICATION_MIN,
  MOTIFS_SIGNALEMENT,
  ROLES_CLOTURE_ESCALADE,
  type ActionModeration,
} from '@/features/messaging/moderation';

const STATUTS: StatutSignalement[] = ['OPEN', 'REVIEWING', 'ESCALATED', 'RESOLVED', 'REJECTED'];

/**
 * P-02 (DN-4.7) — file de modération des signalements de MESSAGES.
 *
 * - liste sans preuve (le serveur la retire) ; le détail avec preuve est une
 *   consultation auditée (`evidence.view`) ;
 * - le contexte (messages précédents) n'est chargé qu'à la demande
 *   (`report.context.view`) ;
 * - actions conformes au § 4.6 (QC-5 : pas de clôture directe depuis OPEN ;
 *   dossier transmis : ADMIN et SUPER_ADMIN seulement) ; le serveur reste juge.
 */
export default function AdminReportQueue() {
  const { t, locale } = useI18n();
  const qc = useQueryClient();
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated');
  const hasAnyRole = useAuthStore((s) => s.hasAnyRole);
  const roles = hasAnyRole([...ROLES_CLOTURE_ESCALADE]) ? [...ROLES_CLOTURE_ESCALADE] : [];

  const [statut, setStatut] = useState<StatutSignalement | ''>('OPEN');
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [voirContexte, setVoirContexte] = useState(false);
  const [action, setAction] = useState<ActionModeration | null>(null);
  const [texte, setTexte] = useState('');

  const file = useQuery({
    queryKey: ['moderation', 'messages', statut],
    queryFn: () => moderationApi.queue({ subjectType: 'MESSAGE', ...(statut ? { status: statut } : {}), limit: 50 }).then((r) => r.data),
    enabled: isAuthenticated,
  });

  const detail = useQuery({
    queryKey: ['moderation', 'detail', ouvert],
    queryFn: () => moderationApi.detail(ouvert as string).then((r) => r.data),
    enabled: Boolean(ouvert),
  });

  const contexte = useQuery({
    queryKey: ['moderation', 'context', ouvert],
    queryFn: () => moderationApi.context(ouvert as string).then((r) => r.data),
    enabled: Boolean(ouvert) && voirContexte,
  });

  const fermerAction = () => {
    setAction(null);
    setTexte('');
  };

  const decider = useMutation({
    mutationFn: ({ id, vers, saisie, champ }: { id: string; vers: ActionModeration; saisie: string; champ: 'decision' | 'justification' | null }) =>
      moderationApi.review(id, { status: vers, ...(champ ? { [champ]: saisie.trim() } : {}) }),
    onSuccess: () => {
      fermerAction();
      void qc.invalidateQueries({ queryKey: ['moderation'] });
    },
  });

  const ouvrir = (id: string) => {
    setOuvert(id === ouvert ? null : id);
    setVoirContexte(false);
    fermerAction();
    decider.reset();
  };

  const libelleMotif = (code: string) => {
    const m = MOTIFS_SIGNALEMENT.find((x) => x.code === code);
    return m ? (locale === 'en' ? m.en : m.fr) : code;
  };

  const libelleAction = (status: string, a: ActionModeration) => {
    if (a === 'REVIEWING') return status === 'OPEN' ? t('ui.moderationPrendreEnCharge') : t('ui.moderationReprendre');
    if (a === 'RESOLVED') return t('ui.moderationResoudre');
    if (a === 'REJECTED') return t('ui.moderationRejeter');
    return t('ui.moderationTransmettre');
  };

  const items = file.data ?? [];
  const d = detail.data;
  const champ = d && action ? exigence(d.status, action) : null;
  const minimum = champ === 'decision' ? DECISION_MIN : champ === 'justification' ? JUSTIFICATION_MIN : 0;
  const saisieValide = texte.trim().length >= minimum;

  return (
    <Section>
      <AuthGate isAuthenticated={isAuthenticated} title={t('ui.fileModeration')} description={t('ui.fileModerationDescription')} icon="🛡️">
        <Text preset="h1" style={{ marginBottom: 8 }}>{t('ui.fileModeration')}</Text>
        <Text preset="bodyMd" color={COLORS.slateGray} style={{ marginBottom: 16 }}>{t('ui.fileModerationDescription')}</Text>

        <div role="group" aria-label={t('ui.moderationStatut')} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
          <Chip label={t('ui.moderationTous')} tone={statut === '' ? 'forest' : 'neutral'} onPress={() => setStatut('')} />
          {STATUTS.map((s) => (
            <Chip key={s} label={s} tone={statut === s ? 'forest' : 'neutral'} onPress={() => setStatut(s)} />
          ))}
        </div>

        {file.isLoading ? <LoadingState count={3} height={60} /> : null}
        {file.isError ? <ErrorState error={file.error} onRetry={() => void file.refetch()} showRequestId /> : null}
        {!file.isLoading && !file.isError && items.length === 0 ? (
          <EmptyState title={t('ui.fileModerationVide')} description="" icon="🛡️" />
        ) : null}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {items.map((r) => (
            <Card key={r.id} tone="white" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <div>
                  <Text preset="bodyMd" color={COLORS.textPrimary} style={{ fontWeight: 600 }}>{libelleMotif(r.reason)}</Text>
                  <Text preset="caption" color={COLORS.slateGray}>{r.status} · {formatRelative(r.createdAt, locale)}</Text>
                </div>
                <Button type="button" variant="outline" size="sm" label={t('ui.moderationOuvrir')} onClick={() => ouvrir(r.id)} />
              </div>

              {ouvert === r.id ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, borderTop: '1px solid #e2e8f0', paddingTop: 8 }}>
                  {detail.isLoading ? <LoadingState count={1} height={60} /> : null}
                  {detail.isError ? <ErrorState error={detail.error} showRequestId /> : null}
                  {d ? (
                    <>
                      {d.details ? <Text preset="bodySm" color={COLORS.textPrimary}>{d.details}</Text> : null}
                      <Text preset="bodySm" color={COLORS.textPrimary} style={{ fontWeight: 600 }}>{t('ui.moderationPreuve')}</Text>
                      {d.evidence ? (
                        <div style={{ padding: '8px 10px', borderRadius: 8, background: '#f1f5f9' }}>
                          <Text preset="bodySm" color={COLORS.textPrimary} style={{ whiteSpace: 'pre-wrap' }}>{d.evidence.body}</Text>
                          <Text preset="caption" color={COLORS.slateGray}>{formatRelative(d.evidence.sentAt, locale)}</Text>
                        </div>
                      ) : null}

                      {d.justifications && d.justifications.length > 0 ? (
                        <div>
                          <Text preset="bodySm" color={COLORS.textPrimary} style={{ fontWeight: 600 }}>{t('ui.moderationJustifications')}</Text>
                          {d.justifications.map((j, i) => (
                            <Text key={i} preset="caption" color={COLORS.slateGray}>{j.from ?? '—'} → {j.to ?? '—'} : {j.justification}</Text>
                          ))}
                        </div>
                      ) : null}

                      {!voirContexte ? (
                        <Button type="button" variant="outline" size="sm" label={t('ui.moderationContexte')} onClick={() => setVoirContexte(true)} />
                      ) : (
                        <div aria-label={t('ui.moderationContexte')} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          {contexte.isLoading ? <LoadingState count={1} height={40} /> : null}
                          {contexte.isError ? <ErrorState error={contexte.error} showRequestId /> : null}
                          {(contexte.data?.messages ?? []).map((m) => (
                            <Text key={m.id} preset="caption" color={COLORS.slateGray} style={{ whiteSpace: 'pre-wrap' }}>{formatRelative(m.createdAt, locale)} — {m.body}</Text>
                          ))}
                        </div>
                      )}

                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {actionsPossibles(d.status, roles).map((a) => (
                          <Button key={a} type="button" size="sm" variant={action === a ? 'primary' : 'outline'} label={libelleAction(d.status, a)} onClick={() => { setAction(a); setTexte(''); decider.reset(); }} />
                        ))}
                        {actionsPossibles(d.status, roles).length === 0 ? (
                          <Text preset="caption" color={COLORS.slateGray}>{t('ui.moderationAucuneAction')}</Text>
                        ) : null}
                      </div>

                      {action ? (
                        <form
                          onSubmit={(e) => { e.preventDefault(); if (saisieValide) decider.mutate({ id: d.id, vers: action, saisie: texte, champ }); }}
                          style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}
                        >
                          {champ ? (
                            <div style={{ flex: 1, minWidth: 220 }}>
                              <Input
                                label={`${champ === 'decision' ? t('ui.moderationDecision') : t('ui.moderationJustification')} (≥ ${minimum})`}
                                value={texte}
                                onChange={(e) => setTexte(e.target.value)}
                                maxLength={2000}
                              />
                            </div>
                          ) : null}
                          <Button type="submit" size="sm" label={t('ui.moderationValider')} loading={decider.isPending} disabled={!saisieValide} />
                          <Button type="button" size="sm" variant="outline" label={t('ui.messagerieAnnuler')} onClick={fermerAction} />
                        </form>
                      ) : null}
                      {decider.isError ? <ErrorState error={decider.error} showRequestId /> : null}
                    </>
                  ) : null}
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      </AuthGate>
    </Section>
  );
}
