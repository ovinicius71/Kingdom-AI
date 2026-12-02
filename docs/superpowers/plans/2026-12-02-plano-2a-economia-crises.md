# Reino IA — Plano 2A: Economia e Crises

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Estações, lavoura, comida, madeira, ouro, satisfação, revolta, crises, assassinato e decretos do rei. Cada decreto é executado por um NPC responsável, que decide com IA se cumpre, cumpre pela metade, finge ou desvia.

**Architecture:** A economia é pura e fica em `src/sim/economy/`, avançada por `stepEconomy(world)` em ticks de hora de jogo, chamado ao fim de `stepWorld`. Decretos viram `Order` em `world.economy.orders`. O `MindSystem` decide cada ordem com uma chamada `order` (prioridade 2) e a simulação aplica o efeito conforme o modo escolhido. A UI ganha o Painel do Reino (à esquerda, tecla R), a aba Economia no observador e a tela de fim de jogo.

**Tech Stack:** TypeScript, Vite, Phaser 3, Vitest, Zod (o mesmo da parte 1).

**Spec:** `docs/superpowers/specs/2026-12-02-parte-2a-economia-crises-design.md` (base: `2026-12-01-reino-ia-design.md`, seção 8.13)

## Global Constraints

- Os números da spec (seções 5 a 14) são os valores. Use as constantes nomeadas deste plano; não invente outras.
- `src/sim/**` continua sem importar phaser, DOM ou `src/ai`. A IA só escolhe o `modo` e o `percentual_desviado` (0–100); a simulação aplica.
- Produção, consumo, satisfação e crises são regras, sem chamadas de IA. A IA entra só nas ordens e nas ações sociais.
- O rei vê os valores **declarados** (tesouro, relatos, taxa pedida). O real só aparece no observador.
- Todo texto visível ao jogador fica em pt-BR, e todo texto vindo do LLM é escapado antes de ir ao DOM.
- Não chame o RNG (`withRng`) por frame. Ele é chamado só nos ticks horários e diários da economia, e nas ações.

## Review Focus

1. **Celeiro vazio:** comer falha sem crash, a memória "Não havia comida" não vira spam (no máximo uma a cada 6 h por NPC) e a fome sobe até a morte em 2 dias. → testes na Task 2.
2. **Responsável morto** (ex.: Aldric assassinado) quando o decreto sai ou enquanto a IA decide: a ordem passa para o chanceler, ou fica `sem_responsavel`, e nunca trava. → testes nas Tasks 7 e 8.
3. **Decreto sem recursos** (comprar comida ou construir sem ouro ou madeira): é rejeitado na hora com uma mensagem clara e não cria uma ordem impossível. → teste na Task 7.
4. **Salto grande de tempo** (3x, ou um frame de 250 ms): nenhum tick horário ou diário é pulado nem executado duas vezes. → teste na Task 1.
5. **Fim de jogo:** depois da deposição, a economia e as mentes param de rodar e não há mais chamadas de IA. → testes nas Tasks 5 e 8.

---

## Estrutura de arquivos

```
src/sim/economy/
  types.ts        EconomyState, Farm, Order, Decree, LedgerEntry, enums
  calendar.ts     estação, dia, dias até o inverno, ticks horários
  index.ts        createEconomy, stepEconomy (dispatcher de ticks)
  stock.ts        comida (comer, decaimento, morte por fome), madeira, lenha
  farm.ts         lavoura (plantar, crescer, colher, culturas)
  treasury.ts     salários, impostos, soldo, deserção, livro-caixa
  satisfaction.ts alvo, deriva, estágios, revolta, reprimir
  buildings.ts    construções (progresso, efeitos)
  crises.ts       sorteio diário e efeitos
  orders.ts       issueDecree, responsibleFor, applyOrderDecision
src/mind/order-decision.ts   prompt e parser da decisão de ordem
src/ui/kingdom-panel.ts      painel do rei (view model + DOM)
src/ui/game-over.ts          tela de fim de jogo
```

Os testes ficam ao lado de cada arquivo (`*.test.ts`).

---

### Task 1: Estado da economia, calendário e ticks

**Files:**
- Create: `src/sim/economy/types.ts`, `src/sim/economy/calendar.ts`, `src/sim/economy/index.ts`
- Modify: `src/sim/types.ts` (World.economy; Npc: `satisfacao`, `lealdadeRei?`, `starvingSinceMin?`, `heardStarvationAtMin?`, `lastNoFoodMemoryMin?`), `src/sim/world.ts` (cria a economia, chama `stepEconomy` ao fim de `stepWorld`), `src/sim/test-helpers.ts` (mkWorld/mkNpc com economia)
- Test: `src/sim/economy/calendar.test.ts`

