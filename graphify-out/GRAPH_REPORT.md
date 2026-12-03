# Graph Report - reino-ia  (2026-12-03)

## Corpus Check
- 145 files · ~89,704 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 3 file(s) not represented in the graph (top: (none) 2, .example 1)

## Summary
- 1278 nodes · 3547 edges · 58 communities (51 shown, 7 thin omitted)
- Extraction: 94% EXTRACTED · 6% INFERRED · 0% AMBIGUOUS · INFERRED: 198 edges (avg confidence: 0.85)
- Token cost: 792,705 input · 0 output

## Community Hubs (Navigation)
- Planos de implementação
- Observador e decisão de ordens
- Config de IA e poderes reais
- Ações, mapa e elenco
- Construções, lavoura e crises
- MindSystem (mentes dos NPCs)
- IA falsa e testes
- Protótipo Vila Pixel (docs)
- Rotina e tarefas dos NPCs
- Dependências do projeto
- Layout do mapa
- Folha de tiles do protótipo
- Provedores de IA
- Paleta e rasterização
- Gateway de IA (fila)
- Folha de tiles do jogo
- Decretos e ordens
- Audiências e alertas
- Conversas entre NPCs
- Specs: mente e o rei
- Tiles e fonte em código
- Relógio e calendário
- Tipos da economia
- Catálogo de ações
- Barra de cima
- Specs do estilo Noite
- Orçamento e gateway
- Satisfação e revolta
- Specs da arte pixel (Rouge)
- Tiles do protótipo (JS)
- Captura Aldeia Riogar (docs/arte)
- Tipos da simulação
- Captura Aldeia Riogar (protótipo)
- Captura Vila de Itafa (protótipo)
- Specs: gateway e provedores
- Menu Personagens (lógica)
- Cena do mapa (Phaser)
- Tesouro e livro-caixa
- Config do TypeScript
- Referência Noite (docs/arte)
- Captura Vila de Itafa (docs/arte)
- Modo telhados/corte
- Painel do rei (tipos)
- Menu Personagens (UI)
- Scripts Python do protótipo
- Referência Village de Rouge (docs/arte)
- Spec da economia 2A
- Painel do rei (render)
- Referência Noite (protótipo)
- Referência Village de Rouge (protótipo)
- Spec principal do Reino IA
- Spec ritmo e moradias
- Fim de jogo
- Painel do rei (API)
- Painel do observador (API)
- Construções do protótipo (JS)
- Fonte do protótipo (JS)
- Paleta do protótipo (JS)

## God Nodes (most connected - your core abstractions)
1. `World` - 69 edges
2. `gameMinutes()` - 59 edges
3. `vitest` - 44 edges
4. `Npc` - 44 edges
5. `NpcId` - 39 edges
6. `createWorld()` - 34 edges
7. `emitEvent()` - 31 edges
8. `AiGateway` - 30 edges
9. `Reino IA - Plano 1: Nucleo Vivo` - 30 edges
10. `ObserverLog` - 28 edges

## Surprising Connections (you probably didn't know these)
- `BudgetTracker (US$0.50 session cap)` --references--> `BudgetTracker`  [INFERRED]
  docs/superpowers/plans/2026-12-01-plano-1-nucleo-vivo.md → src/ai/budget.ts
- `AiGateway (priority queue, limits, timeout, budget)` --references--> `AiGateway`  [INFERRED]
  docs/superpowers/plans/2026-12-01-plano-1-nucleo-vivo.md → src/ai/gateway.ts
- `Task Routing (routeTask local vs cloud)` --references--> `routeTask()`  [INFERRED]
  docs/superpowers/plans/2026-12-01-plano-1-nucleo-vivo.md → src/ai/router.ts
- `visualSignature (redraw background only on visual change)` --references--> `visualSignature()`  [INFERRED]
  docs/superpowers/plans/2026-12-02-plano-arte-pixel.md → src/art/layout.ts
- `MindSystem (periodic and important-event triggers)` --references--> `MindSystem`  [INFERRED]
  docs/superpowers/plans/2026-12-01-plano-1-nucleo-vivo.md → src/mind/mind-system.ts

