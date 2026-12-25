// The scene after a turn (Phase 12 step 5b): for about 2 seconds planes fly in a bombing campaign, ships carry troops across the sea and
// the armies move to the new front. It shows only what everyone saw of the battle, and it changes nothing in the game.
import { icons, nearest, type Marker } from './armies.ts';
import { capitals } from './capitals.ts';
import type { WarView } from './messages.ts';
import { make } from './svg.ts';
import { drawMarkers, drawWaves } from './warmap.ts';
import { wavesOf } from './waves.ts';

const length = 2000;
type Point = readonly [number, number];
const between = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/** 0 to 1 between two moments of the scene (shares of its length), slow at both ends. */
const during = (t: number, from: number, to: number): number => {
  const x = Math.max(0, Math.min(1, (t - from) / (to - from)));
  return x * x * (3 - 2 * x);
};

/** Three planes or ships on their way, one behind the other; planes point the way they fly. */
function group(icon: 'air' | 'sea', a: Point, b: Point, t: number, pixel: number): SVGElement[] {
  const angle = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI + 45; // the plane of the icon flies to the upper right
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const long = Math.hypot(dx, dy) || 1;
  return [0, 1, 2].map((i) => {
    const way = during(t, i * 0.06, 0.6 + i * 0.06);
    const [x, y] = between(a, b, way);
    const aside = (i - 1) * 13 * pixel;
    const seen = Math.min(1, way * 8, (1 - way) * 8);
    return make('g', { transform: `translate(${x - (dy / long) * aside} ${y + (dx / long) * aside}) scale(${pixel})${icon === 'air' ? ` rotate(${angle})` : ''} translate(-12 -12)`, opacity: seen, 'data-moving': icon }, icons[icon]());
  });
}

/** Plays the scene from the old markers to the new ones; `done` is called at its end. Returns how to stop it earlier. */
export function playScene(layer: SVGGElement, from: readonly WarView[], to: readonly WarView[], old: readonly Marker[], now: readonly Marker[], selected: string, pixel: number, done: () => void): () => void {
  let frame = 0;
  let start = 0;
  const step = (time: number): void => {
    if (start === 0) start = time;
    const t = (time - start) / length;
    if (t >= 1) return done();
    const moved = during(t, 0.3, 0.95);
    drawWaves(layer, to.map((w, i) => ({ ...w, front: from[i].front + (w.front - from[i].front) * moved })), selected, pixel);
    const markers = now.map((m, i): Marker => ({ ...m, front: between(old[i].front, m.front, moved), tags: m.tags.map((x, k) => ({ ...x, at: between(old[i].tags[k].at, x.at, moved) })) }));
    const extra = to.flatMap((w) => {
      const out: SVGElement[] = [];
      for (const id of w.battle?.bombing ?? []) {
        const enemy = id === w.attacker ? w.defender : w.attacker;
        const tag = old.find((m) => m.war === `${w.attacker}|${w.defender}`)?.tags.find((x) => x.id === id);
        if (tag) out.push(...group('air', tag.at, [nearest(capitals[enemy].x, enemy, id, tag.at[0]), capitals[enemy].y], t, pixel));
      }
      const id = w.battle?.crossed;
      if (id) {
        const enemy = id === w.attacker ? w.defender : w.attacker;
        const [home, coast] = [wavesOf(id, enemy).meet, wavesOf(enemy, id).meet];
        out.push(...group('sea', [nearest(home[0], id, enemy, coast[0]), home[1]], coast, t, pixel));
      }
      return out;
    });
    drawMarkers(layer, markers, pixel, extra);
    frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
  return () => cancelAnimationFrame(frame);
}
