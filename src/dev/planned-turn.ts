// Plays a game turn by turn for the test page and its tests (Phase 8b; owner, 22 December 2026). It is not a game rule: the
// files in src/game never import it. With the plan every country follows dev-plan.ts; without it nobody gives orders. With
// loans the countries also follow loan-plan.ts (Phase 10), off unless asked for.
import { agreementStage, type AgreementOrdersOf } from '../game/agreements.ts';
import { allianceStage, type AllianceOrdersOf, type AllianceResult } from '../game/alliances.ts';
import { borderStage, type BorderOrdersOf, type BorderResult } from '../game/borders.ts';
import { inflationStage, taxStage } from '../game/budget.ts';
import { dealStage, type DealOrdersOf } from '../game/deals.ts';
import { departmentStage, type ShareOrder } from '../game/departments.ts';
import { sharesLeft, sharingStage, type SharingOrdersOf, type SharingResult } from '../game/sharing.ts';
import { civilSatelliteStage } from '../game/civil-satellites.ts';
import { retaliationStage, type RetaliationOrdersOf, type RetaliationResult } from '../game/bombs.ts';
import { satelliteStage, satelliteUpkeepStage, type SatelliteOrdersOf, type SatelliteResult } from '../game/satellites.ts';
import { forceShareStage, upkeepStage, type ForceOrdersOf, type ForceResult } from '../game/forces.ts';
import { spyingShareStage, spyingStage, type SpyingOrdersOf } from '../game/spying.ts';
import { spyActionStage, type SpyActionOrdersOf, type SpyActionResult } from '../game/spy-actions.ts';
import { diplomacyShareStage, diplomacyStage, type DiplomacyOrdersOf } from '../game/diplomacy.ts';
import { countShortage } from '../game/food.ts';
import { tradeFood } from '../game/foodmarket.ts';
import { loanPaymentStage, loanStage, type LoanOrdersOf, type LoanResult, type RepayOrdersOf } from '../game/loans.ts';
import { feeStage, vassalStage, type VassalOrdersOf, type VassalResult } from '../game/vassals.ts';
import { peaceStage, tributeStage, type PeaceOrdersOf, type PeaceResult } from '../game/peace.ts';
import { publicInvestmentStage, type InvestmentOrder } from '../game/investment.ts';
import { lastTurnInputs, populationStage } from '../game/population.ts';
import { economyStage } from '../game/production.ts';
import { sanctionStage, type SanctionOrdersOf } from '../game/sanctions.ts';
import { scienceShareStage, scienceStage, type ScienceOrdersOf } from '../game/science.ts';
import type { Settings } from '../game/settings.ts';
import { newGame, type GameState } from '../game/state.ts';
import { systemStage, type RuleOrders } from '../game/systems.ts';
import { tradeStage, type TradeOrder } from '../game/trade.ts';
import { nextTurn, stages, type Stage, type StageName } from '../game/turn.ts';
import { battleStage, declareStage, warOrderStage, type DeclareOrdersOf, type DeclareResult, type WarOrderResult, type WarOrdersOf } from '../game/wars.ts';
import { garrisons, uprisingBattleStage, uprisingOrderStage, type UprisingOrdersOf, type UprisingResult } from '../game/uprisings.ts';
import { questionStage, type QuestionOrdersOf, type QuestionResult } from '../game/war-questions.ts';
import { workforceStage } from '../game/workforce.ts';
import type { CountryState, DepartmentKey, StartSystems } from '../game/world-turn1.ts';
import { developmentPlan } from './dev-plan.ts';
import { loanPlan } from './loan-plan.ts';

/** The seed of the test page and of the known values in the phase summaries. */
export const testSeed = 12345;
/** The game reads the log of the turn it plays and of the one before, so two turns are enough to go on. */
export const turnsToKeep = 2;

export interface PlayedGame {
  state: GameState;
  /** Plays one turn. */
  play(): void;
}

/** No loans, random loans, or random loans and borrowers that lose their money, so that they miss instalments. */
export type LoanChoice = boolean | 'disasters';

