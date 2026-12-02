# Vila Pixel — gerador procedural de vilas em pixel art (design final: "Noite")

Gerador de mapas de vila em pixel art com toda a arte **desenhada em código**: cada tile é uma
matriz 8×8 de caracteres e cada caractere é uma cor da paleta. Não existem PNGs de assets.

**Design final = estilo "Noite"**, referência principal `referencia/noite-referencia.jpg`.
A estrutura do mapa (grade 8×8, vila cercada de floresta, caminhos até o poço) veio de
`referencia/village-de-rouge.jpg`, que fica só como referência de layout.

Já existem: casa, casa chique (`manor`), celeiro (`barn`), capela (`chapel`) e castelo (`castle`).
Próximos passos em **TAREFA.md**.

## Rodar

- Abra `index.html` direto no navegador. Não precisa de servidor, porque os scripts são clássicos e não ES modules.
- Parâmetros de URL: `?seed=42&size=24&buildings=6&grid=1` (padrão 24; o castelo só aparece com size ≥ 22).
- `tiles.html` mostra todos os tiles ampliados e 3 amostras de cada construção do catálogo.

## Estrutura

```
index.html             UI: canvas, moldura, HUD, botões; lê parâmetros de URL
tiles.html             folha de tiles e amostras de construções (para revisar arte)
src/palette.js         PAL: char -> cor hex (paleta Noite)
src/tiles.js           TILES: formas 8x8 + etapa final "TEXTURA NOITE"
src/font.js            FONT: fonte bitmap 3x5 (A-Z, 0-9)
src/buildings.js       BUILDINGS: catálogo de construções (planta de tiles + porta + decorate)
src/generator.js       generateVillage(seed, opts) -> { grid, buildings, well, name }
src/render.js          makeRenderer(ctx, scale) -> drawTile / drawText / px
tools/preview.py       screenshots em out/ para conferência visual
tools/build_single.py  gera dist/vila.html (tudo num arquivo só, para compartilhar)
referencia/            noite-referencia.jpg (estilo) e village-de-rouge.jpg (layout)
docs/                  screenshots da versão atual
```

Ordem do pipeline em `generator.js`: vegetação por ruído de valor → borda de floresta →
construções obrigatórias e depois sorteadas (com zona) → decoração (`decorate`) → clareiras →
poço → caminhos (Dijkstra, ruas se fundem) → arbustos, árvores soltas, aldeões → nome.

## Loop de verificação (obrigatório a cada mudança visual)

1. `python tools/preview.py` (ou com seeds: `python tools/preview.py 7 42 2026`).
   Se o Chromium do Playwright não estiver instalado: `playwright install chromium`,
   ou aponte `CHROME_PATH` para um Chrome existente.
2. **Abra e olhe** `out/tiles.png` e pelo menos 3 `out/vila_*.png`.
3. Compare com `referencia/noite-referencia.jpg` e com `docs/`. Pergunte-se: o tile novo parece
   ter sido feito pelo mesmo artista? Dá para saber o que é a construção sem legenda?
4. O script retorna código 1 se houver erro de JS. Não termine com erros.
5. Tile desconhecido aparece como **xadrez magenta**. Se aparecer, há uma chave errada.

Não confie só no código: pixel art só se valida olhando.

## Regras do estilo Noite

**Fundo e grade**
- Fundo azul-marinho `#0d1424` (`.` na paleta). Nada de preto puro.
- Tile sempre 8×8; construções grandes são composições de vários tiles.
- Sem anti-aliasing, sem gradiente: cada pixel é uma cor da paleta ou fundo.

**Textura em linhas (a marca do estilo)**
- Madeira, reboco e telhados roxos: **listras verticais**, uma coluna sim, outra não.
- Pedra e ardósia: **grade** (linhas pares + uma coluna a cada 4).
- Isso é aplicado automaticamente pela etapa "TEXTURA NOITE" no fim de `src/tiles.js` a todo
  tile cujo nome começa com um prefixo de construção (`roof`, `wall`, `stone`, `tower`...).
  Ao criar uma construção nova, **desenhe a forma sólida** e use um desses prefixos, ou adicione
  o prefixo novo à regex `NOITE_BUILDING`.
- Ficam sólidos (sem listra): dourado `y` (janelas, feno, cruz), creme `w`, ciano `A`, verdes.

**Natureza**
- Árvore: copa em xadrez oliva (`o`/`O`) com tronco de linhas marrons.
- Grama: tufos soltos sobre o fundo (`grass` = poucos, `tall` = touceiras).
- Caminho: pontilhado em xadrez (`p`/`P`).

**Personagens e interface**
- Personagens são **figuras em ciano `A` sem caixa** (o fundo aparece em volta).
- Poço/objetos especiais em creme `w`.
- Moldura de corda dourada/marrom em volta do mapa e HUD com corações + moedas fazem parte
  do design (ficam em `index.html`).

**Legibilidade (regras que resolveram a confusão visual)**
- Cada **tipo** de construção tem uma combinação de cores própria:
  casa = madeira (telhado claro `r/R`, parede escura `b`) · casa chique = telhado roxo + enxaimel ·
  celeiro = madeira + porta dupla com X creme + feno · castelo/capela = pedra em grade + dourado.
- Telhados têm **empena**: canto superior cortado em 45° (`cutL`/`cutR`). Sem isso a construção vira faixa.
- **Janelas acesas** em dourado marcam a fachada; misture com algumas apagadas.
- O gerador abre **clareira** em volta de cada construção (destaca a silhueta).
- Construções grandes usam peças com função clara: torre (metade clara + metade escura),
  teto cônico, ameias, portão em arco 2×2, estandarte, bandeira. Use `void` para vãos.

**Cores por tile**
- Em geral 2 cores + fundo por tile; peças de destaque (portão, vitral, porta) podem usar 3.
- Prefira variar o *padrão* em vez de adicionar cor.

## Paleta

- 23 entradas em `src/palette.js`, cada uma com comentário de uso.
- Só adicione cor quando um material novo não puder ser lido com as existentes.
- Cores novas: saturação média, nada neon, luminosidade parecida com os tons vizinhos,
  e que leiam bem sobre o azul-marinho.

## Convenções de código

- Sem dependências e sem build. JS puro em scripts clássicos.
- Toda aleatoriedade passa pelo `rnd` com seed (mulberry32): a mesma seed tem que gerar o mesmo mapa.
  Nunca use `Math.random()` dentro do gerador.
- Novas construções entram como entradas em `BUILDINGS` + tiles em `TILES`.
  Mexa no gerador apenas se a construção precisar de uma regra nova (ver TAREFA.md).
- Nomes de tiles em inglês, `snake_case` curto, com prefixo do material (`roof_`, `stone_`, `barn_`).
