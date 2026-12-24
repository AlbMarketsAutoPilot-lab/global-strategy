// Phase 5 acceptance check (Part XIII: "A country starting at GDP 0 develops by valid rules"). Step 9.
// 20 turns with the real stages and settings. The orders come from the test's development plan (dev-plan.ts), the same for
// all 140 countries, and a few countries also give impossible orders. The checks work from the ledger's moves and from the
// balances noted before each stage, with the formulas of section 6 written out again here, not with the game's own results.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import { capitalKeys, goodKeys, resourceKeys, type CountryState, type GoodKey, type ResourceKey, type SubBranchKey } from '../src/game/world-turn1.ts';
import { economicSectorKeys, snapshot, totalsByKind, type EconomicSectorKey, type Move } from '../src/game/ledger.ts';
import { calcSnapshot, checkCalcLog, type CalcEntry } from '../src/game/calclog.ts';
import { inflationStage, taxStage } from '../src/game/budget.ts';
import { departmentStage } from '../src/game/departments.ts';
import { nextTurn, stages, type Stage, type StageName } from '../src/game/turn.ts';
import { capacityInBuild, capacityUnitCost, type CapacityOrder } from '../src/game/extraction.ts';
import { publicInvestmentStage, type InvestmentOrder } from '../src/game/investment.ts';
import { economyStage } from '../src/game/production.ts';
import { lastTurnInputs, populationStage } from '../src/game/population.ts';
import { countShortage } from '../src/game/food.ts';
import { tradeFood } from '../src/game/foodmarket.ts';
import { basePrices } from '../src/game/prices.ts';
import { yearlyLimit } from '../src/game/resources.ts';
import { settings as s } from '../src/game/settings.ts';
import { tradeStage, type TradeOrder } from '../src/game/trade.ts';
import { scienceStage } from '../src/game/science.ts';
import { workforceStage, type WorkforceOrder } from '../src/game/workforce.ts';
import { developmentPlan } from '../src/dev/dev-plan.ts';

const SEED = 12345;
const TURNS = 20;
/** The country that also gives impossible orders, and one whose first budget cannot pay for its iron mines. */
const WRONG = 'germany';
const POOR = 'australia';
const LIMITED = ['tourism', 'trade', 'finance'] as const;
const GOODS = ['agriculture', 'mining', 'energy', 'industry', 'manufacturing'] as const;
const A = s.productionConstantA;

type Expect = RegExp | null; // null = must be accepted; a pattern = must be refused with a matching reason
interface Outcome { what: string; refusal: string; calcId: number; expect: Expect }
interface Run {
  game: GameState;
  outcomes: Outcome[];
  problems: string[];
  stats: Record<string, number>;
  /** GDP of each country, by turn. */
  gdp: Map<string, number>[];
}

const effective = (w: Record<'unskilled' | 'skilled' | 'expert', number>): number => w.unskilled + 2 * w.skilled + 3 * w.expert;
/** The most effective workers that this many jobs can hold: experts first, then skilled. */
function inJobs(c: CountryState, k: EconomicSectorKey, jobs: number): number {
  const expert = Math.min(c.jobs.expert[k], jobs);
  const skilled = Math.min(c.jobs.skilled[k], jobs - expert);
  return effective({ expert, skilled, unskilled: Math.min(c.jobs.unskilled[k], jobs - expert - skilled) });
}
/** Section 47, for output: +10% per level, levels on the same output added, Robotics on top. */
const SCIENCES: Partial<Record<EconomicSectorKey, SubBranchKey[]>> = { agriculture: ['agriculture'], mining: ['mining'], energy: ['energy'], industry: ['industry'],
  manufacturing: ['manufacturing', 'semiconductors'], services: ['services', 'computing'], trade: ['computing'], finance: ['computing'] };
