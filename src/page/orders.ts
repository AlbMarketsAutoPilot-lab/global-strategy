// The orders of the person at the test page for the next turn (Phase 12 step 5). They wait here until "Next turn"; the game checks
// them again and says why it refuses one.
import type { PlayerOrders } from '../dev/player.ts';
import type { ForceOrder } from '../game/forces.ts';
import type { WarPlan } from '../game/war-terms.ts';
import type { FrontOrder, WarOrder } from '../game/wars.ts';
import type { ForceKey } from '../game/world-turn1.ts';
import { askAttack, askBombs } from './bomb-warning.ts';
import type { PlayerView } from './messages.ts';
import { ministry } from './ministry.ts';
import { heading, percent, plain, short, table, words } from './text.ts';

type NameOf = (id: string) => string;

let waiting: PlayerOrders = {};
/** Draws the page again after an order. */
let redraw = (): void => {};
export const orders = (): PlayerOrders => waiting;
export const clearOrders = (): void => { waiting = {}; };
/** Chooses a border policy (null = the one of now) and draws the page again. */
export const orderBorders = (order: 'open' | 'closed' | null): void => { if (order === null) delete waiting.borders; else waiting.borders = order; redraw(); };

const highestDefence = 50;

// ---- Small parts ----

export function button(text: string, chosen: boolean, problem: string, press: () => void): HTMLElement[] {
  const b = document.createElement('button');
  b.textContent = chosen ? `✓ ${text}` : text;
  b.setAttribute('aria-pressed', String(chosen));
  b.disabled = problem !== '';
  b.onclick = () => { press(); redraw(); };
  if (problem === '') return [b];
  const why = document.createElement('small');
  why.textContent = problem[0].toUpperCase() + problem.slice(1);
  return [b, why];
}
export function group(...parts: HTMLElement[]): HTMLElement {
  const d = document.createElement('div');
  d.className = 'do';
  d.append(...parts);
  return d;
}
export function hint(text: string, bad = false): HTMLElement {
  const p = document.createElement('div');
  p.className = bad ? 'hint bad' : 'hint';
  p.textContent = text;
  return p;
}
function field(text: string, input: HTMLElement): HTMLElement {
  const l = document.createElement('label');
  l.className = 'field';
  l.append(text, input);
  return l;
}
function numberInput(value: number, highest: number, typed: (n: number) => void): HTMLInputElement {
  const i = document.createElement('input');
  Object.assign(i, { type: 'number', min: '0', max: String(highest), step: '1', inputMode: 'numeric', value: String(Math.round(value * 10) / 10) });
  i.oninput = () => {
    const n = Number(i.value);
    if (i.value !== '' && Number.isFinite(n)) typed(Math.min(highest, Math.max(0, n)));
    drawList();
  };
  return i;
}
function tick(on: boolean, problem: string, change: (on: boolean) => void): HTMLInputElement {
  const i = document.createElement('input');
  i.type = 'checkbox';
  i.checked = on;
  i.disabled = problem !== '';
  i.onchange = () => { change(i.checked); redraw(); };
  return i;
}
/** Sets an order, or takes it back when it is already there. */
function toggle<K extends keyof PlayerOrders>(what: K, order: PlayerOrders[K], chosen: boolean): void {
  if (chosen) delete waiting[what];
  else waiting[what] = order;
}

// ---- The list of waiting orders ----

let shown: PlayerView | null = null;
let nameOf: NameOf = (id) => id;

type Front = PlayerView['wars'][number];
/** The own wars, without those in which we only help: only their two countries make peace. */
const ownWars = (p: PlayerView | null): Front[] => (p?.wars ?? []).filter((w) => w.helps === '');
/** The numbers of an order by enemy; it is always written with names. */
const byEnemy = (what: WarOrder['bombs']): Record<string, number> => (typeof what === 'object' ? { ...what } : {});

/** What the played country offers, by where the front is. */
const offerText = (p: PlayerView, w: Front | undefined, tribute: boolean): string => (w?.abroad === p.id
  ? `Propose withdrawal: ${tribute ? 'they pay tribute' : 'without conditions'}` : `Propose to end the war: ${tribute ? 'I pay tribute' : 'without conditions'}`);
