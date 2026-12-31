// The Ministry of Defence on the test page (Phase 12 step 5f, section 45): the minister's yearly report in years of war, and the popups. Every kind of
// emergency (war, army, immigration) has its own popup with the same weight; they come one after another. Nothing here gives an order by itself.
import type { DefenceReport, Emergency, PlanOutlook } from '../game/generals.ts';
import { partnerOf } from '../game/report.ts';
import type { PlayerView } from './messages.ts';
import { group, hint, orderBorders } from './orders.ts';
import { heading, percent, plain, short, table, words } from './text.ts';

type NameOf = (id: string) => string;

const some = (n: Record<string, number>): string => Object.entries(n).filter(([, v]) => v > 0).map(([k, v]) => `${words(k).toLowerCase()} ${plain(v)}`).join(', ') || 'nothing';
const moved = (n: number): string => `${n >= 0.0005 ? '+' : ''}${percent(Math.abs(n) < 0.0005 ? 0 : n)}`;
const sources = { satellites: 'our satellites', spies: 'our spies', troops: 'our troops' } as const;

/** What the own troops and the war itself showed. */
function ownRows(p: PlayerView, r: DefenceReport, nameOf: NameOf, whole: boolean): [string, string][] {
  const w = r.war;
  const b = w.battle;
  const rows: [string, string][] = [];
  if (b === null) rows.push(['Battle', w.quiet ? 'both armies stayed at home' : 'none yet']);
  else {
    rows.push(['Battle', b.won === null ? 'no winner' : b.won ? 'won' : 'lost'], [w.helps === '' ? 'Our plan' : `Plan of ${nameOf(w.helps)}`, words(b.ownPlan)], ['Their plan', words(b.enemyPlan)],
      ['We lost', some(b.lost)], ['Our dead', plain(b.dead)], ['Our morale', percent(b.morale)]);
    if (w.partner !== null) { const x = nameOf(partnerOf(w)); rows.push([`${x} fought beside us with`, some(w.partner.fought)], [`${x} lost`, some(w.partner.lost)]); }
    if (b.crossed) rows.push(['Crossed the sea', `${plain(b.crossed.ground)} ground forces, ${plain(b.crossed.planes)} planes`]);
  }
  if (w.helper !== '' && w.helps === '') rows.push([w.declaredBy === p.id ? 'They are helped by' : 'We are helped by', nameOf(w.helper)]);
  if (w.supporter !== '' && w.helps === '') rows.push([w.declaredBy === p.id ? 'Attacks with us' : 'Attacks with them', nameOf(w.supporter)]);
  if (w.bombed.own > 0) rows.push(['Our economy bombed', percent(w.bombed.own)]);
  if (w.bombed.enemy > 0) rows.push(['Their economy bombed', percent(w.bombed.enemy)]);
  // Supplies, oil and missiles are for all fronts together, so only the first report has them.
  const y = whole ? p.year : null;
  if (y?.supplies) rows.push(['Attack had its food', percent(y.supplies.foodShare)], ['Attack had its oil', percent(y.supplies.oilShare)]);
  if (y && y.oilForAttack.bought + y.oilForAttack.missing > 0) rows.push(['Oil bought for next year', short(y.oilForAttack.bought)]);
  if (y && y.oilForAttack.missing > 0) rows.push(['Oil not found or not paid', short(y.oilForAttack.missing)]);
  if (y && y.warOrder.bombersWithMissiles > 0) rows.push(['Bombers with missiles', plain(y.warOrder.bombersWithMissiles)]);
  const [we, land] = w.helps === '' ? ['we hold', 'our country'] : ['we both hold', nameOf(w.helps)];
  if (w.end === '') rows.push(['The front', w.enemyLost > 0 ? `${we} ${percent(w.enemyLost)} of their country` : w.ownLost > 0 ? `they hold ${percent(w.ownLost)} of ${land}` : 'at the border']);
  else if (w.helps !== '') rows.push(['For us the war is over', w.end]);
  else rows.push(['The war is over', p.year?.conquests.some((x) => x.country === w.enemy) ? 'their capital has fallen, their country is now ours' : w.end]);
  return rows;
}

