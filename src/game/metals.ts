// Metals for research (Phase 7 step 3, sections 47 and 53; owner, 22 December 2026). Every 100 scientist-points, before the
// population scale and the research speed, need rare earths, lithium and copper (settings.research.metals). Not in the
// concept: research takes them before the factories, and the science department buys the missing ones by itself. In a turn:
// - stage 3: a country expects the metals in its stocks and what its own mines dug last turn, and gets no more default
//   scientists than those are enough for (expectedMetals, science.ts);
// - stage 4: after the mines have run and before the factories, research uses its metals (useMetals, production.ts); the
//   factories' plan already leaves them out (researchClaim, energy.ts). Fewer metals = supply below 1, so fewer points. The use
//   is logged with the needs of all the scientists the country could pay, also those it cannot place without metals, so that
//   prices show the shortage;
// - stage 8: before all other purchases on the world market the department buys what those scientists need next turn, and
//   settings.research.metalMargin more, less what the country's own mines dug this turn (metalOrders, trade.ts). The money for
//   it is set aside before the scientists are paid (metalsMoney, science.ts).
// Needs are rounded up to whole units once per metal and turn.
import { heirOf } from './conquest-terms.ts';
import type { GameState } from './state.ts';
import { resourceKeys, type CountryState, type ResourceKey } from './world-turn1.ts';
import { calculate } from './calclog.ts';
import { capacityThisTurn } from './extraction.ts';
import { roundDown, unitOf } from './ledger.ts';
import { scienceFunding, scientistsWanted, type MetalsFor } from './science.ts';
import type { Settings } from './settings.ts';
import { costPerKm } from './effects.ts';
import type { TradeOrder } from './trade.ts';
import { roundUp, useResources, type Needs } from './use.ts';

export const metalKeys = ['rareEarthsT', 'lithiumT', 'copperKt'] as const;
export type MetalKey = (typeof metalKeys)[number];

/** Half the way around the Earth, km: no seller is farther away. */
const farthestKm = 20_038;

/** Units of a metal that this many scientist-points need, not rounded. */
export function metalNeed(r: MetalKey, points: number, s: Settings): number {
  const per: number = s.research.metals[r];
  if (!(Number.isFinite(per) && per >= 0)) throw new Error(`research.metals.${r} must be a number, 0 or more: ${per}`);
  return (per * points) / 100;
}

/** Whole units to have in store next turn for this many scientists, margin included. */
function metalStore(state: GameState, r: MetalKey, scientists: number): number {
  const margin: number = state.settings.research.metalMargin;
  if (!(Number.isFinite(margin) && margin >= 1)) throw new Error(`research.metalMargin must be 1 or more: ${margin}`);
  return roundUp(metalNeed(r, scientists * margin, state.settings), unitOf(state, r));
}

/** What a price is multiplied by with the dearest transport a country could pay. */
export function dearestTransport(state: GameState, c: CountryState): number {
  const t = state.settings.transportCost;
  return 1 + t.base + costPerKm(c, state.settings) * farthestKm + t.landlockedExtra;
}

/** Money to set aside for next turn's metals of this many scientists: all of them bought at today's price, from as far as can be. */
export function metalsMoney(state: GameState, c: CountryState, scientists: number): number {
  let n = 0;
  for (const r of metalKeys) n += metalStore(state, r, scientists) * (state.prices[r] ?? 0);
  return roundUp(n * dearestTransport(state, c), unitOf(state, 'money'));
}

/** What each country's mines dug in a turn, from the log, by country id; those of a conquered country count for its conqueror. */
export function dugIn(state: GameState, turn: number): Map<string, Partial<Record<ResourceKey, number>>> {
  const out = new Map<string, Partial<Record<ResourceKey, number>>>();
  const entries = state.calcLog.entries;
  for (let i = entries.length - 1; i >= 0 && entries[i].turn >= turn; i--) {
    const e = entries[i];
    if (e.turn !== turn || e.rule !== 'extraction') continue;
    const id = heirOf(state, e.subject);
    const dug = out.get(id) ?? {};
    for (const r of resourceKeys) if (e.result[r] !== undefined) dug[r] = (dug[r] ?? 0) + e.result[r];
    out.set(id, dug);
  }
  return out;
}

