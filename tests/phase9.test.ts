// Phase 9 acceptance check (Part XIII: "Alliances work without merging or managing member economies; nothing counted twice"). Step 7.
// 20 turns with the real stages and settings, the development plan (dev-plan.ts) and the test alliances (alliance-plan.ts), in two games:
// - plain: no other orders, as on the test page;
// - mixed: also forced members (forced-members.ts), leaders' orders for the budget, diplomacy and science, requests to join, refusals,
//   expulsions, dissolved alliances, sanctions, test payments of loan interest and repayments into alliances, and impossible orders.
// The checks follow every alliance on their own: members, invitations, waits, money, science, relations and independence are worked out
// here from the ledger's moves and the rules of sections 11, 17, 20 to 28, 47, 49 and 50, never with the game's own functions. The market,
// deals and agreements are checked in phase8.test.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import type { CountryState, SubBranchKey } from '../src/game/world-turn1.ts';
import { snapshot, totalsByKind } from '../src/game/ledger.ts';
import { calcSnapshot, calculate, checkCalcLog, type CalcEntry } from '../src/game/calclog.ts';
import { agreementStage } from '../src/game/agreements.ts';
import { allianceBudgetStage, alliancePayoutStage, contributionStage, type AllianceShareOrder } from '../src/game/alliance-budget.ts';
import { allianceScienceShareStage, type AllianceScienceOrder } from '../src/game/alliance-science.ts';
import { allianceRefusal, allianceStage, type AllianceOrder } from '../src/game/alliances.ts';
import { inflationStage, taxStage } from '../src/game/budget.ts';
import { dealStage } from '../src/game/deals.ts';
import { departmentStage } from '../src/game/departments.ts';
import { diplomacyShareStage, diplomacyStage, type DiplomacyOrder } from '../src/game/diplomacy.ts';
import { countShortage } from '../src/game/food.ts';
import { tradeFood } from '../src/game/foodmarket.ts';
import { publicInvestmentStage, type InvestmentOrder } from '../src/game/investment.ts';
import { lastTurnInputs, populationStage } from '../src/game/population.ts';
import { economyStage } from '../src/game/production.ts';
import { chance } from '../src/game/random.ts';
import { sanctionStage, type SanctionOrder } from '../src/game/sanctions.ts';
import { openSubBranches, scienceShareStage, scienceStage } from '../src/game/science.ts';
import { settings as s } from '../src/game/settings.ts';
import { tradeStage } from '../src/game/trade.ts';
import { nextTurn, stages } from '../src/game/turn.ts';
import { workforceStage } from '../src/game/workforce.ts';
import { alliancePlan } from '../src/dev/alliance-plan.ts';
import { developmentPlan } from '../src/dev/dev-plan.ts';
import { forceMember } from '../src/dev/forced-members.ts';
import { shortenLog } from '../src/dev/planned-turn.ts';

const SEED = 12345;
const TURNS = 20;
/** Forced members of turn 2: leader, member. Some do better than their leader and can become independent. */
const FORCED = [['liberia', 'guinea-bissau'], ['costa-rica', 'panama'], ['mauritania', 'guinea'], ['libya', 'chad'], ['germany', 'poland'], ['germany', 'austria'], ['usa', 'mexico']];
/** They keep taxes at 40%, so that their own revenue is high. */
const HIGH_TAX = ['guinea-bissau', 'panama', 'guinea', 'chad'];

type Part = 'diplomacy' | 'science' | 'reserve';
type Parts = Record<Part, number>;
const partKeys: Part[] = ['diplomacy', 'science', 'reserve'];
type Action = 'leave' | 'dissolve' | 'expel' | 'refuse' | 'accept' | 'invite' | 'ask';
/** An alliance as these checks follow it. */
interface Mine {
  id: string;
  leader: string;
  /** 1 = voluntary, 2 = forced. */
  members: Map<string, 1 | 2>;
  shares: Parts;
  /** What each part may still spend this turn. */
  split: Parts;
  budget: number;
  /** Who paid this turn. */
  paid: Set<string>;
  /** Real income of this turn that is not shared out yet. */
  interest: number;
  diplomacyTo: DiplomacyOrder;
  scienceTo: Record<string, number>;
  inRow: Map<string, number>;
  growth: Map<string, Map<number, number>>;
}
interface Invitation { leader: string; country: string; turn: number; status: 1 | 2 }

const pair = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);
const add = <K>(m: Map<K, number>, k: K, n: number): void => { m.set(k, (m.get(k) ?? 0) + n); };
const sum = (list: Iterable<number>): number => { let out = 0; for (const n of list) out += n; return out; };
const people = (c: CountryState): number => c.people.children + c.people.workingAge + c.people.elderly;
const world = (g: GameState, f: (c: CountryState) => number): number => sum(g.countries.map(f));
const level = (c: CountryState, k: SubBranchKey): number => c.research.level[k] ?? 0;
const none = (): Parts => ({ diplomacy: 0, science: 0, reserve: 0 });

/** Amounts by weight, at most `need` each; what is over goes to the others in proportion. */
function split(amount: number, list: { id: string; weight: number; need: number }[]): Map<string, number> {
  const out = new Map<string, number>();
  let left = amount;
  let weight = sum(list.map((x) => x.weight));
  for (const x of [...list].filter((y) => y.weight > 0).sort((a, b) => a.need / a.weight - b.need / b.weight)) {
    const n = Math.min(x.need, (left * x.weight) / weight);
    out.set(x.id, n);
    left -= n;
    weight -= x.weight;
  }
  return out;
}

interface Run {
  game: GameState;
  start: GameState;
  problems: string[];
  stats: Record<string, number>;
  refusals: Map<string, number>;
  /** Copies of the game at the start of stage 2 and of stage 9 of one turn, with a short log. */
  beforeOrders: GameState;
  beforeResults: GameState;
}
const COPY_TURN = 12;
/** A copy with the last two turns of the log, enough to go on. */
function copyOf(g: GameState): GameState {
  const short = { ...g, ledger: { ...g.ledger }, calcLog: { ...g.calcLog } };
  shortenLog(short, 1);
  return structuredClone(short);
}

