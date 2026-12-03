import { addMemory } from '../memory';
import { gameMinutes } from '../clock';
import { distance, findLocation, INTERACT_DIST, normalizeKey, stepToward } from '../map';
import { ESCOLTA_RAIO } from '../regicide/guard';
import type { Npc, NpcId, PlannedAction, World } from '../types';
import { ACTIONS } from './catalog';
import { CHILD_ACTIONS } from '../family/growth';

/** O rei pode ser alcançado (vivo e no trono). */
const kingReachable = (world: World) => world.king.alive && !world.king.deposedBy;

/** Prazo para alcançar uma pessoa (e para esperar uma conversa). */
export const TARGET_TIMEOUT_MS = 60_000;
/** Prazo para chegar a um local (o mapa todo cabe nisso no passo de 1,5 tile/s). */
export const LOCATION_TIMEOUT_MS = 90_000;
/** Ações que não se fazem com uma criança. */
const ADULT_ONLY_TARGET = new Set(['cortejar', 'pedir_namoro', 'pedir_em_casamento', 'ter_um_caso', 'conspirar_com', 'contratar_assassino']);
/** O que um preso ainda pode decidir fazer. */
export const PRISONER_ACTIONS: readonly string[] = ['descansar', 'pedir_audiencia'];

const TITLES = new Set(['barao', 'baronesa', 'chanceler', 'capita', 'capitao', 'padre', 'mestre', 'lorde', 'lady', 'principe', 'princesa', 'rei', 'rainha', 'dom', 'dona', 'senhor', 'senhora', 'sir']);

function nameKeys(n: Npc): string[] {
  const full = normalizeKey(n.name.replace(/\(.*?\)/g, ''));
  const words = full.split('_').filter(Boolean);
  const untitled = words.filter((w) => !TITLES.has(w));
  const keys = [n.id, full, untitled.join('_')];
  if (untitled[0]) keys.push(untitled[0]);
  return keys;
}

/** Acha um NPC vivo pelo id, nome completo, nome sem título ou primeiro nome (sem diferenciar caixa e acento). */
export function resolveNpc(world: World, query: string, exceptId?: NpcId): Npc | null {
  const q = normalizeKey(query);
  if (!q) return null;
  const candidates = Object.values(world.npcs).filter((n) => n.alive && n.id !== exceptId && nameKeys(n).includes(q));
  // em caso de nomes repetidos, NPCs com mente têm preferência
  return candidates.find((n) => n.mind) ?? candidates[0] ?? null;
}

export type RawAction = { tipo?: unknown } & Record<string, unknown>;

export function validateAction(
  world: World,
  actor: Npc,
  raw: RawAction,
): { ok: true; action: PlannedAction } | { ok: false; error: string } {
  const tipo = typeof raw.tipo === 'string' ? raw.tipo.trim() : '';
  const def = ACTIONS[tipo];
  if (!def) return { ok: false, error: `ação desconhecida: "${String(raw.tipo)}"` };
  if (actor.status === 'preso' && !PRISONER_ACTIONS.includes(tipo)) return { ok: false, error: `${tipo}: você está preso` };
  if (actor.role === 'criança' && !CHILD_ACTIONS.includes(tipo)) return { ok: false, error: `${tipo}: você ainda é criança` };
  if (def.available && !def.available(world, actor)) return { ok: false, error: `${tipo}: não está disponível agora` };
  const nested = raw.params && typeof raw.params === 'object' ? (raw.params as Record<string, unknown>) : {};
  const src: Record<string, unknown> = { ...nested, ...raw };
  const params: Record<string, string | number> = {};

  for (const spec of def.params) {
    const v = src[spec.name];
    if (v === undefined || v === null || v === '') {
      if (spec.required) return { ok: false, error: `${tipo}: falta o parâmetro "${spec.name}"` };
      continue;
    }
    switch (spec.kind) {
      case 'npc': {
        const n = resolveNpc(world, String(v));
        if (!n) return { ok: false, error: `${tipo}: pessoa não encontrada "${String(v)}"` };
        if (n.id === actor.id) return { ok: false, error: `${tipo}: o alvo não pode ser você mesmo` };
        params[spec.name] = n.id;
        break;
      }
      case 'location': {
        const l = findLocation(world.map, String(v));
        if (!l) return { ok: false, error: `${tipo}: local não encontrado "${String(v)}"` };
        params[spec.name] = l.id;
        break;
      }
      case 'gold': {
        const g = Math.floor(Number(v));
        if (!Number.isFinite(g) || g <= 0) return { ok: false, error: `${tipo}: valor inválido "${String(v)}"` };
        params[spec.name] = g;
        break;
      }
      case 'text':
        params[spec.name] = String(v).slice(0, 300);
        break;
    }
  }
  const alvo = params.alvo !== undefined ? world.npcs[String(params.alvo)] : undefined;
  if (alvo?.role === 'criança' && ADULT_ONLY_TARGET.has(tipo)) return { ok: false, error: `${tipo}: ${alvo.name} é uma criança` };
  const check = def.validate?.(world, actor, params);
  if (check) return { ok: false, error: `${tipo}: ${check}` };
  return { ok: true, action: { tipo, params } };
}

