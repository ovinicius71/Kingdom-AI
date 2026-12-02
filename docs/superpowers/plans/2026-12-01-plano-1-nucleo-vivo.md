# Reino IA — Plano 1: Núcleo Vivo

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Um reino em tempo real no navegador em que ~12 NPCs com mente (LLM) e ~40 NPCs de fundo vivem, percebem eventos, conversam entre si e decidem ações sociais, tudo visível num modo observador.

**Architecture:** Simulação em TypeScript puro (`src/sim`), sem dependência de UI, avançada em passos fixos de 100 ms. A camada de mente (`src/mind`) lê o mundo, monta prompts e aplica decisões validadas. O gateway de IA (`src/ai`) roteia chamadas para Ollama, OpenRouter ou um provedor falso, com fila de prioridade, limites e controle de custo. Phaser desenha o mapa (`src/render`) e HTML desenha painéis (`src/ui`). O proxy do Vite esconde a chave da OpenRouter e resolve o CORS.

**Tech Stack:** TypeScript (strict), Vite, Phaser 3, Vitest, Zod.

**Spec:** `docs/superpowers/specs/2026-12-01-reino-ia-design.md`

**Fora deste plano** (planos 2 e 3): chat com o rei, audiências, decretos, poderes reais, ordens, economia e livro-caixa (plano 2); boatos dos NPCs de fundo, ações ilícitas, conspiração e golpe, promoção a mente, fim de jogo e crônica, salvar e carregar, escolha de elenco, troca de modelo por NPC e arte em pixel art (plano 3). Neste plano, o visual usa formas coloridas.

## Global Constraints

- Todo texto visível ao jogador e todo texto que o LLM recebe ou produz é **pt-BR**. Identificadores de código ficam em inglês. Os ids de ação e as chaves do JSON do LLM ficam em português, como no spec (`pensamento`, `intencao`, `acoes`, `fala`, `conversar_com`...).
- `src/sim/**` não importa nada de `phaser`, de DOM nem de `src/ai`.
- A IA nunca altera números do mundo: ela devolve ações do catálogo, e a simulação aplica os efeitos.
- Um NPC só recebe no prompt o que está nas **suas** memórias, no seu resumo e no seu entorno (6 tiles).
- O jogo nunca espera a IA: falha, timeout ou resposta inválida faz o NPC seguir a rotina.
- A chave `OPENROUTER_API_KEY` vive só em `.env.local` (no `.gitignore`) e é injetada pelo proxy do Vite. Nunca use o prefixo `VITE_` nela.
- Valores fixos: tempo de pensamento 30–60 s reais (com o jogo despausado), multiplicado por até 2× sob carga; timeout de 30 s; local com 1 chamada simultânea; nuvem com 4 simultâneas e 20 por minuto; teto padrão de US$0,50 por sessão.
- Roteamento: `think`, `think_important`, `conversation` e `summary` vão para o local. `king_chat`, `order` e `high_risk` vão para a nuvem. A rotina só vai para a nuvem se o local estiver fora do ar.

## Review Focus

1. **O LLM devolve JSON embrulhado** em ```` ```json ````, com texto antes ou depois, ou com campos extras. O esperado é extrair e aceitar. → teste em `parse.test.ts` (Task 10).
2. **O LLM usa o nome no lugar do id** ("Aldric", "barão aldric", sem acento). O esperado é resolver para o id certo. → teste em `actions.test.ts` (Task 7).
3. **Ollama desligado** (proxy devolve 502 ou a rede falha). O esperado é marcar o local como fora do ar, mandar a rotina para a nuvem se houver, ou então os NPCs seguem a rotina sem crash e com aviso na barra. → testes em `router.test.ts` e `gateway.test.ts` (Task 9).
4. **Resposta chega para um NPC cujo alvo sumiu ou se afastou**, ou chega com o jogo pausado. O esperado é guardar o plano sem mover ninguém até despausar, ir até a posição atual do alvo e abandonar a ação se o alvo não for alcançado em 30 s. → testes em `actions.test.ts` (Task 7) e `mind-system.test.ts` (Task 11).
5. **Teto de gasto atingido no meio da sessão**, ou a OpenRouter sem `usage.cost`. O esperado é passar para o local e calcular o custo pela tabela de preços. → testes em `budget.test.ts` e `providers.test.ts` (Tasks 8 e 9).

---

## Estrutura de arquivos

```
reino-ia/
  index.html, package.json, tsconfig.json, vite.config.ts, .gitignore, .env.example
  src/
    main.ts                      # liga tudo e roda o loop
    sim/
      rng.ts                     # RNG com seed (mulberry32)
      types.ts                   # tipos centrais do mundo
      clock.ts                   # relógio do jogo
      map.ts                     # grade, locais, movimento
      relations.ts               # relações entre NPCs
      memory.ts                  # memória e relevância
      events.ts                  # eventos, testemunhas, percepção
      routine.ts                 # necessidades e rotina
      cast.ts                    # elenco inicial (dados)
      world.ts                   # createWorld, stepWorld
      actions/catalog.ts         # definições e efeitos das ações
      actions/execute.ts         # validar, iniciar, progredir tarefas
    ai/
      types.ts                   # ChatMessage, LlmRequest, LlmResult, erros
      config.ts                  # leitura de import.meta.env
      providers/fake.ts | ollama.ts | openrouter.ts
      router.ts                  # routeTask
      budget.ts                  # BudgetTracker
      gateway.ts                 # fila, prioridade, limites, timeout
    mind/
      prompt.ts                  # buildThinkMessages
      parse.ts                   # extractJson, parseDecision
      mind-system.ts             # agendamento, gatilhos, aplicação
      conversation.ts            # conversas NPC-NPC
      summary.ts                 # resumo de memória
    observer/log.ts              # ObserverLog (pensamentos, chamadas, conversas)
    render/world-scene.ts        # cena Phaser
    ui/top-bar.ts, ui/observer-panel.ts, ui/styles.css
```

Os testes ficam ao lado do arquivo (`*.test.ts`).

---

### Task 1: Projeto, ferramentas e RNG

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `.gitignore`, `.env.example`, `src/main.ts` (placeholder), `src/sim/rng.ts`
- Test: `src/sim/rng.test.ts`

**Interfaces:**
- Produces: `createRng(seed: number): Rng`, com `Rng = { next(): number /*[0,1)*/; int(min: number, maxInclusive: number): number; pick<T>(arr: readonly T[]): T; state(): number }`

- [ ] **Step 1: Inicializar** `git init` em `reino-ia/`. `npm init -y`. `npm i phaser@^3 zod`. `npm i -D vite typescript vitest @types/node`. Scripts: `"dev": "vite"`, `"build": "tsc --noEmit && vite build"`, `"test": "vitest run"`. Em `tsconfig`: `strict`, `target ES2022`, `module ESNext`, `moduleResolution bundler`, `lib ["ES2022","DOM"]`, `types ["vite/client"]`.
- [ ] **Step 2: `.gitignore`** com `node_modules`, `dist`, `.env.local`. **`.env.example`**:
  ```
  OPENROUTER_API_KEY=
  OLLAMA_URL=http://localhost:11434
  VITE_AI_MODE=fake            # fake | real
  VITE_LOCAL_MODEL=qwen3:8b
  VITE_CLOUD_MODEL=            # confirmar em openrouter.ai/models (modelo barato)
  VITE_CLOUD_PRICE_IN=0.3      # US$ por milhão de tokens, só se faltar usage.cost
  VITE_CLOUD_PRICE_OUT=1.0
  VITE_BUDGET_USD=0.5
  ```
- [ ] **Step 3: `vite.config.ts`** usa `loadEnv(mode, process.cwd(), '')`. Proxy:
  - `/api/ollama` → `env.OLLAMA_URL ?? 'http://localhost:11434'`, com `changeOrigin` e o prefixo removido;
  - `/api/openrouter` → `https://openrouter.ai/api/v1`, com `changeOrigin`, o prefixo removido e `headers: { Authorization: 'Bearer ' + env.OPENROUTER_API_KEY }`.
- [ ] **Step 4: Teste que falha** (`rng.test.ts`):
  ```ts
  test('mesma seed, mesma sequência', () => {
    const a = createRng(42), b = createRng(42);
    expect([a.next(), a.next(), a.next()]).toEqual([b.next(), b.next(), b.next()]);
  });
  test('int respeita limites inclusivos', () => {
    const r = createRng(1);
    for (let i = 0; i < 1000; i++) { const v = r.int(3, 5); expect(v).toBeGreaterThanOrEqual(3); expect(v).toBeLessThanOrEqual(5); }
  });
  test('state permite retomar', () => {
    const a = createRng(7); a.next(); const b = createRng(a.state());
    expect(b.next()).toBe(a.next());
  });
  ```
- [ ] **Step 5:** `npx vitest run src/sim/rng.test.ts` → FAIL (módulo inexistente).
- [ ] **Step 6: Implementar** `createRng` com mulberry32. `state()` devolve o estado interno atual, e `createRng(state)` retoma dali.
- [ ] **Step 7:** `npx vitest run src/sim/rng.test.ts` → PASS. `npm run build` → sem erros.
- [ ] **Step 8: Commit** `chore: scaffold vite+ts+phaser, proxy e rng`

