// The fixed terms of military and civil satellites (Phase 12 steps 5e and 5e-3, sections 47 to 49; owner, 24 December 2026): what they need, their upkeep,
// what they add to a battle and how they destroy each other. Only type imports, so that calclog.ts can check an upkeep payment.
import type { Settings } from './settings.ts';
import type { CountryState, SubBranchKey } from './world-turn1.ts';

/** The rule, the reason and the only shape of the payment for satellites that no department makes. */
export const satelliteUpkeepRule = 'satelliteUpkeep';
export const satelliteUpkeepReason = 'upkeep of the satellites';

/** Military satellites and civil ones (step 5e-3): the same terms, each with its own numbers, department and names in the log. */
export const satelliteKinds = {
  military: { settings: 'satellites', count: 'milSatellites', goal: 'milSatelliteGoal', department: 'defence', goalRule: 'satelliteGoal', upkeepRule: satelliteUpkeepRule, upkeepReason: satelliteUpkeepReason, builtRule: 'satellitesBuilt', use: 'satellites', bought: 'new satellites' },
  civil: { settings: 'civilSatellites', count: 'civilSatellites', goal: 'civilSatelliteGoal', department: 'economy', goalRule: 'civilSatelliteGoal', upkeepRule: 'civilSatelliteUpkeep', upkeepReason: 'upkeep of the civil satellites', builtRule: 'civilSatellitesBuilt', use: 'civil satellites', bought: 'new civil satellites' },
  // Atomic bombs (step 8) are ordered, built and kept in the same way.
  atomic: { settings: 'atomicBombs', count: 'atomicBombs', goal: 'atomicBombGoal', department: 'defence', goalRule: 'atomicBombGoal', upkeepRule: 'atomicBombUpkeep', upkeepReason: 'upkeep of the atomic bombs', builtRule: 'atomicBombsBuilt', use: 'atomic bombs', bought: 'new atomic bombs' },
} as const;
export type SatelliteKind = keyof typeof satelliteKinds;
export const satelliteKindKeys = ['military', 'civil', 'atomic'] as const satisfies readonly SatelliteKind[];

/** A year's upkeep of one satellite, whole money units. */
export function satelliteUpkeep(s: Settings, kind: SatelliteKind = 'military'): number {
  const { price, upkeepShare } = s[satelliteKinds[kind].settings];
  if (!(price > 0 && upkeepShare >= 0 && upkeepShare <= 1)) throw new Error(`${satelliteKinds[kind].settings}.price must be above 0 and its upkeepShare from 0 to 1`);
  return Math.round(price * upkeepShare);
}

/** What a country pays with this much money, and the satellites it keeps: one is kept only if its whole upkeep is paid. */
export function satelliteUpkeepPlan(c: CountryState, s: Settings, money: number, kind: SatelliteKind = 'military'): { due: number; paid: number; kept: number } {
  const each = satelliteUpkeep(s, kind);
  const n = c[satelliteKinds[kind].count];
  const kept = each === 0 ? n : Math.min(n, Math.floor(money / each));
  return { due: n * each, paid: kept * each, kept };
}

/** The science a country still misses for satellites, or ''. */
export function satelliteProblem(c: CountryState, s: Settings, kind: SatelliteKind = 'military'): string {
  const missing = (Object.entries(s[satelliteKinds[kind].settings].needsLevel) as [SubBranchKey, number][]).filter(([k, n]) => (c.research.level[k] ?? 0) < n);
  return missing.length === 0 ? '' : `${kind === 'atomic' ? 'atomic bombs' : 'satellites'} need ${missing.map(([k, n]) => `${k === 'space' ? 'Military space' : k === 'satellites' ? 'Civil satellites' : k[0].toUpperCase() + k.slice(1)} level ${n}`).join(' and ')}`;
}

/** What the strength of all forces is multiplied by with this many satellites. */
export const satelliteBoost = (n: number, s: Settings): number => 1 + s.satellites.battleBonus * Math.min(n, s.satellites.mostInBattle);

/** The satellites of one side of a war that work this year, how many of them attack, and its Military space level. */
export interface SpaceSide { satellites: number; attack: number; level: number }
/** used = own ones used up in the attack, lost = own ones the enemy destroyed, destroyed = what the attack destroyed. */
export interface SpaceResult { used: number; lost: number; destroyed: number }

/** One year in space: each attacking satellite is used up and destroys own level ÷ enemy level of the enemy's, whole ones only. Not more
 *  attack than are needed. Both sides strike at the same time, so an attacker that is hit still strikes; a satellite is gone only once. */
export function spaceFight(a: SpaceSide, d: SpaceSide): [SpaceResult, SpaceResult] {
  const strike = (x: SpaceSide, y: SpaceSide): { used: number; hits: number } => {
    const [own, other] = [Math.max(1, x.level), Math.max(1, y.level)];
    const used = Math.min(x.attack, x.satellites, Math.ceil((y.satellites * other) / own));
    return { used, hits: Math.min(y.satellites, Math.floor((used * own) / other)) };
  };
  const [sa, sd] = [strike(a, d), strike(d, a)];
  const lost = (x: SpaceSide, used: number, hits: number): number => Math.min(x.satellites - used, hits);
  const [la, ld] = [lost(a, sa.used, sd.hits), lost(d, sd.used, sa.hits)];
  return [{ used: sa.used, lost: la, destroyed: ld }, { used: sd.used, lost: ld, destroyed: la }];
}
