// Conquest (Phase 12 step 6, sections 27 to 29 and 48) against a model written here: what the winner gets, what ends, what it costs, and a game
// in which a country is conquered every year while loans, deals, alliances, spies and satellites go on. The wars themselves: wars-game.test.ts.
import { noUprisings } from './calm.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countries140, type Country140 } from '../src/data/countries140.ts';
import { map140 } from '../src/maps/map140.ts';
import { sea140 } from '../src/maps/sea140.ts';
import { calcSnapshot, checkCalcLog, valueAt } from '../src/game/calclog.ts';
import { conquestStage } from '../src/game/conquest.ts';
import { coastBetween, conquestPenalty, heirOf } from '../src/game/conquest-terms.ts';
import { tradeInTurn } from '../src/game/diplomacy.ts';
import { happinessStage } from '../src/game/happiness.ts';
import { dugIn } from '../src/game/metals.ts';
import { battleStage, warOrderStage } from '../src/game/wars.ts';
import { checkLoans } from '../src/game/loans.ts';
import { checkLedger, placeKeys, skillKeys, snapshot } from '../src/game/ledger.ts';
import { reportText, yearlyReport } from '../src/game/report.ts';
import { yearlyLimit } from '../src/game/resources.ts';
import { newGame, type GameState } from '../src/game/state.ts';
import { resourceKeys, type CountryState } from '../src/game/world-turn1.ts';
import { loanPlan } from '../src/dev/loan-plan.ts';
import { playedGame, testSeed, type TestOrders } from '../src/dev/planned-turn.ts';

type Tree = { [k: string]: number | string | Tree };
const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
const people = (c: CountryState): number => c.people.children + c.people.workingAge + c.people.elderly;
const near = (x: number, y: number, what: string): void => assert.ok(Math.abs(x - y) <= 1e-9 * Math.max(1, Math.abs(y)), `${what}: ${x}, expected ${y}`);
const pick = (t: number, i: number, k: number): number => ((t * 7919 + i * 104729 + k * 1299709) % 10007) / 10007;

/** Every field of a country is on one of these lists, so that a new field of a later step is not forgotten. */
const ADDED = ['people', 'workforce', 'workers', 'gdp', 'resourceSales', 'peopleMoney', 'nationalIncome', 'industry', 'infrastructure', 'milSatellites', 'civilSatellites', 'unemployed', 'output', 'capital', 'money', 'stocks', 'capacityBuilds', 'education'];
const OWN = ['science', 'research', 'military', 'forces', 'forceShares', 'warYears', 'defeatYears', 'milSatelliteGoal', 'atomicBombs', 'atomicBombGoal', 'retaliation', 'embargoUntil', 'uraniumBanSince', 'harvest', 'civilSatelliteGoal', 'civilBenefit', 'qualityOfLife', 'bordersClosed', 'culture', 'diplomaticInfluence', 'budgetEfficiency', 'system',
  'systemChangeOpen', 'unhappyTurns', 'revolt', 'taxRate', 'departmentShares', 'budget'];
const SPECIAL = ['data', 'landNeighbours', 'seaNeighbours', 'jobs', 'warPlan', 'unemploymentRate', 'servicesPerPerson', 'strike', 'happiness', 'diplomacyShares', 'spyingShares', 'thefts', 'extractionCapacity', 'timberM3', 'debt', 'food'];

function added(a: number | string | Tree | undefined, b: number | string | Tree | undefined): number | string | Tree {
  if (typeof a === 'object' || typeof b === 'object') return Object.fromEntries([...new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])].map((k) => [k, added((a as Tree | undefined)?.[k], (b as Tree | undefined)?.[k])]));
  return ((a as number | undefined) ?? 0) + ((b as number | undefined) ?? 0);
}

/** Who has the land of each country, kept by the test. */
type Owners = Map<string, string>;
const ownerOf = (o: Owners, id: string): string => o.get(id) ?? id;
const partsOf = (o: Owners, id: string): string[] => map140.map((m) => m.id).filter((x) => ownerOf(o, x) === id);

