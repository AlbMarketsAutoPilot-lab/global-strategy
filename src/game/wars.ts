// Wars (Phase 12 step 3, sections 46 and 48; owner, 23 December 2026). In a turn:
// - stage 2, after the split of the defence money: every country at war gets its plan for the year (warOrderStage), and missiles are
//   paid from the defence budget before anything is built;
// - stage 6: wars are declared right after the sanctions (declareStage), the battles are fought after the spies (battleStage), so
//   that a spy sees this year's plan before the battle.
// The sums of a battle are in war-terms.ts. Not in the concept:
// - the order for a plan counts for one year; without one, or with a refused one, the plan is strong defence;
// - across the sea the front stops at the coast for that year. At the coast the side with the stronger fleet lands next, if it has carriers and did not choose
//   a strong defence;
// - one war per country at a time until step 9; no alliance between countries at war; an ally cannot be attacked;
// - only power with soldiers fights, all forces cut alike; what was built this year does not fight;
// - only a bombing campaign hits the economy: every bomber that survives the air defence destroys settings.war.economy.perBomber (its own
//   price) × its air strength of machines, mines and infrastructure, at most `highest` of the enemy's a year;
// - missiles cost settings.war.missiles.price per bomber and year ÷ budget efficiency; too little money = fewer bombers with missiles.
// A war has no fixed end (step 5c; owner, 24 December 2026): it ends by an offer of peace (peace.ts) or when a capital falls; until conquest
// exists (step 6) the side that lost its capital then pays tribute.
// War weariness (settings.war.weariness, wearinessStage): after a battle the side on foreign land, at the border the one that declared the
// war, gets one year more, at most highestYears; the other keeps its years. A country at peace that fought no battle this year loses
// `fade` years. What it costs in happiness: wearyPoints in war-terms.ts.
// Countries without their own orders never declare war, so real games have none until players and the AI exist.
// What a country may not see of the other is never in the "battle" entry, only in the other's own "battleLosses".
import type { GameState, War } from './state.ts';
import { capitalKeys, forceKeys, shipKeys, type CountryState } from './world-turn1.ts';
import { coastKm } from '../maps/coasts.ts';
import { allianceBetween } from './alliance-terms.ts';
import { calculate } from './calclog.ts';
import { levelOf } from './effects.ts';
import { capacityUnitCost, minedKeys } from './extraction.ts';
import { soldiersFor, soldiersOf, totalPower, type Forces } from './force-terms.ts';
import { roundDown, skillKeys, splitAmount, unitOf } from './ledger.ts';
import { makePeace } from './peace.ts';
import { peaceBetween } from './peace-terms.ts';
import { basePrices } from './prices.ts';
import { systemRules } from './systems.ts';
import { areNeighbours, countryOf } from './trade.ts';
import { roundUp } from './use.ts';
import { fight, fleetOf, isDemand, landHolder, morale, offerIn, planEffects, planNumber, planOf, planProblem, warOf, warPlans, type Side, type SideResult, type WarPlan } from './war-terms.ts';

/** Why a country cannot declare war on another now, or ''. */
export function declareRefusal(state: GameState, id: string, target: string): string {
  if (target === id) return 'a country cannot declare war on itself';
  const [me, other] = [countryOf(state, id) as CountryState, countryOf(state, target)];
  if (other === null) return `unknown country: ${String(target)}`;
  const { firstTurn } = state.settings.war;
  if (state.turn < firstTurn) return `no war can be declared before turn ${firstTurn}`;
  if (!areNeighbours(me, other)) return 'only a neighbour can be attacked';
  if (allianceBetween(state, id, target) !== null) return 'they are allies: the alliance must end first';
  if (systemRules(me, state.settings).warNeedsHappiness && !(me.happiness > 0)) return `a democracy needs happiness above 0 to declare war: ${me.happiness}`;
  for (const x of [id, target]) if (warOf(state, x) !== null) return `${x} is already at war`;
  const peace = peaceBetween(state, id, target);
  if (peace !== null) return `there is peace between the two: ${peace.left} more turns${peace.tribute === 1 ? ' of tribute' : ''}`;
  return '';
}

export interface DeclareResult {
  countryId: string;
  target: string;
  /** Why it was refused; empty when the war started. */
  refusal: string;
  calcId: number;
}

