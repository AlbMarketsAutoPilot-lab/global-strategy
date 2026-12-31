// The orders of the person at the test page, and a simple test opponent (Phase 12 step 5; owner, 23 December 2026). It is not a game rule
// and not the AI (Phase 13): the files in src/game never import it.
// - The played country follows the test plan and, beside it, the person's orders for one turn. While it is at war it has its own orders, so
//   an offer of peace waits for its answer instead of being accepted at once.
// - With `armed`, every other country spends 5% of its money on defence from turn 1. When it is attacked it chooses one of the three plans
//   each year. It proposes to pay tribute once it has lost two waves, peace without conditions after 5 years of war weariness, and withdrawal for tribute
//   once it holds two waves. It answers offers like a country without orders (automaticAnswer in peace.ts) and never declares war.
//   It buys what satellites see if the price is at most half of its spying money (step 5e-2), and says yes to every gift.
//   It buys the help of a civil satellite if that adds more to its GDP than the price (step 5e-3).
import type { BorderPolicy } from '../game/borders.ts';
import type { ForceOrder } from '../game/forces.ts';
import type { AllianceOrder } from '../game/alliances.ts';
import { civilSubBranches, type ScienceOrder } from '../game/science.ts';
import type { PeaceOrder } from '../game/peace.ts';
import type { CountryState } from '../game/world-turn1.ts';
import type { SharingOrder } from '../game/sharing.ts';
import type { SpyingOrder } from '../game/spying.ts';
import { defenceEmergencies, type Emergency } from '../game/generals.ts';
import type { GameState } from '../game/state.ts';
import { frontsOf, landHolder, offerIn, ownWavesLost, planProblem, warPlans } from '../game/war-terms.ts';
import type { QuestionOrder } from '../game/war-questions.ts';
import type { VassalOrder } from '../game/vassals.ts';
import type { WarOrder } from '../game/wars.ts';
import type { LoanPlan } from './loan-plan.ts';
import type { TestOrders } from './planned-turn.ts';

/** What the person orders for the next turn; a missing part = no order. */
export interface PlayerOrders {
  /** Asks the military ally about a common attack, or answers such a question (step 9c). */
  questions?: QuestionOrder;
  declare?: string;
  /** Proposes a Military alliance to a country, or ends it (step 9). */
  alliances?: AllianceOrder;
  /** Offers or asks for protection, answers, or ends it (step 10). */
  vassals?: VassalOrder;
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
  /** The same for civil satellites (step 5e-3). */
  civilSatellites?: number;
  civilResearch?: boolean;
  civilSharing?: SharingOrder;
  /** Atomic bombs to have, research towards them, and how many answer a strike (step 8); those to use are in the war order. */
  atomicBombs?: number;
  atomicResearch?: boolean;
  retaliation?: number;
  /** Open doors or no immigration (step 5e-4). */
  borders?: BorderPolicy;
}

export interface Player {
  /** The played country, null = nobody. */
  id: string | null;
  orders: PlayerOrders;
  /** Orders of the last turn that the game refused, with the reason. */
  refused: string[];
  /** The turn in which the minister last asked about fast immigration (step 5e-4); missing = never. */
  asked?: number;
  /** The emergencies of the Minister of Defence that go on (step 5f): the turn and size when each was last shown. */
  emergencies?: Record<string, { turn: number; size: number }>;
}

/** Years before the minister asks again. */
export const yearsBetweenQuestions = 5;
/** After a turn: whether the minister asks about the borders, because last year's arrivals were above the free share. Remembers the question. */
export function ministerAsks(state: GameState, player: Player): boolean {
  const c = state.countries.find((x) => x.data.id === player.id);
  const last = state.turn - 1;
  const came = state.calcLog.entries.find((e) => e.turn === last && e.rule === 'immigration' && e.subject === player.id);
  if (c === undefined || c.bordersClosed === 1 || came === undefined || came.result.immigrants / came.inputs.population <= state.settings.immigration.freeShare) return false;
  if (player.asked !== undefined && last - player.asked < yearsBetweenQuestions) return false;
  player.asked = last;
  return true;
}

/** After a turn: the emergencies to show now (section 45): new ones, and those that have doubled or are still there 5 years after they were
 *  shown. Remembers them. */
