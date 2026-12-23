// Plays a game turn by turn for the test page and its tests (Phase 8b; owner, 22 December 2026). It is not a game rule: the
// files in src/game never import it. With the plan every country follows dev-plan.ts; without it nobody gives orders. With
// loans the countries also follow loan-plan.ts (Phase 10), off unless asked for.
import { agreementStage } from '../game/agreements.ts';
import { allianceStage, type AllianceOrdersOf } from '../game/alliances.ts';
import { inflationStage, taxStage } from '../game/budget.ts';
import { dealStage } from '../game/deals.ts';
import { departmentStage } from '../game/departments.ts';
import { diplomacyShareStage, diplomacyStage } from '../game/diplomacy.ts';
import { countShortage } from '../game/food.ts';
import { tradeFood } from '../game/foodmarket.ts';
import { loanPaymentStage, loanStage, type LoanOrdersOf, type LoanResult, type RepayOrdersOf } from '../game/loans.ts';
import { publicInvestmentStage, type InvestmentOrder } from '../game/investment.ts';
import { lastTurnInputs, populationStage } from '../game/population.ts';
import { economyStage } from '../game/production.ts';
import { sanctionStage, type SanctionOrdersOf } from '../game/sanctions.ts';
import { scienceShareStage, scienceStage } from '../game/science.ts';
import { newGame, type GameState } from '../game/state.ts';
import { systemStage, type RuleOrders } from '../game/systems.ts';
import { tradeStage } from '../game/trade.ts';
import { nextTurn, stages, type Stage, type StageName } from '../game/turn.ts';
import { workforceStage } from '../game/workforce.ts';
import type { CountryState } from '../game/world-turn1.ts';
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

/** A test's own orders beside the plan (Phase 10 step 3, Phase 9 step 1); the after... functions get what happened to them. */
export interface TestOrders {
  rules?(state: GameState): (countryId: string) => RuleOrders;
  repay(state: GameState): RepayOrdersOf;
  afterPayments?(state: GameState, results: LoanResult[]): void;
  sanctions?(state: GameState): SanctionOrdersOf;
  alliances?(state: GameState): AllianceOrdersOf;
  orders(state: GameState): LoanOrdersOf;
  afterLoans?(state: GameState, results: LoanResult[]): void;
}

/** The stages with the plan's orders; everything else as in turn.ts. */
function plannedStages(state: GameState, withLoans: LoanChoice | TestOrders): Record<StageName, Stage> {
  const own: TestOrders | null = typeof withLoans === 'object' ? withLoans : null;
  const random = withLoans === true || withLoans === 'disasters' ? loanPlan(state.seed) : null;
  const loans = own ?? random;
  const plan = developmentPlan();
  const byId = new Map(state.countries.map((c) => [c.data.id, c]));
  const country = (id: string): CountryState => byId.get(id) as CountryState;
  const invest = new Map<string, InvestmentOrder[]>();
  return {
    ...stages,
    taxesAndBudget: (s) => {
      inflationStage(s); systemStage(s, own?.rules?.(s)); taxStage(s);
      if (withLoans === 'disasters') random?.disasters(s);
      const paid = loanPaymentStage(s, loans?.repay(s));
      own?.afterPayments?.(s, paid);
      departmentStage(s, (id) => plan.shares(s, country(id)));
      scienceShareStage(s); diplomacyShareStage(s);
    },
    workforce: (s) => { plan.startTurn(s); workforceStage(s, (id) => plan.workforce(s, country(id))); },
    nationalDevelopment: (s) => {
      economyStage(s, (id) => { const p = plan.invest(s, country(id)); invest.set(id, p.investment); return p.capacity; });
      scienceStage(s);
      publicInvestmentStage(s, (id) => invest.get(id) ?? []);
      populationStage(s, lastTurnInputs(s));
    },
    internationalActions: (s) => {
      sanctionStage(s, own?.sanctions?.(s)); diplomacyStage(s); allianceStage(s, own?.alliances?.(s)); agreementStage(s); dealStage(s);
      const done = loanStage(s, loans?.orders(s));
      own?.afterLoans?.(s, done);
    },
    worldSimulation: (s) => { plan.afterTrade(tradeStage(s, plan.purchases(s)).orders); countShortage(s, tradeFood(s)); },
    annualResults: (s) => { stages.annualResults(s); plan.afterYear(s); },
  };
}

/** Forgets the log of all turns before the last `turns` played. Numbers of moves and calculations go on as before. */
export function shortenLog(state: GameState, turns: number): void {
  const first = state.turn - turns;
  state.ledger.moves = state.ledger.moves.filter((m) => m.turn >= first);
  state.calcLog.entries = state.calcLog.entries.filter((e) => e.turn >= first);
}

/** A new game, with the test plan or without orders; `keep` = turns of the log kept, null = all of them; loans need the plan. */
export function playedGame(seed: number, withPlan: boolean, keep: number | null = turnsToKeep, withLoans: LoanChoice | TestOrders = false): PlayedGame {
  const state = newGame(seed);
  const run = withPlan ? plannedStages(state, withLoans) : stages;
  return {
    state,
    play: () => {
      nextTurn(state, { stages: run });
      if (keep !== null) shortenLog(state, keep);
    },
  };
}
