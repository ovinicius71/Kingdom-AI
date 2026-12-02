# Estilo de arte do Reino IA ("Vila Pixel")

A referência é `village-de-rouge.jpg`, nesta pasta. O protótipo que originou o estilo está em `tools/vila-pixel/` e serve como bancada.

Toda a arte é **desenhada em código**, sem PNGs de assets:

- `src/art/palette.ts`: a paleta (caractere → cor). `.` é o preto, que deixa o fundo aparecer.
- `src/art/tiles.ts`: os tiles. Cada tile são 8 strings de 8 caracteres, e cada caractere é uma cor da paleta.
- `src/art/font.ts`: a fonte bitmap 3×5, só com maiúsculas.
- `src/art/layout.ts`: monta o mapa do Reino em tiles (terreno, caminhos, locais e campos).
- `src/art/raster.ts`: transforma os tiles em pixels.
- `tiles.html` (`npm run dev` → `/tiles.html`): a folha com todos os tiles do jogo, para revisar.

## Regras (os testes em `src/art/style.test.ts` verificam as marcadas com ✔)

**Grade**
- ✔ Todo tile é 8×8. Construções grandes são composições de tiles.
- Sem anti-aliasing, sem gradiente e sem transparência parcial.

**O preto faz parte do desenho**
- Telhado, parede e grama alta são padrões coloridos sobre preto, não blocos chapados.
- Só grama baixa, caminho, pisos e objetos especiais preenchem o tile inteiro.

**Material**
- Telhado: faixas horizontais, duas por tile.
- Pedra: tracejado horizontal tipo tijolo, com as linhas deslocadas.
- Madeira: tracejado vertical.
- Vegetação: silhueta simples, com uma cor por elemento.
- **Fundo branco = ponto de interesse ou pessoa com mente**: poço, aldeão, sino, placa.

**Cores**
- ✔ No máximo 2 cores + preto por tile (quase sempre basta 1 + preto).
- ✔ A paleta tem no máximo 14 cores. Cor nova só entra quando um material não pode ser lido com as que já existem, e precisa vir comentada em `palette.ts`.
- Prefira variar o padrão em vez de adicionar cor.

**Verificação**
- Pixel art só se valida olhando. Depois de mudar um tile, abra `/tiles.html` e o jogo e compare com a referência: o tile parece feito pelo mesmo artista?
- Um tile que não existe aparece como xadrez magenta; os testes de layout falham se isso acontecer no mapa.