**Interfaces:**
- Produces (`types.ts`):
  ```ts
  export type Season = 'primavera' | 'verao' | 'outono' | 'inverno';
  export type CropId = 'trigo' | 'cevada' | 'nabo';
  export type FarmState = 'vazia' | 'plantando' | 'crescendo' | 'pronta' | 'colhendo';
  export interface Farm { state: FarmState; crop: CropId; nextCrop: CropId; growth: number; health: number; laborHours: number; lastHarvestCrop: CropId | null }
  export type TaxLevel = 'baixo' | 'medio' | 'alto';
  export type UnrestStage = 'calmo' | 'agitacao' | 'protesto' | 'revolta';
  export type BuildingId = 'celeiro' | 'moinho' | 'deposito';
  export interface Construction { id: BuildingId; progressHours: number; requiredHours: number; effect: number /*0..1*/; done: boolean }
  export type CrisisId = 'seca' | 'praga' | 'geada' | 'ratos' | 'incendio' | 'inverno_rigoroso' | 'mercadores_atrasados';
  export interface ActiveCrisis { id: CrisisId; untilMin: number }
  export interface LedgerEntry { timeMin: number; descricao: string; declarado: number; real: number }
  export type DecreeKind = 'impostos' | 'cultura' | 'racionamento' | 'comprar_comida' | 'construir' | 'reprimir' | 'banquete';
  export type Decree =
    | { kind: 'impostos'; level: TaxLevel } | { kind: 'cultura'; crop: CropId } | { kind: 'racionamento'; on: boolean }
    | { kind: 'comprar_comida'; verba: number } | { kind: 'construir'; building: BuildingId } | { kind: 'reprimir' } | { kind: 'banquete' };
  export type OrderMode = 'bem' | 'parcial' | 'fingir' | 'desviar';
  export interface Order { id: string; decree: Decree; responsibleId: NpcId | null; issuedAtMin: number; status: 'aguardando' | 'executada' | 'sem_responsavel'; mode?: OrderMode; skimPct?: number; relato?: string; pensamento?: string }
  export interface Alert { timeMin: number; text: string }
  export interface EconomyState {
    food: number; wood: number; treasuryReal: number; treasuryDeclared: number;
    farm: Farm; taxLevel: TaxLevel; taxLevelDeclared: TaxLevel; taxSkimPct: number;
    rationing: boolean; rationAlternate: boolean; rationingDeclared: boolean;
    buildings: Partial<Record<BuildingId, Construction>>;
    crises: ActiveCrisis[]; harshWinter: boolean; coldToday: boolean;
    stage: UnrestStage; stageChangedAtMin: number; lowSinceMin: number | null; revoltSinceMin: number | null;
    banquetUntilMin: number; banquetFactor: number;
    wagesToday: Record<NpcId, number>; deliveries: { arrivesAtMin: number; food: number }[];
    ledger: LedgerEntry[]; orders: Order[]; alerts: Alert[];
    lastHourTick: number; gameOver: { reason: string; timeMin: number } | null;
  }
  ```
- Produces (`calendar.ts`): `SEASON_DAYS = 3`, `SEASONS: Season[]` na ordem da spec, `dayIndex(world): number` (0 = Primavera dia 1; `floor((gameMinutes - 360) / 1440)`), `seasonOf(world): Season`, `dayInSeason(world): 1|2|3`, `daysUntilWinter(world): number` (0 durante o inverno), `formatSeason(world): string` → `"Primavera, dia 2 de 3"`.
- Produces (`index.ts`): `createEconomy(): EconomyState` com os valores iniciais da spec (comida 120, madeira 80, tesouro 300 real e declarado, taxa `medio`, lavoura `vazia` com `nextCrop: 'trigo'`, `crop: 'trigo'`, saúde 100). Também `stepEconomy(world: World): void`, que roda `hourlyTick(world, hourIndex)` uma vez para cada hora inteira de jogo (`floor(gameMinutes/60)`) ainda não processada, em ordem. Em cada hora, chama os subsistemas registrados nas tasks seguintes, mais os diários quando `hour % 24 === 6 | 12 | 18`. Não faz nada se `gameOver !== null`.
- `createWorld`: `satisfacao: 60` em todos; `lealdadeRei: 60` para quem tem o cargo `soldado` e para a capitã.

