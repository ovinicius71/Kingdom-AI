import { gameMinutes } from './clock';
import { DISCREET_RADIUS, VISION_RADIUS, distance } from './map';
import { addMemory } from './memory';
import type { NpcId, World, WorldEvent } from './types';

export const MAX_EVENTS = 1000;

/** NPCs vivos (exceto ator e alvo) que veem o evento, conforme a visibilidade. */
export function witnessesOf(world: World, e: WorldEvent): NpcId[] {
  const radius = e.visibility === 'publico' ? VISION_RADIUS : e.visibility === 'discreto' ? DISCREET_RADIUS : -1;
  if (radius < 0) return [];
  return Object.values(world.npcs)
    .filter((n) => n.alive && n.id !== e.actorId && n.id !== e.targetId && distance(n.pos, e.pos) <= radius)
    .map((n) => n.id);
}

export function emitEvent(world: World, e: Omit<WorldEvent, 'id' | 'timeMin'>): WorldEvent {
  const ev: WorldEvent = { ...e, id: `e${world.nextId++}`, timeMin: gameMinutes(world.clock) };
  world.events.push(ev);
  if (world.events.length > MAX_EVENTS) world.events.splice(0, world.events.length - MAX_EVENTS);

  for (const id of new Set([ev.actorId, ev.targetId])) {
    const n = id ? world.npcs[id] : undefined;
    if (n?.alive) addMemory(world, n, { timeMin: ev.timeMin, text: ev.description, importance: ev.importance, source: 'vivido', eventId: ev.id });
  }
  for (const id of witnessesOf(world, ev)) {
    addMemory(world, world.npcs[id], {
      timeMin: ev.timeMin,
      text: 'Vi: ' + ev.description,
      importance: Math.max(1, ev.importance - 1),
      source: 'visto',
      eventId: ev.id,
    });
  }
  return ev;
}
