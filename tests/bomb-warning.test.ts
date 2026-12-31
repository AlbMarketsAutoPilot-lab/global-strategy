// The minister's questions before a person orders atomic bombs, or a war on a country whose land would go to somebody else (owner, 25 December 2026; section 48).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { askAttack, askBombs, attackWarning, bombWarning } from '../src/page/bomb-warning.ts';
import type { PlayerView } from '../src/page/messages.ts';

const atomic = (survival: boolean): PlayerView['atomic'] => ({ survival, survivalOn: [], now: 3, goal: 3, problem: '', price: 1, upkeep: 1, researching: false, retaliation: 0,
  penalty: { relation: 91, relationTurns: 32, happiness: 63, happinessTurns: 14, sanctionTurns: 12 } });

test('a first use shows its whole price with the numbers of the settings', () => {
  const w = bombWarning(atomic(false), 'France');
  const all = w.price.join('\n');
  for (const part of ['trades with us for 12 years', 'foreign uranium', 'alliances end', 'Nobody protects us', '91 points, for 32 years', '63 points for 14 years', 'by diplomacy or by culture', 'strike back']) assert.ok(all.includes(part), part);
  assert.match(w.title, /France/);
  assert.match(w.question, /still sure/);
  assert.match(w.after, /Only an answer costs nothing/);
  assert.ok(!all.includes('beside'));
});

test('the last stand has no price, but the question stays', () => {
  const w = bombWarning(atomic(true), 'France');
  assert.match(w.intro, /without any penalty/);
  assert.equal(w.price.length, 1);
  assert.match(w.price[0], /strike back/);
  assert.match(w.question, /still sure/);
});

test('step 9: the partner of the target can strike back too, and our own helpers leave after a first use, not in the last stand', () => {
  const others = { partners: ['Spain'], helpers: ['Italy'] };
  const first = bombWarning(atomic(false), 'France', others).price.join('\n');
  assert.match(first, /Spain fights beside France and can strike back too/);
  assert.match(first, /alliances end\. Italy no longer helps us/);
  const last = bombWarning(atomic(true), 'France', others).price;
  assert.equal(last.length, 2);
  assert.ok(!last.join().includes('Italy'));
});

test('step 9b: before an attack on a country with an older war he says who gets the land and what a defeat costs', () => {
  const w = attackWarning({ years: 0, morale: 0.12, lasts: 9 }, 'Austria', 'Italy');
  const all = [w.intro, ...w.price].join('\n');
  for (const part of ['Austria is already at war with Italy', 'Italy gets the whole country', 'We get nothing', '12% less morale for 9 years', 'Only a tribute']) assert.ok(all.includes(part), part);
  assert.match(w.question, /still sure/);
});

test('only a yes orders the bombs or declares the war', () => {
  type Fake = { tag: string; text: string; parts: Fake[]; onclick: () => void; [k: string]: unknown };
  const make = (tag: string): Fake => {
    const el = { tag, parts: [], onclick: () => {}, append(...x: Fake[]) { el.parts.push(...x); }, replaceChildren(...x: Fake[]) { el.parts = x; } } as unknown as Fake;
    Object.defineProperty(el, 'textContent', { set(t: string) { el.text = t; } });
    return el;
  };
  const dialog = make('dialog');
  dialog.showModal = () => {};
  dialog.close = () => { (dialog.onclose as () => void)(); };
  const before = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: make, getElementById: () => dialog } });
  try {
    for (const [press, ordered] of [['No, cancel the order', 0], ['Yes, use them', 1], ['', 0]] as const) {
      let [yes, closed] = [0, 0];
      askBombs(atomic(false), 'France', () => { yes++; }, () => { closed++; });
      const buttons = dialog.parts[dialog.parts.length - 1].parts;
      assert.deepEqual(buttons.map((b) => b.text), ['No, cancel the order', 'Yes, use them']);
      if (press === '') (dialog.close as () => void)(); else buttons.find((b) => b.text === press)?.onclick();
      assert.deepEqual([yes, closed], [ordered, 1], press);
    }
    for (const [press, ordered] of [['No, cancel the order', 0], ['Yes, declare war', 1], ['', 0]] as const) {
      let [yes, closed] = [0, 0];
      askAttack({ years: 0, morale: 0.1, lasts: 10 }, 'Austria', 'Italy', () => { yes++; }, () => { closed++; });
      const buttons = dialog.parts[dialog.parts.length - 1].parts;
      if (press === '') (dialog.close as () => void)(); else buttons.find((b) => b.text === press)?.onclick();
      assert.deepEqual([yes, closed], [ordered, 1], press);
    }
  } finally {
    if (before) Object.defineProperty(globalThis, 'document', before); else delete (globalThis as { document?: unknown }).document;
  }
});