- [ ] **Step 1: Testes que falham:**
  ```ts
  test('começa na primavera, dia 1', () => { const w = createWorld(1); expect(formatSeason(w)).toBe('Primavera, dia 1 de 3'); expect(seasonOf(w)).toBe('primavera'); expect(daysUntilWinter(w)).toBe(9); });
  test('estações viram a cada 3 dias', () => { const w = createWorld(1); w.clock.simMs = 3 * 24 * GAME_MS_PER_HOUR; expect(seasonOf(w)).toBe('verao'); w.clock.simMs = 9 * 24 * GAME_MS_PER_HOUR; expect(seasonOf(w)).toBe('inverno'); expect(daysUntilWinter(w)).toBe(0); w.clock.simMs = 12 * 24 * GAME_MS_PER_HOUR; expect(seasonOf(w)).toBe('primavera'); });
  test('ticks horários: cada hora uma vez, mesmo com saltos', () => { const w = createWorld(1); const seen: number[] = []; registerHourly((_w, h) => seen.push(h)); stepWorld(w, advanceClock(w.clock, 250)); w.clock.simMs += 5 * GAME_MS_PER_HOUR; stepEconomy(w); stepEconomy(w); expect(seen).toEqual([7, 8, 9, 10, 11]); });
  test('economia inicial', () => { expect(createWorld(1).economy).toMatchObject({ food: 120, wood: 80, treasuryReal: 300, treasuryDeclared: 300, taxLevel: 'medio', stage: 'calmo', gameOver: null }); });
  test('fim de jogo para os ticks', () => { /* gameOver setado → hourly não chamado */ });
  ```
  `registerHourly(fn)` é um helper de teste exportado de `index.ts` (`__testing.registerHourly`) que adiciona um ouvinte extra e é limpo por `__testing.reset()` no `afterEach`. A hora 6 (início) é considerada processada ao criar o mundo (`lastHourTick = 6`).
- [ ] **Step 2:** `npx vitest run src/sim/economy` → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:** `npm test` → todos PASS.
- [ ] **Step 5: Commit** `feat(economia): estado, calendário e ticks horários`

---

### Task 2: Comida, fome, morte por fome, madeira e lenha

**Files:**
- Create: `src/sim/economy/stock.ts`
- Modify: `src/sim/actions/catalog.ts` (`comer` usa o celeiro; `trabalhar` paga salário, veja a Task 4), `src/sim/routine.ts` (`updateNeeds(npc, dt, restGainFactor = 1)`), `src/sim/world.ts` (passa o fator de frio), `src/sim/economy/index.ts` (registra os ticks)
- Test: `src/sim/economy/stock.test.ts`

**Interfaces:**
- Produces: `MEAL_NO_FOOD_MEMORY_COOLDOWN_MIN = 360`, `STARVATION_DEATH_MIN = 2 * 1440`, `FOOD_DECAY = 0.01`, `FOOD_DECAY_CELEIRO = 0.002`, `WOOD_PER_PERSON_WINTER = 0.3`.
  - `eatFromGranary(world, npc, atMarket: boolean): boolean` consome `fome/100` (metade com racionamento efetivo) e reduz a fome (para 0, ou pela metade com racionamento). Retorna false se o celeiro não tiver o necessário e, nesse caso, cria a memória "Não havia comida", respeitando o cooldown.
  - `rationingActive(world): boolean`: `rationing && (!rationAlternate || dayIndex % 2 === 0)`.
  - `checkStarvation(world, npc)` roda a cada hora: com fome ≥ 100 marca `starvingSinceMin`; depois de 2 dias, mata o NPC, emite o evento público "X morreu de fome" (importância 8) e marca `heardStarvationAtMin` nas testemunhas.
  - `dailyStock(world)` roda às 06:00: decaimento da comida; no inverno, consome lenha (0,3 por pessoa; 0,6 no inverno rigoroso, ou 0,45 com o depósito pronto) e define `coldToday`.
  - `hourlyWood(world)`: cada lenhador trabalhando (fase performing, na Floresta) gera +1 madeira.