/** Stage 3: how many scientists each country can expect metals for this turn. */
export function expectedMetals(state: GameState): MetalsFor {
  const dug = dugIn(state, state.turn - 1);
  const byId = new Map(state.countries.map((c) => [c.data.id, c]));
  return (id) => {
    const c = byId.get(id);
    if (c === undefined) throw new Error(`Unknown country: ${id}`);
    let scientists = Infinity;
    for (const r of metalKeys) {
      const each = metalNeed(r, 1, state.settings);
      if (each > 0) scientists = Math.min(scientists, (c.stocks[r] + Math.min(dug.get(id)?.[r] ?? 0, capacityThisTurn(state, c, r))) / each);
    }
    return scientists;
  };
}

/** Units of a resource that research takes this turn before the factories, if they are there. */
export function researchClaim(state: GameState, c: CountryState, r: ResourceKey): number {
  const scientists = c.jobs.expert.research;
  if (scientists === 0 || !(metalKeys as readonly string[]).includes(r)) return 0;
  return roundUp(metalNeed(r as MetalKey, scientists * scienceFunding(state, c), state.settings), unitOf(state, r));
}

/** Stage 4, after the mines and before the factories: takes the metals from the stocks. One logged "resourceUse" calculation and
 *  one "researchMetals" with the supply, which the science stage and the purchases read; nothing if the country can pay no scientist. */
export function useMetals(state: GameState, c: CountryState): void {
  const id = c.data.id;
  const scientists = c.jobs.expert.research;
  const funded = scientists * scienceFunding(state, c);
  const wanted = Math.max(funded, scientistsWanted(state, c, Infinity));
  if (wanted === 0) return;
  const needs: Needs = {};
  for (const r of metalKeys) needs[r] = metalNeed(r, wanted, state.settings);
  const atMost = funded / wanted;
  const { share } = useResources(state, id, needs, 'research', { atMost });
  calculate(state, { rule: 'researchMetals', section: '47', subject: id, inputs: { scientists, funded, wanted },
    result: { supply: funded === 0 ? 0 : Math.min(1, share / atMost) } });
}

/** This turn's "researchMetals" calculations, by country id. */
function metalsLog(state: GameState): Map<string, { wanted: number; supply: number }> {
  const out = new Map<string, { wanted: number; supply: number }>();
  const entries = state.calcLog.entries;
  for (let i = entries.length - 1; i >= 0 && entries[i].turn === state.turn; i--) {
    const e = entries[i];
    if (e.rule === 'researchMetals') out.set(e.subject, { wanted: e.inputs.wanted, supply: e.result.supply });
  }
  return out;
}

/** Stage 4, after production: how many of its scientists each country had metals for. */
export function suppliedMetals(state: GameState): MetalsFor {
  const log = metalsLog(state);
  const byId = new Map(state.countries.map((c) => [c.data.id, c]));
  return (id) => (log.get(id)?.supply ?? 0) * (byId.get(id) as CountryState).jobs.expert.research;
}

/** Stage 8: units of a resource that research wants in store for next turn, by country. */
export function researchStore(state: GameState): (countryId: string, r: ResourceKey) => number {
  const log = metalsLog(state);
  return (id, r) => ((metalKeys as readonly string[]).includes(r) ? metalStore(state, r as MetalKey, log.get(id)?.wanted ?? 0) : 0);
}

/** Stage 8: what the science departments buy for next turn. */
export function metalOrders(state: GameState): TradeOrder[] {
  const dug = dugIn(state, state.turn);
  const log = metalsLog(state);
  const out: TradeOrder[] = [];
  for (const c of state.countries) {
    const id = c.data.id;
    const wanted = log.get(id)?.wanted ?? 0;
    if (wanted === 0) continue;
    for (const r of metalKeys) {
      const own = roundDown(Math.min(dug.get(id)?.[r] ?? 0, capacityThisTurn(state, c, r)), unitOf(state, r));
      const amount = metalStore(state, r, wanted) - own;
      if (amount > 0 && state.prices[r] !== undefined) out.push({ countryId: id, resource: r, amount });
    }
  }
  return out;
}
