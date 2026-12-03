import { gameMinutes } from './clock';
import { CARGO_NAMES, cargosOf, freeDeclaredGold, isFree, reassignOrphanOrders } from './economy/orders';
import { spend } from './economy/treasury';
import type { Cargo } from './economy/types';
import { emitEvent, witnessesOf } from './events';
import { promoteToMind } from './promotion';
import { onLeaveKingdom, spouseOf } from './family/couples';
import { childrenOf } from './family/people';
import { isGuard, onDuty, type Turno } from './regicide/guard';
import { addMemory } from './memory';
import { adjustRelation } from './relations';
import type { Npc, NpcId, World, WorldEvent } from './types';

export type RoyalResult = { ok: true } | { ok: false; error: string };
const OK: RoyalResult = { ok: true };
const fail = (error: string): RoyalResult => ({ ok: false, error });

/**
 * Ato público do rei: evento na Sala do Trono e notícia para todas as mentes livres
 * (memória "Soube: …"), que entram em `notified` para reagirem.
 */
export function proclaim(world: World, kind: string, description: string, importance: number, targetId?: NpcId): WorldEvent {
  const ev = emitEvent(world, {
    kind,
    actorId: 'rei',
    targetId,
    pos: { ...world.map.locations.sala_do_trono.entry },
    visibility: 'publico',
    importance,
    description,
  });
  const saw = new Set(witnessesOf(world, ev));
  const notified: NpcId[] = [];
  for (const n of Object.values(world.npcs)) {
    if (!n.mind || !isFree(n) || n.id === targetId) continue;
    notified.push(n.id);
    if (!saw.has(n.id)) addMemory(world, n, { timeMin: ev.timeMin, text: `Soube: ${description}`, importance, source: 'ouvido', fromNpcId: 'rei' });
  }
  ev.notified = notified;
  return ev;
}

function remember(world: World, npc: Npc, text: string, importance: number): void {
  addMemory(world, npc, { timeMin: gameMinutes(world.clock), text, importance, source: 'vivido' });
}

/** Quem gostava (afinidade > 30) do alvo fica com raiva do rei; a família (cônjuge, filhos e pais), sempre e em dobro. */
/** Cônjuge, pais e filhos de alguém (calcular ANTES de tirá-lo do reino, que desfaz o casal). */
function familyOf(world: World, target: Npc): Set<string> {
  return new Set([spouseOf(world, target.id)?.id, target.paiId, target.maeId, ...childrenOf(world, target.id).map((f) => f.id)].filter((x): x is string => !!x));
}

function friendsResent(world: World, target: Npc, delta: number, familia = familyOf(world, target)): void {
  for (const o of Object.values(world.npcs)) {
    if (!o.alive || o.id === target.id) continue;
    if (familia.has(o.id)) adjustRelation(o, 'rei', { afinidade: -2 * delta });
    else if ((o.relations[target.id]?.afinidade ?? 0) > 30) adjustRelation(o, 'rei', { afinidade: -delta });
  }
}

function everyoneFears(world: World, target: Npc, medo: number): void {
  for (const o of Object.values(world.npcs)) if (o.alive && o.id !== target.id) adjustRelation(o, 'rei', { medo });
}

function removeFromCargos(world: World, id: NpcId): void {
  for (const c of cargosOf(world, id)) setCargo(world, c, null);
}

/** Muda o ocupante do cargo. Um tesoureiro novo não herda o desvio de impostos do anterior. */
function setCargo(world: World, cargo: Cargo, id: NpcId | null): void {
  if (cargo === 'tesoureiro' && world.economy.cargos.tesoureiro !== id) world.economy.taxSkimPct = 0;
  if (cargo === 'guarda_costas' && world.economy.cargos.guarda_costas !== id) moveBodyguard(world, world.economy.cargos.guarda_costas, id);
  world.economy.cargos[cargo] = id;
}

/** O guarda-costas mora e trabalha na Sala do Trono; quem deixa o posto volta à casa e ao ofício de antes. */
function moveBodyguard(world: World, oldId: NpcId | null, newId: NpcId | null): void {
  const old = oldId ? world.npcs[oldId] : undefined;
  if (old?.prevHome) {
    old.home = old.prevHome;
    old.workplace = old.prevWorkplace ?? old.workplace;
    delete old.prevHome;
    delete old.prevWorkplace;
  }
  const nw = newId ? world.npcs[newId] : undefined;
  if (nw) {
    nw.prevHome = nw.home;
    nw.prevWorkplace = nw.workplace;
    nw.home = 'sala_do_trono';
    nw.workplace = 'sala_do_trono';
  }
}

function loseCargo(world: World, npc: Npc, cargo: Cargo): void {
  remember(world, npc, `O rei me tirou do cargo de ${CARGO_NAMES[cargo]}`, 7);
  npc.lostCargoMin = gameMinutes(world.clock);
  adjustRelation(npc, 'rei', { afinidade: -15 });
}

