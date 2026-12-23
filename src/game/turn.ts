// The turn engine (Phase 2 step 5, section 41): one turn is one year. nextTurn runs the 9 stages in the order set by
// settings.turnStageOrder (OPEN), checks that every change is recorded and explained, then moves to the next turn.
// Stage 2 takes inflation off the reserve (Phase 6 step 5b), carries out orders for the system of government and the tax rate (step 6; none until players and the AI exist), takes the taxes (Phase 5 step 6), collects the contributions of alliance members (Phase 9 step 2), pays instalments, early repayments and new loans (Phase 10 steps 1 and 2), splits each alliance's budget (Phase 9 step 2) and the money between the departments (Phase 6 step 3) and the science points between the sub-branches (Phase 7 step 1; no share orders until players and the AI exist; the same for the countries diplomacy goes to, Phase 8 step 1, and for the members whose scientists an alliance pays, Phase 9 step 4). Stage 3 runs graduation, the payment of student places, workforce allocation, enrolment, the default enrolment and the default scientists (Phase 3 steps 4 and 5, Phase 6 step 4, Phase 7 step 2; before the last one alliances set what they add to their members' scientists, Phase 9 step 4; no orders until players and the AI exist). Stage 4 runs extraction and production together (Phase 4 step 2, Phase 5 step 3), the meal at home (Phase 5 step 4), the scientists' pay and research (Phase 7 steps 2 and 3; none in a world without mines; an alliance does its research together, Phase 9 step 4), capital wear and public investment (Phase 5 step 7), then births, deaths, ageing (Phase 3 step 1), migration (step 3) and workforce (step 2). Stage 5 turns instalments missed in stage 2 into defaults (Phase 10 step 3). Stage 6 starts with the members of alliances (Phase 9 step 1; no orders until players and the AI exist), then starts and ends sanctions (Phase 8 step 5; none until alliances exist), pays diplomacy (step 1; an alliance pays for its members, Phase 9 step 3), starts and ends trade agreements (step 4; no proposals until players and the AI exist) and takes offers of deals and their answers (step 3; no offers until players and the AI exist). Stage 8 runs trade (Phase 4 step 6; the science departments buy their metals first, Phase 7 step 3, and agreed deals are delivered before the world market, Phase 8 step 3; no other orders until players and the AI exist), then food imports and the food shortage, which acts on births and deaths next turn (Phase 5 step 4), and ends with what alliances pay their members: shares of their income and contributions that go back (Phase 9 step 2). Stage 9 starts with the stocks left at the end of the turn (Phase 4 step 4), then counts GDP (Phase 5 step 5), then tourist fees (Phase 5 step 8), infrastructure and services (Phase 6 step 5) and private investment (step 7), then next turn's world prices (step 5) and ends with happiness (Phase 6 step 7) and the start and end of revolts (step 8), which act next turn on births, migration and output, with the relations between countries (Phase 8 step 2) and with the comparison of forced members with their leaders (Phase 9 step 5); the other stages are empty until later phases fill them in.
import type { GameState } from './state.ts';
import { checkLedger, snapshot } from './ledger.ts';
import { calcSnapshot, checkCalcLog } from './calclog.ts';
import { happinessStage } from './happiness.ts';
import { independenceStage } from './independence.ts';
import { inflationStage, taxStage } from './budget.ts';
import { carryOverStage } from './carryover.ts';
import { countShortage } from './food.ts';
import { tradeFood } from './foodmarket.ts';
import { departmentStage } from './departments.ts';
import { allianceBudgetStage, alliancePayoutStage, contributionStage } from './alliance-budget.ts';
import { allianceScienceShareStage } from './alliance-science.ts';
import { allianceStage } from './alliances.ts';
import { agreementStage } from './agreements.ts';
import { dealStage } from './deals.ts';
import { diplomacyShareStage, diplomacyStage } from './diplomacy.ts';
import { defaultStage } from './defaults.ts';
import { checkDefaults, checkLoans, loanPaymentStage, loanStage } from './loans.ts';
import { economyStage } from './production.ts';
import { privateInvestmentStage, publicInvestmentStage } from './investment.ts';
import { gdpStage } from './gdp.ts';
import { lastTurnInputs, populationStage } from './population.ts';
import { priceStage } from './prices.ts';
import { relationsStage } from './relations.ts';
import { revoltStage } from './revolts.ts';
import { sanctionStage } from './sanctions.ts';
import { scienceShareStage, scienceStage } from './science.ts';
import { servicesStage } from './services.ts';
import { systemStage } from './systems.ts';
import { tourismStage } from './tourism.ts';
import { tradeStage } from './trade.ts';
import { workforceStage } from './workforce.ts';

