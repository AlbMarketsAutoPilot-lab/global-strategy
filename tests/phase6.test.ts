// Phase 6 acceptance check (Part XIII: "Every unit of spending is accounted for and explained"). Step 9.
// 20 turns with the real stages and settings and the orders of the development plan (dev-plan.ts), in two kinds of game:
// - plain: autocracy and the start tax rate everywhere;
// - mixed: the six systems by turns, half the countries at their highest tax rate and the rest at 5%, so that revolts and
//   migration really happen. One country (FORCED) is driven into a revolt by valid orders and led out of it, and one (WRONG)
//   also gives impossible orders every turn.
// The checks work from the ledger's moves and from values noted before each stage. The formulas of sections 8, 11, 13 and 46
// are written out again here, with the numbers of the settings, never with the game's own functions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import { departmentKeys, systemKeys, type CountryState, type DepartmentKey, type SystemKey } from '../src/game/world-turn1.ts';
import { economicSectorKeys, snapshot, totalsByKind, type Move } from '../src/game/ledger.ts';
import { calcSnapshot, checkCalcLog, type CalcEntry } from '../src/game/calclog.ts';
import { inflationStage, taxStage } from '../src/game/budget.ts';
import { departmentStage, type ShareOrder } from '../src/game/departments.ts';
import type { EnrolmentOrder } from '../src/game/education.ts';
import { publicInvestmentStage, type InvestmentOrder } from '../src/game/investment.ts';
import { economyStage } from '../src/game/production.ts';
import { lastTurnInputs, populationStage } from '../src/game/population.ts';
import { countShortage } from '../src/game/food.ts';
import { tradeFood } from '../src/game/foodmarket.ts';
import { settings as s } from '../src/game/settings.ts';
import { systemStage, type RuleOrders } from '../src/game/systems.ts';
import { tradeStage } from '../src/game/trade.ts';
import { nextTurn, stages, type Stage, type StageName } from '../src/game/turn.ts';
import { scienceStage } from '../src/game/science.ts';
import { workforceStage } from '../src/game/workforce.ts';
import { developmentPlan } from '../src/dev/dev-plan.ts';

const SEED = 12345;
const TURNS = 20;
const WRONG = 'germany';
const FORCED = 'egypt';
const LOW_TAX = 0.05;
const LOST = 'lost to budget efficiency';
/** What each department may pay for; economy also buys resources, whose reasons name the resource and the seller. */
const PURPOSES: Record<DepartmentKey, RegExp> = {
  economy: /^(public investment|extraction capacity|lost to budget efficiency|\w+ bought from [\w-]+|transport of \w+ from [\w-]+)$/,
  health: /^(health services|lost to budget efficiency)$/,
  infrastructure: /^(infrastructure|lost to budget efficiency)$/,
  education: /^(student places|schools|lost to budget efficiency)$/,
  diplomacy: /^(diplomacy|lost to budget efficiency)$/,
  spying: /^(counter-spying|spying|lost to budget efficiency)$/,
  defence: /^(new power of the forces|lost to budget efficiency)$/, // nobody has a defence share here
  science: /^(scientists|lost to budget efficiency|(rareEarthsT|lithiumT|copperKt) bought from [\w-]+|transport of (rareEarthsT|lithiumT|copperKt) from [\w-]+)$/,
};

type Kind = 'plain' | 'mixed';
interface Outcome { what: string; refusal: string; calcId: number; expect: RegExp | null }
/** What a country's revolt should be, followed here on its own. */
interface Revolt { below: number; phase: number; open: number; happiness: number }
interface Run {
  game: GameState;
  problems: string[];
  outcomes: Outcome[];
  stats: Record<string, number>;
  /** One line per turn of the forced country. */
  story: { turn: number; system: string; taxRate: number; happiness: number; revolt: number; strike: number; open: number }[];
  gdp: number[];
}

const people = (c: CountryState): number => c.people.children + c.people.workingAge + c.people.elderly;
const world = (g: GameState, f: (c: CountryState) => number): number => g.countries.reduce((a, c) => a + f(c), 0);
const staff = (c: CountryState, place: 'administration' | 'health' | 'teaching'): number => c.jobs.skilled[place] + c.jobs.expert[place];
const clamp = (n: number): number => Math.max(-100, Math.min(100, n));

