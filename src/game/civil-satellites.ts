// What civil satellites add (Phase 12 step 5e-3, sections 47 and 48; owner, 24 December 2026). Building, upkeep and materials are in
// satellites.ts, offers and answers in sharing.ts, both with the kind 'civil'. Not in the concept:
// - stage 2, right after the departments have their money: countries pay for the civil satellites of others that they use this year
//   (sharing.ts, "civilSharingPayment"), then the satellites that help this year are counted: the own ones and one for each country that
//   shares, at most settings.civilSatellites.mostCounted. All own ones were built before this year, so new ones and new agreements count
//   from the next year on. The number then stands for the whole year, also if a war or sanction ends an agreement in stage 6;
// - each adds settings.civilSatellites.food to the food per hectare, .output to services, trade and finance and to their demand limits, and
//   .transport to what lowers the transport cost per km (effects.ts, demand.ts). The effects of the science levels stay and are added.
import type { GameState } from './state.ts';
import type { CountryState } from './world-turn1.ts';
import type { Settings } from './settings.ts';
import { calculate } from './calclog.ts';
import { payForShares, sharesLeft } from './sharing.ts';

export function checkCivilSettings(s: Settings): void {
  const { mostCounted, food, output, transport } = s.civilSatellites;
  if (!(Number.isSafeInteger(mostCounted) && mostCounted >= 0)) throw new Error(`civilSatellites.mostCounted must be a whole number, 0 or more: ${mostCounted}`);
  for (const [k, n] of Object.entries({ food, output, transport })) if (!(Number.isFinite(n) && n >= 0)) throw new Error(`civilSatellites.${k} must be a number, 0 or more: ${n}`);
}

/** The countries whose civil satellites this country uses, by an agreement in force. */
export const civilGivers = (state: GameState, id: string): string[] => Object.values(state.civilShares).filter((x) => x.receiver === id && x.status === 2).map((x) => x.giver).sort();

/** The civil satellites that would help this country now. */
export const helping = (state: GameState, c: CountryState): number => Math.min(state.settings.civilSatellites.mostCounted, c.civilSatellites + civilGivers(state, c.data.id).length);

/** Stage 2, after the departments: payments, then one logged calculation for each country whose number changes. */
export function civilSatelliteStage(state: GameState): void {
  checkCivilSettings(state.settings);
  sharesLeft(state, 'civil');
  payForShares(state, 'civil');
  for (const c of state.countries) {
    const now = helping(state, c);
    if (now === c.civilBenefit) continue;
    calculate(state, { rule: 'civilSatelliteBenefit', section: '48', subject: c.data.id, inputs: { own: c.civilSatellites, received: civilGivers(state, c.data.id).length, mostCounted: state.settings.civilSatellites.mostCounted },
      result: { now }, sets: [{ address: `${c.data.id}.civilBenefit`, value: now }] });
  }
}