/** A test's own orders beside the plan (Phase 10 step 3, Phase 9 steps 1 and 3); the after... functions get what happened to them. */
export interface TestOrders {
  rules?(state: GameState): (countryId: string) => RuleOrders;
  borders?(state: GameState): BorderOrdersOf;
  afterBorders?(state: GameState, results: BorderResult[]): void;
  /** Stage 2, before the loan payments: random borrowers lose their money (loan-plan.ts). */
  disasters?(state: GameState): void;
  repay(state: GameState): RepayOrdersOf;
  afterPayments?(state: GameState, results: LoanResult[]): void;
  /** The share of the money for defence, or null for no change; the plan's other shares get the rest in proportion. */
  defence?(state: GameState): (countryId: string) => number | null;
  forces?(state: GameState): ForceOrdersOf;
  afterForces?(state: GameState, results: ForceResult[]): void;
  satellites?(state: GameState): SatelliteOrdersOf;
  afterSatellites?(state: GameState, results: SatelliteResult[]): void;
  sharing?(state: GameState): SharingOrdersOf;
  afterSharing?(state: GameState, results: SharingResult[]): void;
  civilSatellites?(state: GameState): SatelliteOrdersOf;
  civilSharing?(state: GameState): SharingOrdersOf;
  afterCivilSharing?(state: GameState, results: SharingResult[]): void;
  /** Phase 12 step 8: the number of atomic bombs wanted, and how many answer a strike; the bombs to use are in the war order. */
  atomicBombs?(state: GameState): SatelliteOrdersOf;
  retaliation?(state: GameState): RetaliationOrdersOf;
  afterRetaliation?(state: GameState, results: RetaliationResult[]): void;
  war?(state: GameState): WarOrdersOf;
  afterWarOrders?(state: GameState, results: WarOrderResult[]): void;
  /** Phase 12 step 12: the share of the ground forces that goes to each uprising. */
  uprisings?(state: GameState): UprisingOrdersOf;
  afterUprisings?(state: GameState, results: UprisingResult[]): void;
  peace?(state: GameState): PeaceOrdersOf;
  afterPeace?(state: GameState, results: PeaceResult[]): void;
  vassals?(state: GameState): VassalOrdersOf;
  afterVassals?(state: GameState, results: VassalResult[]): void;
  /** Phase 12 step 9c: questions to the military ally before an attack, and answers. */
  questions?(state: GameState): QuestionOrdersOf;
  afterQuestions?(state: GameState, results: QuestionResult[]): void;
  declare?(state: GameState): DeclareOrdersOf;
  afterDeclare?(state: GameState, results: DeclareResult[]): void;
  sanctions?(state: GameState): SanctionOrdersOf;
  science?(state: GameState): ScienceOrdersOf;
  diplomacy?(state: GameState): DiplomacyOrdersOf;
  spying?(state: GameState): SpyingOrdersOf;
  spyActions?(state: GameState): SpyActionOrdersOf;
  afterSpyActions?(state: GameState, results: SpyActionResult[]): void;
  alliances?(state: GameState): AllianceOrdersOf;
  afterAlliances?(state: GameState, results: AllianceResult[]): void;
  agreements?(state: GameState): AgreementOrdersOf;
  deals?(state: GameState): DealOrdersOf;
  /** Stage 8: gets the plan's purchases and returns those to make. */
  purchases?(state: GameState, planned: TradeOrder[]): TradeOrder[];
  orders(state: GameState): LoanOrdersOf;
  afterLoans?(state: GameState, results: LoanResult[]): void;
}

/** The plan's order for the departments with this share for defence. */
function withDefence(planned: ShareOrder | null, c: CountryState, share: number | null): ShareOrder | null {
  const now = c.departmentShares.defence;
  const defence = share ?? now;
  if (defence === now && (defence === 0 || planned === null)) return planned;
  const out: ShareOrder = { defence };
  for (const k of Object.keys(c.departmentShares) as DepartmentKey[]) if (k !== 'defence') out[k] = (planned?.[k] ?? c.departmentShares[k] / (1 - now)) * (1 - defence);
  return out;
}