const closed = ['culture'] as const;
/** One impossible order of each kind per turn. */
function wrongShares(turn: number): [ShareOrder, RegExp] {
  const list: [Record<string, number>, RegExp][] = [
    ...closed.map((k): [Record<string, number>, RegExp] => [{ [k]: 0.1 }, new RegExp(`^${k} is not open until`)]),
    [{ economy: 1, health: 1 }, /^the shares add up to more than 100%/], [{ economy: -0.1 }, /^the share of economy must be from 0 to 1/],
    [{ health: NaN }, /^the share of health must be from 0 to 1/], [{ casinos: 0.1 }, /^unknown department/], [{}, /^the order names no department/],
  ];
  return list[turn % list.length] as [ShareOrder, RegExp];
}
function wrongRules(turn: number, c: CountryState): [RuleOrders, RegExp, RegExp] {
  const taxes: [number, RegExp][] = [[s.systems[c.system].highestTaxRate + 0.01, /^the highest tax rate of/], [-0.1, /^the tax rate must be/], [1.5, /^the tax rate must be/], [NaN, /^the tax rate must be/]];
  const other = systemKeys.find((k) => k !== c.system) as SystemKey;
  const systems: [string, RegExp][] = [['anarchy', /^unknown system of government/], [c.system, /^the country already has/], [other, /only after a revolt/]];
  const [taxRate, tax] = taxes[turn % 4];
  const [system, why] = systems[turn % 3];
  return [{ taxRate, system: system as SystemKey }, why, tax];
}
function enrolments(c: CountryState): [EnrolmentOrder, RegExp | null][] {
  const has = c.jobs.unskilled;
  const seats = c.jobs.skilled.teaching * s.courses.skilled.studentsPerTeacher - has.students;
  const list: [unknown, RegExp | null][] = [
    [{ course: 'juggling', from: 'services', amount: 10 }, /^unknown course/], [{ course: 'skilled', from: 'moon', amount: 10 }, /^unknown place/],
    [{ course: 'skilled', from: 'students', amount: 10 }, /^students are already studying/], [{ course: 'skilled', from: 'services', amount: -1 }, /^amount must be a whole number/],
    [{ course: 'skilled', from: 'services', amount: c.workers.unskilled + 1 }, /^over-allocation/], [{ course: 'skilled', from: 'services', amount: Math.floor(has.services * 0.75) }, /^move limit/],
    [{ course: 'skilled', from: 'services', amount: seats + 1 }, /^(too few teachers|move limit|over-allocation)/],
    [{ course: 'expert', from: 'services', amount: c.jobs.expert.teaching * s.courses.expert.studentsPerTeacher - c.jobs.skilled.students + 1 }, /^(too few teachers|move limit|over-allocation)/],
  ];
  // One it can carry out: new workers without a place, whom the move limit does not hold back.
  if (has.unassigned > 0) list.push([{ course: 'skilled', from: 'unassigned', amount: Math.min(1000, has.unassigned) }, null]);
  return list as [EnrolmentOrder, RegExp | null][];
}

