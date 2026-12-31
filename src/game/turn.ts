// The turn engine (Phase 2 step 5, section 41): one turn is one year. nextTurn runs the 9 stages in the order set by
// settings.turnStageOrder (OPEN), checks that every change is recorded and explained, then moves to the next turn.
// Stage 2 takes inflation off the reserve (Phase 6 step 5b), carries out orders for the system of government and the tax rate (step 6; none until players and the AI exist), takes the taxes (Phase 5 step 6), pays instalments, early repayments and new loans (Phase 10 step 1) and splits the money between the departments (Phase 6 step 3) and the science points between the sub-branches (Phase 7 step 1; no share orders until players and the AI exist; the same for the countries diplomacy goes to, Phase 8 step 1, and for the spying money, Phase 11 step 1). Stage 3 runs graduation, the payment of student places, workforce allocation, enrolment, the default enrolment and the default scientists (Phase 3 steps 4 and 5, Phase 6 step 4, Phase 7 step 2; no orders until players and the AI exist). Stage 4 runs extraction and production together (Phase 4 step 2, Phase 5 step 3), the meal at home (Phase 5 step 4), the scientists' pay and research (Phase 7 steps 2 and 3; none in a world without mines), capital wear and public investment (Phase 5 step 7), then births, deaths, ageing (Phase 3 step 1), migration (step 3) and workforce (step 2). Stage 6 starts and ends sanctions (Phase 8 step 5; no orders until players and the AI exist), pays diplomacy (step 1), starts, renews and ends alliances (Phase 9 step 1; no proposals until players and the AI exist), pays counter-spying and spies and decides which spies succeed (Phase 11 steps 1 and 2) and what they do (step 4; no orders until players and the AI exist), starts and ends trade agreements (Phase 8 step 4; no proposals until players and the AI exist) and takes offers of deals and their answers (step 3) and of loans (Phase 10 step 1; no offers until players and the AI exist). Stage 8 runs trade (Phase 4 step 6; the science departments buy their metals first, Phase 7 step 3, and agreed deals are delivered before the world market, Phase 8 step 3; no other orders until players and the AI exist), then food imports and the food shortage, which acts on births and deaths next turn (Phase 5 step 4). Stage 9 starts with the stocks left at the end of the turn (Phase 4 step 4), then counts GDP (Phase 5 step 5), then tourist fees (Phase 5 step 8), infrastructure and services (Phase 6 step 5) and private investment (step 7), then next turn's world prices (step 5) and ends with happiness (Phase 6 step 7) and the start and end of revolts (step 8), which act next turn on births, migration and output, and with the relations between countries (Phase 8 step 2), which drop for caught spies; the other stages are empty until later phases fill them in.
// Phase 12 step 1 (forces.ts): stage 2 also pays the upkeep of the forces after the loans and takes orders for the split of the defence money, stage 3 places soldiers, stage 4 builds new power after research has its metals, stage 8 buys its materials; none without a defence share.
// Phase 12 step 3 (wars.ts): stage 2 ends with the war plans and missiles, stage 6 declares wars after the sanctions and fights the battles after the spies; none without orders.
// Phase 12 step 4 (peace.ts): stage 2 pays tributes between the loans and the upkeep, stage 6 takes offers of peace and their answers between the sanctions and new wars; none without wars.
// Phase 12 step 10 (vassals.ts): stage 2 pays the fees of vassals after the tributes, stage 6 starts and ends vassalages between diplomacy and the alliances; none without orders.
// Phase 12 step 5d (supplies.ts): stage 4 takes the oil of an attack after the new forces and adds its food to what the people eat, stage 8 buys the oil for the next year after the materials of the forces; none without wars.
// Phase 12 step 5e-2 (sharing.ts): stage 6 pays for, answers and ends shared satellites between the alliances and the spies, and counts the satellites again after the battles; none without satellites.
// Phase 12 step 5e-3 (civil-satellites.ts): stage 2 pays for and counts the civil satellites that help this year, right after the departments; the rest as for the military ones.
// Phase 12 step 8 (bombs.ts): stage 1 works out what atomic bombs leave of the harvests, stage 2 takes the number of bombs wanted and the order for retaliation, stage 6 drops the bombs between the battle in space and the normal one; none without orders.
// Phase 12 step 5e-4: stage 1 works out the quality of life of the year (quality.ts), stage 2 takes orders for the borders after the systems (borders.ts); none until players and the AI exist.
// Phase 12 steps 6 and 7 (conquest.ts): stage 9 ends with the countries absorbed after missed instalments, then the conquests by war of the year; none without loans and wars.
// Phase 12 step 12 (uprisings.ts): stage 2 ends with the split of the ground forces over the uprisings, stage 6 fights them right after the wars, stage 9 frees or calms regions and starts new uprisings before the conquests; none without conquered countries.
import type { GameState } from './state.ts';
import { checkLedger, snapshot } from './ledger.ts';
import { calcSnapshot, checkCalcLog } from './calclog.ts';
import { happinessStage } from './happiness.ts';
import { borderStage } from './borders.ts';
import { inflationStage, taxStage } from './budget.ts';
import { carryOverStage } from './carryover.ts';
import { countShortage } from './food.ts';
import { feeStage, vassalStage } from './vassals.ts';
import { tradeFood } from './foodmarket.ts';
import { departmentStage } from './departments.ts';
import { agreementStage } from './agreements.ts';
import { allianceStage } from './alliances.ts';
import { dealStage } from './deals.ts';
import { diplomacyShareStage, diplomacyStage } from './diplomacy.ts';
import { checkLoans, loanPaymentStage, loanStage } from './loans.ts';
import { economyStage } from './production.ts';
import { privateInvestmentStage, publicInvestmentStage } from './investment.ts';
import { forceShareStage, upkeepStage } from './forces.ts';
import { satelliteStage, satelliteUpkeepStage } from './satellites.ts';
import { peaceStage, tributeStage } from './peace.ts';
import { gdpStage } from './gdp.ts';
import { lastTurnInputs, populationStage } from './population.ts';
import { qualityStage } from './quality.ts';
import { harvestStage, retaliationStage } from './bombs.ts';
import { priceStage } from './prices.ts';
import { relationsStage } from './relations.ts';
import { revoltStage } from './revolts.ts';
import { sanctionStage } from './sanctions.ts';
import { scienceShareStage, scienceStage } from './science.ts';
import { servicesStage } from './services.ts';
import { sharesLeft, sharingStage } from './sharing.ts';
import { civilSatelliteStage } from './civil-satellites.ts';
import { spyingShareStage, spyingStage } from './spying.ts';
import { spyActionStage } from './spy-actions.ts';
import { systemStage } from './systems.ts';
import { tourismStage } from './tourism.ts';
import { tradeStage } from './trade.ts';
import { questionStage } from './war-questions.ts';
import { battleStage, declareStage, warOrderStage } from './wars.ts';
import { conquestStage } from './conquest.ts';
import { garrisons, uprisingBattleStage, uprisingOrderStage, uprisingStage } from './uprisings.ts';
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

