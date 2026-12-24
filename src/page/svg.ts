// Making parts of the map picture.
export const make = <K extends keyof SVGElementTagNameMap>(name: K, attributes: Record<string, string | number>, ...inside: SVGElement[]): SVGElementTagNameMap[K] => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [k, v] of Object.entries(attributes)) e.setAttribute(k, String(v));
  e.append(...inside);
  return e;
};
