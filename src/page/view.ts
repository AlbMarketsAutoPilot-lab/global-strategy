// The numbers of a game position that the test page shows (Phase 8b; Phase 12 step 5). It only reads the game. When a country is
// played, the page gets of the others only what that country knows (knowledge.ts), by spies and by its satellites: nothing else leaves this file.
import { researchTowards, type Player } from '../dev/player.ts';
import { soldiersFor, soldiersOf, type Forces } from '../game/force-terms.ts';
import { forceProblem, forceSplit } from '../game/forces.ts';
import { defenceReport, type Emergency } from '../game/generals.ts';
import { knownAbout, publicData, reportsOf, satelliteView, type SatelliteView, type SpyReport } from '../game/knowledge.ts';
import { yearlyReport } from '../game/report.ts';
import { spyingUses } from '../game/spying.ts';
import { needOf } from '../game/supplies.ts';
import { ranking } from '../game/score.ts';
import { sharesOf } from '../game/sharing.ts';
import { satelliteProblem, satelliteUpkeep } from '../game/satellite-terms.ts';
import type { GameState } from '../game/state.ts';
import { areNeighbours } from '../game/trade.ts';
import { lastStand, bySea, landHolder, moraleOf, moraleParts, offerIn, planNumber, planProblem, ready, sentUnits, warOf, wearyPoints } from '../game/war-terms.ts';
import { declareRefusal, warOrderRefusal } from '../game/wars.ts';
import { forceKeys, subBranchKeys, type CountryState, type ForceKey } from '../game/world-turn1.ts';
import type { ArmyView, CountryView, OwnView, PlayerView, PositionView, WarView, WorldView } from './messages.ts';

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
  return { id, name, population, gdp, gdpPerPerson: gdp / population, taxRate, system, known, qualityOfLife: c.qualityOfLife,
    own: viewer === null || viewer === id ? ownView(c) : null, report: reports.get(id) ?? null, seen: viewer === null ? null : satelliteView(g, viewer, id) };
}

/** All countries as `viewer` knows them; null = everything. */
export function countryViews(g: GameState, viewer: string | null = null): CountryView[] {
  const reports = viewer === null ? new Map<string, SpyReport>() : reportsOf(g, viewer);
  return g.countries.map((c) => countryView(g, c, viewer, reports));
}

/** The fair score of all countries: the total and the place are public, the parts only of the own country, or all when nobody plays. */
export const rankingView = (g: GameState, viewer: string | null): PositionView['ranking'] => (g.turn === 1 ? [] : ranking(g).map((x) => (viewer === null || viewer === x.id ? x : { ...x, parts: null })));

/** Who has the land of the conquered countries now. */
export const conqueredView = (g: GameState): PositionView['conquered'] => Object.fromEntries(Object.entries(g.conquered).map(([id, x]) => [id, { by: x.by, turn: x.turn, byWar: x.byWar === 1 }]));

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

/** The attack order in last turn's log: the shares of the forces that attack. */
function lastShares(g: GameState, id: string): Forces {
  const e = g.calcLog.entries.find((x) => x.rule === 'warPlan' && x.subject === id && x.turn === g.turn - 1);
  return Object.fromEntries(forceKeys.map((k) => [k, e?.result[`attack.${k}`] ?? 1])) as Forces;
}

/** An army from the numbers a country knows. Morale is the rule of the game; of an enemy only what the report shows is in it. `shares` = what
 *  attacks of its forces, null = it defends itself. */
