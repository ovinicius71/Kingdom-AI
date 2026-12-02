// Renderização em canvas. Trabalha em "pixels lógicos" e multiplica por SCALE.
const TS = 8;

function makeRenderer(ctx, scale) {
  const pal = PAL;
  const px = (x, y, col) => { ctx.fillStyle = col; ctx.fillRect(x * scale, y * scale, scale, scale); };

  function drawTile(key, tx, ty) {
    const m = TILES[key];
    if (!m) { // tile inexistente: quadrado magenta para chamar atenção
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) px(tx + x, ty + y, (x + y) % 2 ? '#ff00ff' : '#000');
      return;
    }
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const c = m[y][x];
      if (c === '.') continue;
      px(tx + x, ty + y, pal[c] || '#ff00ff');
    }
  }

  function drawText(str, cx, y, col = PAL.w) {
    const w = str.length * 4 - 1;
    let x = Math.round(cx - w / 2);
    for (const ch of str) {
      const g = FONT[ch] || FONT[' '];
      for (let i = 0; i < 15; i++) if (g[i] === '1') px(x + (i % 3), y + Math.floor(i / 3), col);
      x += 4;
    }
  }

  return { px, drawTile, drawText };
}