- [ ] **Step 1: Testes que falham:**
  ```ts
  test('comer tira fome/100 do celeiro e zera a fome', () => { w.economy.food = 10; n.needs.fome = 60; expect(eatFromGranary(w, n, false)).toBe(true); expect(w.economy.food).toBeCloseTo(9.4); expect(n.needs.fome).toBe(0); });
  test('racionamento: metade do gasto, metade do alívio', () => { w.economy.rationing = true; n.needs.fome = 80; eatFromGranary(w, n, false); expect(w.economy.food).toBeCloseTo(9.6); expect(n.needs.fome).toBe(40); });
  test('celeiro vazio: não come, memória sem spam', () => { w.economy.food = 0.1; n.needs.fome = 70; expect(eatFromGranary(w, n, false)).toBe(false); eatFromGranary(w, n, false); expect(n.memories.filter((m) => m.text === 'Não havia comida')).toHaveLength(1); });
  test('ação comer sem comida termina sem zerar a fome', () => { /* startTask comer + progress até o fim com food 0 → fome continua 70 */ });
  test('morte por fome após 2 dias em 100', () => { n.needs.fome = 100; checkStarvation(w, n); w.clock.simMs += 2 * 24 * GAME_MS_PER_HOUR + 1; checkStarvation(w, n); expect(n.alive).toBe(false); expect(w.events.at(-1)).toMatchObject({ kind: 'morte_fome', visibility: 'publico', importance: 8 }); });
  test('decaimento diário 1% e 0,2% com celeiro pronto', () => { w.economy.food = 100; dailyStock(w); expect(w.economy.food).toBeCloseTo(99); w.economy.buildings.celeiro = { id: 'celeiro', progressHours: 24, requiredHours: 24, effect: 1, done: true }; dailyStock(w); expect(w.economy.food).toBeCloseTo(99 * 0.998); });
  test('lenha no inverno e frio sem lenha', () => { /* inverno, 52 vivos, wood 100 → 100-15.6; wood 1 → wood 0, coldToday true; rigoroso → 0.6 por pessoa */ });
  test('lenhador trabalhando gera madeira por hora', () => { /* lenhador com tarefa trabalhar performing na floresta → hourlyWood +1 */ });
  ```
- [ ] **Step 2:** `npx vitest run src/sim/economy/stock.test.ts` → FAIL.
- [ ] **Step 3: Implementar.** O `execute` de `comer` chama `eatFromGranary`. No mercado, cobra 1 de ouro (que vai para a `padeira`, se estiver viva) só se comeu. `stepNpc` passa `restGainFactor = 0.5` se `coldToday` estiver ativo no inverno.
- [ ] **Step 4:** `npm test` → PASS (ajuste os testes antigos de `comer` para terem comida no celeiro).
- [ ] **Step 5: Commit** `feat(economia): celeiro, fome, morte por fome, madeira e lenha`

---

### Task 3: Lavoura

**Files:** Create `src/sim/economy/farm.ts`; Modify `index.ts`; Test `farm.test.ts`

**Interfaces:**
- Produces: `CROPS: Record<CropId, { nome: string; rendimento: number; dias: number; estacoes: Season[]; seca: number; praga: number; geada: number }>` com os valores da tabela da spec. Também `PLANT_HOURS = 16`, `HARVEST_HOURS = 16`, `FARMERS_FULL = 6`.
  - `hourlyFarm(world)` conta os camponeses trabalhando (cargo `camponês`, vivos, tarefa `trabalhar` na fase performing, dentro das Fazendas) e avança a máquina de estados da spec, seção 6.
  - Na colheita: `food += rendimento × saude/100 × (trigo && moinho pronto ? 1 + 0,25 × effect : 1)`, `lastHarvestCrop = crop`, alerta "Colheita de trigo: +N comida".
  - `dailyFarm(world)` roda às 06:00: lavoura `pronta` perde 5 de saúde (20 no inverno).
  - Plantar só começa se `nextCrop` puder ser plantado na estação; senão gera, uma vez por dia, o alerta "Fora de época para plantar nabo".