/** The country to declare war on, or null; null for all until players and the AI exist. */
export type DeclareOrdersOf = (countryId: string) => string | null;

/** Stage 6, right after the sanctions: new wars, in the order of the countries. One logged "warDeclared" calculation each. */
export function declareStage(state: GameState, ordersOf: DeclareOrdersOf = () => null): DeclareResult[] {
  const out: DeclareResult[] = [];
  for (const c of state.countries) {
    const id = c.data.id;
    const target = ordersOf(id);
    if (target === null) continue;
    const refusal = declareRefusal(state, id, target);
    const inputs = { happiness: c.happiness };
    if (refusal !== '') {
      const e = calculate(state, { rule: 'warDeclared', section: '48', subject: id, inputs, result: { refused: 1 }, note: `refused: war on ${String(target)}: ${refusal}` });
      out.push({ countryId: id, target, refusal, calcId: e.id });
      continue;
    }
    const key = `${id}|${target}`;
    state.wars[key] = { attacker: id, defender: target, sinceTurn: state.turn, status: 0, front: 0, winner: 0, offer: 0 }; // 0 until the calculation starts it
    const e = calculate(state, { rule: 'warDeclared', section: '48', subject: id, inputs, result: { firstBattle: state.turn + 1, refused: 0 },
      note: `${id} declared war on ${target}`, sets: [{ address: `world.wars.${key}`, value: 1 }] });
    out.push({ countryId: id, target, refusal, calcId: e.id });
  }
  return out;
}

/** One country's order for the year. */
export interface WarOrder {
  plan: WarPlan;
  /** Pay missiles for the bombers (Space level 3). */
  missiles?: boolean;
}

export interface WarOrderResult {
  countryId: string;
  order: WarOrder | null;
  /** Why it was refused; empty when done or without an order. */
  refusal: string;
  calcId: number;
}

/** Why an order must be refused, or ''. */
export function warOrderRefusal(state: GameState, c: CountryState, order: WarOrder): string {
  if (warOf(state, c.data.id) === null) return 'the country is not at war';
  if (!(warPlans as readonly string[]).includes(order.plan)) return `unknown war plan: ${String(order.plan)}`;
  if (order.missiles === true) {
    const { spaceLevel } = state.settings.war.missiles;
    if (levelOf(c, 'space') < spaceLevel) return `missiles need Space level ${spaceLevel}`;
    if (c.forces.bombers === 0) return 'missiles need bombers';
  }
  return planProblem(order.plan, c.forces, state.settings);
}

/** Pays missiles for as many bombers as the defence budget covers. One logged "missiles" calculation. */
function payMissiles(state: GameState, c: CountryState): void {
  const { price } = state.settings.war.missiles;
  const unit = unitOf(state, 'money');
  const effective = (n: number): number => roundUp(n * price, unit);
  const paid = (n: number): number => roundUp(effective(n) / c.budgetEfficiency, unit);
  let n = Math.min(c.forces.bombers, roundDown((c.budget.defence * c.budgetEfficiency) / price, 1));
  while (n > 0 && paid(n) > c.budget.defence) n--;
  const lost = paid(n) - effective(n);
  const from = { from: `${c.data.id}.money`, to: 'outside.economy.money', department: 'defence' as const };
  calculate(state, { rule: 'missiles', section: '48', subject: c.data.id, inputs: { bombers: c.forces.bombers, defenceBudget: c.budget.defence, efficiency: c.budgetEfficiency }, result: { bombersWithMissiles: n, lost },
    moves: [...(n > 0 ? [{ ...from, amount: effective(n), reason: 'missiles' }] : []), ...(lost > 0 ? [{ ...from, amount: lost, reason: 'lost to budget efficiency' }] : [])] });
}

/** An order per country, or null. */
export type WarOrdersOf = (countryId: string) => WarOrder | null;

/** Stage 2, last: the plan of every country at war, and its missiles. One logged "warPlan" calculation each; an order of a country at
 *  peace is refused. */