---

### Task 2: Tipos centrais e relógio

**Files:**
- Create: `src/sim/types.ts`, `src/sim/clock.ts`
- Test: `src/sim/clock.test.ts`

**Interfaces:**
- Produces (`types.ts`, usados por todas as tasks seguintes):
  ```ts
  export type NpcId = string;               // o rei é 'rei' e não está em world.npcs
  export type LocationId = string;
  export interface Vec2 { x: number; y: number }   // em tiles (float)
  export interface Traits { lealdade: number; ganancia: number; ambicao: number; honestidade: number; coragem: number; compaixao: number; vaidade: number } // 0..100
  export interface Needs { fome: number; energia: number }  // fome 0 (saciado)..100; energia 100 (descansado)..0
  export interface Relation { afinidade: number; confianca: number; medo: number; romance: number } // afinidade -100..100, demais 0..100
  export type MemorySource = 'vivido' | 'visto' | 'ouvido';
  export interface MemoryEntry { id: string; timeMin: number; text: string; importance: number; source: MemorySource; fromNpcId?: NpcId; eventId?: string }
  export interface PlannedAction { tipo: string; params: Record<string, string | number> }
  export type TaskPhase = 'moving' | 'performing' | 'waiting';
  export interface ActiveTask { action: PlannedAction; fromPlan: boolean; phase: TaskPhase; target: Vec2; remainingMs: number; elapsedMs: number }
  export interface MindState { persona: string; bio: string; summary: string; currentThought: string; intention: string; plan: PlannedAction[]; thinking: boolean; nextThinkAtMs: number; lastImportantTriggerMs: number }
  export interface Npc { id: NpcId; name: string; age: number; role: string; home: LocationId; workplace: LocationId; pos: Vec2; traits: Traits; needs: Needs; purse: number; alive: boolean; memories: MemoryEntry[]; relations: Record<NpcId, Relation>; task: ActiveTask | null; mind: MindState | null }
  export type Visibility = 'publico' | 'discreto' | 'secreto';
  export interface WorldEvent { id: string; timeMin: number; kind: string; actorId: NpcId; targetId?: NpcId; pos: Vec2; visibility: Visibility; importance: number; description: string }
  export interface PendingConversation { id: string; aId: NpcId; bId: NpcId; objetivo: string; startedAtSimMs: number }
  export interface SpeechBubble { npcId: NpcId; text: string; untilSimMs: number }
  export interface ClockState { simMs: number; speed: 1 | 2 | 3; paused: boolean }
  export interface World { clock: ClockState; map: GameMap; npcs: Record<NpcId, Npc>; events: WorldEvent[]; pendingConversations: PendingConversation[]; bubbles: SpeechBubble[]; rngState: number; nextId: number }
  ```
  (`GameMap` vem da Task 3. Declare-o aqui como import de tipo de `./map`.)
- Produces (`clock.ts`): `GAME_MS_PER_HOUR = 20_000`; `START_HOUR = 6`; `advanceClock(c: ClockState, realDtMs: number): number` (devolve o simDt aplicado: 0 se pausado, senão `realDtMs * speed`); `gameMinutes(c): number` (minutos desde o dia 1 às 00:00, já somando START_HOUR); `hourOfDay(c): number` (0..23.99); `dayNumber(c): number` (começa em 1); `formatGameTime(c): string`.

- [ ] **Step 1: Teste que falha:**
  ```ts
  const c = (): ClockState => ({ simMs: 0, speed: 1, paused: false });
  test('começa no dia 1 às 06:00', () => expect(formatGameTime(c())).toBe('Dia 1, 06:00'));
  test('20s reais = 1 hora de jogo em 1x', () => { const k = c(); advanceClock(k, 20_000); expect(formatGameTime(k)).toBe('Dia 1, 07:00'); });
  test('velocidade 3x', () => { const k = { ...c(), speed: 3 as const }; expect(advanceClock(k, 1000)).toBe(3000); });
  test('pausado não avança', () => { const k = { ...c(), paused: true }; expect(advanceClock(k, 5000)).toBe(0); expect(k.simMs).toBe(0); });
  test('vira o dia', () => { const k = c(); advanceClock(k, 18 * 20_000); expect(formatGameTime(k)).toBe('Dia 2, 00:00'); expect(dayNumber(k)).toBe(2); });
  ```
- [ ] **Step 2:** `npx vitest run src/sim/clock.test.ts` → FAIL.
- [ ] **Step 3: Implementar** `types.ts` e `clock.ts`.
- [ ] **Step 4:** `npx vitest run src/sim/clock.test.ts` → PASS.
- [ ] **Step 5: Commit** `feat(sim): tipos centrais e relógio do jogo`

---

### Task 3: Mapa, locais e movimento

**Files:**
- Create: `src/sim/map.ts`
- Test: `src/sim/map.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type LocationKind = 'castelo' | 'praca' | 'mercado' | 'fazenda' | 'floresta' | 'quartel' | 'prisao' | 'igreja' | 'taverna' | 'casa';
  export interface Location { id: LocationId; name: string; kind: LocationKind; rect: { x: number; y: number; w: number; h: number }; entry: Vec2 }
  export interface GameMap { width: number; height: number; locations: Record<LocationId, Location> }
  export const MAP_W = 64, MAP_H = 48, NPC_SPEED_TILES_PER_S = 4, VISION_RADIUS = 6, DISCREET_RADIUS = 3, INTERACT_DIST = 1.5;
  export function createDefaultMap(homeCount: number): GameMap;
  export function locationAt(map: GameMap, p: Vec2): Location | null;
  export function distance(a: Vec2, b: Vec2): number;
  export function stepToward(pos: Vec2, target: Vec2, simDtMs: number): { pos: Vec2; arrived: boolean };
  export function findLocation(map: GameMap, query: string): Location | null; // id ou nome, sem diferenciar maiúsculas/acentos
  ```
- Locais fixos (ids): `sala_do_trono` (castelo), `praca`, `mercado`, `fazendas`, `floresta`, `quartel`, `prisao`, `igreja`, `taverna`, mais `casa_1..casa_N`. Os retângulos não se sobrepõem e cabem em 64×48. As coordenadas ficam a critério de quem implementa. `entry` é um tile dentro do retângulo.
- Todo tile é caminhável. O movimento é em linha reta (sem pathfinding neste plano).

- [ ] **Step 1: Teste que falha:**
  ```ts
  const map = createDefaultMap(20);
  test('locais fixos existem e não se sobrepõem', () => {
    for (const id of ['sala_do_trono','praca','mercado','fazendas','floresta','quartel','prisao','igreja','taverna','casa_1','casa_20']) expect(map.locations[id]).toBeDefined();
    const ls = Object.values(map.locations);
    for (const a of ls) for (const b of ls) if (a !== b) expect(overlaps(a.rect, b.rect)).toBe(false);
  });
  test('entry está dentro do próprio local', () => { for (const l of Object.values(map.locations)) expect(locationAt(map, l.entry)?.id).toBe(l.id); });
  test('stepToward anda 4 tiles/s e chega', () => {
    const r = stepToward({ x: 0, y: 0 }, { x: 10, y: 0 }, 1000); expect(r.pos.x).toBeCloseTo(4); expect(r.arrived).toBe(false);
    const r2 = stepToward({ x: 9, y: 0 }, { x: 10, y: 0 }, 1000); expect(r2.pos).toEqual({ x: 10, y: 0 }); expect(r2.arrived).toBe(true);
  });
  test('findLocation ignora caixa e acento', () => { expect(findLocation(map, 'Praça')?.id).toBe('praca'); expect(findLocation(map, 'SALA_DO_TRONO')?.id).toBe('sala_do_trono'); });
  ```
  (`overlaps` é um helper local do teste.)
- [ ] **Step 2:** `npx vitest run src/sim/map.test.ts` → FAIL.
- [ ] **Step 3: Implementar.** A normalização para busca é `s.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/\s+/g,'_')`. Exporte essa função como `normalizeKey(s: string): string`, porque a Task 7 vai reutilizá-la.
- [ ] **Step 4:** `npx vitest run src/sim/map.test.ts` → PASS.
- [ ] **Step 5: Commit** `feat(sim): mapa, locais e movimento`

---

### Task 4: Relações e memória

**Files:**
- Create: `src/sim/relations.ts`, `src/sim/memory.ts`
- Test: `src/sim/relations.test.ts`, `src/sim/memory.test.ts`

**Interfaces:**
- Produces (`relations.ts`):
  `defaultRelation(otherId: NpcId): Relation` dá `{afinidade:0, confianca:30, medo:0, romance:0}`, e para `'rei'` dá `medo: 20`.
  `getRelation(npc: Npc, otherId: NpcId): Relation`, que cria o padrão se não existir.
  `adjustRelation(npc: Npc, otherId: NpcId, delta: Partial<Relation>): Relation`, que limita afinidade a [-100,100] e o resto a [0,100].
  `describeRelation(r: Relation): string` dá texto pt-BR curto para o prompt, ex.: `"gosta muito (afinidade 62), confia pouco (25)"`. As faixas ficam a critério de quem implementa.
