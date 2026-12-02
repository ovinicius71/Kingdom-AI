# Estilo de arte do Reino IA: "Noite" (design final)

**Referências:**
- `noite-referencia.jpg`: o estilo.
- `village-de-rouge.jpg`: só o layout (grade 8×8, vila cercada de floresta, caminhos até o poço).
- `vila-a.png`, `vila-b.png` e `tiles.png`: capturas do protótipo.

O protótipo fica em `tools/vila-pixel/` e serve de bancada para desenhar e testar construções novas.

A arte é toda **desenhada em código**:

| Arquivo | O que tem |
|---|---|
| `src/art/palette.ts` | a paleta Noite (23 cores). `.` é o fundo azul-marinho `#0d1424`. |
| `src/art/tiles.ts` | os tiles, os geradores (`gen`, `paint`, `cutL`/`cutR` para a empena, `block` para peças 2×2), a etapa **TEXTURA NOITE** e, antes dela, os tiles próprios do Reino. |
| `src/art/font.ts` | a fonte bitmap 3×5 (A–Z, 0–9). |
| `src/art/layout.ts` | o mapa do Reino montado com as plantas do protótipo (casa, castelo, capela, casa chique, celeiro). |
| `/tiles.html` (com `npm run dev`) | a folha de tiles e as amostras, para revisar. |

## Regras (as marcadas com ✔ são testadas em `src/art/style.test.ts`)

**Fundo e grade**
- ✔ O fundo é azul-marinho `#0d1424`, nunca preto puro.
- ✔ Todo tile é 8×8, sem anti-aliasing e sem degradê.

**Textura em linhas (a marca do estilo)**
- Madeira, reboco e telhados roxos levam **listras verticais**: uma coluna sim, outra não.
- Pedra e ardósia levam **grade**: linhas pares mais uma coluna a cada 4.
- A etapa TEXTURA NOITE aplica isso sozinha a tiles cujo nome começa com um prefixo de construção (`roof`, `slate`, `plum`, `thatch`, `wall`, `door`, `timber`, `barn`, `stone`, `tower`, `gate`, `chapel`...). **Desenhe a forma sólida** e use um desses prefixos.
- Ficam sólidos, sem listra: dourado `y`, creme `w`, ciano `A` e os verdes.

**Legibilidade**
- Cada tipo de construção tem uma combinação de cores própria:

  | Construção | Combinação |
  |---|---|
  | casa | madeira (telhado `r`/`R`, parede `b`) com janelas acesas |
  | casa chique / taverna | telhado roxo e enxaimel |
  | celeiro | madeira, porta dupla com X creme e feno |
  | castelo, capela, quartel, prisão | pedra em grade com dourado |

- Telhados têm **empena**: o canto de cima é cortado em 45° (`_tl`/`_tr`).
- Janelas acesas em dourado; misture com algumas apagadas.
- Em volta das construções fica uma clareira (grama rala).

**Pessoas e interface**
- Pessoas são **figuras sem caixa**: ciano `A` para quem tem mente (interativo) e cinza `S` para os NPCs de fundo.
- Poço e placas são creme `w`.
- O mapa tem uma moldura dourada e marrom.
- A interface HTML usa a mesma paleta: fundo azul-marinho, texto creme e destaque dourado.

**Cores por tile**
- ✔ No máximo 3 cores + fundo; em geral bastam 2.
- ✔ Exceção: as peças de destaque do protótipo com 4 cores (`timber_door`, `barn_loft`, `stone_banner`, `rose`, `lancet`).
- ✔ A paleta tem no máximo 25 entradas. Cor nova só entra quando o material não pode ser lido com as que já existem.

**Verificação**
- Pixel art só se valida olhando. Abra `/tiles.html` e o jogo e compare com `noite-referencia.jpg`.
- Um tile que não existe aparece como xadrez magenta, e os testes de layout falham se isso acontecer no mapa.
