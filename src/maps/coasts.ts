// How far two sea neighbours are apart, nearest coast to nearest coast (Phase 12 step 3b), from src/maps/sea140.ts.
import { sea140 } from './sea140.ts';

const byPair = new Map(sea140.flatMap((c) => c.seaNeighbours.map((other, i) => [`${c.id}|${other}`, c.coastKm[i]] as const)));

/** Whole km between the coasts of two sea neighbours of the start of the game; 0 for any other pair. */
export const coastKm = (a: string, b: string): number => byPair.get(`${a}|${b}`) ?? 0;
