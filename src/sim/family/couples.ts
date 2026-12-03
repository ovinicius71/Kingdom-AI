import { gameMinutes } from '../clock';
import { emitEvent } from '../events';
import { addMemory } from '../memory';
import { adjustRelation, getRelation } from '../relations';
import type { Affair, Couple, Npc, NpcId, World } from '../types';
import { canRomance } from './people';

export const ROYALS = new Set(['filha_rei', 'irmao_rei']);
export const isRoyal = (id: NpcId) => ROYALS.has(id);

/** Par ativo (namoro ou casamento) de alguém. */
export function coupleOf(world: World, id: NpcId): Couple | null {
  return world.couples.find((c) => c.aId === id || c.bId === id) ?? null;
}

export const partnerId = (c: Couple, id: NpcId) => (c.aId === id ? c.bId : c.aId);

export function spouseOf(world: World, id: NpcId): Npc | null {
  const c = coupleOf(world, id);
  return c?.estado === 'casados' ? (world.npcs[partnerId(c, id)] ?? null) : null;
}

export function affairsOf(world: World, id: NpcId): Affair[] {
  return world.affairs.filter((a) => a.aId === id || a.bId === id);
}

/** Casado com alguém da realeza (e não é da realeza). */
export function isConsort(world: World, id: NpcId): boolean {
  const s = spouseOf(world, id);
  return !!s && isRoyal(s.id) && !isRoyal(id);
}

const remember = (world: World, n: Npc, text: string, importance: number) =>
  addMemory(world, n, { timeMin: gameMinutes(world.clock), text, importance, source: 'vivido' });

export function startDating(world: World, a: Npc, b: Npc, fingido?: NpcId): Couple | null {
  if (!canRomance(a) || !canRomance(b) || a.id === b.id || coupleOf(world, a.id) || coupleOf(world, b.id)) return null;
  const c: Couple = { id: `p${world.nextId++}`, aId: a.id, bId: b.id, estado: 'namorando', desdeMin: gameMinutes(world.clock), arranjado: false, ...(fingido ? { fingido } : {}) };
  world.couples.push(c);
  emitEvent(world, { kind: 'namoro', actorId: a.id, targetId: b.id, pos: { ...a.pos }, visibility: 'publico', importance: 4, description: `${a.name} e ${b.name} começaram a namorar` });
  return c;
}

/** Peso da moradia: castelo > mansão > casa (o casal mora na melhor). */
/** Moradia de verdade (o guarda-costas mora no castelo só enquanto serve). */
const realHome = (n: Npc) => n.prevHome ?? n.home;

function homeRank(world: World, n: Npc): number {
  const kind = world.map.locations[realHome(n)]?.kind;
  return kind === 'castelo' ? 3 : kind === 'mansao' ? 2 : kind === 'casa' ? 1 : 0;
}

/**
 * Casa os dois. Se já namoram um ao outro, o namoro vira casamento; senão os dois precisam estar
 * sem par. Moram na melhor moradia (empate: a de `a`). A afinidade mútua fica em pelo menos 40.
 */