function play(kind: Kind): Run {
  const mixed = kind === 'mixed';
  const ids = newGame(SEED).countries.map((c) => c.data.id);
  const systems = Object.fromEntries(ids.map((id, i) => [id, id === FORCED ? 'socialDemocracy' : systemKeys[i % 6]])) as Record<string, SystemKey>;
  const g = newGame(SEED, s, mixed ? systems : {});
  const plan = developmentPlan();
  const byId = new Map(g.countries.map((c) => [c.data.id, c]));
  const country = (id: string): CountryState => byId.get(id) as CountryState;
  const problems: string[] = [];
  const outcomes: Outcome[] = [];
  const stats: Record<string, number> = {};
  const story: Run['story'] = [];
  const gdp: number[] = [];
  const count = (k: string, n = 1): void => { stats[k] = (stats[k] ?? 0) + n; };
  const bad = (what: string): void => { problems.push(`turn ${g.turn}: ${what}`); };
  const same = (what: string, is: number, should: number, by: number): void => { if (!(Math.abs(is - should) <= by)) bad(`${what} is ${is}, ${should} expected`); };
  const record = (what: string, refusal: string, calcId: number, expect: RegExp | null): void => { outcomes.push({ what: `turn ${g.turn} ${what}`, refusal, calcId, expect }); };

  let turnStart = 0;
  let firstCalc = 0;
  let start = new Map<string, { money: number; people: number; infrastructure: number }>();
  let available = new Map<string, number>();
  let share = new Map<string, Record<DepartmentKey, number>>();
  let efficiency = new Map<string, { before: number; after: number }>();
  /** Resource sales and tourist fees of last turn: they came after the split, so inflation spares them. */
  let late = new Map<string, number>();
  let last = new Map<string, { gdp: number; sales: number }>();
  const revolts = new Map<string, Revolt>(ids.map((id) => [id, { below: 0, phase: 0, open: 0, happiness: 0 }]));
  /** While true, the forced country pays the highest tax and spends nothing on its people. */
  let squeezed = mixed;

  const taxes: Stage = (state) => {
    turnStart = g.ledger.moves.length;
    firstCalc = g.calcLog.entries.length;
    start = new Map(g.countries.map((c) => [c.data.id, { money: c.money, people: people(c), infrastructure: c.infrastructure }]));

    // Inflation: reserve × (reserve ÷ last GDP), at most half, on what could have been spent last turn.
    inflationStage(state);
    for (const c of g.countries) {
      const id = c.data.id;
      const money = (start.get(id) as { money: number }).money;
      const reserve = g.turn === 1 ? 0 : money - (late.get(id) ?? 0);
      const lost = reserve <= 0 ? 0 : Math.floor(reserve * Math.min(s.reserveInflation.highest, reserve / (last.get(id) as { gdp: number }).gdp));
      same(`${id} after inflation`, c.money, money - lost, 1);
      if (lost > 0) count('inflation');
    }

    // Orders for systems and tax rates.
    const f = country(FORCED);
    if (squeezed && f.revolt === 1 && f.strike > 0) squeezed = false;
    const expected = new Map<string, [RegExp | null, RegExp | null]>();
    const before = new Map(g.countries.map((c) => [c.data.id, [c.system, c.taxRate, c.systemChangeOpen] as const]));
    const done = systemStage(state, (id): RuleOrders => {
      if (!mixed) return {};
      if (id === WRONG) {
        const [order, system, tax] = wrongRules(g.turn, country(id));
        expected.set(id, [system, tax]);
        return order;
      }
      if (id === FORCED) {
        const order: RuleOrders = g.turn === 1 ? { taxRate: s.systems.socialDemocracy.highestTaxRate } : !squeezed && f.taxRate > s.taxRate ? { taxRate: s.taxRate } : {};
        const open = (revolts.get(id) as Revolt).open > 0;
        // It asks for a new system every turn until the third one after it was allowed: refused before and after.
        if (g.turn > 1 && f.system === 'socialDemocracy') order.system = 'autocracy';
        else if (g.turn <= 12 && f.system === 'autocracy') order.system = 'marketDemocracy';
        expected.set(id, [open ? null : /only after a revolt/, null]);
        return order;
      }
      if (g.turn > 1) return {};
      expected.set(id, [null, null]);
      return { taxRate: Math.floor(ids.indexOf(id) / 6) % 2 === 0 ? s.systems[country(id).system].highestTaxRate : LOW_TAX };
    });
    for (const r of done.systems) {
      record(`system ${r.countryId} ${r.order}`, r.reason, r.calcId, (expected.get(r.countryId) as [RegExp | null, RegExp | null])[0]);
      if (r.done) { count('systemChanged'); (revolts.get(r.countryId) as Revolt).open = 0; }
    }
    for (const r of done.taxRates) record(`tax rate ${r.countryId} ${r.order}`, r.reason, r.calcId, (expected.get(r.countryId) as [RegExp | null, RegExp | null])[1]);
    if (mixed) {
      const w = country(WRONG);
      assert.deepEqual([w.system, w.taxRate, w.systemChangeOpen], before.get(WRONG), 'refused orders change nothing');
    }

    // Taxes: rate × (last GDP − resource sales); turn 1 on the labour of all workers.
    const beforeTax = new Map(g.countries.map((c) => [c.data.id, c.money]));
    taxStage(state);
    for (const c of g.countries) {
      const id = c.data.id;
      const y = last.get(id);
      const base = y === undefined ? Math.floor(s.productionConstantA * (c.workers.unskilled + 2 * c.workers.skilled + 3 * c.workers.expert) * (1 + s.systems[c.system].productivity) + 1e-6) : y.gdp - y.sales;
      same(`${id} money after tax`, c.money, (beforeTax.get(id) as number) + Math.floor(base * c.taxRate + 1e-6), 1);
      same(`${id} people's money`, c.peopleMoney, base - Math.floor(base * c.taxRate + 1e-6), 1);
    }

    // The split.
    const wrong = wrongShares(g.turn);
    const oldShares = JSON.stringify(country(WRONG).departmentShares);
    const orders = departmentStage(state, (id) => {
      if (mixed && id === WRONG) return wrong[0];
      if (mixed && id === FORCED && squeezed) return { economy: 0.4, health: 0, infrastructure: 0, education: 0 };
      if (mixed && id === FORCED && country(id).departmentShares.health === 0) return { ...s.departmentShares };
      return plan.shares(g, country(id));
    });
    for (const r of orders) record(`shares ${r.countryId} ${JSON.stringify(r.order)}`, r.reason, r.calcId, mixed && r.countryId === WRONG ? wrong[1] : null);
    if (mixed) assert.equal(JSON.stringify(country(WRONG).departmentShares), oldShares, 'refused shares change nothing');
    available = new Map(g.countries.map((c) => [c.data.id, c.money]));
    share = new Map(g.countries.map((c) => {
      const of = {} as Record<DepartmentKey, number>;
      for (const k of departmentKeys) {
        of[k] = c.money * c.departmentShares[k];
        same(`${c.data.id} budget of ${k}`, c.budget[k], of[k], 1);
      }
      return [c.data.id, of];
    }));
  };

  const workforce: Stage = (state) => {
    plan.startTurn(state);
    const before = new Map(g.countries.map((c) => [c.data.id, c.budgetEfficiency]));
    const expect: (RegExp | null)[] = [];
    const { enrolment } = workforceStage(state, (id) => plan.workforce(g, country(id)), (id) => {
      const list: [EnrolmentOrder, RegExp | null][] = !mixed ? [] : id === WRONG ? enrolments(country(id))
        : id === FORCED && squeezed ? [[{ course: 'skilled', from: 'services', amount: 1 }, /^(not enough education money|move limit)/]] : [];
      if (list.length === 0) return null;
      for (const [, e] of list) expect.push(e);
      return list.map(([o]) => o);
    });
    assert.equal(enrolment.length, expect.length);
    enrolment.forEach((r, i) => record(`enrolment ${JSON.stringify(r.order)}`, r.reason, r.calcId, expect[i]));
    // Sections 11 and 47: 80% + 20% × administrators ÷ (1 per 100 people) + 5% per level of Artificial intelligence, at most 100%.
    efficiency = new Map(g.countries.map((c) => {
      const after = Math.min(1, 0.8 + 0.2 * Math.min(1, staff(c, 'administration') / Math.ceil(people(c) / 100)) + 0.05 * (c.research.level.artificialIntelligence ?? 0));
      same(`${c.data.id} budget efficiency`, c.budgetEfficiency, after, 1e-9);
      if (after < 1) count('belowFullEfficiency');
      return [c.data.id, { before: before.get(c.data.id) as number, after }];
    }));
  };

  const development: Stage = (state) => {
    // The same year without the forced country's strike, in a copy: what the revolt costs.
    const f = country(FORCED);
    const calm = mixed && f.revolt === 1 && f.happiness < 0 && stats.damageCompared === undefined ? structuredClone(g) : null;
    const investment = new Map<string, InvestmentOrder[]>();
    economyStage(state, (id) => {
      const p = plan.invest(g, country(id));
      investment.set(id, p.investment);
      return p.capacity;
    });
    for (const c of g.countries) {
      const r = revolts.get(c.data.id) as Revolt;
      same(`${c.data.id} strike`, c.strike, r.phase === 0 ? 0 : 0.5 * Math.max(0, -r.happiness) / 100, 1e-12);
      if (c.strike > 0) count('countryTurnsOnStrike');
    }
    if (calm !== null) {
      const n = calm.countries.find((c) => c.data.id === FORCED) as CountryState;
      n.revolt = 0;
      economyStage(calm);
      for (const k of economicSectorKeys) {
        // Factories short of metals or other materials can use them up with fewer workers, and power plants follow the need:
        // these three lose at most the strike's share, the others exactly that share.
        const part = f.output[k] / n.output[k];
        if (k === 'industry' || k === 'manufacturing' || k === 'energy') { if (!(part >= 1 - f.strike - 0.001 && part <= 1)) bad(`${FORCED} ${k} made ${part} of normal, strike ${f.strike}`); }
        else same(`${FORCED} ${k} during the strike`, part, 1 - f.strike, 0.001);
      }
      count('damageCompared', f.strike);
    }
    scienceStage(state);
    publicInvestmentStage(state, (id) => investment.get(id) as InvestmentOrder[]);
    populationStage(state, lastTurnInputs(state));
  };

  const trade: Stage = (state) => {
    plan.afterTrade(tradeStage(state, plan.purchases(state)).orders);
    countShortage(state, tradeFood(state));
  };

  const results: Stage = (state) => {
    stages.annualResults(state);
    plan.afterYear(g);
    checkMoney();
    checkPeople();
    checkServices();
    checkHappiness();
    checkRevolts();
    last = new Map(g.countries.map((c) => [c.data.id, { gdp: c.gdp, sales: c.resourceSales }]));
    gdp.push(world(g, (c) => c.gdp));
    const f = country(FORCED);
    story.push({ turn: g.turn, system: f.system, taxRate: f.taxRate, happiness: f.happiness, revolt: f.revolt, strike: f.strike, open: f.systemChangeOpen });
  };

  /** Income = spending + change in reserve; every payment has a department, a purpose and a log entry. */
  function checkMoney(): void {
    const entries = new Map(g.calcLog.entries.slice(firstCalc).map((e) => [e.id, e]));
    const listed = new Map<number, number>();
    for (const e of entries.values()) for (const m of e.moveIds) listed.set(m, e.id);
    const income = new Map<string, number>();
    const paid = new Map<string, number>();
    const inflation = new Map<string, number>();
    const byDepartment = new Map<string, number>();
    const payments = new Map<number, Move[]>();
    late = new Map();
    const add = <K,>(m: Map<K, number>, k: K, n: number): void => { m.set(k, (m.get(k) ?? 0) + n); };
    for (let i = turnStart; i < g.ledger.moves.length; i++) {
      const m = g.ledger.moves[i];
      if (m.kind !== 'money') continue;
      const e = entries.get(m.calcId as number);
      if (e === undefined || e.turn !== g.turn || listed.get(m.id) !== e.id) { bad(`money move ${m.id} (${m.reason}) has no log entry of this turn that lists it`); continue; }
      const from = m.from.startsWith('outside.') ? null : m.from.split('.')[0];
      const to = m.to.startsWith('outside.') ? null : m.to.split('.')[0];
      if (to !== null) {
        add(income, to, m.amount);
        if (m.reason !== 'taxes') add(late, to, m.amount);
        const known = from === null ? m.reason === 'taxes' || m.reason === 'tourist fees' : m.reason.endsWith(` bought from ${to}`);
        if (!known) bad(`${to} got money for "${m.reason}"`);
        count(from === null ? m.reason : 'resource sales', m.amount / 1e9);
      }
      if (from === null) continue;
      if (e.rule === 'reserveInflation') {
        if (m.department !== undefined || e.subject !== from) bad(`inflation of ${from} is a payment`);
        add(inflation, from, m.amount);
        count('lostToInflation', m.amount / 1e9);
        continue;
      }
      const k = m.department;
      if (k === undefined || !departmentKeys.includes(k)) { bad(`${from} paid ${m.amount} for "${m.reason}" without a department`); continue; }
      if (!PURPOSES[k].test(m.reason)) bad(`${from} ${k} paid for "${m.reason}"`);
      if (to === null && e.subject !== from) bad(`the payment ${m.id} of ${from} is logged for ${e.subject}`);
      add(paid, from, m.amount);
      add(byDepartment, `${from} ${k}`, m.amount);
      count(k, m.amount / 1e9);
      if (m.reason === LOST) count('lostToEfficiency', m.amount / 1e9);
      const list = payments.get(e.id);
      if (list === undefined) payments.set(e.id, [m]); else list.push(m);
    }
    // What each payment loses: 1 − budget efficiency; nothing on purchases. Student places are paid before the new staff is counted.
    for (const [calcId, list] of payments) {
      const e = entries.get(calcId) as CalcEntry;
      const id = list[0].from.split('.')[0];
      const eff = efficiency.get(id) as { before: number; after: number };
      const rate = ['studentPlaces', 'enrolment', 'defaultEnrolment'].includes(e.rule) ? eff.before : eff.after;
      for (const k of departmentKeys) {
        const own = list.filter((m) => m.department === k);
        if (own.length === 0) continue;
        const all = own.reduce((a, m) => a + m.amount, 0);
        const lost = own.reduce((a, m) => a + (m.reason === LOST ? m.amount : 0), 0);
        const purchase = own.some((m) => / from /.test(m.reason));
        same(`${id} ${e.rule} lost to efficiency`, lost, purchase ? 0 : all * (1 - rate), 2);
      }
    }
    for (const c of g.countries) {
      const id = c.data.id;
      const was = (start.get(id) as { money: number }).money;
      const should = was + (income.get(id) ?? 0) - (paid.get(id) ?? 0) - (inflation.get(id) ?? 0);
      if (c.money !== should) bad(`${id} reserve is ${c.money}, income and spending give ${should}`);
      let unspent = 0;
      for (const k of departmentKeys) {
        const of = (share.get(id) as Record<DepartmentKey, number>)[k];
        const spent = byDepartment.get(`${id} ${k}`) ?? 0;
        if (spent > of + 1) bad(`${id} ${k} spent ${spent}, its share is ${of}`);
        if (k !== 'economy' && k !== 'science' && k !== 'diplomacy' && k !== 'spying') same(`${id} ${k} spent`, spent, of, 1); // science waits for experts and metals
        unspent += of - spent;
      }
      // The reserve again, from the other side: what was not shared out, not spent, and what came in after the split.
      const shared = departmentKeys.reduce((a, k) => a + (share.get(id) as Record<DepartmentKey, number>)[k], 0);
      same(`${id} reserve`, c.money, (available.get(id) as number) - shared + unspent + (late.get(id) ?? 0), 4);
      count('countryTurns');
    }
  }

  /** Section 8: births follow last turn's happiness; migrants leave where H < 0, arrive where H > 20 and net to 0. */
  const arrived = new Map<string, number>();
  function checkPeople(): void {
    arrived.clear();
    const change = new Map<string, number>(ids.map((id) => [id, 0]));
    let out = 0;
    let into = 0;
    const open = [...revolts.values()].some((r) => r.happiness > 20);
    const add = (id: string, n: number): void => { change.set(id, (change.get(id) as number) + n); };
    const left = new Map<string, number>();
    for (const e of g.calcLog.entries.slice(firstCalc)) {
      const h = revolts.get(e.subject)?.happiness ?? 0;
      if (e.rule === 'births') add(e.subject, e.result.births);
      else if (e.rule === 'deaths') add(e.subject, -(e.result.children + e.result.workingAge + e.result.elderly));
      else if (e.rule === 'emigration') {
        add(e.subject, -e.result.emigrants);
        left.set(e.subject, e.result.emigrants + (open ? e.result.stayHome ?? 0 : 0));
        out += e.result.emigrants;
        if (!open) count('stayedHome', e.inputs.wouldLeave);
      } else if (e.rule === 'immigration') {
        if (!(h > 20)) bad(`${e.subject} took people in at happiness ${h}`);
        add(e.subject, e.result.immigrants);
        arrived.set(e.subject, e.result.immigrants);
        into += e.result.immigrants;
      }
    }
    if (out !== into) bad(`${out} people left, ${into} arrived`);
    if ((g.ledger.outside['outside.migration.workers'] ?? 0) !== 0) bad('workers are still travelling');
    for (const c of g.countries) {
      const id = c.data.id;
      const was = (start.get(id) as { people: number }).people;
      const h = (revolts.get(id) as Revolt).happiness;
      if (people(c) - was !== change.get(id)) bad(`${id} has ${people(c) - was} more people, births, deaths and migration give ${change.get(id)}`);
      same(`${id} emigrants`, left.get(id) ?? 0, open && h < 0 ? (was * -h) / s.emigrationDivisor : 0, 0.5 + 1e-6);
    }
    count('migrants', out);
  }

  /** Sections 2 and 11. */
  function checkServices(): void {
    const land = world(g, (c) => c.data.landKm2) / world(g, people);
    for (const c of g.countries) {
      const id = c.data.id;
      const of = share.get(id) as Record<DepartmentKey, number>;
      const eff = (efficiency.get(id) as { after: number }).after;
      const p = people(c);
      const staffing = Math.min(1, (staff(c, 'health') + staff(c, 'teaching')) / Math.ceil(p / 200));
      const services = ((of.health + of.education) * eff * staffing * (1 + s.systems[c.system].servicesEfficiency)) / p;
      same(`${id} services per person`, c.servicesPerPerson, services, 1e-6 * services + 4 / p);
      if (staffing < 1) count('shortOfStaff');
      const geography = Math.min(2, 0.75 + (0.25 * (c.data.landKm2 / p)) / land);
      const was = (start.get(id) as { infrastructure: number }).infrastructure;
      same(`${id} infrastructure`, c.infrastructure, was * 0.95 + 0.05 * c.output.tourism + (of.infrastructure * eff) / geography, 4);
    }
  }

  /** Section 13. */
  function checkHappiness(): void {
    const all = world(g, people);
    const average = { income: world(g, (c) => c.gdp) / all, services: world(g, (c) => c.servicesPerPerson * people(c)) / all, infrastructure: world(g, (c) => c.infrastructure) / all };
    const against = (own: number, mean: number): number => (mean === 0 ? 0 : 100 * ((own / mean - 1) / (own / mean + 1)));
    for (const c of g.countries) {
      const p = people(c);
      const system = s.systems[c.system];
      const parts: [weight: number, score: number][] = [
        [20, clamp(20 - 500 * c.food.shortage)], [15, against(c.gdp / p, average.income)], [15, clamp(50 - 1000 * c.unemploymentRate)], [10, clamp(50 - 250 * c.taxRate)],
        [10, clamp(against(c.servicesPerPerson, average.services) + 1.5 * (c.research.level.publicHealth ?? 0))], [10, against(c.infrastructure / p, average.infrastructure)], [10, 20], [5, 0], [system.freedomWeight, system.freedomScore]];
      let h = parts.reduce((a, [w, x]) => a + w * x, 0) / parts.reduce((a, [w]) => a + w, 0);
      // Quality of life from the people at the start of the turn, and more than 1% arrivals in the turn (Phase 12 step 5e-4).
      const was = (start.get(c.data.id) as { people: number }).people;
      h = clamp(h + (c.research.level.wellbeing ?? 0) + 10 * (Math.min(1.5, Math.round(1e4 * (57_842_090 / was) ** 0.1) / 1e4) - 1) - 5 * Math.max(0, (100 * (arrived.get(c.data.id) ?? 0)) / was - 1));
      if (c.food.shortage >= 0.01) {
        if (h > 0) count('foodCap');
        h = Math.min(0, h);
      }
      same(`${c.data.id} happiness`, c.happiness, h, 1e-6);
    }
  }

  /** Sections 13 and 46: two turns below the threshold, then until it is back plus one turn, then 3 turns to change the system. */
  function checkRevolts(): void {
    for (const c of g.countries) {
      const r = revolts.get(c.data.id) as Revolt;
      const below = c.happiness < s.systems[c.system].revoltThreshold;
      r.below = below ? r.below + 1 : 0;
      r.open = Math.max(0, r.open - 1);
      if (r.phase === 0) {
        if (r.below >= 2) { r.phase = 1; count('revoltsStarted'); }
      } else if (below) r.phase = 1;
      else if (r.phase === 1) r.phase = 2;
      else { r.phase = 0; r.open = 3; count('revoltsEnded'); }
      r.happiness = c.happiness;
      if (c.revolt !== r.phase || c.systemChangeOpen !== r.open || c.unhappyTurns !== r.below) bad(`${c.data.id} revolt is ${c.unhappyTurns}/${c.revolt}/${c.systemChangeOpen}, ${r.below}/${r.phase}/${r.open} expected`);
    }
  }

  const run: Record<StageName, Stage> = { ...stages, taxesAndBudget: taxes, workforce, nationalDevelopment: development, worldSimulation: trade, annualResults: results };
  for (let t = 0; t < TURNS; t++) {
    try {
      nextTurn(g, { stages: run });
    } catch (e) { // show what the checks found before the game stopped
      throw new Error([...problems.slice(0, 5), `the game stopped: ${String(e)}`].join('\n'));
    }
  }
  return { game: g, problems, outcomes, stats, story, gdp };
}

