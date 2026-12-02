// Monta o mapa do Reino em tiles do estilo Vila Pixel (docs/arte/estilo.md).
// Puro: não desenha nada, devolve um grid de chaves de TILES.
import type { BuildingId } from '../sim/economy/types';
import { locationAt, type Location, type LocationKind } from '../sim/map';
import { createRng } from '../sim/rng';
import type { Npc, Vec2, World } from '../sim/types';

export type BuildingMode = 'telhados' | 'corte';

/** Locais com teto: no modo "telhados" quem está dentro não aparece. */
export const INDOOR_KINDS: readonly LocationKind[] = ['castelo', 'igreja', 'quartel', 'prisao', 'taverna', 'casa', 'mansao'];

/** Lotes fixos das construções da economia (em tiles). */
export const BUILDING_LOTS: Record<BuildingId, { x: number; y: number; w: number; h: number }> = {
  celeiro: { x: 2, y: 11, w: 8, h: 2 },
  moinho: { x: 40, y: 11, w: 8, h: 2 },
  deposito: { x: 50, y: 22, w: 12, h: 2 },
};

/** Porta: no meio da última linha do retângulo. */
export function doorOf(l: Location): Vec2 {
  return { x: l.rect.x + Math.floor(l.rect.w / 2), y: l.rect.y + l.rect.h - 1 };
}

function farmTile(world: World): string {
  const f = world.economy.farm;
  if (f.state === 'pronta' || f.state === 'colhendo') return 'field_ripe';
  if (f.state === 'crescendo' && f.growth >= 50) return 'field_grown';
  if (f.state === 'crescendo' || f.state === 'plantando') return 'field_sprout';
  return 'field_plowed';
}

/** Muda só quando o desenho do fundo precisa mudar (nunca com o tempo). */
export function visualSignature(world: World, mode: BuildingMode): string {
  const f = world.economy.farm;
  const obras = Object.values(world.economy.buildings)
    .filter((b) => !!b)
    .map((b) => `${b!.id}:${b!.done ? 1 : 0}`)
    .sort()
    .join(',');
  return `${mode}|${f.state}|${f.growth >= 50 ? 1 : 0}|${obras}`;
}

/** Tiles abertos (a clareira em volta dos prédios): quem está neles continua visível. */
const OPEN_TILES = new Set(['grass', 'tall', 'bush', 'flowers', 'path', 'hedge']);

/**
 * No modo telhados, some quem está dentro de um local coberto. Com o grid desenhado,
 * só conta quem está sobre o prédio, e não na clareira de grama do mesmo retângulo.
 */
export function isHiddenIndoors(world: World, npc: Npc, mode: BuildingMode, grid?: string[][]): boolean {
  if (mode !== 'telhados') return false;
  const l = locationAt(world.map, npc.pos);
  if (!l || !INDOOR_KINDS.includes(l.kind)) return false;
  const t = grid?.[Math.floor(npc.pos.y)]?.[Math.floor(npc.pos.x)];
  return !(t && OPEN_TILES.has(t));
}

// ---------- composição de cada local (plantas do protótipo "Noite") ----------

type Grid = string[][];
type Put = (x: number, y: number, tile: string, solid?: boolean) => void;
type Plan = (string | null)[][];

