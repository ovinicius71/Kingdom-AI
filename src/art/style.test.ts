import { expect, test } from 'vitest';
import { FONT } from './font';
import { PAL } from './palette';
import { tileColors, TILES } from './tiles';

test('todo tile é 8×8 e só usa chaves da paleta', () => {
  for (const [key, rows] of Object.entries(TILES)) {
    expect(rows, key).toHaveLength(8);
    for (const r of rows) {
      expect(r.length, `${key}: "${r}"`).toBe(8);
      for (const c of r) expect(PAL[c], `${key}: cor "${c}"`).toBeDefined();
    }
  }
});

test('no máximo 2 cores + preto por tile', () => {
  for (const key of Object.keys(TILES)) expect(tileColors(key).length, key).toBeLessThanOrEqual(2);
});

test('paleta com no máximo 14 cores (incluindo o preto)', () => {
  expect(Object.keys(PAL).length).toBeLessThanOrEqual(14);
  expect(PAL['.']).toBe('#000000');
});

test('tiles e fonte do protótipo preservados', () => {
  expect(TILES.roof[0]).toBe('r.rr.rr.');
  expect(TILES.well[0]).toBe('wwwwwwww');
  expect(FONT.A).toBe('010101111101101');
  expect(tileColors('door')).toEqual(['p']);
});
