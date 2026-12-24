// A simple development plan for the tests and the test page (Phase 5 step 9, Phase 8b; owner, 22 December 2026). It is not a game rule and not the AI:
// it gives the same orders by the same rules in every country, so that the economy can be tested with orders. Each turn:
// 0. it spends only the economy department's money (Phase 6 step 3) and counts what budget efficiency loses; economy gets
//    1.25 × what it spent last turn, from 10% to 40% of the money, and the others the rest, 25:20:15 (Phase 6 step 5b);
// 1. mines to sell: at most 25% of the budget, for resources priced above 0.7× base, only with enough miners and energy;
// 2. tourism, trade and finance up to their demand limits;
// 3. factories, 60% industry and 40% manufacturing, as many as the budget can pay for;
// 4. what is left: services and farm machines, then more mines to sell.
// Steps 2 and 3 are bought as one package with the power plants, own mines and purchases they need, so there are no power
// plants without a use and no factories without power. There are never more new jobs than people who can move. A country
// with Renewable energy burns the lithium its own mines have to spare, but buys and builds none for fuel. A country
// without fuel or metals buys them one turn ahead, and builds no more factories of a kind while the world sells it too little.
import { heirOf } from '../game/conquest-terms.ts';
import type { GameState } from '../game/state.ts';
import type { CapitalKey, CountryState, ResourceKey } from '../game/world-turn1.ts';
import type { CalcEntry } from '../game/calclog.ts';
import { capacityInBuild, capacityUnitCost, type CapacityOrder } from '../game/extraction.ts';
import { demandLimits, isLimited } from '../game/demand.ts';
import { farmersWanted, farmLabourLimit } from '../game/farming.ts';
import { capitalNeeded, effective, formulaOutput, jobsFromCapital, roboticsBoost, sectorWorkers, totalBoost, workersNeeded } from '../game/formula.ts';
import type { InvestmentOrder } from '../game/investment.ts';
import { skillKeys, type EconomicSectorKey, type SkillKey } from '../game/ledger.ts';
import { fuelMines, isFuelMine, minersNeeded, mineValue } from '../game/mining.ts';
import type { ShareOrder } from '../game/departments.ts';
import { basePrices, pricedKeys, type Prices } from '../game/prices.ts';
import { yearlyLimit } from '../game/resources.ts';
import { boostsOf, hasRenewables, lithiumPerFuel, materialsPerOutput, roboticsIn, sectorBoosts, wearRate } from '../game/effects.ts';
import type { TradeOrder, TradeOrderResult } from '../game/trade.ts';
import type { WorkforceOrder } from '../game/workforce.ts';
import { economyMoney } from '../game/satellites.ts';

/** The plan's own numbers. */
const plan = {
  exportShare: 0.25, //       most of the budget for mines to sell
  exportPrice: 0.7, //        only resources priced above this × base
  runningMines: 0.95, //      no new mines to sell while miners or energy run them below this share
  manufacturing: 0.4, //      share of new factories
  factoryJobs: 0.6, //        share of the people who can still move that new factories may ask for
  enoughSold: 0.6, //         factories grow only if last turn's purchases were filled at least this far
  power: 0.05, //             power plants above the need
  importMargin: 1.15, //      money kept for purchases: price + transport
  importReserve: 0.5, //      at most this share of the budget
  servicesCapital: 1, //      money per effective worker, in A
  farmCapital: 1.5, //        the same for farmers
  unsoldFood: 0.02, //        farmers leave when more than this share of the food is unsold
};

const growing = ['industry', 'manufacturing', 'tourism', 'trade', 'finance'] as const;
type Growing = (typeof growing)[number];
type Capital = Record<Growing | 'energy', number>;
const fuels = ['coalKt', 'gasBcm', 'oilKbd', 'uraniumTu'] as const;
const withJobs = [...growing, 'energy'] as const;

const people = (c: CountryState, k: EconomicSectorKey): number => {
  const w = sectorWorkers(c, k);
  return w.unskilled + w.skilled + w.expert;
};
/** Extraction capacity working or being built. */
const capacityOf = (c: CountryState, r: ResourceKey): number => c.extractionCapacity[r] + capacityInBuild(c, r);

