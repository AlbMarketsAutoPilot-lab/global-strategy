// Phase 8 acceptance check (Part XIII: "Relationships come only from in-game actions"). Step 6.
// 20 turns with the real stages and settings and the orders of the development plan (dev-plan.ts), in two kinds of game:
// - plain: no orders for diplomacy, deals, agreements or sanctions;
// - mixed: two test alliances from turn 1 (Phase 9 will make real ones). WEST sanctions one member of EAST on turns 5 to 11, so all of EAST
//   is hit; EAST sanctions Egypt from turn 8 on and Indonesia from turn 10 on, WEST Switzerland, which buys food from France, from
//   turn 10 on; Egypt is a member of WEST on turns 15 to 17. Some countries choose where their diplomacy money goes, PLAYERS make deals and agreements, France buys from India
//   every turn across the sanction, and impossible orders are given every turn.
// The checks work from the ledger's moves, from values noted before each stage and from a diplomacy of their own: who is sanctioned, every
// relation, deal and agreement is followed here. The formulas of sections 2, 11, 17, 49, 50 and 53 are written out again, never the
// game's own functions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, noParts, type GameState } from '../src/game/state.ts';
import { goodKeys, resourceKeys, type CountryState, type GoodKey, type ResourceKey } from '../src/game/world-turn1.ts';
import { snapshot, totalsByKind } from '../src/game/ledger.ts';
import { calcSnapshot, checkCalcLog, type CalcEntry } from '../src/game/calclog.ts';
import { inflationStage, taxStage } from '../src/game/budget.ts';
import { departmentStage, type ShareOrder } from '../src/game/departments.ts';
import { publicInvestmentStage, type InvestmentOrder } from '../src/game/investment.ts';
import { economyStage } from '../src/game/production.ts';
import { lastTurnInputs, populationStage } from '../src/game/population.ts';
import { countShortage } from '../src/game/food.ts';
import { tradeFood } from '../src/game/foodmarket.ts';
import { scienceStage } from '../src/game/science.ts';
import { agreementStage, type AgreementOrder } from '../src/game/agreements.ts';
import { dealStage, type DealOffer, type DealOrder } from '../src/game/deals.ts';
import { diplomacyShareStage, diplomacyStage, type DiplomacyOrder } from '../src/game/diplomacy.ts';
import { relation } from '../src/game/relations.ts';
import { sanctionStage, type SanctionOrder, type SanctionTarget } from '../src/game/sanctions.ts';
import { settings as s } from '../src/game/settings.ts';
import { distanceKm } from '../src/maps/distance.ts';
import { tradeStage, type TradeOrder } from '../src/game/trade.ts';
import { nextTurn, stages } from '../src/game/turn.ts';
import { workforceStage } from '../src/game/workforce.ts';
import { developmentPlan } from '../src/dev/dev-plan.ts';

const SEED = 12345;
const TURNS = 20;
const WEST = ['usa', 'canada', 'uk', 'france', 'germany'];
const EAST = ['china', 'russia', 'india', 'brazil', 'australia'];
/** They give their own orders for deals and agreements; all others follow the rules for countries without orders. */
const PLAYERS = ['france', 'india', 'uk', 'japan', 'spain', 'south-africa', 'turkey', 'brazil', 'portugal'];
/** Gives impossible orders. */
const WRONG = 'mexico';
/** Has no diplomacy money. */
const NONE = 'chile';
/** Section 49 and the owner's rule: whose diplomacy money goes where, by turn of the order. */
const DIPLOMACY: Record<number, Record<string, DiplomacyOrder>> = {
  1: { japan: { iceland: 1, 'new-zealand': 1, peru: 2 }, iceland: { japan: 1 }, usa: { china: 3, france: 1, mongolia: 1 }, india: { france: 2, indonesia: 2, egypt: 1 }, egypt: { china: 2, levant: 1 }, uk: { 'south-africa': 1 } },
  8: { japan: { chile: 1 }, uk: { canada: 1 } },
};
const priced = resourceKeys.filter((r) => r !== 'farmlandHa' && r !== 'waterKm3');

const pair = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);
const world = (g: GameState, f: (c: CountryState) => number): number => g.countries.reduce((a, c) => a + f(c), 0);
const people = (c: CountryState): number => c.people.children + c.people.workingAge + c.people.elderly;
const sellerIn = (e: CalcEntry): string => (e.note as string).replace(/^bought from ([\w-]+).*$/, '$1');
const add = <K>(m: Map<K, number>, k: K, n: number): void => { m.set(k, (m.get(k) ?? 0) + n); };

function start(mixed: boolean): GameState {
  const g = newGame(SEED);
  if (mixed) for (const [id, members] of [['west', WEST], ['east', EAST]] as const) {
    g.alliances.push({ id, name: id, leaderId: members[0], members: members.map((countryId) => ({ countryId, type: 'voluntary' as const })), budget: 0, shares: noParts(), split: noParts(), diplomacyShares: {}, scienceShares: {}, topUp: {}, independence: {}, growth: {} });
    for (const c of g.countries) if (members.includes(c.data.id)) c.allianceId = id;
  }
  return g;
}

interface Outcome { what: string; refusal: string; calcId: number; expect: RegExp }
interface MyDeal { seller: string; buyer: string; resource: ResourceKey; amount: number; percent: number; standing: boolean; by: string; turn: number; agreed: boolean }
interface MyAgreement { by: string; turn: number; inForce: boolean }
interface Run {
  game: GameState;
  problems: string[];
  outcomes: Outcome[];
  stats: Record<string, number>;
  /** Pairs that ever had money, trade or a sanction. */
  touched: Set<string>;
  /** What the deal between France and India delivered, by turn. */
  across: Map<number, number>;
}

/** The scarce goods of one market: who asked and got how much, who sold to whom, who may buy where. */
interface Market { asked: Map<string, number>; got: Map<string, number>; left: Map<string, number>; sold: Map<string, Map<string, number>>; cut: Set<string>; open: (buyer: string, seller: string) => boolean }
/** Every buyer gets the same share of what it asked, unless its open sellers have too little. That holds when nobody who is short could get
 *  more: neither goods left at an open seller, nor goods of a buyer with a larger share, also through others that would buy elsewhere.
 *  When a buyer runs out of money, the goods it gives back are shared out once more, and what was shared before stays: an exporter that buys
 *  the same good, or a country under a sanction, may miss a little of this. Then only the first round counts: nobody who may buy
 *  everywhere gets less than the equal share of all goods. */
function unfair(m: Market): string {
  const got = (b: string): number => m.got.get(b) ?? 0;
  if (m.cut.size > 0) {
    const supply = new Map(m.left);
    for (const [seller, by] of m.sold) for (const n of by.values()) add(supply, seller, n);
    const share = Math.min(1, [...supply.values()].reduce((a, n) => a + n, 0) / [...m.asked.values()].reduce((a, n) => a + n, 0));
    for (const [b, asked] of m.asked) {
      if (m.cut.has(b) || [...supply].some(([seller, n]) => n > 0 && !m.open(b, seller))) continue;
      if (got(b) < asked * share - 1.01) return `${b} got ${got(b)} of ${asked}, at least a share of ${share} expected`;
    }
    return '';
  }
  for (const [b, asked] of m.asked) {
    if (got(b) >= asked) continue;
    const seen = new Set([b]);
    const sellers = new Set<string>();
    for (const x of seen) for (const [seller, left] of m.left) {
      if (sellers.has(seller) || !m.open(x, seller)) continue;
      sellers.add(seller);
      if (left > 0) return `${b} got ${got(b)} of ${asked}, but ${seller} has ${left} left`;
      for (const [other, n] of m.sold.get(seller) ?? []) {
        if (n === 0 || seen.has(other)) continue;
        // Whole units: each may be up to one off.
        if ((got(other) - 1.01) / (m.asked.get(other) as number) > ((got(b) + 1.01) / asked) * (1 + 1e-9)) return `${b} got ${got(b)} of ${asked}, ${other} ${got(other)} of ${m.asked.get(other)}`;
        seen.add(other);
      }
    }
  }
  return '';
}

