// Labels for the structured pet details (must match server/services/petDetails.js).

export const GENDERS = [
  { value: 'MALE', label: 'Male', symbol: '♂' },
  { value: 'FEMALE', label: 'Female', symbol: '♀' },
  { value: 'MIXED', label: 'Pair / group', symbol: '⚥' },
  { value: 'UNKNOWN', label: 'Not sure', symbol: '' }
];

export const VACCINATION = [
  { value: 'YES', label: 'Fully vaccinated' },
  { value: 'PARTIAL', label: 'Partly vaccinated' },
  { value: 'NO', label: 'Not vaccinated' },
  { value: 'UNKNOWN', label: 'Not sure' }
];

export const HEALTH_FLAGS = [
  { key: 'dewormed', label: 'Dewormed' },
  { key: 'vetChecked', label: 'Vet checked' },
  { key: 'microchipped', label: 'Microchipped' },
  { key: 'neutered', label: 'Neutered / spayed' },
  { key: 'papers', label: 'Pedigree / KCI papers' }
];

export const TRAITS = [
  { value: 'KID_FRIENDLY', label: 'Good with kids', emoji: '👶' },
  { value: 'PET_FRIENDLY', label: 'Good with other pets', emoji: '🐾' },
  { value: 'TRAINED', label: 'House / litter trained', emoji: '🏠' },
  { value: 'CALM', label: 'Calm', emoji: '😌' },
  { value: 'PLAYFUL', label: 'Playful', emoji: '🎾' },
  { value: 'ACTIVE', label: 'Very active', emoji: '⚡' }
];

export const INCLUDES = [
  { value: 'FOOD', label: 'Food', emoji: '🥣' },
  { value: 'BED_CAGE', label: 'Bed / cage', emoji: '🛏️' },
  { value: 'TANK', label: 'Tank / aquarium', emoji: '🐠' },
  { value: 'TOYS', label: 'Toys', emoji: '🧸' },
  { value: 'VET_RECORDS', label: 'Vet records', emoji: '📋' },
  { value: 'ACCESSORIES', label: 'Leash / accessories', emoji: '🦮' }
];

export const AGE_UNITS = [
  { value: 'weeks', label: 'Weeks', perYear: 52 },
  { value: 'months', label: 'Months', perYear: 12 },
  { value: 'years', label: 'Years', perYear: 1 }
];

export const labelOf = (list, value) => list.find((item) => item.value === value)?.label || '';
export const genderOf = (value) => GENDERS.find((item) => item.value === value);

// Age is stored in years. Convert to / from what the seller typed.
export function toYears(amount, unit) {
  const per = AGE_UNITS.find((item) => item.value === unit)?.perYear || 1;
  return Math.round((Number(amount) / per) * 10000) / 10000;
}

export function fromYears(years) {
  const value = Number(years);
  if (!Number.isFinite(value)) return { amount: '', unit: 'months' };
  if (value >= 1 && Number.isInteger(Math.round(value * 100) / 100)) return { amount: String(Math.round(value * 100) / 100), unit: 'years' };
  if (value >= 1) return { amount: String(Math.round(value * 10) / 10), unit: 'years' };
  const months = value * 12;
  if (Math.abs(months - Math.round(months)) < 0.05 && Math.round(months) >= 1) return { amount: String(Math.round(months)), unit: 'months' };
  return { amount: String(Math.max(1, Math.round(value * 52))), unit: 'weeks' };
}