export function appoint(world: World, npcId: NpcId, cargo: Cargo): RoyalResult {
  const n = world.npcs[npcId];
  if (!isFree(n)) return fail(`${world.npcs[npcId]?.name ?? "Essa pessoa"} não está livre para assumir um cargo.`);
  if (n.role === 'criança') return fail(`${n.name} é uma criança.`);
  const c = world.economy.cargos;
  if (c[cargo] === npcId) return fail(`${n.name} já é ${CARGO_NAMES[cargo]}.`);
  const prev = c[cargo] ? world.npcs[c[cargo]!] : undefined;
  if (prev?.alive) loseCargo(world, prev, cargo);
  setCargo(world, cargo, npcId);
  promoteToMind(n, cargo);
  remember(world, n, `O rei me nomeou ${CARGO_NAMES[cargo]}`, 7);
  adjustRelation(n, 'rei', { afinidade: 10 });
  proclaim(world, 'nomeacao', `O rei nomeou ${n.name} como ${CARGO_NAMES[cargo]}`, 6, n.id);
  return OK;
}

export function dismiss(world: World, cargo: Cargo): RoyalResult {
  const c = world.economy.cargos;
  const holder = c[cargo] ? world.npcs[c[cargo]!] : undefined;
  if (!holder) return fail(`O cargo de ${CARGO_NAMES[cargo]} já está vago.`);
  setCargo(world, cargo, null);
  if (holder.alive) loseCargo(world, holder, cargo);
  proclaim(world, 'demissao', `O rei tirou ${holder.name} do cargo de ${CARGO_NAMES[cargo]}`, 6, holder.id);
  return OK;
}

export function imprison(world: World, npcId: NpcId): RoyalResult {
  const n = world.npcs[npcId];
  if (!n?.alive) return fail('Essa pessoa não está no reino.');
  if (n.status === 'preso') return fail(`${n.name} já está preso.`);
  n.status = 'preso';
  n.task = null;
  if (n.mind) n.mind.plan = [];
  adjustRelation(n, 'rei', { afinidade: -30, medo: 20 });
  friendsResent(world, n, 10);
  reassignOrphanOrders(world);
  proclaim(world, 'prisao', `O rei mandou prender ${n.name}`, 8, n.id);
  return OK;
}

export function release(world: World, npcId: NpcId): RoyalResult {
  const n = world.npcs[npcId];
  if (!n?.alive || n.status !== 'preso') return fail(`${n?.name ?? 'Essa pessoa'} não está preso.`);
  n.status = 'livre';
  n.task = null;
  n.releasedAtMin = gameMinutes(world.clock);
  adjustRelation(n, 'rei', { afinidade: 10 });
  proclaim(world, 'soltura', `O rei libertou ${n.name}`, 6, n.id);
  return OK;
}

function removeFromKingdom(world: World, n: Npc, status: 'exilado' | 'executado'): void {
  n.alive = false;
  onLeaveKingdom(world, n);
  n.status = status;
  n.task = null;
  if (n.mind) n.mind.plan = [];
  removeFromCargos(world, n.id);
  reassignOrphanOrders(world);
}

export function exile(world: World, npcId: NpcId): RoyalResult {
  const n = world.npcs[npcId];
  if (!n?.alive) return fail('Essa pessoa não está no reino.');
  const familia = familyOf(world, n);
  removeFromKingdom(world, n, 'exilado');
  everyoneFears(world, n, 5);
  friendsResent(world, n, 15, familia);
  proclaim(world, 'exilio', `O rei exilou ${n.name}`, 8, n.id);
  return OK;
}

export function execute(world: World, npcId: NpcId): RoyalResult {
  const n = world.npcs[npcId];
  if (!n?.alive) return fail('Essa pessoa não está no reino.');
  if (n.role === 'criança') return fail('Não se executa uma criança.');
  const familia = familyOf(world, n);
  removeFromKingdom(world, n, 'executado');
  everyoneFears(world, n, 15);
  friendsResent(world, n, 20, familia);
  proclaim(world, 'execucao', `O rei executou ${n.name}`, 9, n.id);
  return OK;
}

export function giveGold(world: World, npcId: NpcId, valor: number): RoyalResult {
  const n = world.npcs[npcId];
  if (!n?.alive) return fail('Essa pessoa não está no reino.');
  const v = Math.floor(valor);
  if (!Number.isFinite(v) || v <= 0) return fail('Informe um valor maior que zero.');
  if (freeDeclaredGold(world) < v) return fail(`O tesouro não tem ${v} de ouro livre (contando as ordens ainda não cumpridas).`);
  if (!spend(world, `Presente do rei a ${n.name}`, v, v)) return fail('O tesouro não tem ouro suficiente.');
  n.purse += v;
  adjustRelation(n, 'rei', { afinidade: Math.min(15, v / 5) });
  emitEvent(world, { kind: 'presente_rei', actorId: 'rei', targetId: n.id, pos: { ...n.pos }, visibility: 'discreto', importance: 4, description: `O rei deu ${v} de ouro a ${n.name}` });
  return OK;
}

export { arrangeMarriage } from './family/arranged';

/** O rei põe um guarda (soldado ou a capitã) num turno ao seu lado, ou o manda de volta ao quartel (null). */
export function setShift(world: World, npcId: NpcId, turno: Turno | null): RoyalResult {
  const n = world.npcs[npcId];
  if (!n?.alive || !isGuard(n)) return fail(`${n?.name ?? 'Essa pessoa'} não é da guarda.`);
  const e = world.economy;
  if (turno) {
    e.escala[npcId] = turno;
    e.escalaRelatada[npcId] = turno;
  } else {
    delete e.escala[npcId];
    delete e.escalaRelatada[npcId];
  }
  // fora do turno a troca vale na hora: larga a escolta
  if (n.task?.action.tipo === 'escoltar' && !onDuty(world, n)) n.task = null;
  return OK;
}
