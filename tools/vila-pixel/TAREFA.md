# Tarefa: mais construções e polimento

## Estado atual (design final: Noite)

Já implementado em `src/buildings.js` + `src/tiles.js`:

| Tipo | Tamanho | Leitura visual | Zona |
|---|---|---|---|
| `house` | 3–5 × 3 | madeira em listras, telhado com empena, janelas acesas | any |
| `manor` (casa chique) | 5 × 5 | 2 andares, telhado roxo, enxaimel, chaminé, jardim com sebe e flores | center |
| `barn` (celeiro) | 5 × 3 | madeira, porta dupla com X creme, feno, plantação cercada | edge |
| `chapel` (capela) | 3 × 5 | pedra em grade, campanário com sino, cruz dourada, vitral redondo | center |
| `castle` (castelo) | 10 × 6 | torres com teto cônico e bandeira, torre de menagem, ameias, portão com grade, estandartes | top |

O gerador já tem: construções obrigatórias primeiro (`required`), `minSize`, zonas (`top`/`center`/`edge`),
hook `decorate(api)`, clareira de grama baixa em volta das construções, preferência por variedade
(cada repetição do mesmo tipo fica menos provável) e aldeões que não grudam uns nos outros.

Leia o CLAUDE.md antes, principalmente "Regras do estilo Noite" e o loop de verificação.
Lembrete: desenhe a forma sólida; a etapa TEXTURA NOITE aplica as listras sozinha.

## Como uma construção funciona

```js
BUILDINGS.tavern = {
  weight: 0.6, max: 1, zone: 'center', minSize: 20,
  make(rnd) {
    // planta: matriz de chaves de TILES (null = mantém o terreno, 'void' = preto)
    // a porta precisa estar na ÚLTIMA linha da planta
    return { tiles: [[...], [...], [...]], door: { x: 2, y: 2 } };
  },
  decorate({ b, put, free, rnd }) {
    // opcional: put(x, y, 'tile', solido?) em células onde free(x, y) for true
  },
};
```

## Próximas construções sugeridas

| Tipo | Ideia de leitura visual | Zona |
|---|---|---|
| `tavern` taverna | casa larga de madeira, 2 andares, placa creme com caneca ao lado da porta | center |
| `smithy` ferreiro | pedra em grade, forja acesa (dourado/vermelho) na fachada, bigorna na frente | any |
| `windmill` moinho | torre de pedra 2×3 + pás em X (tile `mill_blades` 2×2 acima) | edge |
| `watchtower` torre de vigia | reaproveita `tower_l/r` + `cone_l/r`, 2×4, sem muralha | edge |
| `market` mercado | barracas com toldo listrado (`awning`), sem porta → `door: null` | center |
| `stable` estábulo | madeira + cerca + cavalo em ciano/creme | edge |
| `river` rio / lago | água em listras horizontais roxo/azul (`v`/`V`), ponte de madeira — como na referência Noite | terreno |
| `ruins` ruínas | pedra em grade incompleta, sem telhado, com mato | edge |

Mudanças no gerador que provavelmente serão necessárias:
- **Construções sem porta** (mercado, plantação solta): permitir `door: null` e pular o roteamento.
- **Estrada principal:** ligar o portão do castelo à praça primeiro e fazer a saída do mapa partir dela.
- **Muralha opcional** em volta do castelo usando `battlement` + `stone` como tiles de terreno.

## Critérios de pronto (para cada construção nova)

- [ ] Legível sem legenda: alguém distingue de casa, celeiro, capela e castelo só de olhar.
- [ ] Combinação de cores própria (ver CLAUDE.md → Regras do estilo Noite → Legibilidade).
- [ ] Telhado com empena (`*_tl` / `*_tr`), se tiver telhado.
- [ ] Porta conectada por caminho; nenhum caminho atravessa construção.
- [ ] Mesma seed → mesmo mapa; sem erro de JS e sem xadrez magenta
      (`python tools/preview.py 1 2 3 42 99`).
- [ ] Comparação lado a lado com `referencia/noite-referencia.jpg`: o estilo continua o mesmo.
