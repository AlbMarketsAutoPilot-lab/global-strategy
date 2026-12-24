// Phase 7 acceptance check (Part XIII: "No technology without its requirements"). Step 7.
// 20 turns with the real stages and settings and the orders of the development plan (dev-plan.ts), in two kinds of game:
// - plain: autocracy, the start tax rate and the default science split everywhere; then two more turns in which every open
//   sub-branch is set to level 5 and then to level 20, because 20 turns cannot reach such levels;
// - mixed: the six systems by turns, half the countries at their highest tax rate and the rest at 5%, science at 15% of the money,
//   and every country's points in three sub-branches, so that all 19 are covered. ONE puts everything into one sub-branch, NONE gives
//   science no money, MANY orders more scientists than its small science budget and its metals cover, WRONG also gives impossible orders every turn.
// The checks work from the ledger's moves, from values noted before each stage and from a science of their own (levels and points
// followed here). The formulas of sections 2, 6, 8, 11, 13, 46 and 47 are written out again, never the game's own functions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import { resourceKeys, systemKeys, type CapitalKey, type CountryState, type ResourceKey, type SubBranchKey, type SystemKey } from '../src/game/world-turn1.ts';
import { snapshot, totalsByKind, type Move } from '../src/game/ledger.ts';
import { calculate, calcSnapshot, checkCalcLog, type CalcEntry } from '../src/game/calclog.ts';
import { inflationStage, taxStage } from '../src/game/budget.ts';
import { departmentStage, type ShareOrder } from '../src/game/departments.ts';
import { publicInvestmentStage, type InvestmentOrder } from '../src/game/investment.ts';
import { economyStage } from '../src/game/production.ts';
import { lastTurnInputs, populationStage } from '../src/game/population.ts';
import { countShortage } from '../src/game/food.ts';
import { tradeFood } from '../src/game/foodmarket.ts';
import { scienceShareStage, scienceStage, type ScienceOrder } from '../src/game/science.ts';
import { settings as s } from '../src/game/settings.ts';
import { systemStage } from '../src/game/systems.ts';
import { distanceKm } from '../src/maps/distance.ts';
import { tradeStage } from '../src/game/trade.ts';
import { nextTurn, stages, type Stage, type StageName } from '../src/game/turn.ts';
import { workforceStage, type WorkforceOrder } from '../src/game/workforce.ts';
import { developmentPlan } from '../src/dev/dev-plan.ts';

const SEED = 12345;
const TURNS = 20;
const ONE = 'japan';
const NONE = 'canada';
const MANY = 'france';
const WRONG = 'germany';
const LOST = 'lost to budget efficiency';

/** Section 47, without the four military sub-branches, which get no points without an order (Phase 12 step 2). */
const OPEN = ['agriculture', 'mining', 'energy', 'industry', 'manufacturing', 'services', 'robotics', 'semiconductors', 'artificialIntelligence', 'computing',
  'materials', 'renewableEnergy', 'satellites', 'transport', 'medicine', 'publicHealth', 'biotechnology', 'longevity', 'wellbeing'] as const satisfies readonly SubBranchKey[];
const CLOSED = ['land', 'sea', 'air', 'space'] as const;
type Open = (typeof OPEN)[number];
/** Units of each metal per scientist (section 53: rare earths 0.1, lithium 0.1, copper 0.2 per 100 points). */
const METALS = { rareEarthsT: 0.001, lithiumT: 0.001, copperKt: 0.002 } as const;
type Metal = keyof typeof METALS;
const metals = Object.keys(METALS) as Metal[];
/** Section 46: change of research points and of output. */
const SPEED: Record<SystemKey, number> = { marketDemocracy: 0.05, socialDemocracy: 0.05, singlePartyState: 0, militaryRule: 0, autocracy: 0, aiTechnocracy: 0.10 };
const PRODUCTIVITY: Record<SystemKey, number> = { marketDemocracy: 1.1, socialDemocracy: 1, singlePartyState: 0.95, militaryRule: 0.9, autocracy: 1, aiTechnocracy: 1.05 };
const A = 1000;

const cost = (level: number): number => 500 * 1.3 ** (level - 1);
const minTurns = (level: number): number => 2 + Math.ceil(level / 2);
const people = (c: CountryState): number => c.people.children + c.people.workingAge + c.people.elderly;
const workforce = (c: CountryState): number => c.workers.unskilled + c.workers.skilled + c.workers.expert;
const world = (g: GameState, f: (c: CountryState) => number): number => g.countries.reduce((a, c) => a + f(c), 0);
const clamp = (n: number): number => Math.max(-100, Math.min(100, n));
const up = (n: number): number => Math.ceil(n - 1e-9 * Math.max(1, n));

/** Section 47 and the owner's rule: the points go by share, at most cost ÷ minimum time each; the rest goes to the other branches with a share,
 *  in proportion, then equally to those without. Worked out as a water level: x such that the sum of min(room, share × x) = points. */
function fill(points: number, share: ReadonlyMap<Open, number>, room: ReadonlyMap<Open, number>): Map<Open, number> {
  const list = [...share].filter(([k, w]) => w > 0 && (room.get(k) ?? 0) > 0).map(([k, w]) => ({ k, w, r: room.get(k) as number }));
  const all = list.reduce((a, x) => a + x.r, 0);
  if (points >= all) return new Map(list.map((x) => [x.k, x.r]));
  // The branch that is full at the lowest level first.
  list.sort((a, b) => a.r / a.w - b.r / b.w);
  let left = points;
  let weight = list.reduce((a, x) => a + x.w, 0);
  const out = new Map<Open, number>();
  for (const x of list) {
    const n = Math.min(x.r, (left * x.w) / weight);
    out.set(x.k, n);
    left -= n;
    weight -= x.w;
  }
  return out;
}

