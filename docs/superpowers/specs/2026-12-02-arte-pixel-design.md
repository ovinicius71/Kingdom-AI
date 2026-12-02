# Reino IA, Arte em pixel: estilo "Vila Pixel"

Data: 2026-12-02
Base: protótipo `vila-pixel/` (colocado pelo autor) e a referência `village-de-rouge.jpg`
Status: aprovado pelo autor ("coloque um botão onde eu possa alterar entre a A e a B"). Os detalhes de arte são escolhas do Claude.

## 1. Intenção

Trocar o visual provisório (retângulos coloridos e bolinhas) pelo estilo do protótipo **Vila Pixel**. É pixel art 8×8 **desenhada em código**: cada tile é uma matriz de caracteres, cada caractere é uma cor de uma paleta curta, e o fundo preto faz parte do desenho. O mapa do Reino passa a parecer a referência: floresta na borda, grama, caminhos de terra, casas de telhado vermelho e aldeões em fundo branco.

## 2. O que o autor decidiu

- **Adotar o estilo** do protótipo.
- **Dois modos de prédio, com um botão para alternar:**
  - **A, telhados (como a referência):** prédios fechados. Quem está dentro some do mapa.
  - **B, corte (estilo RimWorld):** paredes só no contorno e o piso visível, com as pessoas aparecendo dentro.

## 3. Organização dos arquivos

- `tools/vila-pixel/`: o protótipo original, intacto (index.html, tiles.html, src/*.js, tools/preview.py, CLAUDE.md, README, TAREFA). É a bancada de referência.
- `docs/arte/`: a imagem de referência, as capturas do estado inicial e o **`estilo.md`**, com as regras de estilo copiadas do CLAUDE.md do protótipo e adaptadas ao jogo.
- `src/art/`: a fonte da verdade da arte no jogo, em TypeScript:
  - `palette.ts`, `tiles.ts` e `font.ts`, portados do protótipo e ampliados;
  - `layout.ts`, que monta o grid de tiles do mapa do Reino;
  - `raster.ts`, que transforma o grid em pixels.
- **Nada é duplicado no jogo:** daqui em diante, tiles novos entram em `src/art/tiles.ts`.

## 4. Regras de estilo (valem para todo tile novo)

Herdadas do protótipo e **verificadas por teste**:
- todo tile é 8×8, e cada caractere existe na paleta;
- no máximo **2 cores + preto** por tile;
- a paleta tem no máximo **14 cores** (incluindo o preto);
- nenhum tile referenciado no mapa pode faltar (o "xadrez magenta" vira falha de teste).

Regras visuais, conferidas olhando:
- telhado em faixas horizontais;
- pedra em tijolo horizontal;
- madeira em riscos verticais;
- fundo branco só em coisas interativas (aldeão com mente, poço, placa, sino).

## 5. Mapa

- Cada tile do mapa lógico (64×48) é um tile de arte 8×8, desenhado em escala 2×. Um tile do mundo continua tendo 16 pixels.
- **Terreno:** grama e grama alta por ruído com seed, árvores e arbustos soltos e uma borda de floresta. O local Floresta é mata fechada.
- **Caminhos de terra** (Dijkstra, com ruas que se juntam) ligam as portas de todos os locais à Praça, que tem um poço no centro.

**Cada local vira uma construção que ocupa o próprio retângulo:**

| Local | Modo A (telhados) | Modo B (corte) |
|---|---|---|
| Sala do Trono | castelo: torres e ameias no topo, telhado do salão, muralha, portão | muralha no contorno, piso de pedra, portão |
| Igreja | capela: telhado estreito, torre com sino (tile branco) | parede no contorno, piso de pedra, sino |
| Quartel | muralha com ameias e bandeira | muralha no contorno, piso de pedra |
| Prisão | muralha com janelas gradeadas | muralha no contorno, piso, grades |
| Taverna | casa larga com placa (tile branco) | parede no contorno, piso de madeira, placa |
| Casas | casa da referência (telhado, parede, porta) | parede no contorno, piso de madeira, porta |
| Praça | chão de terra com poço no centro | igual |
| Mercado | barracas com toldo listrado sobre chão de terra | igual |
| Fazendas | campos em fileiras que mudam com a lavoura | igual |
| Floresta | mata fechada | igual |

- **Os campos refletem a lavoura:**
  - `vazia`: terra arada;
  - `plantando`/`crescendo` abaixo de 50%: brotos;
  - `crescendo` acima de 50%: plantas;
  - `pronta`/`colhendo`: maduro.
- **Construções da economia** (celeiro, moinho e depósito) aparecem nos lotes fixos quando a obra começa. Têm um visual de obra enquanto não ficam prontas e o visual final quando terminam.
- **Atualização do fundo:** o fundo é redesenhado só quando muda a "assinatura" visual (modo, estágio da lavoura, estado das obras), e não a cada frame.

## 6. Pessoas

- **NPC com mente:** tile `villager` (figura preta em fundo branco), com o nome embaixo na fonte bitmap 3×5 (maiúsculas, sem acento).
- **NPC de fundo:** silhueta branca sem caixa (`peasant`), sem nome.
- **Posição:** o desenho é alinhado à grade (tile inteiro), o que dá o andar "de tabuleiro" da referência.
- **Quem tem a vez:** alterna entre `villager` e `villager2` (a animação de andar).
- **Selecionado:** moldura de 1 pixel em volta.
- **No modo A**, quem está dentro de um local fechado (castelo, capela, quartel, prisão, taverna, casas) não é desenhado.
- O Painel do Reino ganha a lista **"Pessoas"**: todos os NPCs com mente, com o local onde estão. Clicar abre a ficha, então dá para falar com quem está dentro de casa.
- **Balões de fala:** fundo preto, borda de 1 pixel e texto claro. A fonte bitmap não tem minúsculas nem acentos, então os balões continuam com fonte comum.

## 7. Botão de modo

Na barra superior, o botão **"Telhados" ↔ "Corte"** (tecla T) alterna o modo. A escolha é lembrada no navegador (`localStorage`).

## 8. Fora do escopo

- Animação de árvores e água.
- Interiores mobiliados no modo B: o piso é liso, com no máximo um objeto (o sino, a placa).
- Sprites diferentes por pessoa.

## 9. Deixado para quem construir

O desenho exato de cada tile novo, iterado olhando as capturas, e as cores novas, dentro das regras da seção 4.
