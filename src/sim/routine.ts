import { GAME_MS_PER_HOUR, gameMinutes, hourOfDay } from './clock';
import { bodyguardBed, isBodyguard, onDuty } from './regicide/guard';
import { withRng } from './rng';
import type { Npc, PlannedAction, World } from './types';

export const HUNGER_PER_GAME_HOUR = 100 / 24;
export const ENERGY_LOSS_PER_GAME_HOUR = 100 / 16;
export const ENERGY_GAIN_SLEEPING_PER_GAME_HOUR = 100 / 8;

const clamp = (v: number) => Math.max(0, Math.min(100, v));

export function isNight(hour: number): boolean {
  return hour >= 22 || hour < 6;
}

export function isResting(npc: Npc): boolean {
  return npc.task?.action.tipo === 'descansar' && npc.task.phase === 'performing';
}

/** restGainFactor < 1 quando a casa está fria (inverno sem lenha). */
export function updateNeeds(npc: Npc, simDtMs: number, restGainFactor = 1): void {
  const hours = simDtMs / GAME_MS_PER_HOUR;
  npc.needs.fome = clamp(npc.needs.fome + HUNGER_PER_GAME_HOUR * hours * (npc.role === 'criança' ? 0.5 : 1)); // criança come metade
  npc.needs.energia = clamp(
    npc.needs.energia + (isResting(npc) ? ENERGY_GAIN_SLEEPING_PER_GAME_HOUR * restGainFactor : -ENERGY_LOSS_PER_GAME_HOUR) * hours,
  );
}

export function isCriticalHunger(npc: Npc): boolean {
  return npc.needs.fome >= 90;
}

/** Depois de uma refeição que falhou (celeiro vazio), o NPC fica este tempo sem tentar comer de novo e vai trabalhar. */
export const FAILED_MEAL_RETRY_MIN = 180;

export function recentlyFailedMeal(world: World, npc: Npc): boolean {
  return npc.lastFailedMealMin !== undefined && gameMinutes(world.clock) - npc.lastFailedMealMin < FAILED_MEAL_RETRY_MIN;
}

/** Fome a partir da qual a pessoa toma café da manhã em casa antes de sair (6h–8h). */
export const BREAKFAST_HUNGER = 30;
/** Hora em que sai de casa para chegar ao trabalho às 8h. */
export const LEAVE_FOR_WORK_HOUR = 7;

/**
 * Rotina do dia: café em casa (6h–8h), sai às 7h para o trabalho (expediente 8h–17h),
 * lazer na praça ou taverna à tarde e dorme das 22h às 6h. Fome alta passa na frente.
 */
export function chooseRoutineTask(world: World, npc: Npc): PlannedAction {
  if (npc.status === 'preso') {
    return npc.needs.fome >= 60 && !recentlyFailedMeal(world, npc) ? { tipo: 'comer', params: { local: 'prisao' } } : { tipo: 'ir_a', params: { local: 'prisao' } };
  }
  const h = hourOfDay(world.clock);
  // guarda de serviço não sai do lado do rei (só a fome crítica, no passo do NPC, tira do posto)
  if (onDuty(world, npc) && !isCriticalHunger(npc)) return { tipo: 'escoltar', params: {} };
  // à noite o guarda-costas dorme perto do rei
  if (isBodyguard(world, npc) && world.king.alive && !isCriticalHunger(npc) && (h >= 18 || h < 6)) return { tipo: 'descansar', params: { local: bodyguardBed(world) } };
  // turno da noite dorme de manhã no quartel
  if (world.economy.escala[npc.id] === 'noite' && h >= 6 && h < 14) return { tipo: 'descansar', params: { local: npc.home } };
  if (npc.needs.fome >= 60 && !recentlyFailedMeal(world, npc)) return { tipo: 'comer', params: { local: npc.purse >= 1 ? 'mercado' : npc.home } };
  if (isNight(h) || npc.needs.energia <= 15) return { tipo: 'descansar', params: { local: npc.home } };
  if (h >= 6 && h < 8 && npc.needs.fome >= BREAKFAST_HUNGER && !recentlyFailedMeal(world, npc)) return { tipo: 'comer', params: { local: npc.home } };
  // criança não trabalha: brinca em casa, na praça ou na igreja
  if (npc.role === 'criança') return { tipo: 'ir_a', params: { local: withRng(world, (r) => r.pick([npc.home, 'praca', 'igreja'])) } };
  const protesting = !npc.mind && npc.satisfacao < 25 && (world.economy.stage === 'protesto' || world.economy.stage === 'revolta');
  if (h >= LEAVE_FOR_WORK_HOUR && h < 17) return protesting ? { tipo: 'ir_a', params: { local: 'praca' } } : { tipo: 'trabalhar', params: { local: npc.workplace } };
  return { tipo: 'ir_a', params: { local: withRng(world, (r) => r.pick(['praca', 'taverna'])) } };
}