const planText = (): string => {
  const w = waiting.war;
  if (!w) return '';
  const list = (what: WarOrder['bombs'], text: string): string => Object.entries(byEnemy(what)).filter(([, n]) => n > 0).map(([id, n]) => `, ${n} ${text} ${nameOf(id)}`).join('');
  const other = Object.entries(w.fronts ?? {}).flatMap(([key, o]) => (o.plan === undefined ? [] : [`, against ${nameOf(key)}: ${words(o.plan).toLowerCase()}`])).join('');
  return `${words(w.plan)}${other}${w.missiles ? ', with missiles' : ''}${list(w.spaceAttack, 'satellites attack those of')}${list(w.bombs, 'atomic bombs on')}`;
};
function drawList(): void {
  const box = document.getElementById('orders') as HTMLElement;
  box.hidden = shown === null;
  if (shown === null) return;
  const lines: [keyof PlayerOrders, string][] = [];
  if (waiting.questions?.ask) lines.push(['questions', `Ask ${waiting.questions.vassal ? nameOf(waiting.questions.vassal) : 'our ally'} to attack ${nameOf(waiting.questions.ask)} with us`]);
  if (waiting.questions?.answer !== undefined) lines.push(['questions', `Answer ${waiting.questions.answer ? 'yes' : 'no'} to our ally`]);
  if (waiting.declare) lines.push(['declare', `Declare war on ${nameOf(waiting.declare)}`]);
  if (waiting.war) lines.push(['war', `War plan: ${planText()}`]);
  const { offer = [], accept = [], refuse = [] } = waiting.peace ?? {};
  const [p, several] = [shown, ownWars(shown).length > 1];
  const peace = [...offer.map((x) => `${offerText(p, ownWars(p).find((w) => w.enemy === x.to), x.tribute)}${several ? ` (${nameOf(x.to)})` : ''}`), ...accept.map((id) => `Yes to the peace${several ? ` with ${nameOf(id)}` : ''}`), ...refuse.map((id) => `No to the peace${several ? ` with ${nameOf(id)}` : ''}`)];
  if (peace.length > 0) lines.push(['peace', peace.join('; ')]);
  if (waiting.alliances) lines.push(['alliances', waiting.alliances.propose ? `Propose a Military alliance to ${nameOf(waiting.alliances.propose[0].with)}` : `End the Military alliance with ${nameOf(waiting.alliances.cancel?.[0] ?? '')}`]);
  if (waiting.vassals) {
    const { propose = [], accept = [], refuse = [], cancel = [] } = waiting.vassals;
    lines.push(['vassals', [...propose.map((x) => (x.as === 'protector' ? `Offer protection to ${nameOf(x.with)}` : `Ask ${nameOf(x.with)} for protection`)), ...accept.map((x) => `Yes to the protection: ${nameOf(x)}`), ...refuse.map((x) => `No to the protection: ${nameOf(x)}`), ...cancel.map((x) => `End the protection: ${nameOf(x)}`)].join('; ')]);
  }
  if (waiting.defence !== undefined) lines.push(['defence', `Defence: ${percent(waiting.defence)} of the money`]);
  if (waiting.satellites !== undefined) lines.push(['satellites', `Military satellites: ${waiting.satellites}`]);
  if (waiting.civilSatellites !== undefined) lines.push(['civilSatellites', `Civil satellites: ${waiting.civilSatellites}`]);
  if (waiting.atomicBombs !== undefined) lines.push(['atomicBombs', `Atomic bombs: ${waiting.atomicBombs}`]);
  if (waiting.retaliation !== undefined) lines.push(['retaliation', `Answer a strike with up to ${waiting.retaliation} atomic bombs`]);
  if (waiting.atomicResearch !== undefined) lines.push(['atomicResearch', waiting.atomicResearch ? 'Research towards atomic bombs' : 'No special research for atomic bombs']);
  for (const [k, what] of [['sharing', 'Satellite view'], ['civilSharing', 'Civil satellites']] as const) {
    const { cancel = [], offer = [] } = waiting[k] ?? {};
    if (cancel.length + offer.length > 0) lines.push([k, `${what}: ${[...offer.map((x) => `${x.price > 0 ? `offer to ${nameOf(x.to)} for ${short(x.price)} a year` : `free for ${nameOf(x.to)}`}`), ...cancel.map((id) => `stop for ${nameOf(id)}`)].join(', ')}`]);
  }
  if (waiting.spaceResearch !== undefined) lines.push(['spaceResearch', waiting.spaceResearch ? 'Research towards military satellites' : 'No special research for military satellites']);
  if (waiting.civilResearch !== undefined) lines.push(['civilResearch', waiting.civilResearch ? 'Research towards civil satellites' : 'No special research for civil satellites']);
  if (waiting.borders) lines.push(['borders', waiting.borders === 'open' ? 'Open the doors to immigrants' : 'Close the doors to immigrants']);
  if (waiting.forces) lines.push(['forces', 'New split of the defence money']);
  if (waiting.spying) {
    const targets = Object.keys(waiting.spying).filter((k) => k !== 'counterSpying');
    lines.push(['spying', targets.length > 0 ? `Spy on ${targets.map(nameOf).join(', ')}` : 'Stop spying']);
  }
  const list = document.createElement('ul');
  for (const [what, text] of lines) {
    const li = document.createElement('li');
    const x = document.createElement('button');
    x.textContent = '✕';
    x.setAttribute('aria-label', `Take back: ${text}`);
    x.onclick = () => { delete waiting[what]; redraw(); };
    li.append(text, x);
    list.append(li);
  }
  box.replaceChildren(...answerButtons(shown), heading('Orders for the next turn'), lines.length > 0 ? list : hint('None yet.'));
}
export function drawOrders(p: PlayerView | null, names: NameOf, again?: () => void): void {
  shown = p;
  nameOf = names;
  if (again) redraw = again;
  drawList();
}

// ---- The played country ----

/** The proposals that wait for the played country's yes or no. */
const questions = (p: PlayerView | null): Front[] => ownWars(p).filter((w) => w.offer !== null && w.offer.to === p?.id);
const said = (w: Front): 'accept' | 'refuse' | null => (waiting.peace?.accept?.includes(w.enemy) ? 'accept' : waiting.peace?.refuse?.includes(w.enemy) ? 'refuse' : null);
/** Whether the turn can end: every proposal of peace must be answered first. */
export const answered = (p: PlayerView | null): boolean => questions(p).every((w) => said(w) !== null);

/** Takes what was said about peace with this enemy out of the order, and adds something new. */
function sayPeace(enemy: string, add: { offer?: boolean; accept?: true; refuse?: true }): void {
  const { offer = [], accept = [], refuse = [] } = waiting.peace ?? {};
  const next = {
    offer: [...offer.filter((x) => x.to !== enemy), ...(add.offer === undefined ? [] : [{ to: enemy, tribute: add.offer }])],
    accept: [...accept.filter((x) => x !== enemy), ...(add.accept ? [enemy] : [])], refuse: [...refuse.filter((x) => x !== enemy), ...(add.refuse ? [enemy] : [])],
  };
  const used = Object.fromEntries(Object.entries(next).filter(([, list]) => list.length > 0));
  if (Object.keys(used).length > 0) waiting.peace = used; else delete waiting.peace;
}