function play(kind: 'plain' | 'mixed'): Run {
  const mixed = kind === 'mixed';
  const g = newGame(SEED);
  const first = structuredClone(g);
  const plan = developmentPlan();
  const friends = alliancePlan(g.seed);
  const ids = g.countries.map((c) => c.data.id);
  const byId = new Map(g.countries.map((c) => [c.data.id, c]));
  const country = (id: string): CountryState => byId.get(id) as CountryState;
  const problems: string[] = [];
  const stats: Record<string, number> = {};
  const refusals = new Map<string, number>();
  const count = (k: string, n = 1): void => { stats[k] = (stats[k] ?? 0) + n; };
  const bad = (what: string): void => { problems.push(`turn ${g.turn}: ${what}`); };
  const same = (what: string, is: number, should: number, by: number): void => { if (!(Math.abs(is - should) <= by)) bad(`${what} is ${is}, ${should} expected`); };
  const near = (what: string, is: number, should: number): void => same(what, is, should, 1e-9 * Math.max(1, Math.abs(should)));
  let dice = 11;
  const rnd = (n: number): number => { dice = (dice * 1103515245 + 12345) % 2147483648; return Math.floor((dice / 2147483648) * n); };
  /** A refused order: the reason, one log entry that says so, and nothing else. */
  const refused = (what: string, reason: string, calcId: number, expect: string): void => {
    const e = g.calcLog.entries[calcId - 1];
    if (expect === '' || !reason.includes(expect)) bad(`${what} was refused with "${reason}", "${expect}" expected`);
    if (e.id !== calcId || e.result.refused !== 1 || e.note?.startsWith('refused: ') !== true || !e.note.endsWith(reason) || e.moveIds.length + e.changes.length > 0) bad(`${what}: the refusal is not logged as it should be`);
    refusals.set(`${e.rule}: ${expect}`, (refusals.get(`${e.rule}: ${expect}`) ?? 0) + 1);
  };

  const mine = new Map<string, Mine>();
  const invitations = new Map<string, Invitation>();
  const waits = new Map<string, number>();
  const sanctions = new Set<string>(); // "<alliance>|country:<id>" or "<alliance>|alliance:<id>"
  const R = new Map<string, number>();
  const r = (a: string, b: string): number => R.get(pair(a, b)) ?? 0;
  const ofCountry = (id: string): Mine | null => { for (const a of mine.values()) if (a.members.has(id)) return a; return null; };
  const party = (id: string): string => ofCountry(id)?.id ?? id;
  const partyOf = (side: string): string[] => (mine.has(side) ? [...(mine.get(side) as Mine).members.keys()] : [side]);
  const allies = (a: string, b: string): boolean => a !== b && party(a) === party(b);
  const neighbours = new Map(g.countries.map((c) => [c.data.id, new Set([...c.landNeighbours, ...c.seaNeighbours].map((n) => n.id))]));
  const borders = (leader: string, id: string): boolean => [...(ofCountry(leader)?.members.keys() ?? [leader])].some((m) => neighbours.get(m)?.has(id) === true);
  /** Section 17: a sanction hits the whole alliance of whoever is under it. */
  const barred = (a: string, b: string): boolean => {
    for (const k of sanctions) {
      const [by, aim] = k.split('|');
      const side = party(aim.slice(aim.indexOf(':') + 1));
      const hit = aim.startsWith('alliance:') ? aim.slice('alliance:'.length) : side;
      if ((party(a) === by && party(b) === hit) || (party(b) === by && party(a) === hit)) return true;
    }
    return false;
  };

  let income = new Map<string, number>(); // national income
  let points = new Map<string, number>(); // diplomacy, by pair
  let trade = new Map<string, number>(); // by pair, at world price
  let lastTrade = new Map<string, number>();
  let arrived = new Map<string, number>(); // last turn's income after the taxes
  let returned = new Map<string, number>(); // last turn's contributions that came back
  let shareOfIncome = new Map<string, number>(); // last turn's shares of an alliance's income
  let lastGdp = new Map<string, number>();
  let sideInResearch = new Map<string, string>(); // members can change after stage 4
  let turnMove = 0;
  let turnCalc = 0;
  let beforeOrders: GameState | null = null;
  let beforeResults: GameState | null = null;

  /** The amounts that left an alliance's budget to members since `from`, by "<alliance> <country> <reason>". */
  const paidOut = (from: number): Map<string, number> => {
    const out = new Map<string, number>();
    for (const m of g.ledger.moves.slice(from)) if (m.from.startsWith('alliance.') && m.to !== 'outside.economy.money') add(out, `${m.from.split('.')[1]} ${m.to.split('.')[0]} ${m.reason}`, m.amount);
    return out;
  };
  const samePayments = (what: string, is: Map<string, number>, should: Map<string, number>): void => {
    for (const k of new Set([...is.keys(), ...should.keys()])) same(`${what} ${k}`, is.get(k) ?? 0, should.get(k) ?? 0, 3);
  };
  /** Section 24: real income is shared equally, everything else by national income, between who paid this turn and is still a member. */
  const shareInterest = (a: Mine, out: Map<string, number>): void => {
    const to = [...a.members.keys()].filter((m) => a.paid.has(m));
    if (a.interest === 0 || to.length === 0) return;
    for (const m of to) add(out, `${a.id} ${m} alliance income share`, a.interest / to.length);
    a.budget -= a.interest;
    a.interest = 0;
    count('incomeShared');
  };
  const partOf = (a: Mine, id: string, amount: number): number => {
    if (!a.paid.has(id)) return 0;
    return (amount * (income.get(id) as number)) / sum([...a.members.keys()].filter((m) => a.paid.has(m)).map((m) => income.get(m) as number));
  };
  /** Who is expelled or goes free gets its part of the whole budget at once. */
  const payOut = (a: Mine, who: string[], out: Map<string, number>): void => {
    shareInterest(a, out);
    if (a.budget === 0) return;
    let paid = 0;
    for (const m of who) { const n = partOf(a, m, a.budget); if (n >= 1) add(out, `${a.id} ${m} alliance contribution returned`, n); paid += n; }
    for (const k of partKeys) a.split[k] *= 1 - paid / a.budget;
    a.budget -= paid;
    count('paidOutAtOnce', who.length);
  };

  // ---- Stage 2 ----
  const newOrders = new Set<string>(); // alliances whose leader has given its first orders
  const taxes = (state: GameState): void => {
    turnMove = g.ledger.moves.length;
    turnCalc = g.calcLog.entries.length;
    if (g.turn === COPY_TURN) beforeOrders = copyOf(g);
    // Inflation: only on money that could have been spent last turn; an alliance has nothing else.
    const cash = new Map(g.countries.map((c) => [c.data.id, c.money]));
    inflationStage(state);
    for (const c of g.countries) {
      const id = c.data.id;
      const reserve = Math.max(0, (cash.get(id) as number) - (arrived.get(id) ?? 0) - (returned.get(id) ?? 0));
      same(`${id} after inflation`, c.money, (cash.get(id) as number) - (g.turn === 1 || reserve === 0 ? 0 : reserve * Math.min(0.5, reserve / c.gdp)), 1.01);
    }
    for (const a of mine.values()) if (a.budget > 0) {
      a.budget -= a.budget * Math.min(0.5, a.budget / sum([...a.members.keys()].map((m) => country(m).gdp)));
      count('inflationOnReserve');
    }
    const taxable = new Map(g.countries.map((c) => [c.data.id, g.turn === 1 ? 1000 * (c.workers.unskilled + 2 * c.workers.skilled + 3 * c.workers.expert) : c.gdp - c.resourceSales]));
    taxStage(state);
    income = new Map(ids.map((id) => [id, Math.floor((taxable.get(id) as number) * country(id).taxRate + 1e-6) + (arrived.get(id) ?? 0)]));
    for (const id of ids) same(`${id} national income`, country(id).nationalIncome, income.get(id) as number, 1);

    const shareOrders = new Map<string, AllianceShareOrder>();
    const wrong = new Map<string, string>();
    const leaders = [...mine.values()];
    const starts = leaders.filter((a) => mixed && !newOrders.has(a.id));
    starts.forEach((a) => { newOrders.add(a.id); shareOrders.set(a.leader, [{ diplomacy: 0.2, science: 0.3, reserve: 0.2 }, { science: 0.02 }, { reserve: 0.4 }, { diplomacy: 0 }][newOrders.size % 4]); });
    if (mixed) {
      const follower = leaders.flatMap((a) => [...a.members.keys()].filter((m) => m !== a.leader))[0];
      if (follower !== undefined) { shareOrders.set(follower, { reserve: 1 }); wrong.set(follower, 'only the leader decides'); }
      const lead = leaders.find((a) => !shareOrders.has(a.leader));
      if (lead !== undefined) {
        const [o, why] = ([[{ reserve: 0.9, science: 0.3 }, 'more than 100%'], [{ science: -0.1 }, 'must be from 0 to 1'], [{ military: 0.1 } as AllianceShareOrder, 'unknown part'], [{}, 'names no part']] as [AllianceShareOrder, string][])[g.turn % 4];
        shareOrders.set(lead.leader, o);
        wrong.set(lead.leader, why);
      }
      const free = ids.find((id) => ofCountry(id) === null) as string;
      shareOrders.set(free, { reserve: 1 });
      wrong.set(free, 'it is in no alliance');
    }
    const from = g.ledger.moves.length;
    contributionStage(state);
    for (const x of allianceBudgetStage(state, (id) => shareOrders.get(id) ?? null)) {
      if (x.refusal !== '' || wrong.has(x.countryId)) refused(`shares of ${x.countryId}`, x.refusal, x.calcId, wrong.get(x.countryId) ?? '');
      else Object.assign((ofCountry(x.countryId) as Mine).shares, x.order);
    }
    // Sections 11 and 25: 25% or 50% of the national income, before the departments.
    const contributions = g.ledger.moves.slice(from);
    for (const m of contributions) if (m.reason !== 'alliance contribution') bad(`a move for "${m.reason}" with the contributions`);
    for (const a of mine.values()) {
      a.paid = new Set();
      for (const [m, type] of a.members) {
        const is = sum(contributions.filter((x) => x.from === `${m}.money` && x.to === `alliance.${a.id}.budget`).map((x) => x.amount));
        same(`contribution of ${m}`, is, country(m).nationalIncome * (type === 2 ? 0.5 : 0.25), 1);
        if (is > 0) a.paid.add(m);
        a.budget += is;
        count(type === 2 ? 'contributionsForced' : 'contributionsVoluntary');
      }
      for (const k of partKeys) a.split[k] = a.budget * a.shares[k];
    }
    if (contributions.length !== sum([...mine.values()].map((a) => a.paid.size))) bad('contributions of countries in no alliance');
    checkAlliances('after the contributions');

    departmentStage(state, (id) => {
      const order = plan.shares(g, country(id));
      return mixed && g.turn > 1 && ids.indexOf(id) % 4 === 1 ? { ...order, science: 0.0005 } : order; // too little for their scientists: the alliance can add to it
    });
    for (const c of g.countries) {
      const own = c.departmentShares;
      const all = sum(Object.values(own));
      const more = ofCountry(c.data.id) === null ? 1 : all / (all - own.diplomacy);
      for (const [k, n] of Object.entries(own) as [keyof typeof own, number][]) same(`${c.data.id} ${k} department`, c.budget[k], k === 'diplomacy' && more !== 1 ? 0 : c.money * n * more, 1.01);
    }
    if (mixed && g.turn === 3) scienceShareStage(state, (id) => (ids.indexOf(id) % 3 === 0 ? { agriculture: 1, services: 1, computing: 2 } : null));

    const diplomacyOrders = new Map<string, DiplomacyOrder>();
    const scienceOrders = new Map<string, AllianceScienceOrder>();
    starts.forEach((a, i) => {
      if ((i + g.turn) % 2 === 0) diplomacyOrders.set(a.leader, Object.fromEntries([...ids].filter((id) => !a.members.has(id)).sort((x, y) => r(a.leader, y) - r(a.leader, x)).slice(0, 6).map((id, n) => [id, 1 + (n % 3)])));
      if (a.shares.science > 0 && a.shares.reserve > 0) scienceOrders.set(a.leader, Object.fromEntries([...a.members.keys()].map((id, n) => [id, n + 1])));
    });
    const wrongD = new Map<string, string>();
    const wrongS = new Map<string, string>();
    if (mixed) for (const a of mine.values()) {
      const other = [...a.members.keys()].find((m) => m !== a.leader) as string;
      const free = ids.find((id) => ofCountry(id) === null) as string;
      if (g.turn % 2 === 0) { diplomacyOrders.set(other, { [free]: 1 }); wrongD.set(other, 'only the leader gives orders'); scienceOrders.set(other, { [other]: 1 }); wrongS.set(other, 'only the leader decides'); }
      else if (!diplomacyOrders.has(a.leader) && !scienceOrders.has(a.leader)) {
        diplomacyOrders.set(a.leader, { [free]: 1, [other]: 1 }); wrongD.set(a.leader, 'member of its own alliance');
        const [o, why] = ([[{ [other]: 1, [free]: 1 }, 'is not a member'], [{ [other]: -1 }, 'must be 0 or more'], [{ [other]: 0 }, 'gives no member any weight']] as [AllianceScienceOrder, string][])[((g.turn - 1) / 2) % 3];
        scienceOrders.set(a.leader, o); wrongS.set(a.leader, why);
      }
      scienceOrders.set(free, { [free]: 1 }); wrongS.set(free, 'it is in no alliance');
    }
    for (const x of diplomacyShareStage(state, (id) => diplomacyOrders.get(id) ?? null)) {
      if (!x.done || wrongD.has(x.countryId)) refused(`diplomacy of ${x.countryId}`, x.reason, x.calcId, wrongD.get(x.countryId) ?? '');
      else (ofCountry(x.countryId) as Mine).diplomacyTo = x.order;
    }
    for (const x of allianceScienceShareStage(state, (id) => scienceOrders.get(id) ?? null)) {
      if (x.refusal !== '' || wrongS.has(x.countryId)) refused(`science of ${x.countryId}`, x.refusal, x.calcId, wrongS.get(x.countryId) ?? '');
      else (ofCountry(x.countryId) as Mine).scienceTo = { ...x.order };
    }
  };

  // ---- Stage 3 ----
  const topUps = new Map<string, number>();
  const cutTopUps = new Set<string>();
  const speed = (c: CountryState): number => 1 + s.systems[c.system].researchSpeed + 0.05 * level(c, 'artificialIntelligence');
  const wage = (c: CountryState): number => (g.turn === 1 ? 1000 * (c.workers.unskilled + 2 * c.workers.skilled + 3 * c.workers.expert) : c.gdp) / (c.workers.unskilled + c.workers.skilled + c.workers.expert);
  /** Money a country keeps for next turn's metals: a quarter more than it needs, from as far as can be. */
  const forMetals = (c: CountryState, n: number): number => {
    const value = sum(([['rareEarthsT', 0.1], ['lithiumT', 0.1], ['copperKt', 0.2]] as const).map(([k, per]) => Math.ceil((per * n * 1.25) / 100 - 1e-9) * (g.prices[k] as number)));
    return value * (1.07 + (0.00001 * 20038) / (1 + 0.05 * level(c, 'transport') + 0.03 * level(c, 'satellites')));
  };
  const workforce = (state: GameState): void => {
    plan.startTurn(state);
    const calc = g.calcLog.entries.length;
    workforceStage(state, (id) => plan.workforce(g, country(id)));
    topUps.clear();
    cutTopUps.clear();
    const logged = new Map(g.calcLog.entries.slice(calc).filter((e) => e.rule === 'allianceTopUp').map((e) => [e.subject, e]));
    for (const a of mine.values()) {
      const ordered = Object.keys(a.scienceTo).length > 0;
      const e = logged.get(`alliance.${a.id}`);
      const members = [...a.members.keys()];
      const parts = members.map((m) => e?.result[`to.${m}`] ?? 0);
      const all = sum(parts);
      if (all > a.split.science + 3) bad(`${a.id} promises ${all} for science, it has ${a.split.science}`);
      const wants = members.map((m) => (ordered ? a.scienceTo[m] ?? 0 : e?.inputs[`missing.${m}`] ?? 0));
      const total = sum(wants);
      const short = !ordered && total > a.split.science;
      if (short && a.split.science > 0) count('topUpsCut');
      members.forEach((m, i) => {
        const c = country(m);
        if (total > 0) same(`top-up of ${m}`, parts[i], ordered || short ? (a.split.science * wants[i]) / total : wants[i], 3);
        if (parts[i] > 0) topUps.set(m, parts[i]);
        if (ordered || short) cutTopUps.add(m);
        else if (a.split.science > 0) { // what its own money lacks for the scientists it now has
          const n = c.jobs.expert.research;
          same(`missing science money of ${m}`, wants[i], Math.max(0, (n * wage(c)) / c.budgetEfficiency + forMetals(c, n) - c.budget.science), 5 + 1e-9 * c.budget.science + (n + 1 <= c.workers.expert * 0.5 ? wage(c) * 1.3 : 0));
          if (wants[i] > 0) count('topUpsDefault');
        }
        if (ordered && parts[i] > 0) count('topUpsOrdered');
      });
    }
  };

  // ---- Stage 4 ----
  const development = (state: GameState): void => {
    const investment = new Map<string, InvestmentOrder[]>();
    economyStage(state, (id) => { const p = plan.invest(g, country(id)); investment.set(id, p.investment); return p.capacity; });
    const before = new Map(g.countries.map((c) => [c.data.id, { level: { ...c.research.level }, points: { ...c.research.points }, science: c.science, speed: speed(c), scientists: c.jobs.expert.research, metals: forMetals(c, c.jobs.expert.research) }]));
    const supply = new Map<string, number>();
    for (let i = g.calcLog.entries.length - 1; i >= turnCalc; i--) { const e = g.calcLog.entries[i]; if (e.rule === 'researchMetals') supply.set(e.subject, e.result.supply); }
    const from = g.ledger.moves.length;
    scienceStage(state);
    const got = new Map<string, number>(); // pay that arrives and what is lost, by payer
    for (const m of g.ledger.moves.slice(from)) {
      if (m.to !== 'outside.economy.money' || !/^(scientists|lost to budget efficiency)/.test(m.reason)) bad(`science paid for "${m.reason}"`);
    }
    const mineSpent = new Map<string, number>();
    for (const e of g.calcLog.entries.slice(turnCalc)) {
      if (e.rule !== 'sciencePayment') continue;
      const c = country(e.subject);
      let own = 0;
      let ally = 0;
      let arrives = 0;
      for (const n of e.moveIds) {
        const m = g.ledger.moves[n - 1];
        if (m.from === `${e.subject}.money`) own += m.amount;
        else if (m.from === `alliance.${party(e.subject)}.budget`) ally += m.amount;
        else bad(`${m.from} pays the scientists of ${e.subject}`);
        if (m.reason !== 'lost to budget efficiency') arrives += m.amount;
      }
      const price = (before.get(e.subject)?.scientists as number) * wage(c) / c.budgetEfficiency;
      const top = topUps.get(e.subject) ?? 0;
      if (ally > top) bad(`${e.subject} got ${ally} for science, its top-up is ${top}`);
      if (own + ally > price + 1.01) bad(`${e.subject} paid ${own + ally} for scientists that cost ${price}`);
      same(`pay that arrives in ${e.subject}`, arrives, (own + ally) * c.budgetEfficiency, 1.01);
      if (ally > 0) {
        count('topUpsPaid');
        add(mineSpent, party(e.subject), ally);
        const kept = c.budget.science; // the member pays first and keeps only the money for its metals
        if (kept > (before.get(e.subject)?.metals as number) + 5) bad(`${e.subject} kept ${kept} science money, but its alliance paid`);
        if (!cutTopUps.has(e.subject)) same(`pay of ${e.subject} with the top-up`, own + ally, price, 1.01);
      }
      got.set(e.subject, own + ally >= Math.ceil(price * (1 - 1e-12)) ? 1 : Math.min(1, arrives / ((before.get(e.subject)?.scientists as number) * wage(c))));
    }
    for (const a of mine.values()) { const n = mineSpent.get(a.id) ?? 0; a.budget -= n; a.split.science -= n; }

    sideInResearch = new Map(ids.map((id) => [id, party(id)]));
    // Sections 23 and 47: the members' points together, for the largest population; never less than the best member alone.
    for (const a of mine.values()) {
      const members = [...a.members.keys()].map(country);
      const at = (c: CountryState) => before.get(c.data.id) as { level: Partial<Record<SubBranchKey, number>>; points: Partial<Record<SubBranchKey, number>>; science: number; speed: number; scientists: number };
      const largest = Math.max(...members.map(people));
      const top = new Map(openSubBranches.map((k) => [k, Math.max(...members.map((c) => at(c).level[k] ?? 0))]));
      const progress = new Map(openSubBranches.map((k) => [k, Math.max(...members.filter((c) => (at(c).level[k] ?? 0) === top.get(k)).map((c) => at(c).points[k] ?? 0))]));
      const cost = (k: SubBranchKey): number => 500 * 1.3 ** (top.get(k) as number);
      const room = (k: SubBranchKey): number => ((top.get(k) as number) >= 20 ? 0 : Math.min(cost(k) / (2 + Math.ceil(((top.get(k) as number) + 1) / 2)), cost(k) - (progress.get(k) as number)));
      /** Points by weight up to the room of each; what is over goes equally to those without weight. */
      const spread = (weights: Map<SubBranchKey, number>): Map<string, number> => {
        const total = sum(weights.values());
        const one = split(total, openSubBranches.map((k) => ({ id: k, weight: weights.get(k) ?? 0, need: room(k) })));
        const over = total - sum(one.values());
        const rest = openSubBranches.filter((k) => (weights.get(k) ?? 0) === 0);
        return over > 1e-9 * total && rest.length > 0 ? new Map([...one, ...split(over, rest.map((k) => ({ id: k, weight: 1, need: room(k) })))]) : one;
      };
      const together = new Map<SubBranchKey, number>();
      const alone: Map<string, number>[] = [];
      for (const c of members) {
        const raw = at(c).scientists * (got.get(c.data.id) ?? 0) * (supply.get(c.data.id) ?? 0) * at(c).speed;
        if (raw === 0) continue;
        const own = Object.keys(c.research.share).length > 0;
        const each = new Map(openSubBranches.map((k): [SubBranchKey, number] => [k, own ? c.research.share[k] ?? 0 : 1 / openSubBranches.length]));
        for (const [k, w] of each) if (w > 0) add(together, k, (raw * w) / (largest / 500_000));
        alone.push(spread(new Map([...each].map(([k, w]) => [k, (raw * w) / (people(c) / 500_000)]))));
      }
      const pooled = spread(together);
      for (const k of openSubBranches) {
        const best = Math.max(0, ...alone.map((x) => x.get(k) ?? 0));
        const n = Math.max(pooled.get(k) ?? 0, best);
        if (n > 0) count(best > (pooled.get(k) ?? 0) ? 'bestMemberAlone' : 'pooledIsBest');
        const now = (progress.get(k) as number) + n;
        const reached = n > 0 && now >= cost(k) * (1 - 1e-9);
        for (const c of members) {
          const had = at(c).level[k] ?? 0;
          const behind = had < (top.get(k) as number);
          const should = had + (behind || reached ? 1 : 0);
          if (level(c, k) !== should) bad(`${c.data.id} has ${k} level ${level(c, k)}, ${should} expected`);
          same(`${c.data.id} points of ${k}`, c.research.points[k] ?? 0, should === top.get(k) && !reached ? now : 0, 1e-6 * Math.max(1, now));
          if (behind) count('levelsCaughtUp'); else if (reached) count('levelsReached');
          if (behind && at(c).scientists === 0) count('caughtUpWithoutScientists');
        }
      }
      for (const c of members) if (c.science !== sum(Object.values(c.research.level) as number[])) bad(`${c.data.id} science ${c.science} is not the sum of its levels`);
    }
    if (g.alliances.some((a) => Object.keys(a.topUp).length > 0)) bad('top-ups are left after stage 4');
    checkAlliances('after science');
    publicInvestmentStage(state, (id) => investment.get(id) as InvestmentOrder[]);
    populationStage(state, lastTurnInputs(state));
  };

  // ---- Stage 5: only a test payment, because loans come in Phase 10 ----
  const loans = (state: GameState): void => {
    if (!mixed) return;
    let i = 0;
    for (const a of mine.values()) {
      i++;
      if ((g.turn + i) % 3 !== 0) continue;
      const reasons: [string, number][] = [['loan interest', 1_000_000_007 + i], ...(i % 2 === 0 ? [['loan repaid', 3_000_000_001] as [string, number]] : [])];
      for (const [reason, amount] of reasons) calculate(state, { rule: 'testPay', section: 'test', subject: 'world', inputs: {}, result: {}, moves: [{ from: 'outside.economy.money', to: `alliance.${a.id}.budget`, amount, reason }] });
      a.budget += sum(reasons.map(([, n]) => n));
      a.interest += reasons[0][1];
    }
  };

  // ---- Stage 6 ----
  /** Part of the reason why an order is impossible, or ''. */
  const whyNot = (id: string, what: Action, other: string): string => {
    const own = ofCountry(id);
    const leads = own?.leader === id;
    const cannotJoin = (leader: string, joiner: string): string => {
      const a = ofCountry(leader);
      if (a !== null && a.leader !== leader) return 'does not lead its alliance';
      if (ofCountry(joiner) !== null) return ofCountry(joiner) === a ? 'already a member' : 'in another alliance and must leave it first';
      if (!borders(leader, joiner)) return 'borders no member';
      if ((waits.get(`${leader}|${joiner}`) ?? 0) > g.turn) return `again from turn ${waits.get(`${leader}|${joiner}`)}`;
      return r(leader, joiner) < 20 ? 'below 20' : '';
    };
    if (what === 'leave') return own === null ? 'in no alliance' : leads ? 'the leader cannot leave' : own.members.get(id) === 2 && (own.inRow.get(id) ?? 0) < 10 ? 'better than the leader for 10 turns' : '';
    if (what === 'dissolve') return own === null ? 'in no alliance' : !leads ? 'only the leader can dissolve' : goFree(own).length === 0 ? 'nobody would go free' : '';
    if (other === id) return 'itself';
    if (!byId.has(other)) return 'unknown country';
    if (what === 'expel') return own === null ? 'in no alliance' : !leads ? 'only the leader can expel' : own.members.has(other) ? '' : 'is not a member';
    const [invited, asked] = [invitations.get(`${other}|${id}`), invitations.get(`${id}|${other}`)];
    if (what === 'refuse' || what === 'accept') {
      const i = invited?.status === 1 ? invited : asked?.status === 2 ? asked : undefined;
      return i === undefined ? 'no open invitation or request' : what === 'refuse' ? '' : cannotJoin(i.leader, i.country);
    }
    if (what === 'invite') return own !== null && !leads ? 'only the leader can invite' : asked !== undefined ? (asked.status === 1 ? 'still open' : 'answer it') : cannotJoin(id, other);
    return own !== null ? 'must leave it first' : ofCountry(other) === null ? 'invite it instead' : invited !== undefined ? (invited.status === 2 ? 'still open' : 'answer that') : cannotJoin(other, id);
  };
  function goFree(a: Mine): string[] {
    const stay = [...a.members].filter(([m, type]) => type === 2 && (a.inRow.get(m) ?? 0) < 10).map(([m]) => m);
    return [...a.members.keys()].filter((m) => !stay.includes(m) && (stay.length === 0 || m !== a.leader));
  }
  const forget = (a: Mine, id: string): void => {
    a.members.delete(id);
    a.inRow.delete(id);
    a.growth.delete(id);
    if (![...a.members.values()].includes(2)) a.growth.clear();
    if (a.members.size === 0) mine.delete(a.id);
  };
  const found = (leader: string): Mine => {
    const a: Mine = { id: `${leader}-${g.turn}`, leader, members: new Map([[leader, 1]]), shares: { diplomacy: 0.12, science: 0, reserve: 0 }, split: none(), budget: 0, paid: new Set(), interest: 0, diplomacyTo: {}, scienceTo: {}, inRow: new Map(), growth: new Map() };
    mine.set(a.id, a);
    count('founded');
    return a;
  };

  function orders(state: GameState): Map<string, AllianceOrder> {
    const all = friends.orders(state);
    if (!mixed) return all;
    const more = (id: string, what: 'expel' | 'refuse' | 'accept' | 'invite' | 'ask', other: string): void => {
      const o = all.get(id) ?? {};
      if (o[what]?.includes(other) !== true) all.set(id, { ...o, [what]: [...(o[what] ?? []), other] });
    };
    const flag = (id: string, what: 'leave' | 'dissolve'): void => { all.set(id, { ...all.get(id), [what]: true }); };
    for (const a of mine.values()) {
      const left = [...a.members.keys()].some((m) => HIGH_TAX.includes(m)); // left alone, so that its forced member can get free
      if (g.turn > 4 && a.members.size > 1 && rnd(7) === 0 && !left) more(a.leader, 'expel', [...a.members.keys()][1 + rnd(a.members.size - 1)]);
      else if (g.turn > 8 && rnd(12) === 0 && !left) flag(a.leader, 'dissolve');
      for (const [m, type] of a.members) if (type === 2 && (a.inRow.get(m) ?? 0) >= 10 && a.leader !== 'costa-rica') flag(m, 'leave');
      if (a.leader === 'costa-rica' && (a.inRow.get('panama') ?? 0) >= 10) flag(a.leader, 'dissolve'); // frees the one that meets the rule
      // Leaders ask neighbours from relation 20, not only from 50.
      for (const id of ids) if (rnd(6) === 0 && ofCountry(id) === null && borders(a.leader, id) && r(a.leader, id) >= 20) more(a.leader, 'invite', id);
    }
    if (g.turn >= 13 && stats.dissolvedForSome === undefined) { // voluntary members go free, forced ones stay
      const both = [...mine.values()].find((a) => goFree(a).length > 0 && goFree(a).length < a.members.size && ![...a.members.keys()].some((m) => HIGH_TAX.includes(m)));
      if (both !== undefined) flag(both.leader, 'dissolve');
    }
    if (g.turn === 9 && ofCountry('mexico')?.leader === 'usa') more('usa', 'expel', 'mexico');
    for (const id of ids) if (ofCountry(id) === null && rnd(3) === 0) {
      const to = [...mine.values()].find((a) => borders(a.leader, id) && r(a.leader, id) >= 20);
      if (to !== undefined) more(id, 'ask', to.leader);
    }
    for (const i of invitations.values()) {
      const [by, other] = i.status === 1 ? [i.country, i.leader] : [i.leader, i.country];
      const answer = rnd(5);
      if (answer <= 1) more(by, 'accept', other); else if (answer === 2) more(by, 'refuse', other); else if (answer === 3 && !all.has(by)) all.set(by, {}); // an own order without an answer
    }
    // Impossible orders, among them some that are only sometimes possible.
    const someone = ids[(g.turn * 37) % ids.length];
    flag(someone, 'leave'); flag(someone, 'dissolve');
    for (const what of ['expel', 'refuse', 'accept', 'invite', 'ask'] as const) more(someone, what, g.turn % 3 === 0 ? 'atlantis' : g.turn % 3 === 1 ? someone : ids[(g.turn * 53) % ids.length]);
    const a = [...mine.values()][g.turn % Math.max(1, mine.size)];
    if (a !== undefined) {
      flag(a.leader, 'leave');
      const other = [...a.members.keys()][1];
      if (other !== undefined) { flag(other, 'dissolve'); more(other, 'expel', a.leader); more(other, 'invite', someone); more(other, 'ask', a.leader); if (a.members.get(other) === 2) flag(other, 'leave'); }
      more(a.leader, 'expel', ids.find((id) => ofCountry(id) === null) as string);
      const b = [...mine.values()].find((x) => x !== a);
      if (b !== undefined) more(a.leader, 'invite', b.leader);
      const far = ids.find((id) => ofCountry(id) === null && !borders(a.leader, id) ) as string;
      more(a.leader, 'invite', far);
      const cold = ids.find((id) => ofCountry(id) === null && borders(a.leader, id) && r(a.leader, id) < 20);
      if (cold !== undefined) more(a.leader, 'invite', cold);
    }
    for (const [k, until] of waits) if (until > g.turn) { const [l, c] = k.split('|'); if (rnd(4) === 0) more(l, 'invite', c); }
    return all;
  }

  function membership(state: GameState): void {
    const all = orders(state);
    const given = new Map(ids.filter((id) => all.has(id)).map((id) => [id, all.get(id) as AllianceOrder])); // in the countries' order
    const random = structuredClone(g.random);
    const from = g.ledger.moves.length;
    const results = allianceStage(state, (id) => all.get(id) ?? null);
    let at = 0;
    const out = new Map<string, number>();
    const step = (id: string, what: Action, other: string): boolean => {
      const why = whyNot(id, what, other);
      const x = results[at++];
      if (x === undefined || x.countryId !== id || x.what !== what || x.with !== other) { bad(`${id} ${what} ${other} expected, not ${JSON.stringify(x)}`); return false; }
      if ((why === '') !== (x.refusal === '')) bad(`${id} ${what} ${other}: "${x.refusal}", "${why}" expected`);
      else if (why !== '') refused(`${id} ${what} ${other}`, x.refusal, x.calcId, why);
      else count(what);
      return why === '';
    };
    const wait = (leader: string, id: string): void => { invitations.delete(`${leader}|${id}`); waits.set(`${leader}|${id}`, g.turn + 5); };
    const join = (leader: string, id: string): void => {
      invitations.delete(`${leader}|${id}`);
      (ofCountry(leader) ?? found(leader)).members.set(id, 1);
      if ([...sanctions].some((k) => k.endsWith(`|country:${id}`))) count('sanctionedCountryJoins');
    };
    const close = (id: string, other: string, yes: boolean): void => {
      const i = (invitations.get(`${other}|${id}`)?.status === 1 ? invitations.get(`${other}|${id}`) : invitations.get(`${id}|${other}`)) as Invitation;
      if (i.status === 2 && yes) count('requestsAccepted');
      if (yes) join(i.leader, i.country); else wait(i.leader, i.country);
    };

    for (const [k, until] of [...waits]) if (until <= g.turn) waits.delete(k);
    for (const [id, o] of given) if (o.leave === true && step(id, 'leave', '')) {
      const a = ofCountry(id) as Mine;
      if (a.members.get(id) === 2) { payOut(a, [id], out); count('independent'); }
      forget(a, id);
      wait(a.leader, id);
    }
    for (const [id, o] of given) if (o.dissolve === true && step(id, 'dissolve', '')) {
      const a = ofCountry(id) as Mine;
      const free = goFree(a);
      if (free.length < a.members.size) count('dissolvedForSome');
      for (const m of free) if (a.members.get(m) === 2) count('forcedMembersFreed');
      payOut(a, free, out);
      for (const m of free) forget(a, m);
    }
    for (const [id, o] of given) for (const w of o.expel ?? []) if (step(id, 'expel', w)) { const a = ofCountry(id) as Mine; payOut(a, [w], out); if (a.members.get(w) === 2) count('forcedMembersExpelled'); forget(a, w); wait(id, w); }
    for (const [id, o] of given) for (const w of o.refuse ?? []) if (step(id, 'refuse', w)) close(id, w, false);
    const accepts = [...given].flatMap(([id, o]) => (o.accept ?? []).map((w) => {
      const [x, y] = [invitations.get(`${w}|${id}`), invitations.get(`${id}|${w}`)];
      return { id, w, turn: x?.status === 1 ? x.turn : y?.status === 2 ? y.turn : g.turn };
    }));
    for (const { id, w } of accepts.sort((a, b) => a.turn - b.turn)) if (step(id, 'accept', w)) close(id, w, true);
    for (const what of ['invite', 'ask'] as const) for (const [id, o] of given) for (const w of o[what] ?? []) if (step(id, what, w)) {
      const [leader, joiner] = what === 'invite' ? [id, w] : [w, id];
      invitations.set(`${leader}|${joiner}`, { leader, country: joiner, turn: g.turn, status: what === 'invite' ? 1 : 2 });
    }
    // Countries without their own orders: the highest relation first; from 50, with the chance (R − 20) ÷ 80; a leader takes nobody.
    for (const i of [...invitations.values()].filter((x) => !given.has(x.status === 1 ? x.country : x.leader)).sort((a, b) => r(b.leader, b.country) - r(a.leader, a.country) || a.turn - b.turn)) {
      if (i.status === 2) { step(i.leader, 'refuse', i.country); wait(i.leader, i.country); count('requestsRefusedByRule'); continue; }
      if (whyNot(i.country, 'accept', i.leader) !== '') continue;
      const R0 = r(i.leader, i.country);
      const yes = R0 >= 50 && chance(random, 'allianceAccept', Math.min(1, (R0 - 20) / 80));
      if (R0 >= 50) count(yes ? 'chanceYes' : 'chanceNo');
      step(i.country, yes ? 'accept' : 'refuse', i.leader);
      if (yes) join(i.leader, i.country); else wait(i.leader, i.country);
    }
    for (const a of [...mine.values()]) if (a.members.size === 1) { payOut(a, [a.leader], out); mine.delete(a.id); count('onlyLeaderLeft'); }
    for (const [k, i] of [...invitations]) {
      const a = ofCountry(i.leader);
      if (ofCountry(i.country) !== null || (a !== null && a.leader !== i.leader) || (i.status === 2 && a === null) || !borders(i.leader, i.country)) { invitations.delete(k); count('invitationsPointless'); }
      else if (g.turn > i.turn) { wait(i.leader, i.country); count('invitationsNotAnswered'); }
    }
    if (at !== results.length) bad(`${results.length} orders carried out, ${at} expected`);
    samePayments('paid at once:', paidOut(from), out);
    if (JSON.stringify(g.random) !== JSON.stringify(random)) bad('the random numbers of the invitations');
    const text = (m: Iterable<[string, unknown]>): string => JSON.stringify([...m].sort((a, b) => (a[0] < b[0] ? -1 : 1)));
    if (text(Object.entries(g.invitations).map(([k, i]) => [k, i.status])) !== text([...invitations].map(([k, i]) => [k, i.status]))) bad('the open invitations');
    if (text(Object.entries(g.allianceWaits)) !== text(waits)) bad('the waits');
    checkAlliances('after the changes of members');
  }

  /** Members, budgets and splits as followed here; the budget then takes the game's whole number. */
  function checkAlliances(when: string): void {
    if (g.alliances.map((a) => a.id).sort().join() !== [...mine.keys()].sort().join()) { bad(`${when}: alliances ${g.alliances.map((a) => a.id).join()}; ${[...mine.keys()].join()} expected`); return; }
    for (const a of g.alliances) {
      const m = mine.get(a.id) as Mine;
      if (a.leaderId !== m.leader) bad(`${when}: ${a.leaderId} leads ${a.id}`);
      if (a.members.map((x) => `${x.countryId} ${x.type === 'forced' ? 2 : 1}`).sort().join() !== [...m.members].map(([k, t]) => `${k} ${t}`).sort().join()) bad(`${when}: the members of ${a.id}`);
      same(`${when}: budget of ${a.id}`, a.budget, m.budget, 5);
      m.budget = a.budget;
      for (const k of partKeys) { same(`${when}: ${k} part of ${a.id}`, a.split[k], m.split[k], 5); m.split[k] = a.split[k]; }
    }
    for (const c of g.countries) if (c.allianceId !== (ofCountry(c.data.id)?.id ?? null)) bad(`${when}: ${c.data.id} is in ${c.allianceId}`);
  }

  function sanctionTurn(state: GameState): void {
    for (const k of [...sanctions]) {
      const [by, aim] = k.split('|');
      const target = aim.slice(aim.indexOf(':') + 1);
      if (!mine.has(by) || (aim.startsWith('alliance:') ? !mine.has(target) : party(target) === by)) { sanctions.delete(k); count('sanctionsEndedByRule'); }
    }
    const all = new Map<string, SanctionOrder>();
    if (mixed) {
      const list = [...mine.values()];
      if (g.turn === 7 || g.turn === 12) list.slice(0, 2).forEach((a, i) => all.set(a.leader, { impose: [...ids.filter((id) => ofCountry(id) === null && !sanctions.has(`${a.id}|country:${id}`) && !borders(a.leader, id) && [...mine.values()].some((b) => b !== a && borders(b.leader, id) && r(b.leader, id) > 20)).slice(i * 4, i * 4 + 4), ...(i === 0 ? [list.at(-1)?.members.keys().next().value as string] : [])].map((id) => ({ against: 'country' as const, id })) }));
      if (g.turn === 16) for (const k of sanctions) if (k.includes('|country:')) { const a = mine.get(k.split('|')[0]) as Mine; const o = all.get(a.leader) ?? {}; all.set(a.leader, { lift: [...(o.lift ?? []), { against: 'country', id: k.split(':')[1] }] }); }
    }
    for (const x of sanctionStage(state, (id) => all.get(id) ?? null)) {
      if (x.refusal !== '') { bad(`sanction of ${x.countryId}: ${x.refusal}`); continue; }
      const by = party(x.countryId);
      const own = `${by}|country:${x.target.id}`;
      const key = sanctions.has(own) || ofCountry(x.target.id) === null ? own : `${by}|alliance:${party(x.target.id)}`;
      if (x.what === 'impose') sanctions.add(key); else sanctions.delete(key);
      count(key.includes('|alliance:') ? 'sanctionsOnAlliances' : 'sanctionsOnCountries');
    }
    if (Object.keys(g.sanctions).sort().join() !== [...sanctions].sort().join()) bad('the sanctions in force');
  }

  /** Sections 49 and 50: each side pays once, and it counts for all its members. */
  function diplomacy(state: GameState): void {
    const before = new Map(ids.map((id) => [id, country(id).budget.diplomacy]));
    const from = g.ledger.moves.length;
    const calc = g.calcLog.entries.length;
    diplomacyStage(state);
    const sides = [...new Set(ids.map(party))];
    const incomes = new Map(sides.map((x) => [x, sum(partyOf(x).map((m) => income.get(m) as number))]));
    const need = (side: string): number => Math.max(1, (incomes.get(side) as number) / 100); // 4,000 × money ÷ income = 40
    const targets = new Map(ids.map((id) => [id, new Set(neighbours.get(id))]));
    for (const [k, n] of lastTrade) {
      const [a, b] = k.split('|');
      if (n >= 0.01 * Math.min(lastGdp.get(a) as number, lastGdp.get(b) as number)) { targets.get(a)?.add(b); targets.get(b)?.add(a); }
    }
    const effective = (side: string): number => sum(partyOf(side).map((m) => (before.get(m) as number) * country(m).budgetEfficiency)) + (mine.has(side) ? (mine.get(side) as Mine).split.diplomacy * country((mine.get(side) as Mine).leader).budgetEfficiency : 0);
    const plans = new Map(sides.map((side) => {
      const order = Object.entries(mine.get(side)?.diplomacyTo ?? {});
      const weights = new Map<string, number>();
      for (const [k, w] of order) if (party(k) !== side) add(weights, party(k), w);
      if (order.length === 0) for (const m of partyOf(side)) for (const k of targets.get(m) as Set<string>) if (party(k) !== side && !barred(m, k)) weights.set(party(k), need(party(k)));
      return [side, split(effective(side), [...weights].map(([k, weight]) => ({ id: k, weight, need: need(k) })))];
    }));
    const spent = new Map<string, number>(); // by "<side> <target side>"
    const paid = new Map<string, number>(); // by account
    for (const e of g.calcLog.entries.slice(calc)) {
      const alliance = e.subject.startsWith('alliance.') ? e.subject.slice('alliance.'.length) : null;
      const side = alliance ?? party(e.subject);
      if (alliance === null && mine.has(side) && (before.get(e.subject) as number) > 0) count('broughtDiplomacyMoney');
      let real = 0;
      for (const [k, n] of Object.entries(e.result)) if (k.startsWith('to.')) { add(spent, `${side} ${k.slice(3)}`, n); real += n; }
      const moves = e.moveIds.map((n) => g.ledger.moves[n - 1]);
      const account = alliance === null ? `${e.subject}.money` : `alliance.${alliance}.budget`;
      if (moves.some((m) => m.from !== account || m.to !== 'outside.economy.money')) bad(`diplomacy of ${e.subject} is paid by somebody else`);
      const total = sum(moves.map((m) => m.amount));
      add(paid, account, total);
      const [has, efficiency] = alliance === null ? [before.get(e.subject) as number, country(e.subject).budgetEfficiency] : [(mine.get(alliance) as Mine).split.diplomacy, country((mine.get(alliance) as Mine).leader).budgetEfficiency];
      if (total > has) bad(`${e.subject} spent ${total} on diplomacy, it had ${has}`);
      same(`diplomacy of ${e.subject} with the loss`, total, Math.min(has, real / efficiency), 1.01);
    }
    if (sum(paid.values()) !== sum(g.ledger.moves.slice(from).map((m) => m.amount))) bad('diplomacy money without a payment in the log');
    points = new Map();
    for (const side of sides) {
      const own = plans.get(side) as Map<string, number>;
      for (const [k, planned] of own) {
        const both = planned / need(k) + (plans.get(k)?.get(side) ?? 0) / need(side);
        if (both > 1 + 1e-9 && mine.has(side)) count('sidesAtTheLimit');
        const is = spent.get(`${side} ${k}`) ?? 0;
        same(`diplomacy of ${side} with ${k}`, is, both > 1 ? planned / both : planned, 1.01 * (partyOf(side).length + 1));
        if (is > 0) {
          const score = (incomes.get(k) as number) > 0 ? (4000 * is) / (incomes.get(k) as number) : 40;
          for (const a of partyOf(side)) for (const b of partyOf(k)) add(points, pair(a, b), score);
          if (mine.has(side) && mine.has(k)) count('allianceWithAlliance');
        }
      }
    }
    for (const k of spent.keys()) { const [side, to] = k.split(' '); if ((plans.get(side)?.get(to) ?? 0) === 0) bad(`${side} spent diplomacy money on ${to}`); }
    for (const a of mine.values()) { const n = paid.get(`alliance.${a.id}.budget`) ?? 0; a.budget -= n; a.split.diplomacy -= n; if (n > 0) count('allianceDiplomacy'); }
    checkAlliances('after diplomacy');
  }

  // ---- Stage 8 ----
  const tradeTurn = (state: GameState): void => {
    const from = g.ledger.moves.length;
    const calc = g.calcLog.entries.length;
    plan.afterTrade(tradeStage(state, plan.purchases(state)).orders);
    countShortage(state, tradeFood(state));
    trade = new Map();
    for (const m of g.ledger.moves.slice(from)) {
      const [a, b] = [m.from.split('.')[0], m.to.split('.')[0]];
      if (m.from.startsWith('alliance.') || m.to.startsWith('alliance.')) bad(`trade moved ${m.kind} of an alliance`);
      if (a === 'outside' || b === 'outside') continue;
      if (barred(a, b)) bad(`${m.kind} moved from ${a} to ${b} under a sanction`);
      if (m.kind !== 'money') add(trade, pair(a, b), m.amount * (g.prices[m.kind as keyof typeof g.prices] as number));
    }
    for (const e of g.calcLog.entries.slice(calc)) if (e.moveIds.length > 0 && (e.rule === 'trade' || e.rule === 'foodTrade')) {
      const seller = g.ledger.moves[e.moveIds[0] - 1].from.split('.')[0];
      if (allies(e.subject, seller)) { // section 50: a sale at the world price, never a gift, and without transport
        count('salesToAllies');
        if (e.result.transport !== 0) bad(`${e.subject} paid transport to its ally ${seller}`);
        const [goods, money] = e.moveIds.map((n) => g.ledger.moves[n - 1]);
        const value = goods.amount * (g.prices[goods.kind as keyof typeof g.prices] as number);
        near(`price ${e.subject} pays its ally ${seller}`, e.rule === 'trade' ? money.amount : e.result.paid, value);
      }
    }
    const back = g.ledger.moves.length;
    const out = new Map<string, number>();
    for (const a of mine.values()) {
      shareInterest(a, out);
      const toReturn = a.budget - Math.min(a.budget, a.split.reserve);
      for (const m of a.members.keys()) { const n = partOf(a, m, toReturn); if (n >= 1) add(out, `${a.id} ${m} alliance contribution returned`, n); }
      if ([...a.members.keys()].some((m) => a.paid.has(m))) a.budget -= toReturn;
      a.split = { diplomacy: 0, science: 0, reserve: Math.min(a.budget, a.split.reserve) };
      if (a.members.size > a.paid.size) count('newMembersWithoutReturn');
    }
    alliancePayoutStage(state);
    samePayments('paid at the end:', paidOut(back), out);
    checkAlliances('after the return');
  };

  // ---- Stage 9 ----
  function checkRelations(): void {
    const logged = new Map<string, CalcEntry>();
    for (const e of g.calcLog.entries.slice(turnCalc)) if (e.rule === 'relation') logged.set(pair(...((e.note as string).split(' and ') as [string, string])), e);
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const [a, b] = [ids[i], ids[j]];
      const k = pair(a, b);
      const before = R.get(k) ?? 0;
      const own = ofCountry(a);
      const friendsNow = own !== null && own.members.get(a) === 1 && own.members.get(b) === 1;
      if (friendsNow) count('voluntaryPairs'); else if (allies(a, b)) count('pairsWithForcedMember');
      const money = friendsNow ? 40 : Math.min(40, points.get(k) ?? 0);
      const goods = Math.min(30, (300 * (trade.get(k) ?? 0)) / Math.min(country(a).gdp, country(b).gdp));
      let after = before + 0.2 * (money + goods - (barred(a, b) ? 50 : 0) - before);
      if (Math.abs(after) < 0.1) after = 0;
      if (after === 0) R.delete(k); else R.set(k, after);
      same(`relation of ${k}`, g.relations[k] ?? 0, after, 1e-6);
      const e = logged.get(k);
      if (e !== undefined) same(`diplomacy score of ${k}`, e.result.diplomacy, money, 1e-6);
    }
  }

  /** Section 28: the 8 indicators of every forced member against its leader. */
  function checkIndependence(): void {
    const over = (a: number, b: number): number => (b > 0 ? a / b : 0);
    const values = (id: string): number[] => {
      const c = country(id);
      const place = (k: 'research' | 'students'): number => c.jobs.unskilled[k] + c.jobs.skilled[k] + c.jobs.expert[k];
      const all = c.workers.unskilled + c.workers.skilled + c.workers.expert;
      return [over(c.gdp, people(c)), over(c.gdp, (all - place('students')) * (1 - c.unemploymentRate)), over((income.get(id) as number) - (shareOfIncome.get(id) ?? 0), people(c)),
        over(place('research') * 1000, people(c)), over(c.infrastructure, people(c)), over(c.workers.skilled + c.workers.expert, all)];
    };
    for (const a of mine.values()) {
      const forced = [...a.members].filter(([, t]) => t === 2).map(([m]) => m);
      if (forced.length === 0) continue;
      for (const m of [a.leader, ...forced]) {
        const years = a.growth.get(m) ?? new Map<number, number>();
        if ((lastGdp.get(m) ?? 0) > 0) years.set(g.turn, country(m).gdp / (lastGdp.get(m) as number));
        for (const t of [...years.keys()]) if (t <= g.turn - 10) years.delete(t);
        a.growth.set(m, years);
      }
      const leader = values(a.leader);
      for (const m of forced) {
        const own = values(m);
        const e = g.calcLog.entries.slice(turnCalc).find((x) => x.rule === 'independence' && x.subject === m) as CalcEntry;
        ['gdpPerPerson', 'productivity', 'revenuePerPerson', 'scientistsPer1000', 'infrastructurePerPerson', 'education'].forEach((k, i) => {
          for (const [who, list] of [['own', own], ['leader', leader]] as const) same(`${k} of ${m}, ${who}`, e.inputs[`${who}.${k}`], list[i], 1e-6 * Math.max(1e-6, list[i]));
        });
        const shared = [...(a.growth.get(m) as Map<number, number>)].filter(([t]) => a.growth.get(a.leader)?.has(t) === true);
        const lead = over(sum(shared.map(([t, n]) => n - (a.growth.get(a.leader)?.get(t) as number))), shared.length);
        const won = [country(m).happiness - country(a.leader).happiness >= 10 - 1e-9, lead >= 0.01 - 1e-9, ...own.map((n, i) => n > 0 && n >= leader[i] * 1.1 * (1 - 1e-9))].filter((x) => x).length;
        const row = won >= 5 ? Math.min(10, (a.inRow.get(m) ?? 0) + 1) : 0;
        if (won < 5 && (a.inRow.get(m) ?? 0) > 0) count('counterReset');
        a.inRow.set(m, row);
        count('comparisons');
        if (row === 10) count('eligible');
        const is = g.alliances.find((x) => x.id === a.id)?.independence[m] ?? 0;
        if (is !== row) bad(`${m} was better than ${a.leader} for ${is} turns, ${row} expected`);
      }
    }
  }

  /** What an alliance or its leader may change in a member: a fixed list. */
  function checkNoManaging(): void {
    const moves = new Map(g.ledger.moves.slice(turnMove).map((m) => [m.id, m]));
    for (const e of g.calcLog.entries.slice(turnCalc)) {
      const by = e.subject;
      if (by === 'world') continue; // relations, sanctions and the test's own payments
      for (const ch of e.changes) {
        const id = ch.address.split('.')[0];
        if (!byId.has(id) || id === by) continue;
        const what = `${e.rule} ${ch.address.split('.')[1]}`;
        if (by.startsWith('alliance.') ? !/^allianceResearch research$/.test(what) || sideInResearch.get(id) !== by.slice(9) : !/^(allianceMember|allianceEnd) membership$/.test(what)) bad(`${by} changed ${ch.address} by ${e.rule}`);
      }
      for (const n of e.moveIds) {
        const m = moves.get(n) as { from: string; to: string; kind: string; reason: string };
        for (const account of [m.from, m.to]) {
          const id = account.split('.')[0];
          if (!byId.has(id) || id === by) continue;
          if (by.startsWith('alliance.') ? account !== m.to || m.kind !== 'money' || !/^alliance (contribution returned|income share)$/.test(m.reason) || !['allianceReturn', 'allianceIncomeShare'].includes(e.rule)
            : !['trade', 'foodTrade', 'dealTrade'].includes(e.rule) ) bad(`${by} moved ${m.kind} of ${id} by ${e.rule}: ${m.reason}`);
        }
      }
    }
  }

  const results = (state: GameState): void => {
    if (g.turn === COPY_TURN) beforeResults = copyOf(g);
    lastGdp = new Map(g.countries.map((c) => [c.data.id, c.gdp]));
    stages.annualResults(state);
    plan.afterYear(g);
    checkRelations();
    checkIndependence();
    checkNoManaging();
    for (const e of g.calcLog.entries.slice(turnCalc)) if (e.rule === 'happiness') {
      const type = ofCountry(e.subject)?.members.get(e.subject);
      if (e.inputs.security !== (type === 1 ? 30 : type === 2 ? -10 : 20)) bad(`security of ${e.subject}`);
    }
    [arrived, returned, shareOfIncome] = [new Map(), new Map(), new Map()];
    // Every money unit of an alliance: contributions and test payments in; returned, shared out, diplomacy and science out.
    const flow = new Map<string, number>();
    for (const m of g.ledger.moves.slice(turnMove)) {
      if (m.kind !== 'money') continue;
      if (m.from.startsWith('alliance.')) add(flow, m.from.split('.')[1], -m.amount);
      if (m.to.startsWith('alliance.')) add(flow, m.to.split('.')[1], m.amount);
      const to = m.to.split('.')[0];
      if (to === 'outside' || to === 'alliance' || m.reason === 'taxes') continue;
      add(m.reason === 'alliance contribution returned' ? returned : arrived, to, m.amount);
      if (m.reason === 'alliance income share') add(shareOfIncome, to, m.amount);
    }
    for (const id of new Set([...flow.keys(), ...budgets.keys()])) {
      const now = g.alliances.find((a) => a.id === id)?.budget ?? 0;
      if ((budgets.get(id) ?? 0) + (flow.get(id) ?? 0) !== now) bad(`the budget of ${id}: ${budgets.get(id)} + ${flow.get(id)} is not ${now}`);
    }
    budgets = new Map(g.alliances.map((a) => [a.id, a.budget]));
    lastTrade = trade;
    lastGdp = new Map(g.countries.map((c) => [c.data.id, c.gdp]));
  };
  let budgets = new Map<string, number>();

  const run = { ...stages, taxesAndBudget: taxes, workforce, nationalDevelopment: development, loanPayments: loans,
    internationalActions: (state: GameState): void => { membership(state); sanctionTurn(state); diplomacy(state); agreementStage(state); dealStage(state); }, worldSimulation: tradeTurn, annualResults: results };
  for (let t = 0; t < TURNS; t++) {
    if (mixed && g.turn === 2) {
      for (const [leader, m] of FORCED) { forceMember(g, leader, m); (ofCountry(leader) ?? found(leader)).members.set(m, 2); }
      for (const id of HIGH_TAX) calculate(g, { rule: 'testTax', section: 'test', subject: id, inputs: {}, result: {}, sets: [{ address: `${id}.taxRate`, value: 0.4 }] });
    }
    // One of them has two bad years, which set its counter back to 0.
    if (mixed && (g.turn === 8 || g.turn === 10)) calculate(g, { rule: 'testTax', section: 'test', subject: 'guinea', inputs: {}, result: {}, sets: [{ address: 'guinea.taxRate', value: g.turn === 8 ? 0.01 : 0.4 }] });
    try {
      nextTurn(g, { stages: run });
    } catch (e) { // show what the checks found before the game stopped
      throw new Error([...problems.slice(0, 5), `the game stopped: ${e instanceof Error ? e.stack : String(e)}`].join('\n'));
    }
  }
  return { game: g, start: first, problems, stats, refusals, beforeOrders: beforeOrders as unknown as GameState, beforeResults: beforeResults as unknown as GameState };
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

