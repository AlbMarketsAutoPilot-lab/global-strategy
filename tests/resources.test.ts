import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTurn1World, resourceKeys, type CountryState } from '../src/game/world-turn1.ts';
import { realYearlyAmount, yearlyLimit, yearlyLimits } from '../src/game/resources.ts';
import { settings } from '../src/game/settings.ts';

const world = buildTurn1World();
const get = (id: string): CountryState => {
  const c = world.countries.find((x) => x.data.id === id);
  assert.ok(c, id);
  return c;
};

test('every resource has one unit above 0', () => {
  assert.deepEqual(Object.keys(settings.resourceUnits).sort(), [...resourceKeys].sort());
  for (const k of resourceKeys) assert.ok(settings.resourceUnits[k] > 0, k);
});

test('all 140 countries: limits are whole, within half a unit of the real amount, and no producer gets 0', () => {
  assert.equal(world.countries.length, 140);
  for (const c of world.countries) {
    const limits = yearlyLimits(c);
    for (const k of resourceKeys) {
      const real = realYearlyAmount(c, k);
      const where = `${c.data.id} ${k}`;
      assert.ok(Number.isSafeInteger(limits[k]) && limits[k] >= 0, where);
      assert.ok(Math.abs(limits[k] - real / settings.resourceUnits[k]) <= 0.5, where);
      assert.equal(limits[k] > 0, real > 0, where);
    }
  }
});

test('timber comes from timberM3, uranium from the data file', () => {
  for (const c of world.countries) {
    assert.equal(yearlyLimit(c, 'forestKm2'), Math.round(c.timberM3 / 10), c.data.id);
    assert.equal(realYearlyAmount(c, 'uraniumTu'), c.data.uraniumTu, c.data.id);
  }
});

test('fish only if coastal, even if the data had some', () => {
  for (const c of world.countries) if (!c.data.coastal) assert.equal(yearlyLimit(c, 'fishT'), 0, c.data.id);
  const coastal = get('chile');
  assert.ok(yearlyLimit(coastal, 'fishT') > 0);
  assert.equal(yearlyLimit({ ...coastal, data: { ...coastal.data, coastal: false } }, 'fishT'), 0);
});

test('known values in game units (1 unit of iron = 5 t, lithium = 5 kg)', () => {
  assert.equal(yearlyLimit(get('australia'), 'ironOreKt'), 196_400_000);
  assert.equal(yearlyLimit(get('chile'), 'lithiumT'), 9_780_000);
});

test('building limits extracts nothing: stocks and capacity stay 0', () => {
  for (const c of world.countries) {
    yearlyLimits(c);
    for (const k of resourceKeys) {
      assert.equal(c.stocks[k], 0);
      assert.equal(c.extractionCapacity[k], 0);
    }
  }
});
