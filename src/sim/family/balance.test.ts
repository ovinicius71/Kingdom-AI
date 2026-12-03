import { expect, test } from 'vitest';
import { advanceClock } from '../clock';
import { dayIndex } from '../economy/calendar';
import type { World } from '../types';
import { createWorld, stepWorld } from '../world';

function run(seed: number, nascimentos: boolean): World {
  const w = createWorld(seed);
  // "sem nascimentos": ninguém está em idade fértil (a idade não pesa em mais nada)
  if (!nascimentos) for (const n of Object.values(w.npcs)) if (n.sexo === 'f') n.age = Math.max(n.age, 50);
  while (dayIndex(w) < 12 && !w.economy.gameOver) stepWorld(w, advanceClock(w.clock, 1000));
  return w;
}
const mortesFome = (w: World) => w.events.filter((e) => e.kind === 'morte_fome').length;

test('em 12 dias sem ação do rei, a população não passa de 70 e os nascimentos não matam de fome', () => {
  for (const seed of [7, 21, 3]) {
    const com = run(seed, true);
    const sem = run(seed, false);
    const vivos = Object.values(com.npcs).filter((n) => n.alive).length;
    expect(vivos, `semente ${seed}`).toBeLessThanOrEqual(70);
    expect(mortesFome(com), `semente ${seed}`).toBeLessThanOrEqual(mortesFome(sem) + 1);
  }
}, 120_000);