/** The stages as they stand now. Stage 1 counts the people for the quality of life (section 8). Stage 2 takes inflation off the reserve, changes systems and tax rates, takes the taxes and sets the department budgets (sections 9, 11, 12), stage 3 runs workforce allocation, stage 4 runs extraction and production (sections 6, 7, 53), then population and workforce (section 8), stage 6 sanctions (section 17), diplomacy (section 49), alliances (section 21), spying money (section 49), trade agreements and offers of deals (section 17) and of loans (section 30), stage 8 trade and food (sections 6, 17, 53), stage 9 the stocks left over (section 17), GDP, tourist money, services and private investment (sections 6, 11), then next turn's prices (section 53) happiness and revolts (section 13) and relations (section 49); the others are empty until later phases. */
export const stages: Record<StageName, Stage> = {
  nationalReport: (state) => { qualityStage(state); harvestStage(state); },
  taxesAndBudget: (state) => { inflationStage(state); systemStage(state); borderStage(state); taxStage(state); loanPaymentStage(state); tributeStage(state); feeStage(state); upkeepStage(state); satelliteUpkeepStage(state); departmentStage(state); civilSatelliteStage(state); scienceShareStage(state); diplomacyShareStage(state); spyingShareStage(state); forceShareStage(state); satelliteStage(state); satelliteStage(state, undefined, 'civil'); satelliteStage(state, undefined, 'atomic'); retaliationStage(state); warOrderStage(state); uprisingOrderStage(state); },
  workforce: (state) => { workforceStage(state); },
  nationalDevelopment: (state) => { economyStage(state); scienceStage(state); publicInvestmentStage(state); populationStage(state, lastTurnInputs(state)); },
  loanPayments: () => {},
  internationalActions: (state) => { sanctionStage(state); peaceStage(state); questionStage(state); declareStage(state); diplomacyStage(state); vassalStage(state); allianceStage(state); sharingStage(state); sharingStage(state, undefined, 'civil'); spyingStage(state); spyActionStage(state); const troops = garrisons(state); battleStage(state); uprisingBattleStage(state, troops); sharesLeft(state); agreementStage(state); dealStage(state); loanStage(state); },
  aiDecisions: () => {},
  worldSimulation: (state) => { tradeStage(state); countShortage(state, tradeFood(state)); },
  annualResults: (state) => { carryOverStage(state); gdpStage(state); tourismStage(state); servicesStage(state); privateInvestmentStage(state); priceStage(state); happinessStage(state); revoltStage(state); relationsStage(state); uprisingStage(state); conquestStage(state); },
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
 * (checkCalcLog) and the loans (checkLoans) for the whole turn. Moves and calculations made in the turn carry its number. If the order is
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
  const problems = [...checkLedger(ledgerBefore, state), ...checkCalcLog(calcBefore, state), ...checkLoans(state)];
  if (problems.length > 0) throw new Error(`Turn ${state.turn} failed its checks: ${problems.join('; ')}`);
  state.turn += 1;
  return ran;
}
