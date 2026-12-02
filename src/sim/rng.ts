export interface Rng {
  /** Número em [0, 1). */
  next(): number;
  int(min: number, maxInclusive: number): number;
  pick<T>(arr: readonly T[]): T;
  /** Estado atual; createRng(state()) continua a mesma sequência. */
  state(): number;
}

/** RNG determinístico (mulberry32). */
export function createRng(seed: number): Rng {
  let s = seed >>> 0;
  const next = (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    state: () => s,
  };
}

/** Usa a RNG guardada num objeto (ex.: World) e grava o estado de volta. */
export function withRng<T>(holder: { rngState: number }, fn: (r: Rng) => T): T {
  const r = createRng(holder.rngState);
  const out = fn(r);
  holder.rngState = r.state();
  return out;
}