test('members, money, research, top-ups, relations and independence match the formulas', (t) => {
  for (const x of runs) {
    const g = x.game;
    const h = g.countries.map((c) => c.happiness);
    t.diagnostic(`turn 20: GDP ${(world(g, (c) => c.gdp) / 1e9).toFixed(0)}, reserve ${(world(g, (c) => c.money) / 1e9).toFixed(0)} billion, population ${(world(g, people) / 1e6).toFixed(0)} million, happiness ${Math.min(...h).toFixed(1)} to ${Math.max(...h).toFixed(1)}, ${g.alliances.length} alliances, ${sum(g.alliances.map((a) => a.members.length))} members, ${sum(g.alliances.map((a) => a.members.filter((m) => m.type === 'forced').length))} forced`);
    t.diagnostic(JSON.stringify(x.stats));
  }
  for (const x of runs) assert.equal(x.problems.length, 0, `${x.problems.length} problems: ${x.problems.slice(0, 12).join('\n')}`);
  const g = plain.game;
  assert.deepEqual([Math.round(world(g, (c) => c.gdp) / 1e9), Math.round(world(g, (c) => c.money) / 1e9), g.alliances.length, sum(g.alliances.map((a) => a.members.length))], [9282, 452, 12, 29]);
});

test('everything happened that the checks are about', () => {
  for (const x of runs) for (const k of ['founded', 'leave', 'accept', 'refuse', 'invite', 'chanceYes', 'chanceNo', 'onlyLeaderLeft', 'contributionsVoluntary', 'newMembersWithoutReturn', 'pooledIsBest', 'bestMemberAlone', 'levelsCaughtUp', 'levelsReached',
    'allianceDiplomacy', 'broughtDiplomacyMoney', 'sidesAtTheLimit', 'allianceWithAlliance', 'voluntaryPairs', 'salesToAllies']) assert.ok(x.stats[k] > 0, `${k} happened`);
  for (const k of ['contributionsForced', 'pairsWithForcedMember', 'expel', 'dissolve', 'ask', 'requestsAccepted', 'requestsRefusedByRule', 'invitationsNotAnswered', 'invitationsPointless', 'paidOutAtOnce', 'incomeShared', 'inflationOnReserve', 'topUpsDefault', 'topUpsOrdered', 'topUpsCut', 'topUpsPaid',
    'caughtUpWithoutScientists', 'sanctionsOnCountries', 'sanctionsOnAlliances', 'sanctionedCountryJoins', 'comparisons', 'counterReset', 'eligible', 'independent', 'dissolvedForSome', 'forcedMembersFreed', 'forcedMembersExpelled']) assert.ok(mixed.stats[k] > 0, `${k} happened`);
});

