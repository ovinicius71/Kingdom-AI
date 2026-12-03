// Tiles 8x8. Cada string é uma linha; cada caractere é uma chave de PAL.
// Alguns tiles são escritos à mão; outros são gerados por pequenas funções
// (telhados com empena, tijolos, arco do portão) para manter tudo coerente.
//
// No FINAL do arquivo fica a etapa "TEXTURA NOITE" (design final): ela converte
// os tiles de construção em listras (madeira = verticais, pedra = grade) e
// substitui os tiles de natureza e personagens. Ao criar uma construção nova,
// desenhe a forma normalmente (sólida) e deixe essa etapa aplicar a textura.
//
// Para ver todos: abra tiles.html ou rode tools/preview.py (out/tiles.png).

export const TILES: Record<string, string[]> = {};
const T8 = (name: string, rows: string[]): void => { TILES[name] = rows; };
// gera um tile a partir de uma função (x, y) -> char
const gen = (fn: (x: number, y: number) => string): string[] => Array.from({ length: 8 }, (_, y) => Array.from({ length: 8 }, (_, x) => fn(x, y)).join(''));
// recolore um padrão: '#' e '+' viram as cores dadas
const paint = (rows: string[], map: Record<string, string>): string[] => rows.map(r => r.split('').map(c => map[c] ?? c).join(''));
// recorta o canto de cima para formar a empena (45°)
const cutL = (rows: string[]): string[] => rows.map((r, y) => r.split('').map((c, x) => (x >= 7 - y ? c : '.')).join(''));
const cutR = (rows: string[]): string[] => rows.map((r, y) => r.split('').map((c, x) => (x <= y ? c : '.')).join(''));
// fatia um bloco grande (múltiplo de 8) em tiles nome_cx_cy
const block = (prefix: string, rows: string[]): void => {
  const tw = rows[0].length / 8, th = rows.length / 8;
  for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++)
    TILES[`${prefix}_${tx}${ty}`] = rows.slice(ty * 8, ty * 8 + 8).map(r => r.slice(tx * 8, tx * 8 + 8));
};

// ============ natureza ============
T8('tree', ['...o....', '..ooo...', '.ooooo..', '...o....', '..ooo...', '.ooooo..', 'ooooooo.', '...o....']);
T8('tree2', ['........', '...O....', '..OOO...', '.OOOOO..', '..OOO...', '.OOOOO..', '...O....', '...O....']);
T8('grass', ['gggggggg', 'gdgggdgg', 'gdggdgdg', 'ggggdggg', 'gggggggg', 'ggdggggd', 'gdgdgggd', 'gggggggg']);
T8('tall', ['........', '.g...g..', '.g.g.g.g', '...g...g', 'g.......', 'g..g.g..', '...g.g..', '........']);
T8('bush', ['........', '..rRRr..', '.rRRRRr.', '.RRRRRr.', '.rRRRrr.', '..rrrr..', '........', '........']);
T8('path', ['pppppppp', 'pp.ppppp', 'pppppp.p', 'pppppppp', 'pppppppp', 'p.pppppp', 'pppp.ppp', 'pppppppp']);
T8('flowers', ['gggggggg', 'gRggggyg', 'RyRggggg', 'gRgggRgg', 'ggggRyRg', 'gyggggRg', 'yRyggggg', 'gygggggg']);
T8('hedge', ['........', '.OO.OO..', 'OOOOOOOO', 'OoOOoOOO', 'OOOOOOOO', 'oOoOoOoO', '.o..o..o', '........']);

// ============ objetos especiais (fundo branco = ponto de interesse / NPC) ============
T8('well', ['wwwwwwww', 'w......w', 'w.wwww.w', 'w.w..w.w', 'w.w..w.w', 'w.wwww.w', 'w......w', 'wwwwwwww']);
T8('villager', ['wwwwwwww', 'wwww..ww', 'wwww..ww', 'ww....ww', 'w.w...ww', 'www..www', 'ww.ww.ww', 'w.wwww.w']);
T8('villager2', ['wwwwwwww', 'ww..wwww', 'ww..wwww', 'ww....ww', 'ww...w.w', 'www..www', 'ww.ww.ww', 'w.wwww.w']);

// ============ telhados (empena) — mesmo desenho, cores por tipo ============
const SHINGLE_TOP = ['........', '########', '........', '###.###.', '+++.+++.', '........', '.###.###', '.+++.+++'];
const SHINGLE = ['###.###.', '+++.+++.', '........', '.###.###', '.+++.+++', '........', '###.###.', '+++.+++.'];
function roofSet(name: string, hi: string, base: string): void {
  const top = paint(SHINGLE_TOP, { '#': hi, '+': base }), body = paint(SHINGLE, { '#': hi, '+': base });
  T8(`${name}_tl`, cutL(top)); T8(`${name}_t`, top); T8(`${name}_tr`, cutR(top));
  T8(`${name}_l`, body); T8(`${name}`, body); T8(`${name}_r`, body);
}
roofSet('roof', 'R', 'r');      // casa
roofSet('slate', 'k', 'K');     // castelo / capela
roofSet('plum', 'v', 'V');      // casa chique
roofSet('thatch', 'n', 'N');    // celeiro

