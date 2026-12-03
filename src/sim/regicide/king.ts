import { emitEvent } from '../events';
import { distance, findLocation, locationAt, stepToward } from '../map';
import { aoLocal } from './presence';
import type { RoyalResult } from '../royal';
import type { GameMap, KingState, LocationId, Vec2, World } from '../types';

/** O trono: no meio da Sala do Trono (a planta do castelo não tem um tile de trono). */
export function THRONE_POS(world: World | { map: GameMap }): Vec2 {
  const r = world.map.locations.sala_do_trono.rect;
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

export function createKing(map: GameMap): KingState {
  return { alive: true, pos: THRONE_POS({ map }), destino: 'sala_do_trono', poisonAttempts: [] };
}

/** Para onde o rei anda dentro do destino: o trono, ou a entrada do local. */
function targetOf(world: World): Vec2 {
  const dest = world.king.destino;
  return dest === 'sala_do_trono' ? THRONE_POS(world) : world.map.locations[dest].entry;
}

/** O rei vai até um local e fica lá até a próxima ordem (vale com o jogo pausado). */
export function orderKingTo(world: World, query: string): RoyalResult {
  if (world.economy.gameOver || !world.king.alive) return { ok: false, error: 'O reinado acabou.' };
  const l = findLocation(world.map, query);
  if (!l) return { ok: false, error: `Local não encontrado: ${query}` };
  world.king.destino = l.id;
  return { ok: true };
}

export function stepKing(world: World, dtMs: number): void {
  const k = world.king;
  if (!k.alive || k.deposedBy) return;
  const t = targetOf(world);
  if (k.pos.x === t.x && k.pos.y === t.y) return;
  const r = stepToward(k.pos, t, dtMs);
  k.pos = r.pos;
  if (r.arrived && k.destino !== 'sala_do_trono') {
    const nome = world.map.locations[k.destino].name;
    emitEvent(world, { kind: 'visita_rei', actorId: 'rei', pos: { ...k.pos }, visibility: 'publico', importance: 6, description: `O rei veio ${aoLocal(nome)}` });
  }
}

export function kingArrived(world: World): boolean {
  const t = targetOf(world);
  return distance(world.king.pos, t) < 1e-6;
}

/** Onde o rei está (só depois de chegar); null enquanto anda ou se morreu. */
export function kingLocationId(world: World): LocationId | null {
  if (!world.king.alive || world.king.deposedBy || !kingArrived(world)) return null;
  return locationAt(world.map, world.king.pos)?.id ?? null;
}

export function kingInCastle(world: World): boolean {
  return kingLocationId(world) === 'sala_do_trono';
}
