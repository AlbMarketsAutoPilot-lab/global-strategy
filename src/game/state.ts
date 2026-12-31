// The game state (Phase 2 step 1, sections 2, 20, 24, 25 and 41): the turn-1 world plus the game record (seed,
// turn). Every country starts with no money, debt or stocks; its
// first money is the tax of turn 1 (budget.ts).
import type { AllianceType } from './alliance-terms.ts';
import { buildTurn1World, type ResourceKey, type StartSystems, type WorldState } from './world-turn1.ts';
import { settings as defaultSettings, type Settings } from './settings.ts';
import { newRandomState, type RandomState } from './random.ts';
import { shuffledDiscoveries, type Discoveries } from './discoveries.ts';
import { newLedger, type Ledger } from './ledger.ts';
import { startPrices, type Prices } from './prices.ts';
import { newCalcLog, type CalcLog } from './calclog.ts';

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

/** An offer or an agreement to let another country see what the own military satellites see (sharing.ts, section 48). */
export interface SatelliteShare {
  /** Country ids. */
  giver: string;
  receiver: string;
  /** Money a year from the receiver; 0 = free. */
  price: number;
  offeredTurn: number;
  /** 1 = open offer, 2 = in force; an agreement that is over is removed. */
  status: number;
}

/** A proposed alliance or one in force (alliances.ts, sections 20 to 22). */
export interface Alliance {
  type: AllianceType;
  /** Who made the last proposal, for the alliance or its renewal, and when. */
  proposedBy: string;
  proposedTurn: number;
  /** 1 = open proposal, 2 = in force; an alliance that is over is removed. */
  status: number;
  /** The turn in whose stage 6 it ends; 0 while it is only proposed. */
  ends: number;
  /** 1 = a proposal to renew it is open. */
  renewal: number;
}

/** A sanction of one country against another (sanctions.ts, section 17). */
export interface Sanction {
  /** Country ids. */
  by: string;
  target: string;
  sinceTurn: number;
  /** 1 = in force; a sanction that is over is removed. */
  status: number;
}

/** A war of one country against another (wars.ts, section 48). */
export interface War {
  /** Country ids: who declared it, and on whom. */
  attacker: string;
  defender: string;
  sinceTurn: number;
  /** 1 = at war; a war that is over is removed. */
  status: number;
  /** The share of the defender that is lost, up to 1 = its capital; below 0 the share of the attacker, down to −1. */
  front: number;
  /** Who won the last battle: 1 = the attacker, 2 = the defender, 0 = nobody. */
  winner: number;
  /** The open offer of peace (peace.ts): 0 = none; 1 = the attacker, 2 = the defender, who pays tribute itself; 3 and 4 = the same two,
   *  nobody pays; 5 and 6 = the same two, the other side pays. */
  offer: number;
  /** The protector (step 10) or military ally (step 9) that had to join when the defender was attacked, a country id, or ''; never changes. */
  helper: string;
  /** 1 = it still helps; 0 = nobody does. */
  helping: number;
  /** The military ally (step 9c) or vassal (step 10) of the attacker that said yes to this attack, a country id, or ''; never changes. */
  supporter: string;
  /** 1 = it fights beside the attacker, to the end of the war; 0 = nobody does, or it is no country any more. */
  supporting: number;
  /** 1 = the army of the attacker has been on the attack in a battle (step 9b). */
  attacked: number;
}

/** A country asks its military ally or a vassal to attack another country together (war-questions.ts, section 48), before it declares the war. */
export interface WarQuestion {
  /** Country ids: who asks whom about an attack on whom. */
  asker: string;
  ally: string;
  target: string;
  askedTurn: number;
  /** 0 = not answered. */
  answeredTurn: number;
  /** 1 = open, 2 = yes, 3 = no (removed the next year); one that is over is removed. */
  status: number;
}

/** One country protects another for a yearly fee (vassals.ts, sections 25 and 26). */
export interface Vassalage {
  /** Country ids. */
  protector: string;
  vassal: string;
  proposedBy: string;
  proposedTurn: number;
  /** The turn it began; 0 while it is only proposed. */
  sinceTurn: number;
  /** The turn in which an earlier one of the same two ended; 0 = none. */
  endedTurn: number;
  /** 1 = proposed, 2 = in force, 3 = over, but too short ago for a war between the two. */
  status: number;
}

/** The years after a war in which the two cannot attack each other (peace.ts, section 48). */
export interface Peace {
  /** Country ids: who pays tribute and who gets it; without tribute who had declared the war, and on whom. */
  first: string;
  second: string;
  /** 1 = the first pays tribute; never changes. */
  tribute: number;
  sinceTurn: number;
  /** Turns still to come, with tribute the full payments; a peace that is over is removed. */
  left: number;
  /** Tributes in a row that could not be paid in full. */
  missed: number;
}

/** A strike with atomic bombs (bombs.ts, sections 48 and 54). It is kept for ever: a user cannot win by diplomacy. */
export interface Bombing {
  /** Country ids: who used them, and on whom. */
  by: string;
  target: string;
  turn: number;
  launched: number;
  /** Whole bombs that exploded. */
  arrived: number;
  /** True = only the answer to a strike of the same year. */
  answer: boolean;
  /** True = the last stand of an attacked country with only its capital left. Like an answer it has no price. */
  survival: boolean;
}

/** A conquered country (conquest-terms.ts, sections 29 and 48): it is a region of another one now, and only this stays of it. */
export interface Conquered {
  /** Country ids: whose region it is now, and who conquered it. They differ when that country was conquered too. */
  by: string;
  conqueror: string;
  turn: number;
  /** 1 = by war. */
  byWar: number;
  /** Its part of the people of the country it belongs to, 0 to 1, without those of its own former regions. */
  share: number;
}

