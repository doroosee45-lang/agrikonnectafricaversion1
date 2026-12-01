import test from 'node:test';
import assert from 'node:assert/strict';

import { registerSchema } from '../src/modules/auth/auth.schema.js';
import { createOrganizationSchema } from '../src/modules/organizations/organizations.schema.js';
import { createFarmSchema } from '../src/modules/farms/farms.schema.js';
import { createPlotSchema } from '../src/modules/plots/plots.schema.js';
import { createProductionSchema } from '../src/modules/productions/productions.schema.js';
import { createCropSchema } from '../src/modules/crops/crops.schema.js';
import { updateMeSchema } from '../src/modules/users/users.schema.js';

const register = {
  accountType: 'FARMER',
  firstName: 'Amina',
  lastName: 'Kone',
  email: 'amina@example.com',
  phone: '+243812345678',
  password: 'secure-password',
  confirmPassword: 'secure-password',
  acceptedTerms: true,
  countryCode: 'CD',
  province: 'Kinshasa',
  city: 'Kinshasa',
  locale: 'fr',
};

test('AUTH V1 requires each identity, contact, confirmation and terms field', () => {
  assert.equal(registerSchema.safeParse(register).success, true);
  for (const field of ['email', 'phone', 'confirmPassword', 'acceptedTerms', 'province', 'city']) {
    const invalid = { ...register };
    delete invalid[field];
    assert.equal(registerSchema.safeParse(invalid).success, false, `${field} must be required`);
  }
  assert.equal(registerSchema.safeParse({ ...register, acceptedTerms: false }).success, false);
  assert.equal(registerSchema.safeParse({ ...register, confirmPassword: 'different-password' }).success, false);
  assert.equal(registerSchema.safeParse({ ...register, accountType: 'BUYER' }).success, false);
  assert.equal(registerSchema.safeParse({ ...register, accountType: 'AGRONOMIST' }).success, false);
});

test('ORG V1 validates required location, ISO currency and optional profile fields', () => {
  const valid = {
    type: 'COOPERATIVE',
    name: 'Coopérative Amani',
    countryCode: 'CD',
    province: 'Kwilu',
    city: 'Kikwit',
    currency: 'CDF',
    address: 'Centre-ville',
    documents: ['https://example.com/statuts.pdf'],
  };
  assert.equal(createOrganizationSchema.safeParse(valid).success, true);
  assert.equal(createOrganizationSchema.safeParse({ ...valid, currency: 'cdf' }).success, false);
  assert.equal(createOrganizationSchema.safeParse({ ...valid, province: '' }).success, false);
});

test('FARM V1 requires farm type and administrative location and validates GPS pairs', () => {
  const valid = {
    name: 'Ferme Amani',
    farmType: 'FAMILIALE',
    countryCode: 'CD',
    province: 'Kwilu',
    territory: 'Bulungu',
    latitude: -5.9,
    longitude: 18.1,
    managerName: 'Amina Kone',
    photos: ['https://example.com/farm.jpg'],
  };
  assert.equal(createFarmSchema.safeParse(valid).success, true);
  assert.equal(createFarmSchema.safeParse({ ...valid, territory: undefined }).success, false);
  assert.equal(createFarmSchema.safeParse({ ...valid, longitude: undefined }).success, false);
});

test('PLOT V1 accepts required closed GeoJSON and rejects open rings', () => {
  const valid = {
    farmId: 'farm_identifier_123',
    name: 'Bloc Nord',
    geometry: {
      type: 'Polygon',
      coordinates: [[[29, -1], [29.1, -1], [29.1, -1.1], [29, -1]]],
    },
    soilType: 'ARGILEUX',
    status: 'ACTIVE',
  };
  assert.equal(createPlotSchema.safeParse(valid).success, true);
  assert.equal(createPlotSchema.safeParse({ ...valid, geometry: { ...valid.geometry, coordinates: [[[29, -1], [29.1, -1], [29.1, -1.1], [29, -1.05]]] } }).success, false);
});

test('HARV V1 validates positive quantity, normalized unit and optional nonnegative losses', () => {
  const valid = {
    farmId: 'farm_identifier_123',
    cropId: 'maize',
    harvestDate: '2026-09-18',
    quantity: 42,
    unit: 'SAC_50KG',
    qualityGrade: 'GRADE_A',
    lossesQuantity: 2,
    observations: 'Récolte matinale',
  };
  assert.equal(createProductionSchema.safeParse(valid).success, true);
  assert.equal(createProductionSchema.safeParse({ ...valid, quantity: 0 }).success, false);
  assert.equal(createProductionSchema.safeParse({ ...valid, unit: 'sacs de 50 kg' }).success, false);
  assert.equal(createProductionSchema.safeParse({ ...valid, lossesQuantity: -1 }).success, false);
});

test('CROP V1 validates all catalog fields and profile edits accept address and language', () => {
  const valid = {
    commonName: 'Maïs',
    scientificName: 'Zea mays',
    botanicalFamily: 'Poaceae',
    category: 'CEREALES',
    cycleDurationDays: 120,
    waterNeeds: 'Modéré',
    soilPreferences: 'Limoneux',
    referenceYield: 4.2,
    scientificSource: 'https://example.com/reference',
  };
  assert.equal(createCropSchema.safeParse(valid).success, true);
  assert.equal(createCropSchema.safeParse({ ...valid, commonName: '' }).success, false);
  assert.equal(updateMeSchema.safeParse({ accountPreferences: { address: 'Kinshasa', language: 'fr' } }).success, true);
});
