// Seeded random numbers (Phase 2 step 2, sections 39, 42 rule 6, 53.1 and 53.2). Randomness decides only who
// chooses what and when; results always come from the math. One separate stream per purpose: drawing from one
// stream never changes another. The same seed always gives the same numbers.
//
// Generator: xoshiro128** (Blackman and Vigna, public domain). Each stream's starting state comes from the seed and
// the stream's name, mixed with the MurmurHash3 finalizer and expanded with SplitMix32.

/** The fixed list of random purposes. Any other name is refused. */
export const streamNames = [
  'aiStart', //        AI development model and system of government at the start (53.1)
  'greatPeople', //    when great people appear (53.1)
  'aiChoice', //       AI choices between options of similar value (53.1)
  'allianceAccept', // AI accepting alliance invitations (53.1)
  'discoveries', //    names and order of announced discoveries (53.1)
  'worldEvents', //    which world events happen and when (53.2)
] as const;

export type StreamName = (typeof streamNames)[number];

/** Four 32-bit words: one stream's current position. */
export type StreamState = [number, number, number, number];

/** Every stream's current position. Plain data: it is saved with the game state and resumes exactly. */
export type RandomState = Record<StreamName, StreamState>;

const TWO_32 = 2 ** 32;

function fmix32(h: number): number {
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** FNV-1a hash of a stream name. */
function hashName(name: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

function streamStart(seed: number, name: StreamName): StreamState {
  const lo = seed >>> 0;
  const hi = Math.floor(seed / TWO_32) >>> 0;
  let a = fmix32(hashName(name) ^ lo);
  a = fmix32(a ^ hi ^ 0x9e3779b9);
  const words: number[] = [];
  for (let i = 0; i < 4; i++) {
    a = (a + 0x9e3779b9) >>> 0; // SplitMix32
    words.push(fmix32(a));
  }
  if ((words[0] | words[1] | words[2] | words[3]) === 0) words[0] = 1; // xoshiro must not start from all zeros
  return words as StreamState;
}

/** Creates every stream from the seed (a whole number, 0 or more). */
export function newRandomState(seed: number): RandomState {
  if (!Number.isSafeInteger(seed) || seed < 0) throw new Error(`Seed must be a whole number, 0 or more: ${seed}`);
  const r = {} as RandomState;
  for (const name of streamNames) r[name] = streamStart(seed, name);
  return r;
}

function stream(r: RandomState, name: StreamName): StreamState {
  if (!(streamNames as readonly string[]).includes(name)) throw new Error(`Unknown random stream: ${name}`);
  return r[name];
}

const rotl = (x: number, k: number): number => (x << k) | (x >>> (32 - k));

/** Next 32-bit whole number (0 to 2^32 − 1) from one stream; moves that stream forward by one. */
export function nextUint32(r: RandomState, name: StreamName): number {
  const s = stream(r, name);
  const result = Math.imul(rotl(Math.imul(s[1], 5), 7), 9) >>> 0;
  const t = s[1] << 9;
  s[2] ^= s[0];
  s[3] ^= s[1];
  s[1] ^= s[2];
  s[0] ^= s[3];
  s[2] ^= t;
  s[3] = rotl(s[3], 11);
  for (let i = 0; i < 4; i++) s[i] >>>= 0;
  return result;
}

/** A number from 0 up to (not including) 1. */
export function nextFloat(r: RandomState, name: StreamName): number {
  return nextUint32(r, name) / TWO_32;
}

/** A whole number from min to max, both included, with no bias. */
export function nextInt(r: RandomState, name: StreamName, min: number, max: number): number {
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || max < min) throw new Error(`Bad range: ${min}..${max}`);
  const n = max - min + 1;
  if (n > TWO_32) throw new Error(`Range too large: ${min}..${max}`);
  const limit = Math.floor(TWO_32 / n) * n;
  let x = nextUint32(r, name);
  while (x >= limit) x = nextUint32(r, name);
  return min + (x % n);
}

/** One item from a non-empty list. */
export function pick<T>(r: RandomState, name: StreamName, items: readonly T[]): T {
  if (items.length === 0) throw new Error('Cannot pick from an empty list');
  return items[nextInt(r, name, 0, items.length - 1)];
}

/** True with the given probability (0 to 1). */
export function chance(r: RandomState, name: StreamName, probability: number): boolean {
  if (!(probability >= 0 && probability <= 1)) throw new Error(`Probability must be 0 to 1: ${probability}`);
  return nextFloat(r, name) < probability;
}
