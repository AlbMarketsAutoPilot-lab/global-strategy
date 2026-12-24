// Wars (Phase 12 step 3, sections 46 and 48; owner, 23 December 2026). In a turn:
// - stage 2, after the split of the defence money: every country at war gets its plan for the year (warOrderStage), and missiles are
//   paid from the defence budget before anything is built;
// - stage 6: wars are declared right after the sanctions (declareStage), the battles are fought after the spies (battleStage), so
//   that a spy sees this year's plan before the battle.
// The sums of a battle are in war-terms.ts. Not in the concept:
// - the order for a plan counts for one year; without one, or with a refused one, the plan is strong defence;
// - the order also says which share of each force attacks (step 5d; owner, 24 December 2026), all without it. At the border and the coast a
//   strong defence stays at home. The attackers fight alone and need supplies (supplies.ts); on own land everything fights. If both stay at
//   home there is no battle, but the one that declared the war still gets a year of weariness;
// - across the sea the front stops at the coast for that year. At the coast the side with the stronger fleet lands next, if it has carriers and did not choose
//   a strong defence;
// - one war per country at a time until step 9; no alliance between countries at war; an ally cannot be attacked;
// - only power with soldiers fights, all forces cut alike; what was built this year does not fight;
// - only a bombing campaign hits the economy: every bomber that survives the air defence destroys settings.war.economy.perBomber (its own
//   price) × its air strength of machines, mines and infrastructure, at most `highest` of the enemy's a year;
// - missiles cost settings.war.missiles.price per bomber and year ÷ budget efficiency; too little money = fewer bombers with missiles.
// A war has no fixed end (step 5c; owner, 24 December 2026): it ends by an offer of peace (peace.ts), when a capital falls, or
// when an army gives up (giveUp, step 5d); until conquest exists (step 6) the side that lost its capital then pays tribute.
// War weariness (settings.war.weariness, wearinessStage): after a battle the side on foreign land, at the border the one that declared the
// war, gets one year more, at most highestYears; the other keeps its years. A country at peace that fought no battle this year loses
// `fade` years. What it costs in happiness: wearyPoints in war-terms.ts.
// Countries without their own orders never declare war, so real games have none until players and the AI exist.
// What a country may not see of the other is never in the "battle" entry, only in the other's own "battleLosses".
import { coastBetween } from './conquest-terms.ts';
import type { GameState, War } from './state.ts';
import { capitalKeys, forceKeys, shipKeys, type CountryState, type ForceKey } from './world-turn1.ts';
import { allianceBetween } from './alliance-terms.ts';
import { calculate } from './calclog.ts';
import { bombsFall, type BombSide } from './bombs.ts';
import { levelOf } from './effects.ts';
import { capacityUnitCost, minedKeys } from './extraction.ts';
import { satelliteBoost, spaceFight } from './satellite-terms.ts';
import { soldiersFor, soldiersOf, totalPower, type Forces } from './force-terms.ts';
import { roundDown, skillKeys, splitAmount, unitOf } from './ledger.ts';
import { makePeace } from './peace.ts';
import { peaceBetween } from './peace-terms.ts';
import { basePrices } from './prices.ts';
import { systemRules } from './systems.ts';
import { areNeighbours, countryOf } from './trade.ts';
import { roundUp } from './use.ts';
import { attackers, bySea, fight, fleetOf, landHolder, moraleOf, moraleParts, planEffects, planNumber, planOf, planProblem, ready, strengthsOf, warOf, warPlans, whoComes, willOf, type MoraleParts, type Side, type SideResult, type WarPlan } from './war-terms.ts';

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
  if (willOf(moraleParts(me, false, state.settings)) < state.settings.war.morale.givesUpBelow) return 'the army is exhausted by war';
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
  /** The share of a force that goes on the attack, 0 to 1; the rest stays at home. A force that is not named attacks in full. */
  attack?: Partial<Record<ForceKey, number>>;
  /** Satellites that attack those of the enemy this year; missing = none. */
  spaceAttack?: number;
  /** Atomic bombs to use on the enemy this year (bombs.ts, step 8); missing = none. */
  bombs?: number;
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
  for (const [k, v] of Object.entries(order.attack ?? {})) {
    if (!(forceKeys as readonly string[]).includes(k)) return `unknown force: ${k}`;
    if (!(Number.isFinite(v) && v >= 0 && v <= 1)) return `the share of ${k} that attacks must be from 0 to 1: ${v}`;
  }
  const n = order.spaceAttack ?? 0;
  if (!(Number.isSafeInteger(n) && n >= 0)) return `the number of satellites that attack must be a whole number, 0 or more: ${n}`;
  if (n > c.milSatellites) return `only ${c.milSatellites} satellites are there to attack`;
  const bombs = order.bombs ?? 0;
  if (!(Number.isSafeInteger(bombs) && bombs >= 0)) return `the number of atomic bombs must be a whole number, 0 or more: ${bombs}`;
  if (bombs > c.atomicBombs) return `only ${c.atomicBombs} atomic bombs are there`;
  if (bombs > c.forces.bombers) return `only ${c.forces.bombers} bombers are there to carry the atomic bombs`;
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
    const shares: Record<string, number> = {}; // read by attackShares in war-terms.ts
    if (done) for (const k of forceKeys) if ((order.attack?.[k] ?? 1) < 1) shares[`attack.${k}`] = order.attack?.[k] as number;
    if (done && (order.spaceAttack ?? 0) > 0) shares.spaceAttack = order.spaceAttack as number;
    if (done && (order.bombs ?? 0) > 0) shares.bombs = order.bombs as number;
    const e = calculate(state, { rule: 'warPlan', section: '48', subject: id, inputs: { before: c.warPlan }, result: { ...(war === null ? {} : { plan: planNumber(plan) }), ...shares, refused: refusal === '' ? 0 : 1 },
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
  /** The share of its supplies an attacking army has (supplies.ts). */
  supply: Map<string, number>;
  /** Satellites built this year, which do not work yet, and those ordered to attack. */
  newSatellites: Map<string, number>;
  spaceAttack: Map<string, number>;
  /** Atomic bombs built this year, which cannot start yet, and those ordered to start. */
  newBombs: Map<string, number>;
  bombs: Map<string, number>;
}

function readTurn(state: GameState): TurnLog {
  const out: TurnLog = { built: new Map(), missiles: new Map(), supply: new Map(), newSatellites: new Map(), spaceAttack: new Map(), newBombs: new Map(), bombs: new Map() };
  const { entries } = state.calcLog;
  for (let i = entries.length - 1; i >= 0 && entries[i].turn === state.turn; i--) {
    const e = entries[i];
    if (e.rule === 'forcesBuilt') out.built.set(e.subject, Object.fromEntries(forceKeys.map((k) => [k, e.result[k] ?? 0])) as Forces);
    else if (e.rule === 'missiles') out.missiles.set(e.subject, e.result.bombersWithMissiles);
    else if (e.rule === 'satellitesBuilt') out.newSatellites.set(e.subject, e.result.built);
    else if (e.rule === 'atomicBombsBuilt') out.newBombs.set(e.subject, e.result.built);
    else if (e.rule === 'warPlan') {
      out.spaceAttack.set(e.subject, e.result.spaceAttack ?? 0);
      out.bombs.set(e.subject, e.result.bombs ?? 0);
    }
    else if (e.rule === 'warSupplies') out.supply.set(e.subject, e.result.supply);
  }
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

/** The satellites of a country that work this year. */
const working = (c: CountryState, log: TurnLog): number => Math.max(0, c.milSatellites - (log.newSatellites.get(c.data.id) ?? 0));

/** Before the battle, also when both armies stay at home: the satellites that were ordered to attack. One logged "spaceBattle" calculation per
 *  side, with only its own numbers and what it destroyed; none when nothing is lost. */
function spaceBattle(state: GameState, war: War, log: TurnLog): void {
  const both = [war.attacker, war.defender].map((id) => countryOf(state, id) as CountryState);
  const sides = both.map((c) => ({ satellites: working(c, log), attack: log.spaceAttack.get(c.data.id) ?? 0, level: levelOf(c, 'space') }));
  const done = spaceFight(sides[0], sides[1]);
  for (const [i, c] of both.entries()) {
    const { used, lost, destroyed } = done[i];
    if (used + lost + destroyed === 0) continue;
    calculate(state, { rule: 'spaceBattle', section: '48', subject: c.data.id, inputs: { ...sides[i] }, result: { used, lost, destroyed }, note: `against ${both[1 - i].data.id}`,
      sets: used + lost > 0 ? [{ address: `${c.data.id}.milSatellites`, value: c.milSatellites - used - lost }] : [] });
  }
}

/** Right after the battle in space, also when both armies stay at home: the atomic bombs of both sides, at the same time (bombs.ts). */
function dropBombs(state: GameState, war: War, log: TurnLog): void {
  const sides = [war.attacker, war.defender].map((id): BombSide => {
    const c = countryOf(state, id) as CountryState;
    return { c, units: ready(state, c, log.built.get(id) ?? {}), order: log.bombs.get(id) ?? 0, built: log.newBombs.get(id) ?? 0, satellites: working(c, log) };
  });
  bombsFall(state, sides);
}

/** The parts of a country's morale now; `abroad` = it is on the attack, so missing supplies count. */
const spiritOf = (state: GameState, c: CountryState, war: War, abroad: boolean, log: TurnLog): MoraleParts =>
  moraleParts(c, war.winner === (war.attacker === c.data.id ? 1 : 2), state.settings, abroad ? log.supply.get(c.data.id) ?? 1 : 1);

/** Who attacks this year (whoComes in war-terms.ts). */
const whoAttacks = (state: GameState, war: War, sent: (Forces | null)[], sea: boolean, effect: readonly number[], log: TurnLog): 0 | 1 | null => whoComes(war.front, sent, sea, () => {
  const s = state.settings;
  return [war.attacker, war.defender].map((id, i) => {
    const c = countryOf(state, id) as CountryState;
    return fleetOf(sent[i] as Forces, s) * (1 + s.war.perLevel * levelOf(c, 'sea')) * moraleOf(spiritOf(state, c, war, true, log), s) * effect[i] * satelliteBoost(working(c, log), s);
  });
});

/** The battle of one war. Two "battleLosses" calculations, one per side with its own numbers, and one public "battle"; or one "quietYear".
 *  Returns the country that attacked, or null. */
function battle(state: GameState, war: War, log: TurnLog): string | null {
  const s = state.settings;
  const [a, d] = [countryOf(state, war.attacker) as CountryState, countryOf(state, war.defender) as CountryState];
  const km = coastBetween(state, war.attacker, war.defender);
  const sea = bySea(a, war.defender);
  const plans = [planOf(a.warPlan) ?? 'strongDefence', planOf(d.warPlan) ?? 'strongDefence'] as const;
  const effect = planEffects(plans[0], plans[1], s);
  const units = [a, d].map((c) => ready(state, c, log.built.get(c.data.id) ?? {}));
  const sent = [a, d].map((c, i) => attackers(state, c, units[i]));
  const abroad = whoAttacks(state, war, sent, sea, effect, log);
  if (abroad === null) {
    calculate(state, { rule: 'quietYear', section: '48', subject: 'world', inputs: {}, result: { winner: 0 }, note: `${war.attacker} and ${war.defender}: both armies stayed at home`,
      sets: war.winner === 0 ? [] : [{ address: `world.wars.${war.attacker}|${war.defender}.winner`, value: 0 }] });
    return null;
  }
  const sides = [a, d].map((c, i): { side: Side; inputs: Record<string, number> } => {
    const attacks = i === abroad;
    const there = attacks ? sent[i] as Forces : units[i];
    const parts = spiritOf(state, c, war, attacks, log);
    const spirit = moraleOf(parts, s);
    const home: number = attacks ? 1 : s.war.homeBonus;
    const boost = satelliteBoost(working(c, log), s);
    const common = spirit * effect[i] * home * boost;
    const strength = strengthsOf((k) => levelOf(c, k), common, s);
    const missiles = there.bombers > 0 ? Math.min(1, (log.missiles.get(c.data.id) ?? 0) / there.bombers) : 0;
    const inputs: Record<string, number> = { attacks: attacks ? 1 : 0, morale: spirit, moraleScience: parts.science, moraleHappiness: parts.happiness, moraleVictory: parts.victory, moraleWeariness: parts.weariness, moraleSupplies: parts.supplies,
      planEffect: effect[i], homeBonus: home, groundStrength: strength.ground, airStrength: strength.air, seaStrength: strength.sea, soldiers: soldiersOf(c), missiles, ...(boost > 1 ? { satelliteBoost: boost } : {}) };
    for (const k of forceKeys) if (there[k] > 0 && (sea || !(shipKeys as readonly string[]).includes(k))) inputs[k] = there[k]; // ships do nothing in a war on land
    // The home side crosses the border after a victory only with those it ordered to attack.
    return { side: { units: there, strength, plan: plans[i], missiles, mayCross: sent[i]?.ground ?? 0, atHome: units[i].ground - there.ground }, inputs };
  });
  const per: number = s.war.peoplePerGround;
  const done = fight(sides[0].side, sides[1].side, war.front, !sea ? null : { abroad: abroad === 0 ? 'attacker' : 'defender', km }, { attacker: people(a) / per, defender: people(d) / per }, s);
  const before = { front: war.front, people: [people(a), people(d)] };
  lose(state, a, war.defender, sides[0].inputs, done.attacker);
  lose(state, d, war.attacker, sides[1].inputs, done.defender);
  bombEconomy(state, d, war.attacker, done.attacker.raiders);
  bombEconomy(state, a, war.defender, done.defender.raiders);
  const address = `world.wars.${war.attacker}|${war.defender}`;
  const capital = Math.abs(done.front) === 1;
  calculate(state, { rule: 'battle', section: '48', subject: 'world', inputs: { frontBefore: before.front, bySea: sea ? 1 : 0, ...(sea ? { coastKm: km, abroad: abroad + 1 } : {}), attackerPlan: planNumber(plans[0]), defenderPlan: planNumber(plans[1]), attackerPeople: before.people[0], defenderPeople: before.people[1] },
    result: { attackerShare: done.share, winner: done.winner, front: done.front, capitalLost: capital ? 1 : 0 },
    note: `${war.attacker} and ${war.defender}${capital ? `: the capital of ${done.front > 0 ? war.defender : war.attacker} is lost` : ''}`,
    sets: [...(done.front !== war.front ? [{ address: `${address}.front`, value: done.front }] : []), ...(done.winner !== war.winner ? [{ address: `${address}.winner`, value: done.winner }] : [])] });
  return abroad === 0 ? war.attacker : war.defender;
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

/** Ends a war when an army gives up: its morale without science is below settings.war.morale.givesUpBelow after the battle. If both would,
 *  the one with the lower will does, the attacking one if they are equal. On foreign land it goes home and nobody pays; else its country
 *  pays tribute. One logged "armyGivesUp" calculation. */
function giveUp(state: GameState, w: War, attacked: string | null, log: TurnLog): void {
  const holder = landHolder(w);
  const will = [w.attacker, w.defender].map((id) => {
    const c = countryOf(state, id) as CountryState;
    return { id, parts: spiritOf(state, c, w, attacked === id, log) };
  });
  const limit: number = state.settings.war.morale.givesUpBelow;
  if (holder === w.defender) will.reverse();
  const [first, second] = will;
  const who = willOf(second.parts) < willOf(first.parts) ? second : first;
  if (willOf(who.parts) >= limit) return;
  const { science: _, ...parts } = who.parts;
  calculate(state, { rule: 'armyGivesUp', section: '48', subject: who.id, inputs: { ...parts, limit }, result: { will: willOf(who.parts) }, note: `the army of ${who.id} gives up` });
  makePeace(state, w, holder === who.id ? null : who.id, 'world', `the army of ${who.id} has given up`);
}

/** Stage 6, after the spies: one battle in every war that was declared before this turn; when a capital falls the war is over for the armies, and
 *  the country is conquered at the end of the turn (conquest.ts). Then the war
 *  weariness of every country. */
export function battleStage(state: GameState): void {
  const wars = Object.values(state.wars).filter((w) => w.sinceTurn < state.turn && Math.abs(w.front) < 1);
  const fought = new Set<string>();
  const tired = new Set<string>();
  const attacked = new Map<War, string | null>();
  const log = wars.length > 0 ? readTurn(state) : null;
  for (const w of wars) {
    spaceBattle(state, w, log as TurnLog);
    dropBombs(state, w, log as TurnLog);
    attacked.set(w, battle(state, w, log as TurnLog));
    fought.add(w.attacker).add(w.defender);
    tired.add(landHolder(w) ?? w.attacker);
  }
  wearinessStage(state, fought, tired);
  if (log !== null) for (const w of wars) if (Math.abs(w.front) < 1) giveUp(state, w, attacked.get(w) ?? null, log);
}
