// Catálogo de construções.
//
// Cada construção é uma "planta" de tiles (matriz 2D de chaves de TILES).
//   weight   -> chance relativa de ser sorteada
//   max      -> quantas no máximo por vila (ex.: castelo = 1)
//   zone     -> preferência de posição: 'center' | 'edge' | 'any'
//   make(rnd)-> devolve { tiles: string[][], door: {x, y} } (door relativo à planta)
//
// A porta precisa estar na última linha da planta: o gerador liga o tile
// logo abaixo da porta ao resto da vila com um caminho.
//
// Para adicionar um tipo novo (castelo, celeiro, mansão...), veja TAREFA.md.

const BUILDINGS = {
  house: {
    weight: 1,
    max: 6,
    zone: 'any',
    make(rnd) {
      const w = 3 + Math.floor(rnd() * 3);   // largura 3..5
      const rows = [
        Array(w).fill('roof'),
        Array(w).fill('roof'),
        Array(w).fill('wall'),
      ];
      const dx = 1 + Math.floor(rnd() * (w - 2));
      rows[2][dx] = 'door';
      return { tiles: rows, door: { x: dx, y: 2 } };
    },
  },
};
