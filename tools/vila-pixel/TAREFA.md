# Tarefa: mais tipos de construção

Hoje a vila só tem um tipo de casa (`house` em `src/buildings.js`). A ideia é ter variedade:
castelo, celeiros, casas mais chiques e outras construções, **sem perder o estilo da referência**.
Leia o CLAUDE.md antes, principalmente as regras de estilo e o loop de verificação.

## Como uma construção funciona

```js
BUILDINGS.barn = {
  weight: 0.6,      // chance relativa
  max: 2,           // limite por vila
  zone: 'edge',     // 'center' | 'edge' | 'any'
  make(rnd) {
    // devolve a planta: matriz de chaves de TILES (null = mantém o terreno)
    // e a posição da porta, que precisa estar na ÚLTIMA linha da planta
    return { tiles: [[...], [...], [...]], door: { x: 2, y: 2 } };
  },
};
```

O gerador cuida de posicionar sem sobrepor, ligar a porta ao poço por caminho e marcar tudo
como sólido. A folha `tiles.html` mostra 3 amostras de cada tipo automaticamente.

## Construções pedidas (prioridade)

### 1. Casa chique / sobrado (`manor`)
- Maior que a casa comum: 5–7 de largura, **4 linhas** (2 de telhado + 2 de parede = 2 andares).
- Tiles novos: `wall_window` (parede com janela: um retângulo `.` com moldura `p` ou `w`),
  `chimney` (topo de telhado com chaminé saindo para cima), talvez `roof_fancy`
  (padrão de telhado diferente, ex.: escamas).
- Porta centralizada e simétrica. Opcional: cerca (`fence`) baixa em volta ou jardim com arbustos.
- Zona: `center` (perto da praça).

### 2. Celeiro (`barn`)
- Largo e baixo: 4–6 × 3. Telhado com cor/padrão **diferente da casa** para ler como celeiro à
  distância. Pode usar cor nova (ex.: vermelho mais escuro/marrom) e padrão em V (duas águas).
- Parede de **madeira** (tracejado vertical em `p`), não pedra.
- Porta dupla: 2 tiles `barn_door_l` / `barn_door_r` lado a lado (use só um como `door` na planta).
- Arredores: tiles `hay` (fardo de feno) e `fence`; opcionalmente um `field` (plantação em
  fileiras) ao lado. Isso pode ser feito com `null` + decoração extra no gerador (ver abaixo).
- Zona: `edge` (periferia, perto da floresta).

### 3. Castelo (`castle`)
- Único (`max: 1`) e grande: 7–9 × 5–6. Precisa de mapa maior: teste com `--size 26`.
- Tiles novos: `castle_wall` (pedra mais densa que `wall`), `battlement` (ameias: topo recortado
  em dentes, linha de cima da muralha), `tower_top` (torre redonda/quadrada nos cantos),
  `gate` (portão grande em arco, ocupa o lugar da porta), `flag` (bandeira em `R` ou cor nova).
- Composição sugerida (de cima para baixo): torres nos cantos + ameias → telhado do salão central
  → muralha → muralha com portão no meio.
- Zona: `edge` no topo do mapa (pode criar `zone: 'top'` se precisar).
- Deve ter o caminho mais "importante" saindo do portão (ver "estrada principal" abaixo).

### 4. Outras construções (depois das 3 acima)
| Tipo | Ideia de leitura visual | Zona |
|---|---|---|
| `chapel` capela | telhado estreito + torre com sino (`bell`, tile de fundo branco) | center |
| `watchtower` torre de vigia | 1–2 de largura, alta, ameias no topo | edge |
| `windmill` moinho | corpo de pedra + pás em X (tile `mill_blades`) | edge |
| `smithy` ferreiro | casa pequena + bigorna (tile branco) + fumaça (`.` com pontos `w`) | any |
| `tavern` taverna | casa larga + placa pendurada (tile branco com caneca) | center |
| `market` mercado | barracas com toldo listrado (`awning`), sem porta → precisa de regra nova | center |
| `stable` estábulo | madeira + cerca + cavalo | edge |

## Mudanças no gerador que provavelmente serão necessárias

- **Zona 'top'** (ou genérica com âncora) para o castelo.
- **Decoração ao redor** da construção: um hook opcional `decorate(grid, b, rnd)` no `BUILDINGS`
  para pôr feno, cerca, plantação e jardim depois que a construção é colocada.
  Rode-o antes dos caminhos e marque o que for sólido.
- **Estrada principal:** o portão do castelo deve ser ligado ao poço/praça primeiro, e a saída do
  mapa deve sair dessa estrada.
- **Construções sem porta** (mercado, plantação): permitir `door: null` e pular o roteamento,
  ou ligar pela borda mais próxima do caminho.
- **Mapa maior por padrão** quando houver castelo (ex.: 24–26). Hoje o padrão é 18.
- Garanta que **sempre caiba**: se o castelo não couber, tente de novo menor ou pule.

## Critérios de pronto

- [ ] `castle`, `barn` e `manor` no catálogo, com tiles novos seguindo as regras do CLAUDE.md.
- [ ] `out/tiles.png` mostra cada tile novo legível isolado e cada construção legível como "aquilo".
      Alguém olhando sem legenda tem que distinguir celeiro de casa de castelo.
- [ ] Tiles novos com no máximo 2 cores + preto, e paleta total ≤ 14 cores.
- [ ] Todas as portas/portões conectadas por caminho; nenhum caminho atravessa construção.
- [ ] Mesma seed → mesmo mapa.
- [ ] Sem erro de JS e sem xadrez magenta em nenhuma das seeds testadas
      (`python tools/preview.py 1 2 3 42 99 --size 26 --buildings 8`).
- [ ] Comparação final lado a lado com `referencia/village-de-rouge.jpg`: o estilo continua o mesmo.

## Dica de processo

Faça **uma construção por vez**: desenhe os tiles, veja em `tiles.html`/`out/tiles.png`, ajuste,
e só então coloque no gerador e veja no mapa. Pixel art 8×8 quase nunca sai certa na primeira
tentativa: espere 2–4 rodadas por tile e olhe o resultado a cada rodada.
