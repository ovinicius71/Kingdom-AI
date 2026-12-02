import { expect, test } from 'vitest';
import { rasterGrid, rasterTile } from './raster';
import { fontText, textLabel } from './text';

const px = (b: { width: number; data: Uint8ClampedArray }, x: number, y: number) => Array.from(b.data.slice((y * b.width + x) * 4, (y * b.width + x) * 4 + 4));

test('rasterTile: poço tem o canto branco e o miolo preto', () => {
  const b = rasterTile('well');
  expect([b.width, b.height]).toEqual([8, 8]);
  expect(px(b, 0, 0)).toEqual([0xe8, 0xdc, 0xc4, 255]);
  expect(px(b, 1, 1)).toEqual([0x0d, 0x14, 0x24, 255]); // fundo azul-marinho
});

test('tile desconhecido vira xadrez magenta', () => {
  const b = rasterTile('nao_existe');
  expect(px(b, 1, 0)).toEqual([255, 0, 255, 255]);
});

test('rasterGrid: 2×1 tiles → 16×8 pixels, na ordem', () => {
  const b = rasterGrid([['well', 'path']]);
  expect([b.width, b.height]).toEqual([16, 8]);
  expect(px(b, 8, 0)).toEqual([0x3a, 0x45, 0x60, 255]);
});

test('fontText: maiúsculas, sem acento, sem número nem profissão', () => {
  expect(fontText('Tomé')).toBe('TOME');
  expect(fontText('Maria 3 (camponês)')).toBe('MARIA');
  expect(fontText('Sala do Trono')).toBe('SALA DO TRONO');
});

test('textLabel: 3×5 por letra com 1 de espaço', () => {
  const b = textLabel('AB');
  expect([b.width, b.height]).toEqual([7, 5]);
  expect(px(b, 1, 0)[3]).toBe(255); // A tem o pixel do topo no meio
  expect(px(b, 0, 0)[3]).toBe(0); // e o canto vazio é transparente
});
