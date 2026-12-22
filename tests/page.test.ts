import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forceMember } from '../src/dev/forced-members.ts';
import { playedGame, testSeed, turnsToKeep } from '../src/dev/planned-turn.ts';
import type { GameState } from '../src/game/state.ts';
import { map140 } from '../src/maps/map140.ts';
import { shapes } from '../src/page/shapes.ts';
import { allianceColourCount, allianceColours, allianceViews, areNeighbours, countryViews, worldView } from '../src/page/view.ts';

test('the test page has one shape for each of the 140 countries', () => {
  assert.deepEqual(Object.keys(shapes), map140.map((c) => c.id));
  for (const [id, path] of Object.entries(shapes)) assert.match(path, /^(M-?\d+,-?\d+l[-\d, ]+z)+$/, id);
});

test('the numbers of the test page come unchanged from the game', () => {
  const game = playedGame(testSeed, true);
  game.play();
  const views = countryViews(game.state);
  const w = worldView(views);
  let [gdp, money, people] = [0, 0, 0];
  game.state.countries.forEach((c, i) => {
    const v = views[i];
    const population = c.people.children + c.people.workingAge + c.people.elderly;
    gdp += c.gdp;
    money += c.money;
    people += population;
    assert.deepEqual([v.id, v.population, v.gdp, v.gdpPerPerson, v.reserve, v.happiness, v.unemployment, v.foodMissing, v.output],
      [c.data.id, population, c.gdp, c.gdp / population, c.money, c.happiness, c.unemploymentRate, c.food.shortage, c.output]);
  });
  assert.deepEqual([w.gdp, w.reserve, w.population], [gdp, money, people]);
});

/** Plays 20 turns and gives the world's numbers as the page shows them: billions, billions, millions. */
function rounded(g: GameState): number[] {
  const w = worldView(countryViews(g));
  return [Math.round(w.gdp / 1e9), Math.round(w.reserve / 1e9), Math.round(w.population / 1e6)];
}

test('without the alliance game the page shows the known values and no alliances', () => {
  const game = playedGame(testSeed, true);
  for (let i = 0; i < 20; i++) game.play();
  assert.deepEqual(rounded(game.state), [8916, 313, 8897]);
  assert.deepEqual(allianceViews(game.state, allianceColours(game.state, {})), []);
  assert.ok(countryViews(game.state).every((c) => c.alliancePaid === 0 && c.allianceReturned === 0));
});

test('the game with alliances: known values, colours, members and payments', () => {
  const game = playedGame(testSeed, true, turnsToKeep, true);
  let colours: Record<string, number> = {};
  for (let i = 0; i < 20; i++) {
    game.play();
    const g = game.state;
    const old = colours;
    colours = allianceColours(g, old);
    assert.deepEqual(Object.keys(colours).sort(), g.alliances.map((a) => a.id).sort());
    for (const a of g.alliances) {
      assert.ok(colours[a.id] >= 0 && colours[a.id] < allianceColourCount);
      if (old[a.id] !== undefined) assert.equal(colours[a.id], old[a.id], `${a.id} keeps its colour`);
      for (const b of g.alliances) if (a !== b && areNeighbours(g, a, b)) assert.notEqual(colours[a.id], colours[b.id], `${a.id} and ${b.id}, turn ${i + 1}`);
    }
    const views = countryViews(g);
    let paid = 0;
    let returned = 0;
    for (const m of g.ledger.moves) {
      if (m.turn !== i + 1 || m.kind !== 'money') continue;
      if (m.to.startsWith('alliance.')) paid += m.amount;
      if (m.from.startsWith('alliance.') && !m.to.startsWith('outside.')) returned += m.amount;
    }
    assert.equal(views.reduce((x, c) => x + c.alliancePaid, 0), paid);
    assert.equal(views.reduce((x, c) => x + c.allianceReturned, 0), returned);
  }
  const g = game.state;
  const list = allianceViews(g, colours);
  assert.deepEqual(rounded(g).slice(0, 2), [9282, 452]);
  assert.deepEqual([list.length, list.reduce((x, a) => x + a.members.length, 0)], [12, 29]);
  for (const a of list) {
    assert.equal(a.members[0].id, a.leaderId);
    assert.equal(a.id, `${a.leaderId}-${a.sinceTurn}`);
    assert.equal(a.gdp, a.members.reduce((x, m) => x + (g.countries.find((c) => c.data.id === m.id)?.gdp ?? 0), 0));
    for (const m of a.members) assert.equal(g.countries.find((c) => c.data.id === m.id)?.allianceId, a.id);
  }
});

test('a forced member is shown as forced', () => {
  const g = playedGame(testSeed, true).state;
  forceMember(g, 'france', 'spain');
  assert.deepEqual(allianceViews(g, allianceColours(g, {}))[0].members, [{ id: 'france', type: 'voluntary' }, { id: 'spain', type: 'forced' }]);
});