const levels = (c: CountryState, ...of: SubBranchKey[]): number => of.reduce((a, k) => a + (c.research.level[k] ?? 0), 0);
const robots = (c: CountryState, k: EconomicSectorKey): number => (k === 'mining' || k === 'industry' || k === 'manufacturing' ? 1 + levels(c, 'robotics') / 10 : 1);
const boost = (c: CountryState, k: EconomicSectorKey): number => (1 + levels(c, ...(SCIENCES[k] ?? [])) / 10) * robots(c, k) * (['agriculture', 'mining', 'energy'].includes(k) ? 1 : c.qualityOfLife);
/** Section 6: A × workers × (1 + 2k ÷ (k + 1)), k = capital ÷ (A × workers). */
function formula(workers: number, capital: number): number {
  if (workers === 0) return 0;
  const k = capital / (A * workers);
  return A * workers * (1 + (2 * k) / (k + 1));
}

function play(seed: number, withPlan: boolean): Run {
  const game = newGame(seed);
  const base = basePrices(game);
  const plan = developmentPlan();
  const byId = new Map(game.countries.map((c) => [c.data.id, c]));
  const country = (id: string): CountryState => byId.get(id) as CountryState;
  const outcomes: Outcome[] = [];
  const problems: string[] = [];
  const stats: Record<string, number> = {};
  const gdp: Map<string, number>[] = [];
  const count = (k: string, n = 1): void => { stats[k] = (stats[k] ?? 0) + n; };
  const bad = (what: string): void => { problems.push(`turn ${game.turn}: ${what}`); };
  /** Moves since `from` added up under the key that `pick` gives. */
  const sums = (from: number, pick: (m: Move) => string | null): Map<string, number> => {
    const out = new Map<string, number>();
    for (let i = from; i < game.ledger.moves.length; i++) {
      const key = pick(game.ledger.moves[i]);
      if (key !== null) out.set(key, (out.get(key) ?? 0) + game.ledger.moves[i].amount);
    }
    return out;
  };
  const record = <T,>(kind: string, results: readonly { order: T; calcId: number }[], refusal: (i: number) => string, expect: readonly Expect[]): void => {
    assert.equal(results.length, expect.length, `every ${kind} order has a result`);
    results.forEach((r, i) => outcomes.push({ what: `turn ${game.turn} ${kind} ${JSON.stringify(r.order)}`, refusal: refusal(i), calcId: r.calcId, expect: expect[i] }));
  };
  let turnStart = 0;
  /** Money after the taxes, this turn. */
  const available = new Map<string, number>();
  let taxable = new Map<string, number>();

  const taxes: Stage = (g) => {
    turnStart = g.ledger.moves.length;
    if (withPlan) {
      inflationStage(g);
      taxStage(g);
      const orders = departmentStage(g, (id) => plan.shares(g, country(id)));
      record('shares', orders, (i) => orders[i].reason, orders.map(() => null));
    } else stages.taxesAndBudget(g);
    for (const c of g.countries) available.set(`${c.data.id}.money`, c.money);
    const tax = sums(turnStart, (m) => (m.reason === 'taxes' ? m.to : null));
    for (const c of g.countries) {
      const labour = A * effective(c.workers);
      const of = g.turn === 1 ? labour : taxable.get(c.data.id) as number;
      const got = tax.get(`${c.data.id}.money`) ?? 0;
      if (Math.abs(got - of * s.taxRate) > 1) bad(`${c.data.id} tax ${got} of ${of}`);
    }
  };

  const workforce: Stage = (g) => {
    if (!withPlan) return stages.workforce(g);
    plan.startTurn(g);
    const expect: Expect[] = [];
    const { orders } = workforceStage(g, (id) => {
      const c = country(id);
      const list: WorkforceOrder[] = [];
      const wrong = (o: WorkforceOrder, e: RegExp): void => { list.push(o); expect.push(e); };
      if (id === WRONG) {
        wrong({ level: 'unskilled', from: 'services', to: 'finance', amount: 1 }, /unskilled workers cannot work in finance/);
        wrong({ level: 'expert', from: 'services', to: 'industry', amount: c.jobs.expert.services + 1 }, /^over-allocation/);
        wrong({ level: 'unskilled', from: 'services', to: 'industry', amount: c.jobs.unskilled.services }, /^move limit/);
      }
      for (const o of plan.workforce(g, c)) { list.push(o); expect.push(null); }
      return list;
    });
    record('workforce', orders, (i) => orders[i].reason, expect);
  };

  const development: Stage = (g) => {
    const from = g.ledger.moves.length;
    const firstCalc = g.calcLog.entries.length;
    const before = new Map(g.countries.map((c) => {
      const mines = {} as Record<ResourceKey, number>;
      for (const r of resourceKeys) {
        mines[r] = c.extractionCapacity[r];
        for (const [ready, n] of Object.entries(c.capacityBuilds[r])) if (Number(ready) <= g.turn) mines[r] += n;
        if (!s.extractionNeedsCapacity[r]) mines[r] = Infinity;
        mines[r] = Math.min(mines[r], yearlyLimit(c, r, s));
      }
      return [c.data.id, { output: { ...c.output }, capital: { ...c.capital }, economy: c.budget.economy, mines }] as const;
    }));

    const investment = new Map<string, InvestmentOrder[]>();
    const expect: Expect[] = [];
    const built = economyStage(g, withPlan ? (id) => {
      const c = country(id);
      const list: CapacityOrder[] = [];
      const wrong = (resource: ResourceKey, amount: number, e: RegExp): void => { list.push({ resource, amount }); expect.push(e); };
      if (id === WRONG) {
        const room = yearlyLimit(c, 'coalKt', s) - c.extractionCapacity.coalKt - capacityInBuild(c, 'coalKt');
        wrong('coalKt', room + 1, /^over the yearly limit/);
        wrong('farmlandHa', 1, /needs no extraction capacity$/);
        wrong('coalKt', -1, /^amount must be/);
        wrong('bauxiteKt', 1, /^the country has no bauxiteKt/);
      }
      if (id === POOR && g.turn === 1) wrong('ironOreKt', yearlyLimit(c, 'ironOreKt', s), /^not enough money/);
      const p = plan.invest(g, c);
      investment.set(id, p.investment);
      for (const o of p.capacity) { list.push(o); expect.push(null); }
      return list;
    } : undefined);
    if (withPlan) record('capacity', built, (i) => built[i].reason, expect);

    checkProduction(g, from, before);
    const mines = sums(from, (m) => (m.reason === 'extraction capacity' ? m.from : null));

    const investFrom = g.ledger.moves.length;
    const expectInvest: Expect[] = [];
    const done = publicInvestmentStage(g, withPlan ? (id) => {
      const list: InvestmentOrder[] = [];
      const wrong = (sector: string, amount: number, e: RegExp): void => { list.push({ sector, amount } as InvestmentOrder); expectInvest.push(e); };
      if (id === WRONG) {
        wrong('mining', 1000, /^mines are built with capacity orders/);
        wrong('casinos', 1000, /^unknown sector/);
        wrong('industry', 0, /^amount must be/);
        wrong('industry', country(id).budget.economy + 1, /^not enough money/);
      }
      for (const o of investment.get(id) as InvestmentOrder[]) { list.push(o); expectInvest.push(null); }
      return list;
    } : undefined);
    if (withPlan) record('investment', done, (i) => done[i].reason, expectInvest);

    const invests = sums(investFrom, (m) => (m.reason === 'public investment' ? m.from : null));
    const spentBy = sums(from, (m) => (m.from.endsWith('.money') && !m.from.startsWith('outside.') ? m.from : null));
    // What must arrive and be lost, from the orders alone: each payment × budget efficiency, rounded down.
    const arrives = new Map<string, number>();
    const paidFor = new Map<string, number>();
    if (withPlan) for (const c of g.countries) for (const o of investment.get(c.data.id) as InvestmentOrder[]) {
      arrives.set(c.data.id, (arrives.get(c.data.id) ?? 0) + Math.floor(o.amount * c.budgetEfficiency + 1e-6));
      paidFor.set(c.data.id, (paidFor.get(c.data.id) ?? 0) + o.amount);
    }
    for (const c of g.countries) {
      const id = c.data.id;
      const b = before.get(id) as { economy: number; capital: Record<string, number> };
      const invested = invests.get(`${id}.money`) ?? 0;
      const mined = mines.get(`${id}.money`) ?? 0;
      const spent = spentBy.get(`${id}.money`) ?? 0;
      if (spent > b.economy) bad(`${id} paid ${spent}, its economy department had ${b.economy}`);
      if (Math.abs(invested - (arrives.get(id) ?? 0)) > 0) bad(`${id} invested ${invested}, ${arrives.get(id)} should arrive`);
      const mineOrders = spent - (paidFor.get(id) ?? 0); // price of the mines, what is lost included
      if (Math.abs(mineOrders * c.budgetEfficiency - mined) > resourceKeys.length) bad(`${id} paid ${mineOrders} for mines worth ${mined}`);
      if (spent > invested + mined) count('efficiencyLost', (spent - invested - mined) / 1e9);
      let added = 0;
      for (const k of capitalKeys) added += c.capital[k] - (b.capital[k] - Math.round(b.capital[k] * (s.capitalWear - 0.002 * (c.research.level.materials ?? 0))));
      if (added !== invested) bad(`${id} capital grew by ${added}, paid ${invested}`);
      if (invested > 0) count('publicInvestments');
    }
    assert.ok(g.calcLog.entries.length > firstCalc);
    scienceStage(g);
    populationStage(g, lastTurnInputs(g));
  };

  /** No output without workers and inputs, none above the formula, capacity, yearly limit or demand limit. */
  function checkProduction(g: GameState, from: number, before: ReadonlyMap<string, { output: Record<string, number>; capital: Record<string, number>; mines: Record<ResourceKey, number> }>): void {
    const dug = sums(from, (m) => (m.from.startsWith('outside.nature.') ? m.to : null));
    const used = sums(from, (m) => (m.to.startsWith('outside.use.') ? `${m.from.split('.')[0]}.${m.from.split('.')[2]}.${m.reason}` : null));
    for (const c of g.countries) {
      const id = c.data.id;
      const b = before.get(id) as { output: Record<string, number>; capital: Record<string, number>; mines: Record<ResourceKey, number> };
      const o = c.output;
      const use = (r: ResourceKey, reason: string): number => used.get(`${id}.${r}.${reason}`) ?? 0;
      /** Fails if `made` is more than `may`, beyond rounding. */
      const atMost = (what: string, made: number, may: number): void => {
        if (made > may * (1 + 1e-9) + 1) bad(`${id} ${what}: ${made}, at most ${may}`);
        if (made > 0) count(what);
      };
      const goods = GOODS.reduce((a, k) => a + b.output[k], 0);

      // Workers and capital.
      for (const k of ['energy', 'industry', 'manufacturing', ...LIMITED] as const) atMost(`${k} from workers and capital`, o[k], boost(c, k) * formula(inJobs(c, k, Math.floor(b.capital[k] / (A * robots(c, k)) + 1e-6)), b.capital[k]));
      atMost('agriculture from workers and capital', o.agriculture, boost(c, 'agriculture') * formula(inJobs(c, 'agriculture', Infinity), b.capital.agriculture));
      const labour = A * inJobs(c, 'services', Infinity);
      atMost('services from workers and capital', o.services, boost(c, 'services') * formula(labour / A, b.capital.services));

      // Mines: capacity, yearly limit, miners, and the same amount in money.
      let mined = 0;
      let mineCapital = 0;
      let powered = 0;
      let rounding = 5; // each sector is rounded on its own, and each mine by up to one unit
      for (const r of resourceKeys) {
        const n = dug.get(`${id}.stocks.${r}`) ?? 0;
        if (n > b.mines[r]) bad(`${id} extracted ${n} ${r}, at most ${b.mines[r]}`);
        if (!s.extractionNeedsCapacity[r]) continue;
        mined += n * (base[r] as number);
        mineCapital += b.mines[r] * (base[r] as number) * s.capacityCostYears;
        if (!['oilKbd', 'gasBcm', 'coalKt', 'uraniumTu', ...(levels(c, 'renewableEnergy') > 0 ? ['lithiumT'] : [])].includes(r)) {
          powered += n * (base[r] as number);
          rounding += s.sectorNeeds.mining.energy * (base[r] as number);
        }
      }
      atMost('mining from extraction', o.mining, mined);
      atMost('mining from workers and capital', o.mining, boost(c, 'mining') * formula(inJobs(c, 'mining', Infinity), mineCapital));

      // Materials, fuel, energy and industry products. A resource is taken in whole units, so what was made fits what was used.
      const n = s.sectorNeeds;
      for (const r of ['ironOreKt', 'copperKt', 'bauxiteKt', 'forestKm2'] as const) atMost(`industry from ${r}`, o.industry, (use(r, 'industry') * 1000 * (1 + levels(c, 'industry') / 10)) / n.industry[r]);
      for (const r of ['rareEarthsT', 'lithiumT'] as const) atMost(`manufacturing from ${r}`, o.manufacturing, (use(r, 'manufacturing') * 1000 * (1 + levels(c, 'manufacturing') / 10)) / n.manufacturing[r]);
      atMost('manufacturing from industry products', o.manufacturing, (o.industry * (1 + levels(c, 'manufacturing') / 10)) / n.manufacturing.industryProducts);
      let fuel = 0;
      for (const [r, per] of Object.entries(s.fuelAmounts)) fuel += (use(r as ResourceKey, 'energy (fuel)') / per) * (r === 'lithiumT' ? 1 + levels(c, 'renewableEnergy') / 10 : 1);
      if (levels(c, 'renewableEnergy') === 0 && use('lithiumT', 'energy (fuel)') > 0) bad(`${id} burned lithium without Renewable energy`);
      if (use('lithiumT', 'energy (fuel)') > 0) count('lithiumBurned', use('lithiumT', 'energy (fuel)'));
      atMost('energy from fuel', o.energy, (fuel * 1000) / n.energy.fuel);
      const energy = n.industry.energy * o.industry + n.manufacturing.energy * o.manufacturing + n.mining.energy * powered + n.trade.energy * (o.trade + o.tourism + o.finance);
      atMost('energy used', energy, o.energy + rounding);
      atMost('agriculture from farmland', o.agriculture, use('farmlandHa', 'agriculture') * s.food.perHectare * (1 + levels(c, 'biotechnology') / 10) * s.food.outputPerUnit);
      atMost('agriculture from water', o.agriculture, (use('waterKm3', 'agriculture') * 1000) / n.agriculture.waterKm3);
      if ((dug.get(`${id}.stocks.food`) ?? 0) * s.food.outputPerUnit > o.agriculture) bad(`${id} grew more food than its agriculture output`);

      // Demand limits, from last turn's goods output. The culture factor is 1 while nobody has culture.
      for (const k of LIMITED) atMost(`${k} within its demand limit`, o[k], goods * s.demandLimits[k]);
      atMost('services within the demand limit', o.services, labour * boost(c, 'services') + goods * s.demandLimits.servicesCapital);
      for (const k of LIMITED) if (o[k] > 0 && o[k] >= goods * s.demandLimits[k] - 2) count('atTheDemandLimit');
    }
  }

  const trade: Stage = (g) => {
    if (!withPlan) return stages.worldSimulation(g);
    const had = new Map(g.countries.map((c) => [`${c.data.id}.money`, c.budget.economy + c.budget.science]));
    const from = g.ledger.moves.length;
    const orders: TradeOrder[] = [
      { countryId: WRONG, resource: 'food' as ResourceKey, amount: 1 }, { countryId: WRONG, resource: 'farmlandHa', amount: 1 },
      { countryId: WRONG, resource: 'oilKbd', amount: -5 }, { countryId: 'atlantis', resource: 'oilKbd', amount: 1 }];
    const expect: Expect[] = [/^food is bought by the people/, /has no world price/, /^amount must be/, /^unknown country/];
    for (const o of plan.purchases(g)) { orders.push(o); expect.push(null); }
    const res = tradeStage(g, orders);
    record('trade', res.orders, (i) => res.orders[i].refusal, expect);
    count('trades', res.trades.length);
    for (const [a, n] of sums(from, (m) => (m.from.endsWith('.money') ? m.from : null))) if (n > (had.get(a) as number)) bad(`${a} paid ${n}, had ${had.get(a)}`);
    plan.afterTrade(res.orders);
    countShortage(g, tradeFood(g));
  };

  const results: Stage = (g) => {
    const capital = new Map(g.countries.map((c) => [c.data.id, { ...c.capital }]));
    const building = new Map(g.countries.map((c) => [c.data.id, resourceKeys.map((r) => capacityInBuild(c, r))]));
    const firstCalc = g.calcLog.entries.length;
    const food = new Map<string, number>();
    const resourceIncome = new Map<string, number>();
    for (let i = firstCalc - 1; i >= 0 && g.calcLog.entries[i].turn === g.turn; i--) {
      const e = g.calcLog.entries[i];
      if (e.rule === 'foodTrade') {
        food.set(e.subject, (food.get(e.subject) ?? 0) + e.result.paid + e.result.transport);
      }
    }
    for (const [a, n] of sums(turnStart, (m) => (m.kind === 'money' && !m.from.startsWith('outside.') && !m.to.startsWith('outside.') ? m.to.split('.')[0] : null))) resourceIncome.set(a, n);
    stages.annualResults(g);
    // The whole turn: every payment names its department, and each pays at most its share; health, infrastructure and education all of it.
    for (let i = turnStart; i < g.ledger.moves.length; i++) {
      const m = g.ledger.moves[i];
      if (m.kind === 'money' && !m.from.startsWith('outside.') && m.department === undefined && m.reason !== 'inflation on the reserve') bad(`move ${m.id} (${m.reason}) names ${String(m.department)}`);
    }
    const payments = sums(turnStart, (m) => (m.kind === 'money' && m.department !== undefined ? `${m.from} ${m.department}` : null));
    for (const [a, n] of payments) if (n > (available.get(a.split(' ')[0]) as number) * country(a.split('.')[0]).departmentShares[a.split(' ')[1] as 'economy'] + 1) bad(`${a} paid ${n} of ${available.get(a)} in the turn`);
    for (const c of g.countries) for (const k of ['health', 'infrastructure', 'education'] as const) {
      const share = (available.get(`${c.data.id}.money`) as number) * c.departmentShares[k];
      if (Math.abs((payments.get(`${c.data.id}.money ${k}`) ?? 0) - share) > 1) bad(`${c.data.id} ${k} did not spend its share ${share}`);
    }
    if (withPlan) plan.afterYear(g);

    // GDP: the 7 other sectors in full; mining and farming only what was used or sold, and nothing bought from others.
    const flow = new Map<string, { made: number; returned: number; sold: number; paid: number }>();
    const at = (address: string): { made: number; returned: number; sold: number; paid: number } => {
      const [id, , good] = address.split('.');
      const key = `${id}.${good}`;
      let f = flow.get(key);
      if (f === undefined) flow.set(key, f = { made: 0, returned: 0, sold: 0, paid: 0 });
      return f;
    };
    // Money a seller got, by the calculation of the sale: a money move for resources, the log for food, which the people pay.
    const price = new Map<number, number>();
    for (let i = turnStart; i < g.ledger.moves.length; i++) {
      const m = g.ledger.moves[i];
      if (m.kind === 'money' && !m.from.startsWith('outside.') && !m.to.startsWith('outside.')) price.set(m.calcId as number, m.amount);
    }
    for (let i = firstCalc - 1; i >= 0 && g.calcLog.entries[i].turn === g.turn; i--) if (g.calcLog.entries[i].rule === 'foodTrade') price.set(g.calcLog.entries[i].id, g.calcLog.entries[i].result.paid);
    for (let i = turnStart; i < g.ledger.moves.length; i++) {
      const m = g.ledger.moves[i];
      if (m.to.includes('.stocks.') && m.from.startsWith('outside.nature.')) at(m.to).made += m.amount;
      if (m.from.includes('.stocks.') && m.to.startsWith('outside.nature.')) at(m.from).returned += m.amount;
      if (m.from.includes('.stocks.') && m.to.includes('.stocks.')) {
        at(m.from).sold += m.amount;
        at(m.from).paid += price.get(m.calcId as number) as number;
      }
    }
    let sales = 0;
    let income = 0;
    taxable = new Map();
    for (const c of g.countries) {
      const id = c.data.id;
      let expected = 0;
      let ownSales = 0;
      for (const r of goodKeys) {
        const f = flow.get(`${id}.${r}`);
        const atHome = base[r as GoodKey];
        if (f === undefined || atHome === undefined) continue;
        const kept = Math.max(0, f.made - f.returned); // the country's own units that were used or sold
        const sold = Math.min(f.sold, kept); // what it sold beyond that, it had bought: the first seller counted it
        const paid = f.sold > 0 ? (f.paid * sold) / f.sold : 0;
        expected += (kept - sold) * atHome + paid;
        if (r !== 'food') ownSales += paid;
        if (f.sold > sold) count('goodsResold');
        if (f.returned > 0) count('goodsUnsold');
      }
      for (const k of economicSectorKeys) if (k !== 'mining' && k !== 'agriculture') expected += c.output[k];
      if (Math.abs(c.gdp - expected) > 3) bad(`${id} GDP is ${c.gdp}, ${expected} expected`);
      if (Math.abs(c.resourceSales - ownSales) > 2) bad(`${id} resource sales are ${c.resourceSales}, ${ownSales} expected`);
      sales += c.resourceSales;
      income += resourceIncome.get(id) ?? 0;
      taxable.set(id, c.gdp - c.resourceSales);
    }
    if (sales > income) bad('the world counts more resource sales than were paid');

    // Private investment: at most 15% of the people's money, and never the money they spent on imported food.
    for (let i = firstCalc; i < g.calcLog.entries.length; i++) {
      const e = g.calcLog.entries[i];
      if (e.rule !== 'privateInvestment') continue;
      const c = country(e.subject);
      const may = Math.min(c.peopleMoney * s.privateInvestment.share, c.peopleMoney - (food.get(e.subject) ?? 0));
      let added = 0;
      for (const k of capitalKeys) added += c.capital[k] - (capital.get(e.subject) as Record<string, number>)[k];
      resourceKeys.forEach((r, j) => { const units = capacityInBuild(c, r) - (building.get(e.subject) as number[])[j]; if (units > 0) added += Math.floor(units * capacityUnitCost(s, r, base)); });
      if (added > Math.max(0, may) + 1) bad(`${e.subject} people invested ${added}, had ${may}`);
      if (Math.abs(added - e.result.invested) > resourceKeys.length) bad(`${e.subject} people paid ${e.result.invested} for ${added}`);
      count('privatePlanned', e.result.planned / 1e9);
      count('privateInvested', added / 1e9);
    }
    gdp.push(new Map(g.countries.map((c) => [c.data.id, c.gdp])));
  };

  const run: Record<StageName, Stage> = { ...stages, taxesAndBudget: taxes, workforce, nationalDevelopment: development, worldSimulation: trade, annualResults: results };
  for (let t = 0; t < TURNS; t++) {
    try {
      nextTurn(game, { stages: run });
    } catch (e) { // show what the checks found before the game stopped
      throw new Error([...problems.slice(0, 5), `the game stopped: ${String(e)}`].join('\n'));
    }
  }
  return { game, outcomes, problems, stats, gdp };
}

