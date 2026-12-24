// Atomic bombs (Phase 12 step 8, sections 47 to 49; owner, 24 December 2026): a rare and expensive deterrent. They are ordered, built and kept like
// satellites (satellites.ts, kind 'atomic'); the sums are in bomb-terms.ts.
// - Stage 1: what the bombs of the last years leave of the harvests of the whole world (harvestStage).
// - Stage 2: the standing order for retaliation (retaliationStage), and the bombs to use this year with the war order (wars.ts).
// - Stage 6, in every war with a battle this year, after the battle in space and before the normal one: the bombs of both sides fall at the
//   same time (bombsFall). Then the armies fight with what is left; if a capital falls, the winner inherits the ruins.
// Not in the concept:
// - bombs only fall on the enemy of a war, from its first year of battle on, also when both armies stay at home, and at any distance;
// - bombs built this year cannot start yet; each one needs a bomber that can fight, and is used up;
// - retaliation: "send up to N bombs". It starts when the enemy sends bombs this year, even if none arrives. A country that also strikes by
//   order sends the larger number;
// - the bomber is lost with a bomb that air defence shoots down. Nothing changes the air defence but science and the bonus at home;
// - all bombs at once: both sides count what was there before the first one fell.
import type { Bombing, GameState } from './state.ts';
import type { CountryState } from './world-turn1.ts';
import type { Settings } from './settings.ts';
import { endAlliancesOf } from './alliances.ts';
import { leftAfter, strike, usableBombs, worldBombs, worldHarvest } from './bomb-terms.ts';
import { calculate } from './calclog.ts';
import { yearGroupSets } from './education.ts';
import { levelOf } from './effects.ts';
import { capacityUnitCost, minedKeys } from './extraction.ts';
import { soldiersFor, totalPower, type Forces } from './force-terms.ts';
import { placeKeys, skillKeys, splitAmount } from './ledger.ts';
import { basePrices } from './prices.ts';
import { lastStand, strengthsOf } from './war-terms.ts';
import { capitalKeys, forceKeys } from './world-turn1.ts';

/** Stage 1: one logged "harvest" calculation per country whose factor changes. */
export function harvestStage(state: GameState): void {
  const factor = worldHarvest(state);
  for (const c of state.countries) {
    if (factor === c.harvest) continue;
    const counted = [...worldBombs(state).values()].reduce((n, x) => n + x, 0);
    calculate(state, { rule: 'harvest', section: '48', subject: c.data.id, inputs: { bombsThatCount: counted, before: c.harvest }, result: { factor }, note: 'atomic bombs in the world',
      sets: [{ address: `${c.data.id}.harvest`, value: factor }] });
  }
}

export interface RetaliationResult { countryId: string; bombs: number; refusal: string; calcId: number }
/** Bombs that answer a strike from now on, or null = no new order. */
export type RetaliationOrdersOf = (countryId: string) => number | null;

/** Stage 2: new standing orders. They may name more bombs than there are. One logged "retaliation" calculation each. */
export function retaliationStage(state: GameState, ordersOf: RetaliationOrdersOf = () => null): RetaliationResult[] {
  const out: RetaliationResult[] = [];
  for (const c of state.countries) {
    const bombs = ordersOf(c.data.id);
    if (bombs === null) continue;
    const refusal = Number.isSafeInteger(bombs) && bombs >= 0 ? '' : `the number of atomic bombs must be a whole number, 0 or more: ${bombs}`;
    const e = calculate(state, { rule: 'retaliation', section: '48', subject: c.data.id, inputs: { before: c.retaliation }, result: { ...(refusal === '' ? { bombs } : {}), refused: refusal === '' ? 0 : 1 },
      note: refusal === '' ? `answer a strike with up to ${bombs} atomic bombs` : `refused: ${refusal}`,
      sets: refusal !== '' || bombs === c.retaliation ? [] : [{ address: `${c.data.id}.retaliation`, value: bombs }] });
    out.push({ countryId: c.data.id, bombs, refusal, calcId: e.id });
  }
  return out;
}

/** One side of a war on the day the bombs start. */
export interface BombSide {
  c: CountryState;
  /** Forces that can fight this year. */
  units: Forces;
  /** Bombs ordered to start, those built this year, and satellites that work. */
  order: number;
  built: number;
  satellites: number;
}

/** What one side's bombs do on the way, from the numbers before the first one falls. */
export function onTheWay(from: BombSide, to: BombSide, bombs: number, s: Settings): { shot: number; stopped: number; arrived: number } {
  const air = (x: BombSide, bonus: number): number => strengthsOf((k) => levelOf(x.c, k), bonus, s).air;
  return strike(bombs, from.units.bombers * air(from, 1), to.units.airDefence * air(to, s.war.homeBonus), to.satellites, s);
}