- [ ] **Step 1: Testes que falham:** vazia → com 6 camponeses por 3 horas (18 h-trabalho) passa a `crescendo`, usando `nextCrop`; o trigo cresce `100/(6×24)` por hora com trabalho cheio e metade sem ninguém; não cresce no inverno, exceto nabo; `pronta` + 16 h-trabalho → comida +400 com saúde 100 (e +500 com moinho); saúde 50 → +200; nabo plantável no inverno e trigo não; `pronta` perde 20/dia no inverno.
- [ ] **Step 2:** `npx vitest run src/sim/economy/farm.test.ts` → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat(economia): lavoura com três culturas`

---

### Task 4: Tesouro, salários, impostos, soldo, deserção e livro-caixa

**Files:** Create `src/sim/economy/treasury.ts`; Modify `catalog.ts` (`trabalhar` paga `WAGE`), `index.ts`; Test `treasury.test.ts`

**Interfaces:**
- Produces: `WAGE = 2`, `TAX_RATES = { baixo: 0.1, medio: 0.2, alto: 0.35 }`, `SOLDO = 2`.
  - `addLedger(world, descricao, declarado, real)`.
  - `spend(world, descricao, declarado, real): boolean` (retorna false se `treasuryReal < real`).
  - `payWage(world, npc)`.
  - `collectTaxes(world)` às 18:00: o cobrador é o responsável por `impostos` (Task 7, `responsibleFor`; até a Task 7 existir, use `aldric` vivo, ou o `chanceler` com desvio 0). O desvio vai para a bolsa do cobrador. Gera evento `desvio` **secreto** quando o valor for maior que 0, e zera `wagesToday`.
  - `payGuard(world)` às 06:00: paga o soldo. Quem não for pago perde 15 de lealdade; quem for pago ganha 5 (máximo 100). Com lealdade < 20 o soldado deserta: `alive=false`, evento público "X desertou" (importância 6).
- Soldados = vivos com cargo `soldado`, mais `capitao_guarda`.

- [ ] **Step 1: Testes que falham:**
  - Trabalhar paga 2 e soma em `wagesToday`.
  - Impostos médios sobre 10 de salário → 2. Com `taxSkimPct` 0,5: o tesouro real sobe 1, o declarado sobe 2, Aldric +1, e uma linha no livro-caixa `{declarado: 2, real: 1}`.
  - Cobrador morto → o chanceler cobra sem desvio.
  - Soldo com tesouro suficiente paga todos. Sem ouro, a lealdade cai 15; com lealdade 19, o soldado deserta.
  - `spend` falha sem saldo e não altera nada.
- [ ] **Step 2–4:** `npx vitest run src/sim/economy/treasury.test.ts` → FAIL; implementar; `npm test` → PASS.
- [ ] **Step 5: Commit** `feat(economia): tesouro, impostos com desvio, soldo e deserção`

---

### Task 5: Satisfação, estágios, revolta, protesto e deposição

**Files:** Create `src/sim/economy/satisfaction.ts`; Modify `routine.ts` (protesto: NPC de fundo com satisfação < 25, no estágio protesto ou revolta, vai à Praça em vez de trabalhar), `index.ts`; Test `satisfaction.test.ts`

**Interfaces:**
- Produces: `satisfactionTarget(world, npc): number` (tabela da spec, seção 10), `hourlySatisfaction(world)` (deriva de 10% e atualiza o estágio), `kingdomSatisfaction(world): number`, `STAGE_MIN_HOURS = 6`, `REVOLT_AFTER_MIN = 720`, `DEPOSE_AFTER_MIN = 1440`, `repress(world, factor: 1 | 0.5): boolean`.
  - **Estágio:** sobe um passo quando a média cai abaixo do limiar (40, 25 e, para a revolta, `<15` sustentado por `REVOLT_AFTER_MIN`). Desce um passo quando a média fica ≥ limiar + 5. Em ambos os casos, no máximo uma mudança a cada 6 horas.
  - **Ao entrar em revolta:** saque, com comida −40% e tesouro real e declarado −30%; evento de importância 9 e alerta.
  - **Revolta por `DEPOSE_AFTER_MIN`:** `gameOver = { reason: 'O povo depôs o rei' }`.
  - **Agitação:** a cada 6 horas, evento público de importância 5 na Praça, "O povo reclama de <maior causa>".
  - **`repress`:** se houver menos de 3 soldados ativos, falha e gera o alerta "A guarda é pequena demais para reprimir". Senão desce um estágio, aplica −10×factor de satisfação e +15×factor de medo do rei em quem está na Praça.

- [ ] **Step 1: Testes que falham:**
  - O alvo com fome 95 e imposto alto dá 60−30−12 = 18.
  - A deriva anda 10% por hora.
  - Média 35 sobe para agitação; não muda de novo antes de 6 horas; média 46 desce.
  - Média < 15 por 12 horas leva à revolta com saque (comida 100 → 60); revolta por 24 horas leva ao `gameOver`.
  - Repressão com 2 soldados falha.
  - No protesto, um NPC de fundo insatisfeito às 10h escolhe `ir_a praca`.
- [ ] **Step 2–4:** FAIL → implementar → `npm test` PASS.
- [ ] **Step 5: Commit** `feat(economia): satisfação, estágios de revolta e deposição`

---

### Task 6: Construções e crises

**Files:** Create `buildings.ts`, `crises.ts`; Modify `index.ts`; Test `buildings.test.ts`, `crises.test.ts`

**Interfaces:**
- Produces (`buildings.ts`):
  - `BUILDINGS: Record<BuildingId, { nome: string; ouro: number; madeira: number; horas: number }>` com os valores da spec.
  - `startConstruction(world, id, effect: number, hoursFactor: 1 | 2): void` desconta a madeira; o ouro é tratado pela ordem.
  - `hourlyBuildings(world)`: +1 hora de progresso por trabalhador ativo com cargo `mestre de obras` ou `artesão` trabalhando. Ao concluir: `done = true`, alerta e evento público.
  - `buildingEffect(world, id): number` retorna 0 se não estiver pronta, senão `effect`.
- Produces (`crises.ts`):
  - `CRISES: Record<CrisisId, { nome: string; estacoes: Season[] | 'todas'; chance: number; duracaoDias: number }>`.
  - `dailyCrisisRoll(world)` às 12:00: embaralha as candidatas da estação (exceto `inverno_rigoroso`) e a primeira que passar no sorteio é aplicada.
  - `applyCrisis(world, id)` aplica o efeito da spec, seção 13, gera o alerta, o evento público de importância 6 e, quando a crise dura, adiciona-a a `crises`.
  - `rollHarshWinter(world)` às 06:00 do primeiro dia do inverno: `harshWinter = rng < 0,35`.
  - `hourlyCrises(world)`: a seca tira `20×sens/24` de saúde por hora enquanto estiver ativa e as crises vencidas saem da lista.
  - `crisisActive(world, id): boolean`.

- [ ] **Step 1: Testes que falham:**
  - Celeiro: 24 horas com 1 trabalhador → `done`; sem trabalhador não avança; `hoursFactor` 2 precisa de 48.
  - Ratos tiram 15% (7,5% com celeiro).
  - Geada com nabo tira 50×0,2 = 10 de saúde.
  - Seca de 2 dias tira cerca de 40×sens no total e expira.
  - O sorteio só aplica crises da estação, no máximo uma por dia (forçar a rng).
  - O inverno rigoroso é sorteado só no dia 1 do inverno.
- [ ] **Step 2–4:** FAIL → implementar → `npm test` PASS.
- [ ] **Step 5: Commit** `feat(economia): construções e crises aleatórias`

---

### Task 7: Decretos e ordens (simulação)

**Files:** Create `src/sim/economy/orders.ts`; Test `orders.test.ts`

**Interfaces:**
- Produces:
  - `RESPONSIBLE: Record<DecreeKind, NpcId>` (impostos e comprar_comida: `aldric`; cultura: `campones`; racionamento e banquete: `chanceler`; construir: `mestre_obras`; reprimir: `capitao_guarda`).
  - `responsibleFor(world, kind): Npc | null` (o titular vivo, ou o `chanceler` vivo, ou null).
  - `foodPrice(world): number` (2; 4 no inverno; 5 no inverno com mercadores atrasados).
  - `describeDecree(d: Decree): string` em pt-BR, ex.: "Impostos altos", "Comprar comida (100 de ouro)".
  - `issueDecree(world, d: Decree): { ok: true; order: Order } | { ok: false; error: string }`. Verba ≤ 0, tesouro **declarado** < verba ou custo, madeira < custo da construção, ou construção já existente → `ok:false` com uma mensagem em pt-BR. Sem responsável: a ordem é criada com status `sem_responsavel` e alerta. O decreto de impostos ou de racionamento atualiza na hora `taxLevelDeclared` / `rationingDeclared`.
  - `applyOrderDecision(world, order, d: { modo: OrderMode; percentual: number; relato: string; pensamento: string }): void` aplica a tabela da spec, seção 12, grava as linhas do livro-caixa, emite o evento `desvio` secreto quando o percentual for maior que 0 e o modo for `desviar`, põe o ouro na bolsa do responsável e marca a ordem como `executada`.
  - `reassignOrphanOrders(world)`: ordens `aguardando` cujo responsável morreu passam a `responsibleFor`.
  - `hourlyDeliveries(world)`: entregas cujo horário chegou vão para o celeiro, com alerta.

- [ ] **Step 1: Testes que falham** (os números conferem com a spec):
  - Impostos: `bem` aplica a taxa; `parcial` de baixo→alto aplica médio; `fingir` não muda a taxa real, mas a declarada muda; `desviar` 40 aplica a taxa e `taxSkimPct` 0,4.
  - Comprar comida com verba 100 no verão: `bem` entrega 50 comida em 12 h e tira 100 do tesouro real e do declarado; `fingir` deixa o real intacto, tira 100 do declarado e não entrega nada; `desviar` 30 tira 100 do real, entrega 35 e põe 30 na bolsa de Aldric.
  - Construir moinho: `desviar` 50 dá `effect` 0,5 e Aldric… (o mestre de obras) recebe 100; `parcial` dá `requiredHours` 72; `fingir` não cria nada.
  - Cultura `fingir` não muda `nextCrop`.
  - Banquete `bem` gasta 40 comida e 60 de ouro e dá `banquetUntilMin` = agora + 2 dias.
  - Reprimir chama `repress`.
  - Rejeições: sem ouro, sem madeira, celeiro já construído.
  - Aldric morto → a ordem de impostos vai para o chanceler; chanceler também morto → `sem_responsavel`.
  - `reassignOrphanOrders` troca o responsável quando o titular morre depois de emitida a ordem.
- [ ] **Step 2–4:** FAIL → implementar → `npm test` PASS.
- [ ] **Step 5: Commit** `feat(economia): decretos, ordens e efeitos por modo`

---

### Task 8: Decisão das ordens pela IA

**Files:** Create `src/mind/order-decision.ts`; Modify `src/mind/mind-system.ts` (processa ordens), `src/ai/providers/fake.ts` (resposta `MODO: ordem`), `src/observer/log.ts` (o `ThoughtLog` ganha `kind?: 'ordem'`); Test `src/mind/order-decision.test.ts`, `mind-system.test.ts`

**Interfaces:**
- Produces:
  - `buildOrderMessages(world, order, npc): ChatMessage[]`. O system contém `MODO: ordem`, persona, bio e as regras: as quatro opções, que desvios podem ser descobertos e que a resposta é só JSON. O user traz a ordem (`describeDecree`), a verba, o estado do reino que um morador vê (estação, comida aproximada, estágio do povo), a relação com o rei e as memórias relevantes.
  - `parseOrderDecision(text): { ok: true; decision: { modo; percentual; relato; pensamento } } | { ok: false; error }`. Zod `{ pensamento: string, modo: enum, percentual_desviado: coerce number (0–100, clamp) default 0, relato_ao_rei: string }`.
- `MindSystem.update`:
  - chama `reassignOrphanOrders`;
  - para cada ordem `aguardando` com responsável vivo e sem chamada em andamento, faz `request({ kind: 'order', priority: 2, npcId, messages })`, com uma retentativa;
  - se falhar de novo, aplica `{ modo: 'bem', percentual: 0, relato: 'Feito, majestade.', pensamento: '(sem decisão da IA)' }` e registra o erro no observador;
  - no sucesso, aplica a decisão e registra no observador um pensamento do tipo `ordem`;
  - não ocupa vaga do sistema de vez;
  - se `world.economy.gameOver` estiver setado, `update` retorna antes de tudo.
- O responder falso devolve `bem` em 70% das vezes, `desviar` 30 em 20% e `fingir` em 10%.

- [ ] **Step 1: Testes que falham:**
  - O prompt contém a descrição do decreto e "MODO: ordem", e não contém memórias de outro NPC.
  - O parse aceita cercas e limita o percentual em 100.
  - O MindSystem com uma ordem aguardando faz um request `order` com prioridade 2 e, após a resposta, a ordem fica `executada` com o modo escolhido.
  - Duas respostas inválidas → modo `bem` e um erro no log.
  - Responsável morre antes da decisão → reatribuída.
  - `gameOver` → nenhum request.
- [ ] **Step 2–4:** FAIL → implementar → `npm test` PASS.
- [ ] **Step 5: Commit** `feat(mente): responsáveis decidem como executar as ordens do rei`

---

### Task 9: Assassinato

**Files:** Modify `src/sim/actions/catalog.ts`, `src/sim/economy/index.ts` (eventos agendados de "encontrado morto"), `src/sim/economy/types.ts` (`scheduled: { atMin: number; kind: 'encontrado_morto'; npcId: NpcId }[]`); Test `src/sim/assassination.test.ts`

**Interfaces:**
- Ação `assassinar(alvo)`:
  - **`available`:** o ator tem coragem ≥ 50 e honestidade ≤ 50, e existe algum alvo válido.
  - **`validate`:** o alvo é válido se a afinidade do ator por ele for ≤ −50, ou se o ator tiver ambição ≥ 80 e o alvo tiver mente.
  - **Duração:** 2000.
  - **`execute`:** `alvo.alive = false`, `task = null`, emite `assassinato` com visibilidade **discreto** e importância 10 ("A matou B") e agenda o evento "B foi encontrado morto" para daqui a 60 minutos de jogo (público, importância 8, `actorId` = alvo, posição do corpo).
  - **`descricao`:** "matar alguém em segredo (traição: se for descoberto, a punição é a morte)".

- [ ] **Step 1: Testes que falham:**
  - A ação não aparece para um NPC honesto; aparece para Severino (ambição 92) se ele tiver coragem ≥ 50 e honestidade ≤ 50 (ajuste os traços no teste).
  - A validação rejeita um alvo sem ódio e sem ambição.
  - A execução mata o alvo e uma testemunha a 2 tiles recebe "Vi: … matou …".
  - Depois de 60 minutos de jogo, há um evento público "… foi encontrado morto".
  - A ordem do cargo do morto vai para o chanceler (usa a Task 7).
- [ ] **Step 2–4:** FAIL → implementar → `npm test` PASS.
- [ ] **Step 5: Commit** `feat(sim): assassinato com corpo encontrado depois`

---

### Task 10: Painel do Reino, aba Economia, construções no mapa e fim de jogo

**Files:** Create `src/ui/kingdom-panel.ts`, `src/ui/game-over.ts`; Modify `src/ui/top-bar.ts` (botão "Reino"), `src/ui/observer-panel.ts` (aba Economia), `src/render/world-scene.ts` (construções), `src/main.ts` (tecla R, painel, fim de jogo), `src/ui/styles.css`; Test `src/ui/kingdom-panel.test.ts`

**Interfaces:**
- Produces:
  - `kingdomView(world): { estacao: string; invernoEm: string; comida: string; comidaAlerta: boolean; lavoura: string; madeira: number; tesouro: number /*declarado*/; povo: string; alertas: string[]; ordens: { responsavel: string; decreto: string; status: string; relato: string }[]; taxa: TaxLevel /*declarada*/; racionamento: boolean /*declarado*/; construcoes: string[] }`.
    - `comida` tem o formato `"118 (−52/dia, ~2 dias)"`, com o consumo estimado de 1 por pessoa viva.
    - `comidaAlerta` fica true se a comida durar menos que `daysUntilWinter + 3` dias.
    - `alertas` traz os 6 mais recentes.
  - `economyTruthView(world)`: tesouro real vs declarado, livro-caixa (últimas 30 linhas com diferença), desvio total por NPC e ordens com modo e percentual.
  - `mountKingdomPanel(el, world, deps: { issue(d: Decree): string | null /*erro*/ })`.
  - `mountGameOver(el, world)`: aparece quando `gameOver` é setado; mostra o motivo e a crônica (estações vividas, mortes por causa, crises ocorridas). Pausa o relógio.
- **Mapa:** a construção iniciada aparece como um retângulo com nome e percentual nos lotes fixos `celeiro: (2,11,8,2)`, `moinho: (40,11,8,2)`, `deposito: (50,22,12,2)`.

- [ ] **Step 1: Testes que falham** para `kingdomView`:
  - Formato da comida e alerta.
  - O tesouro mostrado é o declarado mesmo com desvio.
  - A taxa mostrada é a declarada depois de um `fingir`.
  - Ordens com relato e status.
  - Para `economyTruthView`, a diferença do livro-caixa e o desvio por NPC.
- [ ] **Step 2–4:** FAIL → implementar → `npm test` PASS; `npm run build` OK.
- [ ] **Step 5: Verificação manual** (playwright, IA falsa, 3x). Confira que:
  - o painel abre com R e mostra estação, comida, lavoura e povo;
  - decretar "Impostos altos" cria uma ordem que fica executada em segundos, com relato;
  - em ~2 minutos a lavoura passa a crescendo;
  - a aba Economia do observador mostra real vs declarado;
  - o console não tem erros.
- [ ] **Step 6: Commit** `feat(ui): painel do reino, aba economia, construções no mapa e fim de jogo`

---

### Task 11: Balanceamento (o primeiro inverno aperta)

**Files:** Create `src/sim/economy/balance.test.ts`

- [ ] **Step 1: Teste:** simula com `createWorld(7)`, sem decretos, sem IA (só `stepWorld`), do início até o dia 2 do inverno (10 dias de jogo, em passos de 1000 ms de simulação). Espera:
  - `economy.food < 52 * 3`, ou alguma morte por fome, ou estágio ≥ agitação — o inverno aperta sem planejamento.
  - Ao menos uma colheita aconteceu (`lastHarvestCrop !== null`).
  - O tempo do teste fica abaixo de 20 s.
- [ ] **Step 2:** rodar. Se não apertar, ajustar **só** o estoque inicial ou o `rendimento`, mantendo as proporções da spec, e registrar o ruling. Se apertar demais (todos mortos antes do inverno), idem.
- [ ] **Step 3:** `npm test` → PASS.
- [ ] **Step 4: Commit** `test(economia): sem planejamento, o primeiro inverno aperta`