const first = play(SEED, true);
const g = first.game;
const total = (m: ReadonlyMap<string, number>): number => [...m.values()].reduce((a, b) => a + b, 0);

test('20 turns played twice with one seed are identical', () => {
  const second = play(SEED, true);
  assert.equal(g.turn, TURNS + 1);
  assert.deepEqual(second.gdp, first.gdp);
  // Piece by piece: the whole game is too long for one text.
  assert.equal(JSON.stringify({ ...second.game, ledger: 0, calcLog: 0 }), JSON.stringify({ ...g, ledger: 0, calcLog: 0 }));
  assert.equal(JSON.stringify(second.game.ledger), JSON.stringify(g.ledger));
  assert.equal(second.game.calcLog.entries.length, g.calcLog.entries.length);
  for (let i = 0; i < g.calcLog.entries.length; i++) if (JSON.stringify(second.game.calcLog.entries[i]) !== JSON.stringify(g.calcLog.entries[i])) assert.fail(`calculation ${i} differs`);
});

test('every country develops from GDP 0, and the world does better with the plan than without orders', (t) => {
  for (const c of newGame(SEED).countries) {
    assert.equal(c.gdp, 0);
    assert.equal(c.money, 0);
    for (const k of capitalKeys) assert.equal(c.capital[k], 0);
  }
  const start = first.gdp[0];
  const end = first.gdp[TURNS - 1];
  for (const [id, n] of start) {
    assert.ok(n > 0, `${id} has GDP on turn 1`);
    assert.ok((end.get(id) as number) > n, `${id} grows: ${n} → ${end.get(id)}`);
  }
  const idle = play(SEED, false);
  assert.deepEqual(idle.problems.slice(0, 20), []);
  assert.ok(total(end) > total(idle.gdp[TURNS - 1]));
  t.diagnostic(`world GDP, billions: turn 1 ${(total(start) / 1e9).toFixed(0)}, turn 10 ${(total(first.gdp[9]) / 1e9).toFixed(0)}, turn 15 ${(total(first.gdp[14]) / 1e9).toFixed(0)}, turn 20 ${(total(end) / 1e9).toFixed(0)}, without orders ${(total(idle.gdp[TURNS - 1]) / 1e9).toFixed(0)}; reserve on turn 20 ${(g.countries.reduce((a, c) => a + c.money, 0) / 1e9).toFixed(0)}, without orders ${(idle.game.countries.reduce((a, c) => a + c.money, 0) / 1e9).toFixed(0)}`);
});

