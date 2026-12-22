// Simple alliance orders for the tests and the test page (Phase 9 step 1; owner, 22 December 2026). Not a game rule and not the AI:
// the same rules for every country, and off unless asked for. Each turn:
// 1. every voluntary member that is not the leader leaves with a small chance, from its own random numbers;
// 2. from the highest GDP down, each leader with room and each country in no alliance invites one country: the neighbour in no
//    alliance with the best relation, if that is high enough. A country that founds an alliance only invites one with less GDP.
// The invited countries give no orders, so the game's own rule with its chance decides (alliances.ts).
// The leaders give no orders for the alliance's money, so it is split as in settings.allianceShares (alliance-budget.ts).
import { bordersAlliance, joinKey, type AllianceOrder } from '../game/alliances.ts';
import { chance, newRandomState } from '../game/random.ts';
import { relation } from '../game/relations.ts';
import type { GameState } from '../game/state.ts';

/** The plan's own numbers. */
const plan = { most: 10, relation: 50, leaves: 0.05 };

export interface AlliancePlan {
  /** Stage 6: the orders of this turn; a country that is not in the list has none. */
  orders(state: GameState): Map<string, AllianceOrder>;
}

export function alliancePlan(seed: number, numbers: typeof plan = plan): AlliancePlan {
  const random = newRandomState(seed); // apart from the game's own streams
  return { orders: (state) => {
    const out = new Map<string, AllianceOrder>();
    for (const a of state.alliances) for (const m of a.members) {
      if (m.countryId !== a.leaderId && m.type === 'voluntary' && chance(random, 'aiChoice', numbers.leaves)) out.set(m.countryId, { leave: true });
    }
    const invited = new Set<string>();
    const busy = new Set(Object.values(state.invitations).map((i) => i.countryId));
    for (const c of [...state.countries].sort((a, b) => b.gdp - a.gdp)) {
      const id = c.data.id;
      const own = state.alliances.find((a) => a.id === c.allianceId);
      if (invited.has(id) || (own !== undefined && (own.leaderId !== id || own.members.length >= numbers.most))) continue;
      let best: { id: string; r: number } | null = null;
      for (const o of state.countries) {
        const k = o.data.id;
        const r = relation(state, id, k);
        if (k === id || o.allianceId !== null || r < numbers.relation || (best !== null && r <= best.r)) continue;
        if ((own === undefined && o.gdp >= c.gdp) || invited.has(k) || out.has(k) || busy.has(k) || (state.allianceWaits[joinKey(id, k)] ?? 0) > state.turn || !bordersAlliance(state, c, k)) continue;
        best = { id: k, r };
      }
      if (best === null) continue;
      invited.add(best.id);
      out.set(id, { invite: [best.id] });
    }
    return out;
  } };
}