- Produces (`memory.ts`):
  `MAX_MIND_MEMORIES = 40`, `MAX_BACKGROUND_MEMORIES = 20`, `SUMMARY_BATCH = 20`, `KEEP_IMPORTANCE = 8`, `RELEVANT_COUNT = 12`.
  `addMemory(world: World, npc: Npc, m: Omit<MemoryEntry,'id'>): MemoryEntry`: o id vem de `world.nextId++`. Num NPC de fundo, acima do limite, descarta a de menor importância (e a mais antiga no empate).
  `relevanceScore(m: MemoryEntry, nowMin: number): number` = `importance + 5 * Math.exp(-(nowMin - m.timeMin) / 720)`.
  `selectRelevantMemories(npc: Npc, nowMin: number, n = RELEVANT_COUNT): MemoryEntry[]` ordena por score, decrescente.
  `needsSummary(npc: Npc): boolean` = `npc.mind !== null && npc.memories.length > MAX_MIND_MEMORIES`.
  `pickForSummary(npc: Npc): MemoryEntry[]` pega as `SUMMARY_BATCH` mais antigas com `importance < KEEP_IMPORTANCE`.

- [ ] **Step 1: Testes que falham:**
  ```ts
  test('adjustRelation limita', () => { const n = mkNpc(); adjustRelation(n, 'b', { afinidade: 500, medo: -50 }); expect(getRelation(n, 'b')).toMatchObject({ afinidade: 100, medo: 0 }); });
  test('rei começa com medo 20', () => expect(getRelation(mkNpc(), 'rei').medo).toBe(20));
  test('memória importante e antiga vence trivial recente', () => {
    const n = mkNpc({ mind: true }); const w = mkWorld([n]);
    addMemory(w, n, { timeMin: 0, text: 'vi um assassinato', importance: 9, source: 'visto' });
    addMemory(w, n, { timeMin: 2000, text: 'comi pão', importance: 1, source: 'vivido' });
    expect(selectRelevantMemories(n, 2000, 1)[0].text).toBe('vi um assassinato');
  });
  test('NPC de fundo descarta a menos importante acima de 20', () => {
    const n = mkNpc(); const w = mkWorld([n]);
    for (let i = 0; i < 21; i++) addMemory(w, n, { timeMin: i, text: `m${i}`, importance: i === 0 ? 1 : 5, source: 'visto' });
    expect(n.memories).toHaveLength(20); expect(n.memories.find(m => m.text === 'm0')).toBeUndefined();
  });
  test('pickForSummary preserva importância >= 8', () => {
    const n = mkNpc({ mind: true }); const w = mkWorld([n]);
    for (let i = 0; i < 41; i++) addMemory(w, n, { timeMin: i, text: `m${i}`, importance: i === 0 ? 9 : 3, source: 'visto' });
    expect(needsSummary(n)).toBe(true);
    const picked = pickForSummary(n); expect(picked).toHaveLength(20); expect(picked.some(m => m.text === 'm0')).toBe(false);
  });
  ```
  Crie `src/sim/test-helpers.ts` com `mkNpc(over?: { mind?: boolean } & Partial<Npc>): Npc` e `mkWorld(npcs: Npc[]): World`. As tasks seguintes reutilizam esses dois.
- [ ] **Step 2:** `npx vitest run src/sim/relations.test.ts src/sim/memory.test.ts` → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:** mesmos testes → PASS.
- [ ] **Step 5: Commit** `feat(sim): relações e memória com relevância`

---

### Task 5: Eventos e percepção

**Files:**
- Create: `src/sim/events.ts`
- Test: `src/sim/events.test.ts`

**Interfaces:**
- Consumes: `addMemory`, `distance`, `VISION_RADIUS`, `DISCREET_RADIUS`.
- Produces: `emitEvent(world: World, e: Omit<WorldEvent,'id'|'timeMin'>): WorldEvent`, que grava em `world.events` e distribui memórias:
  - O ator e o alvo recebem `source:'vivido'` com o texto `description`.
  - Testemunhas são NPCs vivos (exceto ator e alvo) a até `VISION_RADIUS` se o evento for `publico`, a até `DISCREET_RADIUS` se for `discreto`, e nenhuma se for `secreto`. Elas recebem `source:'visto'`, texto `"Vi: " + description` e importância `max(1, importance - 1)`.
  - `world.events` guarda no máximo 1000 eventos (descarta os mais antigos).
  - `witnessesOf(world, e): NpcId[]` também é exportada.

- [ ] **Step 1: Testes que falham:**
  ```ts
  // ator A em (10,10), alvo B em (11,10), C a 2 tiles, D a 5 tiles, E a 10 tiles
  test('público: até 6 tiles', () => { const e = emitEvent(w, { kind:'insulto', actorId:'a', targetId:'b', pos:{x:10,y:10}, visibility:'publico', importance:5, description:'A insultou B' }); expect(witnessesOf(w, e).sort()).toEqual(['c','d']); });
  test('discreto: até 3 tiles', () => { ...visibility:'discreto'... expect(witnessesOf(w, e)).toEqual(['c']); });
  test('secreto: só participantes', () => { ... expect(witnessesOf(w, e)).toEqual([]); expect(npc('a').memories.at(-1)?.source).toBe('vivido'); expect(npc('b').memories).toHaveLength(1); });
  test('testemunha recebe "Vi:" com importância -1', () => { ...importance:5 publico... expect(npc('c').memories.at(-1)).toMatchObject({ text: 'Vi: A insultou B', importance: 4, source: 'visto' }); });
  test('mortos não testemunham', () => { npc('c').alive = false; ... expect(witnessesOf(w, e)).not.toContain('c'); });
  ```
- [ ] **Step 2:** `npx vitest run src/sim/events.test.ts` → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** `feat(sim): eventos com testemunhas e visibilidade`

---

### Task 6: Elenco, rotina e passo do mundo

**Files:**
- Create: `src/sim/cast.ts`, `src/sim/routine.ts`, `src/sim/world.ts`
- Test: `src/sim/routine.test.ts`, `src/sim/world.test.ts`

**Interfaces:**
- Consumes: Tasks 1–5. O progresso de tarefas é chamado como `progressTask(world, npc, simDtMs)` (definido na Task 7). Neste task, implemente em `routine.ts` uma versão que só trata as ações de rotina (`ir_a`, `comer`, `descansar`, `trabalhar`) e mova essa versão para `actions/execute.ts` na Task 7.
- Produces:
  - `cast.ts`: `MIND_CAST: CastEntry[]` (12) e `createBackgroundCast(rng: Rng, n: number): CastEntry[]`, com `CastEntry = { id; name; age; role; workplace: LocationId; traits: Traits; persona?: string; bio?: string; purse: number }`.
    Os 12 com mente, com ids fixos:
    - `chanceler`;
    - `aldric` (Barão Aldric, tesoureiro, com `ganancia ≥ 80`, `lealdade ≤ 30` e uma bio que cita ressentimento contra o rei);
    - `capitao_guarda`, `sacerdote`, `mestre_obras`, `espia_mor`, `ferreiro`, `padeira`, `campones`, `nobre_ambicioso` (`ambicao ≥ 85`);
    - `irmao_rei`, `filha_rei`.
    Os nomes, as bios (2 a 4 frases) e o texto de persona ficam a critério de quem implementa. Os traços devem variar o bastante para gerar conflito.
  - `routine.ts`: `HUNGER_PER_GAME_HOUR = 100/24`, `ENERGY_LOSS_PER_GAME_HOUR = 100/16`, `ENERGY_GAIN_SLEEPING_PER_GAME_HOUR = 100/8`. Também `updateNeeds(npc, simDtMs)`, `chooseRoutineTask(world, npc): PlannedAction`, `isCriticalHunger(npc) = needs.fome >= 90`.
    Regras de `chooseRoutineTask`, em ordem: `fome ≥ 60` → `comer` (no mercado se houver ouro, senão em casa). Hora entre 22h e 6h, ou `energia ≤ 15` → `descansar` em casa. Hora entre 8h e 17h → `trabalhar` no workplace. Senão → `ir_a` praça ou taverna (rng).
  - `world.ts`: `SIM_STEP_MS = 100`. `createWorld(seed: number, opts?: { backgroundCount?: number /*40*/ }): World` posiciona cada NPC na sua casa, dá relações iniciais aleatórias leves entre os NPCs com mente (afinidade entre -20 e 20, pela rng) e cria `mind` com `nextThinkAtMs` espalhado entre 0 e 30000. `stepWorld(world, simDtMs): void` roda em sub-passos de 100 ms: `updateNeeds`, e então, se `task === null`, inicia a próxima do plano (se a mente tiver um plano) ou a da rotina; depois `progressTask`. Também remove `bubbles` vencidos.
  - Regra de interrupção: se a fome ficar crítica e a tarefa atual não for `comer`, a tarefa é substituída por `comer`. Se a tarefa interrompida veio do plano (`fromPlan`), a ação dela volta para o **início** de `mind.plan`, para ser retomada depois.