type Kind = 'plain' | 'mixed';
interface Outcome { what: string; refusal: string; calcId: number; expect: RegExp }
interface Mine { level: Map<Open, number>; points: Map<Open, number>; share: Map<Open, number>; since: Map<Open, number> }
interface Run {
  game: GameState;
  problems: string[];
  outcomes: Outcome[];
  stats: Record<string, number>;
  /** Of turn 20. */
  end: { gdp: number; reserve: number; happiness: number[]; population: number; levels: Map<string, Partial<Record<SubBranchKey, number>>>; moves: number };
}

/** One impossible split per turn. */
function wrongSplit(turn: number): [ScienceOrder, RegExp] {
  const list: [Record<string, number>, RegExp][] = [
    ...CLOSED.map((k): [Record<string, number>, RegExp] => [{ industry: 1, [k]: -1 }, new RegExp(`^the weight of ${k} must be 0 or more`)]),
    [{ magic: 1 }, /^unknown sub-branch: magic/], [{ mining: -1, industry: 2 }, /^the weight of mining must be 0 or more/], [{ mining: NaN }, /^the weight of mining must be 0 or more/],
    [{ mining: 0 }, /^the order gives no sub-branch any weight/], [{}, /^the order gives no sub-branch any weight/]];
  return list[turn % list.length] as [ScienceOrder, RegExp];
}
/** Impossible scientists. */
function wrongScientists(c: CountryState): [WorkforceOrder, RegExp][] {
  return [
    [{ level: 'unskilled', from: 'services', to: 'research', amount: 100 }, /^unskilled workers cannot work in research/],
    [{ level: 'skilled', from: 'services', to: 'research', amount: 100 }, /^skilled workers cannot work in research/],
    [{ level: 'expert', from: 'services', to: 'research', amount: c.workers.expert + 1 }, /^over-allocation/],
    [{ level: 'expert', from: 'services', to: 'research', amount: 0.5 }, /^amount must be a whole number/]];
}

