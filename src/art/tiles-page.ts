// Folha de tiles do jogo (só para revisar arte em desenvolvimento: /tiles.html).
import { rasterGrid, type Bitmap } from './raster';
import { TILES } from './tiles';

function canvasOf(b: Bitmap, scale: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = b.width * scale;
  c.height = b.height * scale;
  const ctx = c.getContext('2d')!;
  const tmp = document.createElement('canvas');
  tmp.width = b.width;
  tmp.height = b.height;
  tmp.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(b.data), b.width, b.height), 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(tmp, 0, 0, c.width, c.height);
  return c;
}

function figure(parent: string, b: Bitmap, scale: number, label: string): void {
  const f = document.createElement('figure');
  f.append(canvasOf(b, scale));
  const cap = document.createElement('figcaption');
  cap.textContent = label;
  f.append(cap);
  document.getElementById(parent)!.append(f);
}

for (const key of Object.keys(TILES)) figure('tiles', rasterGrid([[key]]), 8, key);

const g = (rows: string[]) => rows.map((r) => r.split(' '));
const SAMPLES: Record<string, string[][]> = {
  casa: g(['grass grass grass grass grass grass', 'grass roof roof roof roof grass', 'grass roof roof roof roof grass', 'grass wall door wall wall grass', 'grass grass path grass grass grass']),
  castelo: g([
    'tower_top battlement battlement flag battlement battlement tower_top',
    'castle_wall castle_roof castle_roof castle_roof castle_roof castle_roof castle_wall',
    'castle_wall castle_roof castle_roof castle_roof castle_roof castle_roof castle_wall',
    'castle_wall castle_wall castle_wall castle_wall castle_wall castle_wall castle_wall',
    'castle_wall castle_wall castle_wall gate castle_wall castle_wall castle_wall',
    'grass grass grass path grass grass grass',
  ]),
  capela: g(['tall bell tall tall', 'chapel_roof chapel_roof chapel_roof chapel_roof', 'chapel_roof chapel_roof chapel_roof chapel_roof', 'wall wall door wall', 'grass grass path grass']),
  celeiro: g(['barn_roof barn_roof barn_roof barn_roof barn_roof', 'barn_roof barn_roof barn_roof barn_roof barn_roof', 'wood_wall wood_wall barn_door wood_wall wood_wall', 'hay grass path grass hay']),
  mercado: g(['awning awning awning grass awning awning awning', 'stall stall stall path stall stall stall', 'path path path path path path path']),
  campos: g(['field_plowed field_plowed field_sprout field_sprout', 'field_grown field_grown field_ripe field_ripe']),
  corte_casa: g(['wall wall wall wall', 'wall floor_wood floor_wood wall', 'wall floor_wood villager wall', 'wall door wall wall']),
  corte_castelo: g(['castle_wall castle_wall castle_wall castle_wall castle_wall', 'castle_wall floor_stone floor_stone villager castle_wall', 'castle_wall floor_stone floor_stone floor_stone castle_wall', 'castle_wall castle_wall gate castle_wall castle_wall']),
  prisao_quartel: g(['battlement battlement flag battlement', 'castle_wall bars castle_wall bars', 'castle_wall castle_wall gate castle_wall']),
  pessoas: g(['path villager path peasant path villager2', 'grass peasant tall villager grass grass']),
};
for (const [name, grid] of Object.entries(SAMPLES)) figure('samples', rasterGrid(grid), 4, name);