/** The 9 stages of section 41, in the order the section lists them. */
export const stageNames = [
  'nationalReport',
  'taxesAndBudget',
  'workforce',
  'nationalDevelopment',
  'loanPayments',
  'internationalActions',
  'aiDecisions',
  'worldSimulation',
  'annualResults',
] as const;
export type StageName = (typeof stageNames)[number];

/** A stage changes the state only through ledger moves and logged calculations (calculate in calclog.ts). */
export type Stage = (state: GameState) => void;

/** The stages as they stand now. Stage 2 takes inflation off the reserve, changes systems and tax rates, takes the taxes and sets the department budgets (sections 9, 11, 12), stage 3 runs workforce allocation, stage 4 runs extraction and production (sections 6, 7, 53), then population and workforce (section 8), stage 5 the defaults on loans (section 32), stage 6 alliances (section 21), sanctions (section 17), diplomacy (section 49), trade agreements and offers of deals (section 17) and of loans (section 30), stage 8 trade and food (sections 6, 17, 53) and the alliances' payments to their members (section 24), stage 9 the stocks left over (section 17), GDP, tourist money, services and private investment (sections 6, 11), then next turn's prices (section 53) happiness and revolts (section 13) relations (section 49) and the independence of forced members (section 28); the others are empty until later phases. */
export const stages: Record<StageName, Stage> = {
  nationalReport: () => {},
  taxesAndBudget: (state) => { inflationStage(state); systemStage(state); taxStage(state); contributionStage(state); loanPaymentStage(state); allianceBudgetStage(state); departmentStage(state); scienceShareStage(state); diplomacyShareStage(state); allianceScienceShareStage(state); },
  workforce: (state) => { workforceStage(state); },
  nationalDevelopment: (state) => { economyStage(state); scienceStage(state); publicInvestmentStage(state); populationStage(state, lastTurnInputs(state)); },
  loanPayments: (state) => { defaultStage(state); },
  internationalActions: (state) => { allianceStage(state); sanctionStage(state); diplomacyStage(state); agreementStage(state); dealStage(state); loanStage(state); },
  aiDecisions: () => {},
  worldSimulation: (state) => { tradeStage(state); countShortage(state, tradeFood(state)); alliancePayoutStage(state); },
  annualResults: (state) => { carryOverStage(state); gdpStage(state); tourismStage(state); servicesStage(state); privateInvestmentStage(state); priceStage(state); happinessStage(state); revoltStage(state); relationsStage(state); independenceStage(state); },
};

/** Checks a stage order: every stage of section 41 exactly once, nothing else. Returns the problems found. */
export function checkStageOrder(order: readonly string[]): string[] {
  const problems: string[] = [];
  const known = stageNames as readonly string[];
  const seen = new Set<string>();
  for (const name of order) {
    if (!known.includes(name)) problems.push(`Unknown stage: ${name}`);
    else if (seen.has(name)) problems.push(`Stage listed twice: ${name}`);
    seen.add(name);
  }
  for (const name of stageNames) if (!seen.has(name)) problems.push(`Stage missing: ${name}`);
  return problems;
}

export interface TurnOptions {
  /** Stage order; default settings.turnStageOrder of the game. */
  order?: readonly string[];
  /** Stage functions; default the stages above. Tests can pass their own. */
  stages?: Record<StageName, Stage>;
}

/**
 * Plays one turn: runs the stages in order, then checks the accounts (checkLedger), the calculation log
 * (checkCalcLog) and the loans (checkLoans, checkDefaults) for the whole turn. Moves and calculations made in the turn carry its number. If the order is
 * wrong or a check finds a problem, it stops with an error and the turn number does not advance. Changes the state
 * in place and returns the stages run, in order.
 */
export function nextTurn(state: GameState, options: TurnOptions = {}): StageName[] {
  const order = options.order ?? state.settings.turnStageOrder;
  const orderProblems = checkStageOrder(order);
  if (orderProblems.length > 0) throw new Error(`Bad stage order: ${orderProblems.join('; ')}`);
  const run = options.stages ?? stages;
  const ledgerBefore = snapshot(state);
  const calcBefore = calcSnapshot(state);
  const ran: StageName[] = [];
  for (const name of order as readonly StageName[]) {
    run[name](state);
    ran.push(name);
  }
  const problems = [...checkLedger(ledgerBefore, state), ...checkCalcLog(calcBefore, state), ...checkLoans(state), ...checkDefaults(state)];
  if (problems.length > 0) throw new Error(`Turn ${state.turn} failed its checks: ${problems.join('; ')}`);
  state.turn += 1;
  return ran;
}