## Import Cycles
- 2-file cycle: `src/sim/economy/orders.ts -> src/sim/economy/treasury.ts -> src/sim/economy/orders.ts`
- 2-file cycle: `src/sim/economy/buildings.ts -> src/sim/economy/stock.ts -> src/sim/economy/buildings.ts`
- 3-file cycle: `src/sim/economy/orders.ts -> src/sim/economy/satisfaction.ts -> src/sim/economy/treasury.ts -> src/sim/economy/orders.ts`

## Hyperedges (group relationships)
- **AI request pipeline (mind -> gateway -> router -> providers)** — docs_superpowers_plans_2026_12_01_plano_1_nucleo_vivo_mind_system, docs_superpowers_plans_2026_12_01_plano_1_nucleo_vivo_ai_gateway, docs_superpowers_plans_2026_12_01_plano_1_nucleo_vivo_route_task, docs_superpowers_plans_2026_12_01_plano_1_nucleo_vivo_budget_tracker, docs_superpowers_plans_2026_12_01_plano_1_nucleo_vivo_ollama_provider, docs_superpowers_plans_2026_12_01_plano_1_nucleo_vivo_openrouter_provider, docs_superpowers_plans_2026_12_01_plano_1_nucleo_vivo_fake_provider [EXTRACTED 1.00]
- **Royal decree to order execution flow** — docs_superpowers_plans_2026_12_02_plano_2a_economia_crises_decretos_ordens, docs_superpowers_plans_2026_12_02_plano_2a_economia_crises_order_decision, docs_superpowers_plans_2026_12_02_plano_2a_economia_crises_modos_ordem, docs_superpowers_plans_2026_12_02_plano_2a_economia_crises_livro_caixa, docs_superpowers_plans_2026_12_02_plano_2a_economia_crises_tesouro, docs_superpowers_plans_2026_12_02_plano_2a_economia_crises_declarado_vs_real [INFERRED 0.85]
- **Pixel art render pipeline** — docs_superpowers_plans_2026_12_02_plano_arte_pixel_paleta_tiles_fonte, docs_superpowers_plans_2026_12_02_plano_arte_pixel_layout, docs_superpowers_plans_2026_12_02_plano_arte_pixel_raster, docs_superpowers_plans_2026_12_02_plano_arte_pixel_visual_signature, docs_superpowers_plans_2026_12_02_plano_arte_pixel_render_phaser_pixel, docs_superpowers_plans_2026_12_02_plano_arte_pixel_modo_telhados_corte [EXTRACTED 1.00]
- **Fluxo decreto -> ordem -> decisão IA -> livro-caixa** — docs_superpowers_specs_2026_12_02_parte_2a_economia_crises_design_painel_do_reino, docs_superpowers_specs_2026_12_02_parte_2a_economia_crises_design_decretos_e_ordens, docs_superpowers_specs_2026_12_02_parte_2a_economia_crises_design_decisao_de_ordem_ia, docs_superpowers_specs_2026_12_02_parte_2a_economia_crises_design_livro_caixa [EXTRACTED 1.00]
- **Arquitetura em camadas (simulação, mente, gateway)** — docs_superpowers_specs_2026_12_01_reino_ia_design_simulacao_ts_puro, docs_superpowers_specs_2026_12_01_reino_ia_design_camada_de_mente, docs_superpowers_specs_2026_12_01_reino_ia_design_gateway_de_ia, docs_superpowers_specs_2026_12_01_reino_ia_design_proxy_vite [EXTRACTED 1.00]
- **Poderes reais geram proclamação e reação** — docs_superpowers_specs_2026_12_02_parte_2b_o_rei_fala_design_poderes_reais, docs_superpowers_specs_2026_12_02_parte_2b_o_rei_fala_design_proclamacao, docs_superpowers_specs_2026_12_02_parte_2b_o_rei_fala_design_status_npc, docs_superpowers_specs_2026_12_02_parte_2b_o_rei_fala_design_cargos [EXTRACTED 1.00]
- **Noite style rule system** — tools_vila_pixel_claude_estilo_noite, tools_vila_pixel_claude_textura_noite, tools_vila_pixel_claude_legibility_rules, tools_vila_pixel_claude_palette_rules, tools_vila_pixel_claude_noite_reference [EXTRACTED 1.00]
- **index.html map render flow** — tools_vila_pixel_index_render, tools_vila_pixel_index_frame, tools_vila_pixel_index_hud, tools_vila_pixel_index_url_params [EXTRACTED 1.00]
- **New building workflow** — tools_vila_pixel_tarefa_building_definition, tools_vila_pixel_tarefa_suggested_buildings, tools_vila_pixel_tarefa_done_criteria, tools_vila_pixel_claude_verification_loop [INFERRED 0.85]
- **Noite environment tileset** — docs_arte_noite_referencia_wooden_house, docs_arte_noite_referencia_stone_wall, docs_arte_noite_referencia_trees, docs_arte_noite_referencia_water, docs_arte_noite_referencia_chapel [INFERRED 0.85]
- **Roof material tile families sharing the 9-slice layout** — docs_arte_tiles_roof_tiles, docs_arte_tiles_slate_tiles, docs_arte_tiles_plum_tiles, docs_arte_tiles_thatch_tiles, docs_arte_tiles_nine_slice_roof_sets [INFERRED 0.85]
- **Building types in BUILDINGS composed from tiles** — docs_arte_tiles_buildings, docs_arte_tiles_house, docs_arte_tiles_manor, docs_arte_tiles_barn, docs_arte_tiles_chapel, docs_arte_tiles_castle [EXTRACTED 1.00]
- **Village screen HUD overlay (frame, hearts, item counter)** — docs_arte_vila_a_ornate_frame, docs_arte_vila_a_hud_hearts, docs_arte_vila_a_hud_item_counter [INFERRED 0.85]
- **Aldeia Riogar building set** — docs_arte_vila_a_stone_castle, docs_arte_vila_a_chapel, docs_arte_vila_a_thatched_houses, docs_arte_vila_a_purple_roof_house, docs_arte_vila_a_barns [EXTRACTED 1.00]
- **Village building tileset (castle, longhouses, chapel, manor)** — docs_arte_vila_b_stone_castle, docs_arte_vila_b_wooden_longhouses, docs_arte_vila_b_stone_chapel, docs_arte_vila_b_purple_roof_manor [INFERRED 0.85]
- **Game UI overlay (title, HUD, cursor)** — docs_arte_vila_b_pixel_title_font, docs_arte_vila_b_hud_hearts_counter, docs_arte_vila_b_selection_cursor [INFERRED 0.75]
- **Village de Rouge tileset vocabulary** — docs_arte_village_de_rouge_pine_tree_border, docs_arte_village_de_rouge_grass_tiles, docs_arte_village_de_rouge_red_roof_houses, docs_arte_village_de_rouge_dirt_path_tiles, docs_arte_village_de_rouge_red_bushes, docs_arte_village_de_rouge_white_character_icons, docs_arte_village_de_rouge_spiral_marker [EXTRACTED 1.00]
- **Castle composed of tower, cone/flag, gate and stone tiles** — tools_vila_pixel_docs_tiles_castle, tools_vila_pixel_docs_tiles_tower_tiles, tools_vila_pixel_docs_tiles_cone_flag_tiles, tools_vila_pixel_docs_tiles_gate_tiles, tools_vila_pixel_docs_tiles_stone_tiles [INFERRED 0.95]
- **Vertically striped roof materials (roof, plum, thatch)** — tools_vila_pixel_docs_tiles_roof_tiles, tools_vila_pixel_docs_tiles_plum_tiles, tools_vila_pixel_docs_tiles_thatch_tiles, tools_vila_pixel_docs_tiles_line_texture [INFERRED 0.85]
- **Grid-textured stone materials (slate, stone, tower, gate)** — tools_vila_pixel_docs_tiles_slate_tiles, tools_vila_pixel_docs_tiles_stone_tiles, tools_vila_pixel_docs_tiles_tower_tiles, tools_vila_pixel_docs_tiles_gate_tiles, tools_vila_pixel_docs_tiles_line_texture [INFERRED 0.85]
- **Village building types, each with its own color scheme** — tools_vila_pixel_docs_vila_a_castle, tools_vila_pixel_docs_vila_a_chapel, tools_vila_pixel_docs_vila_a_manor, tools_vila_pixel_docs_vila_a_wooden_house, tools_vila_pixel_docs_vila_a_barn [INFERRED 0.85]
- **Map UI chrome (title, frame, HUD)** — tools_vila_pixel_docs_vila_a_aldeia_riogar, tools_vila_pixel_docs_vila_a_rope_frame, tools_vila_pixel_docs_vila_a_hud [INFERRED 0.85]
- **Distinct building types with per-type colour schemes** — tools_vila_pixel_docs_vila_b_castle, tools_vila_pixel_docs_vila_b_chapel, tools_vila_pixel_docs_vila_b_manor, tools_vila_pixel_docs_vila_b_barn, tools_vila_pixel_docs_vila_b_house [INFERRED 0.85]
- **Map UI chrome: title, rope frame, HUD** — tools_vila_pixel_docs_vila_b_bitmap_font_title, tools_vila_pixel_docs_vila_b_rope_frame, tools_vila_pixel_docs_vila_b_hud [INFERRED 0.85]
- **Noite line-texture material system** — tools_vila_pixel_referencia_noite_referencia_vertical_stripe_texture, tools_vila_pixel_referencia_noite_referencia_stone_grid_texture, tools_vila_pixel_referencia_noite_referencia_checker_tree_canopy, tools_vila_pixel_referencia_noite_referencia_water_tiles [INFERRED 0.85]
- **Noite interface chrome** — tools_vila_pixel_referencia_noite_referencia_rope_frame, tools_vila_pixel_referencia_noite_referencia_hud_hearts_coins, tools_vila_pixel_referencia_noite_referencia_navy_background [INFERRED 0.75]
- **Village layout: forest-ringed houses linked by paths to a well** — tools_vila_pixel_referencia_village_de_rouge_forest_border, tools_vila_pixel_referencia_village_de_rouge_red_roof_houses, tools_vila_pixel_referencia_village_de_rouge_dotted_dirt_paths, tools_vila_pixel_referencia_village_de_rouge_central_well [INFERRED 0.85]

