import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { AppHeader } from '@/components/app/AppHeader';
import { AuthGate, Button, Card, ChipRow, EmptyState, ErrorState, FilterChip, Input, LoadingState, Screen, Section, Text } from '@/components/ui';
import {
  actionsPossibles,
  DECISION_MIN,
  exigence,
  JUSTIFICATION_MIN,
  MOTIFS_SIGNALEMENT,
  ROLES_CLOTURE_ESCALADE,
  type ActionModeration,
} from '@/features/messaging/moderation';
import { formatRelative } from '@/lib/format';
import { moderationApi, type StatutSignalement } from '@/services/api/endpoints';
import { useAuthStore } from '@/store/auth';
import { COLORS } from '@/theme/colors';
import { SPACING } from '@/theme/space';
import { useI18n } from '@/i18n';

const STATUTS: StatutSignalement[] = ['OPEN', 'REVIEWING', 'ESCALATED', 'RESOLVED', 'REJECTED'];

/**
 * P-02 (DN-4.7) — file de modération des signalements de MESSAGES.
 * Preuve consultée à l'ouverture (auditée `evidence.view`), contexte seulement
 * à la demande (`report.context.view`), actions du § 4.6 (QC-5, D-3) ; le
 * serveur reste juge. Parité Web : pages/admin/ReportQueue.tsx.
 */
