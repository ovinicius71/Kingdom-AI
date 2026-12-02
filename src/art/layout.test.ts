import { beforeEach, expect, test } from 'vitest';
import { createWorld } from '../sim/world';
import type { World } from '../sim/types';
import { buildMapGrid, doorOf, isHiddenIndoors, visualSignature } from './layout';
import { TILES } from './tiles';

let w: World;
beforeEach(() => {
  w = createWorld(3);
});
const loc = (id: string) => w.map.locations[id];
const at = (g: string[][], x: number, y: number) => g[y][x];

test('grid 64×48, todas as chaves existem, determinístico', () => {
  const g = buildMapGrid(w, 'telhados');
  expect(g).toHaveLength(48);
  expect(g.every((r) => r.length === 64)).toBe(true);
  for (const row of g) for (const k of row) expect(TILES[k], k).toBeDefined();
  expect(buildMapGrid(w, 'telhados')).toEqual(g);
  expect(buildMapGrid(createWorld(4), 'telhados')).not.toEqual(g);
});

test('telhados: castelo do protótipo (cones, ameias, portão 2×2), casas com empena, capela com campanário', () => {
  const g = buildMapGrid(w, 'telhados');
  const c = loc('sala_do_trono').rect;
  const inCastle = g.slice(c.y, c.y + c.h).flatMap((r) => r.slice(c.x, c.x + c.w));
  for (const k of ['cone_l', 'battlement', 'flag', 'gate_00', 'gate_11']) expect(inCastle, k).toContain(k);
  const h = loc('casa_1').rect;
  expect(at(g, h.x, h.y)).toBe('roof_tl');
  expect(at(g, h.x + h.w - 1, h.y)).toBe('roof_tr');
  const d = doorOf(loc('sala_do_trono'));
  expect(['gate_01', 'gate_11']).toContain(at(g, d.x, d.y));
  const i = loc('igreja').rect;
  expect(g.slice(i.y, i.y + i.h).flatMap((r) => r.slice(i.x, i.x + i.w))).toContain('belfry');
  const t = loc('taverna').rect;
  expect(g.slice(t.y, t.y + t.h).flatMap((r) => r.slice(t.x, t.x + t.w))).toContain('sign_tavern');
});

test('corte: interior de casa é piso de madeira e do castelo é piso de pedra', () => {
  const g = buildMapGrid(w, 'corte');
  const h = loc('casa_1').rect;
  expect(at(g, h.x + 1, h.y + 1)).toBe('floor_wood');
  const c = loc('sala_do_trono').rect;
  expect(at(g, c.x + 3, c.y + 3)).toBe('floor_stone');
});

test('praça tem poço; caminho liga a porta de cada prédio ao poço', () => {
  const g = buildMapGrid(w, 'telhados');
  const p = loc('praca');
  const wells: [number, number][] = [];
  g.forEach((row, y) => row.forEach((k, x) => k === 'well' && wells.push([x, y])));
  expect(wells).toHaveLength(1);
  const [wx, wy] = wells[0];
  expect(wx >= p.rect.x && wx < p.rect.x + p.rect.w && wy >= p.rect.y && wy < p.rect.y + p.rect.h).toBe(true);
  const walk = (k: string) => k === 'path' || k === 'well';
  const reach = new Set<string>([`${wx},${wy}`]);
  const q: [number, number][] = [[wx, wy]];
  while (q.length) {
    const [x, y] = q.shift()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const X = x + dx, Y = y + dy;
      if (X < 0 || Y < 0 || X >= 64 || Y >= 48 || reach.has(`${X},${Y}`) || !walk(g[Y][X])) continue;
      reach.add(`${X},${Y}`);
      q.push([X, Y]);
    }
  }
  for (const l of Object.values(w.map.locations)) {
    if (!['casa', 'mansao', 'castelo', 'igreja', 'quartel', 'prisao', 'taverna'].includes(l.kind)) continue;
    const d = doorOf(l);
    expect(reach.has(`${d.x},${d.y + 1}`), `porta de ${l.id}`).toBe(true);
  }
});

test('campos refletem a lavoura', () => {
  const f = loc('fazendas').rect;
  const tileAt = () => buildMapGrid(w, 'telhados')[f.y + 3][f.x + 3];
  expect(tileAt()).toBe('field_plowed');
  Object.assign(w.economy.farm, { state: 'crescendo', growth: 20 });
  expect(tileAt()).toBe('field_sprout');
  Object.assign(w.economy.farm, { growth: 70 });
  expect(tileAt()).toBe('field_grown');
  Object.assign(w.economy.farm, { state: 'pronta', growth: 100 });
  expect(tileAt()).toBe('field_ripe');
});