/** What spies, satellites and troops saw of the enemy. */
function enemyParts(p: PlayerView, r: DefenceReport): HTMLElement[] {
  const all = Object.entries(r.seen);
  const from = [...new Set(all.map(([, x]) => `${sources[x.source]}, year ${x.turn}${x.exact ? '' : ', rounded'}`))];
  const rows: [string, string][] = Object.entries(p.forces).filter(([k]) => p.wars.some((w) => w.enemy === r.war.enemy && w.bySea) || !['destroyers', 'battleships', 'carriers'].includes(k))
    .map(([k]) => { const x = r.seen[k as keyof typeof r.seen]; return [words(k), x === undefined ? 'not known' : `${x.exact ? '' : 'about '}${plain(x.units)}`]; });
  const s = r.spies;
  if (s) rows.push(['Soldiers', short(s.soldiers)], ['Happiness', plain(s.happiness, 1)], ['Science: land, air, sea', `${s.levels.land}, ${s.levels.air}, ${s.levels.sea}`]);
  return [heading('What we know about the enemy'), table(rows), hint(from.length > 0 ? `Seen by ${from.join('; ')}.` : 'Nobody of us has seen their army.')];
}

const outlookText = (x: PlanOutlook): string => `${moved(x.gain)} (${moved(x.worst)} to ${moved(x.best)})`;

/** What the minister knows about the atomic bombs of both sides. */
function bombRows(r: DefenceReport): HTMLElement[] {
  const b = r.bombs;
  if (b === null) return [];
  return [heading('Atomic bombs'), table([['Ours', `${plain(b.own)}, ${plain(b.retaliation)} answer a strike`], ['Would reach them, if all start', plain(b.arrive)],
    ['Theirs', b.enemy === null ? 'not known' : `${b.enemy.exact ? '' : 'about '}${plain(b.enemy.bombs)} (${sources[b.enemy.source]}, year ${b.enemy.turn})`],
    ['They have started new ones', b.enemy?.started == null ? 'only spies can see it' : plain(b.enemy.started)], ['Theirs that answer a strike', b.enemy?.retaliation == null ? 'only spies can see it' : plain(b.enemy.retaliation)]])];
}

/** The minister's suggestions, as sentences. */
export function advice(r: DefenceReport, p: PlayerView, nameOf: NameOf): string[] {
  const a = r.advice;
  if (a === null) return [];
  const enemy = nameOf(r.war.enemy);
  const x = r.outlook.find((o) => o.plan === a.plan);
  const out: string[] = [];
  const helps = r.war.helps;
  const stay = a.plan === 'strongDefence';
  if (a.answer !== null) out.push(`Answer ${a.answer} to the peace that ${enemy} proposes.`);
  if (helps !== '') out.push(`${nameOf(helps)} chooses the plan and makes the peace. Our land is not in danger in this war.`);
  else if (a.why === 'unknownEnemy') out.push('Keep a strong defence until we know their army.');
  else if (a.why === 'supplies') out.push(`Keep a strong defence: we have only ${percent(r.supply)} of the supplies for an attack.`);
  else if (stay && r.war.ownLost === 0) out.push('Keep a strong defence: no attack would gain enough ground.');
  else out.push(`${words(a.plan)}: the front moves our way against ${x?.forward} of ${x?.of} plans they can choose, by ${percent(x?.gain ?? 0)} of a country on average.`);
  if (a.force !== null) out.push(`Put new money into ${words(a.force).toLowerCase()}: it helps most now.`);
  if (p.soldiers < p.soldiersNeeded) out.push(`${short(p.soldiersNeeded - p.soldiers)} soldiers are missing; forces without soldiers do not fight.`);
  if (helps === '' && p.wars.some((w) => w.enemy === r.war.enemy && w.bySea) && p.forces.carriers === 0 && p.usable.carriers) out.push('Without carriers we cannot land.');
  if (a.peace === 'askTribute') out.push(`Propose withdrawal for a tribute: we hold ${r.war.enemyWaves} of 4 waves.`);
  if (a.peace === 'payTribute') out.push(`Propose peace and pay tribute: we have lost ${r.war.ownWaves} of 4 waves.`);
  if (a.peace === 'noConditions') out.push('Propose peace without conditions: our army is tired.');
  if (r.landGoesTo !== '' && r.landGoesTo !== p.id) out.push(`${nameOf(r.landGoesTo)} is in the older war with ${enemy} and would get the whole country. We cannot get its land, only a tribute.`);
  if (helps === '' && r.war.declaredBy === p.id) out.push(`We declared this war. If it ends without ${r.landGoesTo === p.id ? 'their country or ' : ''}a tribute for us, it is a defeat: ${Math.round(100 * p.defeat.morale)}% less morale for ${plain(p.defeat.lasts)} years.`);
  const b = r.bombs;
  if (b?.advice.includes('survival')) out.push('Only our capital is left: this year we can use our atomic bombs to survive, without any penalty.');
  if (b?.advice.includes('retaliation')) out.push(`Order all ${b.own} atomic bombs to answer a strike: that keeps them from using theirs.`);
  if (b?.advice.includes('satellites')) out.push('Build military satellites: they stop a part of their atomic bombs.');
  if (b?.advice.includes('airDefence')) out.push('Build air defence: it shoots down a few of the bombers with atomic bombs.');
  if (a.look) out.push('Send spies, or use satellites: with better numbers this advice gets better.');
  return out;
}