function answerButtons(p: PlayerView): HTMLElement[] {
  return questions(p).flatMap((w) => {
    const { by, payer } = w.offer as NonNullable<Front['offer']>;
    const box = group(...button('Yes', said(w) === 'accept', '', () => sayPeace(by, { accept: true })), ...button('No', said(w) === 'refuse', '', () => sayPeace(by, { refuse: true })));
    box.classList.add('answer');
    return [hint(`${nameOf(by)} proposes peace: ${payer === null ? 'without conditions' : payer === p.id ? 'you pay tribute' : 'it pays you tribute'}. Do you agree?`), box];
  });
}

function peaceButtons(p: PlayerView, w: Front): HTMLElement[] {
  const { enemy, offer } = w;
  // After a no the own proposal can go with it; before the answer there is nothing to propose.
  const asked = questions(p).includes(w);
  if (asked && said(w) !== 'refuse') return [];
  const out = offer?.by === p.id ? [hint(`${nameOf(enemy)} answers your proposal next turn.`)] : [];
  for (const tribute of [false, true]) {
    const chosen = waiting.peace?.offer?.find((x) => x.to === enemy)?.tribute === tribute;
    out.push(...button(offerText(p, w, tribute), chosen, '', () => sayPeace(enemy, { ...(asked ? { refuse: true as const } : {}), ...(chosen ? {} : { offer: tribute }) })));
  }
  return out;
}

/** How many bombs fall: the first bombs of an order wait for the yes of the person (bomb-warning.ts), and only when the whole number is typed. */
function bombInput(p: PlayerView, enemy: string, order: (bombs: number) => void): HTMLInputElement {
  const now = byEnemy(waiting.war?.bombs)[enemy] ?? 0;
  const i = numberInput(now, p.atomic.now, () => {});
  i.onchange = () => {
    const n = Math.round(Math.min(p.atomic.now, Math.max(0, Number(i.value) || 0)));
    const partners = p.wars.flatMap((w) => { const side = [w.enemy, w.declared ? w.helper : w.supporter].filter((x) => x !== ''); return side.includes(enemy) ? side.filter((x) => x !== enemy) : []; });
    const helpers = p.wars.filter((w) => !w.declared && w.helper !== '').map((w) => w.helper);
    if (n > 0 && now === 0) askBombs({ ...p.atomic, survival: p.atomic.survivalOn.includes(enemy) }, nameOf(enemy), () => order(n), redraw, { partners: partners.map(nameOf), helpers: helpers.map(nameOf) });
    else { order(n); redraw(); }
  };
  return i;
}

const arms: [string, ForceKey[]][] = [['Land', ['ground', 'airDefence']], ['Air', ['bombers', 'drones']], ['Sea', ['destroyers', 'battleships', 'carriers']]];
/** A choice of a share in quarters. */
function shareChoice(value: number, texts: [string, string], on: boolean, press: (share: number) => void): HTMLSelectElement {
  const s = document.createElement('select');
  for (const n of [100, 75, 50, 25, 0]) s.append(new Option(n === 0 ? texts[0] : n === 100 ? `all ${texts[1]}` : `${n}% ${texts[1]}`, String(n)));
  s.value = String(Math.round(value * 100));
  s.disabled = !on;
  s.onchange = () => { press(Number(s.value) / 100); redraw(); };
  return s;
}