const _ = null;
/** Castelo do protótipo (10×6): torres com teto cônico, menagem, ameias, portão 2×2, estandartes. */
const CASTLE: Plan = [
  [_, 'flag', _, _, _, _, _, _, _, 'flag'],
  ['cone_l', 'cone_r', 'void', 'slate_tl', 'slate_t', 'slate_t', 'slate_tr', 'void', 'cone_l', 'cone_r'],
  ['tower_l', 'tower_r', 'void', 'stone_win', 'stone', 'stone', 'stone_win', 'void', 'tower_l', 'tower_r'],
  ['tower_win', 'tower_r', 'battlement', 'battlement', 'battlement', 'battlement', 'battlement', 'battlement', 'tower_win', 'tower_r'],
  ['tower_l', 'tower_slit', 'stone_slit', 'stone', 'gate_00', 'gate_10', 'stone', 'stone_slit', 'tower_l', 'tower_slit'],
  ['tower_l', 'tower_r', 'stone_banner', 'stone', 'gate_01', 'gate_11', 'stone', 'stone_banner', 'tower_l', 'tower_r'],
];
/** Capela do protótipo (3×5), porta no meio da última linha. */
const CHAPEL: Plan = [
  [_, 'cross', _],
  [_, 'belfry', _],
  ['slate_tl', 'slate_t', 'slate_tr'],
  ['stone', 'rose', 'stone'],
  ['lancet', 'chapel_door', 'lancet'],
];
/** Casa chique do protótipo (5×5) como taverna: placa ao lado da porta. */
const TAVERN: Plan = [
  [_, _, _, 'chimney', _],
  ['plum_tl', 'plum_t', 'plum_t', 'plum_t', 'plum_tr'],
  ['plum_l', 'plum', 'plum', 'plum', 'plum_r'],
  ['timber_win', 'timber', 'timber_win', 'timber2', 'timber_win'],
  ['timber_win', 'sign_tavern', 'timber_door', 'timber', 'timber_win'],
];

/** Casa chique do protótipo (5×5) como mansão da corte. */
const MANOR: Plan = [
  [_, _, _, 'chimney', _],
  ['plum_tl', 'plum_t', 'plum_t', 'plum_t', 'plum_tr'],
  ['plum_l', 'plum', 'plum', 'plum', 'plum_r'],
  ['timber_win', 'timber', 'timber_win', 'timber2', 'timber_win'],
  ['timber_win', 'timber2', 'timber_door', 'timber', 'timber_win'],
];

/** Assenta uma planta com o canto (px, py); null mantém o terreno (clareira). */
function stamp(plan: Plan, px: number, py: number, put: Put): void {
  plan.forEach((row, j) => row.forEach((t, i) => t !== null && put(px + i, py + j, t)));
}

/** Clareira: o retângulo do local vira grama rala antes da construção (destaca a silhueta). */
function clear(l: Location, put: Put): void {
  for (let yy = l.rect.y; yy < l.rect.y + l.rect.h; yy++) for (let xx = l.rect.x; xx < l.rect.x + l.rect.w; xx++) put(xx, yy, 'grass', true);
}

/** Portão 2×2 com a folha da direita na porta do local. */
function gate2x2(door: Vec2, put: Put): void {
  put(door.x - 1, door.y - 1, 'gate_00');
  put(door.x, door.y - 1, 'gate_10');
  put(door.x - 1, door.y, 'gate_01');
  put(door.x, door.y, 'gate_11');
}

/** Modo corte: contorno do material, piso por dentro. */
function cutaway(l: Location, wall: string, floor: string, put: Put): void {
  const { x, y, w, h } = l.rect;
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) {
      const border = xx === x || xx === x + w - 1 || yy === y || yy === y + h - 1;
      put(xx, yy, border ? wall : floor);
    }
  }
}

