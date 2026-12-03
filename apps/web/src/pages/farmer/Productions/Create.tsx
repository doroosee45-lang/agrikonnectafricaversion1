import { useEffect, useMemo, useState } from 'react';
import { useNavigate, Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { AuthGate, Button, Card, ErrorState, Input, Section, Text, TextArea } from '@/components/ui';
import { farmApi, plotApi, productionApi, referenceApi } from '@/services/endpoints';
import { queryKeys } from '@/services/query';
import type { Production, ProductionCreated } from '@/services/types';
import { useAuthStore } from '@/store/auth';
import { COLORS } from '@/theme';

const UNITS = ['KG', 'TONNE', 'SAC_50KG', 'SAC_100KG'] as const;
const GRADES = ['GRADE_A', 'GRADE_B', 'STANDARD'] as const;

export default function CreateHarvest() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated');
  const [farmId, setFarmId] = useState('');
  const [plotId, setPlotId] = useState('');
  const [cropId, setCropId] = useState('');
  const [harvestDate, setHarvestDate] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState<(typeof UNITS)[number]>('KG');
  const [qualityGrade, setQualityGrade] = useState('');
  const [lossesQuantity, setLossesQuantity] = useState('');
  const [observations, setObservations] = useState('');
  const [lotCode, setLotCode] = useState('');
  const [yieldPerHa, setYieldPerHa] = useState<number | null>(null);
  const [error, setError] = useState<unknown>(null);
  const queryClient = useQueryClient();

  const farms = useQuery({ queryKey: queryKeys.farms.list({ limit: 100 }), queryFn: () => farmApi.list({ limit: 100 }).then((result) => result.data) });
  const plots = useQuery({ queryKey: queryKeys.plots.list({ farmId, limit: 100 }), queryFn: () => plotApi.list({ farmId, limit: 100 }).then((result) => result.data), enabled: Boolean(farmId) });
  const crops = useQuery({ queryKey: queryKeys.crops.all, queryFn: () => referenceApi.crops().then((result) => result.data) });
  const existing = useQuery({ queryKey: queryKeys.productions.one(id ?? ''), queryFn: () => productionApi.get(id!).then((result) => result.data), enabled: Boolean(id) });
  const selectedPlot = useMemo(() => (plots.data ?? []).find((plot) => plot.id === plotId), [plots.data, plotId]);
  useEffect(() => {
    const production = existing.data;
    if (!production) return;
    setFarmId(production.farmId);
    setPlotId(production.plotId ?? '');
    setCropId(production.cropId);
    setHarvestDate(production.harvestedAt.slice(0, 10));
    setQuantity(String(production.quantity));
    setUnit(UNITS.includes(production.unit as (typeof UNITS)[number]) ? production.unit as (typeof UNITS)[number] : 'KG');
    setQualityGrade(production.quality ?? '');
    setLossesQuantity(production.lossesQuantity ? String(production.lossesQuantity) : '');
    setObservations(production.observations ?? '');
    setLotCode(production.lotCode ?? '');
    setYieldPerHa(production.yieldPerHa ?? null);
  }, [existing.data]);

  const create = useMutation({
    mutationFn: async (): Promise<{ kind: 'created'; data: ProductionCreated } | { kind: 'updated'; data: Production }> => {
      const payload = {
        farmId,
        ...(plotId ? { plotId } : {}),
        cropId,
        harvestDate,
        quantity: Number(quantity),
        unit,
        ...(qualityGrade ? { qualityGrade } : {}),
        ...(lossesQuantity ? { lossesQuantity: Number(lossesQuantity) } : {}),
        ...(observations.trim() ? { observations: observations.trim() } : {}),
      };
      if (id) {
        const result = await productionApi.update(id, payload);
        return { kind: 'updated', data: result.data };
      }
      const result = await productionApi.create(payload);
      return { kind: 'created', data: result.data };
    },
    onSuccess: (result) => {
      // Audit WM-M5 — liste des récoltes et tableau de bord (parité Mobile, productions.tsx).
      void queryClient.invalidateQueries({ queryKey: queryKeys.productions.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.me });
      if (result.kind === 'created') {
        setLotCode(result.data.production.lotCode ?? '');
        setYieldPerHa(result.data.computed.yieldPerHa ?? null);
      } else {
        setLotCode(result.data.lotCode ?? lotCode);
        setYieldPerHa(selectedPlot?.areaHa && selectedPlot.areaHa > 0 ? result.data.quantity / selectedPlot.areaHa : null);
      }
      setError(null);
    },
    onError: setError,
  });

  return (
    <Section>
      <AuthGate isAuthenticated={isAuthenticated} title="Déclarer une récolte" icon="🌾">
        <div style={{ maxWidth: 720 }}>
          <Link to="/farmer/productions" style={{ color: COLORS.slateGray, textDecoration: 'none' }}>Retour aux récoltes</Link>
          <Text preset="h1" style={{ margin: '16px 0 24px' }}>{id ? 'Modifier une récolte' : 'Déclaration de récolte'}</Text>
          <Card tone="white">
            <div style={formStyle}>
              <Select label="Exploitation *" value={farmId} onChange={(value) => { setFarmId(value); setPlotId(''); }} options={(farms.data ?? []).map((farm) => [farm.id, farm.name])} />
              <Select label="Parcelle" value={plotId} onChange={setPlotId} options={(plots.data ?? []).map((plot) => [plot.id, plot.name])} optional />
              <Select label="Culture *" value={cropId} onChange={setCropId} options={(crops.data ?? []).map((crop) => [crop.id, crop.names?.fr ?? crop.slug])} />
              <Input label="Date de récolte *" type="date" value={harvestDate} onChange={(event) => setHarvestDate(event.target.value)} required />
              <Input label="Quantité *" type="number" min="0.000001" step="any" value={quantity} onChange={(event) => setQuantity(event.target.value)} required />
              <Select label="Unité *" value={unit} onChange={(value) => setUnit(value as (typeof UNITS)[number])} options={UNITS.map((value) => [value, value])} />
              <Select label="Qualité" value={qualityGrade} onChange={setQualityGrade} options={GRADES.map((value) => [value, value])} optional />
              <Input label="Pertes post-récolte" type="number" min="0" step="any" value={lossesQuantity} onChange={(event) => setLossesQuantity(event.target.value)} optionalLabel="Optionnel" />
              <TextArea label="Observations" value={observations} onChange={(event) => setObservations(event.target.value)} minHeight={90} optionalLabel="Optionnel" />
              <Input label="Code de lot (généré par l’API)" value={lotCode || 'Généré après enregistrement'} readOnly />
              <Input label="Rendement calculé (quantité / ha)" value={yieldPerHa === null ? 'Calculé si une parcelle est sélectionnée' : String(yieldPerHa)} readOnly />
              {error ? <ErrorState error={error} showRequestId /> : null}
              <Button label={id ? 'Enregistrer les modifications' : 'Enregistrer la récolte'} onClick={() => create.mutate()} loading={create.isPending} disabled={!farmId || !cropId || !harvestDate || !quantity || Number(quantity) <= 0} />
              {lotCode ? <Button label="Retour aux récoltes" variant="outline" onClick={() => navigate('/farmer/productions')} /> : null}
            </div>
          </Card>
        </div>
      </AuthGate>
    </Section>
  );
}

function Select({ label, value, onChange, options, optional = false }: { label: string; value: string; onChange: (value: string) => void; options: string[][]; optional?: boolean }) {
  return (
    <label style={{ display: 'grid', gap: 6, color: COLORS.textPrimary, fontSize: 13, fontWeight: 600 }}>
      {label}{optional ? ' (optionnel)' : ''}
      <select value={value} onChange={(event) => onChange(event.target.value)} required={!optional} style={selectStyle}>
        <option value="">Sélectionner</option>
        {options.map(([optionValue, optionLabel]) => <option key={optionValue} value={optionValue}>{optionLabel}</option>)}
      </select>
    </label>
  );
}

const formStyle = { display: 'grid', gap: 16 } as const;
const selectStyle = { width: '100%', height: 44, padding: '0 12px', border: `1px solid ${COLORS.lightBorder}`, borderRadius: 8, background: COLORS.pureWhite, color: COLORS.textPrimary } as const;
