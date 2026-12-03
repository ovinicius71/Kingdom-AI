import { hourOfDay } from '../clock';
import type { LocationId, Npc, World } from '../types';
import { kingLocationId } from './king';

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

export function isBodyguard(world: World, n: Npc): boolean {
  return world.economy.cargos.guarda_costas === n.id;
}

export function bodyguardOf(world: World): Npc | null {
  const id = world.economy.cargos.guarda_costas;
  return id ? (world.npcs[id] ?? null) : null;
}

/** Onde o guarda-costas dorme: perto do rei (no castelo, ou onde o rei estiver). */
export function bodyguardBed(world: World): LocationId {
  return kingLocationId(world) ?? 'sala_do_trono';
}

/**
 * De serviço ao lado do rei agora: escalado no turno da hora, ou o guarda-costas de dia
 * (à noite ele dorme perto do rei). Precisa estar livre e o rei vivo no trono.
 */
export function onDuty(world: World, npc: Npc): boolean {
  if (!npc.alive || npc.status !== 'livre' || !world.king.alive || world.king.deposedBy) return false;
  if (isBodyguard(world, npc) && shiftNow(world) === 'dia') return true;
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
