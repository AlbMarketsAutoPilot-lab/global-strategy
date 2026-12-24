// Happiness (Phase 6 step 7, section 13).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import { systemKeys, type CountryState, type SystemKey } from '../src/game/world-turn1.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { calcSnapshot, calculate, checkCalcLog } from '../src/game/calclog.ts';
import { happinessKeys, happinessScores, happinessStage, ratioScore, weighted, worldAverages, type Scores } from '../src/game/happiness.ts';
import { nextTurn } from '../src/game/turn.ts';

const people = (c: CountryState): number => c.people.children + c.people.workingAge + c.people.elderly;
const near = (a: number, b: number, by = 1e-9): void => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);
const world = { income: 10, services: 10, infrastructure: 10, culture: 10 };

/** A country with these values, each per person as a multiple of the world average. */
function country(system: SystemKey, v: { income?: number; services?: number; housing?: number; culture?: number; unemployment?: number; tax?: number; shortage?: number } = {}): CountryState {
  const c = newGame(1, settings, { spain: system }).countries.find((x) => x.data.id === 'spain') as CountryState;
  const p = people(c);
  c.gdp = 10 * p * (v.income ?? 1);
  c.servicesPerPerson = 10 * (v.services ?? 1);
  c.infrastructure = 10 * p * (v.housing ?? 1);
  c.culture = 10 * p * (v.culture ?? 1);
  c.unemploymentRate = v.unemployment ?? 0;
  c.taxRate = v.tax ?? 0.2;
  c.food.shortage = v.shortage ?? 0;
  return c;
}
const total = (c: CountryState): number => weighted(happinessScores(c, world, settings), settings.systems[c.system].freedomWeight, settings);

test('the examples of section 13', () => {
  assert.equal(Math.round(total(country('marketDemocracy'))), 19);
  assert.equal(Math.round(total(country('militaryRule'))), 11);
  const later = { income: 1.5, unemployment: 0.08, tax: 0.25, services: 1.2, housing: 0.8, culture: 2 };
  assert.equal(total(country('marketDemocracy', later)).toFixed(1), '11.1');
  assert.equal(total(country('militaryRule', later)).toFixed(1), '2.2');
  near(total(country('autocracy')), 1350 / 105);
});

test('scores: the ratio examples of section 13, the straight lines and their limits', () => {
  for (const [ratio, score] of [[1, 0], [1.5, 20], [2, 100 / 3], [3, 50], [1 / 3, -50], [0, -100]]) near(ratioScore(7 * ratio, 7), score);
  assert.equal(ratioScore(5, 0), 0, 'no world average: 0');
  const of = (v: Parameters<typeof country>[1]): Scores => happinessScores(country('singlePartyState', v), world, settings);
  for (const [unemployment, score] of [[0, 50], [0.05, 0], [0.15, -100], [0.5, -100]]) near(of({ unemployment }).jobs, score);
  for (const [tax, score] of [[0, 50], [0.2, 0], [0.6, -100], [0.7, -100]]) near(of({ tax }).taxes, score);
  for (const [shortage, score] of [[0, 20], [0.01, 15], [0.24, -100], [1, -100]]) near(of({ shortage }).food, score);
  assert.deepEqual([of({}).security, of({}).freedom], [20, -50]);
});

test('the total stays between −100 and +100, and wrong weights are refused', () => {
  const all = (n: number): Scores => Object.fromEntries(happinessKeys.map((k) => [k, n])) as Scores;
  for (const n of [-100, 0, 100]) near(weighted(all(n), 15, settings), n);
  assert.throws(() => weighted(all(1), -1, settings), /weight of freedom/);
  const none = Object.fromEntries(Object.keys(settings.happiness.weights).map((k) => [k, 0]));
  assert.throws(() => weighted(all(1), 0, { ...settings, happiness: { ...settings.happiness, weights: none } } as unknown as Settings), /add up to 0/);
});

test('Public health adds 1.5 points per level to the services score, at most +100', () => {
  const services = (level: number, ratio: number): number => {
    const c = country('autocracy', { services: ratio });
    c.research.level = { publicHealth: level };
    return happinessScores(c, world, settings).services;
  };
  near(services(1, 1), 1.5);
  near(services(5, 1.5), 27.5);
  near(services(20, 1 / 3), -20);
  near(services(20, 3), 80);
  near(services(20, 9), 100); // 80 + 30
});

