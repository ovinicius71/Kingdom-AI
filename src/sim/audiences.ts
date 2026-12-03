import { gameMinutes } from './clock';
import { addAlert } from './economy/alerts';
import { emitEvent } from './events';
import { locationAt } from './map';
import { kingVisitLocation } from './regicide/presence';
import { addMemory } from './memory';
import { adjustRelation } from './relations';
import type { Audience, Npc, World } from './types';

export const MAX_PENDING_AUDIENCES = 3;
export const AUDIENCE_COOLDOWN_MIN = 360;
export const AUDIENCE_EXPIRE_MIN = 1440;
export const MAX_CHAT_LINES = 40;

export function pendingAudiences(world: World): Audience[] {
  return world.audiences.filter((a) => a.status === 'pendente');
}

export function canRequestAudience(world: World, npc: Npc): boolean {
  if (!npc.mind || !npc.alive) return false;
  const pending = pendingAudiences(world);
  if (pending.some((a) => a.npcId === npc.id)) return false;
  // com o rei no mesmo lugar, o pedido passa direto (não conta o limite)
  const visita = kingVisitLocation(world);
  const aoLado = visita !== null && locationAt(world.map, npc.pos)?.id === visita;
  if (!aoLado && pending.length >= MAX_PENDING_AUDIENCES) return false;
  return npc.lastAudienceMin === undefined || gameMinutes(world.clock) - npc.lastAudienceMin >= AUDIENCE_COOLDOWN_MIN;
}

export function requestAudience(world: World, npc: Npc, motivo: string): void {
  if (!canRequestAudience(world, npc)) return;
  const now = gameMinutes(world.clock);
  world.audiences.push({ id: `a${world.nextId++}`, npcId: npc.id, motivo: motivo.slice(0, 200), atMin: now, status: 'pendente' });
  if (world.audiences.length > 100) world.audiences.splice(0, world.audiences.length - 100);
  npc.lastAudienceMin = now;
  addAlert(world, `${npc.name} pede audiência`);
  emitEvent(world, { kind: 'pedido_audiencia', actorId: npc.id, pos: { ...npc.pos }, visibility: 'discreto', importance: 3, description: `${npc.name} pediu audiência ao rei` });
}

/** Acrescenta uma linha ao chat do rei com esse NPC (no máximo 40 guardadas). */
export function addChatLine(world: World, npcId: string, from: 'rei' | 'npc', text: string): void {
  const lines = (world.kingChats[npcId] ??= []);
  lines.push({ from, text, timeMin: gameMinutes(world.clock) });
  if (lines.length > MAX_CHAT_LINES) lines.splice(0, lines.length - MAX_CHAT_LINES);
}

function settle(world: World, id: string, status: Audience['status'], memory: string, afinidade: number): Audience | null {
  const a = world.audiences.find((x) => x.id === id && x.status === 'pendente');
  if (!a) return null;
  a.status = status;
  const n = world.npcs[a.npcId];
  if (n?.alive) {
    addMemory(world, n, { timeMin: gameMinutes(world.clock), text: memory, importance: 5, source: 'vivido' });
    adjustRelation(n, 'rei', { afinidade });
  }
  return a;
}

/** O rei recebe: o pedido vira a primeira fala do chat. */
export function receiveAudience(world: World, id: string): Audience | null {
  const a = settle(world, id, 'recebida', 'O rei me recebeu em audiência', 3);
  if (a) addChatLine(world, a.npcId, 'npc', a.motivo);
  return a;
}

export function dismissAudience(world: World, id: string): Audience | null {
  return settle(world, id, 'dispensada', 'O rei não quis me ouvir', -5);
}

/** Uma hora: pedidos sem resposta há 1 dia viram "ignorada". */
export function hourlyAudiences(world: World): void {
  const now = gameMinutes(world.clock);
  for (const a of pendingAudiences(world)) {
    if (now - a.atMin >= AUDIENCE_EXPIRE_MIN) settle(world, a.id, 'ignorada', 'O rei me ignorou', -8);
  }
}
