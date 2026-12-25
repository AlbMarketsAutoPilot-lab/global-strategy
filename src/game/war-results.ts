// What a war leaves behind when it is over (Phase 12 step 9b, section 48; owner, 25 December 2026). The very end of a turn, after every conquest, so that all of it works
// from the next year on:
// - the country that declared the war has won only if it got the other country, or the other pays it a tribute. In every other case it has lost: after a peace without
//   tribute or one in which it pays, when an army gave up, or when somebody else got the country, a lender too;
// - its army then has settings.war.defeat.morale less morale for `years` years, everywhere. Several defeats do not add up; the years start again. The conqueror of such a
//   country does not take them over. The ally that attacked with it loses together with it and gets the same (step 9c);
// - the attacked country, if it still exists, learns: up to `levels` levels more in Land and in Air, and in Sea after a war across the sea, each only where the
//   attacker is ahead and only if the attacker's army was on the attack in at least one battle. As with stolen technology it is the next level, and points collected
//   for it are lost. Its helpers learn nothing.
// Everybody knows who lost a war; the levels stay secret.
import type { GameState, War } from './state.ts';
import { calculate } from './calclog.ts';
import { seaWar } from './war-terms.ts';
import type { CountryState, SubBranchKey } from './world-turn1.ts';

type Levels = Partial<Record<SubBranchKey, number>>;
interface Ended { attacker: string; defender: string; attacked: boolean; sea: boolean; won: boolean; supporter: string }

/** The wars before the conquests of the year, and the science of every country, because some of them will be gone. */
export interface Before { wars: { war: War; sea: boolean }[]; levels: Map<string, Levels>; land: Map<string, ReadonlySet<string>> }

export const warsNow = (state: GameState): Before => ({
  wars: Object.values(state.wars).map((w) => ({ war: { ...w }, sea: seaWar(state, w) })),
  levels: new Map(state.countries.map((c) => [c.data.id, { ...c.research.level }])),
  land: new Map(state.countries.map((c) => [c.data.id, new Set(c.landNeighbours.map((n) => n.id))])),
});

/** The wars that ended by a peace this turn (from the log), and those that ended by the conquests since `before`. */
function endedWars(state: GameState, before: Before): Ended[] {
  const out: Ended[] = [];
  const { entries } = state.calcLog;
  const beside = new Map<string, string>(); // who attacked with it, by war
  for (let i = entries.length - 1; i >= 0 && entries[i].turn === state.turn; i--) if (entries[i].rule === 'supportEnds') beside.set((entries[i].changes.find((x) => x.address.endsWith('.supporting')) as { address: string }).address.split('.')[2], entries[i].subject);
  for (let i = entries.length - 1; i >= 0 && entries[i].turn === state.turn; i--) {
    const e = entries[i];
    if (e.rule !== 'peace') continue;
    const about = (what: string): string[] => (e.changes.find((x) => x.address.startsWith(`world.${what}.`) && x.address.split('.').length === 3) as { address: string }).address.split('.')[2].split('|');
    const [attacker, defender] = about('wars');
    out.push({ attacker, defender, attacked: e.inputs.attacked === 1, sea: !(before.land.get(attacker)?.has(defender) ?? false), won: e.result.tribute === 1 && about('peaces')[0] === defender, supporter: beside.get(`${attacker}|${defender}`) ?? '' });
  }
  out.reverse();
  for (const { war: { attacker, defender, attacked }, sea } of before.wars) {
    if (state.wars[`${attacker}|${defender}`] !== undefined) continue;
    const taken = state.conquered[defender];
    out.push({ attacker, defender, attacked: attacked === 1, sea, won: taken?.turn === state.turn && taken.conqueror === attacker, supporter: beside.get(`${attacker}|${defender}`) ?? '' });
  }
  return out;
}

/** The attacked country learns from the war. One logged "warLesson" calculation, none when there is nothing to learn. */
function learn(state: GameState, c: CountryState, war: Ended, theirs: Levels): void {
  const id = c.data.id;
  const result: Record<string, number> = {};
  const sets: { address: string; value: number }[] = [];
  let more = 0;
  for (const k of ['land', 'air', ...(war.sea ? ['sea'] : [])] as ('land' | 'air' | 'sea')[]) {
    const own = c.research.level[k] ?? 0;
    const gain = Math.min(state.settings.war.defeat.levels, (theirs[k] ?? 0) - own);
    if (gain <= 0) continue;
    more += gain;
    result[k] = own + gain;
    sets.push({ address: `${id}.research.level.${k}`, value: own + gain });
    if ((c.research.points[k] ?? 0) > 0) sets.push({ address: `${id}.research.points.${k}`, value: 0 });
  }
  if (more === 0) return;
  calculate(state, { rule: 'warLesson', section: '48', subject: id, inputs: {}, result, note: `learned from the attack by ${war.attacker}`, sets: [...sets, { address: `${id}.science`, value: c.science + more }] });
}

/** One logged "warDefeat" calculation per country that lost a war it had declared, or whose years go on, and the lessons of the attacked countries. */
export function settleWars(state: GameState, before: Before): void {
  const { morale, years, levels } = state.settings.war.defeat;
  if (!(morale >= 0 && morale <= 1)) throw new Error(`war.defeat.morale must be from 0 to 1: ${morale}`);
  for (const [k, n] of Object.entries({ years, levels })) if (!(Number.isSafeInteger(n) && n >= 0)) throw new Error(`war.defeat.${k} must be a whole number, 0 or more: ${n}`);
  const lost = endedWars(state, before).filter((w) => !w.won);
  const byId = new Map(state.countries.map((c) => [c.data.id, c]));
  for (const w of lost) {
    const c = byId.get(w.defender);
    if (c !== undefined && w.attacked) learn(state, c, w, before.levels.get(w.attacker) ?? {});
  }
  for (const c of state.countries) {
    const id = c.data.id;
    const against = lost.filter((w) => w.attacker === id || w.supporter === id).map((w) => w.defender);
    const left = against.length > 0 ? years : Math.max(0, c.defeatYears - 1);
    if (against.length === 0 && c.defeatYears === 0) continue;
    calculate(state, { rule: 'warDefeat', section: '48', subject: id, inputs: { before: c.defeatYears }, result: { lost: against.length, years: left }, note: against.length > 0 ? `lost the attack on ${against.join(' and ')}` : 'a year has passed',
      sets: left === c.defeatYears ? [] : [{ address: `${id}.defeatYears`, value: left }] });
  }
}