## Communities (58 total, 7 thin omitted)

### Community 0 - "Planos de implementação"
Cohesion: 0.05
Nodes (10): Reino IA - Plano 1: Nucleo Vivo, Barao Aldric (greedy, disloyal treasurer), Phaser 3, Vitest, Zod, Reino IA - Plano 2A: Economia e Crises, Reino IA - Plano 2B: O rei fala, Reino IA - Plano: Arte em pixel (Vila Pixel) (+2 more)

### Community 1 - "Observador e decisão de ordens"
Cohesion: 0.05
Nodes (72): profile(), buildKingChatMessages(), CHAT_HISTORY_TO_LLM, MAX_FALA, OrderSchema, parseKingChat(), ReplySchema, toDecree() (+64 more)

### Community 2 - "Config de IA e poderes reais"
Cohesion: 0.07
Nodes (51): AiConfig, AiMode, Env, num(), readAiConfig(), cfg, err(), gateway (+43 more)

### Community 3 - "Ações, mapa e elenco"
Cohesion: 0.06
Nodes (45): Decision, DecisionSchema, MAX_ACTIONS, CONVERSATION_COOLDOWN_MS, LOCATION_TIMEOUT_MS, nameKeys(), PRISONER_ACTIONS, RawAction (+37 more)

### Community 4 - "Construções, lavoura e crises"
Cohesion: 0.11
Nodes (35): buildingEffect(), BUILDINGS, hourlyBuildings(), startConstruction(), seasonOf(), applyCrisis(), CRISES, crisisActive() (+27 more)

