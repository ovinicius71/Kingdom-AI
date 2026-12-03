import { gameMinutes } from '../clock';
import { withRng } from '../rng';
import type { Npc, World } from '../types';
import { coupleOf, marry, startDating } from './couples';
import { canRomance } from './people';

export const CASAL_POVO_CHANCE = 0.03;
/** Namoro do povo vira casamento depois deste tempo. */
export const NAMORO_POVO_MIN = 2 * 1440;

const single = (world: World, n: Npc) => !n.mind && canRomance(n) && !coupleOf(world, n.id);

/** Às 18h: alguns solteiros do povo começam a namorar; namoros de 2 dias viram casamento. */
export function dailyCommonerCouples(world: World, roll: () => number = () => withRng(world, (r) => r.next())): void {
  const now = gameMinutes(world.clock);
  for (const c of [...world.couples]) {
    const [a, b] = [world.npcs[c.aId], world.npcs[c.bId]];
    if (c.estado === 'namorando' && !a?.mind && !b?.mind && now - c.desdeMin >= NAMORO_POVO_MIN && a && b) marry(world, a, b, { arranjado: false });
  }
  for (const n of Object.values(world.npcs)) {
    if (!single(world, n) || roll() >= CASAL_POVO_CHANCE) continue;
    const opcoes = Object.values(world.npcs).filter((o) => o !== n && o.sexo !== n.sexo && single(world, o));
    if (!opcoes.length) continue;
    const par = withRng(world, (r) => r.pick(opcoes));
    startDating(world, n, par);
  }
}
