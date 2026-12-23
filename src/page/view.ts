// The numbers of a game position that the test page shows (Phase 8b; Phase 12 step 5). It only reads the game. When a country is
// played, the page gets of the others only what that country knows (knowledge.ts): nothing else leaves this file.
import type { Player } from '../dev/player.ts';
import { soldiersFor, soldiersOf } from '../game/force-terms.ts';
import { forceProblem, forceSplit } from '../game/forces.ts';
import { publicData, reportsOf, type SpyReport } from '../game/knowledge.ts';
import { yearlyReport } from '../game/report.ts';
import { spyingUses } from '../game/spying.ts';
import type { GameState } from '../game/state.ts';
import { areNeighbours } from '../game/trade.ts';
import { offerIn, planProblem, warOf } from '../game/war-terms.ts';
import { declareRefusal, warOrderRefusal } from '../game/wars.ts';
import { forceKeys, subBranchKeys, type CountryState, type ForceKey } from '../game/world-turn1.ts';
import type { CountryView, OwnView, PlayerView, WarView, WorldView } from './messages.ts';

const populationOf = (c: CountryState): number => c.people.children + c.people.workingAge + c.people.elderly;

function ownView(c: CountryState): OwnView {
  const levels: OwnView['levels'] = [];
  for (const name of subBranchKeys) {
    const level = c.research.level[name] ?? 0;
    if (level > 0) levels.push({ name, level });
  }
  levels.sort((a, b) => b.level - a.level);
  return {
    reserve: c.money, happiness: c.happiness, unemployment: c.unemploymentRate, foodMissing: c.food.shortage,
    servicesPerPerson: c.servicesPerPerson, science: c.science, levels, output: { ...c.output },
  };
}

function countryView(g: GameState, c: CountryState, viewer: string | null, reports: Map<string, SpyReport>): CountryView {
  const { id, name } = c.data;
  const { population, gdp, taxRate, system, relations: _r, ...known } = publicData(g, id);
  return { id, name, population, gdp, gdpPerPerson: gdp / population, taxRate, system, known,
    own: viewer === null || viewer === id ? ownView(c) : null, report: reports.get(id) ?? null };
}

/** All countries as `viewer` knows them; null = everything. */
export function countryViews(g: GameState, viewer: string | null = null): CountryView[] {
  const reports = viewer === null ? new Map<string, SpyReport>() : reportsOf(g, viewer);
  return g.countries.map((c) => countryView(g, c, viewer, reports));
}

export function worldView(g: GameState): WorldView {
  const w: WorldView = { gdp: 0, population: 0, reserve: 0, happiness: 0 };
  for (const c of g.countries) {
    w.gdp += c.gdp;
    w.population += populationOf(c);
    w.reserve += c.money;
    w.happiness += c.happiness / g.countries.length;
  }
  return w;
}

export const warViews = (g: GameState): WarView[] => Object.values(g.wars).map((w) => ({ attacker: w.attacker, defender: w.defender, sinceTurn: w.sinceTurn, front: w.front }));

export function playerView(g: GameState, player: Player): PlayerView | null {
  const { id } = player;
  const c = g.countries.find((x) => x.data.id === id);
  if (id === null || c === undefined) return null;
  const war = warOf(g, id);
  const last = g.turn > 1 ? yearlyReport(g, g.turn - 1, id) : null;
  const plan = (p: 'fastAttack' | 'bombing' | 'strongDefence'): string => planProblem(p, c.forces, g.settings);
  return {
    id, defenceShare: c.departmentShares.defence, forceSplit: forceSplit(c), forces: { ...c.forces },
    usable: Object.fromEntries(forceKeys.map((k) => [k, forceProblem(c, k) === ''])) as Record<ForceKey, boolean>,
    soldiers: soldiersOf(c), soldiersNeeded: soldiersFor(c.forces, g.settings),
    spiesOn: Object.keys(c.spyingShares).filter((k) => c.spyingShares[k] > 0 && !(spyingUses as readonly string[]).includes(k)),
    declare: Object.fromEntries(g.countries.filter((x) => x !== c && areNeighbours(c, x)).map((x) => [x.data.id, declareRefusal(g, id, x.data.id)])),
    plans: { fastAttack: plan('fastAttack'), bombing: plan('bombing'), strongDefence: plan('strongDefence') },
    missiles: warOrderRefusal(g, c, { plan: 'strongDefence', missiles: true }),
    war: war === null ? null : { enemy: war.attacker === id ? war.defender : war.attacker, offer: offerIn(war) },
    refused: [...player.refused],
    year: last === null ? null : { army: last.army, wars: last.wars, peaces: last.peaces, warOrder: last.warOrder, spying: last.spying },
  };
}