/** The mood and the uprising of a conquered country (uprisings.ts, section 48). Removed when every field is 0. */
export interface Uprising {
  /** Turns in a row in which it was unhappy enough to rise, at most settings.war.uprising.startTurns. */
  angry: number;
  /** People who fight now; 0 = no uprising. */
  fighters: number;
  /** The share of the old country that they hold, 0 to 1. */
  front: number;
  /** Battles so far. */
  years: number;
  /** Turns after a defeat before it can rise again. */
  rest: number;
  /** The share of the conqueror's ground forces that fights here this year. */
  army: number;
}

/** A loan, or the offer of one (loans.ts, sections 30 and 35.4). */
export interface Loan {
  /** Country ids. */
  lender: string;
  borrower: string;
  /** Money units lent; never changes. */
  amount: number;
  /** The lender, or the borrower that asked for it. */
  offeredBy: string;
  offeredTurn: number;
  /** 1 = open offer or request, 2 = agreed and paid out next turn, 3 = running; one that is over is removed. */
  status: number;
  /** What is still owed without the interest to come; always the same as the borrower's debt (checkLoans). 0 before it is paid out. */
  owed: number;
  /** The part of owed that is interest of years in which the borrower could not pay it; repaid first. */
  interest: number;
  /** Turns in a row in which the borrower could not pay the full instalment. */
  missed: number;
}

export interface GameState extends WorldState {
  /** The recorded random seed; the same seed replays the same game (sections 39, 53.1). How the start seed is
   *  chosen is OPEN (settings.startSeed). */
  seed: number;
  /** Current position of every random stream, one per purpose (random.ts). Saved with the game. */
  random: RandomState;
  /** The names of the discoveries of each sub-branch in this game's order, the same for every country (discoveries.ts). */
  discoveries: Discoveries;
  /** The relation R of every pair of countries that has one, −100 to +100, by pairKey ("france|spain"); missing = 0
   *  (relations.ts, section 49). Empty at the start. Value addresses world.relations.<pair> (calclog.ts). */
  relations: Record<string, number>;
  /** Open offers and agreed deals by number (deals.ts). Empty at the start. Value addresses world.deals.<number> = the status. */
  deals: Record<string, Deal>;
  /** Trade agreements and open proposals by pairKey (agreements.ts). Empty at the start. Value addresses
   *  world.agreements.<pair> = the status. */
  agreements: Record<string, Agreement>;
  /** Alliances and open proposals by pairKey (alliances.ts). Empty at the start. Value addresses world.alliances.<pair> = the
   *  status, and .ends and .renewal. */
  alliances: Record<string, Alliance>;
  /** Shared or sold sight of military satellites and open offers, by "<giver>|<receiver>" (sharing.ts). Empty at the start. Value addresses
   *  world.satelliteShares.<key> = the status. */
  satelliteShares: Record<string, SatelliteShare>;
  /** The same for the help of civil satellites (Phase 12 step 5e-3). Value addresses world.civilShares.<key>. */
  civilShares: Record<string, SatelliteShare>;
  /** Sanctions in force by "<by>|<target>", country ids (sanctions.ts). Empty at the start.
   *  Value addresses world.sanctions.<key> = the status. */
  sanctions: Record<string, Sanction>;
  /** Wars by "<attacker>|<defender>", country ids (wars.ts). Empty at the start. Value addresses world.wars.<key> = the status, and
   *  .front, .winner, .offer, .helping and .supporting. */
  wars: Record<string, War>;
  /** Questions to a military ally about a common attack by "<asker>|<ally>" (war-questions.ts). Empty at the start. Value addresses
   *  world.warQuestions.<key> = the status. */
  warQuestions: Record<string, WarQuestion>;
  /** Vassals and proposals by "<protector>|<vassal>" (vassals.ts). Empty at the start. Value addresses world.vassals.<key> = the status. */
  vassals: Record<string, Vassalage>;
  /** Peace after a war by "<first>|<second>", the oldest first (peace.ts). Empty at the start. Value addresses world.peaces.<key> = the turns
   *  left, and .missed. */
  peaces: Record<string, Peace>;
  /** The conquered countries by id, the first one first (conquest.ts). Empty at the start; they are no longer in `countries`. Value addresses
   *  world.conquered.<id> = the share of the people. */
  conquered: Record<string, Conquered>;
  /** Unhappy years and uprisings of conquered countries, by id (uprisings.ts). Empty at the start. Value addresses world.uprisings.<id>.<field>. */
  uprisings: Record<string, Uprising>;
  /** Every strike with atomic bombs by "<turn>|<by>|<target>" (bombs.ts). Empty at the start. Value addresses world.bombings.<key> = the bombs that started. */
  bombings: Record<string, Bombing>;
  /** Loans and open offers of loans by "<lender>|<borrower>", for an old loan of a freed country "<lender>|<borrower>|<turn>" (loans.ts). Empty at the start. Value addresses world.loans.<key> = the
   *  status and world.loans.<key>.owed, .interest and .missed. */
  loans: Record<string, Loan>;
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
  return { seed, random, discoveries: shuffledDiscoveries(random), ...world, relations: {}, deals: {}, agreements: {}, alliances: {}, satelliteShares: {}, civilShares: {}, sanctions: {}, wars: {}, warQuestions: {}, vassals: {}, peaces: {}, conquered: {}, uprisings: {}, bombings: {}, loans: {}, prices: startPrices(world), ledger: newLedger(), calcLog: newCalcLog() };
}
