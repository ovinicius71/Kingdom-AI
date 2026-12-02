# Vila Pixel — gerador procedural de vilas em pixel art

Gerador de mapas de vila em pixel art no estilo da imagem `referencia/village-de-rouge.jpg`.
Todos os gráficos são **desenhados em código**: cada tile é uma matriz 8×8 de caracteres e
cada caractere é uma cor da paleta. Não existem PNGs de assets.

O objetivo atual está em **TAREFA.md**: adicionar novos tipos de construção (castelo, celeiro,
casas chiques etc.) mantendo o estilo fiel à referência.

## Rodar

- Abra `index.html` direto no navegador. Não precisa de servidor, porque os scripts são clássicos e não ES modules.
- Parâmetros de URL: `?seed=42&size=24&buildings=6&grid=1`
- `tiles.html` mostra todos os tiles ampliados e 3 amostras de cada construção do catálogo.

## Estrutura

```
index.html          UI: canvas + botões, lê parâmetros de URL
tiles.html          folha de tiles e amostras de construções (para revisar arte)
src/palette.js      PAL: char -> cor hex
src/tiles.js        TILES: nome -> 8 strings de 8 chars
src/font.js         FONT: fonte bitmap 3x5 para o título
src/buildings.js    BUILDINGS: catálogo de construções (planta de tiles + porta)
src/generator.js    generateVillage(seed, opts) -> { grid, buildings, well, name }
src/render.js       makeRenderer(ctx, scale) -> drawTile / drawText
tools/preview.py    screenshots em out/ para conferência visual
referencia/         imagem de referência do estilo
docs/               screenshots do estado inicial
```

Ordem do pipeline em `generator.js`: vegetação por ruído → borda de floresta → construções
(com preferência de zona) → poço → caminhos (Dijkstra, ruas se fundem) → decoração → nome.

## Loop de verificação (obrigatório a cada mudança visual)

1. `python tools/preview.py` (ou com seeds: `python tools/preview.py 42 7 99`).
   Para mapas maiores use `--size 26 --buildings 8`.
   Se o Chromium do Playwright não estiver instalado: `playwright install chromium`,
   ou aponte `CHROME_PATH` para um Chrome existente.
2. **Abra e olhe** `out/tiles.png` e pelo menos 3 `out/vila_*.png`.
3. Compare lado a lado com `referencia/village-de-rouge.jpg`. Pergunte-se:
   o tile novo parece ter sido feito pelo mesmo artista?
4. O script retorna código 1 se houver erro de JS. Não termine com erros.
5. Tile desconhecido aparece como **xadrez magenta**. Se aparecer, há uma chave errada.

Não confie só no código: pixel art só se valida olhando.

## Regras do estilo (o que torna fiel à referência)

**Grade e escala**
- Tile sempre 8×8, sem meio-tile e sem sprite fora da grade. Construções grandes são
  composições de vários tiles 8×8.
- Sem anti-aliasing, sem gradiente, sem transparência parcial. Cada pixel é uma cor da paleta ou `.`.

**Fundo preto como parte do desenho**
- `.` deixa o preto aparecer, e isso é intencional: separa elementos e dá o aspecto "glifo".
- Telhado, parede e grama alta são **padrões coloridos sobre preto**, não blocos chapados.
- Só grama baixa (`grass`), caminho (`path`) e objetos especiais preenchem o tile inteiro.

**Linguagem visual de cada material**
- Telhado: padrão repetitivo em faixas horizontais (2 faixas por tile).
- Pedra/parede: tracejado horizontal tipo tijolo, linhas alternadas deslocadas.
- Madeira (sugestão para novos tiles): tracejado *vertical* em `p`, para diferenciar de pedra.
- Vegetação: silhuetas simples, 1 cor por elemento (+ no máximo 1 tom de destaque).
- Tile com fundo **branco** = ponto de interesse ou NPC (poço, aldeão). Mantenha essa convenção
  para coisas interativas: placa, baú, sino etc.

**Cores por tile**
- No máximo **2 cores + preto** por tile (os da referência quase sempre usam 1 + preto).
- Prefira variar o *padrão* em vez de adicionar cor.

## Paleta

- A paleta atual tem 10 entradas (com o preto). A referência usa cerca de 8.
- Pode adicionar cores **só quando um material novo não puder ser lido com as existentes**
  (ex.: telhado de celeiro diferente do de casa, bandeira, feno, água).
- Cores novas devem ter a mesma "família" das atuais: saturação média-baixa, nada neon,
  luminosidade parecida com os tons vizinhos. Teto sugerido: **14 cores no total**.
- Ao adicionar, comente no `palette.js` para que serve.

## Convenções de código

- Sem dependências e sem build. JS puro em scripts clássicos.
- Toda aleatoriedade passa pelo `rnd` com seed (mulberry32): a mesma seed tem que gerar o mesmo mapa.
  Nunca use `Math.random()` dentro do gerador.
- Novas construções entram **só** como entradas em `BUILDINGS` + tiles em `TILES`.
  Mexa no gerador apenas se a construção precisar de uma regra nova (ver TAREFA.md).
- Nomes de tiles em inglês, `snake_case` curto (`castle_wall`, `barn_roof`).
