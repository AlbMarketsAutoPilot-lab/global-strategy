import { test } from 'node:test';
import assert from 'node:assert/strict';
import { populationChange, neutralInputs, happinessFactor, foodFactor, healthFactor, famineFactor } from '../src/game/population.ts';

test('section 8 example table: 10 million people, H = 40, enough food, health level 0, 20,000 immigrants', () => {
  const start = { children: 2_500_000, workingAge: 6_500_000, elderly: 1_000_000 };
  const r = populationChange(start, { happiness: 40, foodRatio: 1, healthLevel: 0, foodShortageShare: 0 });
  assert.equal(r.births, 185_900);
  assert.deepEqual(r.deaths, { children: 12_500, workingAge: 19_500, elderly: 60_000 });
  assert.equal(r.agedToWorkingAge, 166_667);
  assert.equal(r.agedToElderly, 144_444);
  // Immigration is Phase 3 step 3; the example's +20,000 working age is added here by hand.
  const end = { ...r.end, workingAge: r.end.workingAge + 20_000 };
  assert.deepEqual(end, { children: 2_506_733, workingAge: 6_522_723, elderly: 1_084_444 });
  assert.equal(end.children + end.workingAge + end.elderly, 10_113_900);
});

test('neutral inputs: births are 2.6% of working age, base death rates apply', () => {
  const r = populationChange({ children: 2_500_000, workingAge: 6_500_000, elderly: 1_000_000 }, neutralInputs);
  assert.equal(r.births, 169_000);
  assert.deepEqual(r.deaths, { children: 12_500, workingAge: 19_500, elderly: 60_000 });
});

test('factors follow section 8', () => {
  assert.equal(happinessFactor(20), 1);
  assert.equal(happinessFactor(-50), 1);
  assert.equal(happinessFactor(60), 1.2);
  assert.equal(foodFactor(1.5), 1);
  assert.equal(foodFactor(0.8), 0.8);
  assert.equal(healthFactor(10), 0.5);
  assert.equal(famineFactor(0.25), 1.5);
});

test('people are rounded to the nearest whole person and nobody is lost', () => {
  const start = { children: 7, workingAge: 100, elderly: 3 };
  const r = populationChange(start, neutralInputs);
  assert.equal(r.births, 3); // 2.6 → 3
  assert.equal(r.agedToElderly, 2); // 2.22 → 2
  const total = (p: typeof start) => p.children + p.workingAge + p.elderly;
  const deaths = r.deaths.children + r.deaths.workingAge + r.deaths.elderly;
  assert.equal(total(r.end), total(start) + r.births - deaths);
});

test('bad input is refused', () => {
  assert.throws(() => populationChange({ children: 1.5, workingAge: 0, elderly: 0 }, neutralInputs), /whole number/);
  assert.throws(() => populationChange({ children: 0, workingAge: 0, elderly: 0 }, { ...neutralInputs, happiness: NaN }), /finite/);
});