test('lote do celeiro: vazio, em obra (andaime) e pronto', () => {
  const lotTile = () => buildMapGrid(w, 'telhados')[11][3];
  expect(['grass', 'tall', 'bush', 'tree', 'path']).toContain(lotTile());
  w.economy.buildings.celeiro = { id: 'celeiro', progressHours: 1, requiredHours: 24, effect: 1, done: false };
  expect(lotTile()).toBe('scaffold');
  w.economy.buildings.celeiro.done = true;
  expect(lotTile()).toBe('thatch_t');
});

test('assinatura muda com lavoura, obras e modo; não muda com o tempo', () => {
  const s0 = visualSignature(w, 'telhados');
  w.clock.simMs += 1000;
  expect(visualSignature(w, 'telhados')).toBe(s0);
  expect(visualSignature(w, 'corte')).not.toBe(s0);
  Object.assign(w.economy.farm, { state: 'crescendo', growth: 10 });
  const s1 = visualSignature(w, 'telhados');
  expect(s1).not.toBe(s0);
  w.economy.farm.growth = 20;
  expect(visualSignature(w, 'telhados')).toBe(s1);
  w.economy.farm.growth = 60;
  expect(visualSignature(w, 'telhados')).not.toBe(s1);
  w.economy.buildings.moinho = { id: 'moinho', progressHours: 0, requiredHours: 36, effect: 1, done: false };
  expect(visualSignature(w, 'telhados')).not.toBe(s1);
});

test('quem está dentro de prédio some no modo telhados, não no corte', () => {
  const n = w.npcs.ferreiro;
  n.pos = { ...loc('casa_1').entry };
  expect(isHiddenIndoors(w, n, 'telhados')).toBe(true);
  expect(isHiddenIndoors(w, n, 'corte')).toBe(false);
  n.pos = { ...loc('praca').entry };
  expect(isHiddenIndoors(w, n, 'telhados')).toBe(false);
});

test('começar uma obra só muda o próprio lote (nada mais no mapa)', () => {
  for (const seed of [1, 7, 42]) {
    const wa = createWorld(seed);
    const before = buildMapGrid(wa, 'telhados');
    wa.economy.buildings.celeiro = { id: 'celeiro', progressHours: 0, requiredHours: 24, effect: 1, done: false };
    const after = buildMapGrid(wa, 'telhados');
    const lot = { x: 2, y: 11, w: 8, h: 2 };
    let diffs = 0;
    for (let y = 0; y < 48; y++) for (let x = 0; x < 64; x++) {
      const inLot = x >= lot.x && x < lot.x + lot.w && y >= lot.y && y < lot.y + lot.h;
      if (!inLot && before[y][x] !== after[y][x]) diffs++;
    }
    expect(diffs, `seed ${seed}`).toBe(0);
  }
});

test('telhados: quem está na clareira em volta do prédio aparece; quem está no prédio some', () => {
  const g = buildMapGrid(w, 'telhados');
  const i = loc('igreja').rect;
  let grassCell: [number, number] | null = null;
  let buildingCell: [number, number] | null = null;
  for (let y = i.y; y < i.y + i.h; y++) for (let x = i.x; x < i.x + i.w; x++) {
    if (g[y][x] === 'grass' && !grassCell) grassCell = [x, y];
    if (g[y][x] === 'belfry' && !buildingCell) buildingCell = [x, y];
  }
  const n = w.npcs.sacerdote;
  n.pos = { x: grassCell![0] + 0.5, y: grassCell![1] + 0.5 };
  expect(isHiddenIndoors(w, n, 'telhados', g)).toBe(false);
  n.pos = { x: buildingCell![0] + 0.5, y: buildingCell![1] + 0.5 };
  expect(isHiddenIndoors(w, n, 'telhados', g)).toBe(true);
});

test('mansões: casa chique do protótipo com porta na entrada e jardim em volta', () => {
  for (const mode of ['telhados', 'corte'] as const) {
    const g = buildMapGrid(w, mode);
    for (const id of ['mansao_1', 'mansao_2', 'mansao_3']) {
      const l = loc(id);
      const d = doorOf(l);
      expect(g[d.y][d.x], id + ' ' + mode).toBe('timber_door');
      if (mode === 'telhados') {
        const tiles = new Set(g.slice(l.rect.y, l.rect.y + l.rect.h).flatMap((r) => r.slice(l.rect.x, l.rect.x + l.rect.w)));
        expect(tiles.has('plum_tl') && tiles.has('chimney') && tiles.has('hedge') && tiles.has('flowers'), id).toBe(true);
      }
    }
  }
});