export function warOrderStage(state: GameState, ordersOf: WarOrdersOf = () => null): WarOrderResult[] {
  const out: WarOrderResult[] = [];
  for (const c of state.countries) {
    const id = c.data.id;
    const war = warOf(state, id);
    const order = ordersOf(id);
    if (war === null && order === null) continue;
    const refusal = order === null ? '' : warOrderRefusal(state, c, order);
    const done = order !== null && refusal === '';
    const plan: WarPlan = done ? order.plan : 'strongDefence';
    const e = calculate(state, { rule: 'warPlan', section: '48', subject: id, inputs: { before: c.warPlan }, result: { ...(war === null ? {} : { plan: planNumber(plan) }), refused: refusal === '' ? 0 : 1 },
      note: refusal !== '' ? `refused: ${refusal}` : order === null ? `no order: ${plan}` : plan,
      sets: war === null || c.warPlan === planNumber(plan) ? [] : [{ address: `${id}.warPlan`, value: planNumber(plan) }] });
    out.push({ countryId: id, order, refusal, calcId: e.id });
    if (done && order.missiles === true) payMissiles(state, c);
  }
  return out;
}

/** This turn's log entries that a battle needs, by country. */
interface TurnLog {
  built: Map<string, Forces>;
  missiles: Map<string, number>;
}

function readTurn(state: GameState): TurnLog {
  const out: TurnLog = { built: new Map(), missiles: new Map() };
  const { entries } = state.calcLog;
  for (let i = entries.length - 1; i >= 0 && entries[i].turn === state.turn; i--) {
    const e = entries[i];
    if (e.rule === 'forcesBuilt') out.built.set(e.subject, Object.fromEntries(forceKeys.map((k) => [k, e.result[k] ?? 0])) as Forces);
    else if (e.rule === 'missiles') out.missiles.set(e.subject, e.result.bombersWithMissiles);
  }
  return out;
}

/** The power that fights: without what was built this year, and only as much as there are soldiers for. */
function fighting(c: CountryState, state: GameState, built: Forces | undefined): Forces {
  const out = { ...c.forces };
  if (built !== undefined) for (const k of forceKeys) out[k] -= built[k];
  const need = soldiersFor(out, state.settings);
  const there = soldiersOf(c);
  if (there < need) for (const k of forceKeys) out[k] = Math.floor((out[k] * there) / need);
  return out;
}

const people = (c: CountryState): number => c.people.children + c.people.workingAge + c.people.elderly;

/** One side's losses: units, their soldiers and the people. One logged "battleLosses" calculation. */
function lose(state: GameState, c: CountryState, enemy: string, inputs: Record<string, number>, done: SideResult): void {
  const id = c.data.id;
  const { lost, landed, planes, guns } = done;
  const units = totalPower(lost);
  const there = skillKeys.map((k) => c.jobs[k].military);
  const all = there.reduce((n, x) => n + x, 0);
  const dead = Math.min(all, soldiersFor(lost, state.settings));
  const byLevel = dead > 0 ? splitAmount(dead, there.map((n) => n / all), 1) : [0, 0, 0];
  const result: Record<string, number> = { landed, planes, guns, dead };
  if (done.raiders > 0) result.raiders = done.raiders;
  for (const k of forceKeys) if (lost[k] > 0) result[`${k}Lost`] = lost[k];
  calculate(state, { rule: 'battleLosses', section: '48', subject: id, inputs, result, note: `against ${enemy}`,
    moves: skillKeys.map((k, i) => ({ from: `${id}.workers.${k}.military`, to: 'outside.population.workers', amount: byLevel[i], reason: 'soldiers killed in war' })).filter((m) => m.amount > 0),
    sets: [...forceKeys.filter((k) => lost[k] > 0).map((k) => ({ address: `${id}.forces.${k}`, value: c.forces[k] - lost[k] })),
      ...(units > 0 ? [{ address: `${id}.military`, value: c.military - units }] : []), ...(dead > 0 ? [{ address: `${id}.people.workingAge`, value: c.people.workingAge - dead }] : [])] });
}

/** What the enemy's bombing campaign destroys of a country: the same share of all machines, mines and infrastructure, never more than
 *  settings.war.economy.highest a year. One logged "bombingDamage" calculation, none without raiders. */