### Community 5 - "MindSystem (mentes dos NPCs)"
Cohesion: 0.10
Nodes (18): timeLabel(), eventSeq(), MindSystem, timeLabel(), timeLabel(), timeLabel(), buildSummaryMessages(), SUMMARY_RETRY_SIM_MS (+10 more)

### Community 6 - "IA falsa e testes"
Cohesion: 0.12
Nodes (14): vitest, DEFAULT_GATEWAY, defaultFakeResponder(), FakeProvider, pick(), BUBBLE_MS, IMPORTANT_COOLDOWN_MS, IMPORTANT_THRESHOLD (+6 more)

### Community 7 - "Protótipo Vila Pixel (docs)"
Cohesion: 0.07
Nodes (26): Vila Pixel CLAUDE.md (project guide), tools/build_single.py single-file bundler, Village generation pipeline, NOITE_BUILDING prefix regex, noite-referencia.jpg style reference, Noite palette (23 entries), tools/preview.py screenshot tool, Vila Pixel procedural village generator (+18 more)

### Community 8 - "Rotina e tarefas dos NPCs"
Cohesion: 0.13
Nodes (26): progressTask(), startTask(), ask(), GAME_MS_PER_HOUR, stepEconomy(), __testing, eatFromGranary(), chooseRoutineTask() (+18 more)