function warPlan(p: PlayerView): HTMLElement[] {
  if (p.wars.length === 0) return [];
  const own = ownWars(p);
  const attack = { ...p.attackShares, ...waiting.war?.attack };
  // Last year's choice of who attacks stays until it is changed; without a plan there is no order, and then everything can attack.
  const set = (part: Partial<WarOrder>): void => { waiting.war = { plan: 'strongDefence', attack, ...waiting.war, ...part }; };
  const at = (key: string, part: FrontOrder): void => set({ fronts: { ...waiting.war?.fronts, [key]: { ...waiting.war?.fronts?.[key], ...part } } });
  const against = (what: 'bombs' | 'spaceAttack', enemy: string, n: number): void => set({ [what]: { ...byEnemy(waiting.war?.[what]), [enemy]: n } });
  const shares = own.length === 0 ? [] : arms.filter(([arm]) => arm !== 'Sea' || own.some((w) => w.bySea)).map(([arm, kinds]) => field(`${arm} forces`,
    shareChoice(waiting.war ? attack[kinds[0]] : 1, ['all stay home', 'attack'], waiting.war !== undefined, (n) => set({ attack: { ...attack, ...Object.fromEntries(kinds.map((k) => [k, n])) } }))));
  const needs = p.attackNeeds;
  const plans = (value: string, none: string, press: (plan: string) => void): HTMLSelectElement => {
    const choice = document.createElement('select');
    choice.append(new Option(none, ''));
    for (const [plan, problem] of Object.entries(p.plans)) {
      const o = new Option(words(plan), plan);
      o.disabled = problem !== '';
      choice.append(o);
    }
    choice.value = value;
    choice.onchange = () => { press(choice.value); redraw(); };
    return choice;
  };
  const choice = plans(waiting.war?.plan ?? '', own.length === 0 ? 'no order (our troops only defend)' : 'no order (strong defence)', (plan) => { if (plan === '') delete waiting.war; else set({ plan: plan as WarPlan }); });
  const where = (w: Front): string => (w.abroad === p.id ? 'We stand on foreign land: only those who attack fight there. If all stay home, the army goes back to the border.' : w.abroad === null ? 'With a strong defence nobody attacks. Attackers fight alone; on our own land everybody fights.' : 'The enemy stands on our land: everybody fights, and pushes it back to the border at most.');
  // With several fronts, or as a helper, every front has its own lines.
  const several = p.wars.length > 1;
  const fronts = !several && own.length === 1 ? [hint(where(own[0]))] : p.wars.flatMap((w): HTMLElement[] => {
    const o = waiting.war?.fronts?.[w.key];
    const army = numberInput((o?.army ?? w.army) * 100, 100, (n) => at(w.key, { army: n / 100 }));
    const here = field(`Share of our army there, %${o?.army === undefined ? ' (the game splits it by their armies)' : ''}`, army);
    if (w.helps === '') return [heading(`Front against ${nameOf(w.enemy)}`), here, field('Another plan there', plans(o?.plan ?? '', 'the same plan', (plan) => at(w.key, { plan: plan === '' ? undefined : plan as WarPlan }))), hint(where(w))];
    if (w.declared) return [heading(`We attack ${nameOf(w.enemy)} with ${nameOf(w.helps)}`), here,
      hint(`${nameOf(w.helps)} chooses the plan and what attacks, and makes the peace. We fight to the end of the war, and win or lose with it.${own.length === 0 ? ` We must send at least ${percent(p.leastHelp)} of our forces.` : ''}`)];
    return [heading(`We help ${nameOf(w.helps)} against ${nameOf(w.enemy)}`), here,
      field('Cross the border with them', shareChoice(o?.attack?.ground ?? 0, ['nobody', 'cross'], true, (n) => at(w.key, { attack: Object.fromEntries(arms.flatMap(([, kinds]) => kinds).map((k) => [k, n])) }))),
      hint(`${nameOf(w.helps)} chooses the plan and makes the peace. Our land is not in danger in this war.${own.length === 0 ? ` We must send at least ${percent(p.leastHelp)} of our forces.` : ''}`)];
  });
  const problems = [p.plans.bombing, p.missiles].filter((x) => x !== '').map((x) => hint(x[0].toUpperCase() + x.slice(1)));
  const a = p.atomic;
  const names = p.wars.map((w) => nameOf(w.enemy)).filter((x, i, all) => all.indexOf(x) === i).join(' and ');
  const price = `Using them first costs ${a.penalty.relation} points in the relation target with everybody for ${a.penalty.relationTurns} years, ${a.penalty.happiness} happiness for ${a.penalty.happinessTurns} years, all trade for ${a.penalty.sanctionTurns} years, foreign uranium for ever, all our alliances and the Diplomacy and Culture victories. An answer to a strike costs nothing.`;
  return [heading(`War plan against ${names}`), field('Plan for next year', choice), ...shares, ...fronts,
    ...(needs ? [hint(`If all attack, next year needs ${short(needs.food)} more food and ${short(needs.oil)} oil; ${short(needs.oilInStock)} oil is in stock. The defence department buys oil a year ahead.`)] : []),
    field('Missiles for the bombers', tick(waiting.war?.missiles === true, p.missiles, (missiles) => set({ missiles }))), ...problems,
    ...(p.satellites.now > 0 ? p.enemies.map((x) => field(`Satellites that attack those of ${nameOf(x)}, of ${p.satellites.now} (each is used up)`, numberInput(byEnemy(waiting.war?.spaceAttack)[x] ?? 0, p.satellites.now, (n) => against('spaceAttack', x, Math.round(n))))) : []),
    ...(a.now > 0 ? [...p.enemies.map((x) => field(`Atomic bombs on ${nameOf(x)}, of ${a.now} (each needs a bomber)`, bombInput(p, x, (n) => against('bombs', x, n)))),
      hint(a.survival ? `Only our capital is left: this year we can use them on ${a.survivalOn.map(nameOf).join(' and ')} without any penalty.` : price)] : [])];
}

function atomicBombs(p: PlayerView): HTMLElement[] {
  const a = p.atomic;
  const goal = numberInput(waiting.atomicBombs ?? a.goal, 99, (n) => { waiting.atomicBombs = Math.round(n); });
  goal.disabled = a.problem !== '' && a.goal === 0;
  const on = waiting.atomicResearch ?? a.researching;
  return [heading(`Atomic bombs (${a.now} now)`), field('How many we want', goal), field('How many answer a strike in the same year', numberInput(waiting.retaliation ?? a.retaliation, 99, (n) => { waiting.retaliation = Math.round(n); })),
    ...(a.problem === '' ? [] : [hint(`${a.problem}.`.replace('atomic', 'Atomic')), field('Research towards atomic bombs', tick(on, '', (is) => { if (is === a.researching) delete waiting.atomicResearch; else waiting.atomicResearch = is; }))]),
    hint(`${short(a.price)} each, paid from the defence money in one year, and ${short(a.upkeep)} upkeep a year. The uranium is bought a year ahead. A bomb built this year can be used from next year on.`)];
}

function satellites(p: PlayerView): HTMLElement[] {
  const s = p.satellites;
  const goal = numberInput(waiting.satellites ?? s.goal, 99, (n) => { waiting.satellites = Math.round(n); });
  goal.disabled = s.problem !== '' && s.goal === 0;
  const on = waiting.spaceResearch ?? s.researching;
  return [heading(`Military satellites (${s.now} now)`), field('How many we want', goal),
    ...(s.problem === '' ? [] : [hint(`${s.problem}.`.replace('satellites', 'Satellites')), field('Research towards military satellites', tick(on, '', (is) => { if (is === s.researching) delete waiting.spaceResearch; else waiting.spaceResearch = is; }))]),
    hint(`${short(s.price)} each, paid from the defence money in one year, and ${short(s.upkeep)} upkeep a year. The materials are bought a year ahead. They see forces: 1 of neighbours, rounded; 2 exact; 3 of the whole world, rounded; 5 exact. Each adds 2% strength in a war, at most 10%.`)];
}

