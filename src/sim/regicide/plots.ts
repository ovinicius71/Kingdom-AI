import { startTask } from '../actions/execute';
import { gameMinutes } from '../clock';
import type { ScheduledEvent } from '../economy/types';
import { emitEvent } from '../events';
import { addMemory } from '../memory';
import type { Contract, Conspiracy, Npc, NpcId, PendingConversation, World } from '../types';
import { kingInCastle } from './king';
import { applyLoveProposal, LOVE_TIPOS } from '../family/romance';

export type PropostaResposta = 'aceitou' | 'recusou' | 'fingiu_aceitar';

/** A conspiração de que alguém faz parte (como líder ou membro). */
export function conspiracyOf(world: World, npcId: NpcId): Conspiracy | null {
  return world.conspiracies.find((c) => c.liderId === npcId || c.membros.includes(npcId)) ?? null;
}

/** B entra na conspiração de A; se A ainda não tem uma, A funda e vira o líder. */
export function joinConspiracy(world: World, liderId: NpcId, membroId: NpcId): Conspiracy {
  let c = conspiracyOf(world, liderId);
  if (!c) {
    c = { id: `k${world.nextId++}`, liderId, membros: [], criadaMin: gameMinutes(world.clock) };
    world.conspiracies.push(c);
  }
  if (membroId !== c.liderId && !c.membros.includes(membroId)) c.membros.push(membroId);
  return c;
}

export function contractOf(world: World, contratadoId: NpcId): Contract | null {
  return world.contracts.find((c) => c.contratadoId === contratadoId) ?? null;
}

/** Fecha o contrato: metade do valor passa na hora (null se o contratante não tem a metade). */
export function makeContract(world: World, contratanteId: NpcId, contratadoId: NpcId, valor: number): Contract | null {
  const a = world.npcs[contratanteId];
  const b = world.npcs[contratadoId];
  const metade = Math.ceil(valor / 2);
  if (!a || !b || a.purse < metade) return null;
  a.purse -= metade;
  b.purse += metade;
  const c: Contract = {
    id: `t${world.nextId++}`,
    contratanteId,
    contratadoId,
    valor,
    pago: metade,
    criadoMin: gameMinutes(world.clock),
    veneno: b.role === 'servo do castelo',
  };
  world.contracts.push(c);
  return c;
}

/** Próximo minuto de jogo em que o relógio marca `hour` (estritamente depois de agora). */
export function nextHour(world: World, hour: number): number {
  const now = gameMinutes(world.clock);
  let t = Math.floor(now / 1440) * 1440 + hour * 60;
  while (t <= now) t += 1440;
  return t;
}

/** Contratado sem mente: a simulação agenda o ataque (próxima noite) ou o veneno (meio-dia). */
function scheduleHired(world: World, b: Npc, c: Contract): void {
  if (b.mind) return;
  const kind: ScheduledEvent['kind'] = c.veneno ? 'veneno_contratado' : 'ataque_contratado';
  world.economy.scheduled.push({ atMin: nextHour(world, c.veneno ? 12 : 23), kind, npcId: b.id });
}

/** Resultado da proposta feita na conversa (a IA decidiu a resposta de B). */
export function applyProposal(world: World, conv: PendingConversation, resposta: PropostaResposta): void {
  const a = world.npcs[conv.aId];
  const b = world.npcs[conv.bId];
  const p = conv.proposta;
  if (!a?.alive || !b?.alive || !p) return;
  if (LOVE_TIPOS.includes(p.tipo)) return applyLoveProposal(world, conv, resposta);
  const pos = { ...a.pos };
  const now = gameMinutes(world.clock);
  if (resposta === 'aceitou') {
    if (p.tipo === 'conspiracao') {
      joinConspiracy(world, a.id, b.id);
      emitEvent(world, { kind: 'conspiracao', actorId: a.id, targetId: b.id, pos, visibility: 'secreto', importance: 7, description: `${b.name} aceitou conspirar com ${a.name} contra o rei` });
      return;
    }
    const c = makeContract(world, a.id, b.id, p.valor ?? 0);
    if (!c) return;
    emitEvent(world, { kind: 'contrato', actorId: a.id, targetId: b.id, pos, visibility: 'secreto', importance: 7, description: `${b.name} aceitou ${c.valor} de ouro de ${a.name} para matar o rei` });
    scheduleHired(world, b, c);
    return;
  }
  const texto = p.tipo === 'conspiracao' ? `${a.name} me chamou para derrubar o rei` : `${a.name} me ofereceu ouro para matar o rei`;
  emitEvent(world, {
    kind: 'proposta_traicao',
    actorId: a.id,
    targetId: b.id,
    pos,
    visibility: 'secreto',
    importance: 8,
    description: p.tipo === 'conspiracao' ? `${a.name} chamou ${b.name} para derrubar o rei` : `${a.name} ofereceu ouro a ${b.name} para matar o rei`,
  });
  addMemory(world, b, { timeMin: now, text: texto, importance: 8, source: 'vivido' });
}

/** Agendamentos do contrato quando a hora chega; devolve true se tratou o agendamento. */
export function handleScheduledPlot(world: World, s: ScheduledEvent): boolean {
  if (s.kind === 'encontrado_morto') return false;
  const n = world.npcs[s.npcId];
  if (!n?.alive || n.status !== 'livre' || !world.king.alive || world.king.deposedBy) return true;
  if (s.kind === 'ataque_contratado') startTask(world, n, { tipo: 'atacar_rei', params: {} }, false);
  // veneno: só com o rei no castelo; senão tenta de novo no dia seguinte
  else if (kingInCastle(world)) startTask(world, n, { tipo: 'envenenar_rei', params: {} }, false);
  else world.economy.scheduled.push({ ...s, atMin: s.atMin + 1440 });
  return true;
}