function checkMap(g: GameState, o: Owners): void {
  assert.deepEqual(g.countries.map((c) => c.data.id).sort(), map140.map((m) => m.id).filter((id) => !o.has(id)).sort());
  const pairs = { land: new Set<string>(), sea: new Set<string>() };
  for (const [kind, list] of [['land', map140.flatMap((m) => m.landNeighbours.map((n) => [m.id, n]))], ['sea', sea140.flatMap((m) => m.seaNeighbours.map((n) => [m.id, n]))]] as const) {
    for (const [a, b] of list) { const [x, y] = [ownerOf(o, a), ownerOf(o, b)]; if (x !== y && !(kind === 'sea' && pairs.land.has(`${x} ${y}`))) pairs[kind].add(`${x} ${y}`); }
  }
  for (const [kind, key] of [['land', 'landNeighbours'], ['sea', 'seaNeighbours']] as const) {
    assert.deepEqual(g.countries.flatMap((c) => c[key].map((n) => `${c.data.id} ${n.id}`)).sort(), [...pairs[kind]].sort(), kind);
  }
}

/** Conquers `loser` for `winner` in a war that ends now, and checks everything against the state before. */
function conquer(g: GameState, winner: string, loser: string, o: Owners): void {
  const what = `${winner} takes ${loser} in turn ${g.turn}`;
  const attacks = pick(g.turn, winner.length, 1) < 0.5;
  for (const [k, w] of Object.entries(g.wars)) if ([w.attacker, w.defender].some((x) => x === winner || x === loser)) delete g.wars[k]; // each fights one war at a time
  g.wars[attacks ? `${winner}|${loser}` : `${loser}|${winner}`] = { attacker: attacks ? winner : loser, defender: attacks ? loser : winner, sinceTurn: Math.max(1, g.turn - 2), status: 1, front: attacks ? 1 : -1, winner: attacks ? 1 : 2, offer: 0, helper: '', helping: 0, supporter: '', supporting: 0, attacked: 0 };
  get(g, winner).warPlan = 1; get(g, loser).warPlan = 3;
  const old = structuredClone({ ...g, ledger: { ...g.ledger, moves: [] }, calcLog: { ...g.calcLog, entries: [] } }) as GameState;
  const [ledger, log] = [snapshot(g), calcSnapshot(g)];
  const [traded, dug] = [tradeInTurn(g, g.turn - 1), dugIn(g, g.turn - 1)];
  conquestStage(g);
  assert.deepEqual(checkLedger(ledger, g), [], what);
  assert.deepEqual(checkCalcLog(log, g), [], what);
  const [w, l, now] = [get(old, winner), get(old, loser), get(g, winner)];
  assert.equal(get(g, loser), undefined);
  assert.deepEqual(Object.keys(now).sort(), [...ADDED, ...OWN, ...SPECIAL].sort());

  for (const k of ADDED) assert.deepEqual((now as unknown as Tree)[k], added((w as unknown as Tree)[k], (l as unknown as Tree)[k]), `${what}: ${k}`);
  for (const k of OWN) assert.deepEqual((now as unknown as Tree)[k], (w as unknown as Tree)[k], `${what}: ${k}`);
  for (const skill of skillKeys) for (const place of placeKeys) {
    const soldiers = place === 'unassigned' ? l.jobs[skill].military : place === 'military' ? -l.jobs[skill].military : 0;
    assert.equal(now.jobs[skill][place], w.jobs[skill][place] + l.jobs[skill][place] + soldiers, `${what}: ${skill} ${place}`);
  }
  const base = partsOf(o, winner).concat(partsOf(o, loser)).map((id) => countries140.find((c) => c.id === id) as Country140);
  const own = countries140.find((c) => c.id === winner) as Country140;
  for (const k of Object.keys(own) as (keyof Country140)[]) {
    if (k === 'members') assert.deepEqual([...now.data.members].sort(), base.flatMap((c) => c.members).sort());
    else if (k === 'coastal') assert.equal(now.data.coastal, base.some((c) => c.coastal));
    else if (typeof own[k] === 'number' && !k.startsWith('centre')) near(now.data[k] as number, base.reduce((n, c) => n + (c[k] as number), 0), `${what}: ${k}`);
    else assert.deepEqual(now.data[k], own[k], k);
  }
  near(now.timberM3, 100 * now.data.forestKm2, 'timber'); // rounded to a whole m³
  for (const r of resourceKeys) {
    const sum = w.extractionCapacity[r] + l.extractionCapacity[r];
    assert.ok(Math.abs(now.extractionCapacity[r] - sum) <= 1 && now.extractionCapacity[r] <= Math.max(yearlyLimit(now, r, g.settings), w.extractionCapacity[r]), `${what}: ${r} ${now.extractionCapacity[r]}, ${sum}`);
  }
  const part = people(l) / (people(w) + people(l));
  const study = (c: CountryState): number => skillKeys.reduce((n, k) => n + c.jobs[k].students, 0);
  near(now.unemploymentRate, (w.unemployed + l.unemployed) / (now.workforce - study(now)), 'unemployment');
  near(now.servicesPerPerson * people(now), w.servicesPerPerson * people(w) + l.servicesPerPerson * people(l), 'services');
  near(now.food.shortage * people(now), w.food.shortage * people(w) + l.food.shortage * people(l), 'missing food');
  for (const k of ['needed', 'fish', 'farmed', 'imported'] as const) assert.equal(now.food[k], w.food[k] + l.food[k]);
  const goods = (c: CountryState): number => c.output.agriculture + c.output.mining + c.output.energy + c.output.industry + c.output.manufacturing;
  if (goods(now) > 0) near(goods(now) / (1 - now.strike), goods(w) / (1 - w.strike) + goods(l) / (1 - l.strike), 'output without strikes');
  assert.equal(now.warPlan, 0);

  // Last year's trade and mines of the loser count for the winner; what the two sold each other is no trade any more.
  const trade = new Map<string, number>();
  for (const [pair, n] of traded) {
    const [x, y] = pair.split('|').map((id) => (id === loser ? winner : id)).sort();
    if (x !== y) trade.set(`${x}|${y}`, (trade.get(`${x}|${y}`) ?? 0) + n);
  }
  const tradeNow = tradeInTurn(g, g.turn - 1);
  assert.deepEqual([...tradeNow.keys()].sort(), [...trade.keys()].sort());
  for (const [k, n] of trade) near(tradeNow.get(k) as number, n, `trade of ${k}`);
  const dugNow = dugIn(g, g.turn - 1);
  assert.equal(dugNow.has(loser), false);
  for (const r of resourceKeys) near(dugNow.get(winner)?.[r] ?? 0, (dug.get(winner)?.[r] ?? 0) + (dug.get(loser)?.[r] ?? 0), `${what}: ${r} dug`);

  // The record, and what the regions cost at once.
  const shareOf = (h: GameState, id: string): number => Object.values(h.conquered).filter((x) => x.by === id).reduce((n, x) => n + x.share, 0);
  assert.deepEqual([g.conquered[loser].by, g.conquered[loser].conqueror, g.conquered[loser].turn, g.conquered[loser].byWar], [winner, winner, g.turn, 1]);
  near(g.conquered[loser].share, part * (1 - shareOf(old, loser)), 'share');
  for (const [id, x] of Object.entries(old.conquered)) {
    assert.deepEqual([g.conquered[id].conqueror, g.conquered[id].turn], [x.conqueror, x.turn]);
    assert.equal(g.conquered[id].by, x.by === loser ? winner : x.by);
    near(g.conquered[id].share, x.share * (x.by === loser ? part : x.by === winner ? 1 - part : 1), `share of ${id}`);
  }
  near(now.happiness, Math.max(-100, w.happiness - 40 * (shareOf(g, winner) - shareOf(old, winner))), 'happiness');

  // Everything others had with the loser ends; everything else stays.
  const without = (o2: object): object => Object.fromEntries(Object.entries(o2).filter(([k]) => !k.split('|').includes(loser)));
  for (const k of ['relations', 'agreements', 'alliances', 'satelliteShares', 'civilShares', 'sanctions', 'peaces', 'wars'] as const) assert.deepEqual(g[k], without(old[k]), `${what}: ${k}`);
  assert.deepEqual(g.deals, Object.fromEntries(Object.entries(old.deals).filter(([, d]) => d.seller !== loser && d.buyer !== loser)));
  // Loans go on under the same key with the winner in the place of the loser; between the two, or not running yet, they end (section 35.3).
  const loans: GameState['loans'] = {};
  const sums = { debts: 0, credits: 0, debtsGone: 0 };
  for (const [k, x] of Object.entries(old.loans)) {
    if (x.lender !== loser && x.borrower !== loser) { loans[k] = x; continue; }
    if (x.status !== 3) continue;
    const y = { ...x, lender: x.lender === loser ? winner : x.lender, borrower: x.borrower === loser ? winner : x.borrower, missed: x.borrower === loser ? 0 : x.missed };
    if (y.lender === y.borrower) { sums.debtsGone += x.owed; continue; }
    loans[k] = y;
    if (x.borrower === loser) sums.debts += x.owed; else sums.credits += x.owed;
  }
  assert.deepEqual(g.loans, loans, `${what}: loans`);
  assert.deepEqual(checkLoans(g), []);
  const r = g.calcLog.entries.at(-1)?.result as Record<string, number>;
  assert.deepEqual({ debts: r.debts ?? 0, credits: r.credits ?? 0, debtsGone: r.debtsGone ?? 0 }, sums);
  for (const c of old.countries) {
    const id = c.data.id;
    if (id === loser) continue;
    const x = get(g, id);
    if (id !== winner) for (const k of [...ADDED, ...OWN, 'jobs', 'happiness', 'strike', 'data', 'food', 'extractionCapacity']) assert.deepEqual((x as unknown as Tree)[k], (c as unknown as Tree)[k], `${id} ${k}`);
    assert.equal(x.debt, Object.values(loans).filter((n) => n.borrower === id).reduce((n, y) => n + y.owed, 0));
    assert.deepEqual(x.thefts, without(c.thefts));
    const spies: Record<string, number> = { ...c.spyingShares };
    if (loser in spies) { spies.actions = (spies.actions ?? 0) + spies[loser]; delete spies[loser]; }
    assert.deepEqual(x.spyingShares, spies);
    const others = Object.entries(c.diplomacyShares).filter(([k]) => k !== loser);
    const rest = others.reduce((n, [, v]) => n + v, 0);
    assert.deepEqual(Object.keys(x.diplomacyShares).sort(), others.map(([k]) => k).sort());
    for (const [k, v] of others) near(x.diplomacyShares[k], loser in c.diplomacyShares ? v / rest : v, `${id} pays ${k}`);
  }
  for (const x of partsOf(o, loser)) o.set(x, winner);
  checkMap(g, o);
  assert.equal(valueAt(g, `${loser}.money`), 0);
}

