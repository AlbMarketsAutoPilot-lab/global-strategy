// The numbers of a game position that the test page shows (Phase 8b; Phase 12 step 5). It only reads the game. When a country is
// played, the page gets of the others only what that country knows (knowledge.ts), by spies and by its satellites: nothing else leaves this file.
import { researchTowards, type Player } from '../dev/player.ts';
import { soldiersFor, soldiersOf, type Forces } from '../game/force-terms.ts';
import { forceProblem, forceSplit } from '../game/forces.ts';
import { defenceReports, partAt, type Emergency } from '../game/generals.ts';
import { partnerTroops, knownAbout, publicData, reportsOf, satelliteView, type SatelliteView, type SpyReport } from '../game/knowledge.ts';
import { yearlyReport } from '../game/report.ts';
import { spyingUses } from '../game/spying.ts';
import { needOf } from '../game/supplies.ts';
import { ranking } from '../game/score.ts';
import { sharesOf } from '../game/sharing.ts';
import { satelliteProblem, satelliteUpkeep } from '../game/satellite-terms.ts';
import type { GameState } from '../game/state.ts';
import { areNeighbours } from '../game/trade.ts';
import { askRefusal } from '../game/war-questions.ts';
import { questionOf } from '../game/question-terms.ts';
import { protectorOf, vassalsOf } from '../game/vassal-terms.ts';
import { startRefusal, type VassalRole } from '../game/vassals.ts';
import { attackShares, enemiesOf, frontsOf, helperOf, supporterOf, landHolder, lastSplit, lastStand, moraleOf, moraleParts, offerIn, oldestWar, planNumber, planProblem, ready, seaWar, sentUnits, unitsAt, wearyPoints, warBetween, type Front } from '../game/war-terms.ts';
import { allianceBetween, allianceTypes, allyOf } from '../game/alliance-terms.ts';
import { allianceRefusal } from '../game/alliances.ts';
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
    own: viewer === null || viewer === id ? ownView(c) : null, report: id === viewer ? null : reports.get(id) ?? null, seen: viewer === null ? null : satelliteView(g, viewer, id) };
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

/** The attack order in last turn's log: the shares of the forces that attack, at one front or, without it, as said for all. */
function lastShares(g: GameState, id: string, front?: Pick<Front, 'key' | 'side'>): Forces {
  return attackShares(g.turn > 1 ? { ...g, turn: g.turn - 1 } : g, id, front);
}

/** An army from the numbers a country knows. Morale is the rule of the game; of an enemy only what the report shows is in it. `shares` = what
 *  attacks of its forces, null = it defends itself. `at` = the part of all units that is at this front. */
function armyView(g: GameState, known: Pick<SpyReport, 'forces' | 'soldiers' | 'satellites' | 'levels' | 'happiness'>, c: CountryState, won: boolean, own: boolean, shares: Forces | null, sea: boolean, reportTurn: number | null, seen: SatelliteView | null, at: (units: Forces) => Forces, share: number): ArmyView {
  const { land, air, sea: ships, space } = known.levels;
  const supply = own && shares !== null ? g.calcLog.entries.find((x) => x.rule === 'warSupplies' && x.subject === c.data.id && x.turn === g.turn - 1)?.result.supply ?? 1 : 1;
  const parts = moraleParts({ research: { ...c.research, level: known.levels }, happiness: known.happiness, warYears: own ? c.warYears : 0, defeatYears: c.defeatYears, system: c.system }, won, g.settings, supply);
  const { forces: all, satellites } = seen?.exact ? seen : known; // exact numbers of now are better than those of the report
  const forces = at(all);
  return { share, forces, satellites, sight: seen?.exact ? 'exact' : null, attacking: shares === null ? null : sentUnits(forces, shares, sea), soldiers: known.soldiers, levels: { land, air, sea: ships, space }, reportTurn,
    morale: moraleOf(parts, g.settings), parts: own ? parts : { ...parts, weariness: null, supplies: null } };
}

/** All wars as `viewer` knows them; null = everything. Its own army is known in full, others only by a valid spy report or satellites, and the
 *  troops of a partner at the common front. */
