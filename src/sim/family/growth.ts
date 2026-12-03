import { gameMinutes } from '../clock';
import { emitEvent } from '../events';
import { withRng } from '../rng';
import type { Npc, World } from '../types';
import { firstName } from './births';
import { isConsort, isRoyal } from './couples';
import { ADULT_AGE, isChild, parentsOf } from './people';

/** Uma criança vira adulta em 1 ano de jogo (12 dias). */
export const CRESCER_MIN = 12 * 1440;
/** O que uma criança com mente pode fazer. */
export const CHILD_ACTIONS: readonly string[] = ['ir_a', 'comer', 'descansar', 'conversar_com', 'elogiar', 'insultar', 'fazer_as_pazes', 'dar_presente', 'pedir_audiencia'];
const NOBRES = new Set(['chanceler', 'aldric', 'nobre_ambicioso', 'irmao_rei', 'filha_rei']);

const isNoble = (world: World, n: Npc) => NOBRES.has(n.id) || isRoyal(n.id) || isConsort(world, n.id) || n.role === 'jovem da corte';

/** A casa comum com menos moradores (para o jovem do povo sair da casa dos pais). */
function emptiestHouse(world: World): string | null {
  const count = new Map<string, number>();
  for (const l of Object.values(world.map.locations)) if (l.kind === 'casa') count.set(l.id, 0);
  for (const n of Object.values(world.npcs)) if (n.alive && count.has(n.home)) count.set(n.home, count.get(n.home)! + 1);
  return [...count.entries()].sort((a, b) => a[1] - b[1])[0]?.[0] ?? null;
}

function growUp(world: World, n: Npc): void {
  const pais = parentsOf(world, n);
  n.age = ADULT_AGE;
  const primeiro = firstName(n);
  if (pais.some((p) => isNoble(world, p))) {
    n.role = 'jovem da corte';
    n.workplace = 'sala_do_trono';
  } else {
    const modelo = pais.length ? withRng(world, (r) => r.pick(pais)) : null;
    n.role = modelo?.role ?? 'camponês';
    n.workplace = modelo?.workplace ?? 'fazendas';
    n.home = emptiestHouse(world) ?? n.home;
  }
  n.name = n.mind ? primeiro : `${primeiro} (${n.role})`;
  emitEvent(world, { kind: 'cresceu', actorId: n.id, pos: { ...n.pos }, visibility: 'publico', importance: 4, description: `${n.name} cresceu` });
}

/** Uma hora: as crianças envelhecem (16 anos em CRESCER_MIN) e, ao fim, viram adultas. */
export function hourlyGrowth(world: World): void {
  const now = gameMinutes(world.clock);
  for (const n of Object.values(world.npcs)) {
    if (!n.alive || !isChild(n) || n.nasceuMin === undefined) continue;
    const t = now - n.nasceuMin;
    if (t >= CRESCER_MIN) growUp(world, n);
    else n.age = Math.floor((ADULT_AGE * t) / CRESCER_MIN);
  }
}
