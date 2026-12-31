// 16 turns with random vassalages, fees, wars, questions, alliances and empty treasuries (Phase 12 step 10) against a model written here. The relation needed is
// 10 instead of 50 and wars may start on turn 3, so that enough happens. The model takes its numbers from the countries, not from the log.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculate, inflationReason, inflationRule } from '../src/game/calclog.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import type { GameState } from '../src/game/state.ts';
import type { VassalOrder } from '../src/game/vassals.ts';
import { forceKeys, type CountryState } from '../src/game/world-turn1.ts';
import { playedGame, testSeed, type TestOrders } from '../src/dev/planned-turn.ts';

const TURNS = 16;
const NEEDED = 10;
const MEN = { ground: 10, bombers: 3, drones: 3, airDefence: 3, destroyers: 3, battleships: 6, carriers: 6 };
const pick = (t: number, id: string, k: number): number => { let n = t * 7919 + k * 1299709; for (const x of id) n = (n * 31 + x.charCodeAt(0)) % 1_000_003; return ((n * 7331) % 10007) / 10007; };
const pair = (a: string, b: string): string => [a, b].sort().join('|');
interface Link { p: string; v: string; by: string; made: number; state: 'open' | 'on' | 'over'; ended: number }

test('16 turns with vassals follow a model written here', () => {
  const s = structuredClone(settings) as unknown as Record<string, any>;
  s.war.firstTurn = 3;
  s.vassals.startRelation = NEEDED;
  s.vassals.lowestRelation = NEEDED;
  s.alliances.startRelation = 15;
  s.alliances.endRelation = 5;
  for (const k of Object.keys(MEN)) assert.equal(s.forces.kinds?.[k]?.soldiers ?? s.forces[k]?.soldiers, (MEN as Record<string, number>)[k], `soldiers of ${k}`);
  const seen: Record<string, number> = {};
  const count = (k: string, when = true): void => { if (when) seen[k] = (seen[k] ?? 0) + 1; };
  let links: Link[] = [];
  const wars = new Map<string, { a: string; d: string; helper: string; beside: string }>();
  const at = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
  const near = (g: GameState, id: string): string[] => { const c = at(g, id); return [...c.landNeighbours, ...c.seaNeighbours].map((n) => n.id); };
  const on = (): Link[] => links.filter((l) => l.state === 'on');
  const boss = (id: string): string => on().find((l) => l.v === id)?.p ?? '';
  const fights = (g: GameState, id: string): boolean => Object.values(g.wars).some((w) => w.attacker === id || w.defender === id || (w.helping === 1 && w.helper === id) || (w.supporting === 1 && w.supporter === id));
  const resting = (g: GameState, l: Link): boolean => l.ended > 0 && g.turn - l.ended < 2;
  const strength = (c: CountryState): number => {
    const need = forceKeys.reduce((n, k) => n + c.forces[k] * MEN[k], 0);
    const men = c.jobs.unskilled.military + c.jobs.skilled.military + c.jobs.expert.military;
    return forceKeys.reduce((n, k) => n + (men < need ? Math.floor((c.forces[k] * men) / need) : c.forces[k]), 0);
  };
  const possible = (g: GameState, p: string, v: string): boolean =>
    boss(v) === '' && boss(p) === '' && !on().some((l) => l.p === v) && near(g, p).includes(v) && !fights(g, p) && !fights(g, v) && g.sanctions[`${p}|${v}`] === undefined && g.sanctions[`${v}|${p}`] === undefined
    && (g.relations[pair(p, v)] ?? 0) >= NEEDED && strength(at(g, p)) > strength(at(g, v));
  const militaryAllyOf = (g: GameState, id: string): string => Object.entries(g.alliances).find(([k, a]) => a.status === 2 && a.type === 'military' && k.split('|').includes(id))?.[0].split('|').find((x) => x !== id) ?? '';
  const forget = (g: GameState): void => { links = links.filter((l) => l.state === 'on' || l.state === 'open' || resting(g, l)); };
  const close = (g: GameState, l: Link): void => { if (resting(g, l)) l.state = 'over'; else links.splice(links.indexOf(l), 1); };
  const orders = new Map<string, VassalOrder>();
  const plans = new Map<string, string>();
  let allies = new Map<string, string>();
  let before = new Map<string, { money: number; income: number }>();
  let firstMove = 0;
  const same = (g: GameState, when: string): void => assert.deepEqual(Object.values(g.vassals).map((v) => `${v.protector} ${v.vassal} ${v.status}`).sort(), links.map((l) => `${l.p} ${l.v} ${{ open: 1, on: 2, over: 3 }[l.state]}`).sort(), `${when}, turn ${g.turn}`);

  const own: TestOrders = {
    repay: () => () => null, orders: () => () => null,
    afterPayments: (g) => {
      for (const l of on()) {
        const c = at(g, l.v);
        if (pick(g.turn, l.v, 1) > 0.15) continue;
        const lost = c.money - Math.floor(c.nationalIncome * 0.5 * pick(g.turn, l.v, 2));
        if (lost > 0) calculate(g, { rule: inflationRule, section: 'test', subject: l.v, inputs: {}, result: {}, moves: [{ from: `${l.v}.money`, to: 'outside.economy.money', amount: lost, reason: inflationReason }] });
      }
      firstMove = g.ledger.nextId;
      before = new Map(g.countries.map((c) => [c.data.id, { money: c.money, income: c.nationalIncome }]));
    },
    defence: (g) => {
      const moves = g.ledger.moves.filter((m) => m.id >= firstMove);
      const expected: string[] = [];
      for (const l of [...on()]) {
        const [was, tribute] = [before.get(l.v) as { money: number; income: number }, moves.filter((m) => m.reason === 'tribute')];
        const money = was.money + tribute.reduce((n, m) => n + (m.to === `${l.v}.money` ? m.amount : 0) - (m.from === `${l.v}.money` ? m.amount : 0), 0);
        const due = Math.floor(was.income / 4);
        count('fee paid', money >= due); count('fee not paid', money < due); count('tribute before the fee', tribute.some((m) => m.from === `${l.v}.money`));
        if (money >= due) { if (due > 0) expected.push(`${l.v}.money ${l.p}.money ${due}`); } else { l.ended = g.turn; l.state = 'over'; }
      }
      assert.deepEqual(moves.filter((m) => m.reason === 'vassal fee').map((m) => `${m.from} ${m.to} ${m.amount}`).sort(), expected.sort(), `fees of turn ${g.turn}`);
      same(g, 'after the fees');
      return (id) => (g.turn === 1 ? 0.05 + 0.2 * pick(1, id, 3) : null);
    },
    // Diplomacy money goes to one or two others now and then, so that the relation of some pairs would fall.
    diplomacy: (g) => (id) => (pick(g.turn, id, 19) < 0.3 ? { [near(g, id)[g.turn % near(g, id).length] ?? 'none']: 1 } : null),
    forces: (g) => () => (g.turn === 1 ? { ground: 70, bombers: 20, drones: 5, airDefence: 5 } : null),
    peace: (g) => (id) => { const w = Object.values(g.wars).find((x) => x.attacker === id); return w !== undefined && pick(g.turn, id, 4) < 0.5 ? { offer: [{ to: w.defender, tribute: pick(g.turn, id, 5) < 0.6 }] } : null; },
    questions: (g) => (id) => {
      const mine = on().filter((l) => l.p === id).map((l) => l.v);
      const target = near(g, id)[Math.floor(pick(g.turn, id, 6) * near(g, id).length)];
      return { ...(mine.length > 0 && target !== undefined && pick(g.turn, id, 7) < 0.6 && !Object.values(g.warQuestions).some((q) => q.asker === id && q.status === 2) ? { ask: target, vassal: mine[0] } : {}), answer: pick(g.turn, id, 8) < 0.7 };
    },
    declare: (g) => {
      plans.clear();
      allies = new Map(g.countries.map((c) => [c.data.id, militaryAllyOf(g, c.data.id)]));
      return (id) => {
        const yes = Object.values(g.warQuestions).find((q) => q.asker === id && q.status === 2 && q.answeredTurn < g.turn);
        // Mostly somebody's vassal, now and then the own protector or a former partner.
        const list = near(g, id).filter((x) => boss(x) !== '' || on().some((l) => l.p === x) || links.some((l) => pair(l.p, l.v) === pair(id, x)));
        const target = yes?.target ?? (pick(g.turn, id, 9) < 0.12 ? list[Math.floor(pick(g.turn, id, 10) * list.length)] : undefined);
        return target ?? null;
      };
    },
    afterDeclare: (g, results) => {
      for (const r of results) {
        const [a, d] = [r.countryId, r.target];
        const link = links.find((l) => pair(l.p, l.v) === pair(a, d) && (l.state === 'on' || resting(g, l)));
        const never = boss(a) !== '' || link !== undefined;
        count('a vassal may not attack', boss(a) !== ''); count('rest after the end', link?.state === 'over'); count('the protector may not attack', link?.p === a && link.state === 'on');
        if (never) { assert.notEqual(r.refusal, '', `${a} and ${d}, turn ${g.turn}`); continue; }
        if (r.refusal !== '') { assert.doesNotMatch(r.refusal, /vassal cannot|protects the other|one full turn/, `${a} and ${d}, turn ${g.turn}`); continue; }
        const w = g.wars[`${a}|${d}`];
        // An earlier attack of the same year can have ended the alliance (step 9, checked in wars-game.test.ts); a protector is always there.
        const friend = allies.get(d) as string;
        assert.equal(w.helper, boss(d) !== '' ? boss(d) : friend !== '' && militaryAllyOf(g, d) !== friend ? '' : friend, `who helps ${d} against ${a}, turn ${g.turn}`);
        if (boss(d) !== '') {
          count('a protector joins');
          count('its ally attacks its vassal', allies.get(a) === boss(d));
          assert.equal(g.alliances[pair(a, boss(d))]?.status === 2, false, 'no alliance with the attacker any more');
          assert.equal(g.peaces[`${a}|${boss(d)}`] ?? g.peaces[`${boss(d)}|${a}`], undefined);
        }
        if (w.supporter !== '' && boss(w.supporter) !== '') { assert.equal(boss(w.supporter), a); assert.equal(allies.get(a) === '' || w.supporter !== allies.get(a), true); count('a vassal attacks with its protector'); }
        wars.set(`${a}|${d}`, { a, d, helper: w.helper, beside: w.supporter });
      }
    },
    vassals: (g) => {
      orders.clear();
      forget(g);
      for (const c of g.countries) {
        const id = c.data.id;
        if (pick(g.turn, id, 11) > 0.75) continue; // no own orders
        const [mine, open] = [on().filter((l) => l.p === id || l.v === id), links.filter((l) => l.state === 'open' && l.by !== id && (l.p === id || l.v === id))];
        const other = (l: Link): string => (l.p === id ? l.v : l.p);
        const o: Required<VassalOrder> = { cancel: mine.filter((l) => pick(g.turn, id + other(l), 12) < 0.08).map(other), refuse: [], accept: [], propose: [] };
        for (const l of open) { const x = pick(g.turn, id + other(l), 13); if (x < 0.6) o.accept = [...o.accept, other(l)]; else if (x < 0.8) o.refuse = [...o.refuse, other(l)]; }
        if (pick(g.turn, id, 14) < 0.7) o.propose = near(g, id).filter((x) => pick(g.turn, id + x, 15) < 0.7).slice(0, 4).map((x) => ({ with: x, as: pick(g.turn, id + x, 16) < 0.5 ? 'protector' as const : 'vassal' as const }));
        orders.set(id, o);
      }
      return (id) => orders.get(id) ?? null;
    },
    afterVassals: (g) => {
      const begin = (l: Link): void => {
        Object.assign(l, { state: 'on', ended: 0 });
        count('begins');
        assert.equal(militaryAllyOf(g, l.v), '', `${l.v} keeps no Military alliance`);
        for (const x of links.filter((y) => y.state === 'open' && ([y.p, y.v].includes(l.v) || y.v === l.p))) { close(g, x); count('a proposal falls away'); }
      };
      const openTo = (id: string, w: string): Link | undefined => links.find((l) => l.state === 'open' && l.by === w && (l.p === id || l.v === id));
      const answer = (id: string, w: string, yes: boolean): void => {
        const l = openTo(id, w);
        if (l === undefined) { count('nothing to answer'); return; }
        if (!yes) { close(g, l); count('no'); } else if (possible(g, l.p, l.v)) { begin(l); count('yes'); } else count('yes, but not possible');
      };
      const all = g.countries.map((c) => c.data.id).filter((id) => orders.has(id));
      for (const id of all) {
        const o = orders.get(id) as Required<VassalOrder>;
        for (const w of o.cancel) { const l = on().find((x) => pair(x.p, x.v) === pair(id, w)); if (l !== undefined) { l.state = 'over'; l.ended = g.turn; count('ended by one side'); } }
        for (const w of o.refuse) answer(id, w, false);
      }
      for (const id of all) for (const w of (orders.get(id) as Required<VassalOrder>).accept) answer(id, w, true);
      for (const id of all) for (const { with: w, as } of (orders.get(id) as Required<VassalOrder>).propose) {
        const [p, v] = as === 'protector' ? [id, w] : [w, id];
        if (links.some((l) => l.state === 'open' && l.by === id && pair(l.p, l.v) === pair(id, w)) || !possible(g, p, v)) { count('proposal refused'); continue; }
        const theirs = openTo(id, w);
        if (theirs?.p === p) { begin(theirs); count('both wanted it'); continue; }
        const old = links.find((l) => l.p === p && l.v === v);
        if (old === undefined) links.push({ p, v, by: id, made: g.turn, state: 'open', ended: 0 }); else Object.assign(old, { by: id, made: g.turn, state: 'open' });
        count('proposal'); count('proposal after the end of another', old !== undefined);
      }
      for (const l of links.filter((x) => x.state === 'open').sort((x, y) => (g.relations[pair(y.p, y.v)] ?? 0) - (g.relations[pair(x.p, x.v)] ?? 0) || (`${x.p}|${x.v}` < `${y.p}|${y.v}` ? -1 : 1))) {
        if (l.state !== 'open' || !links.includes(l)) continue;
        const asked = l.by === l.p ? l.v : l.p;
        if (orders.has(asked)) { if (l.made < g.turn) { close(g, l); count('nobody answered'); } continue; }
        const afraid = near(g, l.v).some((n) => n !== l.p && at(g, n).gdp >= 2 * at(g, l.v).gdp);
        if (possible(g, l.p, l.v) && (asked === l.p || afraid)) { begin(l); count(asked === l.p ? 'yes without orders, protector' : 'yes without orders, vassal'); } else { close(g, l); count('no without orders'); }
      }
      forget(g);
      same(g, 'after the answers');
    },
    alliances: (g) => (id) => (pick(g.turn, id, 17) < 0.5 ? { propose: near(g, id).map((x) => ({ with: x, type: pick(g.turn, id + x, 18) < 0.7 ? 'military' as const : 'trade' as const })) } : null),
  };

  const game = playedGame(testSeed, true, 2, own, { settings: s as unknown as Settings });
  const g = game.state;
  for (let turn = 1; turn <= TURNS; turn++) {
    const relations = { ...g.relations };
    // From turn 8 on one vassal and one protector a year are nearly taken, so that both kinds are conquered.
    if (turn >= 8) for (const w of [Object.values(g.wars).find((x) => boss(x.defender) !== ''), Object.values(g.wars).find((x) => on().some((l) => l.p === x.defender))]) if (w !== undefined) w.front = 1;
    game.play();
    // Conquered countries are gone, with everything that tied them to others.
    const here = new Set(g.countries.map((c) => c.data.id));
    for (const l of links) if (!here.has(l.p) || !here.has(l.v)) count(!here.has(l.p) && here.has(l.v) ? 'a protector is conquered' : 'a vassal is conquered', l.state === 'on');
    links = links.filter((l) => here.has(l.p) && here.has(l.v));
    assert.deepEqual(Object.values(g.vassals).map((v) => `${v.protector} ${v.vassal} ${v.status}`).sort(), links.map((l) => `${l.p} ${l.v} ${{ open: 1, on: 2, over: 3 }[l.state]}`).sort(), `at the end of turn ${turn}`);
    for (const l of on()) {
      const r = g.relations[pair(l.p, l.v)] ?? 0;
      assert.ok(r >= NEEDED, `${l.p} and ${l.v}: ${r}, turn ${turn}`);
      count('the relation is held', r === NEEDED && (relations[pair(l.p, l.v)] ?? 0) >= NEEDED);
      assert.equal(militaryAllyOf(g, l.v), '', `${l.v} is a vassal`);
    }
    for (const w of Object.values(g.wars)) { const m = wars.get(`${w.attacker}|${w.defender}`); if (m !== undefined && w.helping === 1) { assert.equal(w.helper, m.helper); count('it still helps after the end', boss(w.defender) !== w.helper && m.helper !== '' && links.some((l) => l.p === w.helper && l.v === w.defender)); } }
  }
  for (const k of ['fee paid', 'fee not paid', 'tribute before the fee', 'a vassal may not attack', 'rest after the end', 'the protector may not attack', 'a protector joins', 'its ally attacks its vassal', 'a vassal attacks with its protector', 'begins', 'a proposal falls away', 'no', 'yes', 'yes, but not possible',
    'ended by one side', 'proposal refused', 'both wanted it', 'proposal after the end of another', 'nobody answered', 'yes without orders, protector', 'yes without orders, vassal', 'no without orders', 'the relation is held', 'a protector is conquered', 'a vassal is conquered', 'it still helps after the end']) assert.ok((seen[k] ?? 0) > 0, `${k} never happened: ${JSON.stringify(seen)}`);
});