// ============ paredes ============
const BRICK = ['###.####', '###.####', '........', '#.####.#', '#.####.#', '........', '###.####', '###.####'];
T8('wall', paint(BRICK, { '#': 'b' }));
T8('wall_win', ['bbb.bbbb', 'b......b', 'b.yyyy.b', 'b.yyyy.b', 'b.yyyy.b', 'b......b', 'bbb.bbbb', 'bbb.bbbb']);
T8('wall_dark', ['bbb.bbbb', 'b......b', 'b.SSSS.b', 'b.S..S.b', 'b.SSSS.b', 'b......b', 'bbb.bbbb', 'bbb.bbbb']);
T8('door', ['bb....bb', 'b.nnnn.b', 'b.nnnn.b', 'b.nNnn.b', 'b.nNny.b', 'b.nNnn.b', 'b.nnnn.b', 'b.nnnn.b']);

// ---- casa chique (enxaimel) ----
T8('timber', gen((x, y) => (y === 0 || x === 0 || Math.abs(x - y) < 0.6) ? 'N' : 'l'));
T8('timber2', gen((x, y) => (y === 0 || x === 0 || Math.abs((7 - x) - y) < 0.6) ? 'N' : 'l'));
T8('timber_win', ['NNNNNNNN', 'Nl....lN', 'N.yyyy.N', 'N.yyyy.N', 'N.yyyy.N', 'Nl....lN', 'NllllllN', 'NNNNNNNN']);
T8('timber_door', ['NNNNNNNN', 'Nl....lN', 'N.nnnn.N', 'N.nNNn.N', 'N.nNNn.N', 'N.nNyn.N', 'N.nNNn.N', 'N.nnnn.N']);
T8('chimney', ['......S.', '.....S..', '........', '...ssSS.', '...ssSS.', '...ssSS.', '...ssSS.', '...ssSS.']);
T8('void', Array(8).fill('........'));

// ---- celeiro ----
T8('barn_wall', ['NNNNNNNN', 'Rr.Rr.Rr', 'Rr.Rr.Rr', 'Rr.Rr.Rr', 'Rr.Rr.Rr', 'Rr.Rr.Rr', 'Rr.Rr.Rr', 'Rr.Rr.Rr']);
T8('barn_loft', ['NNNNNNNN', 'Rr.Rr.Rr', 'Rr....Rr', 'Rr.yy.Rr', 'Rr.yy.Rr', 'Rr....Rr', 'Rr.Rr.Rr', 'Rr.Rr.Rr']);
block('barn_door', Array.from({ length: 8 }, (_, y) => Array.from({ length: 16 }, (_, x) => {
  if (y === 0) return 'N';
  if (x === 0 || x === 15 || x === 7 || x === 8 || y === 1) return 'w';
  const lx = x < 8 ? x - 1 : x - 9, ly = y - 2; // 6x6 por folha
  return (Math.abs(lx - ly) < 0.6 || Math.abs((5 - lx) - ly) < 0.6) ? 'w' : 'N';
}).join('')));
T8('hay', ['........', '..yyyy..', '.yyyyyy.', '.ynyyny.', '.ynyyny.', '.yyyyyy.', '..yyyy..', '........']);
T8('field', ['.c...c..', 'ccc.ccc.', 'PPPPPPPP', '........', '...c...c', '..ccc.cc', 'PPPPPPPP', '........']);
T8('fence', ['........', '........', '.n...n..', 'nnnnnnnn', '.n...n..', 'nnnnnnnn', '.n...n..', '........']);

