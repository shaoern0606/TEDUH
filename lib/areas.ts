// Preset delivery areas across Malaysia (rounded 0.01 deg grid for location-denied fallback).
export type Area = { id: string; name: string; lat: number; lon: number; grid: string };

export function roundGrid(lat: number, lon: number): string {
  return `${lat.toFixed(2)}_${lon.toFixed(2)}`;
}

const RAW: { id: string; name: string; lat: number; lon: number }[] = [
  { id: "petaling-jaya", name: "Petaling Jaya", lat: 3.11, lon: 101.61 },
  { id: "subang-jaya", name: "Subang Jaya", lat: 3.05, lon: 101.58 },
  { id: "shah-alam", name: "Shah Alam", lat: 3.07, lon: 101.52 },
  { id: "kuala-lumpur", name: "Kuala Lumpur", lat: 3.14, lon: 101.69 },
  { id: "puchong", name: "Puchong", lat: 3.03, lon: 101.62 },
  { id: "cheras", name: "Cheras", lat: 3.1, lon: 101.73 },
  { id: "bangsar", name: "Bangsar", lat: 3.13, lon: 101.67 },
  { id: "damansara", name: "Damansara", lat: 3.15, lon: 101.61 },
  { id: "ampang", name: "Ampang", lat: 3.15, lon: 101.76 },
  { id: "klang", name: "Klang", lat: 3.04, lon: 101.45 },
  { id: "universiti-malaya", name: "Universiti Malaya", lat: 3.12, lon: 101.65 },
  { id: "bandar-sunway", name: "Bandar Sunway", lat: 3.07, lon: 101.61 },
  { id: "cyberjaya", name: "Cyberjaya", lat: 2.92, lon: 101.65 },
  { id: "putrajaya", name: "Putrajaya", lat: 2.93, lon: 101.7 },
  { id: "kajang", name: "Kajang / Bangi", lat: 2.99, lon: 101.79 },
  { id: "kepong", name: "Kepong / Selayang", lat: 3.21, lon: 101.64 },
  { id: "setapak", name: "Setapak / Wangsa Maju", lat: 3.2, lon: 101.73 },
  { id: "seremban", name: "Seremban", lat: 2.73, lon: 101.94 },
  { id: "melaka", name: "Melaka", lat: 2.19, lon: 102.25 },
  { id: "johor-bahru", name: "Johor Bahru", lat: 1.49, lon: 103.74 },
  { id: "ipoh", name: "Ipoh", lat: 4.6, lon: 101.09 },
  { id: "george-town", name: "George Town (Penang)", lat: 5.41, lon: 100.33 },
  { id: "kuantan", name: "Kuantan", lat: 3.81, lon: 103.33 },
  { id: "kuching", name: "Kuching", lat: 1.55, lon: 110.34 },
  { id: "kota-kinabalu", name: "Kota Kinabalu", lat: 5.98, lon: 116.07 },
];

export const AREAS: readonly Area[] = RAW.map((a) => ({ ...a, grid: roundGrid(a.lat, a.lon) }));

export function findArea(nameOrId: string | null | undefined): Area | null {
  if (!nameOrId) return null;
  const q = nameOrId.trim().toLowerCase();
  return AREAS.find((a) => a.id === q || a.name.toLowerCase() === q) ?? null;
}
