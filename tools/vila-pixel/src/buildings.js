// Catálogo de construções.
//
// Cada construção é uma "planta" de tiles (matriz 2D de chaves de TILES).
//   weight   -> chance relativa de ser sorteada
//   max      -> quantas no máximo por vila
//   required -> sempre tenta colocar (antes das outras), se couber
//   minSize  -> só aparece em mapas com pelo menos esse tamanho
//   zone     -> preferência de posição: 'top' | 'center' | 'edge' | 'any'
//   make(rnd)-> { tiles: string[][], door: {x, y} }  (null na planta = mantém o terreno)
//   decorate(api) -> opcional: coloca coisas em volta (feno, plantação, jardim)
//
// A porta precisa estar na última linha da planta: o gerador liga o tile
// logo abaixo dela ao resto da vila com um caminho.

const _ = null;
const pickWall = (rnd) => (rnd() < 0.7 ? 'wall_win' : rnd() < 0.5 ? 'wall_dark' : 'wall');

const BUILDINGS = {
  house: {
    weight: 1, max: 8, zone: 'any',
    make(rnd) {
      const w = 3 + Math.floor(rnd() * 3);                 // 3..5
      const top = ['roof_tl', ...Array(w - 2).fill('roof_t'), 'roof_tr'];
      const mid = ['roof_l', ...Array(w - 2).fill('roof'), 'roof_r'];
      const dx = 1 + Math.floor(rnd() * (w - 2));
      const wall = Array.from({ length: w }, (_, i) => (i === dx ? 'door' : pickWall(rnd)));
      return { tiles: [top, mid, wall], door: { x: dx, y: 2 } };
    },
  },

  manor: { // casa chique: 2 andares, telhado roxo, enxaimel, chaminé e jardim
    weight: 0.5, max: 2, zone: 'center', minSize: 20,
    make() {
      return {
        tiles: [
          [_, _, _, 'chimney', _],
          ['plum_tl', 'plum_t', 'plum_t', 'plum_t', 'plum_tr'],
          ['plum_l', 'plum', 'plum', 'plum', 'plum_r'],
          ['timber_win', 'timber', 'timber_win', 'timber2', 'timber_win'],
          ['timber_win', 'timber2', 'timber_door', 'timber', 'timber_win'],
        ],
        door: { x: 2, y: 4 },
      };
    },
    decorate({ b, put, free }) {
      const y = b.y + b.h;
      for (const dx of [0, 1, 3, 4]) if (free(b.x + dx, y)) put(b.x + dx, y, dx === 0 || dx === 4 ? 'hedge' : 'flowers', dx === 0 || dx === 4);
    },
  },

  barn: { // celeiro: tábuas vermelhas, porta dupla com X, feno e plantação
    weight: 0.7, max: 2, zone: 'edge', minSize: 18,
    make(rnd) {
      const door = rnd() < 0.5 ? 1 : 2;
      const wall = ['barn_wall', 'barn_wall', 'barn_wall', 'barn_loft', 'barn_wall'];
      wall[door] = 'barn_door_00'; wall[door + 1] = 'barn_door_10';
      return {
        tiles: [
          ['thatch_tl', 'thatch_t', 'thatch_t', 'thatch_t', 'thatch_tr'],
          ['thatch_l', 'thatch', 'thatch', 'thatch', 'thatch_r'],
          wall,
        ],
        door: { x: door, y: 2 },
      };
    },
    decorate({ b, put, free, rnd }) {
      // feno ao lado
      for (const [x, y] of [[b.x - 1, b.y + 2], [b.x + b.w, b.y + 2], [b.x + b.w, b.y + 1]]) if (free(x, y) && rnd() < 0.8) put(x, y, 'hay', true);
      // plantação 3x2 + cerca, do lado que couber
      for (const fx of [b.x + b.w + 1, b.x - 4]) {
        let ok = true;
        for (let j = 0; j < 3 && ok; j++) for (let i = 0; i < 3 && ok; i++) if (!free(fx + i, b.y + j)) ok = false;
        if (!ok) continue;
        for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) put(fx + i, b.y + j, 'field', true);
        for (let i = 0; i < 3; i++) put(fx + i, b.y + 2, 'fence', true);
        break;
      }
    },
  },

  chapel: { // capela: pedra clara, ardósia, sino, vitral
    weight: 0.7, max: 1, zone: 'center', minSize: 18,
    make() {
      return {
        tiles: [
          [_, 'cross', _],
          [_, 'belfry', _],
          ['slate_tl', 'slate_t', 'slate_tr'],
          ['stone', 'rose', 'stone'],
          ['lancet', 'chapel_door', 'lancet'],
        ],
        door: { x: 1, y: 4 },
      };
    },
  },

  castle: { // castelo: torres com teto cônico, torre de menagem, ameias, portão com grade
    weight: 0, max: 1, required: true, zone: 'top', minSize: 22,
    make() {
      const B = 'battlement', V = 'void';
      return {
        tiles: [
          [_, 'flag', _, _, _, _, _, _, _, 'flag'],
          ['cone_l', 'cone_r', V, 'slate_tl', 'slate_t', 'slate_t', 'slate_tr', V, 'cone_l', 'cone_r'],
          ['tower_l', 'tower_r', V, 'stone_win', 'stone', 'stone', 'stone_win', V, 'tower_l', 'tower_r'],
          ['tower_win', 'tower_r', B, B, B, B, B, B, 'tower_win', 'tower_r'],
          ['tower_l', 'tower_slit', 'stone_slit', 'stone', 'gate_00', 'gate_10', 'stone', 'stone_slit', 'tower_l', 'tower_slit'],
          ['tower_l', 'tower_r', 'stone_banner', 'stone', 'gate_01', 'gate_11', 'stone', 'stone_banner', 'tower_l', 'tower_r'],
        ],
        door: { x: 4, y: 5 },
      };
    },
  },
};
