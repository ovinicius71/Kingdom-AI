# Reino IA — Plano: Arte em pixel (Vila Pixel)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Desenhar o mapa e as pessoas com tiles 8×8 no estilo Vila Pixel, com modo Telhados/Corte alternável e lista de Pessoas no painel.

**Architecture:**
- `src/art/` é puro: paleta, tiles e fonte; `layout.ts` gera o grid de chaves de tile a partir do mundo e do modo; `raster.ts` converte em RGBA.
- O Phaser desenha um único fundo (textura do RGBA, escala 2×, `pixelArt`) e refaz esse fundo quando a assinatura visual muda.
- As pessoas são imagens 16×16 geradas dos tiles, alinhadas à grade.

**Tech Stack:** TypeScript, Phaser 3, Vitest, Playwright (verificação visual).

**Spec:** `docs/superpowers/specs/2026-12-02-arte-pixel-design.md`

## Global Constraints

- Regras de estilo verificadas por teste:
  - tile 8×8;
  - só chaves da paleta;
  - no máximo 2 cores + preto por tile;
  - paleta com no máximo 14 cores;
  - nenhuma chave de tile faltando no grid.
- Aleatoriedade só com `createRng(seed)`. Mesma seed e mesmo modo geram o mesmo grid.
- `src/art/**` não importa phaser nem DOM, só tipos do sim.
- Os valores de cor do protótipo ficam iguais; cores novas são comentadas em `palette.ts`.

## Review Focus

1. **Lavoura muda de estado** (vazia → crescendo → pronta). O esperado é o fundo se redesenhar só nessa hora, nunca a cada frame. → teste da assinatura na Task 3.
2. **Obra começa ou termina.** O esperado é o lote mudar de visual. → teste na Task 3.
3. **NPC dentro da casa no modo A.** O esperado é não aparecer no mapa, mas aparecer na lista "Pessoas" e poder ser selecionado. → testes nas Tasks 4 e 5.
4. **Nome com acento ou número** ("Tomé", "Maria 3 (camponês)"). O esperado é a fonte bitmap mostrar "TOME" e "MARIA", sem quadrado vazio. → teste na Task 2.
5. **Trocar de modo várias vezes.** O esperado é não vazar texturas nem sprites. → verificação manual na Task 5.

---

### Task 1: Mover o protótipo e portar a paleta, os tiles e a fonte

**Files:**
- Move: `vila-pixel/vila-pixel/*` → `tools/vila-pixel/`
- Move: `referencia/village-de-rouge.jpg` e `docs/*.png` → `docs/arte/`
- Create: `docs/arte/estilo.md`, `src/art/palette.ts`, `src/art/tiles.ts`, `src/art/font.ts`
- Test: `src/art/style.test.ts`

**Interfaces:**
- `PAL: Record<string, string>` (chave → `#rrggbb`).
- `TILES: Record<string, string[]>`.
- `FONT: Record<string, string>`.
- `tileColors(key): string[]` (as cores não pretas usadas no tile).

- [ ] **Step 1:** Testes:
  - todo tile tem 8 linhas de 8 caracteres, todos na paleta;
  - no máximo 2 cores não pretas por tile;
  - paleta com no máximo 14 chaves;
  - os tiles do protótipo estão presentes e iguais (`roof[0] === 'r.rr.rr.'`).
- [ ] **Step 2:** FAIL. **Step 3:** portar e mover. **Step 4:** `npm test` PASS.
- [ ] **Step 5: Commit** `chore(arte): protótipo em tools/, referência em docs/arte, paleta e tiles em src/art`

### Task 2: Tiles novos, folha de tiles e fonte de rótulos

**Files:** Modify `src/art/tiles.ts`, `src/art/palette.ts`; Create `src/art/raster.ts`, `src/art/text.ts`, `tiles.html` + `src/art/tiles-page.ts` (folha de tiles do jogo, só em dev); Test `src/art/raster.test.ts`

**Interfaces:**
- **Tiles novos:**
  - castelo: `castle_wall`, `battlement`, `tower_top`, `gate`, `flag`, `castle_roof`;
  - capela: `chapel_roof`, `bell`;
  - prisão: `bars`;
  - taverna: `tavern_sign`;
  - mercado: `awning`, `stall`;
  - campos: `field_plowed`, `field_sprout`, `field_grown`, `field_ripe`;
  - madeira e construções da economia: `wood_wall`, `barn_roof`, `barn_door`, `mill_blades`, `logs`, `scaffold` (obra);
  - modo corte: `floor_stone`, `floor_wood`;
  - pessoas: `peasant` (silhueta branca sem caixa).
- `rasterGrid(grid: string[][]): { width; height; data: Uint8ClampedArray }` (RGBA, 8 pixels por tile; tile ausente vira xadrez magenta).
- `rasterTile(key)`, que é o mesmo para um tile só.
- `textLabel(str): { width; height; data }` na fonte 3×5, em maiúsculas, sem acentos e sem números.
- `fontText(str): string` (normalizado), com `fontText('Tomé') === 'TOME'` e `fontText('Maria 3 (camponês)') === 'MARIA'`.

