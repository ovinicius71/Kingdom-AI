import { expect, test } from 'vitest';
import { advanceClock } from '../clock';
import { dayIndex } from '../economy/calendar';
import type { World } from '../types';
import { createWorld, stepWorld } from '../world';

/** Só simulação (sem IA nem ações do rei) até o início do dia `day`. */
function runUntilDay(w: World, day: number, each?: (w: World) => void): void {
  while (dayIndex(w) < day && !w.economy.gameOver) {
    each?.(w);
    stepWorld(w, advanceClock(w.clock, 1000));
  }
}

test('sem o rei fazer nada, ninguém mata o rei antes do dia 5 (várias sementes)', () => {
  for (const seed of [7, 21, 3]) {
    const w = createWorld(seed);
    runUntilDay(w, 5);
    expect(w.king.alive, `semente ${seed}: ${w.economy.gameOver?.reason}`).toBe(true);
  }
}, 60_000);

test('em desespero extremo o rei pode morrer, mas sempre por alguém de verdade', () => {
  const w = createWorld(7);
  const desespero = (x: World) => {
    for (const n of Object.values(x.npcs)) {
      if (n.mind) continue;
      n.satisfacao = 0;
      n.needs.fome = Math.max(n.needs.fome, 95);
    }
  };
  runUntilDay(w, 5, desespero);
  expect(w.events.some((e) => e.kind === 'tentativa_regicidio' || e.kind === 'regicidio')).toBe(true);
  if (!w.king.alive) expect(w.npcs[w.king.killedBy!]).toBeDefined();
}, 60_000);
