// Independence of forced members (Phase 9 step 5): the 8 values, the counter, the years of growth, leaving, dissolving, and that
// nothing happens without forced members. Expected values are worked out here with separate formulas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { newGame, type AllianceState, type GameState } from '../src/game/state.ts';
import type { CountryState } from '../src/game/world-turn1.ts';
import { alliancePayoutStage } from '../src/game/alliance-budget.ts';
import { allianceStage, type AllianceOrder } from '../src/game/alliances.ts';
import { calcSnapshot, calculate, checkCalcLog, type CalcEntry } from '../src/game/calclog.ts';
import { averageGrowth, independenceStage, indicatorKeys, indicatorsOf, winsOf, type Indicators } from '../src/game/independence.ts';
import { checkLedger, snapshot } from '../src/game/ledger.ts';
import { reportText, yearlyReport } from '../src/game/report.ts';
import { settings } from '../src/game/settings.ts';
import { stages } from '../src/game/turn.ts';
import { forceMember } from '../src/dev/forced-members.ts';
import { playedGame, testSeed } from '../src/dev/planned-turn.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((x) => x.data.id === id) as CountryState;
const only = (g: GameState): AllianceState => { assert.equal(g.alliances.length, 1); return g.alliances[0]; };
const entries = (g: GameState, rule: string, turn = g.turn): CalcEntry[] => g.calcLog.entries.filter((e) => e.rule === rule && e.turn === turn);
const near = (a: number, b: number): void => assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${a}, expected ${b}`);
const people = (c: CountryState): number => c.people.children + c.people.workingAge + c.people.elderly;
function checked<T>(g: GameState, f: () => T): T {
  const [l, v] = [snapshot(g), calcSnapshot(g)];
  const out = f();
  assert.deepEqual([...checkLedger(l, g), ...checkCalcLog(v, g)], []);
  return out;
}
const sets = (g: GameState, address: string, value: number): void => {
  calculate(g, { rule: 'testSet', section: 'test', subject: 'world', inputs: {}, result: {}, sets: [{ address, value }] });
};
const pay = (g: GameState, to: string, amount: number, reason = 'test'): void => {
  calculate(g, { rule: 'testPay', section: 'test', subject: 'world', inputs: {}, result: {}, moves: [{ from: 'outside.economy.money', to, amount, reason }] });
};
const meet = (g: GameState, orders: Record<string, AllianceOrder>): string[] => checked(g, () => allianceStage(g, (id) => orders[id] ?? null)).map((r) => r.refusal);
/** Spain leads these forced members. */
function world(...forced: string[]): GameState {
  const g = newGame(1);
  for (const f of forced) forceMember(g, 'spain', f);
  return g;
}
/** Makes France win or lose clearly: 6 values far above Spain's, or none. */
function make(g: GameState, wins: boolean, id = 'france'): void {
  const [own, spain] = [get(g, id), get(g, 'spain')];
  const per = wins ? 2 : 0.5;
  for (const k of ['gdp', 'nationalIncome', 'infrastructure'] as const) {
    sets(g, `spain.${k}`, people(spain) * 100);
    sets(g, `${id}.${k}`, people(own) * 100 * per);
  }
  sets(g, `${id}.happiness`, wins ? 50 : 0);
}
/** One year: only the comparison. */
const year = (g: GameState, wins: boolean, ...ids: string[]): void => {
  for (const id of ids.length === 0 ? ['france'] : ids) make(g, wins, id);
  checked(g, () => independenceStage(g));
  g.turn += 1;
};
const base: Indicators = { happiness: 30, gdpPerPerson: 12000, productivity: 25000, revenuePerPerson: 3000, scientistsPer1000: 4, infrastructurePerPerson: 20000, education: 0.4, growth: 0.03 };

test('the example of section 28: 5 of 8 are won', () => {
  const own: Indicators = { happiness: 42, gdpPerPerson: 12500, productivity: 28000, revenuePerPerson: 3400, scientistsPer1000: 4.5, infrastructurePerPerson: 21000, education: 0.45, growth: 0.035 };
  const won = winsOf(own, base, settings);
  assert.deepEqual(indicatorKeys.filter((k) => won[k]), ['happiness', 'productivity', 'revenuePerPerson', 'scientistsPer1000', 'education']);
});

test('limits count exactly, negative values work, and 0 on both sides is no win', () => {
  const won = (k: (typeof indicatorKeys)[number], own: number, leader: number): boolean => winsOf({ ...base, [k]: own }, { ...base, [k]: leader }, settings)[k];
  assert.deepEqual([won('happiness', 40, 30), won('happiness', 39.9, 30), won('happiness', -20, -30), won('happiness', -25, -30), won('happiness', 0, 0)], [true, false, true, false, false]);
  assert.deepEqual([won('growth', 0.04, 0.03), won('growth', 0.039, 0.03), won('growth', -0.01, -0.02), won('growth', 0, 0)], [true, false, true, false]);
  for (const k of ['gdpPerPerson', 'productivity', 'revenuePerPerson', 'scientistsPer1000', 'infrastructurePerPerson', 'education'] as const) {
    assert.deepEqual([won(k, 110, 100), won(k, 109.9, 100), won(k, 0, 0), won(k, 1, 0), won(k, 0, 1)], [true, false, false, true, false], k);
  }
});

test('the average growth uses only the years that both have', () => {
  const a = averageGrowth({ 5: 1.1, 6: 0.9, 7: 1.3 }, { 3: 9, 6: 1.0, 7: 1.2 });
  near(a.own, 0.1);
  near(a.leader, 0.1);
  assert.equal(a.years, 2);
  assert.deepEqual(averageGrowth({}, { 1: 2 }), { own: 0, leader: 0, years: 0 });
});

test('the counter goes up by 1, back to 0 after one bad turn, also from 10, and stops at 10', () => {
  const g = world('france');
  const seen: number[] = [];
  for (const wins of [true, true, false, ...Array(12).fill(true), false, true] as boolean[]) {
    year(g, wins);
    seen.push(only(g).independence.france ?? 0);
  }
  assert.deepEqual(seen, [1, 2, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 10, 0, 1]);
});

test('the alliance keeps 10 years for the leader and its forced members, and forgets who goes', () => {
  const g = world('france', 'portugal');
  for (let t = 1; t <= 12; t++) year(g, true, 'france', 'portugal');
  const a = only(g);
  assert.deepEqual(Object.keys(a.growth).sort(), ['france', 'portugal', 'spain']);
  for (const of of Object.values(a.growth)) assert.deepEqual(Object.keys(of), ['3', '4', '5', '6', '7', '8', '9', '10', '11', '12']); // year 1 came after a GDP of 0
  assert.deepEqual(meet(g, { spain: { expel: ['france'] } }), ['']);
  assert.deepEqual([Object.keys(a.growth).sort(), Object.keys(a.independence)], [['portugal', 'spain'], ['portugal']]);
  sets(g, `portugal.membership.${a.id}`, 1); // no forced member left: the next comparison clears the rest
  checked(g, () => independenceStage(g));
  assert.deepEqual([a.growth, a.independence], [{}, {}]);
  assert.equal(entries(g, 'independence').length, 0);
});

test('leaving is refused before 10 good turns and with an open loan; then it is free, is paid its part, keeps its levels and waits', () => {
  const g = world('france', 'portugal');
  for (let t = 1; t <= 9; t++) year(g, true);
  assert.match(meet(g, { france: { leave: true } })[0], /for 10 turns in a row: 9 so far$/);
  year(g, true);
  const id = only(g).id;
  const loan = structuredClone(g);
  get(loan, 'france').debt = 5;
  assert.deepEqual(meet(loan, { france: { leave: true } }), ['a forced member with an open loan cannot leave']);
  const stays = structuredClone(g);
  assert.deepEqual(meet(stays, {}), []); // never by itself
  assert.equal(get(stays, 'france').allianceId, id);

  sets(g, 'world.relations.france|spain', 30);
  sets(g, 'france.research.level.medicine', 3);
  for (const [c, income] of [['france', 300], ['portugal', 100], ['spain', 600]] as const) {
    pay(g, `${c}.money`, 1000);
    sets(g, `${c}.nationalIncome`, income);
    calculate(g, { rule: 'allianceContribution', section: 'test', subject: c, inputs: {}, result: {}, moves: [{ from: `${c}.money`, to: `alliance.${id}.budget`, amount: 50, reason: 'alliance contribution' }] });
  }
  const before = get(g, 'france').money;
  assert.deepEqual(meet(g, { france: { leave: true } }), ['']);
  assert.equal(get(g, 'france').money - before, 45); // 300 of 1,000 of the 150
  assert.deepEqual([get(g, 'france').allianceId, g.allianceWaits['spain|france'], g.relations['france|spain'], get(g, 'france').research.level.medicine], [null, g.turn + 5, 30, 3]);
  assert.deepEqual([only(g).independence.france, only(g).growth.france], [undefined, undefined]);
  assert.equal(entries(g, 'allianceMember').at(-1)?.note, `became independent of the alliance ${id}`);
  checked(g, () => alliancePayoutStage(g));
  const text = reportText(yearlyReport(g, g.turn, 'france'));
  assert.ok(text.some((x) => x.startsWith(`membership.${id}: 2 → 0`)) && text.some((x) => x.startsWith(`alliance.${id}.independence.france: 10 → 0`)), text.join('\n'));
});

test('dissolving frees only the forced members that meet the rule; if nobody would go free it is refused', () => {
  const g = world('france', 'portugal');
  assert.match(meet(g, { spain: { dissolve: true } })[0], /nobody would go free/);
  for (let t = 1; t <= 10; t++) year(g, true);
  const both = structuredClone(g);
  assert.deepEqual(meet(g, { spain: { dissolve: true } }), ['']);
  assert.deepEqual([only(g).members.map((m) => m.countryId), g.allianceWaits], [['spain', 'portugal'], {}]);
  assert.deepEqual(meet(g, { spain: { expel: ['portugal'] } }), ['']); // a leader can still expel it
  assert.deepEqual(g.alliances, []);
  sets(both, `alliance.${only(both).id}.independence.portugal`, 10);
  assert.deepEqual(meet(both, { spain: { dissolve: true } }), ['']);
  assert.deepEqual([both.alliances, get(both, 'spain').allianceId], [[], null]);
});

test('revenue is the national income without last turn\'s share of the alliance\'s income', () => {
  const g = world('france');
  pay(g, 'france.money', 70, 'alliance income share');
  pay(g, 'france.money', 30, 'alliance contribution returned');
  pay(g, 'spain.money', 20, 'taxes');
  g.turn = 2;
  pay(g, 'france.money', 11, 'alliance income share'); // counts only next turn
  sets(g, 'france.nationalIncome', 1070);
  sets(g, 'spain.nationalIncome', 500);
  checked(g, () => independenceStage(g));
  const [e] = entries(g, 'independence');
  near(e.inputs['own.revenuePerPerson'] * people(get(g, 'france')), 1000);
  near(e.inputs['leader.revenuePerPerson'] * people(get(g, 'spain')), 500);
});

test('in a played game every comparison matches formulas written here', () => {
  const p = playedGame(testSeed, true, null);
  const g = p.state;
  const pairs = [['spain', 'portugal'], ['china', 'mongolia'], ['usa', 'mexico'], ['benin', 'togo'], ['egypt', 'libya'], ['libya', 'chad']];
  for (let i = 0; i < 4; i++) p.play();
  for (const [l, m] of pairs.slice(0, 5)) forceMember(g, l, m);
  const gdps: Record<string, number[]> = {};
  const row: Record<string, number> = {};
  for (let i = 0; i < 12; i++) {
    const before = new Map(g.countries.map((c) => [c.data.id, c.gdp]));
    p.play();
    const turn = g.turn - 1;
    assert.equal(entries(g, 'independence', turn).length, 5);
    for (const [l, m] of pairs.slice(0, 5)) {
      const value = (id: string): number[] => {
        const c = get(g, id);
        (gdps[id] ??= []).push(c.gdp / (before.get(id) as number) - 1);
        const years = gdps[id].slice(-10);
        const places = [c.jobs.unskilled, c.jobs.skilled, c.jobs.expert];
        const all = places.reduce((x, j) => x + Object.values(j).reduce((a, b) => a + b, 0), 0);
        const working = (all - places.reduce((x, j) => x + j.students, 0)) * (1 - c.unemploymentRate);
        const unskilled = Object.values(c.jobs.unskilled).reduce((a, b) => a + b, 0);
        const n = people(c);
        return [c.happiness, c.gdp / n, c.gdp / working, c.nationalIncome / n, (1000 * places.reduce((x, j) => x + j.research, 0)) / n, c.infrastructure / n, 1 - unskilled / all, years.reduce((a, b) => a + b, 0) / years.length];
      };
      const [own, leader] = [value(m), value(l)];
      const e = entries(g, 'independence', turn).find((x) => x.subject === m) as CalcEntry;
      let wins = 0;
      indicatorKeys.forEach((k, j) => {
        near(e.inputs[`own.${k}`], own[j]);
        near(e.inputs[`leader.${k}`], leader[j]);
        const won = j === 0 ? own[j] >= leader[j] + 10 : j === 7 ? own[j] >= leader[j] + 0.01 : own[j] > 0 && own[j] / leader[j] >= 1.1;
        assert.equal(e.result[`won.${k}`], won ? 1 : 0, `${m} ${k}`);
        if (won) wins++;
      });
      row[m] = wins >= 5 ? Math.min(10, (row[m] ?? 0) + 1) : 0;
      assert.deepEqual([e.result.wins, e.result.turnsInRow], [wins, row[m]], m);
      assert.equal(g.alliances.find((a) => a.leaderId === l)?.independence[m] ?? 0, row[m]);
    }
  }
});

test('only the last two turns of the log are needed', () => {
  const [a, b] = [playedGame(3, true, null), playedGame(3, true, 2)];
  for (const p of [a, b]) {
    for (let i = 0; i < 2; i++) p.play();
    forceMember(p.state, 'spain', 'portugal');
    for (let i = 0; i < 4; i++) p.play();
  }
  assert.deepEqual(a.state.alliances, b.state.alliances);
  assert.equal(Object.keys(b.state.alliances[0].growth.spain).length, 4);
});

test('without forced members nothing is logged; no file of the game makes them, and the stage runs last', () => {
  const g = newGame(1);
  sets(g, 'world.relations.portugal|spain', 100);
  meet(g, { spain: { invite: ['portugal'] } });
  const n = g.calcLog.nextId;
  independenceStage(g);
  assert.equal(g.calcLog.nextId, n);
  for (const f of readdirSync('src/game')) assert.doesNotMatch(readFileSync(`src/game/${f}`, 'utf8'), /from '\.\.\/dev|testForcedMember/, f);
  assert.match(String(stages.annualResults), /independenceStage\(state\); }$/);
  assert.throws(() => forceMember(g, 'france', 'portugal'), /already in an alliance/);
  assert.equal(indicatorsOf({ ...get(g, 'spain'), nationalIncome: 0 }, 0, 0).revenuePerPerson, 0);
});

test('impossible settings are refused', () => {
  for (const change of [{ turns: 0 }, { wins: 9 }, { share: 0 }, { growthYears: 1.5 }]) {
    const g = world('france');
    g.settings = { ...g.settings, independence: { ...g.settings.independence, ...change } } as unknown as GameState['settings'];
    assert.throws(() => independenceStage(g), /independence\./);
  }
});
