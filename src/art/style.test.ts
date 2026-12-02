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

/** Peças de destaque do próprio protótipo que usam 4 cores (porta, janela do sótão, estandarte, vitrais). */
const DESTAQUES_4_CORES = ['timber_door', 'barn_loft', 'stone_banner', 'rose', 'lancet'];

test('no máximo 3 cores + fundo por tile (estilo Noite: em geral 2, destaques 3)', () => {
  for (const key of Object.keys(TILES)) expect(tileColors(key).length, key).toBeLessThanOrEqual(DESTAQUES_4_CORES.includes(key) ? 4 : 3);
});

test('paleta Noite: fundo azul-marinho e no máximo 25 entradas', () => {
  expect(PAL['.']).toBe('#0d1424');
  expect(Object.keys(PAL).length).toBeLessThanOrEqual(25);
  expect(PAL.A).toBe('#4ac8e0');
});

test('tiles do protótipo Noite presentes, com textura e personagens ciano', () => {
  for (const k of ['roof_tl', 'roof_t', 'roof_tr', 'wall_win', 'door', 'cone_l', 'cone_r', 'tower_l', 'battlement', 'gate_00', 'gate_11', 'belfry', 'cross', 'thatch_tl', 'barn_door_00', 'plum_tl', 'timber_door', 'chimney', 'well', 'flag'])
    expect(TILES[k], k).toBeDefined();
  expect(tileColors('villager')).toEqual(['A']);
  expect(tileColors('peasant')).toEqual(['S']);
  // textura: madeira em listras verticais (colunas ímpares vazias)
  expect(TILES.wall.every((r) => [1, 3, 5, 7].every((x) => r[x] === '.'))).toBe(true);
  expect(FONT['0']).toBeDefined();
});

test('tiles do Reino no estilo Noite', () => {
  for (const k of ['field_plowed', 'field_sprout', 'field_grown', 'field_ripe', 'stall_awning', 'stall_counter', 'floor_wood', 'floor_stone', 'scaffold', 'mill_blades', 'logs', 'sign_tavern'])
    expect(TILES[k], k).toBeDefined();
});