function play(kind: Kind): Run {
  const mixed = kind === 'mixed';
  const ids = newGame(SEED).countries.map((c) => c.data.id);
  const g = newGame(SEED, s, mixed ? Object.fromEntries(ids.map((id, i) => [id, systemKeys[i % 6]])) as Record<string, SystemKey> : {});
  const plan = developmentPlan();
  const byId = new Map(g.countries.map((c) => [c.data.id, c]));
  const country = (id: string): CountryState => byId.get(id) as CountryState;
  const problems: string[] = [];
  const outcomes: Outcome[] = [];
  const stats: Record<string, number> = {};
  const count = (k: string, n = 1): void => { stats[k] = (stats[k] ?? 0) + n; };
  const bad = (what: string): void => { problems.push(`turn ${g.turn}: ${what}`); };
  const same = (what: string, is: number, should: number, by: number): void => { if (!(Math.abs(is - should) <= by)) bad(`${what} is ${is}, ${should} expected`); };
  const near = (what: string, is: number, should: number): void => same(what, is, should, 1e-6 * Math.max(1, Math.abs(should)));

  const science = new Map<string, Mine>(ids.map((id) => [id, { level: new Map(), points: new Map(), share: new Map(OPEN.map((k) => [k, 1 / OPEN.length])), since: new Map() }]));
  const lv = (id: string, k: Open): number => (science.get(id) as Mine).level.get(k) ?? 0;
  const lastGdp = new Map<string, number>();
  let turnStart = 0;
  let firstCalc = 0;
  let stocks = new Map<string, Record<Metal, number>>();
  let scienceBudget = new Map<string, number>();
  let infrastructure = new Map<string, number>();
  const dug = new Map<string, number>();
  /** This turn's calculations of one rule, by country. */
  const log = (rule: string, from = firstCalc): Map<string, CalcEntry[]> => {
    const out = new Map<string, CalcEntry[]>();
    for (let i = from; i < g.calcLog.entries.length; i++) {
      const e = g.calcLog.entries[i];
      if (e.rule === rule) { const l = out.get(e.subject); if (l === undefined) out.set(e.subject, [e]); else l.push(e); }
    }
    return out;
  };

  const taxes: Stage = (state) => {
    turnStart = g.ledger.moves.length;
    firstCalc = g.calcLog.entries.length;
    stocks = new Map(g.countries.map((c) => [c.data.id, { rareEarthsT: c.stocks.rareEarthsT, lithiumT: c.stocks.lithiumT, copperKt: c.stocks.copperKt }]));
    infrastructure = new Map(g.countries.map((c) => [c.data.id, c.infrastructure]));
    inflationStage(state);
    systemStage(state, (id) => (!mixed || g.turn > 1 ? {} : { taxRate: Math.floor(ids.indexOf(id) / 6) % 2 === 0 ? s.systems[country(id).system].highestTaxRate : 0.05 }));
    taxStage(state);
    departmentStage(state, (id): ShareOrder | null => {
      const order = plan.shares(g, country(id));
      if (!mixed) return order;
      const share = id === NONE ? 0 : id === MANY ? 0.005 : 0.15;
      const p = order ?? (g.turn === 1 ? s.departmentShares : country(id).departmentShares);
      const rest = (1 - share) / ((p.economy ?? 0) + (p.health ?? 0) + (p.infrastructure ?? 0) + (p.education ?? 0) + (p.diplomacy ?? 0) + (p.spying ?? 0));
      return { economy: (p.economy ?? 0) * rest * 0.999999, health: (p.health ?? 0) * rest * 0.999999, infrastructure: (p.infrastructure ?? 0) * rest * 0.999999, education: (p.education ?? 0) * rest * 0.999999, diplomacy: (p.diplomacy ?? 0) * rest * 0.999999, spying: (p.spying ?? 0) * rest * 0.999999, science: share };
    });
    scienceBudget = new Map(g.countries.map((c) => [c.data.id, c.budget.science]));
    if (mixed) {
      const before = JSON.stringify(country(WRONG).research.share);
      const wrong = wrongSplit(g.turn);
      const orders = new Map<string, ScienceOrder>();
      if (g.turn === 1) ids.forEach((id, i) => { if (id !== WRONG) orders.set(id, id === ONE ? { computing: 5 } : { [OPEN[i % 19]]: 2, [OPEN[(i + 6) % 19]]: 1, [OPEN[(i + 13) % 19]]: 1 }); });
      for (const [id, o] of orders) {
        const all = Object.values(o).reduce((a, n) => a + n, 0);
        (science.get(id) as Mine).share = new Map(OPEN.map((k) => [k, (o[k] ?? 0) / all]));
      }
      orders.set(WRONG, wrong[0]);
      for (const r of scienceShareStage(state, (id) => orders.get(id) ?? null)) {
        if (r.countryId === WRONG) outcomes.push({ what: `turn ${g.turn} split ${JSON.stringify(r.order)}`, refusal: r.reason, calcId: r.calcId, expect: wrong[1] });
        else if (!r.done) bad(`the split of ${r.countryId} was refused: ${r.reason}`);
      }
      if (JSON.stringify(country(WRONG).research.share) !== before) bad('a refused split changed something');
    }
  };

  const workforceTurn: Stage = (state) => {
    plan.startTurn(state);
    const before = new Map(g.countries.map((c) => [c.data.id, c.jobs.expert.research]));
    const expect = new Map<WorkforceOrder, RegExp>();
    const { orders } = workforceStage(state, (id) => {
      const c = country(id);
      if (!mixed) return plan.workforce(g, c);
      if (id === MANY) {
        const inServices = c.jobs.unskilled.services + c.jobs.skilled.services + c.jobs.expert.services;
        const amount = Math.min(c.jobs.expert.services, Math.floor(inServices * 0.2));
        return amount > 0 ? [{ level: 'expert', from: 'services', to: 'research', amount }] : [];
      }
      if (id !== WRONG) return plan.workforce(g, c);
      const wrong = wrongScientists(c);
      for (const [o, why] of wrong) expect.set(o, why);
      return [...wrong.map(([o]) => o), ...plan.workforce(g, c)];
    });
    for (const r of orders) { const why = expect.get(r.order); if (why !== undefined) outcomes.push({ what: `turn ${g.turn} workers ${JSON.stringify(r.order)}`, refusal: r.reason, calcId: r.calcId, expect: why }); }
    for (const c of g.countries) {
      const id = c.data.id;
      // Sections 11 and 47: 80% + 20% × administrators ÷ (1 per 100 people) + 5% per level of Artificial intelligence, at most 100%.
      const efficiency = Math.min(1, 0.8 + 0.2 * Math.min(1, (c.jobs.skilled.administration + c.jobs.expert.administration) / Math.ceil(people(c) / 100)) + 0.05 * lv(id, 'artificialIntelligence'));
      same(`${id} budget efficiency`, c.budgetEfficiency, efficiency, 1e-9);
      // Scientists: experts only, and without an own order no more than half of the experts, than money pays and than the metals are enough for.
      const n = c.jobs.expert.research;
      if (c.jobs.unskilled.research + c.jobs.skilled.research > 0) bad(`${id} has scientists who are not experts`);
      if (n === 0 || (mixed && (id === MANY || id === WRONG))) continue;
      if (n > Math.max(before.get(id) as number, c.workers.expert / 2)) bad(`${id} has ${n} scientists of ${c.workers.expert} experts`);
      if ((n * payOf(c)) / efficiency > c.budget.science + 1) bad(`${id} cannot pay its ${n} scientists`);
      for (const r of metals) if (n * METALS[r] > c.stocks[r] + (dug.get(`${id} ${r}`) ?? 0) + 1e-6) bad(`${id} has too little ${r} for ${n} scientists`);
    }
  };

  /** Last turn's GDP per worker; turn 1: A × effective workers × productivity. */
  function payOf(c: CountryState): number {
    return (g.turn === 1 ? Math.floor(A * (c.workers.unskilled + 2 * c.workers.skilled + 3 * c.workers.expert) * PRODUCTIVITY[c.system] + 1e-6) : lastGdp.get(c.data.id) as number) / workforce(c);
  }

  /** Sections 6, 47 and 53, with the levels of the start of the turn. */
  function checkProduction(before: Map<string, { capacity: Record<ResourceKey, number>; output: Record<string, number> }>, from: number): void {
    const uses = new Map<string, number>();
    for (let i = from; i < g.ledger.moves.length; i++) {
      const m = g.ledger.moves[i];
      if (!m.to.startsWith('outside.use.')) continue;
      const key = `${m.from.split('.')[0]} ${m.reason} ${m.kind}`;
      uses.set(key, (uses.get(key) ?? 0) + m.amount);
    }
    const production = log('production');
    const resourceUse = log('resourceUse');
    const employment = log('employment');
    const wear = log('capacityWear');
    for (const c of g.countries) {
      const id = c.data.id;
      const e = (production.get(id) as CalcEntry[])[0];
      const x = e.inputs;
      const work = 1 - c.strike;
      const L = (k: Open): number => lv(id, k);
      const robots = 1 + L('robotics') / 10;
      const system = PRODUCTIVITY[c.system];
      const sum: Record<string, number> = { agriculture: L('agriculture'), mining: L('mining'), energy: L('energy'), industry: L('industry'), manufacturing: L('manufacturing') + L('semiconductors'),
        services: L('services') + L('computing'), tourism: 0, trade: L('computing'), finance: L('computing') };
      const full = (k: string, capital = x[`${k}Capital`] ?? 0): number => {
        const y = A * (x[`${k}EffectiveWorkers`] ?? 0);
        const boost = y === 0 ? 1 : 1 + (2 * (capital / y)) / (capital / y + 1);
        return y * boost * (1 + sum[k] / 10) * (k === 'industry' || k === 'manufacturing' || k === 'mining' ? robots : 1) * system * (k === 'agriculture' || k === 'mining' || k === 'energy' ? 1 : c.qualityOfLife);
      };
      const at = (k: string, should: number): void => same(`${id} ${k} output`, c.output[k as 'energy'], should, 1.01 + 1e-7 * should);
      if (c.output.agriculture > 0) {
        // At most what the yearly land and water give; both limits are whole units, so up to 1 ha or 1,000 m³ more or less.
        const land = c.data.farmlandHa * 10 * (1 + L('biotechnology') / 10) * 250;
        const should = work * full('agriculture');
        same(`${id} agriculture output`, c.output.agriculture, Math.min(should, land, c.data.waterKm3 * 1e9), 1.01 + (should > Math.min(land, c.data.waterKm3 * 1e9) * 0.999 ? 2500 * (1 + L('biotechnology') / 10) : 1e-7 * should));
        // 1 ha grows 10 food, 10% more per level of Biotechnology; 1 food = 250 output.
        same(`${id} farmland used`, uses.get(`${id} agriculture farmlandHa`) ?? 0, c.output.agriculture / 250 / (10 * (1 + L('biotechnology') / 10)), 1.01);
        same(`${id} farm water used`, uses.get(`${id} agriculture waterKm3`) ?? 0, c.output.agriculture / 1000, 1.01);
      }
      at('services', Math.min(work * full('services'), work * full('services', 0) + work * x.servicesCapitalLimit));
      const share = x.energyShare ?? 1;
      for (const k of ['tourism', 'trade', 'finance'] as const) if (x[`${k}Capital`] !== undefined) at(k, work * Math.min(full(k), x[`${k}Limit`]) * share);
      if (x.industrySupply !== undefined) at('industry', work * full('industry') * x.industrySupply);
      if (x.manufacturingSupply !== undefined) at('manufacturing', work * full('manufacturing') * x.manufacturingSupply);
      if (x.energyPossible !== undefined) {
        near(`${id} possible energy`, x.energyPossible, work * full('energy'));
        same(`${id} energy output`, c.output.energy, x.energyNeeded * share * 1000, 1.01 + 1e-6 * c.output.energy);
      }
      // Jobs: capital ÷ (A × (1 + Robotics ÷ 10)), Robotics only in industry and manufacturing; who has none is unemployed.
      for (const k of ['energy', 'industry', 'manufacturing', 'tourism', 'trade', 'finance'] as const) {
        if (x[`${k}Jobs`] === undefined) continue;
        const jobs = Math.floor(x[`${k}Capital`] / (A * (k === 'industry' || k === 'manufacturing' ? robots : 1)) + 1e-9);
        if (x[`${k}Jobs`] !== jobs) bad(`${id} ${k} has ${x[`${k}Jobs`]} jobs, ${jobs} expected`);
        if (k !== 'industry' && k !== 'manufacturing') continue;
        const there = c.jobs.unskilled[k] + c.jobs.skilled[k] + c.jobs.expert[k];
        same(`${id} ${k} workers without a job`, employment.get(id)?.[0].inputs[`${k}WithoutJob`] ?? 0, Math.max(0, there - jobs), 0);
        if (there > jobs && L('robotics') > 0) count('jobsLostToRobotics');
      }
      // Mines: capital = 3 years of output, so output = capital ÷ 3 when staffed; science and Robotics lower the miners needed.
      if (x.miningCapital !== undefined) {
        const value = x.miningCapital / 3;
        near(`${id} mines staffed`, x.miningStaffShare, Math.min(1, full('mining') / value));
        const y = A * x.miningWorkersNeeded;
        near(`${id} miners needed`, y * (1 + (2 * x.miningCapital) / (x.miningCapital + y)) * (1 + sum.mining / 10) * robots * system, value);
      }
      // Materials per output ÷ (1 + the sector's own level ÷ 10); one more unit per material by rounding up.
      const perIndustry = 1 / (1 + L('industry') / 10);
      const perManufacturing = 1 / (1 + L('manufacturing') / 10);
      for (const [r, per] of [['ironOreKt', 1], ['copperKt', 0.3], ['bauxiteKt', 0.3], ['forestKm2', 0.3]] as const) same(`${id} industry's ${r}`, uses.get(`${id} industry ${r}`) ?? 0, (c.output.industry / 1000) * per * perIndustry, 1.01);
      for (const r of ['rareEarthsT', 'lithiumT'] as const) same(`${id} manufacturing's ${r}`, uses.get(`${id} manufacturing ${r}`) ?? 0, (c.output.manufacturing / 1000) * 0.1 * perManufacturing, 1.01);
      if (x.industryProductsNeeded !== undefined) near(`${id} industry products`, x.industryProductsNeeded, (0.3 * work * full('manufacturing') * perManufacturing) / 1000);
      // Fuel: 0.2 lithium per unit, 10% more energy per level, only with Renewable energy and only what research and factories leave.
      const perFuel = { coalKt: 1, gasBcm: 1, oilKbd: 1, uraniumTu: 0.1, lithiumT: 0.2 / (1 + L('renewableEnergy') / 10) };
      for (const u of resourceUse.get(id) ?? []) {
        if (u.note !== 'energy' && !u.note?.startsWith('energy:')) continue;
        let burned = 0;
        for (const f of Object.keys(perFuel) as (keyof typeof perFuel)[]) burned += (u.result[`${f}AsFuel`] ?? 0) / perFuel[f];
        same(`${id} fuel burned`, burned, u.inputs.fuelNeed * u.result.share, 1.01 / Math.min(...Object.values(perFuel))); // one unit too many of the strongest fuel
        same(`${id} fuel and energy`, u.inputs.fuelNeed * u.result.share, c.output.energy / 1000, 0.01 + 1e-6 * c.output.energy / 1000);
        const lithium = u.result.lithiumTAsFuel ?? 0;
        if (lithium === 0) continue;
        count('lithiumBurned');
        if (L('renewableEnergy') === 0) bad(`${id} burned lithium without Renewable energy`);
        // Then neither research nor factories may be held back by lithium.
        for (const o of resourceUse.get(id) as CalcEntry[]) {
          if (!/^(research|manufacturing)(:|$)/.test(o.note ?? '') || o.inputs.lithiumTNeed === undefined) continue;
          if (o.result.share < (o.inputs.atMost ?? 1) * (1 - 1e-9) && o.inputs.lithiumTStock / o.inputs.lithiumTNeed <= o.result.share * (1 + 1e-9)) bad(`${id} burned ${lithium} lithium that ${o.note} needed`);
        }
      }
      if (L('renewableEnergy') === 0 && (uses.get(`${id} fuel mines lithiumT`) ?? 0) > 0) bad(`${id} lithium mines burned lithium without Renewable energy`);
      // Wear of the mines: 5% less 0.2 points per level of Materials science.
      const rate = 0.05 - 0.002 * L('materials');
      const w = wear.get(id)?.[0].result ?? {};
      const had = (before.get(id) as { capacity: Record<ResourceKey, number> }).capacity;
      for (const r of resourceKeys) if (had[r] > 0 || w[r] !== undefined) same(`${id} wear of ${r}`, w[r] ?? 0, had[r] * rate, 0.5 + 1e-6);
    }
  }

  /** Section 47: scientists, money and metals make points; points make levels, never before their minimum time. */
  function checkResearch(from: number, budgets: Map<string, number>): void {
    const pays = new Map<string, Move[]>();
    const used = new Map<string, number>();
    for (let i = from; i < g.ledger.moves.length; i++) {
      const m = g.ledger.moves[i];
      const id = m.from.split('.')[0];
      if (m.kind === 'money' && m.department === 'science') { const l = pays.get(id); if (l === undefined) pays.set(id, [m]); else l.push(m); }
      if (m.reason === 'research') used.set(`${id} ${m.kind}`, (used.get(`${id} ${m.kind}`) ?? 0) + m.amount);
    }
    const research = log('research');
    const discovery = log('discovery');
    const resourceUse = log('resourceUse');
    const researchMetals = log('researchMetals');
    for (const c of g.countries) {
      const id = c.data.id;
      const mine = science.get(id) as Mine;
      const n = c.jobs.expert.research;
      const pay = payOf(c);
      const paid = pays.get(id) ?? [];
      if (paid.some((m) => !/^(scientists|lost to budget efficiency)$/.test(m.reason) || m.to !== 'outside.economy.money')) bad(`${id} science paid for something else`);
      const arrived = paid.reduce((a, m) => a + (m.reason === 'scientists' ? m.amount : 0), 0);
      const total = paid.reduce((a, m) => a + m.amount, 0);
      const price = Math.ceil((n * pay) / c.budgetEfficiency - 1e-6);
      if (total > (budgets.get(id) as number)) bad(`${id} science paid ${total}, it had ${budgets.get(id)}`);
      same(`${id} pay lost`, total - arrived, total * (1 - c.budgetEfficiency), 1.01);
      const funding = n === 0 ? 0 : total >= price ? 1 : Math.min(1, arrived / (n * pay)); // paid in full: 1, though pay is rounded to whole money
      if (total < price - 1) {
        // Short of money: everything goes to the scientists except the little kept for next turn's metals.
        if (total < 0.9 * (budgets.get(id) as number)) bad(`${id} paid ${total} of ${price}, it had ${budgets.get(id)}`);
        if (n > 0) count('shortOfMoney');
      }
      // Supply: the scarcest metal in store against what the paid scientists need.
      const u = (resourceUse.get(id) ?? []).find((e) => e.note === 'research' || e.note?.startsWith('research:'));
      let supply = n === 0 || u === undefined ? 0 : 1;
      if (u !== undefined && n > 0) for (const r of metals) supply = Math.min(supply, (u.inputs[`${r}Stock`] ?? 0) / (n * funding * METALS[r]));
      for (const r of metals) same(`${id} ${r} used by research`, used.get(`${id} ${r}`) ?? 0, up(n * funding * supply * METALS[r]), 1);
      if (n > 0 && supply === 1) for (const r of metals) if ((used.get(`${id} ${r}`) ?? 0) < n * funding * METALS[r] - 1e-3) bad(`${id} research without ${r}`);
      if (n > 0 && supply < 1) count('shortOfMetals');
      const w = researchMetals.get(id)?.[0].inputs.wanted ?? 0;
      wantedMetals.set(id, w);
      const points = (n * funding * supply * (1 + SPEED[c.system] + 0.05 * lv(id, 'artificialIntelligence'))) / (people(c) / 500_000);
      if (points > 0) count('scientistTurns');

      const room = new Map<Open, number>();
      for (const k of OPEN) { const next = lv(id, k) + 1; if (next <= 20) room.set(k, Math.min(cost(next) / minTurns(next), cost(next) - (mine.points.get(k) ?? 0))); }
      const given = fill(points, mine.share, room);
      let left = points - [...given.values()].reduce((a, v) => a + v, 0);
      if (left > 1e-9 * points) {
        const more = fill(left, new Map(OPEN.filter((k) => (mine.share.get(k) as number) === 0).map((k) => [k, 1])), room);
        for (const [k, v] of more) { given.set(k, v); left -= v; }
        if (more.size > 0) count('overflow');
        if (left > 1e-6 * points) count('wasted');
      } else left = 0;
      const r = research.get(id)?.[0];
      near(`${id} points`, r?.inputs.points ?? 0, points);
      near(`${id} wasted points`, r?.result.wasted ?? 0, left);
      const reached = new Set<Open>();
      for (const k of OPEN) {
        const v = given.get(k) ?? 0;
        near(`${id} points for ${k}`, r?.result[k] ?? 0, v);
        if (v === 0) continue;
        if (!mine.since.has(k)) mine.since.set(k, g.turn);
        const now = (mine.points.get(k) ?? 0) + v;
        const level = lv(id, k) + 1;
        if (now < cost(level) * (1 - 1e-7)) { mine.points.set(k, now); continue; }
        reached.add(k);
        mine.points.set(k, 0);
        mine.level.set(k, level);
        const turns = g.turn - (mine.since.get(k) as number) + 1;
        if (turns < minTurns(level)) bad(`${id} ${k} level ${level} took ${turns} turns`);
        mine.since.set(k, g.turn + 1);
        count('levels');
        if (n === 0 || arrived === 0 || metals.some((m) => (used.get(`${id} ${m}`) ?? 0) === 0)) bad(`${id} ${k} level ${level} without scientists, money or metals`);
      }
      const announced = discovery.get(id) ?? [];
      if (announced.length !== reached.size) bad(`${id} announced ${announced.length} discoveries, ${reached.size} levels expected`);
      for (const k of reached) if (!announced.some((e) => new RegExp(`^${k} level ${lv(id, k)}: .+`).test(e.note ?? ''))) bad(`${id} ${k} level ${lv(id, k)} was not announced by name`);
      for (const k of OPEN) {
        if ((c.research.level[k] ?? 0) !== lv(id, k)) bad(`${id} ${k} is level ${c.research.level[k] ?? 0}, ${lv(id, k)} expected`);
        near(`${id} ${k} saved points`, c.research.points[k] ?? 0, mine.points.get(k) ?? 0);
      }
      if (CLOSED.some((k) => (c.research.level[k] ?? 0) + (c.research.points[k] ?? 0) > 0)) bad(`${id} has points in a military sub-branch without an order`);
      if (c.science !== OPEN.reduce((a, k) => a + lv(id, k), 0)) bad(`${id} science is ${c.science}`);
    }
  }
  const wantedMetals = new Map<string, number>();

  const development: Stage = (state) => {
    const before = new Map(g.countries.map((c) => {
      const capacity = { ...c.extractionCapacity };
      for (const r of resourceKeys) for (const [turn, n] of Object.entries((c.capacityBuilds[r] ?? {}) as Record<string, number>)) if (Number(turn) <= g.turn) capacity[r] += n;
      return [c.data.id, { capacity, output: { ...c.output } }] as const;
    }));
    const investment = new Map<string, InvestmentOrder[]>();
    const move = g.ledger.moves.length;
    economyStage(state, (id) => { const p = plan.invest(g, country(id)); investment.set(id, p.investment); return p.capacity; });
    checkProduction(before, move);
    const budgets = new Map(g.countries.map((c) => [c.data.id, c.budget.science]));
    scienceStage(state);
    checkResearch(move, budgets);

    // From here on the new levels count. Wear of capital: 5% less 0.2 points per level of Materials science.
    const capital = new Map(g.countries.map((c) => [c.data.id, { ...c.capital }]));
    const calc = g.calcLog.entries.length;
    publicInvestmentStage(state, (id) => investment.get(id) as InvestmentOrder[]);
    const wear = log('capitalWear', calc);
    for (const c of g.countries) for (const [k, had] of Object.entries(capital.get(c.data.id) as Record<CapitalKey, number>)) {
      same(`${c.data.id} wear of ${k}`, wear.get(c.data.id)?.[0].result[k] ?? 0, had * (0.05 - 0.002 * lv(c.data.id, 'materials')), 0.5 + 1e-6);
    }

    // Section 8: levels on the same deaths are added; one more working year per level of Longevity.
    const start = new Map(g.countries.map((c) => [c.data.id, { ...c.people, famine: 1 + 2 * c.food.shortage }]));
    populationStage(state, lastTurnInputs(state));
    const deaths = log('deaths', calc);
    const ageing = log('ageing', calc);
    for (const c of g.countries) {
      const id = c.data.id;
      const p = start.get(id) as { children: number; workingAge: number; elderly: number; famine: number };
      const [medicine, child, old] = [lv(id, 'medicine'), lv(id, 'publicHealth'), lv(id, 'longevity')];
      const d = (deaths.get(id) as CalcEntry[])[0].result;
      const near1 = (what: string, is: number, should: number): void => same(`${id} ${what}`, is, should, 0.5 + 1e-6 * Math.max(1, should / 1e6));
      near1('child deaths', d.children, (p.children * 0.005 * p.famine) / (1 + 0.1 * (medicine + child)));
      near1('working-age deaths', d.workingAge, (p.workingAge * 0.003 * p.famine) / (1 + 0.1 * medicine));
      near1('elderly deaths', d.elderly, (p.elderly * 0.06 * p.famine) / (1 + 0.1 * (medicine + old)));
      near1('people who become elderly', (ageing.get(id) as CalcEntry[])[0].result.toElderly, p.workingAge / (45 + old));
    }
  };

  const trade: Stage = (state) => {
    const calc = g.calcLog.entries.length;
    plan.afterTrade(tradeStage(state, plan.purchases(state)).orders);
    countShortage(state, tradeFood(state));
    // Section 2: 2%, 0.001% per km and 5% for landlocked buyers; only the part per km falls, by the buyer's Transport and Satellites.
    for (let i = calc; i < g.calcLog.entries.length; i++) {
      const e = g.calcLog.entries[i];
      if (e.rule !== 'trade' && e.rule !== 'foodTrade') continue;
      const seller = (e.note as string).replace('bought from ', '').replace(' by the people', '');
      const buyer = country(e.subject);
      const rate = [...buyer.landNeighbours, ...buyer.seaNeighbours].some((n) => n.id === seller) ? 0.02
        : 0.02 + (0.00001 * distanceKm(buyer.data.id, seller)) / (1 + 0.05 * lv(e.subject, 'transport') + 0.03 * lv(e.subject, 'satellites')) + (buyer.data.coastal ? 0 : 0.05);
      same(`transport of ${e.subject} from ${seller}`, e.result.transport, e.result.paid * rate, 1.01 + 1e-9 * e.result.paid);
      count(e.rule);
    }
  };

  /** Every science payment has a purpose and a log entry; every unit of the three metals is accounted for. */
  function checkMoneyAndMetals(): void {
    const listed = new Map<number, CalcEntry>();
    for (let i = firstCalc; i < g.calcLog.entries.length; i++) for (const m of g.calcLog.entries[i].moveIds) listed.set(m, g.calcLog.entries[i]);
    const spent = new Map<string, number>();
    const flows = new Map<string, number>();
    const forResearch = new Map<string, number>();
    const add = (m: Map<string, number>, k: string, n: number): void => { m.set(k, (m.get(k) ?? 0) + n); };
    dug.clear();
    for (let i = turnStart; i < g.ledger.moves.length; i++) {
      const m = g.ledger.moves[i];
      const from = m.from.split('.')[0];
      if (m.kind === 'money' && m.department === 'science') {
        const e = listed.get(m.id);
        const rule = m.reason === 'scientists' || m.reason === LOST ? 'sciencePayment' : /^(transport of )?(rareEarthsT|lithiumT|copperKt) (bought )?from [\w-]+$/.test(m.reason) ? 'trade' : 'none';
        if (e === undefined || e.rule !== rule || e.subject !== from) bad(`${from} science paid for "${m.reason}" without its log entry`);
        else if (rule === 'trade' && !m.reason.startsWith('transport')) for (const r of metals) if (e.result[r] !== undefined) add(forResearch, `${from} ${r}`, e.result[r]);
        add(spent, from, m.amount);
        count(rule === 'trade' ? 'moneyForMetals' : m.reason === LOST ? 'moneyLost' : 'moneyForScientists', m.amount / 1e9);
      }
      if (!(metals as string[]).includes(m.kind)) continue;
      const to = m.to.split('.')[0];
      const known = from === 'outside' ? m.reason === 'extraction' : to !== 'outside' ? m.reason === `sold by ${from} to ${to}`
        : m.to.startsWith('outside.use.') ? /^(research|industry|manufacturing|(energy|fuel mines) \(fuel\)|fuel mines)$/.test(m.reason) : m.reason === 'surplus not stored';
      if (!known) bad(`${m.amount} ${m.kind} moved from ${m.from} for "${m.reason}"`);
      if (from !== 'outside') add(flows, `${from} ${m.kind}`, -m.amount);
      if (to !== 'outside') add(flows, `${to} ${m.kind}`, m.amount);
      if (m.reason === 'extraction') add(dug, `${to} ${m.kind}`, m.amount);
      if (m.reason === 'research') count(m.kind, m.amount);
    }
    for (const c of g.countries) {
      const id = c.data.id;
      if ((spent.get(id) ?? 0) > (scienceBudget.get(id) as number) + 1e-6) bad(`${id} science spent ${spent.get(id)}, its share is ${scienceBudget.get(id)}`);
      for (const r of metals) {
        const should = (stocks.get(id) as Record<Metal, number>)[r] + (flows.get(`${id} ${r}`) ?? 0);
        if (c.stocks[r] !== should) bad(`${id} has ${c.stocks[r]} ${r}, ${should} expected`);
        // It buys 1.25 × next turn's need, at most.
        const most = up(1.25 * (wantedMetals.get(id) ?? 0) * METALS[r]) + 1;
        if ((forResearch.get(`${id} ${r}`) ?? 0) > most) bad(`${id} science bought ${forResearch.get(`${id} ${r}`)} ${r}, it needs ${most}`);
      }
    }
  }

  /** Infrastructure wears 5% whatever the science; happiness as in section 13, with Public health on the services score and Wellbeing on the total. */
  function checkEnd(): void {
    const arrivals = new Map(g.calcLog.entries.filter((e) => e.turn === g.turn && e.rule === 'immigration').map((e) => [e.subject, e.result.immigrants / e.inputs.population]));
    const all = world(g, people);
    const land = world(g, (c) => c.data.landKm2) / all;
    const average = { income: world(g, (c) => c.gdp) / all, services: world(g, (c) => c.servicesPerPerson * people(c)) / all, infrastructure: world(g, (c) => c.infrastructure) / all };
    const against = (own: number, mean: number): number => (mean === 0 ? 0 : 100 * ((own / mean - 1) / (own / mean + 1)));
    for (const c of g.countries) {
      const id = c.data.id;
      const p = people(c);
      const system = s.systems[c.system];
      const geography = Math.min(2, 0.75 + (0.25 * (c.data.landKm2 / p)) / land);
      const infra = c.budgetEfficiency * (moneyFor(id, 'infrastructure')) / geography;
      same(`${id} infrastructure`, c.infrastructure, (infrastructure.get(id) as number) * 0.95 + 0.05 * c.output.tourism + infra, 5);
      const parts: [number, number][] = [
        [20, clamp(20 - 500 * c.food.shortage)], [15, against(c.gdp / p, average.income)], [15, clamp(50 - 1000 * c.unemploymentRate)], [10, clamp(50 - 250 * c.taxRate)],
        [10, clamp(against(c.servicesPerPerson, average.services) + 1.5 * lv(id, 'publicHealth'))], [10, against(c.infrastructure / p, average.infrastructure)], [10, 20], [5, 0], [system.freedomWeight, system.freedomScore]];
      let h = clamp(parts.reduce((a, [w, x]) => a + w * x, 0) / parts.reduce((a, [w]) => a + w, 0) + lv(id, 'wellbeing')
        + 10 * (c.qualityOfLife - 1) - 5 * Math.max(0, 100 * (arrivals.get(id) ?? 0) - 1)); // tests/balance.test.ts checks these two
      if (c.food.shortage >= 0.01) { if (h > 0) count('foodCap'); h = Math.min(0, h); }
      same(`${id} happiness`, c.happiness, h, 1e-6);
      lastGdp.set(id, c.gdp);
    }
  }
  let departmentMoney = new Map<string, number>();
  const moneyFor = (id: string, k: string): number => departmentMoney.get(`${id} ${k}`) ?? 0;

  const results: Stage = (state) => {
    stages.annualResults(state);
    plan.afterYear(g);
    departmentMoney = new Map();
    for (let i = turnStart; i < g.ledger.moves.length; i++) {
      const m = g.ledger.moves[i];
      if (m.department !== undefined) { const k = `${m.from.split('.')[0]} ${m.department}`; departmentMoney.set(k, (departmentMoney.get(k) ?? 0) + m.amount); }
    }
    checkMoneyAndMetals();
    checkEnd();
  };

  const run: Record<StageName, Stage> = { ...stages, taxesAndBudget: taxes, workforce: workforceTurn, nationalDevelopment: development, worldSimulation: trade, annualResults: results };
  const turn = (): void => {
    try {
      nextTurn(g, { stages: run });
    } catch (e) { // show what the checks found before the game stopped
      throw new Error([...problems.slice(0, 5), `the game stopped: ${String(e)}`].join('\n'));
    }
  };
  for (let t = 0; t < TURNS; t++) turn();
  const end = { gdp: world(g, (c) => c.gdp), reserve: world(g, (c) => c.money), happiness: g.countries.map((c) => c.happiness), population: world(g, people),
    levels: new Map(g.countries.map((c) => [c.data.id, { ...c.research.level }])), moves: g.ledger.moves.length };
  if (!mixed) for (const level of [5, 20]) {
    for (const c of g.countries) {
      const id = c.data.id;
      const mine = science.get(id) as Mine;
      for (const k of OPEN) { mine.level.set(k, level); mine.points.set(k, 0); mine.since.set(k, g.turn); }
      const sets = OPEN.flatMap((k) => [{ address: `${id}.research.level.${k}`, value: level }, ...((c.research.points[k] ?? 0) !== 0 ? [{ address: `${id}.research.points.${k}`, value: 0 }] : [])]);
      calculate(g, { rule: 'test', section: '47', subject: id, inputs: {}, result: {}, sets: [...sets, { address: `${id}.science`, value: 19 * level }].filter((x) => x.value !== (x.address.includes('.level.') ? c.research.level[x.address.split('.')[3] as Open] ?? 0 : NaN)) });
    }
    turn();
  }
  return { game: g, problems, outcomes, stats, end };
}

