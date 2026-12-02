// Paleta oficial — estilo "Noite" (design final).
// Cada caractere é usado nas matrizes de tiles (src/tiles.js).
// '.' é "transparente": deixa o fundo azul-marinho aparecer.
//
// Cada TIPO de construção mantém uma combinação de cores própria, para ser reconhecido de longe:
//   casa = madeira em listras (telhado claro, parede escura) + janelas acesas
//   casa chique = telhado roxo + enxaimel (reboco claro com vigas)
//   celeiro = madeira + porta dupla com X creme + feno
//   castelo / capela = pedra cinza em grade + detalhes dourados
export const PAL: Record<string, string> = {
  '.': '#0d1424', // fundo azul-marinho
  'o': '#55611f', // copa de árvore (oliva escuro)
  'O': '#7d8a2e', // copa de árvore (oliva claro)
  'g': '#2a6a4e', // grama / tufos
  'd': '#1a4434', // grama escura
  'p': '#3a4560', // caminho (pontilhado claro)
  'P': '#252d42', // caminho (pontilhado escuro) / terra arada
  'r': '#9a5a30', // madeira de telhado
  'R': '#c07a42', // madeira clara / frutos / corações
  'b': '#74401f', // parede de madeira
  'w': '#e8dcc4', // creme (poço, detalhes, texto)
  's': '#a9b2c0', // pedra clara
  'S': '#6a7384', // pedra escura
  'k': '#8a93a5', // telhado de pedra/ardósia (castelo, capela)
  'K': '#5d6676', // telhado de pedra escuro
  'n': '#7a4422', // madeira / tronco / cerca
  'N': '#4e2a16', // madeira escura / vigas
  'y': '#e8b050', // dourado: luz de janela, feno, moldura, moedas
  'c': '#6aa040', // brotos da plantação
  'l': '#c8b8a0', // reboco (enxaimel)
  'v': '#7a6ac8', // roxo (telhado chique, vitral)
  'V': '#4a4a9a', // roxo escuro
  'A': '#4ac8e0', // ciano: personagens
};