/** Random orders for nearly everything two countries can have with each other. */
function busyGame(): ReturnType<typeof playedGame> {
  const loans = loanPlan(testSeed);
  const near_ = (g: GameState, id: string): string[] => { const c = get(g, id); return [...c.landNeighbours, ...c.seaNeighbours].map((n) => n.id); };
  const index = new Map(map140.map((m, i) => [m.id, i]));
  const dice = (g: GameState, id: string, k: number): number => pick(g.turn, index.get(id) as number, k);
  const one = (g: GameState, id: string, k: number): string => { const list = near_(g, id); return list[Math.floor(list.length * dice(g, id, k))]; };
  const own: TestOrders = {
    repay: (g) => loans.repay(g), orders: (g) => loans.orders(g),
    defence: (g) => (id) => (g.turn === 1 && dice(g, id, 1) < 0.5 ? 0.1 : null),
    spying: (g) => (id) => (dice(g, id, 2) < 0.2 ? { [one(g, id, 3)]: 2, [one(g, id, 4)]: 1, actions: 1, counterSpying: 1 } : null),
    spyActions: (g) => (id) => { const t = Object.keys(get(g, id).spyingShares).find((k) => k !== 'actions' && k !== 'counterSpying'); return t === undefined ? null : { steal: [{ from: t, subBranch: 'industry' }], unrest: { [t]: 3 } }; },
    diplomacy: (g) => (id) => (dice(g, id, 5) < 0.15 ? { [one(g, id, 6)]: 2, [one(g, id, 7)]: 1 } : null),
    sanctions: (g) => (id) => (dice(g, id, 8) < 0.02 ? { impose: [one(g, id, 9)] } : null),
    alliances: (g) => (id) => (near_(g, id).length === 0 ? {} : { propose: [{ with: one(g, id, 10), type: (['research', 'trade', 'noSpying'] as const)[Math.floor(3 * dice(g, id, 11))] }], accept: near_(g, id) }),
    agreements: (g) => (id) => (near_(g, id).length === 0 ? {} : { propose: [one(g, id, 12)], accept: near_(g, id) }),
    deals: (g) => (id) => (near_(g, id).length === 0 ? {} : { offers: [{ side: dice(g, id, 13) < 0.5 ? 'sell' : 'buy', with: one(g, id, 14), resource: resourceKeys[Math.floor(13 * dice(g, id, 15))], amount: 1, standing: true }],
      accept: Object.entries(g.deals).filter(([, d]) => d.status === 1 && d.offeredBy !== id && (d.seller === id || d.buyer === id)).map(([k]) => Number(k)) }),
  };
  const game = playedGame(testSeed, true, 2, own, { settings: noUprisings });
  for (const m of map140) for (const n of m.landNeighbours) if (m.id < n) game.state.relations[`${m.id}|${n}`] = 80; // friends from the start, so that alliances are possible
  return game;
}

