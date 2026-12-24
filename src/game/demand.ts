// Demand limits (Phase 5 step 8; ★ not in the concept; owner, 22 December 2026): how much tourism, trade, finance and
// capital-made services a country can sell in a year, as a share of its goods output (agriculture, mining, energy,
// industry, manufacturing). It is the goods output of the last turn, because this turn's depends on energy and energy
// depends on these sectors. At the limit a sector's output stops and only the workers it needs have a job (jobs.ts).
// After a strike (revolts.ts) or with land lost in a war the limit counts the goods output there would have been without it, so that one loss does not
// lower these sectors twice.
// A Trade alliance raises the limit of the trade sector as much as its output (Phase 9 step 2, section 22), so at the limit the same
// workers and capital make more.
// Services always sell what labour makes; only the part added by capital is limited, so their workers always have jobs.
import type { GameState } from './state.ts';
import type { CountryState } from './world-turn1.ts';
import { allianceTradeBonus } from './alliance-terms.ts';
import { satelliteOutput } from './effects.ts';

export const goodsSectors = ['agriculture', 'mining', 'energy', 'industry', 'manufacturing'] as const;

/** The most output of the year, money units; for services the most that capital can add. */
export interface DemandLimits {
  tourism: number;
  trade: number;
  finance: number;
  servicesCapital: number;
}
export type LimitedSector = 'tourism' | 'trade' | 'finance';
export const isLimited = (k: string): k is LimitedSector => k === 'tourism' || k === 'trade' || k === 'finance';

/** Own culture per person ÷ world average, between the limits of settings.cultureFactor (section 6); 1 while nobody has
 *  culture. */
export function cultureFactor(state: GameState, c: CountryState): number {
  const people = (x: CountryState): number => x.people.children + x.people.workingAge + x.people.elderly;
  let culture = 0, persons = 0;
  for (const x of state.countries) {
    culture += x.culture;
    persons += people(x);
  }
  if (culture === 0) return 1;
  const { lowest, highest } = state.settings.cultureFactor;
  const own = people(c) > 0 ? c.culture / people(c) : 0;
  return Math.min(highest, Math.max(lowest, own / (culture / persons)));
}

/** The limits that follow from the output in the state: before production that is last turn's; after it, these are the
 *  limits of the next turn. */
export function demandLimits(state: GameState, c: CountryState): DemandLimits {
  const s = state.settings.demandLimits;
  for (const [k, v] of Object.entries(s)) if (!(Number.isFinite(v) && v >= 0)) throw new Error(`demandLimits.${k} must be a number, 0 or more: ${v}`);
  let goods = 0;
  for (const k of goodsSectors) goods += c.output[k];
  goods /= 1 - c.strike; // c.strike belongs to c.output: last turn's before production, this turn's after it
  const orbit = (k: 'trade' | 'finance' | 'services'): number => 1 + satelliteOutput(c, state.settings, k);
  return { tourism: goods * s.tourism * cultureFactor(state, c), trade: goods * s.trade * (1 + allianceTradeBonus(state, c.data.id)) * orbit('trade'), finance: goods * s.finance * orbit('finance'), servicesCapital: goods * s.servicesCapital * orbit('services') };
}
