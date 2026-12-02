import { expect, test } from 'vitest';
import { createRng } from './rng';

test('mesma seed, mesma sequência', () => {
  const a = createRng(42), b = createRng(42);
  expect([a.next(), a.next(), a.next()]).toEqual([b.next(), b.next(), b.next()]);
});

test('int respeita limites inclusivos', () => {
  const r = createRng(1);
  const seen = new Set<number>();
  for (let i = 0; i < 1000; i++) {
    const v = r.int(3, 5);
    expect(v).toBeGreaterThanOrEqual(3);
    expect(v).toBeLessThanOrEqual(5);
    seen.add(v);
  }
  expect(seen.size).toBe(3);
});

test('state permite retomar', () => {
  const a = createRng(7);
  a.next();
  const b = createRng(a.state());
  expect(b.next()).toBe(a.next());
});

test('pick escolhe um elemento do array', () => {
  const r = createRng(3);
  expect(['a', 'b', 'c']).toContain(r.pick(['a', 'b', 'c']));
});