test('one country after the other is conquered: the winner gets everything, nothing is lost, and all ties of the loser end', () => {
  const game = busyGame();
  for (let i = 0; i < 9; i++) game.play();
  const g = game.state;
  // Things that take too long to grow.
  g.countries.forEach((c, i) => {
    if (i % 3 === 0) Object.assign(c, { milSatellites: 1 + (i % 4), civilSatellites: i % 5 });
    Object.assign(c, { atomicBombs: i % 4, retaliation: i % 3 });
    if (i % 4 === 0) Object.assign(c, { strike: 0.1, happiness: c.happiness - 30, warYears: i % 7 });
    const other = c.landNeighbours[0]?.id;
    if (other === undefined) return;
    c.thefts[other] = 7;
    if (c.milSatellites > 0) g.satelliteShares[`${c.data.id}|${other}`] = { giver: c.data.id, receiver: other, price: 5, offeredTurn: 8, status: 2 } as GameState['satelliteShares'][string];
    if (c.civilSatellites > 0) g.civilShares[`${c.data.id}|${other}`] = { giver: c.data.id, receiver: other, price: 0, offeredTurn: 8, status: 1 } as GameState['satelliteShares'][string];
    if (i % 5 === 0) g.peaces[`${c.data.id}|${other}`] = { first: c.data.id, second: other, tribute: 1, sinceTurn: 6, left: 4, missed: 1 };
  });
  const seen: Record<string, number> = {};
  for (const k of ['deals', 'agreements', 'alliances', 'satelliteShares', 'civilShares', 'sanctions', 'peaces', 'loans', 'relations'] as const) seen[k] = Object.keys(g[k]).length;
  seen.running = Object.values(g.loans).filter((x) => x.owed > 0).length;
  seen.spies = g.countries.filter((c) => Object.keys(c.spyingShares).some((k) => k !== 'actions' && k !== 'counterSpying')).length;
  seen.payers = g.countries.filter((c) => Object.keys(c.diplomacyShares).length > 0).length;
  for (const [k, n] of Object.entries(seen)) assert.ok(n >= 5, `only ${n} ${k}`);
  assert.ok(g.countries.some((c) => Object.values(c.jobs).some((j) => j.military > 0)) && g.countries.some((c) => Object.values(c.capacityBuilds).some((b) => Object.keys(b).length > 0)));

  const o: Owners = new Map();
  let chains = 0;
  let [mostDebts, rows] = [0, 0];
  for (let n = 0; n < 60; n++) {
    const from = g.countries[Math.floor(g.countries.length * pick(n, 3, 5))];
    const list = [...from.landNeighbours, ...from.seaNeighbours];
    if (list.length === 0) continue;
    const loser = list[Math.floor(list.length * pick(n, 9, 6))].id;
    if (partsOf(o, loser).length > 1) chains++;
    for (const x of Object.values(g.loans)) if (x.status === 3 && (x.borrower === loser || x.lender === loser)) x.missed = (n + 1) % 3; // below 3: nobody is absorbed
    conquer(g, from.data.id, loser, o);
    const count = new Map<string, number>();
    for (const x of Object.values(g.loans)) if (x.status === 3) count.set(x.borrower, (count.get(x.borrower) ?? 0) + 1);
    mostDebts = Math.max(mostDebts, ...count.values());
    if (Object.values(g.loans).some((x) => x.missed > 0)) rows++;
  }
  assert.ok(mostDebts >= 2 && rows > 0, `${mostDebts} debts of one country`);
  assert.ok(chains >= 5, `${chains} conquerors conquered`);
});