function compose(l: Location, mode: BuildingMode, put: Put, world: World): void {
  const { x, y, w, h } = l.rect;
  const door = doorOf(l);
  const corte = mode === 'corte';
  const cx = x + Math.floor(w / 2);

  switch (l.kind) {
    case 'casa': {
      if (corte) {
        cutaway(l, 'wall', 'floor_wood', put);
        put(door.x, door.y, 'door');
        break;
      }
      for (let xx = x; xx < x + w; xx++) {
        const edge = xx === x ? 'l' : xx === x + w - 1 ? 'r' : '';
        put(xx, y, edge === 'l' ? 'roof_tl' : edge === 'r' ? 'roof_tr' : 'roof_t');
        for (let yy = y + 1; yy < y + h - 1; yy++) put(xx, yy, edge ? `roof_${edge}` : 'roof');
        const r = hash01(world.seed + 7, xx, y);
        put(xx, y + h - 1, xx === door.x ? 'door' : r < 0.6 ? 'wall_win' : r < 0.8 ? 'wall_dark' : 'wall');
      }
      break;
    }
    case 'castelo':
      clear(l, put);
      if (corte) {
        cutaway(l, 'stone', 'floor_stone', put);
        for (let xx = x; xx < x + w; xx++) put(xx, y, 'battlement');
        put(x, y, 'tower_l');
        put(x + w - 1, y, 'tower_r');
        put(cx, y, 'flag');
        gate2x2(door, put);
        break;
      }
      stamp(CASTLE, door.x - 5, y + h - CASTLE.length, put);
      break;
    case 'igreja':
      clear(l, put);
      if (corte) {
        cutaway(l, 'stone', 'floor_stone', put);
        put(cx, y + 1, 'belfry');
        put(door.x, door.y, 'chapel_door');
        break;
      }
      stamp(CHAPEL, door.x - 1, y + h - CHAPEL.length, put);
      break;
    case 'taverna':
      clear(l, put);
      if (corte) {
        cutaway(l, 'timber', 'floor_wood', put);
        put(x + 1, y + 1, 'sign_tavern');
        put(door.x, door.y, 'timber_door');
        break;
      }
      stamp(TAVERN, door.x - 2, y + h - TAVERN.length, put);
      break;
    case 'mansao': {
      if (corte) {
        cutaway(l, 'timber', 'floor_wood', put);
        put(door.x, door.y, 'timber_door');
        break;
      }
      // jardim: sebe na volta, canteiros de flores e a casa chique no meio
      for (let yy = y; yy < y + h; yy++) {
        for (let xx = x; xx < x + w; xx++) {
          const edge = yy === y || xx === x || xx === x + w - 1;
          put(xx, yy, edge ? 'hedge' : hash01(world.seed + 11, xx, yy) < 0.35 ? 'flowers' : 'grass', true);
        }
      }
      stamp(MANOR, door.x - 2, y + h - MANOR.length, put);
      break;
    }
    case 'quartel':
    case 'prisao': {
      if (corte) {
        cutaway(l, 'stone', 'floor_stone', put);
        for (let xx = x; xx < x + w; xx++) put(xx, y, 'battlement');
        gate2x2(door, put);
        break;
      }
      const quartel = l.kind === 'quartel';
      const bodyTop = quartel ? y + 3 : y; // o quartel tem telhado de ardósia; a prisão é só muralha
      if (quartel) {
        clear(l, put);
        for (let xx = x + 1; xx < x + w - 1; xx++) {
          const edge = xx === x + 1 ? 'l' : xx === x + w - 2 ? 'r' : '';
          put(xx, y + 1, edge === 'l' ? 'slate_tl' : edge === 'r' ? 'slate_tr' : 'slate_t');
          put(xx, y + 2, edge ? `slate_${edge}` : 'slate');
        }
        put(x + 1, y, 'flag');
        put(x + w - 2, y, 'flag');
      }
      for (let yy = bodyTop; yy < y + h; yy++) {
        for (let xx = x; xx < x + w; xx++) {
          let t = 'stone';
          if (yy === bodyTop) t = 'battlement';
          else if ((yy - bodyTop) % 2 === 1 && (xx - x) % 2 === 1) t = 'stone_slit';
          else if (quartel && yy === bodyTop + 2 && (xx === x + 1 || xx === x + w - 2)) t = 'stone_banner';
          if (xx === x) t = yy === bodyTop ? 'battlement' : 'tower_l';
          if (xx === x + w - 1) t = yy === bodyTop ? 'battlement' : 'tower_r';
          put(xx, yy, t);
        }
      }
      gate2x2(door, put);
      break;
    }
    case 'praca':
      // chão aberto (não sólido) com o poço no meio
      for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) put(xx, yy, yy === y + Math.floor(h / 2) && xx === cx ? 'well' : 'path', false);
      break;
    case 'mercado':
      for (let yy = y; yy < y + h; yy++) {
        for (let xx = x; xx < x + w; xx++) {
          const row = (yy - y) % 4;
          const gap = (xx - x) % 4 === 3;
          put(xx, yy, !gap && row === 1 ? 'stall_awning' : !gap && row === 2 ? 'stall_counter' : 'path', false);
        }
      }
      break;
    case 'fazenda': {
      const t = farmTile(world);
      for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) put(xx, yy, yy === y && xx !== cx ? 'fence' : yy === y ? 'path' : t, false);
      break;
    }
    case 'floresta':
      break; // feita no terreno (mata fechada)
  }
}

