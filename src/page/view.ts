// The numbers of a game position that the test page shows (Phase 8b). It only reads the game.
import type { GameState } from '../game/state.ts';
import { subBranchKeys, type CountryState } from '../game/world-turn1.ts';
import type { CountryView, WarView, WorldView } from './messages.ts';

function countryView(c: CountryState): CountryView {
  const population = c.people.children + c.people.workingAge + c.people.elderly;
  const levels: CountryView['levels'] = [];
  for (const name of subBranchKeys) {
    const level = c.research.level[name] ?? 0;
    if (level > 0) levels.push({ name, level });
  }
  levels.sort((a, b) => b.level - a.level);
  return {
    id: c.data.id, name: c.data.name, population, gdp: c.gdp, gdpPerPerson: c.gdp / population, reserve: c.money,
    taxRate: c.taxRate, unemployment: c.unemploymentRate, foodMissing: c.food.shortage, happiness: c.happiness,
    servicesPerPerson: c.servicesPerPerson, system: c.system, science: c.science, levels, output: { ...c.output },
  };
}

export const countryViews = (g: GameState): CountryView[] => g.countries.map(countryView);

export function worldView(countries: readonly CountryView[]): WorldView {
  const w: WorldView = { gdp: 0, population: 0, reserve: 0, happiness: 0 };
  for (const c of countries) {
    w.gdp += c.gdp;
    w.population += c.population;
    w.reserve += c.reserve;
    w.happiness += c.happiness / countries.length;
  }
  return w;
}

export const warViews = (g: GameState): WarView[] => Object.values(g.wars).map((w) => ({ attacker: w.attacker, defender: w.defender, sinceTurn: w.sinceTurn, front: w.front }));