export function warViews(g: GameState, viewer: string | null = null): WarView[] {
  const reports = viewer === null ? null : reportsOf(g, viewer);
  return Object.values(g.wars).map((w) => {
    const partner = viewer === null ? null : partnerTroops(g, viewer, w);
    const army = (id: string, number: number): ArmyView | null => {
      const f = frontsOf(g, id).find((x) => x.war === w) as Front;
      const all = reports === null || id === viewer;
      const report = all ? knownAbout(g, id, id).report : reports.get(id);
      const seen = all || viewer === null ? null : satelliteView(g, viewer, id);
      const split = lastSplit(g, id);
      // The own part is known; of others the page shows the same guess as the minister uses.
      const share = all ? split[f.key] ?? 1 : partAt(g, id, w, (report as SpyReport | undefined) ?? null);
      const at = (units: Forces): Forces => (all ? unitsAt(g, id, units, f, split) : share === 1 ? { ...units } : Object.fromEntries(forceKeys.map((k) => [k, Math.floor(units[k] * share + 1e-9)])) as Forces);
      const nothing = { soldiers: null, morale: null, parts: null, levels: null, reportTurn: null };
      if (partner?.id === id) return { share: 1, forces: partner.forces, satellites: seen?.satellites ?? 0, sight: 'exact', attacking: null, ...nothing };
      if (!report) return seen === null ? null : { share, forces: at(seen.forces), satellites: seen.satellites, sight: seen.exact ? 'exact' : 'rounded', attacking: null, ...nothing };
      const c = g.countries.find((x) => x.data.id === id) as CountryState;
      const attacks = (landHolder(w) ?? w.attacker) === (f.side === 2 ? w.defender : f.side === 3 ? w.attacker : id);
      const said = all ? lastShares(g, id, f) : { ...lastShares(g, '', f), ...(f.side >= 2 ? {} : (report as SpyReport).attack), ...(report as SpyReport).fronts[f.key]?.attack };
      return armyView(g, report, c, w.winner === number, all, attacks ? said : null, overSea, all ? null : (report as SpyReport).turn, seen, at, share);
    };
    const overSea = seaWar(g, w);
    const e = g.calcLog.entries.find((x) => x.rule === 'battle' && x.turn === g.turn - 1 && x.note?.split(':')[0] === `${w.attacker} and ${w.defender}`);
    const abroad = e?.inputs.abroad === 2 ? w.defender : w.attacker;
    const [helper, supporter] = [helperOf(w), supporterOf(w)];
    return {
      attacker: w.attacker, defender: w.defender, helper, supporter, sinceTurn: w.sinceTurn, front: w.front, bySea: overSea,
      armies: { attacker: army(w.attacker, 1), defender: army(w.defender, 2), helper: helper === '' ? null : army(helper, 2), supporter: supporter === '' ? null : army(supporter, 1) },
      battle: e === undefined ? null : {
        bombing: [[w.attacker, e.inputs.attackerPlan], [w.defender, e.inputs.defenderPlan]].filter(([, plan]) => plan === planNumber('bombing')).map(([id]) => id as string),
        // Landing is only seen when it took or held ground.
        crossed: e.inputs.abroad !== undefined && (e.inputs.frontBefore !== 0 || e.result.front !== 0) ? abroad : null,
      },
    };
  });
}

/** What happens beside the war itself when `id` attacks `target`; '' = nothing. All of it is public. */
function warningBefore(g: GameState, id: string, target: string): string {
  const name = (x: string): string => g.countries.find((c) => c.data.id === x)?.data.name ?? x;
  const ally = allyOf(g, target, 'military');
  const protector = protectorOf(g, target);
  const lost = [...new Set([protector, ...allianceTypes.map((type) => allyOf(g, target, type))].filter((x): x is string => x !== null && allianceBetween(g, id, x) !== null && (x === protector || allianceBetween(g, id, x)?.type !== 'military')))];
  const old = oldestWar(g, target);
  const first = old === null ? '' : `${name(old.attacker === target ? old.defender : old.attacker)} is in an older war with it and would get the whole country. We would get no land. Without a tribute we would count as the loser: ${Math.round(g.settings.war.defeat.morale * 100)}% less morale for ${g.settings.war.defeat.years} years.`;
  return [first, protector !== null ? `${name(protector)} protects it and must fight against us.` : '', ally !== null ? `${name(ally)} has a Military alliance with it and must fight against us.` : '', lost.length > 0 ? `Our alliance with ${lost.map(name).join(' and ')} ends.` : ''].filter((x) => x !== '').join(' ');
}