function civilSatellites(p: PlayerView): HTMLElement[] {
  const s = p.civil;
  const goal = numberInput(waiting.civilSatellites ?? s.goal, 99, (n) => { waiting.civilSatellites = Math.round(n); });
  goal.disabled = s.problem !== '' && s.goal === 0;
  const on = waiting.civilResearch ?? s.researching;
  const n = s.helping;
  const list = (all: PlayerView['civil']['shares'], word: string): [string, string][] => all.map((x) => [`${word} ${nameOf(x.with)}`, `${priceText(x.price)}${x.open ? ', offered' : ''}`]);
  const rows = [...list(s.shares, 'For'), ...list(s.from, 'From')];
  return [heading(`Civil satellites (${s.now} now, ${n} help this year)`), field('How many we want', goal),
    ...(s.problem === '' ? [] : [hint(`${s.problem}.`), field('Research towards civil satellites', tick(on, '', (is) => { if (is === s.researching) delete waiting.civilResearch; else waiting.civilResearch = is; }))]),
    ...(n > 0 ? [table([['Food per hectare', `+${percent(n * s.food)}`], ['Services, trade, finance', `+${percent(n * s.output)}`], ['Transport cost per km, about', `−${percent(1 - 1 / (1 + n * s.transport))}`]])] : []), ...(rows.length > 0 ? [table(rows)] : []),
    hint(`${short(s.price)} each, paid from the economy money in one year, and ${short(s.upkeep)} upkeep a year. The materials are bought a year ahead. Each adds ${percent(s.food)} food per hectare, ${percent(s.output)} services, trade and finance, and lowers transport cost, from the next year on; at most ${s.mostCounted} count. Each can also serve one other country: click it on the map to share or sell.`)];
}

const priceText = (price: number): string => (price > 0 ? `${short(price)} a year` : 'free');

/** Who gets what our satellites see. */
function shared(p: PlayerView): HTMLElement[] {
  const { now, shares } = p.satellites;
  if (now + shares.length === 0) return [];
  return [heading(`Who sees what our satellites see (${shares.length} of ${now})`), ...(shares.length > 0 ? [table(shares.map((x): [string, string] => [nameOf(x.with), `${priceText(x.price)}${x.open ? ', offered' : ''}`]))] : []),
    hint('Click a country to share for free, which improves relations, or to sell. Each satellite serves one country; it never sees our own forces.')];
}

/** The prices typed last, in millions. */
const prices = { sharing: 100, civilSharing: 100 };

/** Sharing what military satellites see, or the help of a civil one, with this country, or ending it. */
function shareButtons(p: PlayerView, target: string, kind: 'sharing' | 'civilSharing'): HTMLElement[] {
  const { now, shares, highestPrice } = kind === 'sharing' ? p.satellites : p.civil;
  const there = shares.find((x) => x.with === target);
  if (p.enemies.includes(target) || (now === 0 && !there)) return [];
  const { cancel = [], offer = [] } = waiting[kind] ?? {};
  const set = (next: { cancel: readonly string[]; offer: readonly { to: string; price: number }[] }): void => { if (next.cancel.length + next.offer.length > 0) waiting[kind] = next; else delete waiting[kind]; };
  const others = offer.filter((x) => x.to !== target);
  const parts = [heading(kind === 'sharing' ? 'What our satellites see' : 'Help of one of our civil satellites')];
  if (there) {
    const stops = cancel.includes(target);
    parts.push(hint(there.open ? `Offered: ${priceText(there.price)}. It answers next turn.` : `${nameOf(target)} gets it: ${priceText(there.price)}.`),
      ...button(there.open ? 'Take back the offer' : 'Stop sharing', stops, '', () => set({ cancel: stops ? cancel.filter((x) => x !== target) : [...cancel, target], offer })));
    return parts;
  }
  const asked = offer.find((x) => x.to === target);
  const full = asked === undefined && shares.length - cancel.length + offer.length >= now ? 'every satellite already serves another country' : '';
  const offerFor = (n: number): void => { const same = asked !== undefined && (asked.price > 0) === (n > 0); set({ cancel, offer: same ? others : [...others, { to: target, price: n }] }); };
  const input = numberInput(prices[kind], highestPrice / 1e6, (n) => { // typing changes an offer that already waits
    prices[kind] = Math.max(1, Math.round(n));
    if ((waiting[kind]?.offer?.find((x) => x.to === target)?.price ?? 0) > 0) set({ cancel, offer: [...others, { to: target, price: prices[kind] * 1e6 }] });
  });
  parts.push(...button('Share for free', asked?.price === 0, full, () => offerFor(0)), field(`Price, million a year (at most ${plain(highestPrice / 1e6)})`, input), button('Offer for this price', asked !== undefined && asked.price > 0, full, () => offerFor(prices[kind] * 1e6))[0]); // the reason is above
  return parts;
}