test('no output without workers and inputs or above a demand limit, no investment above the money there is, GDP counts nothing twice', (t) => {
  assert.deepEqual(first.problems.slice(0, 20), []);
  // Every situation really happened.
  for (const k of ['industry from ironOreKt', 'manufacturing from rareEarthsT', 'energy from fuel', 'mining from extraction', 'atTheDemandLimit', 'goodsResold', 'goodsUnsold', 'trades', 'publicInvestments', 'efficiencyLost', 'privateInvested']) {
    assert.ok(first.stats[k] > 0, `${k} happened`);
  }
  t.diagnostic(JSON.stringify(first.stats));
});

test('every order of the plan is accepted; impossible orders are refused with a logged reason and change nothing', (t) => {
  const byId = new Map(g.calcLog.entries.map((e) => [e.id, e]));
  const refused = new Map<string, number>();
  let accepted = 0;
  for (const x of first.outcomes) {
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
    const key = `${x.what.split(' ')[2]} ${x.expect}`;
    refused.set(key, (refused.get(key) ?? 0) + 1);
  }
  assert.equal(refused.size, 16, `every kind of refusal happened: ${[...refused.keys()].join(', ')}`);
  t.diagnostic(`${accepted} accepted, ${[...refused.values()].reduce((a, b) => a + b, 0)} refused, of ${refused.size} kinds`);
});

test('no money, stock or group of workers is below 0 after any single move', () => {
  const balances = { ...snapshot(newGame(SEED)).balances };
  for (const m of g.ledger.moves) {
    balances[m.from] = (balances[m.from] ?? 0) - m.amount;
    balances[m.to] = (balances[m.to] ?? 0) + m.amount;
    if (!m.from.startsWith('outside.') && balances[m.from] < 0) assert.fail(`move ${m.id}: ${m.from} is ${balances[m.from]}`);
  }
  const end = snapshot(g).balances;
  for (const a of Object.keys(end)) assert.equal(balances[a] ?? 0, end[a], a);
});

test('totals balance and every change is logged over all 20 turns', (t) => {
  const h = newGame(SEED);
  assert.deepEqual(totalsByKind(snapshot(g)), totalsByKind(snapshot(h)));
  assert.deepEqual(checkCalcLog(calcSnapshot(h), g), []);
  const ids = new Set(g.calcLog.entries.map((e) => e.id));
  for (const m of g.ledger.moves) if (m.calcId === undefined || !ids.has(m.calcId)) assert.fail(`move ${m.id} has no calculation`);
  t.diagnostic(`${g.ledger.moves.length} moves, ${g.calcLog.entries.length} calculations`);
});
