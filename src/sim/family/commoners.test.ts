import { beforeEach, expect, test } from 'vitest';
import { GAME_MS_PER_HOUR } from '../clock';
import type { World } from '../types';
import { createWorld } from '../world';
import { dailyCommonerCouples } from './commoners';
import { coupleOf } from './couples';

let w: World;
beforeEach(() => {
  w = createWorld(1);
});
const solteiros = () => Object.values(w.npcs).filter((n) => !n.mind && n.age >= 16 && !coupleOf(w, n.id));

test('o povo forma casais aos poucos (sexo oposto), e casa depois de 2 dias', () => {
  const antes = w.couples.length;
  let rolls = 0;
  dailyCommonerCouples(w, () => (rolls++ === 0 ? 0.01 : 0.99));
  expect(w.couples.length).toBe(antes + 1);
  const c = w.couples.at(-1)!;
  expect(c.estado).toBe('namorando');
  const [a, b] = [w.npcs[c.aId], w.npcs[c.bId]];
  expect(a.mind ?? b.mind).toBeNull();
  expect(a.sexo).not.toBe(b.sexo);
  w.clock.simMs += 24 * GAME_MS_PER_HOUR;
  dailyCommonerCouples(w, () => 0.99);
  expect(c.estado).toBe('namorando');
  w.clock.simMs += 24 * GAME_MS_PER_HOUR;
  dailyCommonerCouples(w, () => 0.99);
  expect(c.estado).toBe('casados');
  expect(a.home).toBe(b.home);
});

test('mentes e crianças ficam de fora', () => {
  for (const n of solteiros()) n.age = 10;
  const antes = w.couples.length;
  dailyCommonerCouples(w, () => 0.01);
  expect(w.couples.length).toBe(antes);
  expect(w.couples.some((c) => w.npcs[c.aId].mind || w.npcs[c.bId].mind)).toBe(false);
});