### Community 9 - "Dependências do projeto"
Cohesion: 0.08
Nodes (27): dependencies, phaser@^3.90.0, zod@^4.6.7, devDependencies, @types/node@^26.6.11, typescript@^7.0.2, vite@^8.4.0, vitest@^5.1.2 (+19 more)

### Community 10 - "Layout do mapa"
Cohesion: 0.09
Nodes (24): BUILDING_LOTS, buildMapGrid(), jitter(), CASTLE, CHAPEL, clear(), compose(), composeLot() (+16 more)

### Community 11 - "Folha de tiles do protótipo"
Cohesion: 0.10
Nodes (28): Barn Building (5x3), Barn Tiles (barn_wall, barn_loft, barn_door_00, barn_door_10, hay, field), BUILDINGS Catalog Samples (Construcoes sobre grama), Castle Building (10x6), Chapel Building (3x5), Chapel Tiles (cross, belfry, rose, lancet, chapel_door), Chimney Tile, Cone Roof and Flag Tiles (cone_l, cone_r, flag) (+20 more)

### Community 12 - "Provedores de IA"
Cohesion: 0.12
Nodes (8): Manual, OllamaProvider, OpenRouterProvider, msgs, ChatMessage, LlmProvider, ProviderError, ProviderResult

### Community 13 - "Paleta e rasterização"
Cohesion: 0.14
Nodes (18): INDOOR_KINDS, PAL, Bitmap, MAGENTA, rasterGrid(), rasterSprite(), rasterTile(), rgb() (+10 more)

### Community 14 - "Gateway de IA (fila)"
Cohesion: 0.19
Nodes (15): CallLog, GatewayConfig, Pending, PROVIDERS, CLOUD_KINDS, RouteState, routeTask(), LlmRequest (+7 more)

### Community 15 - "Folha de tiles do jogo"
Cohesion: 0.13
Nodes (22): Barn Building (5x3), Barn Tiles (barn_wall, barn_loft, barn_door_00, barn_door_10), BUILDINGS Registry (Construcoes samples), Castle Building (10x6), Chapel Building (3x5), Chapel Tiles (cross, belfry, rose, lancet, chapel_door), Multi-Tile Gate (gate_00, gate_10, gate_01, gate_11), House Building (5x3 / 4x3) (+14 more)

### Community 16 - "Decretos e ordens"
Cohesion: 0.13
Nodes (21): investigate(), applyOrderDecision(), BANQUET_FOOD, BANQUET_GOLD, BANQUET_MIN, CROP_NAMES, DECREE_CARGO, decreeError() (+13 more)

### Community 17 - "Audiências e alertas"
Cohesion: 0.17
Nodes (22): abandon(), AUDIENCE_COOLDOWN_MIN, AUDIENCE_EXPIRE_MIN, canRequestAudience(), hourlyAudiences(), MAX_CHAT_LINES, MAX_PENDING_AUDIENCES, pendingAudiences() (+14 more)

### Community 18 - "Conversas entre NPCs"
Cohesion: 0.15
Nodes (17): applyConversation(), buildConversationMessages(), clampDelta(), ConversationOutcome, ConversationSystem, FALA_MS, MAX_CONVERSATION_DELTA, MAX_FALAS (+9 more)