test('years with a conquest: its last income is taxed once, captured money is no income, the region and the penalty count from the next year', () => {
  const game = busyGame();
  const g = game.state;
  const o: Owners = new Map();
  const own: { by: string; turn: number }[] = []; // every conquest
  const conquerors = ['france', 'brazil', 'india', 'france', 'brazil', 'india', 'france', '', '']; // '' = a neighbour takes one of them
  for (let turn = 1; turn <= 19; turn++) {
    const old = structuredClone({ countries: g.countries, relations: g.relations, conquered: g.conquered });
    let pair: [string, string] | null = null;
    const n = turn - 6;
    if (n >= 0 && n < conquerors.length) {
      const taken = ['france', 'brazil', 'india'].find((x) => !o.has(x)) as string;
      const winner = conquerors[n] === '' ? get(g, taken).landNeighbours[0].id : ownerOf(o, conquerors[n]);
      const loser = conquerors[n] === '' ? taken : get(g, winner).landNeighbours[0].id;
      pair = [winner, loser];
      for (const [k, w] of Object.entries(g.wars)) if ([w.attacker, w.defender].includes(winner) || [w.attacker, w.defender].includes(loser)) delete g.wars[k];
      g.wars[`${winner}|${loser}`] = { attacker: winner, defender: loser, sinceTurn: turn - 1, status: 1, front: 1, winner: 1, offer: 0, helper: '', helping: 0, supporter: '', supporting: 0, attacked: 0 };
    }
    // What the captured country and its new owner earned last year, from the state only.
    game.play();
    const log = g.calcLog.entries.filter((e) => e.turn === turn);
    // Late income: sales and fees of last turn on the accounts of all parts of a country, whoever they were then.
    const late = new Map<string, number>();
    for (const m of g.ledger.moves) {
      const [id, account] = m.to.split('.');
      if (m.turn !== turn - 1 || account !== 'money' || m.reason === 'conquest' || /tax|loan|tribute|instalment|interest|repay/i.test(m.reason)) continue;
      const who = o.get(id) ?? id;
      late.set(who, (late.get(who) ?? 0) + m.amount);
    }
    for (const e of log.filter((x) => x.rule === 'taxes')) {
      const c = old.countries.find((x) => x.data.id === e.subject) as CountryState;
      assert.equal(o.has(e.subject), false, `${e.subject} pays taxes after its end`);
      if (turn === 1) continue;
      assert.equal(e.result.tax, Math.floor((c.gdp - c.resourceSales) * c.taxRate));
      assert.equal(e.inputs.lateIncome, late.get(e.subject) ?? 0, `${e.subject} in turn ${turn}`);
    }
    // Happiness and relations, with last year's regions.
    const shareOf = (id: string): number => Object.values(old.conquered).filter((x) => x.by === id).reduce((k, x) => k + x.share, 0);
    for (const e of log.filter((x) => x.rule === 'happiness')) near(e.inputs.regions ?? 0, 40 * shareOf(e.subject), `${e.subject} regions in turn ${turn}`);
    const points = new Map(map140.map(({ id }) => [id, 5 * own.filter((x, i) => x.by === id && !o.has(id) && (turn - x.turn <= 10 || own.some((y, j) => i !== j && y.by === id && Math.abs(x.turn - y.turn) <= 10))).length]));
    const penalty = (id: string): number => points.get(id) as number;
    for (const e of log.filter((x) => x.rule === 'relation')) {
      const [a, b] = (e.note as string).split(' and ');
      assert.equal(e.inputs.conquest ?? e.result.conquest ?? 0, 0 - penalty(a) - penalty(b), `${e.note} in turn ${turn}`);
    }
    for (const x of new Set(own.map((y) => y.by))) if (!o.has(x)) {
      assert.equal(conquestPenalty(g, x, turn).points, penalty(x));
      const logged = new Set(log.filter((e) => e.rule === 'relation').flatMap((e) => { const two = (e.note as string).split(' and '); return two.includes(x) ? two : []; }));
      const missing = old.countries.map((c) => c.data.id).filter((id) => !logged.has(id));
      // Only a pair whose other points happen to make up for the penalty stays at 0 and is not logged.
      assert.ok(missing.length <= 3 && missing.every((id) => (g.relations[[x, id].sort().join('|')] ?? 0) === 0), `${x} is disliked by everybody but ${missing.join(', ')}`);
    }
    assert.ok(!log.some((e) => o.has(e.subject)), `turn ${turn}: ${log.find((e) => o.has(e.subject))?.rule}`);
    if (pair !== null) {
      const [winner, loser] = pair;
      own.push({ by: winner, turn });
      for (const x of partsOf(o, loser)) o.set(x, winner);
      const r = yearlyReport(g, turn, winner);
      assert.deepEqual(r.conquests.map((x) => x.country), [loser]);
      assert.deepEqual(r.wars.map((x) => [x.enemy, x.enemyLost, x.end.includes('is now part of')]), [[loser, 1, true]]);
      assert.deepEqual(r.regions.list.map((x) => x.id).sort(), partsOf(o, winner).filter((x) => x !== winner).sort());
      const text = reportText(r).join('\n');
      assert.match(text, new RegExp(`conquered ${loser}: `));
      assert.match(text, /conquest penalty: [-−]/);
    }
    checkMap(g, o);
    for (const m of map140) if (o.has(m.id)) assert.equal(heirOf(g, m.id), ownerOf(o, m.id));
    for (const c of g.countries.slice(0, 5)) assert.ok(reportText(yearlyReport(g, turn, c.data.id)).length > 0);
  }
  assert.ok([...o].some(([id, by]) => by !== g.conquered[id].conqueror), 'a conqueror was conquered');
});

