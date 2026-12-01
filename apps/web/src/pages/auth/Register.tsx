import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';

import { Button, Card, Input, Section, Text } from '@/components/ui';
import { useAuthStore } from '@/store/auth';
import { COLORS, DURATION, EASE } from '@/theme';
import { getUserInitialRoute } from '@/lib/redirects';
import { useI18n, tr } from '@/i18n';
import { referenceApi } from '@/services/endpoints';

const ACCOUNT_TYPES = [
  { value: 'FARMER', get label() { return tr('ui.producteur'); } },
  { value: 'COOPERATIVE_ADMIN', get label() { return tr('ui.cooperative'); } },
  { value: 'AGRICULTURAL_COMPANY', get label() { return tr('ui.societeAgricole'); } },
] as const;

export default function Register() {
  const { t, locale } = useI18n();
  const navigate = useNavigate();
  const register = useAuthStore((state) => state.register);
  const status = useAuthStore((state) => state.status);

  /*
   * Garde des pages d auth (CAA) : une session deja ouverte repart vers
   * son espace via la destination centrale - jamais le formulaire
   * d inscription en double.
   */
  useEffect(() => {
    if (status !== 'authenticated') return;
    const etat = useAuthStore.getState();
    if (etat.user) {
      navigate(getUserInitialRoute({ user: etat.user, permissions: etat.permissions }).route);
    }
  }, [status, navigate]);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [province, setProvince] = useState('');
  const [city, setCity] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [accountType, setAccountType] = useState<(typeof ACCOUNT_TYPES)[number]['value']>('FARMER');
  const [countryCode, setCountryCode] = useState('CD');
  const [error, setError] = useState<string | null>(null);
  const busy = useAuthStore((state) => state.busy);
  const countries = useQuery({ queryKey: ['countries'], queryFn: () => referenceApi.countries().then((result) => result.data) });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    try {
      if (!/^\+\d{8,15}$/.test(phone.trim())) throw new Error('Téléphone au format international requis (ex. +243812345678)');
      if (!province.trim() || !city.trim()) throw new Error('La province et la ville sont requises');
      if (password !== confirmPassword) throw new Error('Les mots de passe ne correspondent pas');
      if (!acceptedTerms) throw new Error("L'acceptation des conditions est requise");
      await register({
        accountType,
        firstName,
        lastName,
        email,
        phone,
        password,
        confirmPassword,
        acceptedTerms,
        province,
        city,
        countryCode,
        locale,
      });
      // L'API a déjà envoyé le lien de vérification ; l'écran dédié permet de
      // le renvoyer au besoin, l'adresse y est préremplie (?email=…).
      navigate('/auth/verify-email?email=' + encodeURIComponent(email));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('ui.erreurLorsDeLInscription'));
    }
  };

  return (
    <Section style={{ minHeight: 'calc(100vh - 72px)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: DURATION.slow / 1000, ease: EASE.out }}
        style={{ width: '100%', maxWidth: 480 }}
      >
        <Card tone="white" style={{ padding: 32 }}>
          <Text preset="h2" style={{ marginBottom: 8, textAlign: 'center' }}>{t('ui.creerUnCompte')}</Text>
          <Text preset="bodyMd" color={COLORS.slateGray} style={{ marginBottom: 32, textAlign: 'center' }}>{t('ui.rejoignezLaPlateformeDeTracabiliteAgricole')}</Text>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))', gap: 12 }}>
              <Input
                label={`${t('ui.prenom')} *`}
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                required
                autoComplete="given-name"
              />
              <Input
                label={`${t('ui.lastName')} *`}
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                required
                autoComplete="family-name"
              />
            </div>

            <Input
              label={`${t('ui.email')} *`}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
            <Input
              label={`${t('ui.telephone')} *`}
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
              autoComplete="tel"
              hint="+243..."
            />

            <Input
              label={`${t('ui.motDePasse')} *`}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="new-password"
              minLength={8}
              hint={t('ui.auMoins8Caracteres')}
            />
            <Input
              label="Confirmation du mot de passe *"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              autoComplete="new-password"
              minLength={8}
            />

            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: COLORS.textPrimary }}>{t('ui.typeDeCompte')} *</span>
              <select
                value={accountType}
                onChange={(e) => setAccountType(e.target.value as typeof accountType)}
                style={{
                  height: 44,
                  padding: '0 14px',
                  fontSize: 15,
                  fontFamily: 'var(--font-body)',
                  borderRadius: 'var(--radius-md)',
                  border: `1.5px solid ${COLORS.lightBorder}`,
                  backgroundColor: COLORS.pureWhite,
                  color: COLORS.textPrimary,
                  outline: 'none',
                }}
              >
                {ACCOUNT_TYPES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>

            <label style={{ display: 'grid', gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: COLORS.textPrimary }}>{t('ui.pays')} *</span>
              <select value={countryCode} onChange={(e) => setCountryCode(e.target.value)} required style={countrySelectStyle}>
                {(countries.data ?? []).map((country) => <option key={country.code} value={country.code}>{country.name} ({country.code})</option>)}
              </select>
            </label>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))', gap: 12 }}>
              <Input
                label="Province *"
                type="text"
                value={province}
                onChange={(e) => setProvince(e.target.value)}
                required
                autoComplete="address-level1"
              />
              <Input
                label="Ville *"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                required
                autoComplete="address-level2"
              />
            </div>

            <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13, color: COLORS.textPrimary }}>
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                required
                style={{ marginTop: 2 }}
              />
              J'accepte les conditions d'utilisation. *
            </label>

            {error ? (
              <div style={{ fontSize: 13, color: COLORS.error, textAlign: 'center' }}>{error}</div>
            ) : null}

            <Button label={t('ui.creerMonCompte')} type="submit" loading={busy} fullWidth />
          </form>

          <div style={{ marginTop: 24, textAlign: 'center', fontSize: 14, color: COLORS.slateGray }}>{t('ui.dejaUnCompte')}{' '}<Link to="/auth/login" style={{ color: COLORS.forestGreen, fontWeight: 600, textDecoration: 'none' }}>{t('ui.seConnecter')}</Link>
          </div>
        </Card>
      </motion.div>
    </Section>
  );
}

const countrySelectStyle = { width: '100%', height: 44, padding: '0 12px', border: `1px solid ${COLORS.lightBorder}`, borderRadius: 8, background: COLORS.pureWhite, color: COLORS.textPrimary } as const;