test('impossible orders are refused with a logged reason and change nothing', (t) => {
  t.diagnostic(`${sum(mixed.refusals.values())} refused, ${mixed.refusals.size} reasons`);
  for (const k of ['allianceOrder: the leader cannot leave', 'allianceOrder: better than the leader for 10 turns', 'allianceOrder: nobody would go free', 'allianceOrder: only the leader can invite', 'allianceOrder: only the leader can expel', 'allianceOrder: only the leader can dissolve',
    'allianceOrder: is not a member', 'allianceOrder: borders no member', 'allianceOrder: below 20', 'allianceOrder: in another alliance and must leave it first', 'allianceOrder: must leave it first', 'allianceOrder: no open invitation or request', 'allianceOrder: unknown country', 'allianceOrder: itself',
    'allianceShares: only the leader decides', 'allianceShares: more than 100%', 'allianceShares: must be from 0 to 1', 'allianceShares: unknown part', 'allianceShares: it is in no alliance', 'diplomacyShares: only the leader gives orders', 'diplomacyShares: member of its own alliance',
    'allianceScienceShares: only the leader decides', 'allianceScienceShares: is not a member', 'allianceScienceShares: must be 0 or more', 'allianceScienceShares: it is in no alliance']) assert.ok((mixed.refusals.get(k) ?? 0) > 0, `refused: ${k}`);
  assert.ok([...mixed.refusals.keys()].some((k) => /again from turn/.test(k)), 'refused: the wait');
  // Section 35.2: no independence with an open loan, however good the country is.
  const g = structuredClone({ ...mixed.beforeOrders });
  const a = g.alliances.find((x) => x.members.some((m) => m.type === 'forced')) as GameState['alliances'][number];
  const id = a.members.find((m) => m.type === 'forced')?.countryId as string;
  a.independence[id] = 10;
  assert.equal(allianceRefusal(g, id, 'leave', ''), '');
  (g.countries.find((c) => c.data.id === id) as CountryState).debt = 1;
  assert.match(allianceRefusal(g, id, 'leave', ''), /open loan/);
});