function lastYear(p: PlayerView): HTMLElement[] {
  const out = p.refused.map((why) => hint(`Refused: ${why}`, true));
  const y = p.year;
  if (y === null) return out;
  const some = (n: Record<string, number>): string => Object.entries(n).filter(([, v]) => v > 0).map(([k, v]) => `${words(k).toLowerCase()} ${plain(v)}`).join(', ') || 'nothing';
  const rows: [string, string][] = [];
  if (y.army.paid > 0) rows.push(['New forces', some(y.army.built)]);
  if (y.army.shortOf !== '') rows.push(['Short of', y.army.shortOf]);
  const o = y.satellites;
  if (o.built > 0) rows.push(['New satellites', plain(o.built)]);
  if (o.shortOf !== '') rows.push(['Satellites: short of', o.shortOf.split(', ').map((k) => words(k).toLowerCase()).join(', ')]);
  if (o.unpaid > 0) rows.push(['Satellites lost, upkeep not paid', plain(o.unpaid)]);
  if (o.used > 0) rows.push(['Satellites used up in the attack', plain(o.used)]);
  if (o.lost > 0) rows.push(['Satellites lost to the enemy', plain(o.lost)]);
  if (o.destroyed > 0) rows.push(['Enemy satellites destroyed', plain(o.destroyed)]);
  if (o.sold > 0) rows.push(['Satellite images sold for', short(o.sold)]);
  for (const x of o.ended) if (x.gives) rows.push([`Satellite view for ${nameOf(x.with)}`, x.why]);
  const a = y.atomicBombs;
  if (a.built > 0) rows.push(['New atomic bombs', plain(a.built)]);
  if (a.shortOf !== '') rows.push(['Atomic bombs: short of', a.shortOf.split(', ').map((k) => words(k).toLowerCase()).join(', ')]);
  if (a.unpaid > 0) rows.push(['Atomic bombs lost, upkeep not paid', plain(a.unpaid)]);
  for (const x of a.strikes) rows.push([`Our atomic bombs on ${nameOf(x.on)}${x.answer ? ' (answer)' : x.survival ? ' (to survive)' : ''}`, `${plain(x.arrived)} of ${plain(x.sent)} arrived`]);
  for (const x of a.hits) rows.push([`Atomic bombs of ${nameOf(x.by)} on us`, `${plain(x.bombs)}: ${short(x.dead)} dead, ${percent(x.economyShare)} of the economy destroyed`]);
  if (a.embargo > 0) rows.push(['Nobody trades with us', `because of our atomic bombs, ${plain(a.embargo)} more years`]);
  if (a.uraniumBan) rows.push(['No foreign uranium', 'for ever, because of our atomic bombs']);
  if (a.penalty.relation + a.penalty.happiness > 0) rows.push(['We pay for our atomic bombs', `${plain(a.penalty.relationLeft)} more years with worse relations, ${plain(a.penalty.happinessLeft)} with less happiness`]);
  if (a.harvest < 1) rows.push(['Harvest, after atomic bombs in the world', percent(a.harvest)]);
  const civil = y.civilSatellites;
  if (civil.built > 0) rows.push(['New civil satellites', plain(civil.built)]);
  if (civil.shortOf !== '') rows.push(['Civil satellites: short of', civil.shortOf.split(', ').map((k) => words(k).toLowerCase()).join(', ')]);
  if (civil.unpaid > 0) rows.push(['Civil satellites lost, upkeep not paid', plain(civil.unpaid)]);
  if (civil.sold > 0) rows.push(['Help of civil satellites sold for', short(civil.sold)]);
  for (const x of civil.ended) rows.push([`Civil satellite ${x.gives ? 'for' : 'of'} ${nameOf(x.with)}`, x.why]);
  for (const x of y.defeat.against) rows.push(['We lost the attack on', nameOf(x)]);
  if (y.defeat.years > 0) rows.push(['Less morale after a lost war', `${percent(p.defeat.morale)}, ${plain(y.defeat.years)} more years`]);
  for (const x of y.lessons) rows.push([`Learned from the attack by ${nameOf(x.from)}`, Object.entries(x.levels).map(([k, n]) => `${words(k)} level ${n}`).join(', ')]);
  if (y.army.upkeepDue > 0) rows.push(['Upkeep paid', `${short(y.army.upkeepPaid)} of ${short(y.army.upkeepDue)}`]);
  const m = y.migration;
  if (m.arrived > 0) rows.push(['People who came', `${short(m.arrived)}, ${percent(m.share)}`]);
  if (m.points > 0) rows.push(['Fast immigration cost', `${plain(m.points, 1)} happiness`]);
  if (m.left > 0) rows.push(['People who left', short(m.left)]);
  if (m.noPlace > 0) rows.push(['Wanted to leave, found no place', short(m.noPlace)]);
  for (const x of y.peaces) if (x.tribute !== null) rows.push([x.tribute === 'we pay' ? `Tribute to ${nameOf(x.with)}` : `Tribute from ${nameOf(x.with)}`, short(x.paid)]);
  if (y.vassalage.fee !== null) rows.push([`Fee to ${nameOf(y.vassalage.fee.to)}`, y.vassalage.fee.paid < y.vassalage.fee.due ? 'not paid: the protection is over' : short(y.vassalage.fee.paid)]);
  for (const x of y.vassalage.vassals) rows.push([`Fee from our vassal ${nameOf(x.id)}`, short(x.paid)]);
  for (const x of y.vassalage.surplus) rows.push([x.sold ? `Surplus sold to our protector ${nameOf(x.with)}` : `Surplus bought from our vassal ${nameOf(x.with)}`, `${short(x.paid)}, worth ${short(x.worth)}`]);
  for (const x of y.spying.reports) if (x.by !== p.id) rows.push([`Report from the spies of our vassal ${nameOf(x.by)}`, nameOf(x.target)]);
  if (y.spying.caught.length > 0) rows.push(['Foreign spies caught', y.spying.caught.map(nameOf).join(', ')]);
  if (y.spying.caughtBy.length > 0) rows.push(['Our spies were caught by', y.spying.caughtBy.map(nameOf).join(', ')]);
  if (rows.length > 0) out.push(table(rows));
  return out.length > 0 ? [heading('Last year'), ...out] : [];
}

/** Who may come to live here (section 8). */
function borders(p: PlayerView): HTMLElement[] {
  const { closed, freeShare, pointsPerPercent, highestShare } = p.borders;
  const now = waiting.borders ?? (closed ? 'closed' : 'open');
  const set = (order: 'open' | 'closed'): void => { if ((order === 'closed') === closed) delete waiting.borders; else waiting.borders = order; };
  return [heading('Immigration'), group(...button('Open doors', now === 'open', '', () => set('open')), ...button('No immigration', now === 'closed', '', () => set('closed'))),
    hint(`People come when our happiness is above 20, at most ${percent(highestShare)} of our people a year. Each percent above ${percent(freeShare)} costs ${pointsPerPercent} happiness in that year. Our people can always leave.`)];
}