const plain = play('plain');
const mixed = play('mixed');
const runs = [plain, mixed];

test('20 turns played twice with one seed are identical', () => {
  const again = play('mixed').game;
  const g = mixed.game;
  assert.equal(g.turn, TURNS + 1);
  assert.equal(JSON.stringify({ ...again, ledger: 0, calcLog: 0 }), JSON.stringify({ ...g, ledger: 0, calcLog: 0 }));
  assert.equal(JSON.stringify(again.ledger), JSON.stringify(g.ledger));
  assert.equal(again.calcLog.entries.length, g.calcLog.entries.length);
  for (let i = 0; i < g.calcLog.entries.length; i++) if (JSON.stringify(again.calcLog.entries[i]) !== JSON.stringify(g.calcLog.entries[i])) assert.fail(`calculation ${i} differs`);
});

test('no level without experts, money, metals, time and the level before; every effect, payment and unit of metal matches the formulas', (t) => {
  for (const r of runs) {
    assert.deepEqual(r.problems.slice(0, 20), [], `${r.problems.length} problems`);
    const h = r.end.happiness;
    t.diagnostic(`turn 20: GDP ${(r.end.gdp / 1e9).toFixed(0)}, reserve ${(r.end.reserve / 1e9).toFixed(0)} billion, population ${(r.end.population / 1e6).toFixed(0)} million, happiness ${Math.min(...h).toFixed(1)} to ${Math.max(...h).toFixed(1)}`);
    t.diagnostic(JSON.stringify(Object.fromEntries(Object.entries(r.stats).map(([k, v]) => [k, Math.round(v * 100) / 100]))));
    for (const k of ['levels', 'moneyForScientists', 'moneyForMetals', 'trade', 'foodTrade', 'lithiumBurned', ...metals]) assert.ok(r.stats[k] > 0, `${k} happened`);
  }
  assert.ok(plain.stats.jobsLostToRobotics > 0);
  assert.ok(plain.stats.wasted > 0, 'at level 20 nothing can take points');
  for (const k of ['overflow', 'shortOfMoney', 'shortOfMetals']) assert.ok(mixed.stats[k] > 0, `${k} happened`);
});

