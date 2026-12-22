// The numbers of a game position that the test page shows (Phase 8b). It only reads the game.
import { bordersAlliance } from '../game/alliances.ts';
import { contributionReason, incomeShareReason, returnReason } from '../game/calclog.ts';
import type { AllianceState, GameState } from '../game/state.ts';
import { subBranchKeys, type CountryState } from '../game/world-turn1.ts';
import type { AllianceView, CountryView, WorldView } from './messages.ts';

/** How many colours the page has for alliances (main.ts). */
export const allianceColourCount = 8;

/** What each country paid to an alliance in the last turn played and got back, from the log. */
function allianceMoney(g: GameState): { paid: Map<string, number>; returned: Map<string, number> } {
  const out = { paid: new Map<string, number>(), returned: new Map<string, number>() };
  const { moves } = g.ledger;
  const add = (to: Map<string, number>, account: string, amount: number): void => {
    const id = account.slice(0, account.indexOf('.'));
    to.set(id, (to.get(id) ?? 0) + amount);
  };
  for (let i = moves.length - 1; i >= 0 && moves[i].turn === g.turn - 1; i--) {
    const m = moves[i];
    if (m.reason === contributionReason) add(out.paid, m.from, m.amount);
    if (m.reason === returnReason || m.reason === incomeShareReason) add(out.returned, m.to, m.amount);
  }
  return out;
}

function countryView(c: CountryState, paid: number, returned: number): CountryView {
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
    servicesPerPerson: c.servicesPerPerson, system: c.system, science: c.science, levels, output: { ...c.output }, alliancePaid: paid, allianceReturned: returned,
  };
}

export function countryViews(g: GameState): CountryView[] {
  const { paid, returned } = allianceMoney(g);
  return g.countries.map((c) => countryView(c, paid.get(c.data.id) ?? 0, returned.get(c.data.id) ?? 0));
}

/** The colour of every alliance of today: an old one keeps its colour, a new one gets a colour that no alliance beside it (by land
 *  or sea) has, if there is one, and of those the least used. */
export function allianceColours(g: GameState, before: Readonly<Record<string, number>>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const a of g.alliances) if (before[a.id] !== undefined) out[a.id] = before[a.id];
  for (const a of g.alliances) {
    if (out[a.id] !== undefined) continue;
    const used = new Array<number>(allianceColourCount).fill(0);
    for (const b of g.alliances) {
      const colour = out[b.id];
      if (colour !== undefined) used[colour] += areNeighbours(g, a, b) ? 1000 : 1;
    }
    out[a.id] = used.indexOf(Math.min(...used));
  }
  return out;
}

/** Whether a member of one alliance borders a member of the other, by land or sea. */
export function areNeighbours(g: GameState, a: AllianceState, b: AllianceState): boolean {
  const leader = g.countries.find((c) => c.data.id === a.leaderId) as CountryState;
  return b.members.some((m) => bordersAlliance(g, leader, m.countryId));
}

export function allianceViews(g: GameState, colours: Readonly<Record<string, number>>): AllianceView[] {
  const byId = new Map(g.countries.map((c) => [c.data.id, c]));
  const country = (id: string): CountryState => byId.get(id) as CountryState;
  return g.alliances.map((a) => ({
    id: a.id, leaderId: a.leaderId, sinceTurn: Number(a.id.slice(a.id.lastIndexOf('-') + 1)), colour: colours[a.id],
    members: a.members.map((m) => ({ id: m.countryId, type: m.type }))
      .sort((x, y) => Number(y.id === a.leaderId) - Number(x.id === a.leaderId) || country(x.id).data.name.localeCompare(country(y.id).data.name, 'en')),
    gdp: a.members.reduce((x, m) => x + country(m.countryId).gdp, 0),
  })).sort((x, y) => y.gdp - x.gdp);
}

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
