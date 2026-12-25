// The orders of the person at the test page for the next turn (Phase 12 step 5). They wait here until "Next turn"; the game checks
// them again and says why it refuses one.
import type { PlayerOrders } from '../dev/player.ts';
import type { ForceOrder } from '../game/forces.ts';
import type { WarPlan } from '../game/war-terms.ts';
import type { WarOrder } from '../game/wars.ts';
import type { ForceKey } from '../game/world-turn1.ts';
import { askBombs } from './bomb-warning.ts';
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

/** What the played country offers, by where the front is. */
const offerText = (p: PlayerView, tribute: boolean): string => (p.war?.abroad === p.id
  ? `Propose withdrawal: ${tribute ? 'they pay tribute' : 'without conditions'}` : `Propose to end the war: ${tribute ? 'I pay tribute' : 'without conditions'}`);
const planText = (): string => {
  const w = waiting.war;
  if (!w) return '';
  return `${words(w.plan)}${w.missiles ? ', with missiles' : ''}${w.spaceAttack ? `, ${w.spaceAttack} satellites attack` : ''}${w.bombs ? `, ${w.bombs} atomic bombs` : ''}`;
};
function drawList(): void {
  const box = document.getElementById('orders') as HTMLElement;
  box.hidden = shown === null;
  if (shown === null) return;
  const lines: [keyof PlayerOrders, string][] = [];
  if (waiting.declare) lines.push(['declare', `Declare war on ${nameOf(waiting.declare)}`]);
  if (waiting.war) lines.push(['war', `War plan: ${planText()}`]);
  if (waiting.peace?.offer) lines.push(['peace', offerText(shown, waiting.peace.offer[0].tribute)]);
  if (waiting.peace?.accept) lines.push(['peace', 'Yes to the peace']);
  if (waiting.peace?.refuse) lines.push(['peace', 'No to the peace']);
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

/** The proposal that waits for the played country's yes or no; null = none. */
export const question = (p: PlayerView | null): NonNullable<PlayerView['war']>['offer'] => (p?.war?.offer?.to === p?.id ? p?.war?.offer ?? null : null);
/** Whether the turn can end: a proposal of peace must be answered first. */
export const answered = (p: PlayerView | null): boolean => question(p) === null || !!waiting.peace?.accept || !!waiting.peace?.refuse;

function answerButtons(p: PlayerView): HTMLElement[] {
  const offer = question(p);
  if (offer === null) return [];
  const { by, payer } = offer;
  const { peace } = waiting;
  const box = group(...button('Yes', !!peace?.accept, '', () => { waiting.peace = { accept: [by] }; }), ...button('No', !!peace?.refuse, '', () => { waiting.peace = { refuse: [by] }; }));
  box.classList.add('answer');
  return [hint(`${nameOf(by)} proposes peace: ${payer === null ? 'without conditions' : payer === p.id ? 'you pay tribute' : 'it pays you tribute'}. Do you agree?`), box];
}

function peaceButtons(p: PlayerView): HTMLElement[] {
  if (p.war === null) return [];
  const { enemy, offer } = p.war;
  const { peace } = waiting;
  const refuse = peace?.refuse ? { refuse: peace.refuse } : {};
  // After a no the own proposal can go with it; before the answer there is nothing to propose.
  if (question(p) !== null && !peace?.refuse) return [];
  const out = offer?.by === p.id ? [hint(`${nameOf(enemy)} answers your proposal next turn.`)] : [];
  for (const tribute of [false, true]) {
    const chosen = peace?.offer?.[0].tribute === tribute;
    out.push(...button(offerText(p, tribute), chosen, '', () => {
      const next = { ...refuse, ...(chosen ? {} : { offer: [{ to: enemy, tribute }] }) };
      if (Object.keys(next).length > 0) waiting.peace = next; else delete waiting.peace;
    }));
  }
  return out;
}

/** How many bombs fall: the first bombs of an order wait for the yes of the person (bomb-warning.ts), and only when the whole number is typed. */
function bombInput(p: PlayerView, enemy: string, order: (bombs: number) => void): HTMLInputElement {
  const i = numberInput(waiting.war?.bombs ?? 0, p.atomic.now, () => {});
  i.onchange = () => {
    const n = Math.round(Math.min(p.atomic.now, Math.max(0, Number(i.value) || 0)));
    if (n > 0 && !waiting.war?.bombs) askBombs(p.atomic, nameOf(enemy), () => order(n), redraw);
    else { order(n); redraw(); }
  };
  return i;
}

function warPlan(p: PlayerView): HTMLElement[] {
  if (p.war === null) return [];
  const attack = { ...p.attackShares, ...waiting.war?.attack };
  // Last year's choice of who attacks stays until it is changed; without a plan there is no order, and then everything can attack.
  const set = (part: Partial<WarOrder>): void => { waiting.war = { plan: 'strongDefence', attack, ...waiting.war, ...part }; };
  const arms = ([['Land', ['ground', 'airDefence']], ['Air', ['bombers', 'drones']], ['Sea', ['destroyers', 'battleships', 'carriers']]] as [string, ForceKey[]][]).filter(([arm]) => arm !== 'Sea' || p.war?.bySea);
  const shares = arms.map(([arm, kinds]) => {
    const s = document.createElement('select');
    for (const n of [100, 75, 50, 25, 0]) s.append(new Option(n === 0 ? 'all stay home' : n === 100 ? 'all attack' : `${n}% attack`, String(n)));
    s.value = String(waiting.war ? Math.round(attack[kinds[0]] * 100) : 100);
    s.disabled = waiting.war === undefined;
    s.onchange = () => { set({ attack: { ...attack, ...Object.fromEntries(kinds.map((k) => [k, Number(s.value) / 100])) } }); redraw(); };
    return field(`${arm} forces`, s);
  });
  const needs = p.attackNeeds;
  const choice = document.createElement('select');
  choice.append(new Option('no order (strong defence)', ''));
  for (const [plan, problem] of Object.entries(p.plans)) {
    const o = new Option(words(plan), plan);
    o.disabled = problem !== '';
    choice.append(o);
  }
  choice.value = waiting.war?.plan ?? '';
  choice.onchange = () => {
    if (choice.value === '') delete waiting.war;
    else set({ plan: choice.value as WarPlan });
    redraw();
  };
  const problems = [p.plans.bombing, p.missiles].filter((x) => x !== '').map((x) => hint(x[0].toUpperCase() + x.slice(1)));
  return [heading(`War plan against ${nameOf(p.war.enemy)}`), field('Plan for next year', choice), ...shares,
    hint(p.war.abroad === p.id ? 'We stand on foreign land: only those who attack fight there. If all stay home, the army goes back to the border.' : p.war.abroad === null ? 'With a strong defence nobody attacks. Attackers fight alone; on our own land everybody fights.' : 'The enemy stands on our land: everybody fights, and pushes it back to the border at most.'),
    ...(needs ? [hint(`If all attack, next year needs ${short(needs.food)} more food and ${short(needs.oil)} oil; ${short(needs.oilInStock)} oil is in stock. The defence department buys oil a year ahead.`)] : []),
    field('Missiles for the bombers', tick(waiting.war?.missiles === true, p.missiles, (missiles) => set({ missiles }))), ...problems,
    ...(p.satellites.now > 0 ? [field(`Satellites that attack enemy satellites, of ${p.satellites.now} (each is used up)`, numberInput(waiting.war?.spaceAttack ?? 0, p.satellites.now, (n) => set({ spaceAttack: Math.round(n) })))] : []),
    ...(p.atomic.now > 0 ? [field(`Atomic bombs on the enemy, of ${p.atomic.now} (each needs a bomber)`, bombInput(p, p.war.enemy, (bombs) => set({ bombs }))),
      hint(p.atomic.survival ? 'Only our capital is left: this year we can use them without any penalty.' : `Using them first costs ${p.atomic.penalty.relation} points in the relation target with everybody for ${p.atomic.penalty.relationTurns} years, ${p.atomic.penalty.happiness} happiness for ${p.atomic.penalty.happinessTurns} years, all trade for ${p.atomic.penalty.sanctionTurns} years, foreign uranium for ever, all our alliances and the Diplomacy and Culture victories. An answer to a strike costs nothing.`)] : [])];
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
  if (p.war?.enemy === target || (now === 0 && !there)) return [];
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
  if (y.army.upkeepDue > 0) rows.push(['Upkeep paid', `${short(y.army.upkeepPaid)} of ${short(y.army.upkeepDue)}`]);
  const m = y.migration;
  if (m.arrived > 0) rows.push(['People who came', `${short(m.arrived)}, ${percent(m.share)}`]);
  if (m.points > 0) rows.push(['Fast immigration cost', `${plain(m.points, 1)} happiness`]);
  if (m.left > 0) rows.push(['People who left', short(m.left)]);
  if (m.noPlace > 0) rows.push(['Wanted to leave, found no place', short(m.noPlace)]);
  for (const x of y.peaces) if (x.tribute !== null) rows.push([x.tribute === 'we pay' ? `Tribute to ${nameOf(x.with)}` : `Tribute from ${nameOf(x.with)}`, short(x.paid)]);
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
  if (y === null || y.regions.list.length === 0) return [];
  const { list, points, penalty } = y.regions;
  return [...y.conquests.flatMap((x) => [heading(`${x.byWar ? 'Conquered' : 'Taken after missed loan payments'}: ${nameOf(x.country)}`), table([['People', short(x.people)], ['GDP of its last year', short(x.gdp)], ['Money', short(x.money)], ['Land', `${short(x.landKm2)} km²`],
    ...([['Its debts, now ours', x.debts], ['Owed to it, now to us', x.credits], ['Debts between us, gone', x.debtsGone]] as [string, number][]).filter(([, n]) => n > 0).map(([k, n]): [string, string] => [k, short(n)])])]),
    heading('Our regions'), table(list.map((x): [string, string] => [`${nameOf(x.id)}, since turn ${x.turn}`, `${percent(x.share)} of our people`])),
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
  return [...(p.defence ? ministry(p, p.defence, names) : []), ...lastYear(p), ...loans(p), ...regions(p), ...warPlan(p), ...weary, ...(p.war ? [group(...peaceButtons(p))] : []),
    heading('Defence'), field('Share of the money, %', numberInput((waiting.defence ?? p.defenceShare) * 100, highestDefence, (n) => { waiting.defence = n / 100; })),
    hint(`Soldiers: ${short(p.soldiers)} of ${short(p.soldiersNeeded)} needed.`),
    heading('Split of the defence money, % (forces now)'), ...rows, ...atomicBombs(p), ...satellites(p), ...shared(p), ...civilSatellites(p), ...borders(p),
    ...(p.war === null && turnsPlayed < 10 ? [hint('The first war can be declared on turn 11. Click a neighbour to declare it.')] : [])];
}

/** What the played country can order against another. */
export function drawTarget(p: PlayerView, target: string, names: NameOf): HTMLElement[] {
  nameOf = names;
  const problem = p.declare[target] ?? 'only a neighbour can be attacked';
  const atWar = p.war?.enemy === target;
  const declared = waiting.declare === target;
  const now = waiting.spying ? Object.keys(waiting.spying).filter((k) => k !== 'counterSpying') : p.spiesOn;
  const spied = now.includes(target);
  // Half of the spying money goes to all targets together, the rest stays for counter-spying.
  const next = spied ? now.filter((k) => k !== target) : [...now, target];
  const order = { counterSpying: next.length > 0 ? 0.5 : 1, ...Object.fromEntries(next.map((k) => [k, 0.5 / next.length])) };
  const same = next.length === p.spiesOn.length && next.every((k) => p.spiesOn.includes(k));
  return [group(...(atWar ? peaceButtons(p) : button('Declare war', declared, problem, () => toggle('declare', target, declared))),
    ...button(spied ? 'Stop spying on this country' : 'Spy on this country', false, '', () => { if (same) delete waiting.spying; else waiting.spying = order; }), ...shareButtons(p, target, 'sharing'), ...shareButtons(p, target, 'civilSharing'))];
}