export function newEmergencies(state: GameState, player: Player): Emergency[] {
  const before = player.emergencies ?? {};
  const now: typeof before = {};
  const turn = state.turn - 1;
  const show = player.id === null ? [] : defenceEmergencies(state, player.id).filter((x) => {
    const key = x.what === 'bombsStarted' || x.what === 'atomicBombs' || x.what === 'declared' || x.what === 'attackPlanned' || x.what === 'allyAttacked' ? `${x.what} ${x.about}` : x.what; // each country on its own
    const last = before[key];
    const again = last === undefined || x.size >= 2 * last.size || turn - last.turn >= yearsBetweenQuestions;
    now[key] = again ? { turn, size: x.size } : last;
    return again;
  });
  player.emergencies = now;
  return show;
}

/** Defence share of the other countries in a game with armies. */
export const armedShare = 0.05;
const wavesForTribute = 2;

/** The split of research towards satellites and atomic bombs (Air and Military space): Military space or Civil satellites, and Semiconductors, get five times the share of every other civil science. */
export const satelliteScience = (military: boolean, civil = false, atomic = false): ScienceOrder => ({ ...Object.fromEntries(civilSubBranches.map((k) => [k, 1])),
  ...(military || atomic ? { space: 5 } : {}), ...(atomic ? { air: 5 } : {}), ...(civil ? { satellites: 5 } : {}), ...(military || civil ? { semiconductors: 5 } : {}) });

/** Whether research goes towards military and towards civil satellites now. */
export const researchTowards = (c: CountryState): { military: boolean; civil: boolean; atomic: boolean } => ({ military: (c.research.share.semiconductors ?? 0) > (c.research.share.agriculture ?? 0) && (c.research.share.space ?? 0) > 0, atomic: (c.research.share.air ?? 0) > 0, civil: (c.research.share.satellites ?? 0) > (c.research.share.agriculture ?? 0) });

function opponentPlan(state: GameState, id: string): WarOrder {
  let n = state.seed + state.turn * 7919;
  for (const letter of id) n = (n * 31 + letter.charCodeAt(0)) % 1_000_003;
  const plan = warPlans[n % warPlans.length];
  const forces = (state.countries.find((c) => c.data.id === id) as GameState['countries'][number]).forces;
  return { plan: planProblem(plan, forces, state.settings) === '' ? plan : 'strongDefence' };
}

const countryIn = (state: GameState, id: string): CountryState => state.countries.find((c) => c.data.id === id) as CountryState;

/** What the test opponent answers to an offer of satellite images or of a civil satellite from the played country; null = like a country without orders. */
function opponentAnswer(state: GameState, player: Player, id: string, civil = false): SharingOrder | null {
  const me = player.id as string;
  if (player.orders[civil ? 'civilSharing' : 'sharing']?.offer?.some((x) => x.to === id && x.price > 0)) return {}; // it answers next turn
  const open = state[civil ? 'civilShares' : 'satelliteShares'][`${me}|${id}`];
  if (open?.status !== 1) return null;
  if (civil) {
    const { agriculture, services, trade, finance } = countryIn(state, id).output;
    return open.price < state.settings.civilSatellites.output * (agriculture + services + trade + finance) ? { accept: [me] } : { refuse: [me] };
  }
  const { spying } = (state.countries.find((c) => c.data.id === id) as GameState['countries'][number]).budget;
  return open.price * 2 <= spying ? { accept: [me] } : { refuse: [me] };
}

/** The orders for planned-turn.ts; they read `player` anew every turn. With `loans` every country, the played one too (it has no loan orders on the
 *  page yet), gives the random loan orders of loan-plan.ts and random borrowers lose their money (Phase 12 step 7). */