/** Its running loans, with those it took over from conquered countries, and the warnings (sections 31 and 35.3). */
function loans(p: PlayerView): HTMLElement[] {
  const all = p.year?.loans ?? [];
  if (all.length === 0) return [];
  const row = (x: (typeof all)[number]): [string, string] => [`${x.owes ? 'We owe' : 'Owed to us by'} ${nameOf(x.with)}${x.from === '' ? '' : `, taken over from ${nameOf(x.from)}`}`, `${short(x.owed)}; ${x.paid > 0 ? `${short(x.paid)} ${x.owes ? 'paid' : 'received'} last year` : 'nothing paid last year'}`];
  const warnings = all.filter((x) => x.owes && x.missed > 0).map((x) => hint(`Warning ${x.missed} of ${p.absorbAfter}: we could not pay the full instalment to ${nameOf(x.with)}. After ${p.absorbAfter} in a row a lender takes our country. One full payment ends the row.`, true));
  return [heading('Loans'), table(all.map(row)), ...warnings];
}

/** What it conquered last year, its regions and what they cost. */
function regions(p: PlayerView): HTMLElement[] {
  const y = p.year;
  if (y === null) return [];
  const uprisings = y.uprisings.length === 0 ? [] : [heading('Uprisings'), table(y.uprisings.map((x): [string, string] => [nameOf(x.region), x.state === 'starts' ? `${short(x.fighters)} people begin to fight and hold ${percent(x.held)} of it`
    : `${short(x.units)} of our ground forces against ${short(x.fighters + x.fightersLost)} fighters, who hold ${percent(x.held)}; fallen: ${short(x.fightersLost)} fighters, ${short(x.dead)} soldiers${x.state === 'free' ? '. It is free again' : x.state === 'over' ? '. It is over, we keep the region' : ''}`]))];
  if (y.regions.list.length === 0) return uprisings;
  const { list, points, penalty } = y.regions;
  return [...y.conquests.flatMap((x) => [heading(`${x.byWar ? 'Conquered' : 'Taken after missed loan payments'}: ${nameOf(x.country)}`), table([['People', short(x.people)], ['GDP of its last year', short(x.gdp)], ['Money', short(x.money)], ['Land', `${short(x.landKm2)} km²`],
    ...([['Its debts, now ours', x.debts], ['Owed to it, now to us', x.credits], ['Debts between us, gone', x.debtsGone]] as [string, number][]).filter(([, n]) => n > 0).map(([k, n]): [string, string] => [k, short(n)])])]),
    ...uprisings, heading('Our regions'), table(list.map((x): [string, string] => [`${nameOf(x.id)}, since turn ${x.turn}`, `${percent(x.share)} of our people`])),
    hint(`Conquered people are unhappy: −${plain(points, 1)} happiness.${penalty.points > 0 ? ` Every country likes us less: −${plain(penalty.points)} in relations${penalty.permanent > 0 ? `, ${plain(penalty.permanent)} of it for ever` : ''}${penalty.left > 0 ? `; ${penalty.permanent > 0 ? 'the rest' : 'it'} ends in ${penalty.left} turns` : ''}.` : ''}`)];
}

/** What the played country can order, and its last year. */
export function drawOwn(p: PlayerView, names: NameOf, turnsPlayed: number): HTMLElement[] {
  nameOf = names;
  const split: ForceOrder = waiting.forces ?? Object.fromEntries(Object.entries(p.forceSplit).map(([k, v]) => [k, v * 100]));
  const weight = (k: string): number => (split as Record<string, number>)[k] ?? 0;
  const usable = Object.keys(p.forces).filter((k) => p.usable[k as keyof typeof p.usable]) as (keyof ForceOrder)[];
  const rows = usable.map((k) => field(`${words(k)} (${plain(p.forces[k])})`, numberInput(weight(k), 100, (n) => {
    const all: ForceOrder = { ...(waiting.forces ?? Object.fromEntries(usable.map((u) => [u, weight(u)]))), [k]: n };
    waiting.forces = all;
  })));
  const { years, points } = p.weariness;
  const one = (n: number): string => plain(n, n % 1 === 0 ? 0 : 1);
  const weary = years > 0 ? [hint(`War weariness: ${one(years)} ${years === 1 ? 'year' : 'years'}, −${one(points)} happiness. It also lowers morale: below 50% the army gives up. It grows while we stand on foreign land, or at the border in a war that we declared.`)] : [];
  return [...p.defence.flatMap((x, i) => ministry(p, x, names, i === 0)), ...lastYear(p), ...loans(p), ...regions(p), ...warPlan(p), ...weary, ...ownWars(p).map((w) => group(...(ownWars(p).length > 1 ? [hint(`Peace with ${nameOf(w.enemy)}:`)] : []), ...peaceButtons(p, w))),
    heading('Defence'), field('Share of the money, %', numberInput((waiting.defence ?? p.defenceShare) * 100, highestDefence, (n) => { waiting.defence = n / 100; })),
    hint(`Soldiers: ${short(p.soldiers)} of ${short(p.soldiersNeeded)} needed.`),
    heading('Split of the defence money, % (forces now)'), ...rows, ...atomicBombs(p), ...satellites(p), ...shared(p), ...civilSatellites(p), ...borders(p),
    ...(p.wars.length === 0 && turnsPlayed < 10 ? [hint('The first war can be declared on turn 11. Click a neighbour to declare it.')] : [])];
}

