// What the test page and the game beside it say to each other (Phase 8b).
import type { VassalRole } from '../game/vassals.ts';
import type { PlayerOrders } from '../dev/player.ts';
import type { DefenceReport, Emergency } from '../game/generals.ts';
import type { PublicData, SatelliteView, SpyReport } from '../game/knowledge.ts';
import type { EconomicSectorKey } from '../game/ledger.ts';
import type { YearlyReport } from '../game/report.ts';
import type { Score } from '../game/score.ts';
import type { PeaceOffer, WarPlan } from '../game/war-terms.ts';
import type { ForceKey, SubBranchKey, SystemKey } from '../game/world-turn1.ts';

/** With the test plan, with the plan and a defence budget for every country, or without orders (nobody can play then). */
export type GameKind = 'plan' | 'armies' | 'loans' | 'none';
/** `player`: the country the person plays, null = nobody; then every number of every country is shown. */
export type ToGame = { type: 'start'; game: GameKind; player: string | null } | { type: 'play'; orders: PlayerOrders } | { type: 'player'; player: string | null };

export interface WorldView {
  gdp: number;
  population: number;
  reserve: number;
  /** Mean of all countries, each counted once, −100 to +100. */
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
  /** What the number of its people does to output per worker, 1 = nothing. */
  qualityOfLife: number;
  known: Pick<PublicData, 'bordersClosed' | 'alliances' | 'protector' | 'vassals' | 'sanctions' | 'sanctionedBy' | 'tradeAgreements' | 'wars' | 'peaces' | 'defeatYears' | 'helps' | 'embargo' | 'uraniumBan'>;
  /** Only of the played country, or of all when nobody plays. */
  own: OwnView | null;
  /** The player's valid spy report on it. */
  report: SpyReport | null;
  /** What the player's satellites see of it now. */
  seen: SatelliteView | null;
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
  /** Atomic bombs: as for satellites, bombs that answer a strike, and what the use of bombs costs. */
  atomic: { /** Using them has no penalty this year: only the capital is left; only on these attackers. */ survival: boolean; survivalOn: string[]; now: number; goal: number; problem: string; price: number; upkeep: number; researching: boolean; retaliation: number; penalty: { relation: number; relationTurns: number; happiness: number; happinessTurns: number; sanctionTurns: number } };
  /** Military satellites: now, ordered, why none can be ordered ('' = they can), and whether research goes towards them. */
  satellites: { now: number; goal: number; problem: string; price: number; upkeep: number; researching: boolean;
    /** Who gets what they see, the price a year (0 = free), and whether it is only offered; the highest price. */
    shares: { with: string; price: number; open: boolean }[]; highestPrice: number };
  /** The same for civil satellites; from whom we use one, how many help this year, the most that count, and what each adds. */
  civil: PlayerView['satellites'] & { from: { with: string; price: number; open: boolean }[]; helping: number; mostCounted: number; food: number; output: number; transport: number };
  /** Countries its agents spy on. */
  spiesOn: string[];
  /** Why war cannot be declared next turn on each neighbour, '' = it can; other countries cannot be attacked. */
  declare: Record<string, string>;
  /** Why a plan or missiles cannot be ordered next turn; '' = they can. */
  plans: Record<WarPlan, string>;
  missiles: string;
  /** What to know before declaring war on a neighbour (step 9): the protector or military ally that must defend it, our alliances that end, and who would get its land instead of us (step 9b); '' = nothing. */
  declareWarning: Record<string, string>;
  /** All fronts, the oldest war first (`key` as in war-terms.ts): the enemy, the ally beside which we fight there ('' = our own war; if `declared`, an attack of that ally), who fights beside the attacked country
   *  and beside the attacker, the open offer of peace, who stands on foreign land (null = nobody), and the share of our army there by the last split. */
  wars: { key: string; enemy: string; /** By our side. */ declared: boolean; helps: string; helper: string; supporter: string; bySea: boolean; offer: PeaceOffer | null; abroad: string | null; army: number }[];
  /** Every country that our satellites and atomic bombs can be used on. */
  enemies: string[];
  /** The least share of the army that a helper without a war of its own must send. */
  leastHelp: number;
  /** Our military ally with the turns left, our open proposal ('' = none), and why one cannot be proposed to each neighbour, '' = it can. */
  /** Common attacks (step 9c): why our ally cannot be asked about each neighbour ('' = it can), our question with its answer, and the one that waits for ours. */
  questions: { problems: Record<string, string>; own: { ally: string; target: string; answer: 'open' | 'yes' | 'no' } | null; asked: { by: string; target: string } | null };
  /** Step 10: our protector ('' = none) and vassals, our open proposal and those of others (`as` = what we would be), why each neighbour cannot be our protector or our
   *  vassal, the fee as a share, and by vassal and neighbour why that vassal cannot be asked to attack with us. '' = it can. */
  vassal: { protector: string; vassals: string[]; proposed: { with: string; as: VassalRole } | null; offers: { by: string; as: VassalRole }[]; problems: Record<VassalRole, Record<string, string>>; fee: number; askToAttack: Record<string, Record<string, string>> };
  military: { ally: string; left: number; proposed: string; problems: Record<string, string> };
  /** Closed = no immigrants. ask = the minister asks now; freeShare and pointsPerPercent: what fast immigration costs. */
  /** After how many missed instalments in a row a lender takes the country. */
  absorbAfter: number;
  borders: { closed: boolean; ask: boolean; freeShare: number; pointsPerPercent: number; highestShare: number };
  /** Years with less morale after a war that we declared and lost, how much, and how long it lasts (step 9b). */
  defeat: { years: number; morale: number; lasts: number };
  /** Neighbours whose land would go to somebody else, because they have an older war: the minister asks before we attack them (step 9b), by country who would get it. */
  landGoesTo: Record<string, string>;
  /** The own years of war weariness and the happiness points they cost. */
  weariness: { years: number; points: number };
  /** The shares of the forces that attack, by the last order. */
  attackShares: Record<ForceKey, number>;
  /** Food and oil that all forces with soldiers would need on the attack next year, and the oil in stock now; null at peace. */
  attackNeeds: { food: number; oil: number; oilInStock: number } | null;
  /** The reports of the Minister of Defence after a year of war, one for each war, and the emergencies to show now (step 5f). */
  defence: DefenceReport[];
  emergencies: Emergency[];
  /** Orders of the last turn that were refused. */
  refused: string[];
  year: Pick<YearlyReport, 'army' | 'wars' | 'defeat' | 'lessons' | 'peaces' | 'vassalage' | 'warOrder' | 'spying' | 'supplies' | 'oilForAttack' | 'satellites' | 'civilSatellites' | 'atomicBombs' | 'migration' | 'conquests' | 'loans' | 'regions' | 'uprisings'> | null;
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
  /** Both armies as the played country knows them; null = no valid spy report and no satellites that see it. */
  armies: { attacker: ArmyView | null; defender: ArmyView | null; helper: ArmyView | null; supporter: ArmyView | null };
  /** The military ally that helps the defender now; '' = nobody (step 9). */
  helper: string;
  /** The military ally that attacks with the attacker now; '' = nobody (step 9c). */
  supporter: string;
  /** What everyone saw of last turn's battle: who flew a bombing campaign, and who held land across the sea; null = no battle. */
  battle: { bombing: string[]; crossed: string | null } | null;
}