function composeLot(id: BuildingId, done: boolean, put: Put): void {
  const { x, y, w, h } = BUILDING_LOTS[id];
  const mid = x + Math.floor(w / 2);
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) {
      if (!done) {
        put(xx, yy, 'scaffold');
        continue;
      }
      const top = yy === y;
      const edge = xx === x ? 'tl' : xx === x + w - 1 ? 'tr' : 't';
      if (id === 'celeiro') {
        if (top) put(xx, yy, `thatch_${edge}`);
        else put(xx, yy, xx === x || xx === x + w - 1 ? 'hay' : xx === mid - 1 ? 'barn_door_00' : xx === mid ? 'barn_door_10' : xx === x + w - 2 ? 'barn_loft' : 'barn_wall');
      } else if (id === 'moinho') {
        if (top) put(xx, yy, xx === mid ? 'mill_blades' : `slate_${edge}`);
        else put(xx, yy, xx === mid ? 'door' : xx % 3 === 0 ? 'stone_win' : 'stone');
      } else {
        if (top) put(xx, yy, edge === 't' && (xx - x) % 3 === 1 ? 'logs' : `thatch_${edge}`);
        else put(xx, yy, xx === mid - 1 ? 'barn_door_00' : xx === mid ? 'barn_door_10' : 'barn_wall');
      }
    }
  }
}

// ---------- caminhos ----------

/** Dijkstra numa grade: andar sobre caminho existente é mais barato, então as ruas se juntam. */
function route(grid: Grid, solid: boolean[][], from: Vec2, to: Vec2, jitter: (x: number, y: number) => number): void {
  const H = grid.length;
  const W = grid[0].length;
  const dist = new Float64Array(W * H).fill(Infinity);
  const prev = new Int32Array(W * H).fill(-1);
  const idx = (x: number, y: number) => y * W + x;
  const heap: [number, number][] = [];
  const push = (d: number, i: number) => {
    heap.push([d, i]);
    let k = heap.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (heap[p][0] <= heap[k][0]) break;
      [heap[p], heap[k]] = [heap[k], heap[p]];
      k = p;
    }
  };
  const pop = (): [number, number] => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1;
        const r = l + 1;
        let m = k;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === k) break;
        [heap[m], heap[k]] = [heap[k], heap[m]];
        k = m;
      }
    }
    return top;
  };
  const target = idx(to.x, to.y);
  dist[idx(from.x, from.y)] = 0;
  push(0, idx(from.x, from.y));
  while (heap.length) {
    const [d, i] = pop();
    if (d > dist[i]) continue;
    if (i === target) break;
    const x = i % W;
    const y = (i - x) / W;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const X = x + dx;
      const Y = y + dy;
      if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
      const j = idx(X, Y);
      if (solid[Y][X] && j !== target) continue;
      const t = grid[Y][X];
      const nd = d + (t === 'path' || t === 'well' ? 0.35 : 1 + jitter(X, Y) * 0.25);
      if (nd < dist[j]) {
        dist[j] = nd;
        prev[j] = i;
        push(nd, j);
      }
    }
  }
  if (!Number.isFinite(dist[target])) return;
  for (let i = target; i !== -1; i = prev[i]) {
    const x = i % W;
    const y = (i - x) / W;
    if (!solid[y][x] && grid[y][x] !== 'well') grid[y][x] = 'path';
  }
}