test('an alliance has members and a budget, but no economy of its own', () => {
  for (const x of runs) for (const a of x.game.alliances) {
    assert.deepEqual(Object.keys(a).sort(), ['budget', 'diplomacyShares', 'growth', 'id', 'independence', 'leaderId', 'members', 'name', 'scienceShares', 'shares', 'split', 'topUp']);
    assert.deepEqual(a.members.map((m) => Object.keys(m).sort().join()), a.members.map(() => 'countryId,type'));
  }
});

test("a leader's orders change nothing in any country", () => {
  const [a, b] = [structuredClone(mixed.beforeOrders), structuredClone(mixed.beforeOrders)];
  const leaders = new Map(a.alliances.map((x) => [x.leaderId, x]));
  assert.ok(leaders.size > 3);
  const outsider = a.countries.find((c) => c.allianceId === null)?.data.id as string;
  for (const [g, given] of [[a, false], [b, true]] as const) {
    const lead = <T>(f: (x: GameState['alliances'][number]) => T) => (id: string): T | null => (given && leaders.has(id) ? f(leaders.get(id) as GameState['alliances'][number]) : null);
    inflationStage(g);
    taxStage(g);
    contributionStage(g);
    assert.ok(allianceBudgetStage(g, lead(() => ({ diplomacy: 0.5, science: 0.1, reserve: 0.4 }))).every((x) => x.refusal === ''));
    departmentStage(g);
    assert.ok(diplomacyShareStage(g, lead(() => ({ [outsider]: 1 }))).every((x) => x.done));
    assert.ok(allianceScienceShareStage(g, lead((x) => ({ [x.members[1].countryId]: 1 }))).every((x) => x.refusal === ''));
  }
  assert.deepEqual(b.countries, a.countries);
  assert.notDeepEqual(b.alliances, a.alliances);
});

