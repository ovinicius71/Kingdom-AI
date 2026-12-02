# Reino IA — Plano: Arte "Noite"

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Trocar o estilo Rouge pelo estilo Noite (design final) mantendo modos, Pessoas e redesenho por assinatura.
**Architecture:** Mesmos módulos de `src/art` e da cena. Muda o conteúdo da paleta e dos tiles (que agora inclui os geradores e a etapa TEXTURA NOITE), a composição dos locais em `layout.ts` e as cores da UI.
**Spec:** `docs/superpowers/specs/2026-12-03-arte-noite-design.md`

## Global Constraints
- Fundo `#0d1424`. No máximo 3 cores + fundo por tile. Paleta com no máximo 25 entradas.
- Tiles de construção usam prefixos de material para receber a TEXTURA NOITE.
- O que funcionava continua igual: determinismo, uma obra só mexe no próprio lote, caminhos ligam todas as portas ao poço, assinatura visual.

## Review Focus
1. **Obra começa ou termina:** só o lote muda. → teste existente.
2. **Portão 2×2 do castelo, quartel e prisão:** o caminho chega à porta. → teste de caminhos (usa `doorOf`).
3. **Tiles Noite com fundo:** `rasterSprite` deixa o fundo transparente nas pessoas. → teste de raster.
4. **Nome sem letras** (largura 0): o render não quebra. → guarda em `putTexture`.
5. **Trocar de modo:** nenhum tile faltando nos dois modos. → teste de chaves.

### Task 1: Arquivos, paleta e tiles Noite
- [ ] Mover o protótipo novo para `tools/vila-pixel/` (substitui o antigo). Atualizar `docs/arte/` e reescrever `estilo.md`.
- [ ] Testes de estilo, falhando: no máximo 3 cores por tile, fundo `#0d1424`, tiles do protótipo presentes (`roof_tl`, `castle` → `cone_l`, `gate_00`, `belfry`, `villager` em ciano).
- [ ] Portar `palette.js`, `tiles.js` (com os geradores e a textura) e `font.js` para TS; adicionar os tiles novos do Reino.
- [ ] Revisão visual de `/tiles.html` e commit.

### Task 2: Layout com as plantas Noite
- [ ] Atualizar os testes de layout para os nomes Noite (`roof_tl`, `cone_l`/`battlement`, `gate_01`, `thatch_tl`, `floor_*`, `field_*`, `scaffold`) e incluir o portão 2×2 na checagem de caminhos.
- [ ] Reescrever `compose`/`composeLot` com as plantas do protótipo (house, castle, chapel, manor, barn) e as novas.
- [ ] `npm test` passa; commit.

### Task 3: Cena, pessoas, moldura e cores da UI
- [ ] Pessoas: `villager` (ciano) e `peasant` (cinza) via `rasterSprite`; moldura de seleção dourada; moldura do mapa.
- [ ] `putTexture` ignora bitmaps de largura 0.
- [ ] CSS com a paleta Noite.
- [ ] Verificação visual (Playwright, IA falsa) nos dois modos; commit.