const plain = play('plain');
const mixed = play('mixed');
const runs = [plain, mixed];

test('20 turns played twice with one seed are identical, with mixed systems, tax rates and revolts', () => {
  const again = play('mixed').game;
  const g = mixed.game;
  assert.equal(g.turn, TURNS + 1);
  // Piece by piece: the whole game is too long for one text.
  assert.equal(JSON.stringify({ ...again, ledger: 0, calcLog: 0 }), JSON.stringify({ ...g, ledger: 0, calcLog: 0 }));
  assert.equal(JSON.stringify(again.ledger), JSON.stringify(g.ledger));
  assert.equal(again.calcLog.entries.length, g.calcLog.entries.length);
  for (let i = 0; i < g.calcLog.entries.length; i++) if (JSON.stringify(again.calcLog.entries[i]) !== JSON.stringify(g.calcLog.entries[i])) assert.fail(`calculation ${i} differs`);
});

test('income = spending + change in reserve, every payment is explained, and services, infrastructure, happiness, migration and revolts match the formulas', (t) => {
  for (const r of runs) {
    assert.deepEqual(r.problems.slice(0, 20), []);
    assert.equal(r.stats.countryTurns, 140 * TURNS);
    for (const k of ['taxes', 'resource sales', 'tourist fees', ...departmentKeys.filter((k) => k !== 'science' && k !== 'defence'), 'inflation', 'lostToInflation', 'lostToEfficiency', 'belowFullEfficiency']) assert.ok(r.stats[k] > 0, `${k} happened`);
    const h = r.game.countries.map((c) => c.happiness);
    t.diagnostic(`world GDP, billions: turn 1 ${(r.gdp[0] / 1e9).toFixed(0)}, 15 ${(r.gdp[14] / 1e9).toFixed(0)}, 20 ${(r.gdp[19] / 1e9).toFixed(0)}; reserve ${(world(r.game, (c) => c.money) / 1e9).toFixed(0)}; happiness ${Math.min(...h).toFixed(1)} to ${Math.max(...h).toFixed(1)}`);
    t.diagnostic(JSON.stringify(Object.fromEntries(Object.entries(r.stats).map(([k, v]) => [k, Math.round(v * 100) / 100]))));
  }
  for (const k of ['migrants', 'countryTurnsOnStrike', 'foodCap', 'shortOfStaff']) assert.ok(mixed.stats[k] > 0, `${k} happened`);
});

