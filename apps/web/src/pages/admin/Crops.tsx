import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { AuthGate, Button, Card, ErrorState, Input, LoadingState, Section, Text } from '@/components/ui';
import { cropApi, referenceApi } from '@/services/endpoints';
import { queryKeys } from '@/services/query';
import { useAuthStore } from '@/store/auth';
import { COLORS } from '@/theme';

const CATEGORIES = ['CEREALES', 'TUBERCULES', 'LEGUMINEUSES', 'MARAICHAGE', 'PERENNES'] as const;

export default function AdminCrops() {
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated');
  const queryClient = useQueryClient();
  const [editingId, setEditingId] = useState('');
  const [commonName, setCommonName] = useState('');
  const [scientificName, setScientificName] = useState('');
  const [botanicalFamily, setBotanicalFamily] = useState('');
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('CEREALES');
  const [cycleDurationDays, setCycleDurationDays] = useState('');
  const [waterNeeds, setWaterNeeds] = useState('');
  const [soilPreferences, setSoilPreferences] = useState('');
  const [referenceYield, setReferenceYield] = useState('');
  const [scientificSource, setScientificSource] = useState('');
  const crops = useQuery({ queryKey: queryKeys.crops.all, queryFn: () => referenceApi.crops().then((result) => result.data), enabled: isAuthenticated });

  const reset = () => {
    setEditingId('');
    setCommonName('');
    setScientificName('');
    setBotanicalFamily('');
    setCategory('CEREALES');
    setCycleDurationDays('');
    setWaterNeeds('');
    setSoilPreferences('');
    setReferenceYield('');
    setScientificSource('');
  };
  const payload = () => ({
    commonName: commonName.trim(),
    scientificName: scientificName.trim() || undefined,
    botanicalFamily: botanicalFamily.trim() || undefined,
    category,
    cycleDurationDays: cycleDurationDays ? Number(cycleDurationDays) : undefined,
    waterNeeds: waterNeeds.trim() || undefined,
    soilPreferences: soilPreferences.trim() || undefined,
    referenceYield: referenceYield ? Number(referenceYield) : undefined,
    scientificSource: scientificSource.trim() || undefined,
  });
  const save = useMutation({
    mutationFn: () => editingId ? cropApi.update(editingId, payload()) : cropApi.create(payload()),
    onSuccess: async () => {
      reset();
      await queryClient.invalidateQueries({ queryKey: queryKeys.crops.all });
    },
  });

  const edit = (crop: NonNullable<typeof crops.data>[number]) => {
    setEditingId(crop.id);
    setCommonName(crop.commonName ?? crop.names?.fr ?? '');
    setScientificName(crop.scientificName ?? '');
    setBotanicalFamily(crop.botanicalFamily ?? '');
    setCategory(CATEGORIES.includes(crop.category as (typeof CATEGORIES)[number]) ? crop.category as (typeof CATEGORIES)[number] : 'CEREALES');
    setCycleDurationDays(crop.cycleDurationDays ? String(crop.cycleDurationDays) : '');
    setWaterNeeds(crop.waterNeeds ?? '');
    setSoilPreferences(crop.soilPreferences ?? '');
    setReferenceYield(crop.referenceYield ? String(crop.referenceYield) : '');
    setScientificSource(crop.scientificSource ?? '');
  };

  return (
    <Section>
      <AuthGate isAuthenticated={isAuthenticated} title="Référentiel des cultures" icon="🌱">
        <div style={{ maxWidth: 920, display: 'grid', gap: 20 }}>
          <Text preset="h1">Référentiel des cultures</Text>
          <Card tone="white">
            <form onSubmit={(event) => { event.preventDefault(); save.mutate(); }} style={formStyle}>
              <Text preset="h3">{editingId ? 'Modifier une culture' : 'Ajouter une culture'}</Text>
              <Input label="Nom commun *" value={commonName} onChange={(event) => setCommonName(event.target.value)} required />
              <Input label="Nom scientifique" value={scientificName} onChange={(event) => setScientificName(event.target.value)} optionalLabel="Optionnel" />
              <Input label="Famille botanique" value={botanicalFamily} onChange={(event) => setBotanicalFamily(event.target.value)} optionalLabel="Optionnel" />
              <label style={labelStyle}>
                Catégorie *
                <select value={category} onChange={(event) => setCategory(event.target.value as (typeof CATEGORIES)[number])} style={selectStyle}>
                  {CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
              </label>
              <Input label="Durée du cycle (jours)" type="number" min="1" value={cycleDurationDays} onChange={(event) => setCycleDurationDays(event.target.value)} optionalLabel="Optionnel" />
              <Input label="Besoins en eau" value={waterNeeds} onChange={(event) => setWaterNeeds(event.target.value)} optionalLabel="Optionnel" />
              <Input label="Préférences pédologiques" value={soilPreferences} onChange={(event) => setSoilPreferences(event.target.value)} optionalLabel="Optionnel" />
              <Input label="Rendement de référence" type="number" min="0" step="any" value={referenceYield} onChange={(event) => setReferenceYield(event.target.value)} optionalLabel="Optionnel" />
              <Input label="Source scientifique" value={scientificSource} onChange={(event) => setScientificSource(event.target.value)} optionalLabel="Optionnel" />
              {save.error ? <ErrorState error={save.error} showRequestId /> : null}
              <div style={{ display: 'flex', gap: 10 }}>
                <Button label={editingId ? 'Enregistrer la culture' : 'Ajouter la culture'} type="submit" loading={save.isPending} disabled={!commonName.trim()} />
                {editingId ? <Button label="Annuler" type="button" variant="outline" onClick={reset} /> : null}
              </div>
            </form>
          </Card>
          {crops.isLoading ? <LoadingState count={3} height={72} /> : crops.isError ? <ErrorState error={crops.error} onRetry={() => void crops.refetch()} /> : (
            <div style={listStyle}>
              {(crops.data ?? []).map((crop) => (
                <Card key={crop.id} tone="white" style={rowStyle}>
                  <div>
                    <Text preset="bodyMd">{crop.commonName ?? crop.names?.fr ?? crop.slug}</Text>
                    <Text preset="caption" color={COLORS.slateGray}>{crop.scientificName ?? crop.category} · {crop.category}</Text>
                  </div>
                  <Button label="Modifier" variant="outline" size="sm" onClick={() => edit(crop)} />
                </Card>
              ))}
            </div>
          )}
        </div>
      </AuthGate>
    </Section>
  );
}

const formStyle = { display: 'grid', gap: 14 } as const;
const listStyle = { display: 'grid', gap: 12 } as const;
const rowStyle = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 } as const;
const labelStyle = { display: 'grid', gap: 6, color: COLORS.textPrimary, fontSize: 13, fontWeight: 600 } as const;
const selectStyle = { width: '100%', height: 44, padding: '0 12px', border: `1px solid ${COLORS.lightBorder}`, borderRadius: 8, background: COLORS.pureWhite, color: COLORS.textPrimary } as const;
