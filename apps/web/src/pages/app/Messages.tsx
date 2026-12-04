import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { AuthGate, Button, Card, Chip, EmptyState, ErrorState, Input, LoadingState, Section, Text } from '@/components/ui';
import { api } from '@/services/http';
import { blocksApi, messagingApi } from '@/services/endpoints';
import { queryKeys } from '@/services/query';
import { useAuthStore } from '@/store/auth';
import { formatRelative } from '@/lib/format';
import { useI18n } from '@/i18n';
import { COLORS } from '@/theme';
import { CallButton } from '@/features/calls/CallButton';
import { construireSignalement, discussionOuverte, libelleDiscussionFermee, MOTIFS_SIGNALEMENT, nomBloque, peutBloquer, peutSignaler, PRECISION_MAX, type CodeMotif } from '@/features/messaging/moderation';

type TabKey = 'DIRECT' | 'GROUP' | 'CALLS';

interface EnrichedConv {
  id: string;
  subjectType?: string | null;
  title?: string;
  subtitle?: string;
  unread?: number;
  status: string;
  updatedAt: string;
  adminOrgId?: string | null;
  participants?: Array<{ id: string; name: string; type: string; countryCode: string }>;
  lastMessage?: { body?: string } | null;
}

export default function AppMessages({ initialTab = 'DIRECT' }: { initialTab?: TabKey }) {
  const { t, locale } = useI18n();
  const navigate = useNavigate();
  const { id: routeConvId } = useParams<{ id?: string }>();
  const qc = useQueryClient();
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated');
  const userId = useAuthStore((s) => s.user?.id);
  const myOrgId = useAuthStore((s) => (s as { activeOrganizationId?: string; tenantId?: string }).activeOrganizationId ?? (s as { tenantId?: string }).tenantId);
  const permissions = useAuthStore((s) => s.permissions);
  const canWrite = permissions.includes('messages.write') || permissions.includes('*');

  const [tab, setTab] = useState<TabKey>(initialTab);
  useEffect(() => setTab(initialTab), [initialTab]);
  const [selectedId, setSelectedId] = useState<string>(routeConvId ?? '');
  const activeId = routeConvId || selectedId;

  const [showComposer, setShowComposer] = useState(false);
  const [composerMode, setComposerMode] = useState<'DIRECT' | 'GROUP'>('DIRECT');
  const [search, setSearch] = useState('');
  const [groupName, setGroupName] = useState('');
  const [groupDesc, setGroupDesc] = useState('');
  const [pickedOrgs, setPickedOrgs] = useState<string[]>([]);

  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<{ id: string; body: string } | null>(null);
  const [memberToAdd, setMemberToAdd] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [recording, setRecording] = useState(false);
  const [uploading, setUploading] = useState(false);
  // AG-02 — signalement d'un message et archivage de la discussion (routes serveur existantes).
  const [aSignaler, setASignaler] = useState<{ id: string; body: string } | null>(null);
  const [codeMotif, setCodeMotif] = useState<CodeMotif>('SPAM');
  const [precision, setPrecision] = useState('');
  const [avis, setAvis] = useState<string | null>(null);
  const [confirmerArchivage, setConfirmerArchivage] = useState(false);
  // P-02 — blocage individuel (DN-4.1) : confirmation puis liste personnelle (DN-9).
  const [aBloquer, setABloquer] = useState<string | null>(null);
  const [voirBloques, setVoirBloques] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const titre = tab === 'CALLS' ? (locale === 'en' ? 'Calls' : 'Appels') : t('ui.messagerie');

  const convsQuery = useQuery({
    queryKey: queryKeys.messaging.conversations,
    queryFn: () => messagingApi.conversations({ limit: 80 }).then((r) => r.data),
    enabled: isAuthenticated,
    refetchInterval: 5000,
  });

  const contactsQuery = useQuery({
    queryKey: ['messaging', 'contacts'],
    queryFn: () => messagingApi.contacts().then((r) => r.data.items ?? []),
    enabled: isAuthenticated,
  });

  const callsQuery = useQuery({
    queryKey: ['calls', 'history'],
    queryFn: () => messagingApi.callsHistory().then((r) => r.data.items ?? []),
    enabled: isAuthenticated && tab === 'CALLS',
    refetchInterval: 10000,
  });

  const threadQuery = useQuery({
    queryKey: queryKeys.messaging.messages(activeId),
    queryFn: () => messagingApi.messages(activeId, { limit: 100 }).then((r) => r.data),
    enabled: isAuthenticated && Boolean(activeId),
    refetchInterval: 4000,
  });

  const selectConv = (cid: string) => {
    setSelectedId(cid);
    setReplyTo(null);
    navigate('/app/messages/' + cid);
  };

  const startDirect = useMutation({
    mutationFn: (targetOrgId: string) =>
      messagingApi.start({ subjectType: 'DIRECT', subjectId: targetOrgId, participantOrgIds: [targetOrgId] }),
    onSuccess: (res) => {
      setShowComposer(false);
      void qc.invalidateQueries({ queryKey: queryKeys.messaging.conversations });
      const cid = (res.data as { id?: string })?.id;
      if (cid) selectConv(cid);
    },
    onError: (err) => setError(err),
  });

  const createGroup = useMutation({
    mutationFn: () => messagingApi.createGroup({ name: groupName.trim(), description: groupDesc.trim() || undefined, participantOrgIds: pickedOrgs }),
    onSuccess: (res) => {
      setShowComposer(false);
      setGroupName('');
      setGroupDesc('');
      setPickedOrgs([]);
      setTab('GROUP');
      void qc.invalidateQueries({ queryKey: queryKeys.messaging.conversations });
      const cid = (res.data as { id?: string })?.id;
      if (cid) selectConv(cid);
    },
    onError: (err) => setError(err),
  });

  const sendMsg = useMutation({
    mutationFn: (payload?: { body: string; attachments?: string[] }) => {
      const prefix = replyTo ? `↪ « ${replyTo.body.slice(0, 60)} »\n` : '';
      const finalBody = payload?.body ?? `${prefix}${draft.trim()}`;
      return messagingApi.send(activeId, { body: finalBody, attachments: payload?.attachments ?? [] });
    },
    onSuccess: () => {
      setError(null);
      setDraft('');
      setReplyTo(null);
      void qc.invalidateQueries({ queryKey: queryKeys.messaging.messages(activeId) });
      void qc.invalidateQueries({ queryKey: queryKeys.messaging.conversations });
    },
    onError: (err) => setError(err),
  });

  const fermerSignalement = () => {
    setASignaler(null);
    setCodeMotif('SPAM');
    setPrecision('');
  };

  // P-02 (R-3, DN-5) : un doublon (`replayed`) est un succès — même confirmation.
  const signaler = useMutation({
    mutationFn: ({ messageId, corps }: { messageId: string; corps: { reason: string; details?: string } }) => messagingApi.reportMessage(messageId, corps),
    onSuccess: () => {
      setError(null);
      fermerSignalement();
      setAvis(t('ui.messagerieSignalementEnvoye'));
    },
    onError: (err) => setError(err),
  });

  const blocagesQuery = useQuery({
    queryKey: ['messaging', 'blocks'],
    queryFn: () => blocksApi.list({ limit: 100 }).then((r) => r.data),
    enabled: isAuthenticated && voirBloques,
  });

  // Après blocage ou déblocage, les fils sont relus : le serveur applique la visibilité (PV).
  const rafraichirApresBlocage = () => {
    void qc.invalidateQueries({ queryKey: ['messaging'] });
  };

  const bloquer = useMutation({
    mutationFn: (cible: string) => blocksApi.block(cible),
    onSuccess: () => {
      setError(null);
      setABloquer(null);
      setAvis(t('ui.messagerieBlocageEffectue'));
      rafraichirApresBlocage();
    },
    onError: (err) => setError(err),
  });

  const debloquer = useMutation({
    mutationFn: (cible: string) => blocksApi.unblock(cible),
    onSuccess: () => {
      setError(null);
      setAvis(t('ui.messagerieDeblocageEffectue'));
      rafraichirApresBlocage();
    },
    onError: (err) => setError(err),
  });

  const archiver = useMutation({
    mutationFn: () => messagingApi.archive(activeId),
    onSuccess: () => {
      setError(null);
      setConfirmerArchivage(false);
      void qc.invalidateQueries({ queryKey: queryKeys.messaging.conversations });
    },
    onError: (err) => setError(err),
  });

  // Changement de discussion : on ne garde ni signalement en cours, ni confirmation, ni avis.
  useEffect(() => {
    fermerSignalement();
    setConfirmerArchivage(false);
    setABloquer(null);
    setAvis(null);
  }, [activeId]);

  const addMember = useMutation({
    mutationFn: (orgId: string) => messagingApi.addMember(activeId, orgId),
    onSuccess: () => {
      setMemberToAdd('');
      void qc.invalidateQueries({ queryKey: queryKeys.messaging.conversations });
      void qc.invalidateQueries({ queryKey: queryKeys.messaging.messages(activeId) });
    },
    onError: (err) => setError(err),
  });

  const removeMember = useMutation({
    mutationFn: (orgId: string) => messagingApi.removeMember(activeId, orgId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.messaging.conversations });
    },
    onError: (err) => setError(err),
  });

  const uploadBlobAndSend = async (blob: Blob, filename: string, mimeType: string, kind: 'AUDIO' | 'DOCUMENT' | 'IMAGE', label: string) => {
    setUploading(true);
    try {
      const presign = await api.post<{ media: { id: string; storageKey: string }; uploadUrl: string }>('/media/upload-url', {
        filename,
        mimeType,
        sizeBytes: blob.size,
        kind,
      });
      // Audit WM-F5 — l'envoi au stockage est VÉRIFIÉ avant confirmation (parité
      // Mobile, OfflineSyncEngine.ts) : sinon une pièce jointe vide était publiée.
      const envoi = await fetch(presign.data.uploadUrl, { method: 'PUT', body: blob, headers: { 'Content-Type': mimeType } });
      if (!envoi.ok) throw new Error(`Échec de l'envoi du fichier (${envoi.status}).`);
      await api.post(`/media/${presign.data.media.id}/confirm`);
      // Le serveur n'accepte QUE la clé de stockage de la plateforme (toute URL est
      // refusée : external_url_refused) ; il la signe à la lecture du fil.
      sendMsg.mutate({ body: label, attachments: [presign.data.media.storageKey] });
    } catch (err) {
      setError(err);
    } finally {
      setUploading(false);
    }
  };

  const toggleRecording = async () => {
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      recorder.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        if (blob.size > 0) void uploadBlobAndSend(blob, `note-vocale-${Date.now()}.webm`, 'audio/webm', 'AUDIO', 'Note vocale');
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch (err) {
      setError(err);
    }
  };

  const allConvs = ((convsQuery.data as { items?: EnrichedConv[] } | undefined)?.items ?? []).sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
  const directConvs = allConvs.filter((c) => c.subjectType !== 'GROUP');
  const groupConvs = allConvs.filter((c) => c.subjectType === 'GROUP');
  const activeConv = allConvs.find((c) => c.id === activeId);
  const ouverte = discussionOuverte(activeConv?.status);
  const bandeauFermee = libelleDiscussionFermee(activeConv?.status, locale !== 'en');
  const corpsSignalement = construireSignalement(codeMotif, precision);
  const contacts = (contactsQuery.data ?? []).filter((c) => `${c.name} ${c.type} ${c.countryCode}`.toLowerCase().includes(search.toLowerCase()));
  const calls = callsQuery.data ?? [];
  const messages = (threadQuery.data as { items?: Array<{ id: string; senderId: string; body: string; attachments: string[]; createdAt: string }> } | undefined)?.items ?? [];

  return (
    <Section>
      <AuthGate isAuthenticated={isAuthenticated} title={titre} description={t('ui.filDeDiscussion')} icon="💬">
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(300px, 360px) 1fr', gap: 16, minHeight: 580, alignItems: 'stretch' }}>
          {/* Panneau Gauche : Discussions · Groupes · Appels + Bouton + */}
          <Card tone="white" style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <Text preset="h3" color={COLORS.forestGreen}>{titre}</Text>
              {canWrite && tab !== 'CALLS' ? (
                <Button label="+ Nouveau" onClick={() => { setComposerMode(tab === 'GROUP' ? 'GROUP' : 'DIRECT'); setShowComposer((v) => !v); }} />
              ) : null}
            </div>

            <div style={{ display: 'flex', gap: 4, background: '#f1f5f9', padding: 4, borderRadius: 999 }}>
              {([
                { key: 'DIRECT', label: `Discussions (${directConvs.length})` },
                { key: 'GROUP', label: `Groupes (${groupConvs.length})` },
                { key: 'CALLS', label: 'Appels' },
              ] as const).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTab(item.key)}
                  style={{
                    flex: 1,
                    border: 'none',
                    borderRadius: 999,
                    padding: '6px 8px',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                    background: tab === item.key ? COLORS.forestGreen : 'transparent',
                    color: tab === item.key ? '#fff' : COLORS.forestGreen,
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {showComposer ? (
              <Card tone="pale" style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 10 }}>
                <div style={{ display: 'flex', gap: 6 }}>
                  <Button type="button" variant={composerMode === 'DIRECT' ? 'primary' : 'outline'} label="1-à-1" onClick={() => setComposerMode('DIRECT')} />
                  <Button type="button" variant={composerMode === 'GROUP' ? 'primary' : 'outline'} label="Groupe" onClick={() => setComposerMode('GROUP')} />
                </div>
                {composerMode === 'GROUP' ? (
                  <>
                    <Input label="Nom du groupe" value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="Ex: Équipe Logistique" />
                    <Input label="Objectif" value={groupDesc} onChange={(e) => setGroupDesc(e.target.value)} placeholder="Optionnel" />
                  </>
                ) : null}
                <Input label="Rechercher un contact" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nom, type, pays..." />
                <div style={{ maxHeight: 180, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {contacts.map((c) => {
                    const checked = pickedOrgs.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => (composerMode === 'DIRECT' ? startDirect.mutate(c.id) : setPickedOrgs((p) => (p.includes(c.id) ? p.filter((x) => x !== c.id) : [...p, c.id])))}
                        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 8px', borderRadius: 6, border: '1px solid #e2e8f0', background: checked ? '#dcfce7' : '#fff', cursor: 'pointer', textAlign: 'left' }}
                      >
                        <span style={{ fontSize: 12, fontWeight: 600, color: COLORS.forestGreen }}>{c.name}</span>
                        <span style={{ fontSize: 11, color: COLORS.slateGray }}>{(c as { role?: string }).role ?? c.type} · {(c as { agency?: string }).agency ?? c.countryCode}</span>
                      </button>
                    );
                  })}
                </div>
                {composerMode === 'GROUP' ? (
                  <Button label={`Créer le groupe (${pickedOrgs.length})`} disabled={groupName.trim().length < 2 || pickedOrgs.length === 0} loading={createGroup.isPending} onClick={() => createGroup.mutate()} />
                ) : null}
              </Card>
            ) : null}

            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
              {tab === 'CALLS' ? (
                callsQuery.isLoading ? <LoadingState count={3} height={54} /> : callsQuery.isError ? (
                  <ErrorState error={callsQuery.error} onRetry={() => void callsQuery.refetch()} />
                ) : calls.length === 0 ? (
                  <EmptyState title="Aucun appel" description="Vos appels entrants, sortants et manqués apparaîtront ici." icon="📞" />
                ) : (
                  calls.map((c) => {
                    const sec = c.startedAt && c.endedAt ? Math.max(1, Math.round((new Date(c.endedAt).getTime() - new Date(c.startedAt).getTime()) / 1000)) : null;
                    return (
                      <div key={c.id} onClick={() => selectConv(c.conversationId)} style={{ padding: 10, borderRadius: 8, border: '1px solid #e2e8f0', cursor: 'pointer' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <Text preset="bodySm" color={COLORS.forestGreen}>{c.initiator ? `${c.initiator.firstName ?? ''} ${c.initiator.lastName ?? ''}`.trim() : 'Appel audio'}</Text>
                          <Chip label={c.status} tone={c.status === 'MISSED' || c.status === 'DECLINED' ? 'warning' : 'success'} size="sm" />
                        </div>
                        <Text preset="caption" color={COLORS.slateGray}>{formatRelative(c.startedAt, locale)}{sec !== null ? ` · ${sec}s` : ''}</Text>
                      </div>
                    );
                  })
                )
              ) : convsQuery.isLoading ? (
                <LoadingState count={4} height={62} />
              ) : convsQuery.isError ? (
                <ErrorState error={convsQuery.error} onRetry={() => void convsQuery.refetch()} />
              ) : (
                (tab === 'DIRECT' ? directConvs : groupConvs).map((conv) => {
                  const selected = conv.id === activeId;
                  return (
                    <div
                      key={conv.id}
                      onClick={() => selectConv(conv.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: 10,
                        borderRadius: 10,
                        cursor: 'pointer',
                        background: selected ? COLORS.paleGreen : '#f8fafc',
                        border: selected ? `1px solid ${COLORS.forestGreen}` : '1px solid #e2e8f0',
                      }}
                    >
                      <div style={{ width: 38, height: 38, borderRadius: 19, background: COLORS.forestGreen, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 13 }}>
                        {(conv.title ?? 'DI').slice(0, 2).toUpperCase()}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                          <Text preset="bodySm" color={COLORS.forestGreen} style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{conv.title ?? 'Discussion'}</Text>
                          <Text preset="caption" color={COLORS.slateGray}>{formatRelative(conv.updatedAt, locale)}</Text>
                        </div>
                        {!discussionOuverte(conv.status) ? (
                          <Chip label={conv.status === 'BLOCKED' ? t('ui.messagerieStatutBloquee') : t('ui.messagerieStatutArchivee')} tone="warning" size="sm" />
                        ) : null}
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, marginTop: 2 }}>
                          <Text preset="caption" color={COLORS.slateGray} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{conv.lastMessage?.body ?? conv.subtitle}</Text>
                          {(conv.unread ?? 0) > 0 ? (
                            <span style={{ background: '#dc2626', color: '#fff', borderRadius: 999, padding: '1px 6px', fontSize: 11, fontWeight: 700 }}>{conv.unread}</span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </Card>

          {/* Panneau Droit : Fil de discussion actif, Groupes & Appels */}
          <Card tone="white" style={{ display: "flex", flexDirection: "column", minHeight: 580, padding: 16 }}>
            {!activeId ? (
              <EmptyState title="Sélectionnez une discussion" description="Choisissez une conversation à gauche ou cliquez sur « + Nouveau » pour démarrer un échange ou créer un groupe." icon="💬" />
            ) : (
              <>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingBottom: 12, borderBottom: "1px solid #e2e8f0", gap: 12 }}>
                  <div>
                    <Text preset="h3" color={COLORS.forestGreen}>{activeConv?.title ?? "Conversation"}</Text>
                    <Text preset="caption" color={COLORS.slateGray}>{activeConv?.subtitle ?? ""}</Text>
                  </div>
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    {canWrite && ouverte && activeConv ? (
                      <Button type="button" variant="outline" label={t("ui.messagerieArchiver")} onClick={() => setConfirmerArchivage(true)} />
                    ) : null}
                    <Button type="button" variant="outline" label={t("ui.messagerieBloques")} onClick={() => setVoirBloques((v) => !v)} />
                    <Button type="button" variant="outline" label={t("ui.mesSignalements")} onClick={() => navigate("/app/my-reports")} />
                    <CallButton conversationId={activeId} />
                  </div>
                </div>

                {confirmerArchivage ? (
                  <div role="alertdialog" aria-label={t("ui.messagerieArchiver")} style={{ marginTop: 8, padding: "10px 12px", borderRadius: 8, background: "#fff7ed", border: "1px solid #fed7aa", display: "flex", flexDirection: "column", gap: 8 }}>
                    <Text preset="bodySm" color={COLORS.textPrimary}>{t("ui.messagerieArchiverConfirmation")}</Text>
                    <div style={{ display: "flex", gap: 8 }}>
                      <Button type="button" label={t("ui.messagerieConfirmerArchivage")} loading={archiver.isPending} onClick={() => archiver.mutate()} />
                      <Button type="button" variant="outline" label={t("ui.messagerieAnnuler")} onClick={() => setConfirmerArchivage(false)} />
                    </div>
                  </div>
                ) : null}

                {aBloquer ? (
                  <div role="alertdialog" aria-label={t("ui.messagerieBloquer")} style={{ marginTop: 8, padding: "10px 12px", borderRadius: 8, background: "#fef2f2", border: "1px solid #fecaca", display: "flex", flexDirection: "column", gap: 8 }}>
                    <Text preset="bodySm" color={COLORS.textPrimary}>{t("ui.messagerieBloquerConfirmation")}</Text>
                    <div style={{ display: "flex", gap: 8 }}>
                      <Button type="button" label={t("ui.messagerieConfirmerBlocage")} loading={bloquer.isPending} onClick={() => bloquer.mutate(aBloquer)} />
                      <Button type="button" variant="outline" label={t("ui.messagerieAnnuler")} onClick={() => setABloquer(null)} />
                    </div>
                  </div>
                ) : null}

                {voirBloques ? (
                  <div aria-label={t("ui.messagerieBloques")} style={{ marginTop: 8, padding: "10px 12px", borderRadius: 8, background: "#f8fafc", border: "1px solid #e2e8f0", display: "flex", flexDirection: "column", gap: 6 }}>
                    <Text preset="bodySm" color={COLORS.textPrimary} style={{ fontWeight: 600 }}>{t("ui.messagerieBloques")}</Text>
                    {blocagesQuery.isLoading ? <LoadingState count={1} height={30} /> : null}
                    {blocagesQuery.error ? <ErrorState error={blocagesQuery.error} /> : null}
                    {blocagesQuery.data && (blocagesQuery.data.items ?? []).length === 0 ? (
                      <Text preset="caption" color={COLORS.slateGray}>{t("ui.messagerieAucunBloque")}</Text>
                    ) : null}
                    {(blocagesQuery.data?.items ?? []).map((b) => (
                      <div key={b.userId} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                        <Text preset="caption" color={COLORS.textPrimary}>{nomBloque(b, t("ui.messagerieUtilisateurBloque"))}</Text>
                        <Button type="button" variant="outline" label={t("ui.messagerieDebloquer")} loading={debloquer.isPending && debloquer.variables === b.userId} onClick={() => debloquer.mutate(b.userId)} />
                      </div>
                    ))}
                  </div>
                ) : null}

                {activeConv?.subjectType === "GROUP" && activeConv.participants ? (
                  <div style={{ padding: "8px 10px", background: "#f8fafc", borderRadius: 8, marginTop: 8, display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                    {activeConv.participants.map((p) => (
                      <span key={p.id} style={{ display: "inline-flex", alignItems: "center", gap: 4, background: "#e2e8f0", borderRadius: 999, padding: "2px 8px", fontSize: 11 }}>
                        {p.name}{p.id === activeConv.adminOrgId ? " (Admin)" : ""}
                        {activeConv.adminOrgId === myOrgId && p.id !== myOrgId ? (
                          <button type="button" onClick={() => removeMember.mutate(p.id)} style={{ border: "none", background: "transparent", cursor: "pointer", color: "#dc2626", fontWeight: 700 }}>×</button>
                        ) : null}
                      </span>
                    ))}
                    {activeConv.adminOrgId === myOrgId ? (
                      <select value={memberToAdd} onChange={(e) => { if (e.target.value) addMember.mutate(e.target.value); }} style={{ fontSize: 11, padding: "2px 6px", borderRadius: 6 }}>
                        <option value="">+ Ajouter un membre...</option>
                        {(contactsQuery.data ?? []).filter((c) => !activeConv.participants?.some((p) => p.id === c.id)).map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                    ) : null}
                  </div>
                ) : null}

                <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 10, padding: "14px 4px", maxHeight: 420 }}>
                  {threadQuery.isLoading ? <LoadingState count={3} height={50} /> : messages.map((m) => {
                    const isMine = m.senderId === userId;
                    return (
                      <div key={m.id} style={{ alignSelf: isMine ? "flex-end" : "flex-start", maxWidth: "78%", padding: "10px 14px", borderRadius: 12, background: isMine ? COLORS.paleGreen : "#f1f5f9" }}>
                        <Text preset="bodySm" color={COLORS.textPrimary} style={{ whiteSpace: "pre-wrap" }}>{m.body}</Text>
                        {m.attachments.map((att, idx) => (
                          <div key={idx} style={{ marginTop: 6 }}>
                            {m.body === "Note vocale" || /\.(webm|m4a|mp3|ogg|wav)$/i.test(att) ? (
                              <audio controls src={att} style={{ maxWidth: "100%", height: 34 }} />
                            ) : (
                              <a href={att} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: COLORS.forestGreen }}>Ouvrir la pièce jointe {idx + 1}</a>
                            )}
                          </div>
                        ))}
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 10, marginTop: 4 }}>
                          <Text preset="caption" color={COLORS.slateGray}>{formatRelative(m.createdAt, locale)}</Text>
                          <div style={{ display: "flex", gap: 8 }}>
                            {ouverte ? (
                              <button type="button" onClick={() => setReplyTo({ id: m.id, body: m.body })} style={{ border: "none", background: "transparent", color: COLORS.forestGreen, fontSize: 11, cursor: "pointer" }}>Répondre</button>
                            ) : null}
                            {canWrite && peutSignaler({ senderId: m.senderId, serverId: m.id }, userId) ? (
                              <button type="button" onClick={() => { setAvis(null); setASignaler({ id: m.id, body: m.body }); }} style={{ border: "none", background: "transparent", color: "#b91c1c", fontSize: 11, cursor: "pointer" }}>{t("ui.messagerieSignaler")}</button>
                            ) : null}
                            {canWrite && peutBloquer(m.senderId, userId) ? (
                              <button type="button" onClick={() => { setAvis(null); setABloquer(m.senderId); }} style={{ border: "none", background: "transparent", color: "#b91c1c", fontSize: 11, cursor: "pointer" }}>{t("ui.messagerieBloquer")}</button>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {replyTo ? (
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: COLORS.paleGreen, padding: "6px 10px", borderRadius: 8, marginBottom: 8 }}>
                    <Text preset="caption" color={COLORS.forestGreen}>Réponse à : « {replyTo.body.slice(0, 70)} »</Text>
                    <button type="button" onClick={() => setReplyTo(null)} style={{ border: "none", background: "transparent", cursor: "pointer" }}>✕</button>
                  </div>
                ) : null}

                {aSignaler ? (
                  <form
                    aria-label={t("ui.messagerieSignalerTitre")}
                    onSubmit={(e) => { e.preventDefault(); if (corpsSignalement) signaler.mutate({ messageId: aSignaler.id, corps: corpsSignalement }); }}
                    style={{ display: "flex", flexDirection: "column", gap: 8, padding: "10px 12px", borderRadius: 8, background: "#fef2f2", border: "1px solid #fecaca", marginBottom: 8 }}
                  >
                    <Text preset="bodySm" color={COLORS.textPrimary} style={{ fontWeight: 600 }}>{t("ui.messagerieSignalerTitre")}</Text>
                    <Text preset="caption" color={COLORS.slateGray}>« {aSignaler.body.slice(0, 120)} »</Text>
                    <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
                      {t("ui.messagerieMotif")}
                      <select value={codeMotif} onChange={(e) => setCodeMotif(e.target.value as CodeMotif)} style={{ padding: "6px 8px", borderRadius: 6 }}>
                        {MOTIFS_SIGNALEMENT.map((motif) => (
                          <option key={motif.code} value={motif.code}>{locale === "en" ? motif.en : motif.fr}</option>
                        ))}
                      </select>
                    </label>
                    <Input label={t("ui.messageriePrecision")} value={precision} onChange={(e) => setPrecision(e.target.value)} maxLength={PRECISION_MAX} />
                    <div style={{ display: "flex", gap: 8 }}>
                      <Button type="submit" label={t("ui.messagerieEnvoyerSignalement")} loading={signaler.isPending} disabled={!corpsSignalement} />
                      <Button type="button" variant="outline" label={t("ui.messagerieAnnuler")} onClick={fermerSignalement} />
                    </div>
                  </form>
                ) : null}

                {avis ? (
                  <div role="status" style={{ marginBottom: 8, padding: "8px 10px", borderRadius: 8, background: COLORS.paleGreen }}>
                    <Text preset="caption" color={COLORS.forestGreen}>{avis}</Text>
                  </div>
                ) : null}

                {error ? <div style={{ marginBottom: 8 }}><ErrorState error={error} /></div> : null}

                {bandeauFermee ? (
                  <div role="status" style={{ padding: "10px 12px", borderRadius: 8, background: "#f1f5f9", border: "1px solid #e2e8f0" }}>
                    <Text preset="bodySm" color={COLORS.slateGray}>{bandeauFermee}</Text>
                  </div>
                ) : (
                <form onSubmit={(e) => { e.preventDefault(); if (draft.trim()) sendMsg.mutate(undefined); }} style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <Input label={t("ui.message")} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t("ui.ecrivezVotreMessage")} maxLength={3000} />
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,.pdf,.doc,.docx"
                    style={{ display: "none" }}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void uploadBlobAndSend(file, file.name, file.type || "application/octet-stream", file.type.startsWith("image/") ? "IMAGE" : "DOCUMENT", "Fichier : " + file.name);
                    }}
                  />
                  <Button type="button" variant="outline" label="Fichier" loading={uploading} onClick={() => fileInputRef.current?.click()} />
                  <Button type="button" variant={recording ? "primary" : "outline"} label={recording ? "Stop" : "Vocal"} loading={uploading} onClick={() => void toggleRecording()} />
                  <Button type="submit" label={t("ui.envoyer")} loading={sendMsg.isPending} disabled={!draft.trim()} />
                </form>
                )}
              </>
            )}
          </Card>
        </div>
      </AuthGate>
    </Section>
  );
}
