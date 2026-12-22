// What the test page and the game beside it say to each other (Phase 8b).
import type { EconomicSectorKey } from '../game/ledger.ts';
import type { MembershipType } from '../game/state.ts';
import type { SubBranchKey, SystemKey } from '../game/world-turn1.ts';

/** With the test plan, with the plan and the test alliances (Phase 9 step 6), or without orders. */
export type GameKind = 'plan' | 'alliances' | 'none';
export type ToGame = { type: 'start'; game: GameKind } | { type: 'play' };

export interface WorldView {
  gdp: number;
  population: number;
  reserve: number;
  /** Mean of the 140 countries, each counted once, −100 to +100. */
  happiness: number;
}

export interface CountryView {
  id: string;
  name: string;
  population: number;
  gdp: number;
  gdpPerPerson: number;
  reserve: number;
  /** Shares from 0 to 1: tax rate, unemployment and food missing. */
  taxRate: number;
  unemployment: number;
  foodMissing: number;
  happiness: number;
  servicesPerPerson: number;
  system: SystemKey;
  /** Sum of all science levels. */
  science: number;
  /** Sub-branches with a level, highest first. */
  levels: { name: SubBranchKey; level: number }[];
  output: Record<EconomicSectorKey, number>;
  /** Money of the last turn: paid to an alliance, and got back from one with its share of the alliance's income. */
  alliancePaid: number;
  allianceReturned: number;
}

export interface AllianceView {
  id: string;
  leaderId: string;
  /** The turn in which it was founded. */
  sinceTurn: number;
  /** Which of the page's alliance colours, from 0. */
  colour: number;
  /** The leader first, then by name. */
  members: { id: string; type: MembershipType }[];
  /** Sum of the members' GDP, only to show it: an alliance has no GDP of its own (section 24). */
  gdp: number;
}

/** The game after a turn, or at the start. */
export interface PositionView {
  type: 'position';
  /** Turns played so far; 0 for a new game. */
  played: number;
  /** How long the last turn took; 0 for a new game. */
  ms: number;
  fingerprint: string;
  world: WorldView;
  countries: CountryView[];
  /** By pair, "france|spain"; a missing pair is 0. */
  relations: Record<string, number>;
  /** Highest GDP first; empty without alliances. */
  alliances: AllianceView[];
}

export type FromGame = PositionView | { type: 'problem'; text: string };

/** fingerprints.json, written by scripts/page-build.ts: after turn 1, 2, … as played by Node. */
export interface KnownFingerprints {
  withPlan: string[];
  withAlliances: string[];
  withoutOrders: string[];
}
