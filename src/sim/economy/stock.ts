import { onLeaveKingdom } from '../family/couples';
import { presenceFactor } from '../regicide/presence';
import { gameMinutes } from '../clock';
import { emitEvent, witnessesOf } from '../events';
import { locationAt } from '../map';
import { addMemory } from '../memory';
import type { Npc, World } from '../types';
import { buildingEffect } from './buildings';
import { dayIndex, seasonOf } from './calendar';

export const MEAL_NO_FOOD_MEMORY_COOLDOWN_MIN = 360;
export const STARVATION_DEATH_MIN = 2 * 1440;
export const FOOD_DECAY = 0.01;
export const FOOD_DECAY_CELEIRO = 0.002;
export const WOOD_PER_PERSON_WINTER = 0.3;
export const WOOD_HARSH = 0.6;
export const WOOD_HARSH_DEPOSITO = 0.45;

export function rationingActive(world: World): boolean {
  const e = world.economy;
  return e.rationing && (!e.rationAlternate || dayIndex(world) % 2 === 0);
}

/** Come do celeiro do reino. Retorna false (e lembra, sem spam) se não houver comida suficiente. */
export function eatFromGranary(world: World, npc: Npc, atMarket: boolean): boolean {
  const eco = world.economy;
  const ration = rationingActive(world);
  const need = (npc.needs.fome / 100) * (ration ? 0.5 : 1);
  const now = gameMinutes(world.clock);
  if (need > 0 && eco.food < need) {
    npc.lastFailedMealMin = now;
    if (npc.lastNoFoodMemoryMin === undefined || now - npc.lastNoFoodMemoryMin >= MEAL_NO_FOOD_MEMORY_COOLDOWN_MIN) {
      npc.lastNoFoodMemoryMin = now;
      addMemory(world, npc, { timeMin: now, text: 'Não havia comida', importance: 4, source: 'vivido' });
    }
    return false;
  }
  eco.food -= need;
  npc.lastFailedMealMin = undefined;
  npc.needs.fome = ration ? npc.needs.fome / 2 : 0;
  if (atMarket && npc.purse >= 1) {
    const padeira = world.npcs.padeira;
    if (padeira?.alive && padeira !== npc) {
      npc.purse -= 1;
      padeira.purse += 1;
    }
  }
  return true;
}

/** Chamado a cada hora: quem passa 2 dias com fome em 100 morre. */
export function checkStarvation(world: World, npc: Npc): void {
  if (!npc.alive) return;
  const now = gameMinutes(world.clock);
  if (npc.needs.fome < 100) {
    npc.starvingSinceMin = undefined;
    return;
  }
  npc.starvingSinceMin ??= now;
  if (now - npc.starvingSinceMin < STARVATION_DEATH_MIN) return;
  npc.alive = false;
  onLeaveKingdom(world, npc);
  npc.task = null;
  const ev = emitEvent(world, {
    kind: 'morte_fome',
    actorId: npc.id,
    pos: { ...npc.pos },
    visibility: 'publico',
    importance: 8,
    description: `${npc.name} morreu de fome`,
  });
  for (const id of witnessesOf(world, ev)) world.npcs[id].heardStarvationAtMin = now;
}

/** 06:00: comida apodrece um pouco; no inverno, as casas queimam lenha. */
export function dailyStock(world: World): void {
  const eco = world.economy;
  const decay = FOOD_DECAY - (FOOD_DECAY - FOOD_DECAY_CELEIRO) * buildingEffect(world, 'celeiro');
  eco.food *= 1 - decay;

  if (seasonOf(world) !== 'inverno') {
    eco.coldToday = false;
    return;
  }
  const perPerson = eco.harshWinter ? WOOD_HARSH - (WOOD_HARSH - WOOD_HARSH_DEPOSITO) * buildingEffect(world, 'deposito') : WOOD_PER_PERSON_WINTER;
  const alive = Object.values(world.npcs).filter((n) => n.alive).length;
  const need = alive * perPerson;
  if (eco.wood >= need) {
    eco.wood -= need;
    eco.coldToday = false;
  } else {
    eco.wood = 0;
    eco.coldToday = true;
  }
}

/** Quem trabalha no local do próprio cargo, agora (fase performing). */
export function workingAt(world: World, role: string | string[], locationId: string): number {
  const roles = Array.isArray(role) ? role : [role];
  return presenceFactor(world, locationId) * Object.values(world.npcs).filter(
    (n) => n.alive && roles.includes(n.role) && n.task?.action.tipo === 'trabalhar' && n.task.phase === 'performing' && locationAt(world.map, n.pos)?.id === locationId,
  ).length;
}

export function hourlyWood(world: World): void {
  world.economy.wood += workingAt(world, 'lenhador', 'floresta');
}