- [ ] **Step 1: Testes que falham:**
  ```ts
  test('fome sobe ~4.17 por hora de jogo', () => { const n = mkNpc(); n.needs.fome = 0; updateNeeds(n, 20_000); expect(n.needs.fome).toBeCloseTo(100/24, 1); });
  test('com fome vai comer', () => { const w = createWorld(1); const n = w.npcs.padeira; n.needs.fome = 70; n.task = null; stepWorld(w, 100); expect(n.task?.action.tipo).toBe('comer'); });
  test('às 9h vai trabalhar', () => { const w = createWorld(1); w.clock.simMs = 3 * 20_000; const n = w.npcs.ferreiro; n.needs.fome = 0; n.task = null; stepWorld(w, 100); expect(n.task?.action.tipo).toBe('trabalhar'); });
  test('às 23h vai descansar', () => { ... w.clock.simMs = 17 * 20_000 ... expect(...tipo).toBe('descansar'); });
  test('fome crítica interrompe tarefa do plano e preserva o plano', () => {
    const w = createWorld(1); const n = w.npcs.aldric;
    n.mind!.plan = [{ tipo: 'ir_a', params: { local: 'igreja' } }]; n.task = null; stepWorld(w, 100);
    n.needs.fome = 95; stepWorld(w, 100);
    expect(n.task?.action.tipo).toBe('comer'); expect(n.mind!.plan[0]).toEqual({ tipo: 'ir_a', params: { local: 'igreja' } }); // volta ao início do plano
  });
  test('createWorld: 12 com mente, 40 de fundo, aldric ganancioso', () => {
    const w = createWorld(1); const all = Object.values(w.npcs);
    expect(all.filter(n => n.mind)).toHaveLength(12); expect(all.filter(n => !n.mind)).toHaveLength(40);
    expect(w.npcs.aldric.traits.ganancia).toBeGreaterThanOrEqual(80);
  });
  ```
- [ ] **Step 2:** `npx vitest run src/sim/routine.test.ts src/sim/world.test.ts` → FAIL.
- [ ] **Step 3: Implementar.** A duração de `comer` é 30 min de jogo (10 000 sim ms) e zera a fome ao terminar. `descansar` recupera energia enquanto `performing` e termina às 6h ou com energia em 100. `trabalhar` leva 2 h de jogo (40 000 sim ms) e não produz nada neste plano.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** `feat(sim): elenco, rotina e passo do mundo`

---

### Task 7: Catálogo de ações sociais e execução

**Files:**
- Create: `src/sim/actions/catalog.ts`, `src/sim/actions/execute.ts`
- Modify: `src/sim/routine.ts` (mover a progressão de tarefas para `execute.ts`), `src/sim/world.ts`
- Test: `src/sim/actions.test.ts`

**Interfaces:**
- Consumes: `emitEvent`, `adjustRelation`, `getRelation`, `findLocation`, `normalizeKey`, `stepToward`, `INTERACT_DIST`.
- Produces:
  ```ts
  export type ParamKind = 'npc' | 'location' | 'gold' | 'text';
  export interface ParamSpec { name: string; kind: ParamKind; required: boolean; descricao: string }
  export interface ActionDef { tipo: string; descricao: string; params: ParamSpec[]; durationMs: number; routine: boolean; execute(world: World, actor: Npc, params: Record<string, string | number>): void }
  export const ACTIONS: Record<string, ActionDef>;
  export function resolveNpc(world: World, query: string, exceptId?: NpcId): Npc | null; // id, nome completo, primeiro nome, ou nome sem título; sem diferenciar caixa e acento
  export type RawAction = { tipo?: unknown } & Record<string, unknown>;
  export function validateAction(world: World, actor: Npc, raw: RawAction): { ok: true; action: PlannedAction } | { ok: false; error: string };
  export function startTask(world: World, npc: Npc, action: PlannedAction, fromPlan: boolean): void;
  export function progressTask(world: World, npc: Npc, simDtMs: number): void;
  export const TARGET_TIMEOUT_MS = 30_000;
  ```
- Catálogo deste plano, com os efeitos aplicados no alvo, olhando para o ator:

  | tipo | params | duração | efeito | evento (visibilidade, importância) |
  |---|---|---|---|---|
  | `ir_a` | local | — | chega ao `entry` | — |
  | `comer`, `descansar`, `trabalhar` | — | Task 6 | Task 6 | — |
  | `elogiar` | alvo | 3000 | afinidade +5 (+8 se `vaidade>60`) | publico, 2 |
  | `insultar` | alvo | 3000 | afinidade −10, confiança −5 | publico, 5 |
  | `dar_presente` | alvo, valor | 2000 | exige `purse ≥ valor > 0`; transfere ouro; afinidade `+min(15, ceil(valor/2))` | discreto, 4 |
  | `cortejar` | alvo | 3000 | se a afinidade do alvo pelo ator for ≥ 40: romance +10 e afinidade +5; senão afinidade −5 | discreto, 4 |
  | `fazer_as_pazes` | alvo | 3000 | afinidade +8 se confiança ≥ 20, senão +3 | publico, 3 |
  | `conversar_com` | alvo, objetivo | — | coloca uma `PendingConversation` em `world.pendingConversations`; ator e alvo entram em `phase:'waiting'` | (o evento é emitido pela Task 12) |

  As descrições dos eventos ficam em pt-BR com nomes, ex.: `"Aldric insultou Mirela"`.
- Regras de `progressTask`:
  - `moving` vai até `target`. Para ações com alvo, `target` é atualizado a cada passo para a posição atual do alvo, e a chegada acontece com `distance ≤ INTERACT_DIST`.
  - Se o alvo morrer, ou se passar de `TARGET_TIMEOUT_MS` em `moving`, a tarefa é abandonada (`task = null`) e o ator ganha a memória `"Não consegui {descricao curta}"` com importância 2.
  - `performing` conta `durationMs` e então chama `execute`.
  - `waiting` só termina quando a Task 12 libera, ou após `TARGET_TIMEOUT_MS`.

- [ ] **Step 1: Testes que falham** (com `mkWorld` e NPCs posicionados):
  ```ts
  test('resolveNpc por nome, caixa e acento', () => { expect(resolveNpc(w, 'barão aldric')?.id).toBe('aldric'); expect(resolveNpc(w, 'ALDRIC')?.id).toBe('aldric'); expect(resolveNpc(w, 'Mirela')?.id).toBe('padeira'); });
  test('valida e normaliza nome para id', () => { const r = validateAction(w, a, { tipo: 'elogiar', alvo: 'Mirela' }); expect(r).toEqual({ ok: true, action: { tipo: 'elogiar', params: { alvo: 'padeira' } } }); });
  test('rejeita tipo desconhecido, alvo inexistente, alvo = si mesmo, presente sem ouro', () => {
    expect(validateAction(w, a, { tipo: 'voar' }).ok).toBe(false);
    expect(validateAction(w, a, { tipo: 'elogiar', alvo: 'Fulano' }).ok).toBe(false);
    expect(validateAction(w, a, { tipo: 'elogiar', alvo: a.id }).ok).toBe(false);
    a.purse = 5; expect(validateAction(w, a, { tipo: 'dar_presente', alvo: 'padeira', valor: 10 }).ok).toBe(false);
  });
  test('insultar: anda até o alvo, aplica e emite evento', () => {
    startTask(w, a, { tipo: 'insultar', params: { alvo: 'padeira' } }, true);
    for (let i = 0; i < 200; i++) progressTask(w, a, 100);
    expect(getRelation(b, a.id)).toMatchObject({ afinidade: -10, confianca: 25 });
    expect(w.events.at(-1)).toMatchObject({ kind: 'insultar', actorId: a.id, targetId: 'padeira', importance: 5 });
  });
  test('dar_presente transfere ouro', () => { a.purse = 20; b.purse = 0; /* executa */ expect(a.purse).toBe(10); expect(b.purse).toBe(10); expect(getRelation(b, a.id).afinidade).toBe(5); });
  test('cortejar sem afinidade suficiente piora', () => { /* afinidade 10 */ expect(getRelation(b, a.id)).toMatchObject({ afinidade: 5, romance: 0 }); });
  test('alvo inalcançável em 30s abandona com memória', () => {
    a.pos = { x: 0, y: 0 }; b.pos = { x: 10, y: 0 };
    startTask(w, a, { tipo: 'elogiar', params: { alvo: 'padeira' } }, true);
    for (let i = 0; i < 301; i++) { progressTask(w, a, 100); b.pos = { x: a.pos.x + 10, y: a.pos.y }; /* o alvo sempre foge */ }
    expect(a.task).toBeNull(); expect(a.memories.at(-1)?.text).toMatch(/^Não consegui/);
  });
  test('conversar_com cria pendência e põe ambos esperando', () => { /* após chegar */ expect(w.pendingConversations).toHaveLength(1); expect(a.task?.phase).toBe('waiting'); expect(b.task?.phase).toBe('waiting'); });
  ```
  (Neste teste, o nome da `padeira` no elenco é "Mirela". Se o elenco usar outro nome, ajuste o teste.)
- [ ] **Step 2:** `npx vitest run src/sim/actions.test.ts` → FAIL.
- [ ] **Step 3: Implementar.** Mova a progressão de tarefas de rotina da Task 6 para `execute.ts`. `world.ts` passa a chamar `startTask` e `progressTask` daqui.
- [ ] **Step 4:** `npx vitest run src/sim` → todos PASS.
- [ ] **Step 5: Commit** `feat(sim): catálogo de ações sociais e execução de tarefas`