test('the conquest penalty: 5 for 10 turns for each, for ever when two come within 10 turns; only own conquests by war', () => {
  const g = newGame(1);
  const add = (id: string, conqueror: string, turn: number, byWar = 1, by = conqueror): void => { g.conquered[id] = { by, conqueror, turn, byWar, share: 0.1 }; };
  const at = (turn: number): number[] => { const p = conquestPenalty(g, 'france', turn); return [p.points, p.permanent, p.left]; };
  add('belgium', 'france', 20);
  assert.deepEqual([20, 21, 30, 31, 90].map(at), [[0, 0, 0], [5, 0, 10], [5, 0, 1], [0, 0, 0], [0, 0, 0]]);
  add('spain', 'france', 31); // eleven years later: both pass
  assert.deepEqual([31, 32, 41, 42].map(at), [[0, 0, 0], [5, 0, 10], [5, 0, 1], [0, 0, 0]]);
  add('italy', 'france', 41); // ten years after Spain
  assert.deepEqual([41, 42, 90].map(at), [[5, 0, 1], [10, 10, 0], [10, 10, 0]]);
  add('portugal', 'france', 60); // alone
  assert.deepEqual([61, 70, 71].map(at), [[15, 10, 10], [15, 10, 1], [10, 10, 0]]);
  add('poland', 'france', 61, 0); // not by war
  add('chile', 'germany', 62, 1, 'france'); // came with Germany
  assert.deepEqual(at(63), [15, 10, 8]);
});

