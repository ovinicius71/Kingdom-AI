import type { Npc, NpcId, World } from '../types';
import type { DecreeKind } from './types';

/** Quem executa cada tipo de decreto. */
export const RESPONSIBLE: Record<DecreeKind, NpcId> = {
  impostos: 'aldric',
  comprar_comida: 'aldric',
  cultura: 'campones',
  racionamento: 'chanceler',
  banquete: 'chanceler',
  construir: 'mestre_obras',
  reprimir: 'capitao_guarda',
};

/** O titular vivo; senão o chanceler vivo; senão ninguém. */
export function responsibleFor(world: World, kind: DecreeKind): Npc | null {
  const titular = world.npcs[RESPONSIBLE[kind]];
  if (titular?.alive) return titular;
  const chanceler = world.npcs.chanceler;
  return chanceler?.alive ? chanceler : null;
}