---

### Task 8: Provedores de IA

**Files:**
- Create: `src/ai/types.ts`, `src/ai/config.ts`, `src/ai/providers/fake.ts`, `src/ai/providers/ollama.ts`, `src/ai/providers/openrouter.ts`
- Test: `src/ai/providers.test.ts`

**Interfaces:**
- Produces (`types.ts`):
  ```ts
  export interface ChatMessage { role: 'system' | 'user' | 'assistant'; content: string }
  export type TaskKind = 'think' | 'think_important' | 'conversation' | 'summary' | 'king_chat' | 'order' | 'high_risk';
  export type ProviderId = 'local' | 'cloud' | 'fake';
  export interface LlmRequest { kind: TaskKind; priority: 1 | 2 | 3; messages: ChatMessage[]; dedupeKey?: string; npcId?: string; modelOverride?: string }
  export interface ProviderResult { text: string; model: string; tokensIn: number; tokensOut: number; costUsd: number }
  export interface LlmResult extends ProviderResult { provider: ProviderId; latencyMs: number }
  export interface LlmProvider { id: ProviderId; defaultModel: string; complete(messages: ChatMessage[], model: string, signal: AbortSignal): Promise<ProviderResult>; healthCheck(): Promise<boolean> }
  export class ProviderError extends Error { constructor(msg: string, public status?: number) }
  export class TimeoutError extends Error {}  export class SupersededError extends Error {}  export class NoProviderError extends Error {}
  ```
- Produces (`config.ts`): `AiConfig = { mode: 'fake' | 'real'; localModel: string; cloudModel: string; cloudPriceIn: number; cloudPriceOut: number; budgetUsd: number }` e `readAiConfig(env = import.meta.env): AiConfig`, com os padrões de `.env.example`.
- Produces (providers):
  - `new OllamaProvider(baseUrl = '/api/ollama', model)`. O `complete` faz POST em `${baseUrl}/api/chat` com `{model, messages, stream:false, format:'json', think:false, options:{temperature:0.9}}` e lê `message.content`, `prompt_eval_count` e `eval_count`. O custo é 0. O `healthCheck` faz GET em `${baseUrl}/api/tags` e retorna `res.ok`, ou false se der erro.
  - `new OpenRouterProvider(baseUrl = '/api/openrouter', model, priceIn, priceOut)`. O `complete` faz POST em `${baseUrl}/chat/completions` com `{model, messages, response_format:{type:'json_object'}, usage:{include:true}, temperature:0.9}` e lê `choices[0].message.content`, `usage.prompt_tokens` e `usage.completion_tokens`. O custo vem de `usage.cost` se for número, senão de `(in*priceIn + out*priceOut)/1e6`. Se a resposta não for 2xx, lança `ProviderError(status)`. O `healthCheck` retorna true se `model` não estiver vazio (sem chamada de rede).
  - `new FakeProvider(responder: (messages: ChatMessage[]) => string, latencyMs = 50)`. Também `defaultFakeResponder(messages): string`: se o último `system` contiver `"MODO: conversa"`, devolve um JSON de conversa válido (formato da Task 12); se contiver `"MODO: resumo"`, devolve `{"resumo":"(falso) ..."}`; senão devolve uma decisão. A decisão escolhe aleatoriamente entre `ir_a` (praça, taverna ou mercado), `elogiar` ou `conversar_com` (alvo tirado da primeira linha do prompt que casar com `/^- ([a-z_0-9]+): /m` na seção de pessoas), e `descansar`.

- [ ] **Step 1: Testes que falham** (`fetch` mockado com `vi.stubGlobal`):
  ```ts
  test('ollama: corpo e leitura', async () => {
    const f = mockFetch({ message: { content: '{"a":1}' }, prompt_eval_count: 100, eval_count: 20 });
    const r = await new OllamaProvider('/api/ollama', 'qwen3:8b').complete([{ role: 'user', content: 'oi' }], 'qwen3:8b', new AbortController().signal);
    expect(f.lastUrl).toBe('/api/ollama/api/chat'); expect(f.lastBody).toMatchObject({ model: 'qwen3:8b', stream: false, format: 'json', think: false });
    expect(r).toEqual({ text: '{"a":1}', model: 'qwen3:8b', tokensIn: 100, tokensOut: 20, costUsd: 0 });
  });
  test('openrouter: usa usage.cost quando existe', async () => { mockFetch({ choices: [{ message: { content: 'x' } }], usage: { prompt_tokens: 1000, completion_tokens: 100, cost: 0.0042 } }); expect((await or.complete(...)).costUsd).toBe(0.0042); });
  test('openrouter: sem usage.cost calcula pela tabela', async () => { mockFetch({ choices: [{ message: { content: 'x' } }], usage: { prompt_tokens: 1_000_000, completion_tokens: 1_000_000 } }); expect((await new OpenRouterProvider('/api/openrouter', 'm', 0.3, 1.0).complete(...)).costUsd).toBeCloseTo(1.3); });
  test('openrouter: 429 vira ProviderError com status', async () => { mockFetch({}, 429); await expect(or.complete(...)).rejects.toMatchObject({ status: 429 }); });
  test('ollama fora do ar: healthCheck false', async () => { vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fail'))); expect(await ollama.healthCheck()).toBe(false); });
  test('fake: decisão parseável por padrão', () => { expect(() => JSON.parse(defaultFakeResponder([{ role: 'system', content: 'x' }, { role: 'user', content: '- padeira: Mirela' }]))).not.toThrow(); });
  ```
- [ ] **Step 2:** `npx vitest run src/ai/providers.test.ts` → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** `feat(ai): provedores ollama, openrouter e falso`

---

### Task 9: Roteador, orçamento e gateway com fila

**Files:**
- Create: `src/ai/router.ts`, `src/ai/budget.ts`, `src/ai/gateway.ts`
- Test: `src/ai/router.test.ts`, `src/ai/budget.test.ts`, `src/ai/gateway.test.ts`

**Interfaces:**
- Consumes: os tipos da Task 8.
- Produces:
  ```ts
  // router.ts
  export const CLOUD_KINDS: readonly TaskKind[] = ['king_chat', 'order', 'high_risk'];
  export interface RouteState { mode: 'fake' | 'real'; localUp: boolean; cloudUp: boolean; budgetExceeded: boolean }
  export function routeTask(kind: TaskKind, s: RouteState): ProviderId | null;
  // budget.ts
  export class BudgetTracker { constructor(public capUsd: number); add(costUsd: number): void; get spentUsd(): number; get exceeded(): boolean /* spent >= cap */ }
  // gateway.ts
  export interface GatewayConfig { mode: 'fake' | 'real'; concurrency: Record<ProviderId, number>; cloudPerMinute: number; timeoutMs: number; budgetUsd: number }
  export const DEFAULT_GATEWAY: Omit<GatewayConfig, 'mode' | 'budgetUsd'> = { concurrency: { local: 1, cloud: 4, fake: 4 }, cloudPerMinute: 20, timeoutMs: 30_000 };
  export interface CallLog { id: number; kind: TaskKind; npcId?: string; provider: ProviderId | null; model: string; latencyMs: number; tokensIn: number; tokensOut: number; costUsd: number; messages: ChatMessage[]; response?: string; error?: string }
  export class AiGateway {
    constructor(providers: Partial<Record<ProviderId, LlmProvider>>, cfg: GatewayConfig, now?: () => number);
    request(req: LlmRequest): Promise<LlmResult>;
    pendingCount(p: ProviderId): number;   // na fila + em andamento
    setHealth(p: ProviderId, up: boolean): void;
    health(): { localUp: boolean; cloudUp: boolean };
    readonly budget: BudgetTracker;
    onCall: ((log: CallLog) => void) | null;
    pollHealth(): Promise<void>;          // chama healthCheck de cada provedor e atualiza setHealth
  }
  ```
- Regras de `routeTask`:
  - `mode === 'fake'` → `'fake'`.
  - Tipo de nuvem → `cloud` se `cloudUp && !budgetExceeded`; senão `local` se `localUp`; senão `null`.
  - Tipo local → `local` se `localUp`; senão `cloud` se `cloudUp && !budgetExceeded`; senão `null`.
- Regras do gateway:
  - Fila por provedor ordenada por `priority` (1 primeiro) e depois por ordem de chegada.
  - Respeita `concurrency`, e a nuvem respeita no máximo `cloudPerMinute` inícios numa janela deslizante de 60 s.
  - `dedupeKey`: um novo pedido com a mesma chave **na fila** (não em andamento) substitui o antigo, que é rejeitado com `SupersededError`.
  - Timeout com `AbortController` → `TimeoutError`.
  - `null` no roteamento → rejeita com `NoProviderError`.
  - Se o local falhar com erro de rede, ou `ProviderError` com status ≥ 500, chama `setHealth('local', false)`.
  - Toda chamada concluída ou falha gera `onCall(CallLog)` e soma o custo no `budget`.

