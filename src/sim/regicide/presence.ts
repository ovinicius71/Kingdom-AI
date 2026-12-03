import { locationAt } from '../map';
import { adjustRelation } from '../relations';
import type { World } from '../types';
import { kingLocationId } from './king';

/** Fator de trabalho de quem trabalha onde o rei está. */
export const PRESENCA_TRABALHO = 1.25;

/** Local onde a presença do rei conta (fora do castelo, já chegado). */
export function kingVisitLocation(world: World): string | null {
  const l = kingLocationId(world);
  return l && l !== 'sala_do_trono' ? l : null;
}

/** Multiplicador de trabalho num local (1,25 se o rei está lá). */
export function presenceFactor(world: World, locationId: string): number {
  return kingVisitLocation(world) === locationId ? PRESENCA_TRABALHO : 1;
}

/** "à Praça", "ao Mercado", "às Fazendas". */
export function aoLocal(nome: string): string {
  const first = nome.split(' ')[0];
  if (first.endsWith('as')) return `às ${nome}`;
  if (first === 'Mercado' || first === 'Quartel') return `ao ${nome}`;
  return `à ${nome}`;
}

/** Uma hora de jogo com o rei de visita: o povo do lugar se anima (menos em tempo de protesto). */
export function hourlyPresence(world: World): void {
  const loc = kingVisitLocation(world);
  if (!loc) return;
  const agitado = world.economy.stage === 'protesto' || world.economy.stage === 'revolta';
  for (const n of Object.values(world.npcs)) {
    if (!n.alive || n.status !== 'livre' || locationAt(world.map, n.pos)?.id !== loc) continue;
    n.satisfacao = Math.min(100, n.satisfacao + (agitado ? 1 : 3));
    if (!agitado) adjustRelation(n, 'rei', { afinidade: 2 });
  }
}
