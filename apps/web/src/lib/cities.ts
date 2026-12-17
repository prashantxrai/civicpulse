export type CityId = 'bengaluru' | 'pune' | 'indore';

export interface CityConfig {
  id: CityId;
  name: string;
  authority: string;
  state: string;
  center: [number, number];
  zoom: number;
}

export const CITIES: CityConfig[] = [
  {
    id: 'bengaluru',
    name: 'Bengaluru',
    authority: 'BBMP',
    state: 'Karnataka',
    center: [12.9615, 77.6387],
    zoom: 12,
  },
  {
    id: 'pune',
    name: 'Pune',
    authority: 'PMC',
    state: 'Maharashtra',
    center: [18.5204, 73.8567],
    zoom: 12,
  },
  {
    id: 'indore',
    name: 'Indore',
    authority: 'IMC',
    state: 'Madhya Pradesh',
    center: [22.7196, 75.8577],
    zoom: 12,
  },
];

export function normalizeCityParam(raw: string | null | undefined): CityId | 'all' {
  const s = (raw || '').trim().toLowerCase();
  if (s === 'all') return 'all';
  if (s === 'pune' || s === 'pmc') return 'pune';
  if (s === 'indore' || s === 'imc') return 'indore';
  return 'bengaluru';
}

export function cityNameFromParam(cityId: CityId | 'all'): string | null {
  if (cityId === 'all') return null;
  return CITIES.find((c) => c.id === cityId)?.name || 'Bengaluru';
}

export function getCityConfig(cityId: string): CityConfig {
  return CITIES.find((c) => c.id === cityId.toLowerCase()) || CITIES[0];
}