- [ ] **Step 1: Testes que falham:**
  ```ts
  // router
  test.each([
    ['think',     { localUp: true,  cloudUp: true,  budgetExceeded: false }, 'local'],
    ['think',     { localUp: false, cloudUp: true,  budgetExceeded: false }, 'cloud'],
    ['think',     { localUp: false, cloudUp: true,  budgetExceeded: true  }, null],
    ['king_chat', { localUp: true,  cloudUp: true,  budgetExceeded: true  }, 'local'],
    ['order',     { localUp: true,  cloudUp: true,  budgetExceeded: false }, 'cloud'],
    ['order',     { localUp: false, cloudUp: false, budgetExceeded: false }, null],
  ])('%s %o → %s', (k, s, exp) => expect(routeTask(k as TaskKind, { mode: 'real', ...s })).toBe(exp));
  // budget
  test('estoura no teto', () => { const b = new BudgetTracker(0.5); b.add(0.3); expect(b.exceeded).toBe(false); b.add(0.2); expect(b.exceeded).toBe(true); });
  // gateway (FakeProvider controlável por promessas)
  test('prioridade 1 passa na frente da 3 com concorrência 1', async () => { /* enfileira p3, p3, p1 enquanto um está em andamento; ordem de início = [primeiro, p1, p3] */ });
  test('dedupeKey substitui pedido na fila', async () => { const p1 = gw.request({ ...req, dedupeKey: 'think:a' }); const p2 = gw.request({ ...req, dedupeKey: 'think:a' }); await expect(p1).rejects.toBeInstanceOf(SupersededError); await expect(p2).resolves.toBeDefined(); }); // com um bloqueador em andamento
  test('timeout', async () => { /* provider nunca resolve, timeoutMs 50 */ await expect(gw.request(req)).rejects.toBeInstanceOf(TimeoutError); });
  test('local cai → marca fora do ar e think vai para nuvem', async () => { /* local rejeita TypeError */ await expect(gw.request(think)).rejects.toThrow(); expect(gw.health().localUp).toBe(false); const r = await gw.request(think); expect(r.provider).toBe('cloud'); });
  test('rate limit da nuvem: 21º espera a janela', async () => { /* now() controlado; 21 pedidos; 20 iniciam; avança 60s; 21º inicia */ });
  test('custo soma no orçamento e onCall recebe log', async () => { /* cloud devolve costUsd 0.01 */ expect(gw.budget.spentUsd).toBeCloseTo(0.01); expect(logs[0]).toMatchObject({ provider: 'cloud', costUsd: 0.01 }); });
  ```
  O teste de rate limit precisa de `now` injetado e de um gatilho para reprocessar a fila: exponha `gw.pump()` como método público (usado também por um `setInterval` de 1 s em `main.ts`).
- [ ] **Step 2:** `npx vitest run src/ai` → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:** `npx vitest run src/ai` → PASS.
- [ ] **Step 5: Commit** `feat(ai): gateway com roteamento, fila de prioridade, limites e orçamento`

---

### Task 10: Prompt de pensamento e parser de decisão

**Files:**
- Create: `src/mind/prompt.ts`, `src/mind/parse.ts`
- Test: `src/mind/prompt.test.ts`, `src/mind/parse.test.ts`

**Interfaces:**
- Consumes: `ACTIONS`, `validateAction`, `selectRelevantMemories`, `describeRelation`, `getRelation`, `formatGameTime`, `locationAt`, `VISION_RADIUS`.
- Produces:
  ```ts
  export function buildThinkMessages(world: World, npc: Npc): ChatMessage[];
  export interface Decision { pensamento: string; intencao: string; acoes: PlannedAction[]; fala?: string; dropped: string[] }
  export function extractJson(text: string): unknown | null;   // remove cercas ```json, pega do primeiro '{' ao último '}'
  export function parseDecision(text: string, world: World, npc: Npc): { ok: true; decision: Decision } | { ok: false; error: string };
  ```
- Conteúdo do prompt:
  - **system** (pt-BR): "Você é {nome}, {cargo} do reino..." + persona + bio. Depois as regras: "Você só sabe o que está nas suas memórias e no que vê agora", "Aja de acordo com sua personalidade e seus interesses, inclusive contra o rei, se fizer sentido para você", "Responda APENAS com JSON no formato {...}", "Escolha de 1 a 3 ações do catálogo".
  - **user**, com seções nesta ordem e estes títulos: `## Agora` (hora, local, fome e energia em palavras, ouro, tarefa atual), `## Pessoas por perto`, `## Pessoas que você conhece` (linhas no formato `- {id}: {nome}, {cargo} — {describeRelation}`, até 8, ordenadas por `|afinidade|+romance+medo`, e o rei sempre incluído como `- rei: o Rei`), `## Suas memórias` (resumo + 12 relevantes, as mais antigas primeiro), `## Seu plano atual`, `## Ações possíveis` (para cada `ActionDef`: `- {tipo}({params}): {descricao}`), `## Formato`.
  - O texto da `fala` é opcional e só aparece no balão.
- Regras de `parseDecision`: Zod com `{ pensamento: string, intencao: string, acoes: array(min 1, max 3) of object com 'tipo' string + quaisquer campos, fala?: string }` e campos extras ignorados. Cada ação passa por `validateAction`. As inválidas vão para `dropped` com o erro. Com 0 ações válidas → `{ok:false}`. JSON ausente → `{ok:false, error:'JSON não encontrado'}`.

- [ ] **Step 1: Testes que falham:**
  ```ts
  test('prompt não vaza memórias de outro NPC', () => { addMemory(w, w.npcs.padeira, { ..., text: 'SEGREDO_DA_PADEIRA' }); const msgs = buildThinkMessages(w, w.npcs.aldric); expect(msgs.map(m => m.content).join('\n')).not.toContain('SEGREDO_DA_PADEIRA'); });
  test('prompt lista o rei e as ações', () => { const u = buildThinkMessages(w, w.npcs.aldric)[1].content; expect(u).toContain('- rei: o Rei'); expect(u).toContain('- conversar_com('); expect(u).toContain('## Suas memórias'); });
  test('extrai JSON de cercas e texto em volta', () => { expect(extractJson('Claro!\n```json\n{"a":1}\n```\nespero ter ajudado')).toEqual({ a: 1 }); });
  test('decisão válida com nome no alvo', () => { const r = parseDecision('{"pensamento":"p","intencao":"i","acoes":[{"tipo":"elogiar","alvo":"Mirela"}],"extra":1}', w, w.npcs.aldric); expect(r).toMatchObject({ ok: true, decision: { acoes: [{ tipo: 'elogiar', params: { alvo: 'padeira' } }], dropped: [] } }); });
  test('descarta ação inválida mas mantém as válidas', () => { const r = parseDecision('{"pensamento":"p","intencao":"i","acoes":[{"tipo":"voar"},{"tipo":"ir_a","local":"praça"}]}', w, a); expect(r.ok && r.decision.acoes).toHaveLength(1); expect(r.ok && r.decision.dropped).toHaveLength(1); });
  test('todas inválidas → erro', () => expect(parseDecision('{"pensamento":"p","intencao":"i","acoes":[{"tipo":"voar"}]}', w, a).ok).toBe(false));
  test('lixo → erro', () => expect(parseDecision('não sei', w, a)).toEqual({ ok: false, error: 'JSON não encontrado' }));
  ```
- [ ] **Step 2:** `npx vitest run src/mind` → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** `feat(mind): prompt de pensamento e parser de decisão`

---

### Task 11: Sistema de mente e log do observador

**Files:**
- Create: `src/mind/mind-system.ts`, `src/observer/log.ts`
- Test: `src/mind/mind-system.test.ts`, `src/observer/log.test.ts`

**Interfaces:**
- Consumes: `AiGateway`, `buildThinkMessages`, `parseDecision`, `formatGameTime`, `gameMinutes`.
- Produces:
  ```ts
  // observer/log.ts
  export interface ThoughtLog { id: number; timeLabel: string; npcId: NpcId; pensamento: string; intencao: string; acoes: PlannedAction[]; dropped: string[]; provider: ProviderId; model: string }
  export interface ConversationLog { id: number; timeLabel: string; aId: NpcId; bId: NpcId; objetivo: string; falas: { npcId: NpcId; texto: string }[]; resumo: string }
  export interface ObserverError { id: number; timeLabel: string; npcId?: NpcId; message: string }
  export class ObserverLog { thoughts: ThoughtLog[]; calls: CallLog[]; conversations: ConversationLog[]; errors: ObserverError[]; static readonly CAP = 500;
    addThought(t: Omit<ThoughtLog,'id'>): void; addCall(c: CallLog): void; addConversation(c: Omit<ConversationLog,'id'>): void; addError(e: Omit<ObserverError,'id'>): void;
    subscribe(fn: () => void): () => void }
  // mind/mind-system.ts
  export const THINK_MIN_MS = 30_000, THINK_MAX_MS = 60_000, IMPORTANT_THRESHOLD = 7, IMPORTANT_COOLDOWN_MS = 10_000;
  export function loadMultiplier(pendingLocal: number): number; // 1 + min(1, pendingLocal / 5)
  export class MindSystem {
    constructor(world: World, gateway: AiGateway, log: ObserverLog, rng: Rng);
    update(realDtMs: number): void;   // só acumula activeMs se !world.clock.paused
    readonly activeMs: number;
  }
  ```