/** Money split by weight, at most `need` each; what is over goes to the others: a common level x with the sum of min(need, weight × x) = money. */
function split(money: number, list: { id: string; weight: number; need: number }[]): Map<string, number> {
  const out = new Map<string, number>();
  let left = money;
  let weight = list.reduce((a, x) => a + x.weight, 0);
  for (const x of [...list].filter((y) => y.weight > 0).sort((a, b) => a.need / a.weight - b.need / b.weight)) {
    const n = Math.min(x.need, (left * x.weight) / weight);
    out.set(x.id, n);
    left -= n;
    weight -= x.weight;
  }
  return out;
}

function play(kind: 'plain' | 'mixed'): Run {
  const mixed = kind === 'mixed';
  const g = start(mixed);
  const plan = developmentPlan();
  const ids = g.countries.map((c) => c.data.id);
  const byId = new Map(g.countries.map((c) => [c.data.id, c]));
  const country = (id: string): CountryState => byId.get(id) as CountryState;
  const problems: string[] = [];
  const outcomes: Outcome[] = [];
  const stats: Record<string, number> = {};
  const count = (k: string, n = 1): void => { stats[k] = (stats[k] ?? 0) + n; };
  const bad = (what: string): void => { problems.push(`turn ${g.turn}: ${what}`); };
  const same = (what: string, is: number, should: number, by: number): void => { if (!(Math.abs(is - should) <= by)) bad(`${what} is ${is}, ${should} expected`); };
  let dice = 7;
  const rnd = (n: number): number => { dice = (dice * 1103515245 + 12345) % 2147483648; return Math.floor((dice / 2147483648) * n); };
  const refused = (what: string, refusal: string, calcId: number, expect: RegExp): void => { outcomes.push({ what: `turn ${g.turn} ${what}`, refusal, calcId, expect }); };

  /** Egypt, under the sanction of EAST, is a member of WEST in these turns and brings the sanction to all of it. */
  const joined = (): boolean => mixed && g.turn >= 15 && g.turn < 18;
  const sideOf = (id: string): string => (!mixed ? '' : id === 'egypt' ? (joined() ? 'west' : '') : WEST.includes(id) ? 'west' : EAST.includes(id) ? 'east' : '');
  const allies = (a: string, b: string): boolean => sideOf(a) !== '' && sideOf(a) === sideOf(b);
  /** Section 50 (Phase 9 step 3): one alliance is one side in diplomacy, a free country is its own. These alliances have no money, so
   *  their members spend nothing, but others spend on the whole alliance. */
  const party = (id: string): string => sideOf(id) || id;
  const partyOf = (side: string): string[] => ids.filter((id) => party(id) === side);
  /** Section 17 with this game's orders: no trade between the two. */
  const barred = (a: string, b: string): boolean => {
    const [x, y] = [sideOf(a), sideOf(b)].sort();
    const hit = (c: string): boolean => (c === 'egypt' && g.turn >= 8) || (c === 'indonesia' && g.turn >= 10);
    return mixed && ((((g.turn >= 5 && g.turn < 12) || joined()) && x === 'east' && y === 'west') || (hit(a) && sideOf(b) === 'east') || (hit(b) && sideOf(a) === 'east')
      || (g.turn >= 10 && ((a === 'switzerland' && sideOf(b) === 'west') || (b === 'switzerland' && sideOf(a) === 'west'))));
  };

  const R = new Map<string, number>();
  const r = (a: string, b: string): number => R.get(pair(a, b)) ?? 0;
  const deals = new Map<number, MyDeal>();
  const agreements = new Map<string, MyAgreement>();
  const orders = new Map<string, DiplomacyOrder>();
  const touched = new Set<string>();
  const across = new Map<number, number>();
  let income = new Map<string, number>(); // national budgets
  let lastGdp = new Map<string, number>();
  let lastTrade = new Map<string, number>();
  let trade = new Map<string, number>(); // by pair, at world price
  let points = new Map<string, number>(); // diplomacy, by pair
  let arrived = new Map<string, number>(); // last turn's sales and tourist fees
  let turnMove = 0;
  let turnCalc = 0;
  let bridge = 0; // the deal between France and India

  const taxes = (state: GameState): void => {
    turnMove = g.ledger.moves.length;
    turnCalc = g.calcLog.entries.length;
    inflationStage(state);
    const taxable = new Map(g.countries.map((c) => [c.data.id, g.turn === 1 ? 1000 * (c.workers.unskilled + 2 * c.workers.skilled + 3 * c.workers.expert) : c.gdp - c.resourceSales]));
    taxStage(state);
    income = new Map(ids.map((id) => [id, Math.floor((taxable.get(id) as number) * country(id).taxRate + 1e-6) + (arrived.get(id) ?? 0)]));
    for (const id of ids) same(`${id} national budget`, country(id).nationalIncome, income.get(id) as number, 1);
    departmentStage(state, (id): ShareOrder | null => {
      const order = plan.shares(g, country(id));
      if (!mixed) return order;
      const p = order ?? (g.turn === 1 ? s.departmentShares : country(id).departmentShares);
      const own = id === NONE ? 0 : ids.indexOf(id) % 3 === 0 ? 0.12 : 0.03; // a rich department reaches the highest score, a poor one does not
      const rest = ((1 - own) / ((p.economy ?? 0) + (p.health ?? 0) + (p.infrastructure ?? 0) + (p.education ?? 0) + (p.science ?? 0))) * 0.999999;
      return { economy: (p.economy ?? 0) * rest, health: (p.health ?? 0) * rest, infrastructure: (p.infrastructure ?? 0) * rest, education: (p.education ?? 0) * rest, science: (p.science ?? 0) * rest, diplomacy: own };
    });
    if (!mixed) return;
    const wrong = ([[{ atlantis: 1 }, /^unknown country: atlantis$/], [{ spain: 1, [WRONG]: 1 }, /^a country cannot spend diplomacy money on itself$/], [{ spain: -1, uk: 2 }, /^the weight of spain must be 0 or more/],
      [{ spain: 1e308, uk: 1e308 }, /^the weights are too large$/], [{}, /^the order gives no country any weight$/]] as [DiplomacyOrder, RegExp][])[g.turn % 5];
    for (const x of diplomacyShareStage(state, (id) => (id === WRONG ? wrong[0] : DIPLOMACY[g.turn]?.[id] ?? null))) {
      if (x.countryId === WRONG) refused(`diplomacy ${JSON.stringify(x.order)}`, x.reason, x.calcId, wrong[1]);
      else if (sideOf(x.countryId) !== '') refused(`diplomacy of the member ${x.countryId}`, x.reason, x.calcId, x.countryId === 'usa' ? /^france is a member of its own alliance$/ : /^its alliance decides on diplomacy/);
      else if (x.done) orders.set(x.countryId, x.order);
      else bad(`the diplomacy of ${x.countryId} was refused: ${x.reason}`);
    }
  };

  const development = (state: GameState): void => {
    const investment = new Map<string, InvestmentOrder[]>();
    economyStage(state, (id) => { const p = plan.invest(g, country(id)); investment.set(id, p.investment); return p.capacity; });
    scienceStage(state);
    publicInvestmentStage(state, (id) => investment.get(id) as InvestmentOrder[]);
    populationStage(state, lastTurnInputs(state));
  };

  /** Section 17: only a leader, for its whole alliance and against the whole alliance of a member. */
  function sanctions(state: GameState): void {
    const c = (id: string): SanctionTarget => ({ against: 'country', id });
    const a = (id: string): SanctionTarget => ({ against: 'alliance', id });
    const good: Record<string, SanctionOrder> = g.turn === 5 ? { usa: { impose: [c('brazil')] } } : g.turn === 8 ? { china: { impose: [c('egypt')] } } : g.turn === 10 ? { china: { impose: [c('indonesia')] }, usa: { impose: [c('switzerland')] } } : g.turn === 12 ? { usa: { lift: [c('brazil')] } } : {};
    const wrong: [string, SanctionOrder, RegExp][] = [[WRONG, { impose: [c('spain')] }, /in none$/], ['canada', { impose: [c('spain')] }, /^only the leader/], ['canada', { lift: [c('brazil')] }, /^only the leader/],
      ['usa', { impose: [c('atlantis')] }, /^unknown country/], ['usa', { impose: [a('north')] }, /^unknown alliance/], ['usa', { impose: [a('west')] }, /cannot sanction itself$/], ['usa', { impose: [c('uk')] }, /its own member$/],
      ['usa', { lift: [c('spain')] }, /^there is no such sanction/], ...(g.turn > 5 && g.turn < 12 ? [['usa', { impose: [c('india')] }, /^it is already under/] as [string, SanctionOrder, RegExp]] : [])];
    const [who, order, why] = wrong[g.turn % wrong.length];
    for (const x of sanctionStage(state, (id) => good[id] ?? null)) if (x.refusal !== '') bad(`the sanction of ${x.countryId} was refused: ${x.refusal}`);
    const before = JSON.stringify(g.sanctions);
    for (const x of sanctionStage(state, (id) => (id === who ? order : null))) refused(`sanction ${who} ${JSON.stringify(order)}`, x.refusal, x.calcId, why);
    if (JSON.stringify(g.sanctions) !== before) bad('a refused sanction changed something');
    const should = [...(g.turn >= 5 && g.turn < 12 ? ['west|alliance:east'] : []), ...(g.turn >= 8 ? ['east|country:egypt'] : []), ...(g.turn >= 10 ? ['east|country:indonesia', 'west|country:switzerland'] : [])];
    if (Object.keys(g.sanctions).sort().join() !== should.sort().join()) bad(`sanctions in force: ${Object.keys(g.sanctions).join()}`);
  }

  /** Sections 11 and 49: who pays how much to whom. */
  function diplomacy(state: GameState): void {
    const budget = new Map(ids.map((id) => [id, country(id).budget.diplomacy]));
    const from = g.ledger.moves.length;
    const calc = g.calcLog.entries.length;
    diplomacyStage(state);
    const incomes = new Map<string, number>();
    for (const id of ids) add(incomes, party(id), income.get(id) as number);
    const need = (side: string): number => Math.max(1, (incomes.get(side) as number) / 100); // 4,000 × money ÷ national budget = 40
    const targets = new Map(g.countries.map((c) => [c.data.id, new Set([...c.landNeighbours, ...c.seaNeighbours].map((n) => n.id))]));
    for (const [k, n] of lastTrade) {
      const [a, b] = k.split('|');
      if (n >= 0.01 * Math.min(lastGdp.get(a) as number, lastGdp.get(b) as number)) { targets.get(a)?.add(b); targets.get(b)?.add(a); }
    }
    const plans = new Map(ids.map((id) => {
      if (sideOf(id) !== '') { if (budget.get(id) !== 0) bad(`${id} is a member and has diplomacy money`); return [id, new Map<string, number>()]; }
      const order = orders.get(id);
      const weights = new Map<string, number>();
      if (order !== undefined) for (const [k, weight] of Object.entries(order)) add(weights, party(k), weight);
      else for (const k of targets.get(id) as Set<string>) if (!barred(id, k)) weights.set(party(k), need(party(k)));
      const list = [...weights].map(([k, weight]) => ({ id: k, weight, need: need(k) }));
      return [id, split((budget.get(id) as number) * country(id).budgetEfficiency, list)];
    }));
    const logged = new Map(g.calcLog.entries.slice(calc).map((e) => [e.subject, e]));
    const paid = new Map<string, number>();
    const lost = new Map<string, number>();
    for (const m of g.ledger.moves.slice(from)) {
      const id = m.from.split('.')[0];
      if (m.kind !== 'money' || m.department !== 'diplomacy' || m.to !== 'outside.economy.money' || !/^(diplomacy|lost to budget efficiency)$/.test(m.reason)) bad(`${id} diplomacy paid for "${m.reason}"`);
      add(m.reason === 'diplomacy' ? paid : lost, id, m.amount);
    }
    points = new Map();
    for (const id of ids) {
      const e = logged.get(id);
      let effective = 0;
      const mine = plans.get(id) as Map<string, number>;
      for (const [k, planned] of mine) {
        const both = planned / need(k) + (plans.get(k)?.get(id) ?? 0) / need(id);
        const amount = Math.floor(both > 1 ? planned / both : planned);
        if (both > 1 + 1e-9) count('pairsCut');
        same(`diplomacy of ${id} with ${k}`, e?.result[`to.${k}`] ?? 0, amount, 1);
        const real = e?.result[`to.${k}`] ?? 0;
        effective += real;
        if (real > 0) for (const m of partyOf(k)) { add(points, pair(id, m), (incomes.get(k) as number) > 0 ? (4000 * real) / (incomes.get(k) as number) : 40); touched.add(pair(id, m)); }
      }
      for (const k of Object.keys(e?.result ?? {})) if (k.startsWith('to.') && !mine.has(k.slice(3))) bad(`${id} spent diplomacy money on ${k.slice(3)}`);
      const total = (paid.get(id) ?? 0) + (lost.get(id) ?? 0);
      if ((paid.get(id) ?? 0) !== effective) bad(`${id} paid ${paid.get(id)} for diplomacy, ${effective} arrived`);
      same(`diplomacy of ${id} with the loss`, total, Math.min(budget.get(id) as number, effective / country(id).budgetEfficiency), 1);
      if (total > (budget.get(id) as number)) bad(`${id} diplomacy spent ${total}, its share is ${budget.get(id)}`);
      count('diplomacyMoney', total / 1e9);
    }
    if (mixed && (paid.get(NONE) ?? 0) > 0) bad(`${NONE} has no diplomacy money, but paid`);
    for (const [k, p] of points) if (p > 40 + 1e-6) bad(`${k} have ${p} diplomacy points`);
  }

  /** Sections 16 and 17: both agree from relation 20; it ends below 10. */
  function agreementTurn(state: GameState): void {
    const mayAccept = (a: string, b: string): boolean => r(a, b) >= 20;
    const own = new Map<string, { cancel: string[]; refuse: string[]; accept: string[]; propose: string[] }>();
    const wrong: [string, RegExp][] = [];
    const other = (k: string, id: string): string => k.split('|').find((x) => x !== id) as string;
    for (const id of PLAYERS) {
      const o = { cancel: [] as string[], refuse: [] as string[], accept: [] as string[], propose: [] as string[] };
      for (const [k, a] of agreements) {
        if (!k.split('|').includes(id) || barred(...(k.split('|') as [string, string])) || allies(...(k.split('|') as [string, string]))) continue;
        if (a.inForce) { if (g.turn % 7 === 0 && a.by === id && o.cancel.length === 0 && r(id, other(k, id)) >= 10) o.cancel.push(other(k, id)); }
        else if (a.by !== id) (id === 'spain' ? o.refuse : id === 'portugal' || !mayAccept(id, a.by) ? [] : o.accept).push(a.by);
      }
      for (const k of R.keys()) {
        if (o.propose.length >= 4 || !k.split('|').includes(id)) continue;
        const b = other(k, id);
        if (id === 'portugal' || (id === 'spain' && b !== 'portugal')) continue; // so some proposals are refused, and some get no answer
        if (mayAccept(id, b) && !agreements.has(k) && !allies(id, b) && !barred(id, b) && (PLAYERS.includes(b) || b === 'indonesia' || rnd(3) === 0)) o.propose.push(b);
      }
      own.set(id, o);
    }
    const [who, order, why] = ([[WRONG, { propose: [WRONG] }, /with itself$/], [WRONG, { propose: ['atlantis'] }, /^unknown country/], [WRONG, { cancel: ['mongolia'] }, /^there is no agreement/],
      [WRONG, { accept: ['mongolia'] }, /^there is no open proposal/], [WRONG, { propose: ['mongolia'] }, /^the relation is 0, below 20$/], ['germany', { propose: ['france'] }, /^allies already trade/],
      ...(g.turn >= 8 ? [['egypt', { propose: ['china'] }, /^a sanction stops all trade/]] : [])] as [string, AgreementOrder, RegExp][])[g.turn % (g.turn >= 8 ? 7 : 6)];
    if (own.has(who)) throw new Error('the test gives one country two orders');
    wrong.push([who, why]);

    // The rules, followed here.
    for (const [k, a] of [...agreements]) {
      const [x, y] = k.split('|');
      if (allies(x, y)) { agreements.delete(k); count('agreementsEndedByAlliance'); }
      else if (barred(x, y)) { agreements.delete(k); count(a.inForce ? 'agreementsEndedBySanction' : 'proposalsEndedBySanction'); }
      else if (a.inForce && r(x, y) < 10) { agreements.delete(k); count('agreementsEndedByRelation'); }
    }
    for (const [id, o] of own) for (const b of [...o.cancel, ...o.refuse]) agreements.delete(pair(id, b));
    for (const [id, o] of own) for (const b of o.accept) (agreements.get(pair(id, b)) as MyAgreement).inForce = true;
    for (const id of ids) for (const b of own.get(id)?.propose ?? []) {
      const a = agreements.get(pair(id, b));
      if (a === undefined) agreements.set(pair(id, b), { by: id, turn: g.turn, inForce: false });
      else if (a.by !== id) a.inForce = true;
    }
    for (const [k, a] of [...agreements]) {
      if (a.inForce) continue;
      const answerer = other(k, a.by);
      if (own.has(answerer) || answerer === who) { if (g.turn > a.turn) { agreements.delete(k); count('proposalsLapsed'); } }
      else a.inForce = true; // no own orders: yes, as the relation is 20 or more
    }
    for (const x of agreementStage(state, (id) => (id === who ? order : own.get(id) ?? null))) {
      const w = wrong.find(([id]) => id === x.countryId && x.countryId === who);
      if (w !== undefined && x.refusal !== '') refused(`agreement ${who} ${JSON.stringify(order)}`, x.refusal, x.calcId, w[1]);
      else if (x.refusal !== '') bad(`${x.what} an agreement of ${x.countryId} with ${x.with} was refused: ${x.refusal}`);
      else count(`agreement ${x.what}`);
    }
    const is = Object.entries(g.agreements).map(([k, a]) => `${k} ${a.status === 2}`).sort().join();
    const should = [...agreements].map(([k, a]) => `${k} ${a.inForce}`).sort().join();
    if (is !== should) bad(`agreements are ${is}; ${should} expected`);
  }

  /** Units a country can still promise: its stock less its agreed deals and own offers, without those that a sanction pauses. */
  const promised = (id: string, k: ResourceKey): number => [...deals.values()].reduce((n, d) => n + (d.seller === id && d.resource === k && (d.agreed || d.by === id) && !barred(d.seller, d.buyer) ? d.amount : 0), 0);
  const free = (id: string, k: ResourceKey): number => country(id).stocks[k] - promised(id, k);

  /** Section 17: offers at an own price, answers and endings. */
  function dealTurn(state: GameState): void {
    const own = new Map<string, DealOrder>();
    for (const id of PLAYERS) {
      const mine = [...deals].filter(([, d]) => (d.seller === id || d.buyer === id) && !allies(d.seller, d.buyer));
      const offers: DealOffer[] = [];
      if (id === 'france' && g.turn === 3) {
        offers.push({ side: 'buy', with: 'india', resource: 'bauxiteKt', amount: Math.max(1, Math.floor(country('india').stocks.bauxiteKt / 5)), percent: 125, standing: true });
      }
      if (id === 'uk' && g.turn === 4) offers.push({ side: 'buy', with: 'russia', resource: 'gasBcm', amount: Math.max(1, Math.floor(country('russia').stocks.gasBcm / 10)), percent: 110, standing: true });
      if (id === 'uk' && g.turn === 14) for (const resource of ['oilKbd', 'gasBcm', 'copperKt'] as const) offers.push({ side: 'buy', with: 'egypt', resource, amount: Math.max(1, Math.floor(country('egypt').stocks[resource] / 9)), percent: 139, standing: true });
      // Two buyers of one seller, every turn, for nearly all it has.
      if ((id === 'japan' || id === 'turkey') && g.turn === 4) offers.push({ side: 'buy', with: 'ukraine', resource: 'ironOreKt', amount: Math.max(1, Math.floor(country('ukraine').stocks.ironOreKt * 0.48)), percent: 139, standing: true });
      for (let n = 0; n < 5; n++) {
        const resource = priced[rnd(priced.length)];
        const side = rnd(3) === 0 ? 'sell' as const : 'buy' as const;
        const partners = ids.filter((x) => x !== id && !allies(id, x) && !barred(id, x) && pair(id, x) !== 'france|india' && (side === 'sell' ? PLAYERS.includes(x) : country(x).stocks[resource] > 0));
        if (partners.length === 0) continue;
        const w = partners[rnd(partners.length)];
        offers.push({ side, with: w, resource, amount: Math.max(1, Math.floor(country(side === 'sell' ? id : w).stocks[resource] / (1 + rnd(3)))), percent: 90 + rnd(50), standing: rnd(2) === 0 });
      }
      const asked = mine.filter(([, d]) => !d.agreed && d.by !== id && !barred(d.seller, d.buyer));
      own.set(id, {
        cancel: mine.filter(([n, d]) => d.agreed && d.buyer === id && n !== bridge && r(d.seller, d.buyer) >= -20 && rnd(5) === 0).map(([n]) => n),
        refuse: asked.filter(([n]) => n % 4 === 0 && n !== bridge).map(([n]) => n), accept: asked.filter(([n]) => n % 4 !== 0 && (n % 4 < 3 || n === bridge) || n === bridge).map(([n]) => n), offers });
    }
    const buy = (o: object): DealOrder => ({ offers: [{ side: 'buy', with: 'chile', resource: 'copperKt', amount: 5, percent: 100, ...o } as DealOffer] });
    const list: [string, DealOrder, RegExp][] = [[WRONG, buy({ with: WRONG }), /with itself$/], [WRONG, buy({ with: 'atlantis' }), /^unknown country/], [WRONG, buy({ resource: 'food' }), /^food is bought by the people/], [WRONG, buy({ resource: 'waterKm3' }), /has no world price/],
      [WRONG, buy({ resource: 'gold' }), /^unknown resource/], [WRONG, buy({ amount: 0.5 }), /^amount must be/], [WRONG, buy({ percent: 201 }), /^the price must be/], [WRONG, buy({ percent: 49 }), /^the price must be/], [WRONG, buy({ amount: 1e12, side: 'sell' }), /^more than the surplus/],
      [WRONG, { accept: [1] }, /^no open offer or deal/], ['germany', buy({ with: 'france' }), /^allies trade/], ...(g.turn >= 8 ? [['egypt', buy({ with: 'china' }), /^a sanction stops all trade/] as [string, DealOrder, RegExp]] : [])];
    const [who, order, why] = list[g.turn % list.length];
    const results = dealStage(state, (id) => (id === who ? order : own.get(id) ?? null));
    const isOwn = (id: string): boolean => own.has(id) || id === who;
    let at = 0;
    const next = (id: string, what: string, deal: number, refusal: RegExp | null): number => {
      const x = results[at++];
      if (x === undefined || x.countryId !== id || x.what !== what || (deal !== 0 && x.deal !== deal)) { bad(`${id} should ${what} deal ${deal}, but the game did ${JSON.stringify(x)}`); return 0; }
      if (refusal === null ? x.refusal !== '' : !refusal.test(x.refusal)) bad(`${id} ${what} ${deal}: "${x.refusal}" instead of ${String(refusal)}`);
      count(`deal ${what}${refusal === null ? '' : ' refused'}`);
      return x.deal;
    };
    const money = (d: Pick<MyDeal, 'buyer' | 'resource' | 'percent'>): boolean => country(d.buyer).budget.economy >= ((g.prices[d.resource] as number) * d.percent) / 100;

    for (const [n, d] of [...deals]) if (allies(d.seller, d.buyer)) { deals.delete(n); count('dealsEndedByAlliance'); }
    for (const [n, d] of [...deals]) if (!d.agreed && barred(d.seller, d.buyer)) { deals.delete(n); count('offersEndedBySanction'); }
    for (const id of ids) {
      for (const n of own.get(id)?.cancel ?? []) { next(id, 'cancel', n, null); deals.delete(n); }
      for (const n of own.get(id)?.refuse ?? []) { next(id, 'refuse', n, null); deals.delete(n); }
    }
    for (const [n, d] of [...deals]) {
      const auto = [d.seller, d.buyer].find((x) => !isOwn(x));
      if (d.agreed && auto !== undefined && r(d.seller, d.buyer) < -20) { next(auto, 'cancel', n, null); deals.delete(n); count('dealsEndedByRelation'); }
    }
    if (order.accept !== undefined) { const x = results.splice(results.findIndex((y) => y.countryId === who), 1)[0]; refused(`deal ${who} ${JSON.stringify(order)}`, x.refusal, x.calcId, why); }
    for (const id of ids) for (const n of own.get(id)?.accept ?? []) {
      const d = deals.get(n) as MyDeal;
      const no = d.seller === id ? (d.amount > Math.max(0, free(id, d.resource)) ? /^more than the surplus/ : null) : money(d) ? null : /^not enough money/;
      next(id, 'accept', n, no);
      if (no === null) d.agreed = true;
    }
    for (const id of ids) {
      if (id === who && order.offers !== undefined) { const x = results[at++]; refused(`deal ${who} ${JSON.stringify(order)}`, x.refusal, x.calcId, why); }
      for (const o of own.get(id)?.offers ?? []) {
        const [seller, buyer] = o.side === 'sell' ? [id, o.with] : [o.with, id];
        const d: MyDeal = { seller, buyer, resource: o.resource, amount: o.amount, percent: o.percent as number, standing: o.standing as boolean, by: id, turn: g.turn, agreed: false };
        const no = [...deals.values()].some((x) => x.seller === seller && x.buyer === buyer && x.resource === o.resource) ? /^there is already/
          : o.side === 'sell' ? (o.amount > Math.max(0, free(id, o.resource)) ? /^more than the surplus/ : null) : money(d) ? null : /^not enough money/;
        const n = next(id, 'offer', 0, no);
        if (no !== null) continue;
        deals.set(n, d);
        if (pair(seller, buyer) === 'france|india') bridge = n;
      }
    }
    // Countries without orders: the highest price first, then the oldest offer; never below the world price, below relation −20 or beyond the surplus.
    for (const [n, d] of [...deals].filter(([, x]) => !x.agreed && !isOwn(x.by === x.seller ? x.buyer : x.seller)).sort((a, b) => b[1].percent - a[1].percent || a[0] - b[0])) {
      const id = d.by === d.seller ? d.buyer : d.seller;
      if (d.seller === id && r(d.seller, d.buyer) >= -20 && d.percent >= 100 && d.amount <= free(id, d.resource)) { next(id, 'accept', n, null); d.agreed = true; count('dealsAcceptedByRule'); } else { next(id, 'refuse', n, null); deals.delete(n); }
    }
    for (const [n, d] of [...deals]) if (!d.agreed && g.turn > d.turn) { deals.delete(n); count('offersLapsed'); }
    if (at !== results.length) bad(`${results.length - at} deal answers too many`);
    const is = Object.values(g.deals).map((d) => `${d.id} ${d.seller} ${d.buyer} ${d.resource} ${d.amount} ${d.percent} ${d.standing} ${d.status === 2}`).sort().join();
    const should = [...deals].map(([n, d]) => `${n} ${d.seller} ${d.buyer} ${d.resource} ${d.amount} ${d.percent} ${d.standing} ${d.agreed}`).sort().join();
    if (is !== should) bad(`deals are ${is}; ${should} expected`);
  }

  const international = (state: GameState): void => {
    if (mixed) sanctions(state);
    else sanctionStage(state);
    diplomacy(state);
    if (!mixed) { agreementStage(state); dealStage(state); return; }
    agreementTurn(state);
    dealTurn(state);
  };

  /** Section 2, 47 and 50: transport as a share of the price. */
  function transport(buyer: string, seller: string): number {
    if (allies(buyer, seller)) return 0;
    const c = country(buyer);
    const half = agreements.get(pair(buyer, seller))?.inForce === true ? 0.5 : 1;
    if ([...c.landNeighbours, ...c.seaNeighbours].some((n) => n.id === seller)) return half * 0.02;
    return half * (0.02 + (0.00001 * distanceKm(buyer, seller)) / (1 + 0.05 * (c.research.level.transport ?? 0) + 0.03 * (c.research.level.satellites ?? 0)) + (c.data.coastal ? 0 : 0.05));
  }

  const tradeTurn = (state: GameState): void => {
    const stock = new Map(g.countries.map((c) => [c.data.id, { ...c.stocks }]));
    const cash = new Map(g.countries.map((c) => [c.data.id, c.money]));
    const purse = new Map(g.countries.map((c) => [c.data.id, { science: c.budget.science, economy: c.budget.economy }]));
    const calc = g.calcLog.entries.length;
    const purchases: TradeOrder[] = plan.purchases(state);
    const wrong: [TradeOrder, RegExp][] = !mixed ? [] : [[{ countryId: 'atlantis', resource: 'coalKt', amount: 1 }, /^unknown country/], [{ countryId: WRONG, resource: 'food' as ResourceKey, amount: 1 }, /^food is bought/], [{ countryId: WRONG, resource: 'coalKt', amount: -1 }, /^amount must be/]];
    const { orders: done } = tradeStage(state, [...wrong.map(([o]) => o), ...purchases]);
    wrong.forEach(([o, why], i) => refused(`trade ${JSON.stringify(o)}`, done[i].refusal, done[i].calcId, why));
    plan.afterTrade(done.slice(wrong.length));
    const eaten = new Map(g.countries.map((c) => [c.data.id, Math.max(0, c.food.needed - c.food.fish - c.food.farmed)]));
    const foodCalc = g.calcLog.entries.length;
    const foodBought = tradeFood(state);

    trade = new Map();
    type Lot = { buyer: string; seller: string; good: GoodKey; amount: number; value: number; cost: number; group: 'science' | 'ally' | 'deal' | 'market' | 'food'; e: CalcEntry };
    const lots: Lot[] = [];
    const spent = new Map<string, number>();
    for (let i = calc; i < g.calcLog.entries.length; i++) {
      const e = g.calcLog.entries[i];
      if (e.rule !== 'trade' && e.rule !== 'dealTrade' && e.rule !== 'foodTrade') continue;
      const buyer = e.subject;
      const seller = sellerIn(e);
      const good = goodKeys.find((k) => e.result[k] !== undefined) as GoodKey;
      const amount = e.result[good];
      const value = amount * (g.prices[good] as number);
      const moves = e.moveIds.map((n) => g.ledger.moves[n - 1]);
      const science = moves[1]?.department === 'science';
      if (e.rule === 'dealTrade') {
        const d = deals.get(e.inputs.deal);
        if (d === undefined || !d.agreed || d.buyer !== buyer || d.seller !== seller || d.resource !== good) { bad(`a delivery without a deal: ${e.note}`); continue; }
        same(`price of deal ${e.inputs.deal}`, e.result.paid, (value * d.percent) / 100, 1);
      } else same(`price of ${good} for ${buyer}`, e.result.paid, value, 1e-9 * value);
      same(`transport of ${buyer} from ${seller}`, e.result.transport, e.result.paid * transport(buyer, seller), 1.01 + 1e-9 * e.result.paid);
      if (agreements.get(pair(buyer, seller))?.inForce === true && amount > 0) count(`agreement ${e.rule}`);
      // The moves: the goods, the price, the transport. The people pay for food, so there only the goods move.
      const expect = amount === 0 ? [] : e.rule === 'foodTrade' ? [[`${seller}.stocks.food`, `${buyer}.stocks.food`, amount]]
        : [[`${seller}.stocks.${good}`, `${buyer}.stocks.${good}`, amount], [`${buyer}.money`, `${seller}.money`, e.result.paid], ...(e.result.transport > 0 ? [[`${buyer}.money`, 'outside.economy.money', e.result.transport]] : [])];
      if (JSON.stringify(moves.map((m) => [m.from, m.to, m.amount])) !== JSON.stringify(expect)) bad(`the moves of ${e.note} for ${buyer}`);
      if (amount === 0) { lots.push({ buyer, seller, good, amount, value, cost: 0, group: 'deal', e }); continue; }
      if (barred(buyer, seller)) bad(`${buyer} bought ${good} from ${seller} under a sanction`);
      const group = e.rule === 'foodTrade' ? 'food' : e.rule === 'dealTrade' ? 'deal' : science ? 'science' : allies(buyer, seller) ? 'ally' : 'market';
      lots.push({ buyer, seller, good, amount, value, cost: e.result.paid + e.result.transport, group, e });
      add(spent, `${buyer} ${group === 'food' ? 'people' : science ? 'science' : 'economy'}`, e.result.paid + e.result.transport);
      add(trade, pair(buyer, seller), value);
      touched.add(pair(buyer, seller));
      count(group);
    }
    for (const c of g.countries) {
      const id = c.data.id;
      const own = purse.get(id) as { science: number; economy: number };
      for (const [k, most] of [['science', own.science], ['economy', own.economy], ['people', c.peopleMoney]] as const) if ((spent.get(`${id} ${k}`) ?? 0) > most) bad(`${id} ${k} spent ${spent.get(`${id} ${k}`)}, it had ${most}`);
    }

    // Goods and money: what was there − sold + bought, to the unit.
    const change = new Map<string, number>();
    for (const l of lots) {
      add(change, `${l.seller} ${l.good}`, -l.amount);
      add(change, `${l.buyer} ${l.good}`, l.amount);
      if (l.group === 'food') continue;
      add(change, `${l.buyer} money`, -l.cost);
      add(change, `${l.seller} money`, l.e.result.paid);
    }
    for (const c of g.countries) {
      const id = c.data.id;
      for (const k of goodKeys) if (c.stocks[k] !== (stock.get(id) as Record<GoodKey, number>)[k] + (change.get(`${id} ${k}`) ?? 0)) bad(`${id} has ${c.stocks[k]} ${k} after trade`);
      if (c.money !== (cash.get(id) as number) + (change.get(`${id} money`) ?? 0)) bad(`${id} has ${c.money} money after trade`);
      for (const k of goodKeys) if (c.stocks[k] < 0) bad(`${id} has ${c.stocks[k]} ${k}`);
    }

    // Who got what. Goods go to the science departments, then between allies, then to deals, then to the world market.
    const cutScience = new Set<string>();
    const cutEconomy = new Set<string>();
    const askedScience = new Map<string, number>();
    for (let i = calc; i < foodCalc; i++) {
      const e = g.calcLog.entries[i];
      if (e.rule !== 'metalPurchase') continue;
      const k = priced.find((x) => e.inputs[`${x}Asked`] !== undefined) as ResourceKey;
      askedScience.set(`${k} ${e.subject}`, e.inputs[`${k}Asked`]);
      if (e.result.cutForMoney > 0) cutScience.add(e.subject);
    }
    for (const x of done) if (x.cutForMoney > 0) cutEconomy.add(x.order.countryId);
    const left = new Map(g.countries.flatMap((c) => goodKeys.map((k): [string, number] => [`${k} ${c.data.id}`, (stock.get(c.data.id) as Record<GoodKey, number>)[k]])));
    const market = (what: string, good: GoodKey, asked: Map<string, number>, group: Lot['group'], cut: Set<string>, open: Market['open']): Map<string, number> => {
      const got = new Map<string, number>();
      const sold = new Map<string, Map<string, number>>();
      for (const l of lots) {
        if (l.good !== good || l.group !== group || !asked.has(l.buyer)) { if (l.good === good && l.group === group && group !== 'ally') bad(`${l.buyer} bought ${good} without an order`); continue; }
        add(got, l.buyer, l.amount);
        if (!sold.has(l.seller)) sold.set(l.seller, new Map());
        add(sold.get(l.seller) as Map<string, number>, l.buyer, l.amount);
        add(left, `${good} ${l.seller}`, -l.amount);
      }
      for (const [b, n] of got) if (n > (asked.get(b) as number)) bad(`${b} got ${n} ${good}, it asked ${asked.get(b)}`);
      const cutHere = new Set([...cut].filter((b) => asked.has(b)));
      count(cutHere.size > 0 ? 'marketsShortOfMoney' : 'marketsChecked');
      const why = unfair({ asked, got, sold, cut: cutHere, open, left: new Map(ids.map((id): [string, number] => [id, left.get(`${good} ${id}`) as number]).filter(([id, n]) => n > 0 || sold.has(id))) });
      if (why !== '') bad(`${what} ${good}: ${why}`);
      if ([...asked].some(([b, n]) => (got.get(b) ?? 0) < n)) count(`short ${what}`);
      return new Map([...asked].map(([b, n]): [string, number] => [b, n - (got.get(b) ?? 0)]).filter(([, n]) => n > 0));
    };
    const canTrade = (a: string, b: string): boolean => a !== b && !barred(a, b);
    const rest = new Map<ResourceKey, Map<string, number>>();
    for (const k of priced) {
      const forScience = new Map([...askedScience].filter(([x]) => x.startsWith(`${k} `)).map(([x, n]) => [x.split(' ')[1], n]));
      if (forScience.size > 0) market('science', k, forScience, 'science', cutScience, canTrade);
      let asked = new Map(done.filter((x) => x.refusal === '' && x.order.resource === k).map((x) => [x.order.countryId, x.order.amount]));
      for (const side of mixed ? [[...WEST, ...(joined() ? ['egypt'] : [])], EAST] : []) {
        const members = new Map([...asked].filter(([b]) => side.includes(b)));
        const open = market('ally', k, members, 'ally', cutEconomy, (a, b) => a !== b && allies(a, b));
        asked = new Map([...asked].filter(([b]) => !members.has(b) || open.has(b)).map(([b, n]) => [b, open.get(b) ?? n]));
      }
      rest.set(k, asked);
    }
    // Deals: equal shares when the seller is short; all deals of a buyer cut alike when money is short; nothing while a sanction lasts.
    const delivered = new Map(lots.filter((l) => l.e.rule === 'dealTrade').map((l) => [l.e.inputs.deal, l]));
    const cutBy = new Map<string, number[]>();
    const bySeller = new Map<string, [number, MyDeal][]>();
    for (const [n, d] of deals) {
      if (!d.agreed) continue;
      const l = delivered.get(n);
      if (n === bridge) across.set(g.turn, l?.amount ?? 0);
      if (barred(d.seller, d.buyer)) { count('dealsPaused'); if (l !== undefined) bad(`deal ${n} was delivered under a sanction`); continue; }
      if (l === undefined) { bad(`deal ${n} was not carried out`); continue; }
      const key = `${d.resource} ${d.seller}`;
      bySeller.set(key, [...(bySeller.get(key) ?? []), [n, d]]);
    }
    for (const [key, list] of bySeller) {
      const have = left.get(key) as number;
      const all = list.reduce((a, [, d]) => a + d.amount, 0);
      const share = Math.min(1, have / all);
      let given = 0;
      let short = false;
      let cut = false;
      const shares: number[] = [];
      for (const [n, d] of list) {
        const l = delivered.get(n) as Lot;
        const e = l.e.result;
        const offered = l.amount + e.cutForMoney;
        given += l.amount;
        if (offered + e.notAvailable !== d.amount) bad(`deal ${n}: ${l.amount} + ${e.cutForMoney} + ${e.notAvailable} is not ${d.amount}`);
        if (offered < d.amount * share - 1) bad(`deal ${n} was offered ${offered} of ${d.amount}, a share of ${share} expected`);
        if (e.cutForMoney > 0) { cut = true; cutBy.set(d.buyer, [...(cutBy.get(d.buyer) ?? []), n]); } else if (l.amount < d.amount) { short = true; shares.push((l.amount - 1) / d.amount, (l.amount + 1) / d.amount); }
      }
      if (short) count(list.length > 1 ? 'dealsSharingShortGoods' : 'dealsShortOfGoods');
      if (given > have) bad(`${key} delivered ${given}, it had ${have}`);
      if (short && given < have) bad(`${key} kept ${have - given} back from its deals`);
      if (!cut) for (const [n, d] of list) same(`deal ${n}`, (delivered.get(n) as Lot).amount, d.amount * share, 1);
      add(left, key, -given);
    }
    for (const buyer of cutBy.keys()) {
      count('dealsShortOfMoney');
      const list = [...deals].filter(([n, d]) => d.buyer === buyer && delivered.has(n)).map(([n]) => delivered.get(n) as Lot);
      // The same proportion of each, give or take one unit; and no money left that would pay for one more.
      const ratios = list.map((l) => ({ is: l.amount, of: l.amount + l.e.result.cutForMoney }));
      const total = ratios.map((x) => x.is / x.of);
      const mid = [...total].sort((a, b) => a - b)[Math.floor(total.length / 2)];
      for (const x of ratios) if (ratios.length > 1 && x.of > 20 && Math.abs(x.is - x.of * mid) > 1 + 2 * Math.max(...ratios.map((y) => x.of / y.of))) bad(`the deals of ${buyer} are cut to ${total.join(' ')}`);
      const over = (purse.get(buyer) as { economy: number }).economy - (spent.get(`${buyer} economy`) ?? 0);
      if (over > Math.max(...list.map((l) => (g.prices[l.good] as number) * 2 * 1.3)) + list.length) bad(`${buyer} cut its deals with ${over} money left`);
    }
    for (const [n, d] of [...deals]) if (d.agreed && !d.standing && delivered.has(n)) deals.delete(n);
    if (mixed && Object.keys(g.deals).sort().join() !== [...deals.keys()].map(String).sort().join()) bad('deals after delivery');

    for (const k of priced) market('market', k, rest.get(k) as Map<string, number>, 'market', cutEconomy, (a, b) => canTrade(a, b) && !allies(a, b));
    for (const id of cutEconomy) {
      const over = (purse.get(id) as { economy: number }).economy - (spent.get(`${id} economy`) ?? 0);
      // The dearest transport is dropped first, so a cut frees a little more than its share of the money.
      if (over > Math.max(...priced.map((k) => g.prices[k] as number)) * 1.5 + 20 + 0.05 * (spent.get(`${id} economy`) ?? 0)) bad(`${id} has ${over} money left, but was cut for money`);
    }
    // Food: allies first, then everybody; the people pay.
    const price = g.prices.food as number;
    const hungry = new Map([...eaten].filter(([, n]) => n > 0));
    const poor = new Set([...hungry.keys()].filter((id) => country(id).peopleMoney - (spent.get(`${id} people`) ?? 0) < price * 1.5 + 5));
    const got = new Map<string, number>();
    for (const l of lots) if (l.good === 'food') add(got, l.buyer, l.amount);
    for (const [id, n] of got) if (foodBought.get(id) !== n) bad(`${id} bought ${n} food, ${foodBought.get(id)} was counted`);
    let asked = hungry;
    for (const l of lots) if (l.group === 'food' && allies(l.buyer, l.seller)) l.group = 'ally';
    for (const side of mixed ? [[...WEST, ...(joined() ? ['egypt'] : [])], EAST] : []) {
      const members = new Map([...asked].filter(([b]) => side.includes(b)));
      const open = market('ally', 'food', members, 'ally', poor, (a, b) => a !== b && allies(a, b));
      asked = new Map([...asked].filter(([b]) => !members.has(b) || open.has(b)).map(([b, n]) => [b, open.get(b) ?? n]));
    }
    market('food', 'food', asked, 'food', poor, (a, b) => canTrade(a, b) && !allies(a, b));
    countShortage(state, foodBought);
  };

  /** Section 49: every relation, from the money, the trade and the sanctions of this turn. */
  function checkRelations(): void {
    const logged = new Map<string, CalcEntry>();
    for (let i = g.calcLog.entries.length - 1; i >= turnCalc; i--) {
      const e = g.calcLog.entries[i];
      if (e.rule === 'relation') logged.set(pair(...((e.note as string).split(' and ') as [string, string])), e);
    }
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const k = pair(ids[i], ids[j]);
      const before = R.get(k) ?? 0;
      const stop = barred(ids[i], ids[j]);
      if (stop) touched.add(k);
      const friends = allies(ids[i], ids[j]); // all of them voluntary
      if (friends) touched.add(k);
      const money = friends ? 40 : Math.min(40, points.get(k) ?? 0);
      const goods = Math.min(30, (300 * (trade.get(k) ?? 0)) / Math.min(country(ids[i]).gdp, country(ids[j]).gdp));
      const target = money + goods - (stop ? 50 : 0);
      let after = before + 0.2 * (target - before);
      if (Math.abs(after) < 0.1) after = 0;
      if (after === 0) R.delete(k); else R.set(k, after);
      const e = logged.get(k);
      same(`relation of ${k}`, g.relations[k] ?? 0, after, 1e-6);
      if ((e !== undefined) !== (before !== 0 || after !== 0)) bad(`the relation of ${k} is ${e === undefined ? 'not ' : ''}in the log`);
      if (e !== undefined) { same(`diplomacy score of ${k}`, e.result.diplomacy, money, 1e-6); same(`trade score of ${k}`, e.result.trade, goods, 1e-6); same(`sanction of ${k}`, e.result.sanction ?? 0, stop ? -50 : 0, 0); same(`target of ${k}`, e.result.target, target, 1e-6); }
      if (!touched.has(k) && (k in g.relations || relation(g, ids[i], ids[j]) !== 0)) bad(`${k} have a relation without money, trade or sanction`);
    }
  }

  const results = (state: GameState): void => {
    stages.annualResults(state);
    plan.afterYear(g);
    checkRelations();
    arrived = new Map();
    for (let i = turnMove; i < g.ledger.moves.length; i++) {
      const m = g.ledger.moves[i];
      const [from, to] = [m.from.split('.')[0], m.to.split('.')[0]];
      if (m.kind === 'money' && m.to === `${to}.money` && to !== 'outside' && m.reason !== 'taxes') add(arrived, to, m.amount);
      if (from !== 'outside' && to !== 'outside' && from !== to && barred(from, to)) bad(`${m.kind} moved from ${from} to ${to} under a sanction: ${m.reason}`);
    }
    lastTrade = trade;
    lastGdp = new Map(g.countries.map((c) => [c.data.id, c.gdp]));
  };

  const run = { ...stages, taxesAndBudget: taxes, workforce: (state: GameState): void => { plan.startTurn(state); workforceStage(state, (id) => plan.workforce(g, country(id))); },
    nationalDevelopment: development, internationalActions: international, worldSimulation: tradeTurn, annualResults: results };
  for (let t = 0; t < TURNS; t++) {
    if (mixed && (g.turn === 15 || g.turn === 18)) {
      country('egypt').allianceId = joined() ? 'west' : null;
      const west = g.alliances.find((a) => a.id === 'west') as GameState['alliances'][number];
      west.members = joined() ? [...west.members, { countryId: 'egypt', type: 'voluntary' }] : west.members.filter((m) => m.countryId !== 'egypt');
    }
    try {
      nextTurn(g, { stages: run });
    } catch (e) { // show what the checks found before the game stopped
      throw new Error([...problems.slice(0, 5), `the game stopped: ${e instanceof Error ? e.stack : String(e)}`].join('\n'));
    }
  }
  return { game: g, problems, outcomes, stats, touched, across };
}

