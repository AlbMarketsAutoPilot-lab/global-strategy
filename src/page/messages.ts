// What the test page and the game beside it say to each other (Phase 8b).
import type { PlayerOrders } from '../dev/player.ts';
import type { PublicData, SpyReport } from '../game/knowledge.ts';
import type { EconomicSectorKey } from '../game/ledger.ts';
import type { YearlyReport } from '../game/report.ts';
import type { PeaceOffer, WarPlan } from '../game/war-terms.ts';
import type { ForceKey, SubBranchKey, SystemKey } from '../game/world-turn1.ts';

/** With the test plan, with the plan and a defence budget for every country, or without orders (nobody can play then). */
export type GameKind = 'plan' | 'armies' | 'none';
/** `player`: the country the person plays, null = nobody; then every number of every country is shown. */
export type ToGame = { type: 'start'; game: GameKind; player: string | null } | { type: 'play'; orders: PlayerOrders } | { type: 'player'; player: string | null };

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
  taxRate: number;
  system: SystemKey;
  known: Pick<PublicData, 'alliances' | 'sanctions' | 'sanctionedBy' | 'tradeAgreements' | 'wars' | 'peaces'>;
  /** Only of the played country, or of all when nobody plays. */
  own: OwnView | null;
  /** The player's valid spy report on it. */
  report: SpyReport | null;
}

/** What a country does not tell others. */
export interface OwnView {
  reserve: number;
  happiness: number;
  /** Shares from 0 to 1. */
  unemployment: number;
  foodMissing: number;
  servicesPerPerson: number;
  /** Sum of all science levels. */
  science: number;
  /** Sub-branches with a level, highest first. */
  levels: { name: SubBranchKey; level: number }[];
  output: Record<EconomicSectorKey, number>;
}

/** What the person needs to give orders for the played country, and what became of the last ones. */
export interface PlayerView {
  id: string;
  defenceShare: number;
  /** The split of the defence money now, together 1; a force that cannot be used is missing. */
  forceSplit: Partial<Record<ForceKey, number>>;
  forces: Record<ForceKey, number>;
  /** False for ships without a coast. */
  usable: Record<ForceKey, boolean>;
  soldiers: number;
  soldiersNeeded: number;
  /** Countries its agents spy on. */
  spiesOn: string[];
  /** Why war cannot be declared next turn on each neighbour, '' = it can; other countries cannot be attacked. */
  declare: Record<string, string>;
  /** Why a plan or missiles cannot be ordered next turn; '' = they can. */
  plans: Record<WarPlan, string>;
  missiles: string;
  /** The enemy, the open offer of peace, and who stands on foreign land (null = nobody). */
  war: { enemy: string; bySea: boolean; offer: PeaceOffer | null; abroad: string | null } | null;
  /** The own years of war weariness and the happiness points they cost. */
  weariness: { years: number; points: number };
  /** The shares of the forces that attack, by the last order. */
  attackShares: Record<ForceKey, number>;
  /** Food and oil that all forces with soldiers would need on the attack next year, and the oil in stock now; null at peace. */
  attackNeeds: { food: number; oil: number; oilInStock: number } | null;
  /** Orders of the last turn that were refused. */
  refused: string[];
  year: Pick<YearlyReport, 'army' | 'wars' | 'peaces' | 'warOrder' | 'spying' | 'supplies' | 'oilForAttack'> | null;
}

/** A war, as everyone sees it. */
export interface WarView {
  attacker: string;
  defender: string;
  sinceTurn: number;
  /** Above 0 the share of the defender that is lost, below 0 of the attacker; 1 = the capital. */
  front: number;
  /** Across the sea: only then ships fight. */
  bySea: boolean;
  /** Both armies as the played country knows them; null = no valid spy report. */
  armies: { attacker: ArmyView | null; defender: ArmyView | null };
  /** What everyone saw of last turn's battle: who flew a bombing campaign, and who held land across the sea; null = no battle. */
  battle: { bombing: string[]; crossed: string | null } | null;
}

/** An army at the front (Phase 12 step 5b). */
export interface ArmyView {
  forces: Record<ForceKey, number>;
  soldiers: number;
  /** The units at the front of an army on the attack, the rest is at home; null = it defends itself with everything. */
  attacking: Record<ForceKey, number> | null;
  /** For the next battle, 1 = normal, and what it is made of. Of an enemy the weariness and the supplies are not known (null). */
  morale: number;
  parts: { science: number; happiness: number; victory: number; weariness: number | null; supplies: number | null };
  levels: Record<'land' | 'air' | 'sea' | 'space', number>;
  /** The turn of the spy report; null = the numbers of now. */
  reportTurn: number | null;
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
  player: PlayerView | null;
  /** False once the person has given an order: the game is then no longer the one of the tests. */
  comparable: boolean;
  /** By pair, "france|spain"; a missing pair is 0. */
  relations: Record<string, number>;
}

export type FromGame = PositionView | { type: 'problem'; text: string };

/** fingerprints.json, written by scripts/page-build.ts: after turn 1, 2, … as played by Node. */
export interface KnownFingerprints {
  withPlan: string[];
  withoutOrders: string[];
}