function bombEconomy(state: GameState, c: CountryState, enemy: string, raiders: number): void {
  if (raiders === 0) return;
  const { perBomber, highest } = state.settings.war.economy;
  if (!(perBomber >= 0 && highest >= 0 && highest <= 1)) throw new Error('war.economy.perBomber must be 0 or more and war.economy.highest from 0 to 1');
  const id = c.data.id;
  const base = basePrices(state);
  const mines = minedKeys(state.settings).filter((r) => c.extractionCapacity[r] > 0);
  const worth = { capital: capitalKeys.reduce((n, k) => n + c.capital[k], 0), mines: mines.reduce((n, r) => n + c.extractionCapacity[r] * capacityUnitCost(state.settings, r, base), 0), infrastructure: c.infrastructure };
  const total = worth.capital + worth.mines + worth.infrastructure;
  if (total === 0) return;
  const share = Math.min(highest, (raiders * perBomber) / total);
  const hit = [...capitalKeys.map((k) => [`${id}.capital.${k}`, c.capital[k]] as const), ...mines.map((r) => [`${id}.extractionCapacity.${r}`, c.extractionCapacity[r]] as const), [`${id}.infrastructure`, c.infrastructure] as const];
  const sets = hit.map(([address, now]) => ({ address, value: now - Math.round(now * share), now })).filter((x) => x.value !== x.now);
  calculate(state, { rule: 'bombingDamage', section: '48', subject: id, inputs: { ...worth, highest }, result: { share, destroyed: share * total }, note: `by ${enemy}`, sets: sets.map(({ address, value }) => ({ address, value })) });
}

/** The battle of one war. Two "battleLosses" calculations, one per side with its own numbers, and one public "battle". */
function battle(state: GameState, war: War, log: TurnLog): void {
  const s = state.settings;
  const [a, d] = [countryOf(state, war.attacker) as CountryState, countryOf(state, war.defender) as CountryState];
  const km = coastKm(war.attacker, war.defender);
  const bySea = !a.landNeighbours.some((n) => n.id === war.defender);
  const plans = [planOf(a.warPlan) ?? 'strongDefence', planOf(d.warPlan) ?? 'strongDefence'] as const;
  const effect = planEffects(plans[0], plans[1], s);
  // Who fights abroad: whoever holds land of the other. At the border the one who declared the war; at the coast the one with the
  // stronger fleet, if it has carriers and did not choose a strong defence.
  let abroad = war.front >= 0 ? 0 : 1;
  if (bySea && war.front === 0) {
    const ships = [a, d].map((c) => fighting(c, state, log.built.get(c.data.id)));
    const fleet = [a, d].map((c, i) => fleetOf(ships[i], s) * (1 + s.war.perLevel * levelOf(c, 'sea')) * morale(c, war.winner === i + 1, s) * effect[i]);
    abroad = plans[1] !== 'strongDefence' && ships[1].carriers > 0 && (fleet[1] > fleet[0] || plans[0] === 'strongDefence') ? 1 : 0;
  }
  const sides = [a, d].map((c, i): { side: Side; inputs: Record<string, number> } => {
    const units = fighting(c, state, log.built.get(c.data.id));
    const spirit = morale(c, war.winner === i + 1, s);
    const home: number = i === abroad ? 1 : s.war.homeBonus;
    const common = spirit * effect[i] * home;
    const strength = { ground: (1 + s.war.perLevel * levelOf(c, 'land')) * common, air: (1 + s.war.perLevel * levelOf(c, 'air') + s.war.perSemiconductorsLevel * levelOf(c, 'semiconductors')) * common, sea: (1 + s.war.perLevel * levelOf(c, 'sea')) * common };
    const missiles = units.bombers > 0 ? Math.min(1, (log.missiles.get(c.data.id) ?? 0) / units.bombers) : 0;
    const inputs: Record<string, number> = { morale: spirit, planEffect: effect[i], homeBonus: home, groundStrength: strength.ground, airStrength: strength.air, seaStrength: strength.sea, soldiers: soldiersOf(c), missiles };
    for (const k of forceKeys) if (units[k] > 0 && (bySea || !(shipKeys as readonly string[]).includes(k))) inputs[k] = units[k]; // ships do nothing in a war on land
    return { side: { units, strength, plan: plans[i], missiles }, inputs };
  });
  const per: number = s.war.peoplePerGround;
  const done = fight(sides[0].side, sides[1].side, war.front, !bySea ? null : { abroad: abroad === 0 ? 'attacker' : 'defender', km }, { attacker: people(a) / per, defender: people(d) / per }, s);
  const before = { front: war.front, people: [people(a), people(d)] };
  lose(state, a, war.defender, sides[0].inputs, done.attacker);
  lose(state, d, war.attacker, sides[1].inputs, done.defender);
  bombEconomy(state, d, war.attacker, done.attacker.raiders);
  bombEconomy(state, a, war.defender, done.defender.raiders);
  const address = `world.wars.${war.attacker}|${war.defender}`;
  const capital = Math.abs(done.front) === 1;
  calculate(state, { rule: 'battle', section: '48', subject: 'world', inputs: { frontBefore: before.front, bySea: bySea ? 1 : 0, ...(bySea ? { coastKm: km, abroad: abroad + 1 } : {}), attackerPlan: planNumber(plans[0]), defenderPlan: planNumber(plans[1]), attackerPeople: before.people[0], defenderPeople: before.people[1] },
    result: { attackerShare: done.share, winner: done.winner, front: done.front, capitalLost: capital ? 1 : 0 },
    note: `${war.attacker} and ${war.defender}${capital ? `: the capital of ${done.front > 0 ? war.defender : war.attacker} is lost` : ''}`,
    sets: [...(done.front !== war.front ? [{ address: `${address}.front`, value: done.front }] : []), ...(done.winner !== war.winner ? [{ address: `${address}.winner`, value: done.winner }] : [])] });
}

