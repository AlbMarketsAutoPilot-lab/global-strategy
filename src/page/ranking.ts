// The ranking by the fair score (Phase 12 step 5e-4, section 54): the first ten, the played country and the chosen one. The parts are shown
// only where they are known. It decides no victory yet.
import { scoreParts } from '../game/score.ts';
import type { PositionView } from './messages.ts';
import { heading, plain, words } from './text.ts';

const shown = 10;

export function drawRanking(box: HTMLElement, now: PositionView, before: PositionView | null, selected: string, nameOf: (id: string) => string, choose: (id: string) => void): void {
  if (now.ranking.length === 0) return box.replaceChildren();
  const mine = now.player?.id;
  const rows = now.ranking.filter((x) => x.place <= shown || x.id === selected || x.id === mine);
  const t = document.createElement('table');
  const head = t.createTHead().insertRow();
  // When somebody plays only the own parts are known: one line below the table instead of four empty columns. A phone has no room for the
  // columns, so the line also stands there for the chosen country.
  const parts = mine === undefined ? scoreParts : [];
  for (const name of ['', 'Country', 'Score', ...parts.map(words)]) {
    const th = document.createElement('th');
    th.scope = 'col';
    th.textContent = name;
    head.append(th);
  }
  const body = t.createTBody();
  for (const x of rows) {
    const r = body.insertRow();
    r.classList.toggle('selected', x.id === selected);
    const was = before?.ranking.find((y) => y.id === x.id)?.place;
    const up = was === undefined ? 0 : was - x.place;
    r.insertCell().textContent = String(x.place);
    const b = document.createElement('button');
    b.textContent = `${nameOf(x.id)}${x.id === mine ? ' (you)' : ''}`;
    b.onclick = () => choose(x.id);
    if (up !== 0) {
      const s = document.createElement('small');
      s.textContent = ` ${up > 0 ? '▲' : '▼'}${Math.abs(up)}`;
      b.append(s);
    }
    r.insertCell().append(b);
    r.insertCell().textContent = plain(x.score, 1);
    for (const k of parts) r.insertCell().textContent = plain(x.parts?.[k] ?? 0);
  }
  const about = mine ?? selected;
  const own = now.ranking.find((x) => x.id === about)?.parts;
  const note = document.createElement('div');
  note.className = 'hint';
  note.textContent = `${own ? `${about === mine ? 'Your score' : nameOf(about)}: ${scoreParts.map((k) => `${words(k).toLowerCase()} ${plain(own[k])}`).join(', ')}. ` : ''}0 to 100 against the best country in the world. Economy counts total GDP and GDP per person half each; relations count the countries with a relation of 50 or more.`;
  box.replaceChildren(heading('Ranking'), t, note);
}