const listOf = (lines: readonly string[]): HTMLElement => {
  const ul = document.createElement('ul');
  for (const text of lines) { const li = document.createElement('li'); li.textContent = text; ul.append(li); }
  return ul;
};

/** The yearly report on one war, only after a year of war. */
export function ministry(p: PlayerView, r: DefenceReport, nameOf: NameOf, whole = true): HTMLElement[] {
  const lines = advice(r, p, nameOf);
  return [heading(`Ministry of Defence: ${r.war.helps === '' ? `war with ${nameOf(r.war.enemy)}` : `we ${r.war.helps === r.war.declaredBy ? 'attack with' : 'help'} ${nameOf(r.war.helps)} against ${nameOf(r.war.enemy)}`}, year ${r.turn}`), table(ownRows(p, r, nameOf, whole)),
    ...(r.advice === null ? [] : [...enemyParts(p, r), ...bombRows(r),
      ...(r.outlook.length > 0 ? [heading(r.war.helps === '' ? 'Next year, by our plan' : `Next year, by the plan of ${nameOf(r.war.helps)}`), table(r.outlook.map((x): [string, string] => [words(x.plan), outlookText(x)])), hint('How far the front moves our way on average, and in the worst and best case, because their plan is secret.')] : []),
      heading('The minister suggests'), listOf(lines), hint(`${percent(r.will)} will to fight next year; below 50% the army gives up. You decide: nothing is ordered by itself.`)])];
}

// ---- Popups ----

const dialog = (): HTMLDialogElement => document.getElementById('minister') as HTMLDialogElement;
interface Popup { title: string; lines: string[]; ends: string; buttons: [string, () => void][] }