/** After a battle: an offer that no longer fits the front ends, because the front crossed the border or the side that asks for tribute holds
 *  no land any more (or the one that offers it now does). One logged "peaceLapse" calculation. */
function lapse(state: GameState, w: War, frontBefore: number): void {
  const offer = offerIn(w);
  if (offer === null) return;
  const fits = offer.payer === null || isDemand(offer) === (landHolder(w) === offer.by);
  if (fits && frontBefore * w.front >= 0) return;
  calculate(state, { rule: 'peaceLapse', section: '48', subject: offer.by, inputs: { offer: w.offer }, result: { lapsed: 1 }, note: `the offer of peace to ${offer.to} no longer fits the front`,
    sets: [{ address: `world.wars.${w.attacker}|${w.defender}.offer`, value: 0 }] });
}

/** The years of war weariness after this year's battles. `fought` and `tired`: who was in a battle, and who of them stood on foreign land.
 *  One logged "warWeariness" calculation per country whose years change. */
function wearinessStage(state: GameState, fought: ReadonlySet<string>, tired: ReadonlySet<string>): void {
  const { slowYears, slowPoints, steepPoints, highestYears, fade } = state.settings.war.weariness;
  for (const [k, v] of Object.entries({ slowYears, slowPoints, steepPoints, highestYears, fade })) if (!(Number.isFinite(v) && v >= 0)) throw new Error(`war.weariness.${k} must be 0 or more: ${v}`);
  for (const c of state.countries) {
    const id = c.data.id;
    const years = tired.has(id) ? Math.min(highestYears, c.warYears + 1) : fought.has(id) || warOf(state, id) !== null ? c.warYears : Math.max(0, c.warYears - fade);
    if (years === c.warYears) continue;
    calculate(state, { rule: 'warWeariness', section: '48', subject: id, inputs: { before: c.warYears }, result: { years }, note: years > c.warYears ? 'a year of war on foreign land' : 'a year of peace',
      sets: [{ address: `${id}.warYears`, value: years }] });
  }
}

/** Stage 6, after the spies: one battle in every war that was declared before this turn; a fallen capital ends the war. Then the war
 *  weariness of every country. */
export function battleStage(state: GameState): void {
  const wars = Object.values(state.wars).filter((w) => w.sinceTurn < state.turn);
  const fought = new Set<string>();
  const tired = new Set<string>();
  const log = wars.length > 0 ? readTurn(state) : null;
  for (const w of wars) {
    const before = w.front;
    battle(state, w, log as TurnLog);
    fought.add(w.attacker).add(w.defender);
    tired.add(landHolder(w) ?? w.attacker);
    if (Math.abs(w.front) === 1) {
      const loser = w.front > 0 ? w.defender : w.attacker;
      makePeace(state, w, loser, 'world', `the capital of ${loser} has fallen`);
    } else lapse(state, w, before);
  }
  wearinessStage(state, fought, tired);
}