export function startTask(world: World, npc: Npc, action: PlannedAction, fromPlan: boolean): void {
  const def = ACTIONS[action.tipo];
  if (!def) {
    npc.task = null;
    return;
  }
  const dest = def.destination(world, npc, action.params);
  const targetNpc = dest?.kind === 'npc' ? world.npcs[dest.id] : undefined;
  if ((dest?.kind === 'npc' && !targetNpc?.alive) || (dest?.kind === 'rei' && !kingReachable(world))) {
    npc.task = null;
    return;
  }
  const target = dest?.kind === 'pos' ? dest.pos : targetNpc ? { ...targetNpc.pos } : dest?.kind === 'rei' ? { ...world.king.pos } : { ...npc.pos };
  npc.task = { action, fromPlan, phase: dest ? 'moving' : 'performing', target, remainingMs: def.durationMs, elapsedMs: 0 };
}

function abandon(world: World, npc: Npc, why: string): void {
  addMemory(world, npc, { timeMin: gameMinutes(world.clock), text: `Não consegui ${why}`, importance: 2, source: 'vivido' });
  npc.task = null;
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

  // o rei morreu ou foi deposto: quem ia até ele (escolta, agressor) para
  if (def.targetsKing && !kingReachable(world)) {
    npc.task = null;
    return;
  }

  if (task.phase === 'moving') {
    const targetsNpc = def.params.some((p) => p.kind === 'npc' && p.name === 'alvo');
    if (def.targetsKing) {
      task.target = { ...world.king.pos };
      if (distance(npc.pos, task.target) <= INTERACT_DIST) {
        task.phase = 'performing';
        return;
      }
      if (task.elapsedMs > TARGET_TIMEOUT_MS) {
        abandon(world, npc, `${def.descricao}: o rei estava longe demais`);
        return;
      }
    } else if (targetsNpc) {
      const t = world.npcs[String(task.action.params.alvo)];
      if (!t?.alive) {
        npc.task = null;
        return;
      }
      task.target = { ...t.pos };
      if (distance(npc.pos, task.target) <= INTERACT_DIST) {
        task.phase = 'performing';
        return;
      }
      if (task.elapsedMs > TARGET_TIMEOUT_MS) {
        abandon(world, npc, `${def.descricao}: ${t.name} estava longe demais`);
        return;
      }
    } else if (task.elapsedMs > LOCATION_TIMEOUT_MS) {
      abandon(world, npc, def.descricao);
      return;
    }
    const r = stepToward(npc.pos, task.target, simDtMs);
    npc.pos = r.pos;
    if (r.arrived) task.phase = 'performing';
    return;
  }

  if (task.phase === 'performing') {
    if (def.followsKing && distance(npc.pos, world.king.pos) > ESCOLTA_RAIO) {
      task.phase = 'moving';
      task.elapsedMs = 0;
      return;
    }
    task.remainingMs -= simDtMs;
    if (task.remainingMs > 0) return;
    if (def.extendWhile?.(world, npc)) {
      task.remainingMs += def.durationMs;
      return;
    }
    // condições (ex.: limite de audiências) podem ter mudado desde que a decisão foi validada
    if (def.available && !def.available(world, npc)) {
      npc.task = null;
      return;
    }
    def.execute(world, npc, task.action.params);
    // execute pode ter colocado a tarefa em espera (ex.: conversar_com)
    if (npc.task === task && task.phase === 'performing') npc.task = null;
    return;
  }

  // waiting: liberada pela conversa (Task 12) ou expira
  if (task.elapsedMs > TARGET_TIMEOUT_MS) npc.task = null;
}