### Community 19 - "Specs: mente e o rei"
Cohesion: 0.15
Nodes (19): Camada de Mente, Exemplo: o caso do Barão Aldric, Catálogo de ações (v1), Chat e audiências do rei, Ciclo de decisão da mente (JSON validado), Poderes reais do rei, Assassinato (crise criada pelos NPCs), Decisão de ordem por IA (bem/parcial/fingir/desviar) (+11 more)

### Community 20 - "Tiles e fonte em código"
Cohesion: 0.13
Nodes (15): FONT, DESTAQUES_4_CORES, BRICK, cutL(), cutR(), NOITE_STONE, NOITE_WOOD, paint() (+7 more)

### Community 21 - "Relógio e calendário"
Cohesion: 0.19
Nodes (16): advanceClock(), dayNumber(), hourOfDay(), START_HOUR, runUntilDay(), dayIndex(), dayInSeason(), daysUntilWinter() (+8 more)

### Community 22 - "Tipos da economia"
Cohesion: 0.12
Nodes (18): ActiveCrisis, Alert, BuildingId, Construction, CrisisId, CropId, DecreeKind, Farm (+10 more)

### Community 23 - "Catálogo de ações"
Cohesion: 0.12
Nodes (15): ACTIONS, ALVO, assassinar, Destination, LOCAL, ParamKind, ParamSpec, pedirAudiencia (+7 more)

### Community 24 - "Barra de cima"
Cohesion: 0.18
Nodes (8): formatStatus(), mountTopBar(), q(), refresh(), StatusInput, StatusView, base, TopBarDeps

### Community 25 - "Specs do estilo Noite"
Cohesion: 0.15
Nodes (16): Estilo de arte do Reino IA: Noite, Empena dos telhados (_tl/_tr), Pessoas como figuras sem caixa (ciano/cinza), Textura em linhas (listras verticais e grade), Campos refletem a lavoura, Regras de estilo Vila Pixel (2 cores + preto, 14 cores), Módulos src/art (palette, tiles, font, layout, raster), Construções (celeiro, moinho, depósito) (+8 more)

### Community 26 - "Orçamento e gateway"
Cohesion: 0.17
Nodes (4): BudgetTracker, AiGateway, isDownError(), topBar

### Community 27 - "Satisfação e revolta"
Cohesion: 0.18
Nodes (15): COMPLAINT_EVERY_MIN, DEPOSE_AFTER_MIN, DOWN, hourlySatisfaction(), mainComplaint(), modifiers(), REVOLT_AFTER_MIN, satisfactionTarget() (+7 more)

### Community 28 - "Specs da arte pixel (Rouge)"
Cohesion: 0.22
Nodes (15): Modo Observador, Arte em pixel: estilo Vila Pixel (design), Botão Telhados/Corte (tecla T, localStorage), Caminhos de terra por Dijkstra, Estilo Vila Pixel (Rouge), Lista Pessoas no Painel do Reino, Modo B: Corte (estilo RimWorld), Modo A: Telhados (+7 more)

### Community 29 - "Tiles do protótipo (JS)"
Cohesion: 0.16
Nodes (12): BRICK, cutL(), cutR(), NOITE_STONE, NOITE_WOOD, paint(), roofSet(), SHINGLE (+4 more)

### Community 30 - "Captura Aldeia Riogar (docs/arte)"
Cohesion: 0.13
Nodes (15): Aldeia Riogar (village), Barns with cross-braced doors and hay bales, Stone chapel with golden cross, Cobblestone path network, HUD heart health meter (2 full, 1 empty), HUD item/coin counter (x 7), Noite pixel-art style (dark navy night palette, 8x8 tiles), Ornate gold map frame with corner studs (+7 more)

### Community 31 - "Tipos da simulação"
Cohesion: 0.17
Nodes (13): EconomyState, MAX_EVENTS, GameMap, ActiveTask, ChatLine, MemorySource, MindState, Needs (+5 more)

