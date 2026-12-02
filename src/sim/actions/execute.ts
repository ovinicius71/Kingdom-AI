import { stepToward } from '../map';
import type { Npc, PlannedAction, World } from '../types';
import { ACTIONS } from './catalog';

export const TARGET_TIMEOUT_MS = 30_000;

export function startTask(world: World, npc: Npc, action: PlannedAction, fromPlan: boolean): void {
  const def = ACTIONS[action.tipo];
  if (!def) {
    npc.task = null;
    return;
  }
  const dest = def.destination(world, npc, action.params);
  const target = dest?.kind === 'pos' ? dest.pos : dest?.kind === 'npc' ? { ...world.npcs[dest.id].pos } : { ...npc.pos };
  npc.task = { action, fromPlan, phase: dest ? 'moving' : 'performing', target, remainingMs: def.durationMs, elapsedMs: 0 };
}

export function progressTask(world: World, npc: Npc, simDtMs: number): void {
  const task = npc.task;
  if (!task) return;
  const def = ACTIONS[task.action.tipo];
  if (!def) {
    npc.task = null;
    return;
  }
  task.elapsedMs += simDtMs;

  if (task.phase === 'moving') {
    const r = stepToward(npc.pos, task.target, simDtMs);
    npc.pos = r.pos;
    if (r.arrived) task.phase = 'performing';
    return;
  }

  if (task.phase === 'performing') {
    task.remainingMs -= simDtMs;
    if (task.remainingMs > 0) return;
    if (def.extendWhile?.(world, npc)) {
      task.remainingMs += def.durationMs;
      return;
    }
    def.execute(world, npc, task.action.params);
    npc.task = null;
  }
}