- [ ] **Step 1:** Testes:
  - `rasterTile('well')` tem o pixel (0,0) branco;
  - uma chave desconhecida dá magenta;
  - `fontText`;
  - a largura de `textLabel('AB')` é 7.
- [ ] **Step 2–4:** FAIL → desenhar os tiles e implementar → PASS (os testes de estilo da Task 1 continuam passando).
- [ ] **Step 5: Verificação visual:** abrir `/tiles.html` no Playwright, fazer screenshot, olhar e comparar com a referência. Repetir 2 a 4 rodadas.
- [ ] **Step 6: Commit** `feat(arte): tiles de castelo, capela, mercado, campos, madeira e pisos`

### Task 3: Layout do mapa

**Files:** Create `src/art/layout.ts`; Test `src/art/layout.test.ts`

**Interfaces:**
- `type BuildingMode = 'telhados' | 'corte'`.
- `INDOOR_KINDS: LocationKind[] = ['castelo', 'igreja', 'quartel', 'prisao', 'taverna', 'casa']`.
- `buildMapGrid(world, seed, mode): string[][]` (64×48 chaves).
- `visualSignature(world, mode): string`, feito de: modo, estado da lavoura, bucket de crescimento (<50 ou ≥50) e, para cada obra, `id:done`.
- `isHiddenIndoors(world, npc, mode): boolean`.

- [ ] **Step 1:** Testes:
  - o grid é 64×48 e todas as chaves existem em `TILES`;
  - mesma seed e mesmo modo dão o mesmo grid;
  - modo A: a primeira linha da Sala do Trono contém `tower_top`/`battlement`, e alguma casa tem `roof`;
  - modo B: o interior de uma casa é `floor_wood` e o do castelo é `floor_stone`;
  - um caminho (`path`) liga a porta de cada local à Praça (BFS em `path`, `well` e portas);
  - a Praça tem `well`;
  - os campos ficam `field_plowed` com a lavoura vazia e `field_ripe` com ela pronta;
  - o lote do celeiro está vazio sem obra, `scaffold` com obra em andamento e `barn_roof` com ela pronta;
  - a assinatura muda com a lavoura e com as obras, e não muda com o tempo;
  - `isHiddenIndoors`: no modo A, um NPC numa casa fica escondido e um na praça não; no modo B, nenhum fica escondido.
- [ ] **Step 2–4:** FAIL → implementar → PASS.
- [ ] **Step 5: Commit** `feat(arte): layout do mapa do reino em tiles`

### Task 4: Render no Phaser

**Files:** Modify `src/render/world-scene.ts`, `src/main.ts` (`pixelArt: true`; `deps.getMode`); Test: manual

- O fundo é uma textura gerada por `rasterGrid` e redesenhada quando `visualSignature` muda; a imagem fica em escala 2.
- Os nomes dos locais aparecem em `textLabel`, só para os locais grandes (não para casas).
- **Pessoas:**
  - imagem 16×16 (o tile em escala 2) em `floor(pos) * 16`;
  - com mente usa `villager`; quem tem a vez alterna `villager`/`villager2` a cada 300 ms;
  - de fundo usa `peasant`;
  - o rótulo do nome, para quem tem mente, fica logo abaixo;
  - o selecionado ganha uma moldura;
  - quem `isHiddenIndoors` fica invisível.
- Os balões continuam como texto, com o novo estilo.
- Os lotes de construção passam a fazer parte do fundo, então sai o retângulo das obras.
- [ ] **Step 1:** Implementar. `npm test` e `npm run build` OK.
- [ ] **Step 2: Verificação visual** (Playwright, IA falsa): screenshot dos modos A e B, comparação com a referência e ajustes nos tiles.
- [ ] **Step 3: Commit** `feat(render): mapa e pessoas em pixel art`

### Task 5: Botão de modo e lista de Pessoas

**Files:** Modify `src/ui/top-bar.ts`, `src/ui/kingdom-panel.ts`, `src/main.ts`, `src/ui/styles.css`; Test `src/ui/kingdom-panel.test.ts`

**Interfaces:**
- `peopleView(world, mode): { id; nome; onde: string; escondido: boolean }[]` (NPCs com mente vivos, ordenados por nome).
- Botão na barra: "Telhados"/"Corte", com a tecla T. O modo é salvo em `localStorage['reino.modo']`.

- [ ] **Step 1:** Teste de `peopleView`: um NPC numa casa no modo A aparece com `onde: 'Casa 1'` e `escondido: true`.
- [ ] **Step 2–4:** FAIL → implementar → PASS.
- [ ] **Step 5: Verificação manual:** alternar o modo 5 vezes sem erro; a lista abre a ficha.
- [ ] **Step 6: Commit** `feat(ui): botão telhados/corte e lista de pessoas`