### Community 32 - "Captura Aldeia Riogar (protótipo)"
Cohesion: 0.15
Nodes (14): Aldeia Riogar (generated village name), Barn (double door with cream X, hay bales), Castle (stone towers, banners, arched gate), Chapel (stone, gold cross, stained window), Cyan Villager Figures (boxless), Dotted Checker Paths (merging streets to well), Forest Border (olive checker-canopy trees), HUD (hearts and coin counter x7) (+6 more)

### Community 33 - "Captura Vila de Itafa (protótipo)"
Cohesion: 0.15
Nodes (14): Barn (wood, cream X double doors, hay bales), Bitmap Font Title, Castle (stone grid, towers, flags, arched gate), Chapel (stone, gold cross, rose window), Forest Border (olive checker trees), Wooden House (gabled roof, lit gold windows), HUD (hearts + coin counter x7), Manor (purple roof, half-timber, flower beds) (+6 more)

### Community 34 - "Specs: gateway e provedores"
Cohesion: 0.22
Nodes (12): Conversas entre NPCs, Gateway de IA, Modo só nuvem (VITE_AI_MODE=cloud), Ollama (modelo local), OpenRouter (nuvem), Provedor de IA Falso, Proxy do servidor de dev (Vite), Simulação em TS puro (+4 more)

### Community 35 - "Menu Personagens (lógica)"
Cohesion: 0.25
Nodes (9): cachedMapGrid(), isHiddenIndoors(), cargosOf(), locationAt(), fold(), PeopleMenu, peopleMenuView(), rank() (+1 more)

### Community 37 - "Tesouro e livro-caixa"
Cohesion: 0.23
Nodes (11): addLedger(), collectTaxes(), DESERT_BELOW, MAX_LEDGER, payGuard(), payWage(), pocket(), SOLDO (+3 more)

### Community 38 - "Config do TypeScript"
Cohesion: 0.14
Nodes (13): compilerOptions, isolatedModules, lib, module, moduleResolution, noEmit, noUnusedLocals, noUnusedParameters (+5 more)

### Community 39 - "Referência Noite (docs/arte)"
Cohesion: 0.21
Nodes (13): Chapel with Cross, Character Sprites (cyan villagers, red-white figures), HUD: Hearts and Resource Counter (x7), Noite Style Reference Sheet, Framed Lake Island Scene, Night Palette (navy bg, olive, brown, grey, blue, cyan, red), Noite Pixel-Art Style, Ornate Bordered Frame Vignettes (+5 more)

### Community 40 - "Captura Vila de Itafa (docs/arte)"
Cohesion: 0.18
Nodes (13): Cobblestone path network, Cyan villager/NPC sprites, Gold coin pickups, HUD: heart health bar and item counter (x 7), Noite dark-navy night palette, Pixel bitmap title font, Purple-roofed timber manor with flower beds, White square selection cursor / player marker (+5 more)

### Community 41 - "Modo telhados/corte"
Cohesion: 0.21
Nodes (8): BuildingMode, toggleMode(), MODE_KEY, readMode(), saveMode(), setHtmlIfChanged(), Shortcut, shortcutAction()

### Community 42 - "Painel do rei (tipos)"
Cohesion: 0.24
Nodes (4): KingChatReply, Decree, KingdomDeps, mountKingdomPanel()

### Community 43 - "Menu Personagens (UI)"
Cohesion: 0.21
Nodes (8): ObserverError, ScheduledEvent, NpcId, mountPeopleMenu(), q(), render(), PeopleMenuDeps, PersonRow

### Community 45 - "Referência Village de Rouge (docs/arte)"
Cohesion: 0.23
Nodes (10): Dotted ochre dirt path tiles linking house doors, Teal grass and dark tall-grass tiles, Noite pixel-art style, Olive pine-tree forest border tiles, Blocky white pixel-font title text, Red berry bush decoration tiles, Red-tiled roof houses with slate stone wall and arched door, White spiral marker tile (player or point of interest) (+2 more)

### Community 46 - "Spec da economia 2A"
Cohesion: 0.27
Nodes (10): Economia de gestão (opção B), Parte 2A: Economia e crises (design), Calendário de estações, Comida, consumo e morte por fome, Crises aleatórias, Culturas: trigo, cevada, nabo, Lavoura, Madeira e lenha (+2 more)