/** What the played country can order against another. */
export function drawTarget(p: PlayerView, target: string, names: NameOf): HTMLElement[] {
  nameOf = names;
  const problem = p.declare[target] ?? 'only a neighbour can be attacked';
  const war = ownWars(p).find((w) => w.enemy === target);
  const warning = p.declareWarning[target] ?? '';
  // Our Military alliance: with this country, or the wish for one.
  const m = p.military;
  const ends = waiting.alliances?.cancel?.[0] === target;
  const wishes = waiting.alliances?.propose?.[0].with === target;
  const military = m.ally === target ? [hint(`Military alliance: ${m.left} more years. If one of us is attacked, the other must fight.`), ...button('End the Military alliance', ends, '', () => toggle('alliances', { cancel: [target] }, ends))]
    : m.problems[target] === undefined ? [] : m.proposed === target ? [hint('Our proposal for a Military alliance waits for an answer.')]
      : button('Propose a Military alliance', wishes, m.problems[target], () => toggle('alliances', { propose: [{ with: target, type: 'military' }] }, wishes));
  const declared = waiting.declare === target;
  const now = waiting.spying ? Object.keys(waiting.spying).filter((k) => k !== 'counterSpying') : p.spiesOn;
  const spied = now.includes(target);
  // Half of the spying money goes to all targets together, the rest stays for counter-spying.
  const next = spied ? now.filter((k) => k !== target) : [...now, target];
  const order = { counterSpying: next.length > 0 ? 0.5 : 1, ...Object.fromEntries(next.map((k) => [k, 0.5 / next.length])) };
  const same = next.length === p.spiesOn.length && next.every((k) => p.spiesOn.includes(k));
  const q = p.questions;
  const ask = q.own?.target === target ? [hint(q.own.answer === 'open' ? `${nameOf(q.own.ally)} has not answered yet.` : `${nameOf(q.own.ally)} said ${q.own.answer} to our attack.${q.own.answer === 'yes' ? ' If we declare war, it fights with us to the end.' : p.vassal.vassals.includes(q.own.ally) ? '' : ' Our Military alliance is over.'}`)]
    : m.ally === '' || war ? [] : button(`Ask ${nameOf(m.ally)} to attack with us`, waiting.questions?.ask === target, q.problems[target] ?? 'only a neighbour can be attacked', () => {
      if (waiting.questions?.ask === target) delete waiting.questions; else waiting.questions = { ask: target };
      redraw();
    });
  // With several vassals one of them can be asked; a military ally that must be asked comes first.
  const withVassal = war || q.own?.target === target ? [] : Object.entries(p.vassal.askToAttack).filter(([v]) => v !== target).flatMap(([v, problems]) => {
    const chosen = waiting.questions?.ask === target && waiting.questions.vassal === v;
    return button(`Ask our vassal ${nameOf(v)} to attack with us`, chosen, problems[target] ?? 'only a neighbour can be attacked', () => { if (chosen) delete waiting.questions; else waiting.questions = { ask: target, vassal: v }; redraw(); });
  });
  const x = p.vassal;
  const offered = x.offers.find((o) => o.by === target);
  const says = (what: 'accept' | 'refuse' | 'cancel', text: string): HTMLElement[] => button(text, waiting.vassals?.[what]?.[0] === target, '', () => toggle('vassals', { [what]: [target] }, waiting.vassals?.[what]?.[0] === target));
  const protection = x.protector === target ? [hint(`It protects us for ${percent(x.fee)} of our national income a year. We cannot declare war.`), ...says('cancel', 'End the protection')]
    : x.vassals.includes(target) ? [hint(`We protect it. It pays us ${percent(x.fee)} of its national income a year, and we must fight when it is attacked.`), ...says('cancel', 'End the protection')]
      : offered !== undefined ? [hint(offered.as === 'vassal' ? `It offers to protect us for ${percent(x.fee)} of our national income a year. No answer is a no.` : `It asks for our protection and would pay ${percent(x.fee)} of its national income a year. No answer is a no.`), ...says('accept', 'Yes'), ...says('refuse', 'No')]
        : x.proposed?.with === target ? [hint('Our proposal about protection waits for an answer.')]
          : x.problems.protector[target] === undefined ? [] : (['protector', 'vassal'] as const).flatMap((as) => {
            const chosen = waiting.vassals?.propose?.some((o) => o.with === target && o.as === as) === true;
            return button(as === 'protector' ? 'Offer our protection' : 'Ask for its protection', chosen, x.problems[as][target], () => toggle('vassals', { propose: [{ with: target, as }] }, chosen));
          });
  const asked = q.asked?.target === target ? [hint(`${nameOf(q.asked.by)} asks: will you attack ${nameOf(target)} with me? No answer is a no${p.vassal.protector === q.asked.by ? ', and a no costs nothing' : '; after a no our Military alliance ends'}.`),
    ...[true, false].flatMap((yes) => button(yes ? 'Yes, we fight with them' : 'No', waiting.questions?.answer === yes, '', () => { waiting.questions = { answer: yes }; redraw(); }))] : [];
  return [group(...ask, ...withVassal, ...asked, ...(war ? peaceButtons(p, war) : button('Declare war', declared, problem, () => {
    const first = p.landGoesTo[target];
    if (declared || first === undefined) toggle('declare', target, declared);
    else askAttack(p.defeat, nameOf(target), nameOf(first), () => toggle('declare', target, declared), redraw);
  })), ...(!war && problem === '' && warning !== '' ? [hint(warning, true)] : []), ...military, ...protection,
    ...button(spied ? 'Stop spying on this country' : 'Spy on this country', false, '', () => { if (same) delete waiting.spying; else waiting.spying = order; }), ...shareButtons(p, target, 'sharing'), ...shareButtons(p, target, 'civilSharing'))];
}
