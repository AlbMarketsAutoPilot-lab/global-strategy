// The game state (Phase 2 step 1, sections 2, 20, 24, 25 and 41): the turn-1 world plus the game record (seed,
// turn) and the alliances. A new game has no alliances; every country starts with no money, debt or stocks; its
// first money is the tax of turn 1 (budget.ts).
import { buildTurn1World, type ResourceKey, type StartSystems, type WorldState } from './world-turn1.ts';
import { settings as defaultSettings, type Settings } from './settings.ts';
import { newRandomState, type RandomState } from './random.ts';
import { shuffledDiscoveries, type Discoveries } from './discoveries.ts';
import { newLedger, type Ledger } from './ledger.ts';
import { startPrices, type Prices } from './prices.ts';
import { newCalcLog, type CalcLog } from './calclog.ts';

export type MembershipType = 'voluntary' | 'forced';

export interface AllianceMember {
  countryId: string;
  /** Voluntary pays 25%, forced 50% of its national budget (settings.allianceContribution, section 25). */
  type: MembershipType;
}

/** One alliance type (section 20). It has a budget, never a GDP (section 24). */
export interface AllianceState {
  id: string;
  name: string;
  leaderId: string;
  members: AllianceMember[];
  /** Alliance budget, money units: member contributions and income, kept or lent (section 24). */
  budget: number;
}

/** An offer or an agreed deal (deals.ts, section 17). Its terms never change; only its status does. */
export interface Deal {
  /** The number of the calculation that logged the offer. */
  id: number;
  seller: string;
  buyer: string;
  resource: ResourceKey;
  /** Units, a turn if standing. */
  amount: number;
  /** Whole percent of the world price of the turn of delivery. */
  percent: number;
  /** Repeats every turn until cancelled. */
  standing: boolean;
  /** The seller or the buyer. */
  offeredBy: string;
  offeredTurn: number;
  /** 1 = open offer, 2 = agreed; a deal that is over is removed. */
  status: number;
}

/** A proposed trade agreement or one in force (agreements.ts, sections 16 and 17). */
export interface Agreement {
  proposedBy: string;
  proposedTurn: number;
  /** 1 = open proposal, 2 = in force; an agreement that is over is removed. */
  status: number;
}

/** A sanction of an alliance (sanctions.ts, section 17). */
export interface Sanction {
  allianceId: string;
  against: 'country' | 'alliance';
  /** The id of the country or alliance it is aimed at. */
  target: string;
  sinceTurn: number;
  /** 1 = in force; a sanction that is over is removed. */
  status: number;
}

export interface GameState extends WorldState {
  /** The recorded random seed; the same seed replays the same game (sections 39, 53.1). How the start seed is
   *  chosen is OPEN (settings.startSeed). */
  seed: number;
  /** Current position of every random stream, one per purpose (random.ts). Saved with the game. */
  random: RandomState;
  /** The names of the discoveries of each sub-branch in this game's order, the same for every country (discoveries.ts). */
  discoveries: Discoveries;
  alliances: AllianceState[];
  /** The relation R of every pair of countries that has one, −100 to +100, by pairKey ("france|spain"); missing = 0
   *  (relations.ts, section 49). Empty at the start. Value addresses world.relations.<pair> (calclog.ts). */
  relations: Record<string, number>;
  /** Open offers and agreed deals by number (deals.ts). Empty at the start. Value addresses world.deals.<number> = the status. */
  deals: Record<string, Deal>;
  /** Trade agreements and open proposals by pairKey (agreements.ts). Empty at the start. Value addresses
   *  world.agreements.<pair> = the status. */
  agreements: Record<string, Agreement>;
  /** Sanctions in force by "<alliance>|country:<country>" or "<alliance>|alliance:<alliance>" (sanctions.ts). Empty at the start.
   *  Value addresses world.sanctions.<key> = the status. */
  sanctions: Record<string, Sanction>;
  /** This turn's world prices, money units per game unit (prices.ts, section 53). Set at the end of the turn before. */
  prices: Prices;
  /** Every recorded move and the outside account balances (ledger.ts, section 42 rule 3). Empty at the start. */
  ledger: Ledger;
  /** Every calculation: rule, inputs, result and the changes it made (calclog.ts, section 42 rule 5). Empty at
   *  the start. */
  calcLog: CalcLog;
}

/** Starts a new game on turn 1 with the given seed (a whole number, 0 or more) and the chosen systems of government. */
export function newGame(seed: number, s: Settings = defaultSettings, systems: StartSystems = {}): GameState {
  if (!Number.isSafeInteger(seed) || seed < 0) throw new Error(`Seed must be a whole number, 0 or more: ${seed}`);
  const world = buildTurn1World(s, systems);
  const random = newRandomState(seed);
  return { seed, random, discoveries: shuffledDiscoveries(random), ...world, alliances: [], relations: {}, deals: {}, agreements: {}, sanctions: {}, prices: startPrices(world), ledger: newLedger(), calcLog: newCalcLog() };
}
