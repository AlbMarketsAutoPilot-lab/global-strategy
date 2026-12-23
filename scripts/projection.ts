// The map projection of the test page, for shapes-build.ts and capitals-build.ts.

/** Width of the whole map. */
export const WIDTH = 4000;

/** Equal Earth projection (Šavrič, Patterson, Jenny 2018); longitude 180 is at x = 2.7066, the poles at y = ±1.3173. */
export function project(lon: number, lat: number): [number, number] {
  const t = Math.asin((Math.sqrt(3) / 2) * Math.sin((lat * Math.PI) / 180));
  const t2 = t * t;
  const t6 = t2 * t2 * t2;
  const x = (2 * Math.sqrt(3) * ((lon * Math.PI) / 180) * Math.cos(t)) / (3 * (9 * 0.003796 * t6 * t2 + 7 * 0.000893 * t6 - 3 * 0.081106 * t2 + 1.340264));
  const y = t * (0.003796 * t6 * t2 + 0.000893 * t6 - 0.081106 * t2 + 1.340264);
  const scale = WIDTH / 2 / 2.7066;
  return [x * scale + WIDTH / 2, (1.3173 - y) * scale];
}