const plain = play('plain');
const mixed = play('mixed');
const runs = [plain, mixed];

test('20 turns played twice with one seed are identical', () => {
  const g = mixed.game;
  const again = play('mixed').game;
  assert.equal(g.turn, TURNS + 1);
  assert.equal(JSON.stringify({ ...again, ledger: 0, calcLog: 0 }), JSON.stringify({ ...g, ledger: 0, calcLog: 0 }));
  assert.equal(JSON.stringify(again.ledger), JSON.stringify(g.ledger));
  assert.equal(again.calcLog.entries.length, g.calcLog.entries.length);
  for (let i = 0; i < g.calcLog.entries.length; i++) if (JSON.stringify(again.calcLog.entries[i]) !== JSON.stringify(g.calcLog.entries[i])) assert.fail(`calculation ${i} differs`);
});

test('diplomacy, relations, deals, agreements, sanctions and market shares match the formulas', (t) => {
  for (const x of runs) {
    const g = x.game;
    const h = g.countries.map((c) => c.happiness);
    const all = Object.values(g.relations);
    t.diagnostic(`turn 20: GDP ${(world(g, (c) => c.gdp) / 1e9).toFixed(0)}, reserve ${(world(g, (c) => c.money) / 1e9).toFixed(0)} billion, population ${(world(g, people) / 1e6).toFixed(0)} million, happiness ${Math.min(...h).toFixed(1)} to ${Math.max(...h).toFixed(1)}, ` +
      `services ${(world(g, (c) => c.servicesPerPerson * people(c)) / world(g, people)).toFixed(0)}; ${all.length} relations, ${all.filter((n) => n >= 20).length} from 20, ${Math.min(...all).toFixed(0)} to ${Math.max(...all).toFixed(0)}`);
    t.diagnostic(JSON.stringify(Object.fromEntries(Object.entries(x.stats).map(([k, v]) => [k, Math.round(v * 10) / 10]))));
    assert.deepEqual(x.problems.slice(0, 20), [], `${x.problems.length} problems`);
  }
});

