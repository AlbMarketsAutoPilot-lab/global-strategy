// Numbers, words and tables of the test page.

export const minus = (text: string): string => text.replace('-', '−');
export const plain = (n: number, digits = 0): string => minus(n.toLocaleString('en', { minimumFractionDigits: digits, maximumFractionDigits: digits }));
/** 1,234 billion, 12.3 billion, 45.6 million. */
export function short(n: number): string {
  const size = Math.abs(n);
  if (size >= 1e9) return `${plain(n / 1e9, size >= 1e11 ? 0 : 1)} bn`;
  if (size >= 1e6) return `${plain(n / 1e6, size >= 1e8 ? 0 : 1)} m`;
  return plain(n);
}
export const percent = (share: number): string => `${plain(share * 100, 1)}%`;
export const signed = (n: number, text: string): string => (n > 0 ? `+${text}` : text);
/** Change since last turn in %, or in points for shares and scores; '' when there is nothing to compare. */
export function change(is: number, was: number | undefined, kind: 'percent' | 'points' | 'share'): string {
  if (was === undefined || (kind === 'percent' && was <= 0)) return '';
  const by = kind === 'percent' ? (is / was - 1) * 100 : kind === 'share' ? (is - was) * 100 : is - was;
  const rounded = Math.round(by * 10) / 10 || 0;
  return `${signed(rounded, plain(rounded, 1))}${kind === 'percent' ? '%' : ''}`;
}
/** Names that say more than their key. */
const names: Record<string, string> = { space: 'Military space', satellites: 'Civil satellites', milSatellites: 'Military satellites', bombsStarted: 'Atomic bombs started',
  oilKbd: 'Oil', ironOreKt: 'Iron ore', copperKt: 'Copper', bauxiteKt: 'Bauxite', rareEarthsT: 'Rare earths', lithiumT: 'Lithium' };
export const words = (key: string): string => {
  if (names[key] !== undefined) return names[key];
  const text = key.replace(/[A-Z]/g, (c) => ` ${c.toLowerCase()}`);
  return text[0].toUpperCase() + text.slice(1);
};

export function table(rows: [string, string, string?][]): HTMLTableElement {
  const t = document.createElement('table');
  for (const [name, value, changed] of rows) {
    const r = t.insertRow();
    const th = document.createElement('th');
    th.textContent = name;
    r.append(th);
    r.insertCell().textContent = value;
    if (changed !== undefined) {
      const c = r.insertCell();
      c.className = 'change';
      c.textContent = changed;
    }
  }
  return t;
}
export const heading = (text: string): HTMLElement => {
  const h = document.createElement('h3');
  h.textContent = text;
  return h;
};
