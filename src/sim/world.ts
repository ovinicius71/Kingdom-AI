import { ACTIONS } from './actions/catalog';
import { PRISONER_ACTIONS, progressTask, startTask } from './actions/execute';
import { createBackgroundCast, MIND_CAST, type CastEntry } from './cast';
import { seasonOf } from './economy/calendar';
import { createEconomy, stepEconomy } from './economy/index';
import { createDefaultMap } from './map';
import { initialShifts, onDuty } from './regicide/guard';
import { canRomance, MIND_SEXO, sexoFromName, isAdult } from './family/people';
import type { Rng } from './rng';
import type { Couple, GameMap } from './types';
import { createKing, stepKing } from './regicide/king';
import { createRng } from './rng';
import { chooseRoutineTask, isCriticalHunger, recentlyFailedMeal, updateNeeds } from './routine';
import type { Npc, World } from './types';

export const SIM_STEP_MS = 100;
const BACKGROUND_PER_HOUSE = 3;

/** Quem da corte não mora numa casa comum. */
const MIND_HOMES: Record<string, string> = {
  chanceler: 'mansao_1',
  aldric: 'mansao_2',
  nobre_ambicioso: 'mansao_3',
  irmao_rei: 'sala_do_trono',
  filha_rei: 'sala_do_trono',
  capitao_guarda: 'quartel',
  sacerdote: 'igreja',
};
/** Ofícios do povo que moram no próprio lugar de trabalho. */
const ROLE_HOMES: Record<string, string> = { 'servo do castelo': 'sala_do_trono', soldado: 'quartel', coroinha: 'igreja', carcereiro: 'prisao' };