test('across the sea the nearest coast of all parts counts', () => {
  const g = newGame(1);
  const km = (a: string, b: string): number => coastBetween(g, a, b);
  const [a, b] = [km('spain', 'italy'), km('spain', 'algeria')];
  assert.ok(a > 0 && b > 0 && a !== b && km('spain', 'france') === 0);
  g.conquered.algeria = { by: 'italy', conqueror: 'italy', turn: 1, byWar: 1, share: 0.4 };
  assert.deepEqual([km('spain', 'italy'), km('italy', 'spain')], [Math.min(a, b), Math.min(a, b)]);
  g.conquered = { italy: { by: 'algeria', conqueror: 'algeria', turn: 1, byWar: 1, share: 0.6 } };
  assert.deepEqual([km('spain', 'algeria'), km('algeria', 'spain')], [Math.min(a, b), Math.min(a, b)]);
});

test('a war across the sea is fought from the nearest coast, and regions lower happiness every year', () => {
  for (const [owner, region] of [['italy', 'algeria'], ['algeria', 'italy']]) {
    const g = newGame(1);
    const km = Math.min(coastBetween(g, 'spain', 'italy'), coastBetween(g, 'spain', 'algeria'));
    g.conquered[region] = { by: owner, conqueror: owner, turn: 1, byWar: 1, share: 0.25 };
    g.turn = 12;
    g.wars[`spain|${owner}`] = { attacker: 'spain', defender: owner, sinceTurn: 11, status: 1, front: 0, winner: 0, offer: 0, helper: '', helping: 0, supporter: '', supporting: 0, attacked: 0 };
    const spain = get(g, 'spain');
    Object.assign(spain.forces, { ground: 500, carriers: 100, destroyers: 200 });
    spain.jobs.unskilled.military = 50_000;
    warOrderStage(g, (id) => (id === 'spain' ? { plan: 'fastAttack' } : null));
    battleStage(g);
    assert.equal(g.calcLog.entries.find((e) => e.rule === 'battle')?.inputs.coastKm, km);
  }
  const [calm, g] = [newGame(1), newGame(1)];
  g.conquered.chile = { by: 'peru', conqueror: 'peru', turn: 1, byWar: 1, share: 0.25 };
  happinessStage(calm); happinessStage(g);
  near(get(g, 'peru').happiness, get(calm, 'peru').happiness - 10, 'happiness with a region');
});

