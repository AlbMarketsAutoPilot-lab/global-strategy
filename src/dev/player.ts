// The orders of the person at the test page, and a simple test opponent (Phase 12 step 5; owner, 23 December 2026). It is not a game rule
// and not the AI (Phase 13): the files in src/game never import it.
// - The played country follows the test plan and, beside it, the person's orders for one turn. While it is at war it has its own orders, so
//   an offer of peace waits for its answer instead of being accepted at once.
// - With `armed`, every other country spends 5% of its money on defence from turn 1. When it is attacked it chooses one of the three plans
//   each year. It proposes to pay tribute once it has lost two waves, peace without conditions after 5 years of war weariness, and withdrawal for tribute
//   once it holds two waves. It answers offers like a country without orders (automaticAnswer in peace.ts) and never declares war.
//   It buys what satellites see for at most a satellite's upkeep a year and half of its spying money (step 5e-2), and says yes to every gift.
import type { ForceOrder } from '../game/forces.ts';
import { civilSubBranches, type ScienceOrder } from '../game/science.ts';
import type { PeaceOrder } from '../game/peace.ts';
import type { SharingOrder } from '../game/sharing.ts';
import { satelliteUpkeep } from '../game/satellite-terms.ts';
import type { SpyingOrder } from '../game/spying.ts';
import type { GameState } from '../game/state.ts';
import { landHolder, offerIn, ownWavesLost, planProblem, warOf, warPlans } from '../game/war-terms.ts';
import type { WarOrder } from '../game/wars.ts';
import type { TestOrders } from './planned-turn.ts';

/** What the person orders for the next turn; a missing part = no order. */
export interface PlayerOrders {
  declare?: string;
  war?: WarOrder;
  /** Share of the money for defence, 0 to 0.5. */
  defence?: number;
  forces?: ForceOrder;
  peace?: PeaceOrder;
  /** Military satellites to have. */
  satellites?: number;
  /** Research for satellites (satelliteScience) or, false, equal shares for the civil sciences. */
  spaceResearch?: boolean;
  spying?: SpyingOrder;
  /** Who may see what the satellites see (step 5e-2). */
  sharing?: SharingOrder;
}

export interface Player {
  /** The played country, null = nobody. */
  id: string | null;
  orders: PlayerOrders;
  /** Orders of the last turn that the game refused, with the reason. */
  refused: string[];
}

/** Defence share of the other countries in a game with armies. */
export const armedShare = 0.05;
const wavesForTribute = 2;

/** The split of research towards satellites: Military space and Semiconductors get five times the share of every other civil science. */
export const satelliteScience = (on: boolean): ScienceOrder => ({ ...Object.fromEntries(civilSubBranches.map((k) => [k, 1])), ...(on ? { space: 5, semiconductors: 5 } : {}) });

function opponentPlan(state: GameState, id: string): WarOrder {
  let n = state.seed + state.turn * 7919;
  for (const letter of id) n = (n * 31 + letter.charCodeAt(0)) % 1_000_003;
  const plan = warPlans[n % warPlans.length];
  const forces = (state.countries.find((c) => c.data.id === id) as GameState['countries'][number]).forces;
  return { plan: planProblem(plan, forces, state.settings) === '' ? plan : 'strongDefence' };
}

/** What the test opponent answers to an offer of satellite images from the played country; null = like a country without orders. */
function opponentAnswer(state: GameState, player: Player, id: string): SharingOrder | null {
  const me = player.id as string;
  if (player.orders.sharing?.offer?.some((x) => x.to === id && x.price > 0)) return {}; // it answers next turn
  const open = state.satelliteShares[`${me}|${id}`];
  if (open?.status !== 1) return null;
  const { spying } = (state.countries.find((c) => c.data.id === id) as GameState['countries'][number]).budget;
  return open.price <= satelliteUpkeep(state.settings) && open.price * 2 <= spying ? { accept: [me] } : { refuse: [me] };
}

/** The orders for planned-turn.ts; they read `player` anew every turn. */
export function playerOrders(player: Player, armed: boolean): TestOrders {
  const mine = <T>(id: string, order: T | undefined): T | null => (id === player.id ? order ?? null : null);
  const note = (results: readonly { countryId: string; refusal: string }[]): void => {
    for (const r of results) if (r.countryId === player.id && r.refusal !== '') player.refused.push(r.refusal);
  };
  return {
    repay: () => () => null,
    orders: () => () => null,
    defence: (s) => (id) => (id === player.id ? player.orders.defence ?? null : armed && s.turn === 1 ? armedShare : null),
    forces: () => (id) => mine(id, player.orders.forces),
    afterForces: (_s, results) => note(results.map((r) => ({ countryId: r.countryId, refusal: r.reason }))),
    science: () => (id) => { const on = mine(id, player.orders.spaceResearch); return on === null ? null : satelliteScience(on); },
    satellites: () => (id) => mine(id, player.orders.satellites),
    afterSatellites: (_s, results) => note(results),
    spying: () => (id) => mine(id, player.orders.spying),
    sharing: (s) => (id) => (id === player.id ? player.orders.sharing ?? {} : armed && player.id !== null ? opponentAnswer(s, player, id) : null),
    afterSharing: (s, results) => {
      note(results);
      for (const r of results) if (r.what === 'refuse' && r.with === player.id && r.refusal === '') player.refused.push(`${(s.countries.find((c) => c.data.id === r.countryId) as GameState['countries'][number]).data.name} does not buy what our satellites see`);
    },
    war: (s) => (id) => (id === player.id ? player.orders.war ?? null : armed && warOf(s, id) !== null ? opponentPlan(s, id) : null),
    afterWarOrders: (_s, results) => note(results),
    peace: (s) => (id) => {
      const war = warOf(s, id);
      if (id === player.id) return player.orders.peace ?? (war === null ? null : {});
      if (!armed || war === null || offerIn(war) !== null) return null;
      const to = war.attacker === id ? war.defender : war.attacker;
      const weary = (s.countries.find((c) => c.data.id === id) as GameState['countries'][number]).warYears >= s.settings.war.weariness.slowYears;
      const tribute = ownWavesLost(s, landHolder(war) === id && !weary ? to : id) >= wavesForTribute;
      return tribute || weary ? { offer: [{ to, tribute }] } : null;
    },
    afterPeace: (_s, results) => {
      note(results);
      for (const r of results) if (r.what === 'refuse' && r.with === player.id && r.refusal === '') player.refused.push(`${r.countryId} said no to peace`);
    },
    declare: () => (id) => mine(id, player.orders.declare),
    afterDeclare: (_s, results) => note(results),
  };
}
