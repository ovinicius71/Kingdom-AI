import type { LocationId, Vec2 } from './types';

export type LocationKind = 'castelo' | 'praca' | 'mercado' | 'fazenda' | 'floresta' | 'quartel' | 'prisao' | 'igreja' | 'taverna' | 'casa' | 'mansao';

export interface Location {
  id: LocationId;
  name: string;
  kind: LocationKind;
  rect: { x: number; y: number; w: number; h: number };
  entry: Vec2;
}

export interface GameMap { width: number; height: number; locations: Record<LocationId, Location> }

export const MAP_W = 64;
export const MAP_H = 48;
/** Passo calmo: 1,5 tile por segundo de simulação (em 1x). */
export const NPC_SPEED_TILES_PER_S = 1.5;
export const VISION_RADIUS = 6;
export const DISCREET_RADIUS = 3;
export const INTERACT_DIST = 1.5;

const FIXED: [LocationId, string, LocationKind, number, number, number, number][] = [
  ['sala_do_trono', 'Sala do Trono', 'castelo', 26, 2, 12, 8],
  ['igreja', 'Igreja', 'igreja', 40, 2, 8, 8],
  ['quartel', 'Quartel', 'quartel', 14, 2, 10, 8],
  ['prisao', 'Prisão', 'prisao', 2, 2, 8, 6],
  ['floresta', 'Floresta', 'floresta', 50, 2, 12, 20],
  ['taverna', 'Taverna', 'taverna', 16, 14, 8, 6],
  ['praca', 'Praça', 'praca', 26, 14, 12, 8],
  ['mercado', 'Mercado', 'mercado', 40, 14, 8, 8],
  ['fazendas', 'Fazendas', 'fazenda', 2, 34, 28, 12],
  // mansões da corte no canto sudeste (casa chique com jardim)
  ['mansao_1', 'Mansão do Chanceler', 'mansao', 34, 35, 8, 7],
  ['mansao_2', 'Mansão de Aldric', 'mansao', 44, 35, 8, 7],
  ['mansao_3', 'Mansão de Severino', 'mansao', 54, 35, 8, 7],
];

/** Posições das casas (4x3): duas fileiras largas no meio e um bloco no canto sudeste. */
function houseSlots(): { x: number; y: number }[] {
  const slots: { x: number; y: number }[] = [];
  // casas só nas duas fileiras centrais: o canto sudeste é das mansões
  for (const y of [24, 28]) for (let x = 2; x + 4 <= 62; x += 5) slots.push({ x, y });
  return slots;
}

function makeLocation(id: LocationId, name: string, kind: LocationKind, x: number, y: number, w: number, h: number): Location {
  return { id, name, kind, rect: { x, y, w, h }, entry: { x: x + Math.floor(w / 2), y: y + Math.floor(h / 2) } };
}

export function createDefaultMap(homeCount: number): GameMap {
  const slots = houseSlots();
  if (homeCount > slots.length) throw new Error(`no máximo ${slots.length} casas cabem no mapa`);
  const locations: Record<LocationId, Location> = {};
  for (const [id, name, kind, x, y, w, h] of FIXED) locations[id] = makeLocation(id, name, kind, x, y, w, h);
  for (let i = 0; i < homeCount; i++) {
    const id = `casa_${i + 1}`;
    locations[id] = makeLocation(id, `Casa ${i + 1}`, 'casa', slots[i].x, slots[i].y, 4, 3);
  }
  return { width: MAP_W, height: MAP_H, locations };
}

export function locationAt(map: GameMap, p: Vec2): Location | null {
  for (const l of Object.values(map.locations)) {
    const r = l.rect;
    if (p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h) return l;
  }
  return null;
}

export function distance(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function stepToward(pos: Vec2, target: Vec2, simDtMs: number): { pos: Vec2; arrived: boolean } {
  const d = distance(pos, target);
  const step = (NPC_SPEED_TILES_PER_S * simDtMs) / 1000;
  if (d <= step) return { pos: { x: target.x, y: target.y }, arrived: true };
  return { pos: { x: pos.x + ((target.x - pos.x) / d) * step, y: pos.y + ((target.y - pos.y) / d) * step }, arrived: false };
}

/** Normaliza para busca: sem acento, minúsculo, espaços viram '_'. */
export function normalizeKey(s: string): string {
  return s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim().replace(/\s+/g, '_');
}

export function findLocation(map: GameMap, query: string): Location | null {
  const q = normalizeKey(query);
  for (const l of Object.values(map.locations)) if (l.id === q || normalizeKey(l.name) === q) return l;
  return null;
}
