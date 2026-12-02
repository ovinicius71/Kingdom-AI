# Reino IA — Arte: estilo "Noite" (design final)

Data: 2026-12-03
Base: `2026-12-02-arte-pixel-design.md` (estrutura, modos Telhados/Corte, Pessoas) e o novo protótipo `vila-pixel/`, design "Noite".
Status: pedido do autor ("adicioná-la ao jogo final e colocar tudo no seu devido lugar"). As decisões abaixo são do Claude.

## Intenção

O autor trouxe a versão final do protótipo de arte, cujo guia diz "Design final = estilo Noite". Ela **substitui** o estilo Rouge no jogo e mantém toda a mecânica de arte já existente: o mapa em tiles 8×8 com escala 2, os modos Telhados e Corte, a lista de Pessoas e o fundo redesenhado só quando a assinatura muda.

## O que muda

- **Paleta:** a paleta Noite, com 23 cores e fundo azul-marinho `#0d1424` (nunca preto).
- **Tiles:**
  - todos os tiles do protótipo, portados para TypeScript, incluindo os geradores (`gen`, `paint`, `cutL/cutR`, `block`) e a etapa **TEXTURA NOITE**: madeira e telhados em listras verticais, pedra em grade;
  - tiles novos do Reino, no mesmo estilo e com prefixos de material para pegar a textura:
    - campos em 4 estágios (`field_plowed`, `field_sprout`, `field_grown`, `field_ripe`);
    - mercado (`stall_awning`, `stall_counter`);
    - pisos do modo Corte (`floor_wood`, `floor_stone`);
    - obra (`scaffold`), moinho (`mill_blades`), depósito (`logs`) e placa da taverna (`sign_tavern`);
    - pessoa sem mente (`peasant`: a figura do aldeão em cinza).
- **Construções** (com as plantas do protótipo):

  | Local | Telhados | Corte |
  |---|---|---|
  | Casas | `house` 4×3 (empena, janelas acesas/apagadas, porta) | parede no contorno, piso de madeira |
  | Sala do Trono | `castle` 10×6 com torres, cones, ameias e portão 2×2, centrado e embaixo no retângulo | ameias no topo, pedra no contorno, piso de pedra, portão 2×2 |
  | Igreja | `chapel` 3×5 (cruz, campanário, vitral) centrada | pedra no contorno, piso de pedra, campanário |
  | Taverna | `manor` 5×5 (telhado roxo, enxaimel, chaminé) com placa ao lado da porta | contorno de enxaimel, piso de madeira, placa |
  | Quartel | pedra com ameias, seteiras, estandartes e portão 2×2 | contorno de pedra, piso de pedra, portão |
  | Prisão | pedra com ameias e seteiras, portão 2×2 | contorno de pedra, piso de pedra, portão |
  | Praça | caminho com o poço no centro | igual |
  | Mercado | barracas com toldo listrado | igual |
  | Fazendas | campos com cerca no topo | igual |
  | Floresta | árvores Noite | igual |
  | Lotes | celeiro (`thatch` + `barn_wall`/porta dupla + feno), moinho (ardósia + pás), depósito (`thatch` + toras); andaime durante a obra | igual |

  O espaço do retângulo que a planta não ocupa vira clareira (grama rala), como o gerador do protótipo faz.
- **Pessoas:**
  - súditos com mente: figura ciano (`villager`/`villager2`), sem caixa;
  - de fundo: a mesma figura em cinza;
  - a moldura de seleção é dourada.
- **Mapa:** ganha a **moldura dourada/marrom** do protótipo em volta.
- **Interface (HTML):** as variáveis de cor passam para a paleta Noite (fundo azul-marinho, texto creme, destaque dourado). As fontes não mudam.
- **Arquivos:**
  - o protótipo novo vai para `tools/vila-pixel/`; o antigo, Rouge, fica só no histórico do git;
  - `docs/arte/` passa a ter `noite-referencia.jpg` (estilo), `village-de-rouge.jpg` (layout) e as capturas do protótipo (`vila-a.png`, `vila-b.png`, `tiles.png`); as capturas antigas saem;
  - `docs/arte/estilo.md` é reescrito com as regras Noite.

## Regras de estilo verificadas por teste

- Tile 8×8; só chaves da paleta.
- No máximo **3 cores + fundo** por tile. Em geral são 2; peças de destaque podem usar 3.
- O fundo `.` é `#0d1424` e a paleta tem no máximo 25 entradas.
- Nenhuma chave de tile faltando no mapa.

## Fora do escopo

- O HUD de corações e moedas do protótipo: o jogo já tem a barra superior.
- Rio/lago, ruínas e as outras construções da TAREFA do protótipo.