function emergencyText(e: Emergency, p: PlayerView, nameOf: NameOf): string[] {
  const missing = percent(e.size);
  if (e.what === 'declared') return [`${nameOf(e.about)} has declared war on us. The first battle comes next year.`, 'Without an order our army keeps a strong defence. Forces built now fight from the year after.'];
  if (e.what === 'attackPlanned') return [`Our spies report: ${nameOf(e.about)} has asked ${nameOf(e.ally ?? '')} to attack us together. The war can come next year.`, 'New forces, an ally of our own or good relations can protect us.'];
  if (e.what === 'allyAttacked') return [`${nameOf(e.about)} has attacked our ${p.vassal.vassals.includes(e.ally ?? '') ? 'vassal' : 'ally'} ${nameOf(e.ally ?? '')}. We must join: ${p.vassal.vassals.includes(e.ally ?? '') ? 'we protect it' : 'our Military alliance says so'}. The first battle comes next year.`, `Our troops go to the front of ${nameOf(e.ally ?? '')}. Without an order ${percent(p.leastHelp)} of our forces go, or our part of them if we have a war of our own, and they only defend. We do not trade with ${nameOf(e.about)} until this war ends.`];
  if (e.what === 'bombed') return [`Atomic bombs of ${nameOf(e.about)} fell on us and destroyed ${missing} of our machines, mines and infrastructure.`, 'Satellites and air defence stop only a part of the next ones. Peace stops all of them.'];
  if (e.what === 'bombsStarted') return [`Our spies report: ${nameOf(e.about)} has started to build atomic bombs. They can be ready this year and used next year.`, 'More atomic bombs of our own, military satellites or good relations can protect us.'];
  if (e.what === 'atomicBombs') return [`${nameOf(e.about)} has atomic bombs: we have seen them.`, 'An order to answer a strike, or peace, is the best protection.'];
  if (e.what === 'survival') return [`${nameOf(e.about)} attacked us and only our capital is left. This year we can use our atomic bombs to survive, without any penalty.`, 'It is allowed only as long as just the capital is left. You decide: give the order in the war plan.'];
  if (e.what === 'capital') return [`${nameOf(e.about)} holds ${missing} of our country. Only the wave of our capital is left.`, ...p.defence.filter((r) => r.war.enemy === e.about && r.war.helps === '').slice(0, 1).flatMap((r) => advice(r, p, nameOf).slice(0, 2)), 'If the capital falls, the war is lost.'];
  if (e.what === 'upkeep') return [`${missing} of the army's upkeep could not be paid, so that part of our forces is gone.`, 'Build no new forces until our income pays for those we have.'];
  if (e.what === 'soldiers') return [`${missing} of the soldiers our forces need are missing. Forces without soldiers do not fight.`, 'Put less money into ground forces: they need the most soldiers.'];
  if (e.what === 'supplies') return [`${missing} of the food or oil of our attack is missing. That lowers morale.`, 'Attack with fewer forces, stay at home for a year, or spend more on defence so that it can buy oil.'];
  return [`${missing} of the ${words(e.about).toLowerCase()} for new forces could not be bought.`, 'Put the money into forces that need less of it, or open own mines.'];
}

function popupsOf(p: PlayerView, nameOf: NameOf, open: () => void): Popup[] {
  const out: Popup[] = [];
  for (const [area, title] of [['war', 'Emergency in the war'], ['army', 'Emergency in the army']] as const) {
    const now = p.emergencies.filter((e) => e.area === area);
    if (now.length > 0) out.push({ title, lines: now.flatMap((e) => emergencyText(e, p, nameOf)), ends: 'Your Minister of Defence. I tell you again if it doubles or goes on for 5 years.', buttons: [['Go to the ministry', open], ['Close', () => {}]] });
  }
  const m = p.year?.migration;
  if (p.borders.ask && m) out.push({ title: 'Many people are coming', lines: [`Last year ${short(m.arrived)} people came to live here, ${percent(m.share)} of our people. That cost ${plain(m.points, 1)} happiness for the year. More people also mean more workers and a larger economy, but a lower quality of life for each. Shall we keep the doors open?`],
    ends: 'You can change this every year. I ask again in 5 years if it goes on.', buttons: [['Keep the doors open', () => orderBorders(null)], ['Close the doors', () => orderBorders('closed')]] });
  return out;
}

/** Shows what is urgent after a turn, one popup after another, or only that the person has lost (`lost` = the lines); closing a window changes nothing. `open` shows the own country with the ministry. */
export function showPopups(p: PlayerView | null, nameOf: NameOf, open: () => void, lost: string[] | null = null): void {
  const d = dialog();
  d.onclose = null;
  if (d.open) d.close();
  const waiting = lost !== null ? [{ title: 'You have lost', lines: lost, ends: 'You can go on watching this game, or start a new one.', buttons: [['Watch', () => {}]] } satisfies Popup] : p === null ? [] : popupsOf(p, nameOf, open);
  const show = (): void => {
    const x = waiting.shift();
    if (x === undefined) return;
    const title = document.createElement('h2');
    title.textContent = x.title;
    const text = x.lines.map((line) => { const el = document.createElement('p'); el.textContent = line; return el; });
    d.replaceChildren(title, ...text, group(...x.buttons.map(([name, press]) => {
      const b = document.createElement('button');
      b.textContent = name;
      b.onclick = () => { press(); d.close(); };
      return b;
    })), hint(x.ends));
    d.showModal();
  };
  d.onclose = () => { if (!d.open) show(); }; // the event of the close above can come when the first popup is already there
  if (waiting.length > 0) show();
}