test('the chosen split decides what a country learns', (t) => {
  const best = Object.fromEntries(OPEN.map((k) => [k, Math.max(...[...mixed.end.levels.values()].map((l) => l[k] ?? 0))]));
  t.diagnostic(`highest levels, mixed: ${JSON.stringify(best)}`);
  for (const k of OPEN) assert.ok(best[k] >= 3, `${k} reached level 3 somewhere`);
  assert.deepEqual(mixed.end.levels.get(NONE), {}, 'no science money, no level');
  const one = mixed.end.levels.get(ONE) as Partial<Record<SubBranchKey, number>>;
  assert.ok((one.computing ?? 0) >= 3 && OPEN.every((k) => k === 'computing' || (one[k] ?? 0) < (one.computing as number)), JSON.stringify(one));
});

test('impossible orders are refused with a logged reason and change nothing', (t) => {
  const entries = new Map(mixed.game.calcLog.entries.map((e) => [e.id, e]));
  const seen = new Set<string>();
  for (const x of mixed.outcomes) {
    const e = entries.get(x.calcId) as CalcEntry;
    assert.match(x.refusal, x.expect, x.what);
    assert.equal(e.result.refused, 1, x.what);
    assert.ok(e.note?.startsWith('refused: ') && e.note.endsWith(x.refusal), `${x.what} has the reason in its note`);
    assert.deepEqual([e.moveIds.length, e.changes.length], [0, 0], x.what);
    seen.add(String(x.expect));
  }
  assert.equal(mixed.outcomes.length, TURNS * 5);
  assert.equal(seen.size, 11, [...seen].join(' '));
  t.diagnostic(`${mixed.outcomes.length} refused, ${seen.size} reasons`);
});

test('totals balance and every change is logged', (t) => {
  for (const r of runs) {
    const h = newGame(SEED, s, Object.fromEntries(r.game.countries.map((c) => [c.data.id, c.system])));
    assert.deepEqual(totalsByKind(snapshot(r.game)), totalsByKind(snapshot(h)));
    assert.deepEqual(checkCalcLog(calcSnapshot(h), r.game), []);
    t.diagnostic(`${r.game.ledger.moves.length} moves, ${r.game.calcLog.entries.length} calculations`);
  }
});
