// Tiles 8x8. Cada string é uma linha; cada caractere é uma chave de PAL.
// Para criar um tile novo: copie um parecido, mude os pixels, rode tools/preview.py
// e confira em out/tiles.png.
export const TILES: Record<string, string[]> = {
  // ---- natureza ----
  tree: [
    '...o....',
    '..ooo...',
    '.ooooo..',
    '...o....',
    '..ooo...',
    '.ooooo..',
    'ooooooo.',
    '...o....'],
  tree2: [
    '........',
    '...O....',
    '..OOO...',
    '.OOOOO..',
    '..OOO...',
    '.OOOOO..',
    '...O....',
    '...O....'],
  grass: [
    'gggggggg',
    'gdgggdgg',
    'gdggdgdg',
    'ggggdggg',
    'gggggggg',
    'ggdggggd',
    'gdgdgggd',
    'gggggggg'],
  tall: [
    '........',
    '.g...g..',
    '.g.g.g.g',
    '...g...g',
    'g.......',
    'g..g.g..',
    '...g.g..',
    '........'],
  bush: [
    '........',
    '..rRRr..',
    '.rRRRRr.',
    '.RRRRRr.',
    '.rRRRrr.',
    '..rrrr..',
    '........',
    '........'],
  path: [
    'pppppppp',
    'pp.ppppp',
    'pppppp.p',
    'pppppppp',
    'pppppppp',
    'p.pppppp',
    'pppp.ppp',
    'pppppppp'],

  // ---- construções (casa simples) ----
  roof: [
    'r.rr.rr.',
    'rrrrrrrr',
    '.rr.rr.r',
    '........',
    'r.rr.rr.',
    'rrrrrrrr',
    '.rr.rr.r',
    '........'],
  wall: [
    '........',
    'bbb.bbbb',
    '........',
    'bb.bbbb.',
    '........',
    'bbbb.bbb',
    '........',
    '........'],
  door: [
    '........',
    '..pppp..',
    '.p....p.',
    '.p....p.',
    '.p....p.',
    '.p....p.',
    '.p....p.',
    '.p....p.'],

  // ---- objetos especiais (fundo branco = ponto de interesse / NPC) ----
  well: [
    'wwwwwwww',
    'w......w',
    'w.wwww.w',
    'w.w..w.w',
    'w.w..w.w',
    'w.wwww.w',
    'w......w',
    'wwwwwwww'],
  villager: [
    'wwwwwwww',
    'wwww..ww',
    'wwww..ww',
    'ww....ww',
    'w.w...ww',
    'www..www',
    'ww.ww.ww',
    'w.wwww.w'],
  villager2: [
    'wwwwwwww',
    'ww..wwww',
    'ww..wwww',
    'ww....ww',
    'ww...w.w',
    'www..www',
    'ww.ww.ww',
    'w.wwww.w'],
};

/** Cores não pretas usadas num tile (para a regra "no máximo 2 cores + preto"). */
export function tileColors(key: string): string[] {
  const set = new Set<string>();
  for (const row of TILES[key] ?? []) for (const c of row) if (c !== '.') set.add(c);
  return [...set].sort();
}
