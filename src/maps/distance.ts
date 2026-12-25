// Distances between the 140 countries (section 2): great-circle km between their centres (src/data/countries140.ts:
// area centre of the largest piece, members averaged by population). Used for trade transport cost (2% + 0.001%
// per km). Worked out when needed, not stored as a table.
import { countries140 } from '../data/countries140.ts';
import { capitals140 } from './capitals140.ts';

const R = 6371.0088; // mean Earth radius, km
const rad = Math.PI / 180;

/** Great-circle distance in km between two points given in degrees, rounded to a millionth of a km: browsers and Node differ in
 *  the last digit of sines and cosines, and the game must be the same everywhere (Phase 8b; owner, 22 December 2026). */
export function greatCircleKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2
    + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(a))) * 1e6) / 1e6;
}

const centre = new Map(countries140.map((c) => [c.id, c]));

/** Km between the centres of two of the 140 countries, by id. */
export function distanceKm(a: string, b: string): number {
  const p = centre.get(a);
  const q = centre.get(b);
  if (!p || !q) throw new Error(`Unknown country: ${!p ? a : b}`);
  return greatCircleKm(p.centreLat, p.centreLon, q.centreLat, q.centreLon);
}

/** Km between the capitals of two of the 140 countries, by id (Phase 12 step 9b). */
export function capitalKm(a: string, b: string): number {
  const p = capitals140[a];
  const q = capitals140[b];
  if (!p || !q) throw new Error(`Unknown country: ${!p ? a : b}`);
  return greatCircleKm(p[0], p[1], q[0], q[1]);
}
