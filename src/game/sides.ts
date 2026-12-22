// Who acts in diplomacy (Phase 9 step 3, section 50; owner, 22 December 2026): one alliance is one side, and so is every country in no
// alliance. The money of a side counts for each of its members, and who spends on a side pays against the income of all its members.
import type { AllianceState, GameState } from './state.ts';
import type { CountryState } from './world-turn1.ts';

export interface Side {
  /** The alliance's or the country's id. */
  id: string;
  /** Null for a country in no alliance. */
  alliance: AllianceState | null;
  members: CountryState[];
  /** National income of all members together, money units. */
  income: number;
}

/** The side of every country now, by country id; members of one alliance share one object. */
export function sidesOf(state: GameState): Map<string, Side> {
  const out = new Map<string, Side>();
  const alliances = new Map(state.alliances.map((a) => [a.id, { id: a.id, alliance: a, members: [], income: 0 } as Side]));
  for (const c of state.countries) {
    const side = (c.allianceId === null ? undefined : alliances.get(c.allianceId)) ?? { id: c.data.id, alliance: null, members: [], income: 0 };
    side.members.push(c);
    side.income += c.nationalIncome;
    out.set(c.data.id, side);
  }
  return out;
}

/** Whether two countries are voluntary members of the same alliance; its leader is one. */
export function voluntaryAllies(side: Side, a: string, b: string): boolean {
  const voluntary = (id: string): boolean => side.alliance?.members.some((m) => m.countryId === id && m.type === 'voluntary') === true;
  return a !== b && voluntary(a) && voluntary(b);
}