- Regras:
  - **Gatilho periódico:** NPC com mente, vivo, `!thinking` e `activeMs ≥ nextThinkAtMs` → `request({kind:'think', priority:3, dedupeKey:'think:'+id, npcId:id, messages})`.
  - **Gatilho importante:** varre `world.events` desde o último índice visto. Para cada NPC com mente que seja ator, alvo ou testemunha (`witnessesOf`) de um evento com `importance ≥ 7`, se `activeMs - lastImportantTriggerMs ≥ 10 000`, faz `request({kind:'think_important', priority:2, dedupeKey:'think:'+id, ...})`. Mesmo que o NPC já esteja pensando, dispara depois que terminar.
  - **Retentativa:** se `parseDecision` der erro, tenta uma vez de novo com as mensagens + `{role:'assistant', content:<resposta>}` + `{role:'user', content:'Sua resposta foi inválida: '+erro+'. Responda apenas com o JSON no formato pedido.'}`. Se falhar de novo, `log.addError` e o NPC segue na rotina.
  - **Sucesso:** grava `currentThought`, `intention` e `plan = decision.acoes`. Se a tarefa atual tiver `fromPlan === false` e não for `comer` com fome crítica, ela é cancelada (`task = null`), e o `stepWorld` seguinte inicia o plano. Se houver `fala`, cria um bubble de 4000 sim ms. Chama `log.addThought`.
  - **Erros** `SupersededError` são ignorados em silêncio. Outros erros vão para `log.addError`.
  - **Sempre**, ao final: `thinking=false` e `nextThinkAtMs = activeMs + rng.int(THINK_MIN_MS, THINK_MAX_MS) * loadMultiplier(gateway.pendingCount('local'))`.
  - `gateway.onCall` é ligado a `log.addCall` em `main.ts` (não aqui).

- [ ] **Step 1: Testes que falham** (FakeProvider e gateway em modo `fake`, timers falsos do Vitest):
  ```ts
  test('loadMultiplier', () => { expect(loadMultiplier(0)).toBe(1); expect(loadMultiplier(5)).toBe(2); expect(loadMultiplier(50)).toBe(2); });
  test('pensa quando chega a hora e aplica o plano', async () => { npc.mind!.nextThinkAtMs = 0; ms.update(16); await flush(); expect(npc.mind!.plan[0]).toMatchObject({ tipo: 'ir_a' }); expect(log.thoughts).toHaveLength(1); });
  test('pausado não acumula nem dispara', () => { w.clock.paused = true; ms.update(120_000); expect(ms.activeMs).toBe(0); expect(calls).toBe(0); });
  test('resposta chega com o jogo pausado: plano guardado, NPC parado', async () => { /* dispara, pausa, resolve */ expect(npc.mind!.plan.length).toBeGreaterThan(0); const pos = { ...npc.pos }; stepWorld(w, advanceClock(w.clock, 1000)); expect(npc.pos).toEqual(pos); });
  test('retenta uma vez com mensagem de correção', async () => { /* fake: 1ª 'lixo', 2ª válida */ expect(lastMessages.at(-1)!.content).toMatch(/^Sua resposta foi inválida/); expect(log.thoughts).toHaveLength(1); });
  test('duas inválidas → erro no observador, sem plano', async () => { expect(log.errors).toHaveLength(1); expect(npc.mind!.plan).toEqual([]); });
  test('evento importante dispara think_important com prioridade 2', () => { emitEvent(w, { ..., importance: 8, actorId: 'padeira', targetId: 'aldric', visibility: 'publico' }); ms.update(16); expect(lastReq).toMatchObject({ kind: 'think_important', priority: 2, npcId: 'aldric' }); });
  test('intervalo usa multiplicador de carga', async () => { /* gateway.pendingCount('local') stubado = 5 */ expect(npc.mind!.nextThinkAtMs - ms.activeMs).toBeGreaterThanOrEqual(60_000); });
  test('ObserverLog respeita CAP', () => { for (let i = 0; i < 501; i++) log.addError({ timeLabel: '', message: String(i) }); expect(log.errors).toHaveLength(500); expect(log.errors[0].message).toBe('1'); });
  ```
- [ ] **Step 2:** `npx vitest run src/mind/mind-system.test.ts src/observer` → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** `feat(mind): agendamento adaptativo, gatilhos, retentativa e log do observador`

---

### Task 12: Conversas entre NPCs e resumo de memória

**Files:**
- Create: `src/mind/conversation.ts`, `src/mind/summary.ts`
- Modify: `src/mind/mind-system.ts` (chamar os dois sistemas no `update`)
- Test: `src/mind/conversation.test.ts`, `src/mind/summary.test.ts`

**Interfaces:**
- Consumes: `PendingConversation`, `emitEvent`, `adjustRelation`, `addMemory`, `selectRelevantMemories`, `needsSummary`, `pickForSummary`, `AiGateway`, `ObserverLog`.
- Produces:
  ```ts
  export const MAX_CONVERSATION_DELTA = 15;
  export function buildConversationMessages(world: World, conv: PendingConversation): ChatMessage[]; // system contém "MODO: conversa"
  export interface ConversationOutcome { falas: { quem: 'a' | 'b'; texto: string }[]; resultado: { a: SideOutcome; b: SideOutcome }; resumo: string }
  export interface SideOutcome { afinidade: number; confianca: number; memoria: string; compartilhou: string[] /* ids de memórias do próprio lado */ }
  export function parseConversation(text: string): { ok: true; outcome: ConversationOutcome } | { ok: false; error: string };
  export function applyConversation(world: World, conv: PendingConversation, o: ConversationOutcome): void;
  export class ConversationSystem { constructor(world: World, gateway: AiGateway, log: ObserverLog); update(): void }
  export function buildSummaryMessages(npc: Npc, batch: MemoryEntry[]): ChatMessage[]; // system contém "MODO: resumo"
  export class SummarySystem { constructor(world: World, gateway: AiGateway, log: ObserverLog); update(): void }
  ```
- Prompt da conversa: perfis de A e B (persona, cargo, relação de cada um com o outro), o `objetivo` de A, a `intention` de cada um e até 8 memórias relevantes de cada lado com ids (`[m12] texto`). A instrução é que cada personagem só revela o que faria sentido revelar, e que intenções secretas não aparecem nas falas a não ser que o personagem escolha contar. As falas vão de 2 a 8 linhas, em pt-BR.
- `applyConversation`:
  - Deltas limitados a ±15. `resultado.a.afinidade` é a mudança na afinidade **de A por B**, e o mesmo vale para B.
  - Cada lado recebe `memoria` como `source:'vivido'`, importância 3.
  - Para cada id em `a.compartilhou` que exista nas memórias de A, B recebe `"Ouvi de {A.name}: {texto}"` com `source:'ouvido'`, `fromNpcId:A.id` e importância `max(1, original-1)`. O mesmo vale para B→A. Ids inexistentes são ignorados.
  - Bubbles: cada fala dura 3000 sim ms, em sequência (`untilSimMs` crescente).
  - Emite o evento `{kind:'conversa', visibility:'discreto', importance:3, description:'{A} conversou com {B}'}`. Remove a pendência e libera as duas tarefas (`task=null`). Chama `log.addConversation`.
- `ConversationSystem.update`: para cada pendência ainda não enviada, faz `request({kind:'conversation', priority:3, npcId:aId})`. Se falhar, der timeout ou o parse der erro, remove a pendência, libera as tarefas e chama `log.addError`. Pendências cujo `startedAtSimMs` tenha mais de 30 s de sim também são liberadas.
- `SummarySystem.update`: para cada NPC com `needsSummary` e sem pedido em andamento, faz `request({kind:'summary', priority:3, dedupeKey:'summary:'+id})` com `pickForSummary`. A resposta tem o formato `{"resumo": string}`. No sucesso: `mind.summary = resumo` (o prompt inclui o resumo anterior e pede no máximo ~120 palavras) e remove do NPC as memórias do lote.

- [ ] **Step 1: Testes que falham:**
  ```ts
  test('aplica deltas com limite e memórias', () => { applyConversation(w, conv, outcome({ a: { afinidade: 40, confianca: -3 } })); expect(getRelation(a, b.id).afinidade).toBe(15); expect(getRelation(a, b.id).confianca).toBe(27); expect(a.memories.at(-1)?.source).toBe('vivido'); });
  test('informação compartilhada vira "Ouvi de"', () => { const m = addMemory(w, a, { timeMin: 0, text: 'Aldric esconde ouro', importance: 6, source: 'visto' }); applyConversation(w, conv, outcome({ a: { compartilhou: [m.id, 'inexistente'] } })); expect(b.memories.at(-2)).toMatchObject({ text: `Ouvi de ${a.name}: Aldric esconde ouro`, source: 'ouvido', fromNpcId: a.id, importance: 5 }); });
  test('libera tarefas, remove pendência, emite evento discreto', () => { ... expect(a.task).toBeNull(); expect(w.pendingConversations).toHaveLength(0); expect(w.events.at(-1)).toMatchObject({ kind: 'conversa', visibility: 'discreto' }); });
  test('prompt de A não contém memória de B sem id de B', () => { /* memórias de B aparecem só na seção de B */ });
  test('falha do LLM libera os dois', async () => { /* fake lança */ expect(a.task).toBeNull(); expect(log.errors).toHaveLength(1); });
  test('resumo remove o lote e preserva importantes', async () => { /* 41 memórias, 1 com importância 9 */ expect(npc.memories).toHaveLength(21); expect(npc.mind!.summary).toContain('(falso)'); });
  ```