/** An army at the front (Phase 12 step 5b). */
export interface ArmyView {
  /** The part of the country's army that is at this front, 1 = all; `forces` and `attacking` are only that part. Of others it is a guess. */
  share: number;
  forces: Record<ForceKey, number>;
  /** Military satellites. */
  satellites: number;
  /** Forces and satellites as the own satellites see them now, exact or rounded; null = own numbers or those of the spy report. */
  sight: 'exact' | 'rounded' | null;
  /** From here on null = not known, because there is no spy report. */
  soldiers: number | null;
  /** The units at the front of an army on the attack, the rest is at home; null = it defends itself with everything. */
  attacking: Record<ForceKey, number> | null;
  /** For the next battle, 1 = normal, and what it is made of. Of an enemy the weariness and the supplies are not known (null). */
  morale: number | null;
  parts: { science: number; happiness: number; victory: number; weariness: number | null; supplies: number | null; defeat: number } | null;
  levels: Record<'land' | 'air' | 'sea' | 'space', number> | null;
  /** The turn of the spy report; null = own numbers of now, or no report. */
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
  /** The conquered countries (public): whose region each is now, and since which turn. */
  conquered: Record<string, { by: string; turn: number; byWar: boolean }>;
  /** Set once the country the person played was conquered: the game goes on without them. */
  lost: { id: string; by: string; turn: number; byWar: boolean } | null;
  /** The fair score, the best first; empty before turn 1. The parts are null where the played country does not know them. */
  ranking: (Omit<Score, 'parts'> & { parts: Score['parts'] | null })[];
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