/** Número de 0 a 1 fixo para cada posição: as ruas não mudam quando outra coisa no mapa muda. */
function hash01(seed: number, x: number, y: number): number {
  let h = (seed ^ Math.imul(x, 374761393) ^ Math.imul(y, 668265263)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// ---------- mapa completo ----------

export function buildMapGrid(world: World, mode: BuildingMode): Grid {
  const W = world.map.width;
  const H = world.map.height;
  const rng = createRng(world.seed ^ 0x9e3779b9);
  const grid: Grid = Array.from({ length: H }, () => Array<string>(W).fill('grass'));
  const solid: boolean[][] = Array.from({ length: H }, () => Array<boolean>(W).fill(false));

  // 1. vegetação por ruído suavizado
  const nz = Array.from({ length: H }, () => Array.from({ length: W }, () => rng.next()));
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let s = 0;
      let c = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const X = x + dx;
          const Y = y + dy;
          if (X >= 0 && Y >= 0 && X < W && Y < H) {
            s += nz[Y][X];
            c++;
          }
        }
      }
      grid[y][x] = s / c > 0.5 ? 'tall' : 'grass';
    }
  }

  // 2. borda de floresta e a Floresta (mata fechada)
  const forest = Object.values(world.map.locations).find((l) => l.kind === 'floresta');
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const d = Math.min(x, y, W - 1 - x, H - 1 - y);
      const inForest = forest && x >= forest.rect.x && x < forest.rect.x + forest.rect.w && y >= forest.rect.y && y < forest.rect.y + forest.rect.h;
      const r = rng.next();
      if (d === 0 || (d === 1 && r < 0.45) || (inForest && r < 0.85)) {
        grid[y][x] = rng.next() < 0.8 ? 'tree' : 'tree2';
        solid[y][x] = true;
      }
    }
  }

  // 3. locais
  const put: Put = (x, y, tile, isSolid = true) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    grid[y][x] = tile;
    solid[y][x] = isSolid;
  };
  for (const l of Object.values(world.map.locations)) compose(l, mode, put, world);
  for (const [id, b] of Object.entries(world.economy.buildings)) if (b) composeLot(id as BuildingId, b.done, put);
  // os lotes nunca entram nas rotas (nem vazios): assim começar uma obra não mexe nas ruas
  for (const lot of Object.values(BUILDING_LOTS)) {
    for (let yy = lot.y; yy < lot.y + lot.h; yy++) for (let xx = lot.x; xx < lot.x + lot.w; xx++) if (yy < H && xx < W) solid[yy][xx] = true;
  }

  // 4. caminhos de cada porta (e das áreas abertas) até o poço
  const praca = world.map.locations.praca;
  const well = { x: praca.rect.x + Math.floor(praca.rect.w / 2), y: praca.rect.y + Math.floor(praca.rect.h / 2) };
  const jitter = (x: number, y: number) => hash01(world.seed, x, y);
  const starts: Vec2[] = [];
  for (const l of Object.values(world.map.locations)) {
    if (INDOOR_KINDS.includes(l.kind)) {
      const d = doorOf(l);
      starts.push({ x: d.x, y: d.y + 1 });
    } else if (l.kind === 'mercado' || l.kind === 'fazenda') {
      starts.push({ x: l.rect.x + Math.floor(l.rect.w / 2), y: l.rect.y - 1 });
    } else if (l.kind === 'floresta') {
      starts.push({ x: l.rect.x - 1, y: l.rect.y + Math.floor(l.rect.h / 2) });
    }
  }
  // as mais próximas primeiro: as ruas de longe aproveitam as de perto
  starts.sort((a, b) => Math.hypot(a.x - well.x, a.y - well.y) - Math.hypot(b.x - well.x, b.y - well.y));
  for (const s of starts) {
    if (s.y < 0 || s.y >= H || solid[s.y][s.x]) continue;
    route(grid, solid, s, well, jitter);
  }

  // 5. decoração solta (só em terreno livre), com RNG própria: não depende de quantas rotas foram calculadas
  const deco = createRng(world.seed ^ 0x51ed27);
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      if (solid[y][x] || locationAt(world.map, { x, y })) continue;
      const t = grid[y][x];
      const r = deco.next();
      if ((t === 'grass' || t === 'tall') && r < 0.04) grid[y][x] = 'bush';
      else if (t === 'tall' && r < 0.07) grid[y][x] = 'tree';
    }
  }
  return grid;
}

const gridCache = new WeakMap<World, { key: string; grid: Grid }>();

/** Mesmo que buildMapGrid, mas reaproveita o grid enquanto nada visível muda (para quem consulta várias vezes). */
export function cachedMapGrid(world: World, mode: BuildingMode): Grid {
  const key = mode + '|' + visualSignature(world, mode);
  const hit = gridCache.get(world);
  if (hit && hit.key === key) return hit.grid;
  const grid = buildMapGrid(world, mode);
  gridCache.set(world, { key, grid });
  return grid;
}