### Community 47 - "Painel do rei (render)"
Cohesion: 0.27
Nodes (11): audiencesView(), isConfirmFresh(), doRoyal(), q(), render(), renderAudiences(), renderSubject(), set() (+3 more)

### Community 48 - "Referência Noite (protótipo)"
Cohesion: 0.29
Nodes (9): Chapel with Cross, Olive Checkerboard Tree Canopy, Cyan Character Figures, HUD Hearts and Coin Counter, Noite Style Reference Image, Dark Navy Background, Gold/Brown Rope Frame, Walled Stone Village Scene (+1 more)

### Community 49 - "Referência Village de Rouge (protótipo)"
Cohesion: 0.25
Nodes (11): 8x8 Tile Grid Map, Bitmap Village Name Title, Pure Black Background, Well (white ring tile), Dotted Dirt Paths, Forest Border Ring, Red Bushes / Flowers, Red-Roofed Houses with Arched Doors (+3 more)

### Community 50 - "Spec principal do Reino IA"
Cohesion: 0.22
Nodes (5): Reino IA Design Document, Fila com prioridade de chamadas de IA, NPC com mente, NPC de fundo, Salvar e carregar (IndexedDB + JSON)

### Community 51 - "Spec ritmo e moradias"
Cohesion: 0.40
Nodes (3): Ritmo, menu de personagens e moradias (design), Despertar escalonado, Local mansão

### Community 52 - "Fim de jogo"
Cohesion: 0.60
Nodes (3): chronicle(), mountGameOver(), esc()

## Ambiguous Edges - Review These
- `Vila A - Aldeia Riogar village map screenshot` → `Square selection cursor / map marker`  [AMBIGUOUS]
  docs/arte/vila-a.png · relation: references
- `Gold coin pickups` → `HUD: heart health bar and item counter (x 7)`  [AMBIGUOUS]
  docs/arte/vila-b.png · relation: shares_data_with
- `White single-tile character/villager icons` → `White spiral marker tile (player or point of interest)`  [AMBIGUOUS]
  docs/arte/village-de-rouge.jpg · relation: conceptually_related_to

## Knowledge Gaps
- **73 isolated node(s):** `Zod`, `Vitest`, `NPC com mente`, `Conversas entre NPCs`, `Poderes reais do rei` (+68 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 374 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **7 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `IA falsa e testes` to `Observador e decisão de ordens`, `Ações, mapa e elenco`, `Construções, lavoura e crises`, `Tesouro e livro-caixa`, `Menu Personagens (lógica)`, `Rotina e tarefas dos NPCs`, `Dependências do projeto`, `Layout do mapa`, `Modo telhados/corte`, `Provedores de IA`, `Paleta e rasterização`, `Gateway de IA (fila)`, `Decretos e ordens`, `Conversas entre NPCs`, `Tiles e fonte em código`, `Relógio e calendário`, `Barra de cima`, `Satisfação e revolta`?**
  _High betweenness centrality (0.042) - this node is a cross-community bridge._
- **What connects `Zod`, `Vitest`, `NPC com mente` to the rest of the system?**
  _73 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Planos de implementação` be split into smaller, more focused modules?**
  _Cohesion score 0.05268414481897628 - nodes in this community are weakly interconnected._
- **Why does `Reino IA - Plano 1: Nucleo Vivo` connect `Planos de implementação` to `Spec principal do Reino IA`?**
  _High betweenness centrality (0.040) - this node is a cross-community bridge._
- **Should `Observador e decisão de ordens` be split into smaller, more focused modules?**
  _Cohesion score 0.05107252298263534 - nodes in this community are weakly interconnected._

### Low-confidence Hints
_AMBIGUOUS edges — the extractor was unsure. Verify before acting on these._

- **What is the exact relationship between `Vila A - Aldeia Riogar village map screenshot` and `Square selection cursor / map marker`?**
  _Edge tagged AMBIGUOUS (relation: references) - confidence is low._
- **What is the exact relationship between `Gold coin pickups` and `HUD: heart health bar and item counter (x 7)`?**
  _Edge tagged AMBIGUOUS (relation: shares_data_with) - confidence is low._