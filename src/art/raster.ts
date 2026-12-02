import { PAL } from './palette';
import { TILES } from './tiles';

export const TS = 8;

/** Imagem RGBA simples (independente de DOM). */
export interface Bitmap { width: number; height: number; data: Uint8ClampedArray }

const rgbCache = new Map<string, [number, number, number]>();
function rgb(hex: string): [number, number, number] {
  let c = rgbCache.get(hex);
  if (!c) {
    c = [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
    rgbCache.set(hex, c);
  }
  return c;
}

const MAGENTA: [number, number, number] = [255, 0, 255];

/** Grid de chaves de tile → pixels (8 por tile). Tile inexistente vira xadrez magenta. */
export function rasterGrid(grid: string[][]): Bitmap {
  const rows = grid.length;
  const cols = rows ? grid[0].length : 0;
  const width = cols * TS;
  const height = rows * TS;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let ty = 0; ty < rows; ty++) {
    for (let tx = 0; tx < cols; tx++) {
      const m = TILES[grid[ty][tx]];
      for (let y = 0; y < TS; y++) {
        for (let x = 0; x < TS; x++) {
          const c = m ? rgb(PAL[m[y][x]] ?? '#ff00ff') : (x + y) % 2 ? MAGENTA : ([0, 0, 0] as [number, number, number]);
          const i = ((ty * TS + y) * width + tx * TS + x) * 4;
          data[i] = c[0];
          data[i + 1] = c[1];
          data[i + 2] = c[2];
          data[i + 3] = 255;
        }
      }
    }
  }
  return { width, height, data };
}

export function rasterTile(key: string): Bitmap {
  return rasterGrid([[key]]);
}

/** Tile com o preto transparente (para pessoas e objetos desenhados por cima do mapa). */
export function rasterSprite(key: string): Bitmap {
  const b = rasterTile(key);
  const m = TILES[key];
  if (!m) return b;
  for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) if (m[y][x] === '.') b.data[(y * TS + x) * 4 + 3] = 0;
  return b;
}