function armyView(g: GameState, known: Pick<SpyReport, 'forces' | 'soldiers' | 'satellites' | 'levels' | 'happiness'>, c: CountryState, won: boolean, own: boolean, shares: Forces | null, sea: boolean, reportTurn: number | null, seen: SatelliteView | null): ArmyView {
  const { land, air, sea: ships, space } = known.levels;
  const supply = own && shares !== null ? g.calcLog.entries.find((x) => x.rule === 'warSupplies' && x.subject === c.data.id && x.turn === g.turn - 1)?.result.supply ?? 1 : 1;
  const parts = moraleParts({ research: { ...c.research, level: known.levels }, happiness: known.happiness, warYears: own ? c.warYears : 0, system: c.system }, won, g.settings, supply);
  const { forces, satellites } = seen?.exact ? seen : known; // exact numbers of now are better than those of the report
  return { forces: { ...forces }, satellites, sight: seen?.exact ? 'exact' : null, attacking: shares === null ? null : sentUnits(forces, shares, sea), soldiers: known.soldiers, levels: { land, air, sea: ships, space }, reportTurn,
    morale: moraleOf(parts, g.settings), parts: own ? parts : { ...parts, weariness: null, supplies: null } };
}

/** All wars as `viewer` knows them; null = everything. Its own army is known in full, others only by a valid spy report. */
export function warViews(g: GameState, viewer: string | null = null): WarView[] {
  const reports = viewer === null ? null : reportsOf(g, viewer);
  return Object.values(g.wars).map((w) => {
    const army = (id: string, number: number): ArmyView | null => {
      const all = reports === null || id === viewer;
      const report = all ? knownAbout(g, id, id).report : reports.get(id);
      const seen = all || viewer === null ? null : satelliteView(g, viewer, id);
      if (!report) return seen === null ? null : { forces: { ...seen.forces }, satellites: seen.satellites, sight: seen.exact ? 'exact' : 'rounded', attacking: null, soldiers: null, morale: null, parts: null, levels: null, reportTurn: null };
      const c = g.countries.find((x) => x.data.id === id) as CountryState;
      const attacks = (landHolder(w) ?? w.attacker) === id;
      const shares = !attacks ? null : all ? lastShares(g, id) : { ...lastShares(g, ''), ...(report as SpyReport).attack };
      return armyView(g, report, c, w.winner === number, all, shares, overSea, all ? null : (report as SpyReport).turn, seen);
    };
    const overSea = bySea(g.countries.find((c) => c.data.id === w.attacker) as CountryState, w.defender);
    const e = g.calcLog.entries.find((x) => x.rule === 'battle' && x.turn === g.turn - 1 && x.note?.split(':')[0] === `${w.attacker} and ${w.defender}`);
    const abroad = e?.inputs.abroad === 2 ? w.defender : w.attacker;
    return {
      attacker: w.attacker, defender: w.defender, sinceTurn: w.sinceTurn, front: w.front, bySea: overSea,
      armies: { attacker: army(w.attacker, 1), defender: army(w.defender, 2) },
      battle: e === undefined ? null : {
        bombing: [[w.attacker, e.inputs.attackerPlan], [w.defender, e.inputs.defenderPlan]].filter(([, plan]) => plan === planNumber('bombing')).map(([id]) => id as string),
        // Landing is only seen when it took or held ground.
        crossed: e.inputs.abroad !== undefined && (e.inputs.frontBefore !== 0 || e.result.front !== 0) ? abroad : null,
      },
    };
  });
}