test('everything happened that the checks are about', () => {
  for (const x of runs) for (const k of ['diplomacyMoney', 'pairsCut', 'science', 'market', 'food', 'short market', 'short food', 'marketsChecked', 'marketsShortOfMoney']) assert.ok(x.stats[k] > 0, `${k} happened`);
  for (const k of ['ally', 'short ally', 'deal', 'dealsPaused', 'dealsShortOfGoods', 'dealsSharingShortGoods', 'dealsEndedByAlliance', 'dealsShortOfMoney', 'dealsAcceptedByRule', 'dealsEndedByRelation', 'offersEndedBySanction', 'offersLapsed', 'agreementsEndedBySanction',
    'agreementsEndedByRelation', 'proposalsLapsed', 'agreement propose', 'agreement accept', 'agreement refuse', 'agreement cancel', 'agreement trade', 'agreement foodTrade', 'agreement dealTrade',
    'deal cancel', 'deal refuse', 'deal accept', 'deal accept refused', 'deal offer', 'deal offer refused']) assert.ok(mixed.stats[k] > 0, `${k} happened`);
});

test('a pair without money, trade or a sanction stays at exactly 0', (t) => {
  for (const x of runs) {
    const ids = x.game.countries.map((c) => c.data.id);
    const named = new Set(x.game.calcLog.entries.filter((e) => e.rule === 'relation').map((e) => pair(...((e.note as string).split(' and ') as [string, string]))));
    let never = 0;
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const k = pair(ids[i], ids[j]);
      if (x.touched.has(k)) continue;
      never++;
      assert.ok(relation(x.game, ids[i], ids[j]) === 0 && !(k in x.game.relations) && !named.has(k), k);
    }
    assert.ok(never > 1000);
    t.diagnostic(`${never} of ${(ids.length * (ids.length - 1)) / 2} pairs never met`);
  }
});

