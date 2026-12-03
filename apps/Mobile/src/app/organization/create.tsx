import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useMutation } from '@tanstack/react-query';

import { AppHeader } from '@/components/app/AppHeader';
import { AuthGate, Button, Card, ChipRow, ErrorState, FilterChip, Input, Screen, Section, Text, TextArea } from '@/components/ui';
import { useI18n } from '@/i18n';
import { organizationApi, referenceApi } from '@/services/api/endpoints';
import { urlHttps, urlsHttps } from '@/lib/validation-client';
import { useAuthStore } from '@/store/auth';
import { COLORS } from '@/theme/colors';
import { SPACING } from '@/theme/space';
import { useQuery } from '@tanstack/react-query';

export default function OrganizationCreate() {
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated');
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [type, setType] = useState('COOPERATIVE');
  const [countryCode, setCountryCode] = useState('CD');
  const [province, setProvince] = useState('');
  const [city, setCity] = useState('');
  const [currency, setCurrency] = useState('CDF');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [description, setDescription] = useState('');
  const [documents, setDocuments] = useState('');
  const [error, setError] = useState<unknown>(null);
  const countries = useQuery({ queryKey: ['countries'], queryFn: () => referenceApi.countries().then((result) => result.data) });

  const create = useMutation({
    mutationFn: () => organizationApi.create({
      name: name.trim(),
      type,
      countryCode,
      province: province.trim(),
      city: city.trim(),
      currency: currency.trim().toUpperCase(),
      address: address.trim() || undefined,
      phone: phone.trim() || undefined,
      email: email.trim() || undefined,
      logoUrl: urlHttps('URL du logo', logoUrl) || undefined,
      description: description.trim() || undefined,
      documents: urlsHttps('Documents', documents.split(',')),
    }),
    onSuccess: () => { setError(null); router.push('/organization'); },
    onError: (caught) => setError(caught),
  });

  return (
    <Screen background={COLORS.naturalWhite}>
      <AppHeader title={t('ui.creerUneOrganisation')} subtitle={t('ui.enregistrezVotreOrganisation')} />
      <Section bare contentStyle={styles.section}>
        <AuthGate isAuthenticated={isAuthenticated} title={t('ui.creerUneOrganisation')} icon="business-outline">
          <Card tone="white">
            <View style={styles.form}>
              <Input label={`${t('ui.nom')} *`} value={name} onChangeText={setName} />
              <View style={styles.group}>
                <Text preset="caption" color={COLORS.textPrimary}>{t('ui.type')} *</Text>
                <ChipRow>
                  <FilterChip label="Coopérative" active={type === 'COOPERATIVE'} onPress={() => setType('COOPERATIVE')} />
                  <FilterChip label="Entreprise agricole" active={type === 'AGRICULTURAL_COMPANY'} onPress={() => setType('AGRICULTURAL_COMPANY')} />
                </ChipRow>
              </View>
              <View style={styles.group}>
                <Text preset="caption" color={COLORS.textPrimary}>{t('ui.pays')} *</Text>
                {countries.isError ? <ErrorState error={countries.error} onRetry={() => void countries.refetch()} /> : (
                  <ChipRow>
                    {(countries.data ?? []).map((country) => (
                      <FilterChip key={country.code} label={`${country.name} (${country.code})`} active={countryCode === country.code} onPress={() => { setCountryCode(country.code); setCurrency(country.defaultCurrency); }} />
                    ))}
                  </ChipRow>
                )}
              </View>
              <Input label="Province *" value={province} onChangeText={setProvince} />
              <Input label="Ville / Territoire *" value={city} onChangeText={setCity} />
              <Input label="Devise ISO 4217 *" value={currency} onChangeText={(value) => setCurrency(value.toUpperCase().slice(0, 3))} maxLength={3} autoCapitalize="characters" />
              <Input label="Adresse complète" value={address} onChangeText={setAddress} optionalLabel="Optionnel" />
              <Input label="Téléphone officiel" value={phone} onChangeText={setPhone} keyboardType="phone-pad" optionalLabel="Optionnel" />
              <Input label="E-mail de contact" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" optionalLabel="Optionnel" />
              <Input label="URL du logo" value={logoUrl} onChangeText={setLogoUrl} autoCapitalize="none" optionalLabel="Optionnel" />
              <TextArea label={t('ui.description')} value={description} onChangeText={setDescription} minHeight={100} optionalLabel="Optionnel" />
              <Input label="Documents justificatifs (URLs séparées par des virgules)" value={documents} onChangeText={setDocuments} autoCapitalize="none" optionalLabel="Optionnel" />
              {error ? <ErrorState error={error} /> : null}
              <Text preset="caption" color={COLORS.slateGray}>{t('ui.lesChampsMarquesDUnAsterisque')}</Text>
              <Button label={t('ui.creer')} onPress={() => create.mutate()} loading={create.isPending} disabled={!name.trim() || !province.trim() || !city.trim() || !/^[A-Z]{3}$/.test(currency)} />
            </View>
          </Card>
        </AuthGate>
      </Section>
    </Screen>
  );
}
const styles = StyleSheet.create({ section: { paddingTop: SPACING.sm, paddingBottom: SPACING.xxl }, form: { gap: SPACING.md }, group: { gap: SPACING.sm } });
