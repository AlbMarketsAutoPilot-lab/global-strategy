import { test } from 'node:test';
import assert from 'node:assert/strict';
import { playedGame, testSeed } from '../src/dev/planned-turn.ts';
import { map140 } from '../src/maps/map140.ts';
import { shapes } from '../src/page/shapes.ts';
import { countryViews, worldView } from '../src/page/view.ts';

test('the test page has one shape for each of the 140 countries', () => {
  assert.deepEqual(Object.keys(shapes), map140.map((c) => c.id));
  for (const [id, path] of Object.entries(shapes)) assert.match(path, /^(M-?\d+,-?\d+l[-\d, ]+z)+$/, id);
});

test('the numbers of the test page come unchanged from the game', () => {
  const game = playedGame(testSeed, true);
  game.play();
  const views = countryViews(game.state);
  const w = worldView(game.state);
  let [gdp, money, people] = [0, 0, 0];
  game.state.countries.forEach((c, i) => {
    const v = views[i];
    const population = c.people.children + c.people.workingAge + c.people.elderly;
    gdp += c.gdp;
    money += c.money;
    people += population;
    assert.deepEqual([v.id, v.population, v.gdp, v.gdpPerPerson, v.own?.reserve, v.own?.happiness, v.own?.unemployment, v.own?.foodMissing, v.own?.output],
      [c.data.id, population, c.gdp, c.gdp / population, c.money, c.happiness, c.unemploymentRate, c.food.shortage, c.output]);
  });
  assert.deepEqual([w.gdp, w.reserve, w.population], [gdp, money, people]);
});
