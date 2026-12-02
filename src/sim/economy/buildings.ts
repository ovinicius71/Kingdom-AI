import type { World } from '../types';
import type { BuildingId } from './types';

/** 0 se a construção não está pronta; senão o efeito dela (0..1, menor se houve desvio). */
export function buildingEffect(world: World, id: BuildingId): number {
  const b = world.economy.buildings[id];
  return b?.done ? b.effect : 0;
}