/** Both sides' bombs of this year. Per side that sends any: one "atomicStrike" calculation, and one "atomicDamage" for the victim if one arrives. */
export function bombsFall(state: GameState, sides: BombSide[]): void {
  const s = state.settings;
  const can = sides.map((x) => usableBombs(x.c, x.built, x.units.bombers));
  const ordered = sides.map((x, i) => Math.min(x.order, can[i]));
  const sent = sides.map((x, i) => (ordered[1 - i] > 0 ? Math.max(ordered[i], Math.min(x.c.retaliation, can[i])) : ordered[i]));
  if (sent[0] + sent[1] === 0) return;
  const way = sides.map((x, i) => onTheWay(x, sides[1 - i], sent[i], s));
  for (const i of [0, 1]) {
    if (sent[i] === 0) continue;
    const { c } = sides[i];
    const [by, target] = [c.data.id, sides[1 - i].c.data.id];
    const { shot, stopped, arrived } = way[i];
    const bombersLost = Math.min(c.forces.bombers, Math.round(sent[i] * shot));
    const key = `${state.turn}|${by}|${target}`;
    const answer = ordered[i] === 0;
    const survival = !answer && lastStand(state, by);
    const free = answer || survival;
    const bombing: Bombing = { by, target, turn: state.turn, launched: 0, arrived, answer, survival }; // launched: 0 until the calculation sets it
    state.bombings[key] = bombing;
    calculate(state, { rule: 'atomicStrike', section: '48', subject: by, inputs: { atomicBombs: c.atomicBombs, ordered: sides[i].order, retaliation: c.retaliation, usable: can[i] },
      result: { sent: sent[i], arrived, shotDown: shot, stoppedBySatellites: stopped, bombersLost, answer: answer ? 1 : 0, survival: survival ? 1 : 0 }, note: `on ${target}`,
      sets: [{ address: `world.bombings.${key}`, value: sent[i] }, { address: `${by}.atomicBombs`, value: c.atomicBombs - sent[i] },
        ...(free ? [] : [{ address: `${by}.embargoUntil`, value: state.turn + s.atomicBombs.sanctionTurns - 1 }]),
        ...(free || c.uraniumBanSince > 0 ? [] : [{ address: `${by}.uraniumBanSince`, value: state.turn }]),
        ...(bombersLost > 0 ? [{ address: `${by}.forces.bombers`, value: c.forces.bombers - bombersLost }, { address: `${by}.military`, value: c.military - bombersLost }] : [])] });
  }
  for (const i of [0, 1]) if (way[i].arrived > 0) damage(state, sides[1 - i].c, sides[i].c.data.id, way[i].arrived);
  for (const i of [0, 1]) if (ordered[i] > 0 && !lastStand(state, sides[i].c.data.id)) endAlliancesOf(state, sides[i].c.data.id, `${sides[i].c.data.id} has used atomic bombs`);
}

/** What the bombs that arrive destroy: the same share of every force, with its soldiers; of all workers outside farms and the army; of the
 *  children and the elderly; and of all machines, mines and infrastructure. Machines of farms are not hit. One logged "atomicDamage" calculation. */
function damage(state: GameState, c: CountryState, by: string, bombs: number): void {
  const s = state.settings;
  const b = s.atomicBombs;
  const id = c.data.id;
  const gone = (now: number, share: number): number => now - Math.round(now * leftAfter(bombs, share));
  const sets: { address: string; value: number }[] = [];
  const moves: { from: string; to: string; amount: number; reason: string }[] = [];

  const lost = Object.fromEntries(forceKeys.map((k) => [k, gone(c.forces[k], b.forces)])) as Forces;
  for (const k of forceKeys) if (lost[k] > 0) sets.push({ address: `${id}.forces.${k}`, value: c.forces[k] - lost[k] });
  if (totalPower(lost) > 0) sets.push({ address: `${id}.military`, value: c.military - totalPower(lost) });
  const army = skillKeys.map((k) => c.jobs[k].military);
  const inArmy = army.reduce((n, x) => n + x, 0);
  const soldiers = Math.min(inArmy, soldiersFor(lost, s));
  const byLevel = soldiers > 0 ? splitAmount(soldiers, army.map((n) => n / inArmy), 1) : [0, 0, 0];
  skillKeys.forEach((k, i) => { if (byLevel[i] > 0) moves.push({ from: `${id}.workers.${k}.military`, to: 'outside.population.workers', amount: byLevel[i], reason: 'soldiers killed by atomic bombs' }); });

  let workers = 0;
  for (const k of skillKeys) for (const place of placeKeys) {
    if (place === 'agriculture' || place === 'military') continue;
    const n = gone(c.jobs[k][place], b.workers);
    if (n > 0) moves.push({ from: `${id}.workers.${k}.${place}`, to: 'outside.population.workers', amount: n, reason: 'workers killed by atomic bombs' });
    workers += n;
  }
  // With the workers die as many of those of working age who do not work as belong to them.
  const { workingAge } = c.people;
  const dead = { children: gone(c.people.children, b.others), workingAge: Math.min(workingAge, soldiers + Math.round(workers / s.workforceShare)), elderly: gone(c.people.elderly, b.others) };
  for (const k of ['children', 'workingAge', 'elderly'] as const) if (dead[k] > 0) sets.push({ address: `${id}.people.${k}`, value: c.people[k] - dead[k] });
  sets.push(...yearGroupSets(c, moves));

  const base = basePrices(state);
  let destroyed = 0;
  const hit = (address: string, now: number, price: number): void => {
    const n = gone(now, b.economy);
    if (n === 0) return;
    sets.push({ address, value: now - n });
    destroyed += n * price;
  };
  for (const k of capitalKeys) if (k !== 'agriculture') hit(`${id}.capital.${k}`, c.capital[k], 1);
  for (const r of minedKeys(s)) hit(`${id}.extractionCapacity.${r}`, c.extractionCapacity[r], capacityUnitCost(s, r, base));
  hit(`${id}.infrastructure`, c.infrastructure, 1);

  const result: Record<string, number> = { dead: dead.children + dead.workingAge + dead.elderly, workersKilled: workers, soldiersKilled: soldiers, destroyed, economyShare: 1 - leftAfter(bombs, b.economy) };
  for (const k of forceKeys) if (lost[k] > 0) result[`${k}Lost`] = lost[k];
  calculate(state, { rule: 'atomicDamage', section: '48', subject: id, inputs: { bombs, people: c.people.children + c.people.workingAge + c.people.elderly }, result, note: `by ${by}`, moves, sets });
}
