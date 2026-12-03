import { gameMinutes } from '../clock';
import { emitEvent } from '../events';
import { DISCREET_RADIUS, distance } from '../map';
import { addMemory } from '../memory';
import { adjustRelation } from '../relations';
import type { Affair, Npc, World } from '../types';
import { spouseOf } from './couples';

/** Distância em que os amantes contam como "juntos". */
const JUNTOS = 2;

/** O cônjuge descobre: raiva do rival e do cônjuge, e uma memória forte (a IA decide o que fazer). */
export function jealousy(world: World, traido: Npc, conjuge: Npc, rival: Npc, texto: string): void {
  adjustRelation(traido, rival.id, { afinidade: -30 });
  adjustRelation(traido, conjuge.id, { afinidade: -20 });
  addMemory(world, traido, { timeMin: gameMinutes(world.clock), text: texto, importance: 8, source: 'vivido' });
}

export function discoverAffair(world: World, f: Affair, traido: Npc): void {
  if (f.descoberto) return;
  f.descoberto = true;
  const s = spouseOf(world, traido.id);
  const conj = s && (s.id === f.aId || s.id === f.bId) ? s : null;
  if (!conj) return;
  const rival = world.npcs[conj.id === f.aId ? f.bId : f.aId];
  if (rival) jealousy(world, traido, conj, rival, `Descobri que ${conj.name} está me traindo com ${rival.name}`);
}

/** Uma hora: amantes juntos são vistos; o cônjuge por perto descobre o caso. */
export function hourlyAffairs(world: World): void {
  for (const f of world.affairs) {
    const a = world.npcs[f.aId];
    const b = world.npcs[f.bId];
    if (!a?.alive || !b?.alive || distance(a.pos, b.pos) > JUNTOS) continue;
    emitEvent(world, { kind: 'vistos_juntos', actorId: a.id, targetId: b.id, pos: { ...a.pos }, visibility: 'discreto', importance: 4, description: `${a.name} e ${b.name} foram vistos juntos` });
    for (const amante of [a, b]) {
      const traido = spouseOf(world, amante.id);
      if (traido?.alive && traido.id !== a.id && traido.id !== b.id && distance(traido.pos, amante.pos) <= DISCREET_RADIUS) discoverAffair(world, f, traido);
    }
  }
}

/** Um casado cortejou alguém: se o cônjuge está perto, ciúme. */
export function courtingSeen(world: World, cortejador: Npc, alvo: Npc): void {
  const traido = spouseOf(world, cortejador.id);
  if (!traido?.alive || traido.id === alvo.id || distance(traido.pos, cortejador.pos) > DISCREET_RADIUS) return;
  jealousy(world, traido, cortejador, alvo, `Vi ${cortejador.name} cortejando ${alvo.name}, na minha frente`);
}