export function playerOrders(player: Player, armed: boolean, loans: LoanPlan | null = null): TestOrders {
  const mine = <T>(id: string, order: T | undefined): T | null => (id === player.id ? order ?? null : null);
  const note = (results: readonly { countryId: string; refusal: string }[]): void => {
    for (const r of results) if (r.countryId === player.id && r.refusal !== '') player.refused.push(r.refusal);
  };
  return {
    ...(loans === null ? { repay: () => () => null, orders: () => () => null } : { disasters: (s) => loans.disasters(s), repay: (s) => loans.repay(s), orders: (s) => loans.orders(s) }),
    defence: (s) => (id) => (id === player.id ? player.orders.defence ?? null : armed && s.turn === 1 ? armedShare : null),
    forces: () => (id) => mine(id, player.orders.forces),
    afterForces: (_s, results) => note(results.map((r) => ({ countryId: r.countryId, refusal: r.reason }))),
    science: (s) => (id) => {
      const { spaceResearch, civilResearch, atomicResearch } = player.orders;
      if (id !== player.id || (spaceResearch === undefined && civilResearch === undefined && atomicResearch === undefined)) return null;
      const now = researchTowards(countryIn(s, id));
      return satelliteScience(spaceResearch ?? now.military, civilResearch ?? now.civil, atomicResearch ?? now.atomic);
    },
    satellites: () => (id) => mine(id, player.orders.satellites),
    afterSatellites: (_s, results) => note(results),
    atomicBombs: () => (id) => mine(id, player.orders.atomicBombs),
    retaliation: () => (id) => mine(id, player.orders.retaliation),
    afterRetaliation: (_s, results) => note(results),
    civilSatellites: () => (id) => mine(id, player.orders.civilSatellites),
    civilSharing: (s) => (id) => (id === player.id ? player.orders.civilSharing ?? {} : armed && player.id !== null ? opponentAnswer(s, player, id, true) : null),
    afterCivilSharing: (s, results) => {
      note(results);
      for (const r of results) if (r.what === 'refuse' && r.with === player.id && r.refusal === '') player.refused.push(`${countryIn(s, r.countryId).data.name} does not pay for the help of our civil satellites`);
    },
    borders: () => (id) => mine(id, player.orders.borders),
    afterBorders: (_s, results) => note(results),
    spying: () => (id) => mine(id, player.orders.spying),
    sharing: (s) => (id) => (id === player.id ? player.orders.sharing ?? {} : armed && player.id !== null ? opponentAnswer(s, player, id) : null),
    afterSharing: (s, results) => {
      note(results);
      for (const r of results) if (r.what === 'refuse' && r.with === player.id && r.refusal === '') player.refused.push(`${(s.countries.find((c) => c.data.id === r.countryId) as GameState['countries'][number]).data.name} does not buy what our satellites see`);
    },
    war: (s) => (id) => (id === player.id ? player.orders.war ?? null : armed && frontsOf(s, id).some((f) => f.side < 2) ? opponentPlan(s, id) : null),
    afterWarOrders: (_s, results) => note(results),
    peace: (s) => (id) => {
      const wars = frontsOf(s, id).filter((f) => f.side < 2);
      if (id === player.id) return player.orders.peace ?? (wars.length === 0 ? null : {});
      if (!armed) return null;
      const weary = (s.countries.find((c) => c.data.id === id) as GameState['countries'][number]).warYears >= s.settings.war.weariness.slowYears;
      const offer = wars.filter((f) => offerIn(f.war) === null).flatMap(({ war, key: to }) => {
        const tribute = ownWavesLost(s, landHolder(war) === id && !weary ? to : id) >= wavesForTribute;
        return tribute || weary ? [{ to, tribute }] : [];
      });
      return offer.length > 0 ? { offer } : null;
    },
    afterPeace: (_s, results) => {
      note(results);
      for (const r of results) if (r.what === 'refuse' && r.with === player.id && r.refusal === '') player.refused.push(`${r.countryId} said no to peace`);
    },
    // The other countries answer as without orders: they accept from a relation of 50.
    ...(player.id === null ? {} : { alliances: () => (id: string) => mine(id, player.orders.alliances) }),
    vassals: () => (id) => (id === player.id ? player.orders.vassals ?? {} : null),
    afterVassals: (s, results) => {
      note(results);
      for (const r of results) if (r.what === 'refuse' && r.with === player.id && r.refusal === '') player.refused.push(`${countryIn(s, r.countryId).data.name} said no to the protection`);
    },
    questions: () => (id) => (id === player.id ? player.orders.questions ?? {} : null),
    afterQuestions: (_s, results) => note(results),
    declare: () => (id) => mine(id, player.orders.declare),
    afterDeclare: (_s, results) => note(results),
  };
}