test('Wellbeing adds 1 point per level to happiness, at most +100 and before the food cap', () => {
  const after = (level: number, shortage: number): number => {
    const g = newGame(1);
    const c = g.countries[0];
    c.research.level = { wellbeing: level };
    c.food.shortage = shortage;
    happinessStage(g);
    return c.happiness;
  };
  near(after(1, 0), after(0, 0) + 1);
  near(after(20, 0), after(0, 0) + 20);
  assert.equal(after(20, 0.01), 0);
  assert.ok(after(0, 1) < -2);
  near(after(1, 1), after(0, 1) + 1); // it still helps below 0
  const g = newGame(1, { ...settings, happiness: { ...settings.happiness, wellbeingPoints: 10 } } as unknown as Settings);
  g.countries[0].research.level = { wellbeing: 20 };
  happinessStage(g);
  assert.equal(g.countries[0].happiness, 100);
  const wrong = newGame(1, { ...settings, happiness: { ...settings.happiness, wellbeingPoints: -1 } } as unknown as Settings);
  assert.throws(() => happinessStage(wrong), /wellbeingPoints/);
});

test('a food shortage caps happiness at 0 from 1%, not below, and never raises a negative value', () => {
  const after = (shortage: number, unemployment: number): { value: number; uncapped: number } => {
    const g = newGame(1);
    const c = g.countries[0];
    c.food.shortage = shortage;
    c.unemploymentRate = unemployment;
    const before = calcSnapshot(g);
    happinessStage(g);
    assert.deepEqual(checkCalcLog(before, g), []);
    return { value: c.happiness, uncapped: g.calcLog.entries[0].result.uncapped };
  };
  const under = after(0.0099, 0);
  assert.ok(under.value > 0 && under.value === under.uncapped);
  const at = after(0.01, 0);
  assert.ok(at.value === 0 && at.uncapped > 0);
  const bad = after(0.3, 0.3);
  assert.ok(bad.value < -20 && bad.value === bad.uncapped);
});

test('the log accepts happiness from −100 to +100 only, and no other negative value', () => {
  const g = newGame(1);
  const set = (address: string, value: number) => () => calculate(g, { rule: 'x', section: 'x', subject: 'spain', inputs: {}, result: {}, sets: [{ address, value }] });
  set('spain.happiness', -100)();
  for (const bad of [-100.1, 101, NaN]) assert.throws(set('spain.happiness', bad), /from -100 to 100/);
  assert.throws(set('spain.culture', -1), /0 or more/);
});

test('20 turns with all systems: every country matches a separate formula, and the world average is counted per person', () => {
  const ids = newGame(1).countries.map((c) => c.data.id);
  const g: GameState = newGame(3, settings, Object.fromEntries(ids.map((id, i) => [id, systemKeys[i % 6]])));
  // freedom score, freedom weight
  const freedom: Record<SystemKey, [number, number]> = { marketDemocracy: [50, 15], socialDemocracy: [50, 15], singlePartyState: [-50, 5], militaryRule: [-50, 5], autocracy: [0, 10], aiTechnocracy: [-50, 5] };
  const clamp = (n: number): number => Math.min(100, Math.max(-100, n));
  for (const c of g.countries) assert.equal(c.happiness, 0);
  for (let t = 1; t <= 20; t++) {
    const start = g.countries.map(people);
    nextTurn(g);
    let all = 0, gdp = 0, services = 0, stock = 0;
    for (const c of g.countries) { const p = people(c); all += p; gdp += c.gdp; services += p * c.servicesPerPerson; stock += c.infrastructure; }
    near(worldAverages(g).services, services / all, 1e-6);
    for (const [i, c] of g.countries.entries()) {
      const p = people(c);
      const score = (r: number): number => 100 * (r - 1) / (r + 1);
      const [f, w] = freedom[c.system];
      const sum = 20 * clamp(20 - 5 * 100 * c.food.shortage) + 15 * score(c.gdp / p / (gdp / all)) + 15 * clamp(50 - 1000 * c.unemploymentRate)
        + 10 * clamp(50 - 2.5 * 100 * c.taxRate) + 10 * score(c.servicesPerPerson / (services / all)) + 10 * score(c.infrastructure / p / (stock / all)) + 10 * 20 + 5 * 0 + w * f;
      // Quality of life from the people at the start of the year, and more than 1% arrivals (section 8).
      const arrived = g.calcLog.entries.find((e) => e.turn === t && e.rule === 'immigration' && e.subject === c.data.id)?.result.immigrants ?? 0;
      let h = sum / (95 + w) + 10 * (Math.round(1e4 * Math.min(1.5, (57_842_090 / start[i]) ** 0.1)) / 1e4 - 1) - 5 * Math.max(0, (100 * arrived) / start[i] - 1);
      if (c.food.shortage >= 0.01 && h > 0) h = 0;
      near(c.happiness, h, 1e-6);
    }
  }
  assert.equal(g.calcLog.entries.filter((e) => e.rule === 'happiness').length, 20 * g.countries.length);
});