- [ ] **Step 2:** `npx vitest run src/mind` → FAIL nos novos.
- [ ] **Step 3: Implementar** e chamar `conversation.update()` e `summary.update()` dentro de `MindSystem.update`. Construa as duas instâncias no construtor do `MindSystem`, cuja assinatura não muda.
- [ ] **Step 4:** `npm test` → todos PASS.
- [ ] **Step 5: Commit** `feat(mind): conversas entre NPCs e resumo de memória`

---

### Task 13: Cena, barra superior e loop principal

**Files:**
- Create: `src/render/world-scene.ts`, `src/ui/top-bar.ts`, `src/ui/styles.css`
- Modify: `src/main.ts`, `index.html`
- Test: `src/ui/top-bar.test.ts` (só a formatação)

**Interfaces:**
- Consumes: tudo acima.
- Produces:
  - `formatStatus(s: { time: string; paused: boolean; speed: 1|2|3; spentUsd: number; capUsd: number; localUp: boolean; cloudUp: boolean; pendingLocal: number; pendingCloud: number; mode: 'fake'|'real' }): { clock: string; cost: string; providers: string; warning: string | null }`. Formatos: `cost = 'US$0.03 / 0.50'`. `warning`: `'Ollama fora do ar — usando nuvem'` se local caiu e a nuvem está de pé; `'Sem IA disponível — NPCs só na rotina'` se ambos caíram; `'Teto de gasto atingido — só modelo local'` se o orçamento estourou; senão `null`. Em modo fake, `providers = 'IA falsa'`.
  - `class WorldScene extends Phaser.Scene`. O construtor recebe `{ world, onTick(realDtMs: number): void, onSelectNpc(id: NpcId): void }`. O `update(_, delta)` chama `onTick(Math.min(delta, 250))` e sincroniza os sprites. Locais são retângulos com cor por `LocationKind` e o nome por cima. NPCs são círculos de raio 5 px (tile = 16 px). NPCs com mente têm borda dourada e rótulo com o nome. Bubbles aparecem como texto acima do NPC. Câmera: arrastar com o botão esquerdo para mover, roda do mouse para zoom de 0.5 a 3. Clicar num NPC chama `onSelectNpc`.
  - `mountTopBar(el: HTMLElement, deps): { refresh(): void }`, com botões pausar/continuar, 1x/2x/3x e "Observador (O)".
- `main.ts`:
  - Lê `readAiConfig()` e cria `createWorld(Date.now() % 1e9)`, os provedores (só `fake` se `mode==='fake'`; senão `local` e, se `cloudModel` não estiver vazio, `cloud`), o `AiGateway` com `DEFAULT_GATEWAY`, o `ObserverLog` e o `MindSystem`.
  - Liga `gateway.onCall = c => log.addCall(c)`.
  - `onTick`: `const simDt = advanceClock(world.clock, real)`, depois `stepWorld(world, simDt)`, depois `mind.update(real)`.
  - `setInterval(() => gateway.pump(), 1000)`, e `setInterval(() => gateway.pollHealth(), 15_000)` com uma chamada imediata.
  - Atalhos de teclado: espaço = pausar, 1/2/3 = velocidade, O = observador.

- [ ] **Step 1: Teste que falha** (`top-bar.test.ts`): os quatro casos de `warning` acima, mais `cost` formatado com 2 casas.
- [ ] **Step 2:** `npx vitest run src/ui` → FAIL.
- [ ] **Step 3: Implementar** a cena, a barra e o `main.ts`.
- [ ] **Step 4:** `npm test` → PASS. `npm run build` → sem erros.
- [ ] **Step 5: Verificação manual** com `VITE_AI_MODE=fake` em `.env.local` e `npm run dev`. Abra a URL mostrada e confira que: o mapa aparece com os locais nomeados; os ~52 NPCs andam e os 12 com mente têm nome; em 1–2 min aparecem balões de conversa; pausar congela tudo; 3x acelera o relógio; o console não mostra erros.
- [ ] **Step 6: Commit** `feat: cena phaser, barra de status e loop principal`

---

### Task 14: Painel do observador

**Files:**
- Create: `src/ui/observer-panel.ts`
- Modify: `src/main.ts`, `src/ui/styles.css`
- Test: `src/ui/observer-panel.test.ts` (só a montagem dos dados)

**Interfaces:**
- Consumes: `ObserverLog`, `World`, `describeRelation`, `selectRelevantMemories`.
- Produces:
  - `npcView(world: World, log: ObserverLog, id: NpcId): { header: string; pensamento: string; intencao: string; plano: string[]; tarefa: string; memorias: string[]; relacoes: { nome: string; texto: string }[]; ultimasConversas: ConversationLog[] }`.
  - `relationMatrix(world: World): { ids: NpcId[]; nomes: string[]; afinidade: number[][] }` (só NPCs com mente).
  - `mountObserverPanel(el: HTMLElement, world: World, log: ObserverLog): { show(): void; hide(): void; toggle(): void; selectNpc(id: NpcId): void; visible: boolean }`.
- O painel fica escondido por padrão, numa lateral direita. Tem 4 abas:
  - **NPC:** a `npcView` do NPC selecionado, com uma lista de NPCs com mente para selecionar.
  - **Linha do tempo:** pensamentos e conversas intercalados, mais recentes no topo, com filtro por NPC.
  - **Relações:** tabela `relationMatrix`, com células coloridas de vermelho (−100) a verde (+100).
  - **Chamadas:** `log.calls`, com tipo, NPC, provedor, modelo, latência, tokens, custo e erro. Clicar numa chamada expande o prompt e a resposta crus.
- Re-renderiza no `log.subscribe` e, no máximo, 2 vezes por segundo. Com o painel escondido, nenhum pensamento aparece em lugar nenhum da tela (as falas nos balões continuam aparecendo, porque são públicas).

- [ ] **Step 1: Testes que falham:**
  ```ts
  test('npcView mostra pensamento e plano', () => { aldric.mind!.currentThought = 'odeio o rei'; aldric.mind!.plan = [{ tipo: 'elogiar', params: { alvo: 'padeira' } }]; const v = npcView(w, log, 'aldric'); expect(v.pensamento).toBe('odeio o rei'); expect(v.plano[0]).toContain('elogiar'); });
  test('relationMatrix é 12x12 só com NPCs de mente', () => { const m = relationMatrix(w); expect(m.ids).toHaveLength(12); expect(m.afinidade.every(r => r.length === 12)).toBe(true); });
  ```
- [ ] **Step 2:** `npx vitest run src/ui` → FAIL.
- [ ] **Step 3: Implementar.** Ligue ao `onSelectNpc` da cena e ao botão e tecla O.
- [ ] **Step 4:** `npm test` → PASS. `npm run build` → OK.
- [ ] **Step 5: Verificação manual** com a IA falsa. Confira que: com O desligado, nenhum pensamento aparece na tela; ao ligar, clicar no Aldric mostra pensamento, plano, memórias e relações; a linha do tempo cresce; a aba Chamadas mostra provedor `fake` e o prompt cru em pt-BR.
- [ ] **Step 6: Commit** `feat(ui): painel do observador`

---

### Task 15: Ligar a IA de verdade (Ollama e OpenRouter)

**Files:**
- Modify: `.env.local` (não versionado), e `README.md` (criar) com o passo a passo de configuração.

- [ ] **Step 1 (ação do autor):** instalar o Ollama (ollama.com/download, Windows), rodar `ollama pull qwen3:8b` e conferir com `ollama list` que o modelo aparece.
- [ ] **Step 2:** verificar em openrouter.ai/models um modelo barato com suporte a `response_format` JSON e escolher o `VITE_CLOUD_MODEL`. Criar `.env.local` com `VITE_AI_MODE=real`, a chave e o modelo. Neste plano, a nuvem só é usada se o Ollama cair, porque ainda não existem tarefas de nuvem.
- [ ] **Step 3:** `npm run dev`, abrir o jogo e o observador. Esperado: a aba Chamadas mostra `local / qwen3:8b`, com latência de 3 a 10 s, e a barra mostra o local de pé. Depois de uns 5 minutos de jogo: pelo menos 10 pensamentos e pelo menos 2 conversas registrados; a taxa de erro de validação (aba Chamadas) fica abaixo de 20%. Se passar disso, ajuste o texto do prompt (Task 10) e registre a mudança no commit.
- [ ] **Step 4:** fechar o Ollama com o jogo rodando. Esperado: em até 15 s a barra mostra `'Ollama fora do ar — usando nuvem'` e as chamadas passam a aparecer como `cloud`. Religar o Ollama e conferir que, no próximo `pollHealth`, o local volta a ser usado.
- [ ] **Step 5:** escrever o `README.md` com instalação, `.env.local`, modo falso vs. real e atalhos de teclado.
- [ ] **Step 6: Commit** `docs: configuração da IA real e readme`
