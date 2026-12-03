import { hourOfDay } from '../clock';
import type { Npc, World } from '../types';

export type Turno = 'dia' | 'noite';

/** Distância (tiles) até o rei em que a escolta conta como presente. */
export const ESCOLTA_RAIO = 3;

/** Soldados e a capitã. */
export function isGuard(n: Npc): boolean {
  return n.role === 'soldado' || n.id === 'capitao_guarda';
}

/** Turno da guarda agora: dia das 6h às 18h, noite no resto. */
export function shiftNow(world: World): Turno {
  const h = hourOfDay(world.clock);
  return h >= 6 && h < 18 ? 'dia' : 'noite';
}

/** De serviço ao lado do rei agora (escalado no turno da hora, livre, com rei no trono). */
export function onDuty(world: World, npc: Npc): boolean {
  if (!npc.alive || npc.status !== 'livre' || !world.king.alive || world.king.deposedBy) return false;
  const t = world.economy.escala[npc.id];
  return t !== undefined && t === shiftNow(world);
}

/** Escala inicial: o primeiro soldado no dia, o segundo na noite (a capitã fica no quartel). */
export function initialShifts(npcs: Npc[]): Record<string, Turno> {
  const [dia, noite] = npcs.filter((n) => n.role === 'soldado');
  const out: Record<string, Turno> = {};
  if (dia) out[dia.id] = 'dia';
  if (noite) out[noite.id] = 'noite';
  return out;
}
