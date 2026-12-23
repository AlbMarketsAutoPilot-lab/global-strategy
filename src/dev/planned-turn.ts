// Plays a game turn by turn for the test page and its tests (Phase 8b; owner, 22 December 2026). It is not a game rule: the
// files in src/game never import it. With the plan every country follows dev-plan.ts; without it nobody gives orders. With
// alliances the countries also follow alliance-plan.ts (Phase 9 step 1), with loans loan-plan.ts (Phase 10 step 1); both are off
// unless asked for. With 'defaults' random borrowers also lose all their money (step 3).
import { agreementStage } from '../game/agreements.ts';
import { allianceBudgetStage, alliancePayoutStage, contributionStage } from '../game/alliance-budget.ts';
import { allianceScienceShareStage } from '../game/alliance-science.ts';
import { allianceStage } from '../game/alliances.ts';
import { inflationStage, taxStage } from '../game/budget.ts';
import { departmentStage } from '../game/departments.ts';
import { dealStage } from '../game/deals.ts';
import { diplomacyShareStage, diplomacyStage } from '../game/diplomacy.ts';
import { countShortage } from '../game/food.ts';
import { tradeFood } from '../game/foodmarket.ts';
import { loanPaymentStage, loanStage } from '../game/loans.ts';
import { publicInvestmentStage, type InvestmentOrder } from '../game/investment.ts';
import { lastTurnInputs, populationStage } from '../game/population.ts';
import { economyStage } from '../game/production.ts';
import { sanctionStage } from '../game/sanctions.ts';
import { scienceShareStage, scienceStage } from '../game/science.ts';
import { newGame, type GameState } from '../game/state.ts';
import { systemStage } from '../game/systems.ts';
import { tradeStage } from '../game/trade.ts';
import { nextTurn, stages, type Stage, type StageName } from '../game/turn.ts';
import { workforceStage } from '../game/workforce.ts';
import type { CountryState } from '../game/world-turn1.ts';
import { alliancePlan } from './alliance-plan.ts';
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

/** No loans, random loans, or random loans and defaults. */
export type LoanChoice = boolean | 'defaults';

/** The stages with the plan's orders; everything else as in turn.ts. */
function plannedStages(state: GameState, withAlliances: boolean, withLoans: LoanChoice): Record<StageName, Stage> {
  const friends = withAlliances ? alliancePlan(state.seed) : null;
  const loans = withLoans !== false ? loanPlan(state.seed) : null;
  const plan = developmentPlan();
  const byId = new Map(state.countries.map((c) => [c.data.id, c]));
  const country = (id: string): CountryState => byId.get(id) as CountryState;
  const invest = new Map<string, InvestmentOrder[]>();
  return {
    ...stages,
    taxesAndBudget: (s) => {
      inflationStage(s); systemStage(s); taxStage(s); contributionStage(s); if (withLoans === 'defaults') loans?.disasters(s); loanPaymentStage(s, loans?.repay(s)); allianceBudgetStage(s);
      departmentStage(s, (id) => plan.shares(s, country(id)));
      scienceShareStage(s); diplomacyShareStage(s); allianceScienceShareStage(s);
    },
    workforce: (s) => { plan.startTurn(s); workforceStage(s, (id) => plan.workforce(s, country(id))); },
    nationalDevelopment: (s) => {
      economyStage(s, (id) => { const p = plan.invest(s, country(id)); invest.set(id, p.investment); return p.capacity; });
      scienceStage(s);
      publicInvestmentStage(s, (id) => invest.get(id) ?? []);
      populationStage(s, lastTurnInputs(s));
    },
    internationalActions: (s) => { const orders = friends?.orders(s); allianceStage(s, (id) => orders?.get(id) ?? null); sanctionStage(s); diplomacyStage(s); agreementStage(s); dealStage(s); loanStage(s, loans?.orders(s)); },
    worldSimulation: (s) => { plan.afterTrade(tradeStage(s, plan.purchases(s)).orders); countShortage(s, tradeFood(s)); alliancePayoutStage(s); },
    annualResults: (s) => { stages.annualResults(s); plan.afterYear(s); },
  };
}

/** Forgets the log of all turns before the last `turns` played. Numbers of moves and calculations go on as before. */
export function shortenLog(state: GameState, turns: number): void {
  const first = state.turn - turns;
  state.ledger.moves = state.ledger.moves.filter((m) => m.turn >= first);
  state.calcLog.entries = state.calcLog.entries.filter((e) => e.turn >= first);
}

/** A new game, with the test plan or without orders; `keep` = turns of the log kept, null = all of them; alliances and
 *  loans need the plan. */
export function playedGame(seed: number, withPlan: boolean, keep: number | null = turnsToKeep, withAlliances = false, withLoans: LoanChoice = false): PlayedGame {
  const state = newGame(seed);
  const run = withPlan ? plannedStages(state, withAlliances, withLoans) : stages;
  return {
    state,
    play: () => {
      nextTurn(state, { stages: run });
      if (keep !== null) shortenLog(state, keep);
    },
  };
}