test('a deal across a sanction pauses and goes on when it is lifted', (t) => {
  t.diagnostic(JSON.stringify([...mixed.across]));
  for (let turn = 4; turn <= TURNS; turn++) {
    const n = mixed.across.get(turn);
    assert.ok(n !== undefined, `the deal exists on turn ${turn}`);
    if ((turn >= 5 && turn < 12) || (turn >= 15 && turn < 18)) assert.equal(n, 0, `turn ${turn}`);
  }
  assert.ok((mixed.across.get(4) as number) > 0 && (mixed.across.get(12) as number) > 0);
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
    seen.add(`${e.rule} ${String(x.expect)}`);
  }
  assert.equal(mixed.outcomes.length, TURNS * 7 + 4); // 7 a turn, and the 4 diplomacy orders of alliance members (Phase 9 step 3)
  t.diagnostic(`${mixed.outcomes.length} refused, ${seen.size} reasons`);
  assert.ok(seen.size >= 30, `${seen.size} reasons`);
});

test('totals balance and every change is logged', (t) => {
  for (const x of runs) {
    const h = start(x === mixed);
    assert.deepEqual(totalsByKind(snapshot(x.game)), totalsByKind(snapshot(h)));
    assert.deepEqual(checkCalcLog(calcSnapshot(h), x.game), []);
    t.diagnostic(`${x.game.ledger.moves.length} moves, ${x.game.calcLog.entries.length} calculations`);
  }
});