test('the forced revolt starts, does its damage, ends by the rules, and then the system may be changed once', (t) => {
  const s1 = mixed.story;
  t.diagnostic(s1.slice(0, 9).map((x) => `${x.turn}: H ${x.happiness.toFixed(0)}, revolt ${x.revolt}, strike ${(x.strike * 100).toFixed(0)}%, ${x.system}`).join(' | '));
  const first = s1.findIndex((x) => x.revolt === 1);
  assert.ok(first >= 1 && s1[first].happiness < 0 && s1[first - 1].happiness < 0, 'two turns below the threshold of 0');
  assert.equal(s1[first].strike, 0, 'it acts from the next turn');
  assert.ok(s1[first + 1].strike > 0.05);
  assert.ok(mixed.stats.damageCompared > 0.05, 'output was compared with the same year without the strike');
  const extra = s1.findIndex((x) => x.revolt === 2);
  assert.ok(extra > first && s1[extra].happiness >= 0 && s1[extra].taxRate === s.taxRate, 'happiness came back with the lower tax');
  assert.deepEqual([s1[extra + 1].revolt, s1[extra + 1].open, s1[extra + 1].system], [0, 3, 'socialDemocracy'], 'one more turn, then the system may be changed');
  assert.deepEqual([s1[extra + 2].system, s1[extra + 2].open, s1[extra + 2].strike], ['autocracy', 0, 0], 'one change closes it');
  assert.equal(mixed.stats.systemChanged, 1);
  assert.ok(mixed.stats.revoltsStarted > 1, 'another country revolted without being forced');
});

