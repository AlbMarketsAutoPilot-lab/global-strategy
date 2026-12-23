// What the test page and the game beside it say to each other (Phase 8b).
import type { EconomicSectorKey } from '../game/ledger.ts';
import type { SubBranchKey, SystemKey } from '../game/world-turn1.ts';

export type ToGame = { type: 'start'; withPlan: boolean } | { type: 'play' };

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
}

/** A war, as everyone sees it. */
export interface WarView {
  attacker: string;
  defender: string;
  sinceTurn: number;
  /** Above 0 the share of the defender that is lost, below 0 of the attacker; 1 = the capital. */
  front: number;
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
  wars: WarView[];
  /** By pair, "france|spain"; a missing pair is 0. */
  relations: Record<string, number>;
}

export type FromGame = PositionView | { type: 'problem'; text: string };

/** fingerprints.json, written by scripts/page-build.ts: after turn 1, 2, … as played by Node. */
export interface KnownFingerprints {
  withPlan: string[];
  withoutOrders: string[];
}
