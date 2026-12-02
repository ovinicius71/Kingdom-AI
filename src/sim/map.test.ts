import { expect, test } from 'vitest';
import { createDefaultMap, findLocation, locationAt, stepToward, MAP_W, MAP_H, NPC_SPEED_TILES_PER_S, type Location } from './map';

const map = createDefaultMap(20);
const overlaps = (a: Location['rect'], b: Location['rect']) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test('locais fixos existem e não se sobrepõem', () => {
  for (const id of ['sala_do_trono', 'praca', 'mercado', 'fazendas', 'floresta', 'quartel', 'prisao', 'igreja', 'taverna', 'casa_1', 'casa_20'])
    expect(map.locations[id], id).toBeDefined();
  const ls = Object.values(map.locations);
  for (const a of ls) for (const b of ls) if (a !== b) expect(overlaps(a.rect, b.rect), `${a.id} x ${b.id}`).toBe(false);
});

test('locais cabem no mapa', () => {
  for (const l of Object.values(map.locations)) {
    expect(l.rect.x).toBeGreaterThanOrEqual(0);
    expect(l.rect.y).toBeGreaterThanOrEqual(0);
    expect(l.rect.x + l.rect.w).toBeLessThanOrEqual(MAP_W);
    expect(l.rect.y + l.rect.h).toBeLessThanOrEqual(MAP_H);
  }
});

test('entry está dentro do próprio local', () => {
  for (const l of Object.values(map.locations)) expect(locationAt(map, l.entry)?.id).toBe(l.id);
});

test('stepToward anda 1,5 tile/s e chega', () => {
  expect(NPC_SPEED_TILES_PER_S).toBe(1.5);
  const r = stepToward({ x: 0, y: 0 }, { x: 10, y: 0 }, 1000);
  expect(r.pos.x).toBeCloseTo(1.5);
  expect(r.arrived).toBe(false);
  const r2 = stepToward({ x: 9.5, y: 0 }, { x: 10, y: 0 }, 1000);
  expect(r2.pos).toEqual({ x: 10, y: 0 });
  expect(r2.arrived).toBe(true);
});

test('findLocation ignora caixa e acento', () => {
  expect(findLocation(map, 'Praça')?.id).toBe('praca');
  expect(findLocation(map, 'SALA_DO_TRONO')?.id).toBe('sala_do_trono');
  expect(findLocation(map, 'sala do trono')?.id).toBe('sala_do_trono');
  expect(findLocation(map, 'Lua')).toBeNull();
});

test('nomes das mansões cabem no mapa sem encostar no vizinho (com 1 tile de folga)', () => {
  const ms = ['mansao_1', 'mansao_2', 'mansao_3'].map((id) => map.locations[id]);
  for (let i = 0; i + 1 < ms.length; i++) {
    const letters = ms[i].name.normalize('NFD').replace(/\p{Diacritic}/gu, '').length;
    // no mapa: tile = 16 px e letra = 8 px (2 letras por tile); pede 1 tile de folga
    expect(ms[i].rect.x * 2 + letters + 2, ms[i].name).toBeLessThanOrEqual(ms[i + 1].rect.x * 2);
  }
});

test('três mansões no canto sudeste, sem encostar nas casas nem nas fazendas', () => {
  for (const id of ['mansao_1', 'mansao_2', 'mansao_3']) {
    const m = map.locations[id];
    expect(m?.kind, id).toBe('mansao');
    expect(m.rect.x).toBeGreaterThanOrEqual(32);
    expect(m.rect.y).toBeGreaterThanOrEqual(33);
  }
  for (const l of Object.values(map.locations).filter((l) => l.kind === 'casa')) expect(l.rect.y, l.id).toBeLessThan(32);
});
