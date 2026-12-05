import type { HourlyRow } from "@/lib/earnings";
import type { Spot } from "@/lib/spots";

/** Public, fictional day and night earnings used by the judge demo. Never mixed with rider records. */
export const DEMO_EARNINGS: HourlyRow[] = [
  { date: "2026-12-01", hour: 11, orders: 2, rm: 13.4 },
  { date: "2026-12-01", hour: 12, orders: 3, rm: 21.0 },
  { date: "2026-12-01", hour: 13, orders: 3, rm: 19.5 },
  { date: "2026-12-01", hour: 14, orders: 1, rm: 5.2 },
  { date: "2026-12-01", hour: 18, orders: 3, rm: 22.8 },
  { date: "2026-12-01", hour: 20, orders: 3, rm: 20.4 },
  { date: "2026-12-01", hour: 21, orders: 2, rm: 13.6 },
  { date: "2026-12-01", hour: 22, orders: 2, rm: 14.0 },
  { date: "2026-12-01", hour: 23, orders: 1, rm: 6.8 },
  { date: "2026-12-01", hour: 0, orders: 2, rm: 12.0 },
  { date: "2026-12-01", hour: 1, orders: 1, rm: 5.9 },
];

export const DEMO_LOCATION = { lat: 3.1165, lon: 101.6225, label: "Petaling Jaya" } as const;

/** Clearly fictional nearby places for a stable, permission-free walkthrough. */
export const DEMO_SPOTS: (Spot & { distanceM: number; waze: string; gmaps: string })[] = [
  { name: "Petrol station · sample", lat: 3.1165, lon: 101.6225, distanceM: 420, tier: "osm" as const, type: "petrol", verifiedAt: null, notes: null, hasShade: null, hasSeating: null, hasWater: null, hasAc: null, waze: "", gmaps: "" },
  { name: "Convenience store · sample", lat: 3.1191, lon: 101.625, distanceM: 680, tier: "osm" as const, type: "convenience", verifiedAt: null, notes: null, hasShade: null, hasSeating: null, hasWater: null, hasAc: null, waze: "", gmaps: "" },
  { name: "Community hall · sample", lat: 3.1138, lon: 101.6189, distanceM: 910, tier: "osm" as const, type: "other", verifiedAt: null, notes: null, hasShade: null, hasSeating: null, hasWater: null, hasAc: null, waze: "", gmaps: "" },
];

/** Tap-to-preview OCR cases. The screenshots and matching output are fictional fixtures. */
export const DEMO_EARNING_SAMPLES = [
  {
    id: "sample-1",
    screenTotalRM: 28.5,
    rows: [
      { time: "12:05", amountRM: "6.20", lowConfidence: false },
      { time: "12:42", amountRM: "7.50", lowConfidence: false },
      { time: "13:10", amountRM: "6.80", lowConfidence: false },
      { time: "14:25", amountRM: "8.00", lowConfidence: false },
    ],
  },
  {
    id: "sample-2",
    screenTotalRM: 30.3,
    rows: [
      { time: "11:18", amountRM: "5.80", lowConfidence: false },
      { time: "11:54", amountRM: "8.00", lowConfidence: true },
      { time: "12:30", amountRM: "6.50", lowConfidence: false },
      { time: "13:06", amountRM: "9.00", lowConfidence: false },
    ],
  },
  {
    id: "sample-3",
    screenTotalRM: null,
    rows: [
      { time: "17:12", amountRM: "7.20", lowConfidence: false },
      { time: "17:46", amountRM: "6.40", lowConfidence: false },
      { time: "18:20", amountRM: "8.10", lowConfidence: false },
    ],
  },
] as const;