/** `ask`: the minister asks about the borders (ministerAsks in player.ts); `emergencies`: those of the Minister of Defence to show now (newEmergencies). */
export function playerView(g: GameState, player: Player, ask = false, emergencies: Emergency[] = []): PlayerView | null {
  const { id } = player;
  const c = g.countries.find((x) => x.data.id === id);
  if (id === null || c === undefined) return null;
  const fronts = frontsOf(g, id);
  const split = lastSplit(g, id);
  const neighbours = g.countries.filter((x) => x !== c && areNeighbours(c, x)).map((x) => x.data.id);
  const ally = allyOf(g, id, 'military');
  const asked = Object.entries(g.alliances).find(([, a]) => a.status === 1 && a.type === 'military' && a.proposedBy === id)?.[0].split('|').find((x) => x !== id) ?? '';
  const orbit = g.settings.civilSatellites;
  const rounded = (text: string): string => text.replace(/-?\d+\.\d+/g, (n) => Number(n).toFixed(1));
  const wishes = Object.values(g.vassals).filter((v) => v.status === 1 && (v.protector === id || v.vassal === id)).map((v) => ({ by: v.proposedBy, with: v.protector === id ? v.vassal : v.protector, as: (v.protector === id ? 'protector' : 'vassal') as VassalRole }));
  const last = g.turn > 1 ? yearlyReport(g, g.turn - 1, id) : null;
  const plan = (p: 'fastAttack' | 'bombing' | 'strongDefence'): string => planProblem(p, c.forces, g.settings);
  return {
    id, defenceShare: c.departmentShares.defence, forceSplit: forceSplit(c), forces: { ...c.forces },
    usable: Object.fromEntries(forceKeys.map((k) => [k, forceProblem(c, k) === ''])) as Record<ForceKey, boolean>,
    soldiers: soldiersOf(c), soldiersNeeded: soldiersFor(c.forces, g.settings),
    satellites: { now: c.milSatellites, goal: c.milSatelliteGoal, problem: satelliteProblem(c, g.settings), price: g.settings.satellites.price, upkeep: satelliteUpkeep(g.settings), researching: researchTowards(c).military,
      shares: sharesOf(g, id).map((x) => ({ with: x.receiver, price: x.price, open: x.status === 1 })), highestPrice: g.settings.satelliteSharing.highestPrice },
    atomic: { survival: lastStand(g, id), survivalOn: fronts.filter((f) => f.side === 1 && lastStand(g, id, f.key)).map((f) => f.key), now: c.atomicBombs, goal: c.atomicBombGoal, problem: satelliteProblem(c, g.settings, 'atomic'), price: g.settings.atomicBombs.price, upkeep: satelliteUpkeep(g.settings, 'atomic'), researching: researchTowards(c).atomic, retaliation: c.retaliation,
      penalty: { relation: g.settings.atomicBombs.relationPenalty, relationTurns: g.settings.atomicBombs.relationTurns, happiness: g.settings.atomicBombs.unhappiness, happinessTurns: g.settings.atomicBombs.unhappyTurns, sanctionTurns: g.settings.atomicBombs.sanctionTurns } },
    civil: { now: c.civilSatellites, goal: c.civilSatelliteGoal, problem: satelliteProblem(c, g.settings, 'civil'), price: orbit.price, upkeep: satelliteUpkeep(g.settings, 'civil'), researching: researchTowards(c).civil,
      shares: sharesOf(g, id, 'civil').map((x) => ({ with: x.receiver, price: x.price, open: x.status === 1 })), highestPrice: g.settings.satelliteSharing.highestPrice,
      from: Object.values(g.civilShares).filter((x) => x.receiver === id).map((x) => ({ with: x.giver, price: x.price, open: x.status === 1 })), helping: c.civilBenefit,
      mostCounted: orbit.mostCounted, food: orbit.food, output: orbit.output, transport: orbit.transport },
    spiesOn: Object.keys(c.spyingShares).filter((k) => c.spyingShares[k] > 0 && !(spyingUses as readonly string[]).includes(k)),
    declare: Object.fromEntries(neighbours.map((x) => [x, declareRefusal(g, id, x)])),
    declareWarning: Object.fromEntries(neighbours.map((x) => [x, warningBefore(g, id, x)])),
    landGoesTo: Object.fromEntries(neighbours.flatMap((x) => { const w = oldestWar(g, x); return w === null || warBetween(g, id, x) !== null ? [] : [[x, w.attacker === x ? w.defender : w.attacker]]; })),
    questions: { problems: Object.fromEntries(neighbours.map((x) => [x, askRefusal(g, id, x)])), own: ((q) => (q === null ? null : { ally: q.ally, target: q.target, answer: (['open', 'yes', 'no'] as const)[q.status - 1] }))(questionOf(g, id)),
      asked: ((q) => (q === undefined ? null : { by: q.asker, target: q.target }))(Object.values(g.warQuestions).find((q) => q.ally === id && q.status === 1)) },
    vassal: { protector: protectorOf(g, id) ?? '', vassals: vassalsOf(g, id), proposed: wishes.find((x) => x.by === id) ?? null, offers: wishes.filter((x) => x.by !== id).map(({ by, as }) => ({ by, as })), fee: g.settings.vassals.fee,
      problems: { protector: Object.fromEntries(neighbours.map((x) => [x, rounded(startRefusal(g, id, x))])), vassal: Object.fromEntries(neighbours.map((x) => [x, rounded(startRefusal(g, x, id))])) },
      askToAttack: Object.fromEntries(vassalsOf(g, id).map((v) => [v, Object.fromEntries(neighbours.map((x) => [x, askRefusal(g, id, x, v)]))])) },
    military: { ally: ally ?? '', left: ally === null ? 0 : (allianceBetween(g, id, ally)?.ends ?? g.turn) - g.turn, proposed: asked, problems: Object.fromEntries(neighbours.map((x) => [x, allianceRefusal(g, id, 'propose', x, 'military').replace(/-?\d+\.\d+/g, (n) => Number(n).toFixed(1))])) },
    plans: { fastAttack: plan('fastAttack'), bombing: plan('bombing'), strongDefence: plan('strongDefence') },
    missiles: warOrderRefusal(g, c, { plan: 'strongDefence', missiles: true }),
    wars: fronts.map(({ key, war, side }) => ({ key, enemy: side === 0 || side === 3 ? war.defender : war.attacker, declared: side === 0 || side === 3, helps: side === 2 ? war.defender : side === 3 ? war.attacker : '', helper: side === 2 ? '' : helperOf(war), supporter: side === 3 ? '' : supporterOf(war), bySea: seaWar(g, war), offer: side >= 2 ? null : offerIn(war), abroad: landHolder(war), army: split[key] ?? 1 })),
    enemies: Object.values(enemiesOf(g, id)).flat(), leastHelp: g.settings.war.helper.leastShare,
    absorbAfter: g.settings.loans.absorbAfter,
    borders: { closed: c.bordersClosed === 1, ask, ...g.settings.immigration },
    defeat: { years: c.defeatYears, morale: g.settings.war.defeat.morale, lasts: g.settings.war.defeat.years },
    weariness: { years: c.warYears, points: wearyPoints(c, g.settings) },
    attackShares: lastShares(g, id),
    attackNeeds: fronts.every((f) => f.side >= 2) ? null : (({ food, oil }) => ({ food, oil, oilInStock: c.stocks.oilKbd }))(needOf(g, fronts.filter((f) => f.side < 2).map((f) => { const sea = seaWar(g, f.war); return { units: sentUnits(unitsAt(g, id, ready(g, c), f, split), lastShares(g, ''), sea), sea }; }))),
    defence: last === null ? [] : defenceReports(g, id, last), emergencies,
    refused: [...player.refused],
    year: last === null ? null : { army: last.army, wars: last.wars, defeat: last.defeat, lessons: last.lessons, peaces: last.peaces, vassalage: last.vassalage, warOrder: last.warOrder, spying: last.spying, supplies: last.supplies, oilForAttack: last.oilForAttack, satellites: last.satellites, civilSatellites: last.civilSatellites, atomicBombs: last.atomicBombs, migration: last.migration, conquests: last.conquests, loans: last.loans, regions: last.regions, uprisings: last.uprisings },
  };
}
