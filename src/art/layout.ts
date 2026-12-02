// Monta o mapa do Reino em tiles do estilo Vila Pixel (docs/arte/estilo.md).
// Puro: não desenha nada, devolve um grid de chaves de TILES.
import type { BuildingId } from '../sim/economy/types';
import { locationAt, type Location, type LocationKind } from '../sim/map';
import { createRng } from '../sim/rng';
import type { Npc, Vec2, World } from '../sim/types';

export type BuildingMode = 'telhados' | 'corte';

/** Locais com teto: no modo "telhados" quem está dentro não aparece. */
export const INDOOR_KINDS: readonly LocationKind[] = ['castelo', 'igreja', 'quartel', 'prisao', 'taverna', 'casa'];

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

export function isHiddenIndoors(world: World, npc: Npc, mode: BuildingMode): boolean {
  if (mode !== 'telhados') return false;
  const l = locationAt(world.map, npc.pos);
  return !!l && INDOOR_KINDS.includes(l.kind);
}

// ---------- composição de cada local ----------

type Grid = string[][];
type Put = (x: number, y: number, tile: string, solid?: boolean) => void;

function compose(l: Location, mode: BuildingMode, put: Put, world: World): void {
  const { x, y, w, h } = l.rect;
  const door = doorOf(l);
  const corte = mode === 'corte';
  const border = (xx: number, yy: number) => xx === x || xx === x + w - 1 || yy === y || yy === y + h - 1;
  const each = (fn: (xx: number, yy: number) => string) => {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) put(xx, yy, fn(xx, yy));
  };
  const cx = x + Math.floor(w / 2);

  switch (l.kind) {
    case 'casa':
      each((xx, yy) => (corte ? (border(xx, yy) ? 'wall' : 'floor_wood') : yy < y + h - 1 ? 'roof' : 'wall'));
      put(door.x, door.y, 'door');
      break;
    case 'castelo':
      each((xx, yy) => {
        if (yy === y) return xx === x || xx === x + w - 1 ? 'tower_top' : 'battlement';
        if (corte) return border(xx, yy) ? 'castle_wall' : 'floor_stone';
        return yy < y + h - 3 && xx > x && xx < x + w - 1 ? 'castle_roof' : 'castle_wall';
      });
      put(cx, y, 'flag');
      put(door.x, door.y, 'gate');
      break;
    case 'igreja':
      each((xx, yy) => (corte ? (border(xx, yy) ? 'wall' : 'floor_stone') : yy < y + h - 2 ? 'chapel_roof' : 'wall'));
      put(cx, corte ? y + 1 : y, 'bell');
      put(door.x, door.y, 'door');
      break;
    case 'quartel':
      each((xx, yy) => {
        if (yy === y) return 'battlement';
        if (corte) return border(xx, yy) ? 'castle_wall' : 'floor_stone';
        return yy <= y + 3 && xx > x && xx < x + w - 1 ? 'roof' : 'castle_wall';
      });
      put(cx, y, 'flag');
      put(door.x, door.y, 'gate');
      break;
    case 'prisao':
      each((xx, yy) => {
        if (yy === y) return 'battlement';
        if (corte && !border(xx, yy)) return 'floor_stone';
        return yy === y + 2 && (xx - x) % 2 === 1 ? 'bars' : 'castle_wall';
      });
      put(door.x, door.y, 'gate');
      break;
    case 'taverna':
      each((xx, yy) => (corte ? (border(xx, yy) ? 'wall' : 'floor_wood') : yy < y + 3 ? 'roof' : 'wall'));
      put(door.x - 2, corte ? y + 1 : y + h - 2, 'tavern_sign');
      put(door.x, door.y, 'door');
      break;
    case 'praca':
      // chão aberto (não sólido) com o poço no meio
      for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) put(xx, yy, yy === y + Math.floor(h / 2) && xx === cx ? 'well' : 'path', false);
      break;
    case 'mercado':
      for (let yy = y; yy < y + h; yy++) {
        for (let xx = x; xx < x + w; xx++) {
          const row = (yy - y) % 4;
          const gap = (xx - x) % 4 === 3;
          put(xx, yy, !gap && row === 1 ? 'awning' : !gap && row === 2 ? 'stall' : 'path', false);
        }
      }
      break;
    case 'fazenda': {
      const t = farmTile(world);
      for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) put(xx, yy, t, false);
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
      if (id === 'celeiro') put(xx, yy, top ? 'barn_roof' : xx === mid ? 'barn_door' : xx === x || xx === x + w - 1 ? 'hay' : 'wood_wall');
      else if (id === 'moinho') put(xx, yy, top ? (xx === mid ? 'mill_blades' : 'roof') : xx === mid ? 'door' : 'wall');
      else put(xx, yy, top ? ((xx - x) % 3 === 0 ? 'logs' : 'barn_roof') : xx === mid ? 'barn_door' : 'wood_wall');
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