/** `ask`: the minister asks about the borders (ministerAsks in player.ts); `emergencies`: those of the Minister of Defence to show now (newEmergencies). */
export function playerView(g: GameState, player: Player, ask = false, emergencies: Emergency[] = []): PlayerView | null {
  const { id } = player;
  const c = g.countries.find((x) => x.data.id === id);
  if (id === null || c === undefined) return null;
  const war = warOf(g, id);
  const orbit = g.settings.civilSatellites;
  const last = g.turn > 1 ? yearlyReport(g, g.turn - 1, id) : null;
  const plan = (p: 'fastAttack' | 'bombing' | 'strongDefence'): string => planProblem(p, c.forces, g.settings);
  return {
    id, defenceShare: c.departmentShares.defence, forceSplit: forceSplit(c), forces: { ...c.forces },
    usable: Object.fromEntries(forceKeys.map((k) => [k, forceProblem(c, k) === ''])) as Record<ForceKey, boolean>,
    soldiers: soldiersOf(c), soldiersNeeded: soldiersFor(c.forces, g.settings),
    satellites: { now: c.milSatellites, goal: c.milSatelliteGoal, problem: satelliteProblem(c, g.settings), price: g.settings.satellites.price, upkeep: satelliteUpkeep(g.settings), researching: researchTowards(c).military,
      shares: sharesOf(g, id).map((x) => ({ with: x.receiver, price: x.price, open: x.status === 1 })), highestPrice: g.settings.satelliteSharing.highestPrice },
    atomic: { survival: lastStand(g, id), now: c.atomicBombs, goal: c.atomicBombGoal, problem: satelliteProblem(c, g.settings, 'atomic'), price: g.settings.atomicBombs.price, upkeep: satelliteUpkeep(g.settings, 'atomic'), researching: researchTowards(c).atomic, retaliation: c.retaliation,
      penalty: { relation: g.settings.atomicBombs.relationPenalty, relationTurns: g.settings.atomicBombs.relationTurns, happiness: g.settings.atomicBombs.unhappiness, happinessTurns: g.settings.atomicBombs.unhappyTurns, sanctionTurns: g.settings.atomicBombs.sanctionTurns } },
    civil: { now: c.civilSatellites, goal: c.civilSatelliteGoal, problem: satelliteProblem(c, g.settings, 'civil'), price: orbit.price, upkeep: satelliteUpkeep(g.settings, 'civil'), researching: researchTowards(c).civil,
      shares: sharesOf(g, id, 'civil').map((x) => ({ with: x.receiver, price: x.price, open: x.status === 1 })), highestPrice: g.settings.satelliteSharing.highestPrice,
      from: Object.values(g.civilShares).filter((x) => x.receiver === id).map((x) => ({ with: x.giver, price: x.price, open: x.status === 1 })), helping: c.civilBenefit,
      mostCounted: orbit.mostCounted, food: orbit.food, output: orbit.output, transport: orbit.transport },
    spiesOn: Object.keys(c.spyingShares).filter((k) => c.spyingShares[k] > 0 && !(spyingUses as readonly string[]).includes(k)),
    declare: Object.fromEntries(g.countries.filter((x) => x !== c && areNeighbours(c, x)).map((x) => [x.data.id, declareRefusal(g, id, x.data.id)])),
    plans: { fastAttack: plan('fastAttack'), bombing: plan('bombing'), strongDefence: plan('strongDefence') },
    missiles: warOrderRefusal(g, c, { plan: 'strongDefence', missiles: true }),
    war: war === null ? null : { enemy: war.attacker === id ? war.defender : war.attacker, bySea: bySea(c, war.attacker === id ? war.defender : war.attacker), offer: offerIn(war), abroad: landHolder(war) },
    absorbAfter: g.settings.loans.absorbAfter,
    borders: { closed: c.bordersClosed === 1, ask, ...g.settings.immigration },
    weariness: { years: c.warYears, points: wearyPoints(c, g.settings) },
    attackShares: lastShares(g, id),
    attackNeeds: war === null ? null : (({ food, oil }) => ({ food, oil, oilInStock: c.stocks.oilKbd }))(needOf(g, c, sentUnits(ready(g, c), lastShares(g, ''), bySea(c, war.attacker === id ? war.defender : war.attacker)))),
    defence: last === null ? null : defenceReport(g, id, last), emergencies,
    refused: [...player.refused],
    year: last === null ? null : { army: last.army, wars: last.wars, peaces: last.peaces, warOrder: last.warOrder, spying: last.spying, supplies: last.supplies, oilForAttack: last.oilForAttack, satellites: last.satellites, civilSatellites: last.civilSatellites, atomicBombs: last.atomicBombs, migration: last.migration, conquests: last.conquests, loans: last.loans, regions: last.regions },
  };
}