test('a conquest that leaves something behind, or makes another payment, is found', () => {
  const g = newGame(1);
  const c = get(g, 'chile');
  c.capital.industry = 100;
  g.turn = 12;
  g.wars['peru|chile'] = { attacker: 'peru', defender: 'chile', sinceTurn: 11, status: 1, front: 1, winner: 1, offer: 0, helper: '', helping: 0, supporter: '', supporting: 0, attacked: 0 };
  const before = calcSnapshot(g);
  conquestStage(g);
  assert.deepEqual(checkCalcLog(before, g), []);
  const e = g.calcLog.entries.at(-1) as (typeof g.calcLog.entries)[number];
  const at = e.changes.findIndex((x) => x.address === 'chile.capital.industry');
  (e.changes as unknown[]).splice(at, 1);
  assert.ok(checkCalcLog(before, g).some((x) => x.includes('left 100 at chile.capital.industry')));
});

test('mines that both ran at their limits do not pass the limit of the joined country', () => {
  const g = newGame(1);
  g.turn = 12;
  let above = 0;
  for (const c of g.countries) for (const n of c.landNeighbours) {
    if (above >= 3 || c.data.id > n.id) continue;
    const l = get(g, n.id);
    const h = { ...g, countries: structuredClone([c, l]), wars: {}, conquered: {}, calcLog: structuredClone(g.calcLog), ledger: structuredClone(g.ledger) } as GameState;
    const limits = (x: CountryState): number[] => resourceKeys.map((r) => yearlyLimit(x, r, g.settings));
    for (const x of h.countries) resourceKeys.forEach((r) => { x.extractionCapacity[r] = yearlyLimit(x, r, g.settings); });
    h.wars[`${c.data.id}|${n.id}`] = { attacker: c.data.id, defender: n.id, sinceTurn: 11, status: 1, front: 1, winner: 1, offer: 0, helper: '', helping: 0, supporter: '', supporting: 0, attacked: 0 };
    const sums = limits(h.countries[0]).map((x, i) => x + limits(h.countries[1])[i]);
    conquestStage(h);
    const now = limits(h.countries[0]);
    if (sums.some((x, i) => x > now[i])) above++;
    resourceKeys.forEach((r, i) => assert.equal(h.countries[0].extractionCapacity[r], Math.min(sums[i], now[i]), `${c.data.id} ${n.id} ${r}`));
  }
  assert.equal(above, 3, 'some limits are rounded apart');
});
