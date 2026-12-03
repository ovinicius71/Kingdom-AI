import { expect, test } from 'vitest';
import { advanceClock } from '../clock';
import type { World } from '../types';
import { createWorld, stepWorld } from '../world';
import { dayIndex, formatSeason } from './calendar';
import { kingdomSatisfaction } from './satisfaction';

/** Avança o mundo, sem IA nem decretos, até o início do dia `day` (0 = Primavera dia 1). */
function runUntilDay(w: World, day: number, log?: string[]): void {
  let lastDay = -1;
  while (dayIndex(w) < day && !w.economy.gameOver) {
    stepWorld(w, advanceClock(w.clock, 1000));
    const d = dayIndex(w);
    if (log && d !== lastDay) {
      lastDay = d;
      const e = w.economy;
      log.push(`${formatSeason(w)}: comida ${Math.round(e.food)}, lavoura ${e.farm.state} ${e.farm.crop} ${Math.round(e.farm.growth)}% s${Math.round(e.farm.health)}, madeira ${Math.round(e.wood)}, tesouro ${Math.round(e.treasuryReal)}, vivos ${Object.values(w.npcs).filter((n) => n.alive).length}, satisf ${Math.round(kingdomSatisfaction(w))} ${e.stage}`);
    }
  }
}

test('sem planejamento, o primeiro inverno aperta', () => {
  const w = createWorld(7);
  const log: string[] = [];
  const t0 = Date.now();
  runUntilDay(w, 12, log); // fim do primeiro inverno (início da primavera seguinte)
  console.log(log.join('\n'));
  const deaths = w.events.filter((e) => e.kind === 'morte_fome').length;
  expect(w.economy.farm.lastHarvestCrop).not.toBeNull();
  expect(w.economy.food < 52 * 3 || deaths > 0 || w.economy.stage !== 'calmo').toBe(true);
  expect(Date.now() - t0).toBeLessThan(20_000);
}, 30_000);

test('com o ritmo de jogo calibrado, ninguém morre de fome antes do inverno (várias sementes)', () => {
  for (const seed of [7, 21, 3]) {
    const w = createWorld(seed);
    runUntilDay(w, 9); // dia 9 = primeiro dia de inverno
    expect(w.events.filter((e) => e.kind === 'morte_fome').length, `semente ${seed}`).toBe(0);
    expect(w.economy.farm.lastHarvestCrop, `semente ${seed}`).not.toBeNull();
  }
}, 60_000);
