// Gerador procedural da vila. Não desenha nada: devolve um grid de chaves de TILES.

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function generateVillage(seed, opts = {}) {
  const N = opts.size || 18;
  const rnd = mulberry32(seed);
  const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const grid = (v) => Array.from({ length: N }, () => Array(N).fill(v));

  const G = grid('grass');
  const solid = grid(false);

  // 1. Vegetação base: ruído suavizado -> grama / grama alta
  const nz = Array.from({ length: N }, () => Array.from({ length: N }, () => rnd()));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let s = 0, c = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const X = x + dx, Y = y + dy;
      if (X >= 0 && Y >= 0 && X < N && Y < N) { s += nz[Y][X]; c++; }
    }
    G[y][x] = s / c > 0.5 ? 'tall' : 'grass';
  }

  // 2. Borda de floresta (1 tile fixo + avanço irregular)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const d = Math.min(x, y, N - 1 - x, N - 1 - y);
    if (d === 0 || (d === 1 && rnd() < 0.45)) {
      G[y][x] = rnd() < 0.8 ? 'tree' : 'tree2';
      solid[y][x] = true;
    }
  }

  // 3. Construções
  const placed = [];
  const counts = {};
  const types = Object.keys(BUILDINGS);
  const pickType = () => {
    const avail = types.filter(t => (counts[t] || 0) < (BUILDINGS[t].max ?? Infinity));
    if (!avail.length) return null;
    const total = avail.reduce((s, t) => s + BUILDINGS[t].weight, 0);
    let r = rnd() * total;
    for (const t of avail) { r -= BUILDINGS[t].weight; if (r <= 0) return t; }
    return avail[avail.length - 1];
  };
  const overlaps = (x, y, w, h) => placed.some(o =>
    !(x + w + 1 <= o.x || o.x + o.w + 1 <= x || y + h + 2 <= o.y || o.y + o.h + 2 <= y));
  const zoneScore = (zone, x, y, w, h) => {
    const cx = x + w / 2, cy = y + h / 2;
    const dc = Math.hypot(cx - N / 2, cy - N / 2) / (N / 2); // 0 = centro, ~1.4 = canto
    if (zone === 'center') return -dc;
    if (zone === 'edge') return dc;
    return 0;
  };

  const wanted = opts.buildings || ri(3, 5);
  let attempts = 0;
  while (placed.length < wanted && attempts++ < 60) {
    const type = pickType();
    if (!type) break;
    const def = BUILDINGS[type];
    const plan = def.make(rnd);
    const h = plan.tiles.length, w = plan.tiles[0].length;
    // amostra várias posições e fica com a melhor para a zona
    let best = null;
    for (let k = 0; k < 40; k++) {
      const x = ri(2, N - 2 - w), y = ri(2, N - 3 - h);
      if (x < 2 || y < 2 || overlaps(x, y, w, h)) continue;
      const sc = zoneScore(def.zone, x, y, w, h) + rnd() * 0.15;
      if (!best || sc > best.sc) best = { x, y, sc };
    }
    if (!best) continue;
    const b = { type, x: best.x, y: best.y, w, h, door: { x: best.x + plan.door.x, y: best.y + plan.door.y } };
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
      const t = plan.tiles[yy][xx];
      if (t == null) continue;               // null = deixa o terreno como está
      G[b.y + yy][b.x + xx] = t;
      solid[b.y + yy][b.x + xx] = true;
    }
    placed.push(b);
    counts[type] = (counts[type] || 0) + 1;
  }

  // 4. Poço / praça perto do centro
  let well = null;
  for (let r = 0; r < 8 && !well; r++) {
    const cands = [];
    for (let y = 3; y < N - 3; y++) for (let x = 3; x < N - 3; x++) {
      if (Math.max(Math.abs(x - N / 2), Math.abs(y - N / 2)) <= r && !solid[y][x] &&
          !placed.some(b => b.door.x === x && b.door.y + 1 === y)) cands.push({ x, y });
    }
    if (cands.length) well = cands[Math.floor(rnd() * cands.length)];
  }

  // 5. Caminhos (Dijkstra; reaproveitar caminho existente é mais barato -> ruas se juntam)
  const isPath = grid(false);
  function route(sx, sy, tx, ty) {
    const dist = grid(1e9), prev = {};
    dist[sy][sx] = 0;
    const q = [[0, sx, sy]];
    while (q.length) {
      q.sort((a, b) => a[0] - b[0]);
      const [d, x, y] = q.shift();
      if (d > dist[y][x]) continue;
      if (x === tx && y === ty) break;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= N || Y >= N) continue;
        if (solid[Y][X] && !(X === tx && Y === ty)) continue;
        const nd = d + (isPath[Y][X] ? 0.35 : 1 + rnd() * 0.25);
        if (nd < dist[Y][X]) { dist[Y][X] = nd; prev[Y * N + X] = [x, y]; q.push([nd, X, Y]); }
      }
    }
    let cx = tx, cy = ty;
    while (!(cx === sx && cy === sy)) {
      isPath[cy][cx] = true;
      const p = prev[cy * N + cx];
      if (!p) break;
      [cx, cy] = p;
    }
    isPath[sy][sx] = true;
  }
  if (well) {
    for (const b of placed) {
      const sy = b.door.y + 1;
      if (sy < N && !solid[sy][b.door.x]) route(b.door.x, sy, well.x, well.y);
    }
    // saída do mapa por um lado aleatório
    const side = ri(0, 3);
    let ex, ey;
    if (side === 0) { ex = N - 1; ey = ri(4, N - 5); }
    else if (side === 1) { ex = 0; ey = ri(4, N - 5); }
    else if (side === 2) { ex = ri(4, N - 5); ey = N - 1; }
    else { ex = ri(4, N - 5); ey = 0; }
    solid[ey][ex] = false;
    route(well.x, well.y, ex, ey);
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++)
    if (isPath[y][x] && !solid[y][x]) G[y][x] = 'path';
  if (well) G[well.y][well.x] = 'well';

  // 6. Decoração: arbustos, árvores soltas, aldeões
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++)
    if ((G[y][x] === 'grass' || G[y][x] === 'tall') && rnd() < 0.06) G[y][x] = 'bush';
  for (let y = 2; y < N - 2; y++) for (let x = 2; x < N - 2; x++)
    if (G[y][x] === 'tall' && rnd() < 0.05) G[y][x] = 'tree';
  const pathCells = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (G[y][x] === 'path') pathCells.push({ x, y });
  const nv = Math.min(ri(2, 3), pathCells.length);
  for (let i = 0; i < nv; i++) {
    const c = pathCells.splice(Math.floor(rnd() * pathCells.length), 1)[0];
    G[c.y][c.x] = rnd() < 0.5 ? 'villager' : 'villager2';
  }

  // 7. Nome
  const syl = ['MAR', 'BRA', 'TOR', 'VEL', 'LUN', 'SAL', 'PED', 'RIO', 'CAS', 'NOR', 'ERA', 'ITA', 'GAR', 'ZEL', 'MON', 'FAL'];
  const pre = ['VILA DE', 'ALDEIA', 'VILA'];
  const nm = syl[ri(0, syl.length - 1)] + syl[ri(0, syl.length - 1)].slice(0, ri(2, 3));

  return { size: N, grid: G, buildings: placed, well, name: [pre[ri(0, pre.length - 1)], nm] };
}