/** What running this much capital needs next turn. */
interface Needs {
  energy: number;
  materials: [ResourceKey, number][];
}
/** What it costs to run it, beyond the capital itself, as money that arrives (imports × budget efficiency). */
interface Package {
  power: number;
  mines: { resource: ResourceKey; amount: number }[];
  imports: number;
  cost: number;
}

export interface DevelopmentPlan {
  /** Call at the start of the turn. */
  startTurn(state: GameState): void;
  /** Stage 2, after the taxes: shares for the departments, so that money economy cannot use goes to the others. */
  shares(state: GameState, c: CountryState): ShareOrder | null;
  /** Stage 3. */
  workforce(state: GameState, c: CountryState): WorkforceOrder[];
  /** Stage 4: capacity and public investment together, because they share the budget. */
  invest(state: GameState, c: CountryState): { capacity: CapacityOrder[]; investment: InvestmentOrder[] };
  /** Stage 8: materials and fuel for next turn, for every country. */
  purchases(state: GameState): TradeOrder[];
  /** After stage 8: how far the purchases were filled. */
  afterTrade(results: readonly TradeOrderResult[]): void;
  /** After stage 9: reads this turn's log. */
  afterYear(state: GameState): void;
}

export function developmentPlan(): DevelopmentPlan {
  let base: Prices = {};
  /** Smallest filled share of last turn's purchases, by country and kind. */
  const filled = new Map<string, number>();
  const kindOf = (r: ResourceKey): string => (r === 'rareEarthsT' || r === 'lithiumT' ? 'manufacturing' : (fuelMines as readonly string[]).includes(r) ? 'fuel' : 'industry');
  const production = new Map<string, CalcEntry>();
  /** What economy spent last turn, by money account; read once a turn. */
  let economySpent = { turn: 0, by: new Map<string, number>() };
  function shares(state: GameState, c: CountryState): ShareOrder | null {
    if (state.turn === 1 || c.money === 0) return null;
    if (economySpent.turn !== state.turn) {
      const by = new Map<string, number>();
      for (let i = state.ledger.moves.length - 1; i >= 0 && state.ledger.moves[i].turn >= state.turn - 1; i--) {
        const m = state.ledger.moves[i];
        const from = `${heirOf(state, m.from.split('.')[0])}.money`;
        if (m.turn === state.turn - 1 && m.department === 'economy') by.set(from, (by.get(from) ?? 0) + m.amount);
      }
      economySpent = { turn: state.turn, by };
    }
    const economy = Math.min(0.40, Math.max(0.10, 1.25 * (economySpent.by.get(`${c.data.id}.money`) ?? 0) / c.money));
    const rest = (1 - economy) / 60;
    const spying = state.settings.departmentShares.spying > 0 ? 1 : 0; // taken from health
    return { economy, health: (17 - spying) * rest, infrastructure: 20 * rest, education: 15 * rest, science: 5 * rest, diplomacy: 3 * rest, spying: spying * rest };
  }
  const gdp = new Map<string, CalcEntry>();
  const lastInput = (c: CountryState, key: string): number => production.get(c.data.id)?.inputs[key] ?? 1;

  /** Effective workers per worker of a sector; a guess while it has none. */
  const skill = (state: GameState, c: CountryState, k: EconomicSectorKey): number => {
    const n = people(c, k);
    return n > 0 ? effective(sectorWorkers(c, k), state.settings) / n : k === 'manufacturing' || k === 'finance' ? 2 : 1;
  };
  /** Money one job needs, more with Robotics. */
  const capitalPerJob = (state: GameState, c: CountryState, k: EconomicSectorKey): number => state.settings.productionConstantA * roboticsBoost(roboticsIn(c, k), state.settings);
  /** Output with every job of this capital filled, science included. */
  const fullOutput = (state: GameState, c: CountryState, k: EconomicSectorKey, capital: number): number => {
    const s = state.settings;
    return formulaOutput({ effective: (capital / capitalPerJob(state, c, k)) * skill(state, c, k), capital, ...sectorBoosts(state, c, k), supply: 1 }, s);
  };
  /** People who may leave services this turn. */
  const movers = (state: GameState, c: CountryState): number => state.settings.sectorMoveLimit * people(c, 'services');
  const openJobs = (state: GameState, c: CountryState, capital: Capital): number => {
    let n = 0;
    for (const k of withJobs) n += Math.max(0, capital[k] / capitalPerJob(state, c, k) - people(c, k));
    return n;
  };

  function needsOf(state: GameState, c: CountryState, capital: Capital): Needs {
    const s = state.settings;
    const n = s.sectorNeeds;
    const limits = demandLimits(state, c);
    const open = openJobs(state, c, capital);
    const canFill = open > 0 ? Math.min(1, movers(state, c) / open) : 1;
    const out = {} as Record<Growing, number>;
    for (const k of growing) {
      const jobs = capital[k] / capitalPerJob(state, c, k);
      const have = people(c, k);
      out[k] = fullOutput(state, c, k, capital[k]) * (jobs > have ? (have + (jobs - have) * canFill) / jobs : 1);
      if (isLimited(k)) out[k] = Math.min(out[k], limits[k]);
    }
    out.manufacturing = Math.min(out.manufacturing, out.industry / (n.manufacturing.industryProducts * materialsPerOutput(c, 'manufacturing', s)));
    let mines = 0;
    for (const r of pricedKeys(s)) if (!isFuelMine(r, c)) mines += capacityOf(c, r) * (base[r] as number);
    const i = out.industry / 1000;
    const m = out.manufacturing / 1000;
    // Factories short of materials use less energy: count last turn's supply, not below 0.3.
    const factories = i * Math.max(0.3, lastInput(c, 'industrySupply')) + n.manufacturing.energy * m * Math.max(0.3, lastInput(c, 'manufacturingSupply'));
    const forIndustry = i * materialsPerOutput(c, 'industry', s);
    const forManufacturing = m * materialsPerOutput(c, 'manufacturing', s);
    const energy = factories * 1.05 + (n.trade.energy * (out.tourism + out.trade + out.finance)) / 1000 + (n.mining.energy * mines) / 1000;
    return { energy, materials: [
      ['ironOreKt', forIndustry], ['copperKt', n.industry.copperKt * forIndustry], ['bauxiteKt', n.industry.bauxiteKt * forIndustry], ['forestKm2', n.industry.forestKm2 * forIndustry],
      ['rareEarthsT', n.manufacturing.rareEarthsT * forManufacturing], ['lithiumT', n.manufacturing.lithiumT * forManufacturing]] };
  }
  /** Fuel units still missing after the country's own mines, which burn a little themselves. */
  function fuelMissing(state: GameState, c: CountryState, n: Needs): number {
    let fuel = n.energy * 1.03;
    const factories = n.materials.find(([r]) => r === 'lithiumT')?.[1] ?? 0;
    if (hasRenewables(c)) fuel -= Math.max(0, capacityOf(c, 'lithiumT') - factories) / lithiumPerFuel(c, state.settings);
    for (const f of fuelMines) fuel -= capacityOf(c, f) / state.settings.fuelAmounts[f];
    return fuel;
  }
  /** Own mines first, up to the yearly limit; the rest is bought. */
  function packageFor(state: GameState, c: CountryState, capital: Capital): Package {
    const s = state.settings;
    const n = needsOf(state, c, capital);
    const power = Math.max(0, Math.ceil((n.energy * 1000 * (1 + plan.power)) / fullOutput(state, c, 'energy', 1) - capital.energy));
    const mines: Package['mines'] = [];
    let mineCost = 0;
    let imports = 0;
    const build = (r: ResourceKey, wanted: number): number => {
      const amount = Math.min(Math.max(0, wanted), Math.max(0, yearlyLimit(c, r, s) - capacityOf(c, r)));
      if (amount > 0) {
        mines.push({ resource: r, amount });
        mineCost += amount * capacityUnitCost(s, r, base);
      }
      return amount;
    };
    for (const [r, need] of n.materials) {
      const have = capacityOf(c, r);
      imports += Math.max(0, need - have - build(r, Math.ceil(need * 1.02) - have)) * (state.prices[r] as number);
    }
    const fuelCost = (prices: Prices, f: (typeof fuelMines)[number]): number => (prices[f] as number) * s.fuelAmounts[f];
    const cheapest = [...fuels].sort((a, b) => fuelCost(base, a) - fuelCost(base, b));
    let fuel = fuelMissing(state, c, n);
    for (const f of cheapest) if (fuel > 0) fuel -= build(f, Math.ceil(fuel * s.fuelAmounts[f])) / s.fuelAmounts[f];
    if (fuel > 0) imports += fuel * Math.min(...cheapest.map((f) => fuelCost(state.prices, f)));
    imports *= plan.importMargin * c.budgetEfficiency;
    return { power, mines, imports, cost: power + mineCost + imports };
  }

  /** The largest x from 0 to max that the budget can pay for. */
  function most(max: number, affordable: (x: number) => boolean): number {
    if (affordable(max)) return max;
    let low = 0, high = max;
    for (let i = 0; i < 40; i++) {
      const mid = (low + high) / 2;
      if (affordable(mid)) low = mid;
      else high = mid;
    }
    return low;
  }

  function invest(state: GameState, c: CountryState): { capacity: CapacityOrder[]; investment: InvestmentOrder[] } {
    const s = state.settings;
    // All sums below are money that arrives: the economy department's money × budget efficiency, less a little for the
    // rounding up of each mine's price. Purchases lose nothing, so they weigh × efficiency.
    const efficiency = c.budgetEfficiency;
    const arrives = Math.max(0, economyMoney(state, c) * efficiency - 20);
    const id = c.data.id;
    const costOf = (r: ResourceKey): number => capacityUnitCost(s, r, base);
    const capacity = new Map<ResourceKey, number>();
    const investment: InvestmentOrder[] = [];
    const now = {} as Capital; // after this turn's wear
    for (const k of withJobs) now[k] = c.capital[k] * (1 - wearRate(c, s.capitalWear, s));

    // 1. Mines to sell, each resource in proportion to what is left to build.
    const running = Math.min(lastInput(c, 'miningStaffShare'), lastInput(c, 'energyShare')) >= plan.runningMines;
    const toSell = pricedKeys(s).filter((r) => running && r !== 'fishT' && (state.turn === 1 || (state.prices[r] as number) > plan.exportPrice * (base[r] as number)));
    const worth = toSell.map((r) => Math.max(0, yearlyLimit(c, r, s) - capacityOf(c, r)) * costOf(r));
    const allWorth = worth.reduce((a, b) => a + b, 0);
    let budget = arrives;
    toSell.forEach((r, i) => {
      const units = allWorth > 0 ? Math.floor((Math.min(1, (plan.exportShare * arrives) / allWorth) * worth[i]) / costOf(r)) : 0;
      if (units === 0) return;
      capacity.set(r, units);
      budget -= units * costOf(r);
    });

    // 2 and 3. The package: first the limited sectors, then factories.
    const limits = demandLimits(state, c);
    const room = { tourism: 0, trade: 0, finance: 0 };
    for (const k of ['tourism', 'trade', 'finance'] as const) room[k] = Math.max(0, limits[k] / fullOutput(state, c, k, 1) - now[k]);
    const canMove = Math.max(0, movers(state, c) - openJobs(state, c, now)) * 1000;
    const wanted = room.tourism + room.trade + room.finance;
    if (wanted > canMove) for (const k of ['tourism', 'trade', 'finance'] as const) room[k] *= canMove / wanted;
    const sold = (kind: string): boolean => (filled.get(`${id}.${kind}`) ?? 1) >= plan.enoughSold;
    const industryGrows = sold('industry') && sold('fuel');
    const manufacturingGrows = sold('manufacturing');
    const skilled = (c.jobs.skilled.services + c.jobs.expert.services) * 1000 * 0.9; // finance and manufacturing take no unskilled
    const target = (x: number, factories: number): Capital => ({
      energy: now.energy,
      tourism: now.tourism + room.tourism * x,
      trade: now.trade + room.trade * x,
      finance: now.finance + Math.min(room.finance * x, skilled),
      industry: now.industry + (industryGrows ? factories * (1 - plan.manufacturing) : 0),
      manufacturing: now.manufacturing + Math.min(manufacturingGrows ? factories * plan.manufacturing : 0, Math.max(0, skilled - room.finance * x)),
    });
    const affordable = (t: Capital): boolean => packageFor(state, c, t).cost + growing.reduce((a, k) => a + t[k] - now[k], 0) <= budget;
    let x = 0;
    let factories = 0;
    if (affordable(target(0, 0))) {
      x = most(1, (v) => affordable(target(v, 0)));
      const jobsLeft = (canMove - (room.tourism + room.trade + room.finance)) * plan.factoryJobs;
      if (x === 1 && (industryGrows || manufacturingGrows)) factories = most(Math.max(0, Math.min(jobsLeft, budget)), (v) => affordable(target(1, v)));
    }
    const goal = target(x, factories);
    const p = packageFor(state, c, goal);

    // Paying: money for purchases is kept back, then mines, power plants and the sectors.
    let left = budget - Math.min(p.imports, budget * plan.importReserve);
    for (const m of p.mines) {
      const before = capacity.get(m.resource) ?? 0; // the mines to sell already cover this part
      const units = Math.max(before, Math.min(m.amount, Math.floor(left / costOf(m.resource))));
      left -= (units - before) * costOf(m.resource);
      capacity.set(m.resource, units);
    }
    left = Math.max(0, left);
    const pay = (sector: CapitalKey, money: number): void => {
      const n = Math.max(0, Math.min(left, money));
      left -= n;
      const amount = Math.floor(n / efficiency);
      if (amount > 1) investment.push({ sector, amount });
    };
    pay('energy', p.power);
    for (const k of growing) pay(k, goal[k] - now[k]);

    // 4. What is left.
    const A = s.productionConstantA;
    const inServices = effective(sectorWorkers(c, 'services'), s);
    const useful = capitalNeeded(A * inServices * totalBoost(boostsOf(c, s, 'services'), s) + limits.servicesCapital, inServices, boostsOf(c, s, 'services'), s);
    pay('services', Math.min(plan.servicesCapital * A * inServices, useful) - c.capital.services * (1 - wearRate(c, s.capitalWear, s)));
    pay('agriculture', plan.farmCapital * A * effective(sectorWorkers(c, 'agriculture'), s) - c.capital.agriculture * (1 - wearRate(c, s.capitalWear, s)));
    if (left > 0 && allWorth > 0) {
      toSell.forEach((r, i) => {
        const before = capacity.get(r) ?? 0;
        const units = Math.min(yearlyLimit(c, r, s) - capacityOf(c, r) - before, Math.floor((left * worth[i]) / allWorth / costOf(r)));
        if (units > 0) capacity.set(r, before + units);
      });
    }
    return { capacity: [...capacity].filter(([, n]) => n > 0).map(([resource, amount]) => ({ resource, amount })), investment };
  }

  /** Moves people out of sectors without enough jobs, then from services to free jobs. */
  function workforce(state: GameState, c: CountryState): WorkforceOrder[] {
    const s = state.settings;
    const limits = demandLimits(state, c);
    const { energy } = needsOf(state, c, c.capital);
    const want = {} as Record<Exclude<EconomicSectorKey, 'services'>, number>;
    const jobsFor = (k: Growing | 'energy', output: number): number => Math.ceil(workersNeeded(output, c.capital[k], sectorBoosts(state, c, k), s) / skill(state, c, k));
    for (const k of ['manufacturing', 'finance', 'energy', 'industry', 'tourism', 'trade'] as const) {
      want[k] = jobsFromCapital(c.capital[k], roboticsIn(c, k), s);
      if (isLimited(k)) want[k] = Math.min(want[k], jobsFor(k, limits[k]));
      if (k === 'energy') want[k] = Math.min(want[k], jobsFor(k, energy * 1000 * 1.03));
    }
    want.mining = Math.ceil((minersNeeded(mineValue(state, c, base), boostsOf(c, s, 'mining'), s) / skill(state, c, 'mining')) * 1.01);
    const food = gdp.get(c.data.id)?.inputs;
    const unsold = (food?.foodReturned ?? 0) / Math.max(1, food?.foodMade ?? 0);
    const farmers = people(c, 'agriculture');
    const keep = unsold > plan.unsoldFood ? Math.ceil(farmers * (1 - unsold + plan.unsoldFood)) : farmers;
    want.agriculture = Math.min(Math.max(keep, farmersWanted(c, s).wanted), Math.ceil(farmLabourLimit(c, s)));

    const orders: WorkforceOrder[] = [];
    const mayLeave = (k: EconomicSectorKey): number => Math.floor(people(c, k) * s.sectorMoveLimit + 1e-9);
    for (const k of Object.keys(want) as (keyof typeof want)[]) {
      let over = Math.min(people(c, k) - want[k], mayLeave(k));
      for (const level of skillKeys) {
        const amount = Math.min(Math.max(0, over), c.jobs[level][k]);
        if (amount > 0) orders.push({ level, from: k, to: 'services', amount });
        over -= amount;
      }
    }
    const free: Record<SkillKey, number> = { unskilled: c.jobs.unskilled.services, skilled: c.jobs.skilled.services, expert: c.jobs.expert.services };
    let leaving = mayLeave('services');
    for (const k of ['mining', 'energy', 'manufacturing', 'finance', 'trade', 'tourism', 'industry', 'agriculture'] as const) {
      let missing = Math.min(want[k] - people(c, k), leaving);
      const levels: readonly SkillKey[] = k === 'manufacturing' || k === 'finance' ? ['skilled', 'expert'] : k === 'agriculture' ? ['unskilled'] : skillKeys;
      for (const level of levels) {
        const amount = Math.min(Math.max(0, missing), free[level]);
        if (amount > 0) orders.push({ level, from: 'services', to: k, amount });
        missing -= amount;
        free[level] -= amount;
        leaving -= amount;
      }
    }
    return orders;
  }

  function purchases(state: GameState): TradeOrder[] {
    const s = state.settings;
    const orders: TradeOrder[] = [];
    for (const c of state.countries) {
      const buy = (resource: ResourceKey, need: number): void => {
        const amount = Math.ceil(need);
        if (amount > 0 && c.budget.economy >= (state.prices[resource] as number)) orders.push({ countryId: c.data.id, resource, amount });
      };
      const n = needsOf(state, c, { ...c.capital, energy: 0 });
      for (const [r, need] of n.materials) buy(r, need - capacityOf(c, r));
      const fuel = fuelMissing(state, c, n);
      if (fuel <= 0.5) continue;
      // Fuels in the proportions the other countries have on offer.
      const offer = fuels.map((f) => state.countries.reduce((a, o) => a + (o === c ? 0 : o.stocks[f]), 0) / s.fuelAmounts[f]);
      const all = offer.reduce((a, b) => a + b, 0);
      if (all > 0) fuels.forEach((f, i) => buy(f, ((fuel * offer[i]) / all) * s.fuelAmounts[f]));
    }
    return orders;
  }

  return {
    startTurn: (state) => { base = basePrices(state); },
    shares,
    workforce,
    invest,
    purchases,
    afterTrade: (results) => {
      filled.clear();
      for (const r of results) {
        if (r.refusal !== '') continue;
        const key = `${r.order.countryId}.${kindOf(r.order.resource)}`;
        filled.set(key, Math.min(filled.get(key) ?? 1, r.bought / r.order.amount));
      }
    },
    afterYear: (state) => {
      const entries = state.calcLog.entries;
      for (let i = entries.length - 1; i >= 0 && entries[i].turn === state.turn; i--) {
        if (entries[i].rule === 'production') production.set(entries[i].subject, entries[i]);
        else if (entries[i].rule === 'gdp') gdp.set(entries[i].subject, entries[i]);
      }
    },
  };
}