// ---- pedra (castelo / capela) ----
const STONE = paint(['###.###.', '+++.+++.', '........', '.###.###', '.+++.+++', '........', '###.###.', '+++.+++.'], { '#': 's', '+': 'S' });
T8('stone', STONE);
T8('stone_win', ['sss.sss.', 'SS....S.', 's..yy..s', 's.yyyy.s', 'S.yyyy.S', 's......s', '.sss.sss', '.SSS.SSS']);
T8('stone_slit', ['sss.sss.', 'SSS.SSS.', '........', '.ss..sss', '.SS..SSS', '........', 'sss.sss.', 'SSS.SSS.']);
T8('stone_banner', ['S.rrrr.S', 'S.rRRr.S', 'S.ryyr.S', 'S.ryyr.S', 'S.rrrr.S', 'S.rrrr.S', 'S.r..r.S', '........']);
T8('battlement', ['ss..ss..', 'ss..ss..', 'ssssssss', 'SSSSSSSS', '........', '.SSS.SSS', '.SSS.SSS', '........']);
// torre: metade esquerda clara, metade direita escura (sensação de cilindro)
T8('tower_l', paint(['.##.###.', '.##.###.', '........', '.###.###', '.###.###', '........', '.##.###.', '.##.###.'], { '#': 's' }));
T8('tower_r', paint(['##.###..', '##.###..', '........', '#.###.#.', '#.###.#.', '........', '##.###..', '##.###..'], { '#': 'S' }));
T8('tower_win', ['.ss.sss.', '.s......', '.s..yyy.', '.s.yyyy.', '.s.yyyy.', '.s......', '.ss.sss.', '.ss.sss.']);
T8('tower_slit', ['##.###..', '##.###..', '........', '#..##.#.', '#..##.#.', '#..##.#.', '##.###..', '##.###..'].map(r => r.replace(/#/g, 'S')));
// telhado cônico da torre (2 tiles de largura)
T8('cone_l', gen((x, y) => x >= 7 - y ? (y % 3 === 2 ? 'K' : (x === 7 - y ? 'w' : 'k')) : '.'));
T8('cone_r', gen((x, y) => x <= y ? (y % 3 === 2 ? '.' : 'K') : '.'));
T8('flag', ['........', 'nrrrR...', 'nrrrr...', 'nrr.....', 'n.......', 'n.......', 'n.......', 'n.......']);
// portão em arco com grade (2x2 tiles)
block('gate', Array.from({ length: 16 }, (_, y) => Array.from({ length: 16 }, (_, x) => {
  const cx = 7.5, cy = 8, d = Math.hypot(x - cx, (y - cy) * 1.1);
  const inOpen = x >= 3 && x <= 12 && (y >= cy || d <= 4.9);
  if (inOpen) return ((x % 3 === 1) || (y % 3 === 1)) && y > 3 ? 'S' : '.';
  if (y < cy + 1 && d <= 6.4 || (x >= 1 && x <= 14 && y >= cy && (x === 1 || x === 2 || x === 13 || x === 14))) return (y + x) % 3 === 0 ? 'S' : 's';
  return STONE[y % 8][x % 8];
}).join('')));
// capela
T8('cross', ['........', '...yy...', '.yyyyyy.', '...yy...', '...yy...', '...yy...', '..ssss..', '.ssssss.']);
T8('belfry', ['.ssssss.', '.s....s.', '.s.yy.s.', '.s.yy.s.', '.s.yy.s.', '.s....s.', '.ssssss.', '.SSSSSS.']);
T8('rose', gen((x, y) => { const d = Math.hypot(x - 3.5, y - 3.5); if (d < 1.3) return 'y'; if (d < 3.1) return ((x + y) & 1) ? 'v' : 'y'; if (d < 3.9) return '.'; return STONE[y][x]; }));
T8('lancet', ['sss.sss.', 'SS.vv.S.', 's.vyyv..', 's.vyyv.s', 'S.vyyv.S', 's.vvvv.s', 'SS....SS', 'sss.sss.']);
T8('chapel_door', ['ss....ss', 's.nnnn.s', '.nnnnnn.', '.nnNnnn.', '.nnNnyn.', '.nnNnnn.', '.nnnnnn.', '.nnnnnn.']);


// ============ Reino IA: tiles do jogo no mesmo estilo ============
// (desenhados sólidos; os com prefixo de material recebem a TEXTURA NOITE abaixo)
// campos: mudam com a lavoura
T8('field_plowed', ['nnnnnnnn', '........', 'NNNN.NNN', '........', 'nnnnnnnn', '........', 'NN.NNNNN', '........']);
T8('field_sprout', TILES.field);
T8('field_grown', ['.c.c.c.c', '.c.c.c.c', 'cccccccc', 'PPPPPPPP', '.c.c.c.c', '.c.c.c.c', 'cccccccc', 'PPPPPPPP']);
T8('field_ripe', ['.y.y.y.y', 'yyyyyyyy', '.n.n.n.n', 'PPPPPPPP', '.y.y.y.y', 'yyyyyyyy', '.n.n.n.n', 'PPPPPPPP']);
// mercado: toldo listrado e balcão com mercadoria
T8('stall_awning', ['RRwwRRww', 'RRwwRRww', 'RRwwRRww', 'R.w.R.w.', '........', '........', '........', '........']);
T8('stall_counter', ['........', '.yy..R..', '.yy.RRR.', 'nnnnnnnn', 'n......n', 'n......n', 'n......n', '........']);
// modo corte: pisos
T8('floor_wood', ['N...N...', 'N.......', 'N...N...', '....N...', 'N...N...', 'N.......', 'N...N...', '....N...']);
T8('floor_stone', ['S...S...', '........', '..S...S.', '........', 'S...S...', '........', '..S...S.', '........']);
// economia: obra, moinho, depósito; placa da taverna (creme = ponto de interesse)
T8('scaffold', ['n...n...', 'nnnnnnnn', 'n...n...', 'n...n...', 'nnnnnnnn', 'n...n...', 'n...n...', 'nnnnnnnn']);
T8('mill_blades', ['w......w', '.w....w.', '..w..w..', '...SS...', '...SS...', '..w..w..', '.w....w.', 'w......w']);
T8('logs', ['........', '.nnn.nnn', 'n.y.nn.y', '.nnn.nnn', 'nnn.nnn.', 'y.nn.y.n', 'nnn.nnn.', '........']);
T8('sign_tavern', ['wwwwwwww', 'w......w', 'w.yyy..w', 'w.yyy.yw', 'w.yyy.yw', 'w.yyy..w', 'wwwwwwww', '...n....']);

// ================= TEXTURA NOITE (design final) =================
// 1) Construções: madeira/reboco/roxo viram listras verticais (coluna sim, coluna não);
//    pedra/ardósia vira grade (linhas pares + uma coluna a cada 4). Dourado, creme,
//    ciano e verde ficam como estão (janelas, detalhes, personagens, plantas).
const NOITE_WOOD = new Set(['r', 'R', 'b', 'n', 'N', 'v', 'V', 'l']);
const NOITE_STONE = new Set(['s', 'S', 'k', 'K']);
const NOITE_BUILDING = /^(roof|slate|plum|thatch|wall|door|timber|chimney|barn|stone|battlement|tower|cone|gate|belfry|rose|lancet|chapel)/;
function noiteTexture(rows: string[]): string[] {
  return rows.map((r, y) => r.split('').map((c, x) => {
    if (NOITE_WOOD.has(c)) return x % 2 === 0 ? c : '.';
    if (NOITE_STONE.has(c)) return (y % 2 === 0 || x % 4 === 0) ? c : '.';
    return c;
  }).join(''));
}
for (const k of Object.keys(TILES)) if (NOITE_BUILDING.test(k)) TILES[k] = noiteTexture(TILES[k]);

// 2) Natureza e personagens desenhados direto no estilo Noite
T8('tree', ['.oOoOo..', 'oOoOoOo.', 'OoOoOoOo', 'oOoOoOo.', '.oOnOo..', '..n.n...', '..n.n...', '.nn.nn..']);
T8('tree2', ['..oOo...', '.oOoOo..', 'oOoOoOo.', '.oOoOo..', '..n.n...', '..n.n...', '..n.n...', '.nn.nn..']);
T8('grass', ['........', '........', '..g.....', '.g.g....', '........', '.....g..', '....g.g.', '........']);
T8('tall', ['........', '.g.g.g..', '.g.g.g..', '..ggg...', '........', '...g.g.g', '...g.g.g', '....ggg.']);
T8('path', ['p.p.p.p.', '.P.P.P.P', 'p.p.p.p.', '.P.P.P.P', 'p.p.p.p.', '.P.P.P.P', 'p.p.p.p.', '.P.P.P.P']);
T8('bush', ['........', '...g....', '..ggg...', '.gRgggg.', 'gggggRg.', '.gggggg.', '..g..g..', '........']);
// personagens: figura ciano sem caixa (o fundo aparece)
T8('villager', ['....AA..', '....AA..', '..AAAA..', '.A.AA...', '...AA...', '..A..A..', '.A....A.', '........']);
T8('villager2', ['..AA....', '..AA....', '..AAAA..', '...AA.A.', '...AA...', '..A..A..', '.A....A.', '........']);

// criança: figura menor (ciano com mente, cinza sem)
T8('child', ['........', '........', '...AA...', '...AA...', '..AAAA..', '...AA...', '..A..A..', '........']);
T8('child_peasant', TILES.child.map((r) => r.replace(/A/g, 'S')));

// o rei: coroa dourada e manto roxo
T8('king', ['.y.y.y..', '.yyyyy..', '..vvv...', '.vvvvv..', 'v.vvv.v.', '..vvv...', '.vv.vv..', '........']);

// pessoa sem mente: a mesma figura, em cinza (as pessoas com mente são ciano)
T8('peasant', TILES.villager.map((r) => r.replace(/A/g, 'S')));

/** Cores não-fundo usadas num tile (regra: no máximo 3 + fundo; em geral 2). */
export function tileColors(key: string): string[] {
  const set = new Set<string>();
  for (const row of TILES[key] ?? []) for (const c of row) if (c !== '.') set.add(c);
  return [...set].sort();
}