export default function FileModeration() {
  const { locale } = useI18n();
  const fr = locale !== 'en';
  const qc = useQueryClient();
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated');
  const hasAnyRole = useAuthStore((s) => s.hasAnyRole);
  const roles = hasAnyRole([...ROLES_CLOTURE_ESCALADE]) ? [...ROLES_CLOTURE_ESCALADE] : [];
  const titre = fr ? 'File de modération des messages' : 'Message moderation queue';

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
    return m ? (fr ? m.fr : m.en) : code;
  };
  const libelleAction = (status: string, a: ActionModeration) => {
    if (a === 'REVIEWING') return status === 'OPEN' ? (fr ? 'Prendre en charge' : 'Take charge') : fr ? 'Reprendre l’examen' : 'Resume review';
    if (a === 'RESOLVED') return fr ? 'Résoudre' : 'Resolve';
    if (a === 'REJECTED') return fr ? 'Rejeter' : 'Reject';
    return fr ? 'Transmettre à un administrateur' : 'Escalate to an administrator';
  };

  const items = file.data ?? [];
  const d = detail.data;
  const champ = d && action ? exigence(d.status, action) : null;
  const minimum = champ === 'decision' ? DECISION_MIN : champ === 'justification' ? JUSTIFICATION_MIN : 0;
  const saisieValide = texte.trim().length >= minimum;

  return (
    <Screen background={COLORS.naturalWhite}>
      <AppHeader title={titre} subtitle={fr ? 'Chaque consultation de preuve ou de contexte est tracée.' : 'Every view of evidence or context is logged.'} back />
      <Section bare contentStyle={styles.section}>
        <AuthGate isAuthenticated={isAuthenticated} title={titre} icon="shield-checkmark-outline">
          <ChipRow>
            <FilterChip label={fr ? 'Tous' : 'All'} active={statut === ''} onPress={() => setStatut('')} />
            {STATUTS.map((s) => (
              <FilterChip key={s} label={s} active={statut === s} onPress={() => setStatut(s)} />
            ))}
          </ChipRow>

          {file.isLoading ? <LoadingState count={3} height={64} /> : null}
          {file.isError ? <ErrorState error={file.error} onRetry={() => void file.refetch()} /> : null}
          {!file.isLoading && !file.isError && items.length === 0 ? (
            <EmptyState title={fr ? 'Aucun signalement pour ce filtre.' : 'No report for this filter.'} icon="shield-checkmark-outline" />
          ) : null}

          <View style={styles.liste}>
            {items.map((r) => (
              <Card key={r.id} tone="white" style={styles.carte}>
                <View style={styles.ligne}>
                  <View style={styles.corps}>
                    <Text preset="bodyMedium">{libelleMotif(r.reason)}</Text>
                    <Text preset="caption" color={COLORS.slateGray}>{r.status} · {formatRelative(r.createdAt, locale)}</Text>
                  </View>
                  <Button label={fr ? 'Examiner' : 'Review'} variant="outline" size="sm" onPress={() => ouvrir(r.id)} />
                </View>

                {ouvert === r.id ? (
                  <View style={styles.detail}>
                    {detail.isLoading ? <LoadingState count={1} height={60} /> : null}
                    {detail.isError ? <ErrorState error={detail.error} /> : null}
                    {d ? (
                      <>
                        {d.details ? <Text preset="bodySm">{d.details}</Text> : null}
                        <Text preset="bodyMedium">{fr ? 'Message signalé (preuve)' : 'Reported message (evidence)'}</Text>
                        {d.evidence ? (
                          <View style={styles.preuve}>
                            <Text preset="bodySm" selectable>{d.evidence.body}</Text>
                            <Text preset="caption" color={COLORS.slateGray}>{formatRelative(d.evidence.sentAt, locale)}</Text>
                          </View>
                        ) : null}
                        {d.justifications && d.justifications.length > 0 ? (
                          <View>
                            <Text preset="bodyMedium">{fr ? 'Justifications' : 'Justifications'}</Text>
                            {d.justifications.map((j, i) => (
                              <Text key={i} preset="caption" color={COLORS.slateGray}>{j.from ?? '—'} → {j.to ?? '—'} : {j.justification}</Text>
                            ))}
                          </View>
                        ) : null}

                        {!voirContexte ? (
                          <Button label={fr ? 'Afficher le contexte' : 'Show context'} variant="outline" size="sm" onPress={() => setVoirContexte(true)} />
                        ) : (
                          <View style={styles.contexte}>
                            {contexte.isLoading ? <LoadingState count={1} height={40} /> : null}
                            {contexte.isError ? <ErrorState error={contexte.error} /> : null}
                            {(contexte.data?.messages ?? []).map((m) => (
                              <Text key={m.id} preset="caption" color={COLORS.slateGray}>{formatRelative(m.createdAt, locale)} — {m.body}</Text>
                            ))}
                          </View>
                        )}

                        <View style={styles.actions}>
                          {actionsPossibles(d.status, roles).map((a) => (
                            <Button
                              key={a}
                              label={libelleAction(d.status, a)}
                              size="sm"
                              variant={action === a ? 'primary' : 'outline'}
                              onPress={() => { setAction(a); setTexte(''); decider.reset(); }}
                            />
                          ))}
                          {actionsPossibles(d.status, roles).length === 0 ? (
                            <Text preset="caption" color={COLORS.slateGray}>{fr ? 'Aucune action disponible pour ce statut.' : 'No action available for this status.'}</Text>
                          ) : null}
                        </View>

                        {action ? (
                          <View style={styles.saisie}>
                            {champ ? (
                              <Input
                                label={`${champ === 'decision' ? (fr ? 'Décision' : 'Decision') : fr ? 'Justification' : 'Justification'} (≥ ${minimum})`}
                                value={texte}
                                onChangeText={setTexte}
                                maxLength={2000}
                              />
                            ) : null}
                            <View style={styles.actions}>
                              <Button
                                label={fr ? 'Valider' : 'Submit'}
                                size="sm"
                                onPress={() => saisieValide && decider.mutate({ id: d.id, vers: action, saisie: texte, champ })}
                                disabled={!saisieValide || decider.isPending}
                                loading={decider.isPending}
                              />
                              <Button label={fr ? 'Annuler' : 'Cancel'} size="sm" variant="outline" onPress={fermerAction} />
                            </View>
                          </View>
                        ) : null}
                        {decider.isError ? <ErrorState error={decider.error} /> : null}
                      </>
                    ) : null}
                  </View>
                ) : null}
              </Card>
            ))}
          </View>
        </AuthGate>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { paddingTop: SPACING.sm, paddingBottom: SPACING.xxl, gap: SPACING.md },
  liste: { gap: SPACING.sm },
  carte: { gap: SPACING.sm },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  corps: { flex: 1, gap: 2 },
  detail: { gap: SPACING.sm, borderTopWidth: 1, borderTopColor: COLORS.lightBorder, paddingTop: SPACING.sm },
  preuve: { padding: SPACING.sm, borderRadius: 8, backgroundColor: COLORS.paleGreen, gap: 2 },
  contexte: { gap: 2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs },
  saisie: { gap: SPACING.xs },
});