export function createWorld(seed: number, opts: { backgroundCount?: number } = {}): World {
  const rng = createRng(seed);
  const backgroundCount = opts.backgroundCount ?? 40;
  const background = createBackgroundCast(rng, backgroundCount);
  // moradias: corte e ofícios com casa própria; o resto ganha uma casa (mente) ou divide de 3 (povo)
  const homes: Record<string, string> = {};
  let nextHouse = 1;
  for (const c of MIND_CAST) homes[c.id] = MIND_HOMES[c.id] ?? `casa_${nextHouse++}`;
  const commoners = background.filter((c) => !ROLE_HOMES[c.role]);
  for (const c of background) if (ROLE_HOMES[c.role]) homes[c.id] = ROLE_HOMES[c.role];
  commoners.forEach((c, i) => (homes[c.id] = `casa_${nextHouse + Math.floor(i / BACKGROUND_PER_HOUSE)}`));
  const homeCount = nextHouse - 1 + Math.ceil(commoners.length / BACKGROUND_PER_HOUSE);
  const map = createDefaultMap(homeCount);
  /** Ponto sorteado dentro da moradia (longe da borda). */
  const spawn = (home: string) => {
    const r = map.locations[home].rect;
    return { x: r.x + 1 + rng.next() * (r.w - 2), y: r.y + 1 + rng.next() * (r.h - 2) };
  };

  const mkNpc = (c: CastEntry, home: string, withMind: boolean): Npc => ({
    id: c.id,
    name: c.name,
    sexo: MIND_SEXO[c.id] ?? (withMind ? 'm' : sexoFromName(c.name)),
    age: c.age,
    role: c.role,
    home,
    workplace: c.workplace,
    pos: spawn(home),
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
  for (const c of MIND_CAST) npcs[c.id] = mkNpc(c, homes[c.id], true);
  for (const c of background) npcs[c.id] = mkNpc(c, homes[c.id], false);

  // relações iniciais leves entre os NPCs com mente; com o rei, conforme a lealdade
  const minds = Object.values(npcs).filter((n) => n.mind);
  for (const a of minds) {
    for (const b of minds) {
      if (a !== b) a.relations[b.id] = { afinidade: rng.int(-20, 20), confianca: 30, medo: 0, romance: 0 };
    }
    a.relations.rei = { afinidade: Math.round((a.traits.lealdade - 50) / 2), confianca: 30, medo: 20, romance: 0 };
  }

  // atração inicial leve entre as mentes adultas (o padre fica de fora)
  // sorteios de família numa sequência própria: não mexem no resto do mundo (crises, rotina) já calibrado
  const famRng = createRng(seed ^ 0x5a17);
  const romantics = minds.filter(canRomance);
  for (const a of romantics) for (const b of romantics) if (a !== b) a.relations[b.id].romance = famRng.int(0, 20);

  const economy = createEconomy();
  economy.escala = initialShifts(Object.values(npcs));
  economy.escalaRelatada = { ...economy.escala };
  const couples = initialCouples(npcs, map, economy.escala, famRng);

  return {
    clock: { simMs: 0, speed: 1, paused: false },
    map,
    npcs,
    events: [],
    pendingConversations: [],
    bubbles: [],
    rngState: rng.state(),
    nextId: 1,
    economy,
    seed,
    audiences: [],
    kingChats: {},
    king: createKing(map),
    conspiracies: [],
    contracts: [],
    couples,
    affairs: [],
    arrangements: [],
  };
}

/** 4 casais do povo já casados no começo (adultos de casa comum, de sexos diferentes, fora da escala da guarda). */
function initialCouples(npcs: Record<string, Npc>, map: GameMap, escala: Record<string, unknown>, rng: Rng): Couple[] {
  const elegivel = (n: Npc) => !n.mind && isAdult(n) && map.locations[n.home]?.kind === 'casa' && escala[n.id] === undefined;
  const shuffle = <T>(xs: T[]) => {
    const a = [...xs];
    for (let i = a.length - 1; i > 0; i--) {
      const j = rng.int(0, i);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const mulheres = shuffle(Object.values(npcs).filter((n) => elegivel(n) && n.sexo === 'f'));
  const homens = shuffle(Object.values(npcs).filter((n) => elegivel(n) && n.sexo === 'm'));
  const out: Couple[] = [];
  const casas = new Set<string>();
  // uma esposa por casa, para nenhuma casa passar de 3 + 1
  const esposas = mulheres.filter((m) => !casas.has(m.home) && (casas.add(m.home), true));
  for (let i = 0; i < 4 && i < esposas.length && i < homens.length; i++) {
    const [a, b] = [esposas[i], homens[i]];
    b.home = a.home;
    b.pos = { ...a.pos }; // o marido já começa na casa da esposa
    out.push({ id: `p0-${i + 1}`, aId: a.id, bId: b.id, estado: 'casados', desdeMin: 0, arranjado: false });
  }
  return out;
}

function stepNpc(world: World, npc: Npc, dt: number): void {
  updateNeeds(npc, dt, world.economy.coldToday && seasonOf(world) === 'inverno' ? 0.5 : 1);

  // tarefa imposta pela simulação fora da rotina (surto, ataque contratado): nem a fome nem o turno a interrompem
  const forcada = !!npc.task && !npc.task.fromPlan && ACTIONS[npc.task.action.tipo]?.routine === false;

  if (!forcada && isCriticalHunger(npc) && npc.task?.action.tipo !== 'comer' && !recentlyFailedMeal(world, npc)) {
    if (npc.task?.fromPlan && npc.mind) npc.mind.plan.unshift(npc.task.action);
    startTask(world, npc, chooseRoutineTask(world, npc), false);
  }

  // começou o turno: o guarda larga o que fazia por rotina (descanso, lazer) e vai para o lado do rei
  const t = npc.task;
  const rotineira = !!t && !t.fromPlan && t.phase !== 'waiting' && ACTIONS[t.action.tipo]?.routine === true;
  if (rotineira && t.action.tipo !== 'escoltar' && t.action.tipo !== 'comer' && !isCriticalHunger(npc) && onDuty(world, npc)) npc.task = null;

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
    stepKing(world, dt);
    for (const npc of Object.values(world.npcs)) if (npc.alive) stepNpc(world, npc, dt);
  }
  world.bubbles = world.bubbles.filter((b) => b.untilSimMs > world.clock.simMs);
  stepEconomy(world);
}