test('money from the alliance is never counted twice', () => {
  // One turn's results and the next taxes: as they are, with a contribution that came back, and with a share of the alliance's income.
  const extra = 1_000_000_000;
  const id = mixed.beforeResults.alliances.flatMap((a) => a.members.filter((m) => m.type === 'voluntary').map((m) => m.countryId))[0];
  const played = (reason: string | null): { all: GameState; own: CountryState; contribution: number } => {
    const g = structuredClone(mixed.beforeResults);
    if (reason !== null) calculate(g, { rule: 'testPay', section: 'test', subject: 'world', inputs: {}, result: {}, moves: [{ from: 'outside.economy.money', to: `${id}.money`, amount: extra, reason }] });
    stages.annualResults(g);
    g.turn += 1;
    inflationStage(g);
    taxStage(g);
    const from = g.ledger.moves.length;
    contributionStage(g);
    allianceBudgetStage(g);
    return { all: g, own: g.countries.find((c) => c.data.id === id) as CountryState, contribution: g.ledger.moves.slice(from).find((m) => m.from === `${id}.money`)?.amount ?? 0 };
  };
  const [as, back, share] = [played(null), played('alliance contribution returned'), played('alliance income share')];
  for (const x of [back, share]) {
    assert.deepEqual(x.all.countries.map((c) => [c.gdp, c.resourceSales, c.peopleMoney]), as.all.countries.map((c) => [c.gdp, c.resourceSales, c.peopleMoney]));
    assert.deepEqual(x.all.countries.filter((c) => c.data.id !== id).map((c) => [c.money, c.nationalIncome]), as.all.countries.filter((c) => c.data.id !== id).map((c) => [c.money, c.nationalIncome]));
  }
  assert.deepEqual([back.own.nationalIncome, back.contribution, back.own.money], [as.own.nationalIncome, as.contribution, as.own.money + extra]);
  assert.equal(share.own.nationalIncome, as.own.nationalIncome + extra);
  assert.ok(Math.abs(share.contribution - as.contribution - extra / 4) <= 1);
  assert.equal(share.own.money + share.contribution, as.own.money + as.contribution + extra);
});

test('totals balance and every change is logged', (t) => {
  for (const x of runs) {
    assert.deepEqual(totalsByKind(snapshot(x.game)), totalsByKind(snapshot(x.start)));
    assert.deepEqual(checkCalcLog(calcSnapshot(x.start), x.game), []);
    t.diagnostic(`${x.game.ledger.moves.length} moves, ${x.game.calcLog.entries.length} calculations`);
  }
});
