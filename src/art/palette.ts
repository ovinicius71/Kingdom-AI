// Paleta global. Cada caractere é usado nas matrizes de tiles (src/tiles.js).
// '.' é sempre transparente: deixa o fundo preto aparecer.
// Regra: só adicione cor nova se nenhuma existente servir (ver CLAUDE.md, seção "Paleta").
export const PAL: Record<string, string> = {
  '.': '#000000', // fundo / transparente
  'o': '#4f5a1c', // árvore (oliva escuro)
  'O': '#6b7526', // árvore clara
  'g': '#1d6650', // grama teal
  'd': '#0f3f31', // grama escura
  'p': '#9a7728', // caminho / madeira / porta
  'r': '#a8382a', // telhado vermelho
  'R': '#c8503a', // vermelho claro (arbustos, destaques)
  'b': '#4d5f73', // pedra / parede
  'w': '#f2f2f2', // branco (objetos especiais, texto)
  // ---- cores novas do Reino IA ----
  'B': '#6b2f24', // telhado de celeiro / madeira escura (lê diferente do telhado vermelho das casas)
  'y': '#c2a13c', // palha / trigo maduro / feno (mais claro que o caminho)
};
