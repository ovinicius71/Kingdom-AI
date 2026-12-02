import { FONT } from './font';
import { PAL } from './palette';
import type { Bitmap } from './raster';

/** Texto que a fonte 3×5 consegue desenhar: maiúsculas, sem acento, sem números e sem "(profissão)". */
export function fontText(str: string): string {
  return str
    .replace(/\(.*?\)/g, '')
    .replace(/\d+/g, '') // nomes sem números (a fonte tem dígitos para o HUD)
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toUpperCase()
    .split('')
    .filter((ch) => ch === ' ' || FONT[ch] !== undefined)
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Rótulo na fonte bitmap 3×5 (1 pixel entre letras). Fundo transparente. */
export function textLabel(str: string, color = PAL.w): Bitmap {
  const text = fontText(str);
  const width = Math.max(0, text.length * 4 - 1);
  const height = 5;
  const data = new Uint8ClampedArray(width * height * 4);
  const [r, g, b] = [parseInt(color.slice(1, 3), 16), parseInt(color.slice(3, 5), 16), parseInt(color.slice(5, 7), 16)];
  [...text].forEach((ch, k) => {
    const glyph = FONT[ch] ?? FONT[' '];
    for (let i = 0; i < 15; i++) {
      if (glyph[i] !== '1') continue;
      const x = k * 4 + (i % 3);
      const y = Math.floor(i / 3);
      const p = (y * width + x) * 4;
      data[p] = r;
      data[p + 1] = g;
      data[p + 2] = b;
      data[p + 3] = 255;
    }
  });
  return { width, height, data };
}