export function marry(world: World, a: Npc, b: Npc, opts: { arranjado: boolean; fingido?: NpcId }): Couple | null {
  if (!canRomance(a) || !canRomance(b) || a.id === b.id) return null;
  const ca = coupleOf(world, a.id);
  const cb = coupleOf(world, b.id);
  let c: Couple;
  if (ca && ca === cb && ca.estado === 'namorando') {
    c = ca;
    Object.assign(c, { estado: 'casados', desdeMin: gameMinutes(world.clock), arranjado: opts.arranjado }, opts.fingido ? { fingido: opts.fingido } : {});
  } else {
    if (ca || cb) return null;
    c = { id: `p${world.nextId++}`, aId: a.id, bId: b.id, estado: 'casados', desdeMin: gameMinutes(world.clock), arranjado: opts.arranjado, ...(opts.fingido ? { fingido: opts.fingido } : {}) };
    world.couples.push(c);
  }
  const [fica, muda] = homeRank(world, b) > homeRank(world, a) ? [b, a] : [a, b];
  const destino = realHome(fica);
  if (muda.prevHome) muda.prevHome = destino; // guarda-costas: muda quando deixar o posto
  else muda.home = destino;
  for (const [x, y] of [[a, b], [b, a]] as const) {
    const r = getRelation(x, y.id);
    if (r.afinidade < 40) adjustRelation(x, y.id, { afinidade: 40 - r.afinidade });
  }
  emitEvent(world, { kind: 'casamento', actorId: a.id, targetId: b.id, pos: { ...a.pos }, visibility: 'publico', importance: 6, description: `${a.name} e ${b.name} se casaram` });
  return c;
}

/** Termina o namoro ou separa o casamento (por iniciativa de `porId`). */
export function separate(world: World, c: Couple, porId: NpcId): void {
  world.couples = world.couples.filter((x) => x !== c);
  const a = world.npcs[c.aId];
  const b = world.npcs[c.bId];
  const casados = c.estado === 'casados';
  if (a && b) {
    adjustRelation(a, b.id, { afinidade: -20 });
    adjustRelation(b, a.id, { afinidade: -20 });
    const quem = world.npcs[porId] ?? a;
    emitEvent(world, {
      kind: casados ? 'separacao' : 'fim_namoro',
      actorId: quem.id,
      targetId: partnerId(c, quem.id),
      pos: { ...quem.pos },
      visibility: 'publico',
      importance: casados ? 6 : 4,
      description: casados ? `${a.name} e ${b.name} se separaram` : `${a.name} e ${b.name} terminaram o namoro`,
    });
  }
  // desfazer um casamento que o rei arranjou é uma desfeita ao rei
  if (casados && c.arranjado && world.npcs[porId]) adjustRelation(world.npcs[porId], 'rei', { afinidade: -10 });
}

export function startAffair(world: World, a: Npc, b: Npc, fingido?: NpcId): Affair | null {
  if (!canRomance(a) || !canRomance(b) || a.id === b.id) return null;
  if (spouseOf(world, a.id)?.id === b.id || world.affairs.some((x) => (x.aId === a.id && x.bId === b.id) || (x.aId === b.id && x.bId === a.id))) return null;
  const f: Affair = { id: `q${world.nextId++}`, aId: a.id, bId: b.id, desdeMin: gameMinutes(world.clock), descoberto: false, ...(fingido ? { fingido } : {}) };
  world.affairs.push(f);
  emitEvent(world, { kind: 'caso', actorId: a.id, targetId: b.id, pos: { ...a.pos }, visibility: 'secreto', importance: 6, description: `${a.name} e ${b.name} começaram um caso` });
  return f;
}

/** Alguém saiu do reino (morte, exílio, execução): desfaz pares e casos e interrompe a gravidez. */
export function cleanupFamilyOf(world: World, id: NpcId): void {
  const n = world.npcs[id];
  for (const c of world.couples.filter((x) => x.aId === id || x.bId === id)) {
    world.couples = world.couples.filter((x) => x !== c);
    const p = world.npcs[partnerId(c, id)];
    if (p?.alive && n) remember(world, p, `Perdi ${n.name}`, 7);
  }
  world.affairs = world.affairs.filter((x) => x.aId !== id && x.bId !== id);
  if (n) {
    delete n.gravidaAteMin;
    delete n.gravidaDeId;
  }
  for (const a of world.arrangements ?? []) if (a.status === 'pendente' && (a.aId === id || a.bId === id)) a.status = 'cancelado';
}

/** Ponto único de quem sai do reino (para a família ficar coerente). */
export function onLeaveKingdom(world: World, n: Npc): void {
  cleanupFamilyOf(world, n.id);
}
