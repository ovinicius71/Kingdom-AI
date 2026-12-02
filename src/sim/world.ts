import { PRISONER_ACTIONS, progressTask, startTask } from './actions/execute';
import { createBackgroundCast, MIND_CAST, type CastEntry } from './cast';
import { seasonOf } from './economy/calendar';
import { createEconomy, stepEconomy } from './economy/index';
import { createDefaultMap } from './map';
import { createRng } from './rng';
import { chooseRoutineTask, isCriticalHunger, recentlyFailedMeal, updateNeeds } from './routine';
import type { Npc, World } from './types';

export const SIM_STEP_MS = 100;
const BACKGROUND_PER_HOUSE = 3;

export function createWorld(seed: number, opts: { backgroundCount?: number } = {}): World {
  const rng = createRng(seed);
  const backgroundCount = opts.backgroundCount ?? 40;
  const homeCount = MIND_CAST.length + Math.ceil(backgroundCount / BACKGROUND_PER_HOUSE);
  const map = createDefaultMap(homeCount);
  const background = createBackgroundCast(rng, backgroundCount);

  const mkNpc = (c: CastEntry, home: string, withMind: boolean): Npc => ({
    id: c.id,
    name: c.name,
    age: c.age,
    role: c.role,
    home,
    workplace: c.workplace,
    pos: { ...map.locations[home].entry },
    traits: { ...c.traits },
    needs: { fome: rng.int(0, 40), energia: rng.int(70, 100) },
    purse: c.purse,
    alive: true,
    memories: [],
    relations: {},
    // despertar escalonado: cada um começa descansando por um tempo diferente
    task: { action: { tipo: 'descansar', params: {} }, fromPlan: false, phase: 'performing', target: { ...map.locations[home].entry }, remainingMs: rng.int(2000, 40_000), elapsedMs: 0 },
    satisfacao: 60,
    status: 'livre',
    lealdadeRei: c.role === 'soldado' || c.id === 'capitao_guarda' ? 60 : undefined,
    mind: withMind
      ? {
          persona: c.persona ?? '',
          bio: c.bio ?? '',
          summary: '',
          currentThought: '',
          intention: '',
          plan: [],
          thinking: false,
          nextThinkAtMs: rng.int(0, 30_000),
          lastImportantTriggerMs: -Infinity,
        }
      : null,
  });

  const npcs: Record<string, Npc> = {};
  MIND_CAST.forEach((c, i) => (npcs[c.id] = mkNpc(c, `casa_${i + 1}`, true)));
  background.forEach((c, i) => {
    const home = `casa_${MIND_CAST.length + 1 + Math.floor(i / BACKGROUND_PER_HOUSE)}`;
    npcs[c.id] = mkNpc(c, home, false);
  });

  // relações iniciais leves entre os NPCs com mente; com o rei, conforme a lealdade
  const minds = Object.values(npcs).filter((n) => n.mind);
  for (const a of minds) {
    for (const b of minds) {
      if (a !== b) a.relations[b.id] = { afinidade: rng.int(-20, 20), confianca: 30, medo: 0, romance: 0 };
    }
    a.relations.rei = { afinidade: Math.round((a.traits.lealdade - 50) / 2), confianca: 30, medo: 20, romance: 0 };
  }

  return {
    clock: { simMs: 0, speed: 1, paused: false },
    map,
    npcs,
    events: [],
    pendingConversations: [],
    bubbles: [],
    rngState: rng.state(),
    nextId: 1,
    economy: createEconomy(),
    seed,
    audiences: [],
    kingChats: {},
  };
}

function stepNpc(world: World, npc: Npc, dt: number): void {
  updateNeeds(npc, dt, world.economy.coldToday && seasonOf(world) === 'inverno' ? 0.5 : 1);

  if (isCriticalHunger(npc) && npc.task?.action.tipo !== 'comer' && !recentlyFailedMeal(world, npc)) {
    if (npc.task?.fromPlan && npc.mind) npc.mind.plan.unshift(npc.task.action);
    startTask(world, npc, chooseRoutineTask(world, npc), false);
  }

  if (!npc.task) {
    let next = npc.mind?.plan.shift();
    if (next && npc.status === 'preso' && !PRISONER_ACTIONS.includes(next.tipo)) next = undefined; // preso não sai da prisão
    if (next) startTask(world, npc, next, true);
    else startTask(world, npc, chooseRoutineTask(world, npc), false);
  }

  progressTask(world, npc, dt);
}

/** Avança a simulação em sub-passos de 100 ms. */
export function stepWorld(world: World, simDtMs: number): void {
  let remaining = simDtMs;
  while (remaining > 0) {
    const dt = Math.min(SIM_STEP_MS, remaining);
    remaining -= dt;
    for (const npc of Object.values(world.npcs)) if (npc.alive) stepNpc(world, npc, dt);
  }
  world.bubbles = world.bubbles.filter((b) => b.untilSimMs > world.clock.simMs);
  stepEconomy(world);
}
