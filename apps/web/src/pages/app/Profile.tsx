import { useState } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { AuthGate, Button, Card, Chip, ErrorState, Input, LoadingState, Section, Text, TextArea } from '@/components/ui';
import { aProfilProfessionnel, resolveActiveContext } from '@/lib/redirects';
import { authApi } from '@/services/endpoints';
import { queryKeys } from '@/services/query';
import { useAuthStore } from '@/store/auth';
import { formatNumber } from '@/lib/format';
import { useI18n } from '@/i18n';
import { COLORS, DURATION, EASE } from '@/theme';

const liste = (valeur: string) => valeur.split(',').map((x) => x.trim()).filter(Boolean);
const joindre = (valeur?: string[]) => (valeur ?? []).join(', ');

export default function Profil() {
  const { t } = useI18n();
  const { locale } = useI18n();
  const queryClient = useQueryClient();
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated');
  const user = useAuthStore((state) => state.user);
  const permissions = useAuthStore((state) => state.permissions);
  const logout = useAuthStore((state) => state.logout);

  const me = useQuery({
    queryKey: queryKeys.me,
    queryFn: () => authApi.me().then((result) => result.data),
    enabled: isAuthenticated,
  });

  const [firstName, setFirstName] = useState(user?.firstName ?? '');
  const [lastName, setLastName] = useState(user?.lastName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [whatsapp, setWhatsapp] = useState(user?.whatsapp ?? '');

  // Profil professionnel (acheteur, fournisseur, transporteur, agronome, laboratoire…) :
  // même formulaire que le Mobile (/professional/profile), même PATCH /me.
  const professionnel = aProfilProfessionnel(resolveActiveContext(user).roles);
  const pro = user?.professionalProfile ?? {};
  const [formPro, setFormPro] = useState({
    jobTitle: pro.jobTitle ?? '',
    activityDomain: pro.activityDomain ?? '',
    expertise: pro.expertise ?? '',
    yearsExperience: pro.yearsExperience?.toString() ?? '',
    biography: pro.biography ?? '',
    services: joindre(pro.services),
    specialties: joindre(pro.specialties),
    interventionZones: joindre(pro.interventionZones),
    certifications: joindre(pro.certifications),
    portfolioUrl: pro.portfolioUrl ?? '',
  });
  const champPro = (cle: keyof typeof formPro, valeur: string) => setFormPro((f) => ({ ...f, [cle]: valeur }));
  const refreshProfile = useAuthStore((state) => state.refreshProfile);
  const enregistrerPro = useMutation({
    mutationFn: () =>
      authApi.updateMe({
        professionalProfile: {
          ...pro,
          jobTitle: formPro.jobTitle.trim(),
          activityDomain: formPro.activityDomain.trim(),
          expertise: formPro.expertise.trim(),
          ...(formPro.yearsExperience.trim() ? { yearsExperience: Number(formPro.yearsExperience) } : {}),
          biography: formPro.biography.trim(),
          services: liste(formPro.services),
          specialties: liste(formPro.specialties),
          interventionZones: liste(formPro.interventionZones),
          certifications: liste(formPro.certifications),
          portfolioUrl: formPro.portfolioUrl.trim(),
        },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.me });
      void refreshProfile();
    },
  });

  const update = useMutation({
    mutationFn: () => authApi.updateMe({ firstName, lastName, phone: phone || undefined, whatsapp: whatsapp || undefined }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.me });
    },
  });

  const completeness = me.data?.completeness;
  const counts = me.data?.counts;

  return (
    <Section>
      <AuthGate isAuthenticated={isAuthenticated} title={t('ui.profil')} description={t('ui.connectezVousPourGererVotreCompte')} icon="👤">
        <div style={{ marginBottom: 32 }}>
          <Text preset="h1" style={{ marginBottom: 8 }}>{t('ui.monProfil')}</Text>
          <Text preset="bodyMd" color={COLORS.slateGray}>{t('ui.informationsPersonnellesCompletudeDuDossierEt')}</Text>
        </div>

        {me.isLoading ? (
          <LoadingState count={2} height={120} />
        ) : me.isError ? (
          <ErrorState error={me.error} onRetry={() => void me.refetch()} />
        ) : (
          <>
            <Card tone="ink" style={{ marginBottom: 24, padding: 32 }}>
              <div style={{ display: 'flex', gap: 16, alignItems: 'center', marginBottom: 24 }}>
                <div
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 'var(--radius-md)',
                    backgroundColor: 'rgba(214, 166, 79, 0.18)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 24,
                  }}
                >
                  👤
                </div>
                <div>
                  <Text preset="h2" color={COLORS.pureWhite}>
                    {user ? `${user.firstName} ${user.lastName}` : '—'}
                  </Text>
                  <Text preset="caption" color="rgba(246, 247, 242, 0.7)">
                    {user?.email ?? user?.phone ?? '—'} · {user?.countryCode ?? '—'}
                  </Text>
                </div>
              </div>

              {completeness ? (
                <div style={{ marginBottom: 20 }}>
                  <Text preset="caption" color="rgba(246, 247, 242, 0.8)" style={{ marginBottom: 8 }}>{t('ui.dossierCompleteACriteres', { percent: completeness.percent, done: completeness.done, total: completeness.total })}</Text>
                  <div style={{ height: 8, backgroundColor: 'rgba(246,247,242,0.15)', borderRadius: 4, overflow: 'hidden' }}>
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${completeness.percent}%` }}
                      transition={{ duration: DURATION.slow / 1000, ease: EASE.out }}
                      style={{ height: '100%', backgroundColor: COLORS.goldSurface, borderRadius: 4 }}
                    />
                  </div>
                </div>
              ) : null}

              <div style={{ display: 'flex', gap: 40, flexWrap: 'wrap' }}>
                {[
                  { label: t('ui.exploitations'), value: counts?.farms ?? 0 },
                  { label: t('ui.parcelles'), value: counts?.plots ?? 0 },
                  { label: t('ui.recoltes'), value: counts?.productions ?? 0 },
                ].map((item) => (
                  <div key={item.label}>
                    <Text preset="numeric" color={COLORS.pureWhite}>
                      {formatNumber(item.value, locale)}
                    </Text>
                    <Text preset="caption" color="rgba(246, 247, 242, 0.7)">
                      {item.label}
                    </Text>
                  </div>
                ))}
              </div>
            </Card>

            <Card tone="white" style={{ marginBottom: 24 }}>
              <Text preset="h3" style={{ marginBottom: 20 }}>{t('ui.informationsPersonnelles')}</Text>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  update.mutate();
                }}
                style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16 }}
              >
                <Input label={t('ui.prenom')} value={firstName} onChange={(e) => setFirstName(e.target.value)} required autoComplete="given-name" />
                <Input label={t('ui.nom')} value={lastName} onChange={(e) => setLastName(e.target.value)} required autoComplete="family-name" />
                <Input label={t('ui.telephone_d3b02')} value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" optionalLabel={t('ui.optionnel')} />
                <Input label={t('ui.whatsapp')} value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} autoComplete="tel" optionalLabel={t('ui.optionnel')} />
                <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 12 }}>
                  <Button label={t('common.save')} type="submit" loading={update.isPending} />
                  <Button label={t('common.cancel')} type="button" variant="ghost" onClick={() => update.reset()} />
                </div>
              </form>
            </Card>

            {professionnel ? (
              <Card tone="white" style={{ marginBottom: 24 }}>
                <Text preset="h3" style={{ marginBottom: 20 }}>Profil professionnel</Text>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    enregistrerPro.mutate();
                  }}
                  style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16 }}
                >
                  <Input label="Fonction" value={formPro.jobTitle} onChange={(e) => champPro('jobTitle', e.target.value)} />
                  <Input label="Domaine d’activité" value={formPro.activityDomain} onChange={(e) => champPro('activityDomain', e.target.value)} />
                  <Input label="Secteur d’expertise" value={formPro.expertise} onChange={(e) => champPro('expertise', e.target.value)} />
                  <Input label="Années d’expérience" type="number" min={0} max={80} value={formPro.yearsExperience} onChange={(e) => champPro('yearsExperience', e.target.value)} />
                  <Input label="Spécialités, séparées par des virgules" value={formPro.specialties} onChange={(e) => champPro('specialties', e.target.value)} />
                  <Input label="Services proposés, séparés par des virgules" value={formPro.services} onChange={(e) => champPro('services', e.target.value)} />
                  <Input label="Zones d’intervention, séparées par des virgules" value={formPro.interventionZones} onChange={(e) => champPro('interventionZones', e.target.value)} />
                  <Input label="Certifications, séparées par des virgules" value={formPro.certifications} onChange={(e) => champPro('certifications', e.target.value)} />
                  <Input label="Portfolio professionnel" value={formPro.portfolioUrl} onChange={(e) => champPro('portfolioUrl', e.target.value)} />
                  <div style={{ gridColumn: '1 / -1' }}>
                    <TextArea label="Biographie professionnelle" value={formPro.biography} onChange={(e) => champPro('biography', e.target.value)} />
                  </div>
                  {enregistrerPro.error ? (
                    <div style={{ gridColumn: '1 / -1' }}>
                      <ErrorState error={enregistrerPro.error} showRequestId />
                    </div>
                  ) : null}
                  <div style={{ gridColumn: '1 / -1' }}>
                    <Button label={t('common.save')} type="submit" loading={enregistrerPro.isPending} />
                  </div>
                </form>
              </Card>
            ) : null}

            <Card tone="white" style={{ marginBottom: 24 }}>
              <Text preset="h3" style={{ marginBottom: 16 }}>{t('ui.permissions')}</Text>
              {permissions.length === 0 ? (
                <Text preset="caption" color={COLORS.slateGray}>{t('ui.aucunePermissionSpecifiqueChargee')}</Text>
              ) : (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {permissions.map((permission) => (
                    <Chip key={permission} label={permission} tone="neutral" size="sm" />
                  ))}
                </div>
              )}
            </Card>

            <Card tone="white">
              <Text preset="h3" style={{ marginBottom: 16 }}>{t('ui.securite_33e96')}</Text>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <Link to="/auth/forgot">
                  <Button label={t('ui.changerLeMotDePasse')} variant="outline" size="sm" />
                </Link>
                <Button label={t('ui.seDeconnecter')} variant="danger" size="sm" onClick={() => void logout()} />
              </div>
            </Card>
          </>
        )}
      </AuthGate>
    </Section>
  );
}
