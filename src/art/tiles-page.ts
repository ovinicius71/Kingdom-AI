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
  casa: g(['grass grass grass grass grass grass', 'grass roof_tl roof_t roof_t roof_tr grass', 'grass roof_l roof roof roof_r grass', 'grass wall_win door wall_dark wall_win grass', 'grass grass path grass grass grass']),
  castelo: g([
    'grass flag grass grass grass grass grass grass grass flag',
    'cone_l cone_r void slate_tl slate_t slate_t slate_tr void cone_l cone_r',
    'tower_l tower_r void stone_win stone stone stone_win void tower_l tower_r',
    'tower_win tower_r battlement battlement battlement battlement battlement battlement tower_win tower_r',
    'tower_l tower_slit stone_slit stone gate_00 gate_10 stone stone_slit tower_l tower_slit',
    'tower_l tower_r stone_banner stone gate_01 gate_11 stone stone_banner tower_l tower_r',
  ]),
  capela: g(['grass cross grass', 'grass belfry grass', 'slate_tl slate_t slate_tr', 'stone rose stone', 'lancet chapel_door lancet']),
  taverna: g(['grass grass grass chimney grass grass', 'plum_tl plum_t plum_t plum_t plum_tr grass', 'plum_l plum plum plum plum_r grass', 'timber_win timber timber_win timber2 timber_win grass', 'timber_win sign_tavern timber_door timber timber_win grass']),
  celeiro: g(['thatch_tl thatch_t thatch_t thatch_t thatch_tr', 'hay barn_wall barn_door_00 barn_door_10 hay']),
  mercado: g(['stall_awning stall_awning path stall_awning stall_awning', 'stall_counter stall_counter path stall_counter stall_counter', 'path path path path path']),
  campos: g(['field_plowed field_plowed field_sprout field_sprout', 'field_grown field_grown field_ripe field_ripe']),
  economia: g(['scaffold scaffold slate mill_blades slate thatch logs thatch', 'scaffold scaffold stone door stone barn_wall barn_door_00 barn_door_10']),
  corte: g(['wall wall wall wall stone stone stone stone', 'wall floor_wood villager wall stone floor_stone floor_stone stone', 'wall door wall wall stone gate_00 gate_10 stone']),
  pessoas: g(['path villager path peasant path villager2', 'grass peasant tall villager grass well']),
};
for (const [name, grid] of Object.entries(SAMPLES)) figure('samples', rasterGrid(grid), 4, name);
