import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTurn1World, splitWhole, splitWorkers, resourceKeys, capitalKeys } from '../src/game/world-turn1.ts';
import { economicSectorKeys } from '../src/game/ledger.ts';
import { settings } from '../src/game/settings.ts';
import { countries140 } from '../src/data/countries140.ts';
import { map140 } from '../src/maps/map140.ts';
import { sea140 } from '../src/maps/sea140.ts';
import { distanceKm } from '../src/maps/distance.ts';

const world = buildTurn1World();
const byId = new Map(world.countries.map((c) => [c.data.id, c]));

test('turn 1, 140 countries, real data copied unchanged', () => {
  assert.equal(world.turn, 1);
  assert.equal(world.countries.length, 140);
  world.countries.forEach((c, i) => assert.deepEqual(c.data, countries140[i]));
});

test('settings shares add up to 1', () => {
  const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum(settings.ageSplit) - 1) < 1e-12);
  assert.ok(Math.abs(sum(settings.skillSplit) - 1) < 1e-12);
});

test('neighbours match the maps, go both ways, and carry the centre distance', () => {
  const land = new Map(map140.map((m) => [m.id, m.landNeighbours]));
  const sea = new Map(sea140.map((s) => [s.id, s.seaNeighbours]));
  for (const c of world.countries) {
    const id = c.data.id;
    assert.deepEqual(c.landNeighbours.map((n) => n.id), land.get(id));
    assert.deepEqual(c.seaNeighbours.map((n) => n.id), sea.get(id));
    for (const n of [...c.landNeighbours, ...c.seaNeighbours]) {
      assert.equal(n.km, distanceKm(id, n.id));
      assert.ok(Number.isFinite(n.km) && n.km >= 0);
      const back = byId.get(n.id)!;
      assert.ok([...back.landNeighbours, ...back.seaNeighbours].some((m) => m.id === id), `${id} – ${n.id} one-way`);
    }
  }
});

test('age groups add up to the population; workforce and workers add up', () => {
  for (const c of world.countries) {
    const p = c.people;
    assert.equal(p.children + p.workingAge + p.elderly, c.data.population, c.data.id);
    assert.equal(c.workforce, Math.round(p.workingAge * settings.workforceShare));
    const w = c.workers;
    assert.equal(w.unskilled + w.skilled + w.expert, c.workforce, c.data.id);
    for (const v of [p.children, p.workingAge, p.elderly, w.unskilled, w.skilled, w.expert]) assert.ok(Number.isInteger(v) && v >= 0);
  }
});

test('section 8 example: 6,522,723 working age → 4,565,906 workforce → 4,063,656 / 456,591 / 45,659', () => {
  const workforce = Math.round(6522723 * settings.workforceShare);
  assert.equal(workforce, 4565906);
  assert.deepEqual(splitWorkers(workforce), { unskilled: 4063656, skilled: 456591, expert: 45659 });
  assert.deepEqual(splitWhole(10000000, [0.25, 0.65, 0.10]), [2500000, 6500000, 1000000]);
});

test('GDP, industry, infrastructure, science, military, culture, influence, unemployment and extraction start at 0', () => {
  for (const c of world.countries) {
    for (const v of [c.gdp, c.resourceSales, c.peopleMoney, c.industry, c.infrastructure, c.science, c.military, c.culture, c.diplomaticInfluence, c.unemployed, c.unemploymentRate, c.servicesPerPerson]) assert.equal(v, 0);
    assert.deepEqual(c.research, { level: {}, points: {}, share: {} });
    assert.deepEqual(Object.keys(c.extractionCapacity), [...resourceKeys]);
    for (const k of resourceKeys) assert.equal(c.extractionCapacity[k], 0);
  }
});

test('output and capital are 0 in every economic sector; mining has none of its own (its capital is the extraction capacity)', () => {
  assert.deepEqual([...capitalKeys, 'mining'].sort(), [...economicSectorKeys].sort());
  for (const c of world.countries) {
    for (const k of economicSectorKeys) assert.equal(c.output[k], 0);
    assert.deepEqual(Object.keys(c.capital), [...capitalKeys]);
    for (const k of capitalKeys) assert.equal(c.capital[k], 0);
  }
});

test('no relationships, alliances or loans', () => {
  for (const c of world.countries) {
    assert.deepEqual([c.relationships, c.loans, c.allianceId], [[], [], null]);
  }
});