test('impossible orders are refused with a logged reason and change nothing; the others are carried out', (t) => {
  const refused = new Map<string, number>();
  let accepted = 0;
  for (const r of runs) {
    const byId = new Map(r.game.calcLog.entries.map((e) => [e.id, e]));
    for (const x of r.outcomes) {
      if (x.expect === null) {
        assert.equal(x.refusal, '', x.what);
        accepted++;
        continue;
      }
      const e = byId.get(x.calcId) as CalcEntry;
      assert.match(x.refusal, x.expect, x.what);
      assert.equal(e.result.refused, 1, x.what);
      assert.ok(e.note?.startsWith('refused: ') && e.note.endsWith(x.refusal), `${x.what} has the reason in its note`);
      assert.deepEqual([e.moveIds.length, e.changes.length], [0, 0], `${x.what} changed nothing`);
      const key = `${x.what.split(' ')[2]}: ${x.refusal.split(/[:(]/)[0].replace(/\d+/g, 'n')}`;
      refused.set(key, (refused.get(key) ?? 0) + 1);
    }
  }
  t.diagnostic(`${accepted} accepted, ${[...refused.values()].reduce((a, b) => a + b, 0)} refused: ${[...refused.keys()].join('; ')}`);
  for (const k of [...closed.map((d) => `shares: ${d} is not open`), 'shares: the shares add up', 'shares: unknown department', 'tax: the highest tax rate', 'tax: the tax rate must be', 'system: unknown system', 'system: the country already has',
    'system: a system may be changed only after', 'enrolment: unknown course', 'enrolment: over-allocation', 'enrolment: move limit', 'enrolment: too few teachers', 'enrolment: not enough education money']) {
    assert.ok([...refused.keys()].some((x) => x.startsWith(k)), `"${k}" happened`);
  }
});

test('nothing is below 0 after any single move; totals balance and every change is logged', (t) => {
  for (const r of runs) {
    const g = r.game;
    const h = newGame(SEED, s, Object.fromEntries(g.countries.map((c) => [c.data.id, c.data.id === FORCED && r === mixed ? 'socialDemocracy' : c.system])));
    const balances = { ...snapshot(h).balances };
    for (const m of g.ledger.moves) {
      balances[m.from] = (balances[m.from] ?? 0) - m.amount;
      balances[m.to] = (balances[m.to] ?? 0) + m.amount;
      if (!m.from.startsWith('outside.') && balances[m.from] < 0) assert.fail(`move ${m.id}: ${m.from} is ${balances[m.from]}`);
    }
    const end = snapshot(g).balances;
    for (const a of Object.keys(end)) assert.equal(balances[a] ?? 0, end[a], a);
    assert.deepEqual(totalsByKind(snapshot(g)), totalsByKind(snapshot(h)));
    assert.deepEqual(checkCalcLog(calcSnapshot(h), g), []);
    t.diagnostic(`${g.ledger.moves.length} moves, ${g.calcLog.entries.length} calculations`);
  }
});