/** The stages with the plan's orders; everything else as in turn.ts. */
function plannedStages(state: GameState, withLoans: LoanChoice | TestOrders): Record<StageName, Stage> {
  const own: TestOrders | null = typeof withLoans === 'object' ? withLoans : null;
  const random = withLoans === true || withLoans === 'disasters' ? loanPlan(state.seed) : null;
  const loans = own ?? random;
  const plan = developmentPlan();
  const country = (id: string): CountryState => state.countries.find((c) => c.data.id === id) as CountryState; // a freed country is a new one
  const invest = new Map<string, InvestmentOrder[]>();
  return {
    ...stages,
    taxesAndBudget: (s) => {
      inflationStage(s); systemStage(s, own?.rules?.(s));
      const doors = borderStage(s, own?.borders?.(s));
      own?.afterBorders?.(s, doors);
      taxStage(s);
      if (withLoans === 'disasters') random?.disasters(s);
      own?.disasters?.(s);
      const paid = loanPaymentStage(s, loans?.repay(s));
      own?.afterPayments?.(s, paid);
      tributeStage(s);
      feeStage(s);
      upkeepStage(s);
      satelliteUpkeepStage(s);
      const defence = own?.defence?.(s);
      departmentStage(s, (id) => withDefence(plan.shares(s, country(id)), country(id), defence?.(id) ?? null));
      civilSatelliteStage(s);
      scienceShareStage(s, own?.science?.(s)); diplomacyShareStage(s, own?.diplomacy?.(s)); spyingShareStage(s, own?.spying?.(s));
      const split = forceShareStage(s, own?.forces?.(s));
      own?.afterForces?.(s, split);
      const orbit = satelliteStage(s, own?.satellites?.(s));
      own?.afterSatellites?.(s, orbit);
      const civil = satelliteStage(s, own?.civilSatellites?.(s), 'civil');
      own?.afterSatellites?.(s, civil);
      const atomic = satelliteStage(s, own?.atomicBombs?.(s), 'atomic');
      own?.afterSatellites?.(s, atomic);
      const answers = retaliationStage(s, own?.retaliation?.(s));
      own?.afterRetaliation?.(s, answers);
      const plans = warOrderStage(s, own?.war?.(s));
      own?.afterWarOrders?.(s, plans);
      const calm = uprisingOrderStage(s, own?.uprisings?.(s));
      own?.afterUprisings?.(s, calm);
    },
    workforce: (s) => { plan.startTurn(s); workforceStage(s, (id) => plan.workforce(s, country(id))); },
    nationalDevelopment: (s) => {
      economyStage(s, (id) => { const p = plan.invest(s, country(id)); invest.set(id, p.investment); return p.capacity; });
      scienceStage(s);
      publicInvestmentStage(s, (id) => invest.get(id) ?? []);
      populationStage(s, lastTurnInputs(s));
    },
    internationalActions: (s) => {
      sanctionStage(s, own?.sanctions?.(s));
      const agreed = peaceStage(s, own?.peace?.(s));
      own?.afterPeace?.(s, agreed);
      const asked = questionStage(s, own?.questions?.(s));
      own?.afterQuestions?.(s, asked);
      const declared = declareStage(s, own?.declare?.(s));
      own?.afterDeclare?.(s, declared);
      diplomacyStage(s);
      const bound = vassalStage(s, own?.vassals?.(s));
      own?.afterVassals?.(s, bound);
      const allied = allianceStage(s, own?.alliances?.(s));
      own?.afterAlliances?.(s, allied);
      const shared = sharingStage(s, own?.sharing?.(s));
      own?.afterSharing?.(s, shared);
      const civil = sharingStage(s, own?.civilSharing?.(s), 'civil');
      own?.afterCivilSharing?.(s, civil);
      spyingStage(s);
      const acted = spyActionStage(s, own?.spyActions?.(s));
      own?.afterSpyActions?.(s, acted);
      const troops = garrisons(s);
      battleStage(s);
      uprisingBattleStage(s, troops);
      sharesLeft(s);
      agreementStage(s, own?.agreements?.(s)); dealStage(s, own?.deals?.(s));
      const done = loanStage(s, loans?.orders(s));
      own?.afterLoans?.(s, done);
    },
    worldSimulation: (s) => {
      const planned = plan.purchases(s);
      plan.afterTrade(tradeStage(s, own?.purchases?.(s, planned) ?? planned).orders);
      countShortage(s, tradeFood(s));
    },
    annualResults: (s) => { stages.annualResults(s); plan.afterYear(s); },
  };
}

/** Forgets the log of all turns before the last `turns` played. Numbers of moves and calculations go on as before. */
export function shortenLog(state: GameState, turns: number): void {
  const first = state.turn - turns;
  state.ledger.moves = state.ledger.moves.filter((m) => m.turn >= first);
  state.calcLog.entries = state.calcLog.entries.filter((e) => e.turn >= first);
}

/** A new game, with the test plan or without orders; `keep` = turns of the log kept, null = all of them; loans need the plan; `start` =
 *  other settings and systems of government, for trials (scripts/measure.ts). */
export function playedGame(seed: number, withPlan: boolean, keep: number | null = turnsToKeep, withLoans: LoanChoice | TestOrders = false, start: { settings?: Settings; systems?: StartSystems } = {}): PlayedGame {
  const state = newGame(seed, start.settings, start.systems);
  const run = withPlan ? plannedStages(state, withLoans) : stages;
  return {
    state,
    play: () => {
      nextTurn(state, { stages: run });
      if (keep !== null) shortenLog(state, keep);
    },
  };
}
