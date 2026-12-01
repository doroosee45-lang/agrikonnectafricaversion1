import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';

import { AuthShell } from '@/components/auth/AuthShell';
import { Button, Card, ChipRow, Divider, ErrorState, FilterChip, Input, PressableScale, Text } from '@/components/ui';
import { useI18n } from '@/i18n';
import { SELF_SERVICE_ROLES } from '@/lib/platform';
import { COLORS, TINTS } from '@/theme/colors';
import { SPACING } from '@/theme/space';
import { RequestError, type SelfServiceAccountType } from '@/services/api/types';
import { useAuthStore } from '@/store/auth';
import { getUserInitialRoute } from '@/lib/redirects';
import { referenceApi } from '@/services/api/endpoints';

export default function Register() {
  const { t, locale } = useI18n();
  const { email: presetEmail } = useLocalSearchParams<{ email?: string }>();
  const register = useAuthStore((state) => state.register);
  const busy = useAuthStore((state) => state.busy);
  const status = useAuthStore((state) => state.status);

  /*
   * Garde des pages d auth (CAA) : une session deja ouverte repart vers son
   * espace via la destination centrale - jamais le formulaire d inscription.
   */
  useEffect(() => {
    if (status !== 'authenticated') return;
    const courant = useAuthStore.getState();
    if (courant.user) {
      router.replace(getUserInitialRoute({ user: courant.user, permissions: courant.permissions }).route);
    }
  }, [status]);

  const [accountType, setAccountType] = useState<SelfServiceAccountType>('FARMER');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState((presetEmail as string) ?? '');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [province, setProvince] = useState('');
  const [city, setCity] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [countryCode, setCountryCode] = useState('CD');
  const [countrySearch, setCountrySearch] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState(false);
  const countries = useQuery({ queryKey: ['countries'], queryFn: () => referenceApi.countries().then((result) => result.data) });

  const emailInvalid = touched && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
  const phoneInvalid = touched && !/^\+\d{8,15}$/.test(phone.trim());
  const passwordShort = touched && password.length < 8;
  const countryInvalid = touched && !(countries.data ?? []).some((country) => country.code === countryCode);
  const countryOptions = (countries.data ?? []).filter((country) =>
    !countrySearch.trim() || `${country.name} ${country.code}`.toLowerCase().includes(countrySearch.trim().toLowerCase()),
  );
  const visibleCountryOptions = countrySearch.trim()
    ? countryOptions.slice(0, 8)
    : countryOptions.filter((country) => country.code === countryCode).concat(countryOptions.filter((country) => country.code !== countryCode)).slice(0, 8);

  const submit = async () => {
    setTouched(true);
    setError(null);
    setFieldErrors({});
    if (emailInvalid || phoneInvalid || passwordShort || countryInvalid) return;
    if (password !== confirmPassword) {
      setFieldErrors({ confirmPassword: 'Les mots de passe ne correspondent pas' });
      return;
    }
    if (!province.trim() || !city.trim()) {
      setError(new Error('La province et la ville sont requises'));
      return;
    }
    if (!acceptedTerms) {
      setError(new Error("L'acceptation des conditions est requise"));
      return;
    }

    try {
      await register({
        accountType,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
        confirmPassword,
        acceptedTerms,
        province,
        city,
        countryCode: countryCode.trim().toUpperCase(),
        locale, // langue active (I18N-01), et non plus 'fr' figé
      });
      // La vérification d'adresse (si e-mail fourni) est la prochaine étape :
      // l'écran dédié se charge du renvoi du lien, l'adresse y est préremplie.
      if (email.trim()) {
        router.replace('/auth/verify-email?email=' + encodeURIComponent(email.trim()));
      } else {
        const etat = useAuthStore.getState();
        router.replace(getUserInitialRoute({ user: etat.user, permissions: etat.permissions }).route);
      }
    } catch (caught) {
      setError(caught);
      const requestError = caught instanceof RequestError ? caught : null;
      if (requestError?.fields?.length) {
        setFieldErrors(
          Object.fromEntries(requestError.fields.map((field) => [field.field, field.message ?? field.code ?? t('ui.invalide')])),
        );
      }
    }
  };

  return (
    <AuthShell title={t('auth.signupTitle')} subtitle={t('ui.choisissezVotreRoleRenseignezVotreIdentite')}>
      <View style={styles.form}>
        <View style={styles.block}>
          <Text preset="caption" color={COLORS.textPrimary}>
            {t('auth.role')} *
          </Text>
          <ChipRow>
            {SELF_SERVICE_ROLES.map((role) => (
              <FilterChip
                key={role.id}
                label={role.label}
                active={accountType === role.id}
                onPress={() => setAccountType(role.id as SelfServiceAccountType)}
              />
            ))}
          </ChipRow>
        </View>

        <View style={styles.row}>
          <Input
            label={`${t('auth.firstName')} *`}
            value={firstName}
            onChangeText={setFirstName}
            placeholder={t('ui.aminata')}
            icon="person-outline"
            autoCapitalize="words"
            error={fieldErrors.firstName ?? null}
          />
          <Input
            label={`${t('auth.lastName')} *`}
            value={lastName}
            onChangeText={setLastName}
            placeholder={t('ui.kone')}
            autoCapitalize="words"
            error={fieldErrors.lastName ?? null}
          />
        </View>

        <Input
          label={`${t('auth.email')} *`}
          value={email}
          onChangeText={setEmail}
          onBlur={() => setTouched(true)}
          placeholder="vous@exemple.com"
          icon="mail-outline"
          autoCapitalize="none"
          keyboardType="email-address"
          error={fieldErrors.email ?? (emailInvalid ? t('ui.adresseEMailInvalide') : null)}
        />

        <Input
          label={`${t('auth.phone')} *`}
          value={phone}
          onChangeText={setPhone}
          onBlur={() => setTouched(true)}
          placeholder="+243812345678"
          icon="call-outline"
          keyboardType="phone-pad"
          helper={t('ui.formatInternational8A15Chiffres')}
          error={fieldErrors.phone ?? (phoneInvalid ? 'Téléphone au format international requis (ex. +243812345678)' : null)}
        />

        <View style={styles.block}>
          <Input
            label={`${t('auth.country')} *`}
            value={countrySearch}
            onChangeText={setCountrySearch}
            onBlur={() => setTouched(true)}
            placeholder={(countries.data ?? []).find((country) => country.code === countryCode)?.name ?? 'CD'}
            icon="globe-outline"
          />
          <ChipRow>
            {visibleCountryOptions.map((country) => (
              <FilterChip
                key={country.code}
                label={`${country.name} (${country.code})`}
                active={countryCode === country.code}
                onPress={() => { setCountryCode(country.code); setCountrySearch(country.name); }}
              />
            ))}
          </ChipRow>
          {fieldErrors.countryCode || countryInvalid ? <Text preset="caption" color={COLORS.error}>{fieldErrors.countryCode ?? t('ui.codePaysA2Lettres')}</Text> : null}
        </View>
        <View style={styles.row}>
          <Input
            label={`${t('auth.password')} *`}
            value={password}
            onChangeText={setPassword}
            onBlur={() => setTouched(true)}
            placeholder={t('ui.n8CaracteresMinimum')}
            icon="lock-closed-outline"
            secure
            error={fieldErrors.password ?? (passwordShort ? t('ui.n8CaracteresMinimum_74197') : null)}
          />
        </View>

        <Input
          label="Confirmation du mot de passe *"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          placeholder="Retapez le mot de passe"
          icon="lock-closed-outline"
          secure
          error={fieldErrors.confirmPassword ?? null}
        />

        <View style={styles.row}>
          <Input
            label="Province *"
            value={province}
            onChangeText={setProvince}
            placeholder="Kinshasa"
            icon="location-outline"
          />
          <Input
            label="Ville *"
            value={city}
            onChangeText={setCity}
            placeholder="Kinshasa"
            icon="location-outline"
          />
        </View>

        <PressableScale onPress={() => setAcceptedTerms((value) => !value)}>
          <View style={styles.termsRow}>
            <View style={[styles.checkbox, acceptedTerms ? styles.checkboxActive : null]} />
            <Text preset="bodySm" color={COLORS.textPrimary}>J'accepte les conditions d'utilisation. *</Text>
          </View>
        </PressableScale>

        {accountType === 'COOPERATIVE_ADMIN' ? (
          <Card tone="pale" style={styles.notice}>
            <Text preset="bodySm" color={COLORS.slateGray} style={styles.lineHeight}>{t('ui.uneOrganisationDeTypeCooperativeSera')}</Text>
          </Card>
        ) : null}

        {error ? <ErrorState error={error} showRequestId /> : null}

        <Button label={t('auth.signupCta')} onPress={() => void submit()} variant="primary" size="lg" fullWidth loading={busy} />

        <Divider label="ou" />

        <View style={styles.footer}>
          <Text preset="bodySm" color={COLORS.slateGray}>
            {t('auth.hasAccount')}
          </Text>
          <PressableScale onPress={() => router.push('/auth/login')}>
            <Text preset="bodyMedium" color={COLORS.forestGreen}>
              {t('nav.login')}
            </Text>
          </PressableScale>
        </View>
      </View>
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  form: { gap: SPACING.md },
  block: { gap: SPACING.sm },
  row: { flexDirection: 'row', gap: SPACING.md, flexWrap: 'wrap' },
  lineHeight: { lineHeight: 20 },
  notice: { backgroundColor: TINTS.goldBg },
  footer: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, justifyContent: 'center' },
  termsRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: COLORS.lightBorder,
    backgroundColor: COLORS.pureWhite,
  },
  checkboxActive: { borderColor: COLORS.forestGreen, backgroundColor: COLORS.forestGreen },
});
