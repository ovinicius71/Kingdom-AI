# Parte 3A: Golpe, regicídio e guarda do rei — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O rei vira um alvo no mapa. Ele sai do castelo quando mandado, com a escolta, e os súditos podem conspirar, contratar, envenenar, atacar e dar golpe. A defesa vem da guarda em turnos, do guarda-costas e das ordens à capitã.

**Architecture:**
- **Simulação:** tudo o que é novo fica em `src/sim/regicide/`, sem chamar IA:
  - `king.ts`: o rei e o movimento dele;
  - `guard.ts`: escala, turnos e defesa;
  - `plots.ts`: conspirações e contratos;
  - `unrest.ts`: sementes, raiva do povo e surto;
  - `presence.ts`: efeitos da presença do rei.
- **Ações das mentes:** entram no catálogo de `src/sim/actions/catalog.ts`.
- **IA:** as respostas vêm por campos novos nos formatos que já existem (conversa e decisão de ordem). A IA decide a intenção, e a simulação resolve o resultado.

**Tech Stack:** TypeScript strict, Vitest, Zod 4, Phaser 3 (render), HTML/CSS (painéis).

**Spec:** `docs/superpowers/specs/2026-12-03-parte-3a-golpe-e-guarda-design.md`

## Global Constraints

- Todo texto visível em pt-BR, no tom que o jogo já usa.
- A IA nunca altera números. Chances, mortes, prisões e ouro são da simulação (anti-objetivo 4).
- O rei vê só o relatado, e o observador mostra a verdade (escala relatada × real, conspirações, contratos).
- Constantes: `ESCOLTA_RAIO = 3`, `RECRUTA_OURO = 15`, `VENENO_CHANCE = 0.35`, `SURTO_CHANCE = 0.03` por hora, `SEED_COOLDOWN_MIN = 2 * 1440`, `PRESENCA_TRABALHO = 1.25`.
- Fórmula de bloqueio: `p = 0,15 + 0,6 × lealdade / 100`, metade se descansando, 0 se cúmplice.
- Sem IA nos testes: usar a IA falsa (`fake.ts`). Nunca gastar créditos. A conferência no jogo usa `VITE_AI_MODE=fake` na porta 5181.
- Tudo serializável (`createWorld` continua determinístico pela seed).
- Trabalhar num branch `parte-3a`. No fim, fast-forward na `main` e push. Conferir segredos antes do push (repo público).

## Review Focus

1. **Rei morto ou deposto com gente a caminho dele.** Tarefas `escoltar`, `atacar_rei` e as do golpe terminam sem erro, e as ações somem do catálogo. Teste na Task 3.
2. **Guarda escalado que é preso, exilado, morto ou deserta.** Deixa de estar de serviço e não defende. O painel continua mostrando o turno relatado. Teste na Task 2.
3. **Ordem de ir a um local com o jogo pausado ou depois do fim.** Pausado, a ordem é aceita e o rei anda quando o jogo voltar. Depois do fim, é recusada com mensagem. Teste na Task 1.
4. **Guarda-costas demitido, morto ou preso.** A casa e o trabalho voltam aos de antes, e ele não fica preso na sala do trono. Teste na Task 4.
5. **Ordem da capitã com `escolhidos` inválidos, repetidos ou de gente sem farda.** A simulação ignora os inválidos e completa pela lealdade, sem erro. Teste na Task 5.

---

### Task 1: O rei no mundo e o movimento dele

**Files:**
- Create: `src/sim/regicide/king.ts`, `src/sim/regicide/king.test.ts`
- Modify: `src/sim/types.ts` (World ganha `king`), `src/sim/world.ts` (cria e anda o rei em `stepWorld`)

**Interfaces:**
- Produces:
  - `interface KingState { alive: boolean; pos: Vec2; destino: LocationId; deposedBy?: NpcId; killedBy?: NpcId; poisonAttempts: NpcId[] }` em `types.ts`, e `World.king: KingState`.
  - `THRONE_POS(world): Vec2`: o centro do trono, no tile do trono da planta CASTLE em `sala_do_trono`. Se não der para achar o tile, o centro do retângulo.
  - `orderKingTo(world, localId: LocationId): RoyalResult`
  - `stepKing(world, dtMs): void`
  - `kingArrived(world): boolean`
  - `kingLocationId(world): LocationId | null`: o local do rei, só depois de chegar; null enquanto anda ou se estiver morto.
  - `kingInCastle(world): boolean`

- [ ] **Step 1: Testes em `king.test.ts`**
  - `createWorld(1).king`: vivo, dentro de `sala_do_trono`, `destino = 'sala_do_trono'`, `kingLocationId = 'sala_do_trono'`.
  - `orderKingTo(w, 'praca')`: ok. Depois de `stepWorld(w, 1000)`, o rei andou 1,5 tile (`toBeCloseTo`) e `kingLocationId` dá null. Depois de 60 s de jogo simulado, `kingLocationId` dá `'praca'`.
  - `orderKingTo(w, 'lua')`: `{ ok: false }`.
  - Com `w.economy.gameOver` setado: `orderKingTo` dá ok false, com o erro "O reinado acabou." (Review Focus 3).
  - Com `w.clock.paused = true`: `orderKingTo` dá ok, `destino` muda e a posição não muda até o relógio andar (Review Focus 3).
  - Rei morto (`alive = false`): `stepKing` não move.
  - `createWorld(5)` continua determinístico (o teste que já existe cobre).

- [ ] **Step 2: Rodar `npx vitest run src/sim/regicide/king.test.ts` → FAIL (módulo não existe)**

- [ ] **Step 3: Implementar.**
  - O rei anda com `stepToward` até um ponto dentro do destino. Usar a `entry` do local; para `sala_do_trono`, usar `THRONE_POS`.
  - `stepWorld` chama `stepKing` a cada sub-passo.
  - `orderKingTo` não emite evento (a chegada emite, na Task 9).

- [ ] **Step 4: Rodar o teste → PASS; `npx vitest run` inteiro → PASS; `npx tsc --noEmit` → sem erros**

- [ ] **Step 5: Commit** `feat(sim): o rei no mapa e a ordem de ir a um local`

### Task 2: Escala da guarda, turnos e a ação escoltar

**Files:**
- Create: `src/sim/regicide/guard.ts`, `src/sim/regicide/guard.test.ts`
- Modify:
  - `src/sim/economy/types.ts` e `src/sim/economy/index.ts`: `escala`, `escalaRelatada`, com escala inicial;
  - `src/sim/actions/catalog.ts`: ação `escoltar`, e `descansar` passa a respeitar `params.local`;
  - `src/sim/actions/execute.ts`: destino `{ kind: 'rei' }`;
  - `src/sim/routine.ts`;
  - `src/sim/royal.ts`: poder `setShift`.

**Interfaces:**
- Consumes: Task 1 (`world.king`, `kingLocationId`).
- Produces:
  - `type Turno = 'dia' | 'noite'`; `EconomyState.escala` e `EconomyState.escalaRelatada`, ambos `Record<NpcId, Turno>`.
  - `isGuard(npc): boolean`: soldado ou `capitao_guarda`.
  - `onDuty(world, npc): boolean`:
    - true se está livre, vivo, o rei está vivo, e o turno bate com a hora (`dia` = 6 ≤ h < 18; `noite` = o resto);
    - ou se é o guarda-costas acordado (Task 4 completa isso).
  - `setShift(world, npcId, turno: Turno | null): RoyalResult` em `royal.ts`. Só vale para `isGuard`. Muda `escala` e `escalaRelatada` para essa pessoa (null apaga das duas).
  - `Destination` ganha `{ kind: 'rei' }`.
  - `ActionDef.followsKing?: boolean`: em `performing`, se a distância até o rei passa de `ESCOLTA_RAIO`, volta a `moving`.
  - `ESCOLTA_RAIO = 3` exportado de `guard.ts`.

- [ ] **Step 1: Testes em `guard.test.ts`**
  - Escala inicial: os 2 soldados em ordem de id, o primeiro `'dia'` e o segundo `'noite'`. A capitã fica fora da escala. `escalaRelatada` é igual à `escala`.
  - Às 10h, o soldado do dia está `onDuty`, e `chooseRoutineTask` dá `{ tipo: 'escoltar', params: {} }`. O da noite, às 10h, não está de serviço e descansa no quartel (`descansar`, local `quartel`). Às 23h, o contrário.
  - Escolta segue o rei: com o rei mandado à praça e o soldado do dia escoltando, depois de 120 s de jogo simulado a distância soldado–rei fica ≤ `ESCOLTA_RAIO`.
  - `setShift(w, 'capitao_guarda', 'noite')`: ok, e a capitã está `onDuty` às 23h. `setShift(w, 'padeira', 'dia')`: ok false.
  - Guarda escalado preso (`imprison`), exilado ou com `alive = false`: `onDuty` false, e `escalaRelatada` continua com ele (Review Focus 2).
  - Com fome 70 e de serviço, `chooseRoutineTask` continua `escoltar`. Com fome ≥ 90, o `stepNpc` ainda manda comer, como hoje.

- [ ] **Step 2: Rodar `npx vitest run src/sim/regicide/guard.test.ts` → FAIL**

- [ ] **Step 3: Implementar.**
  - `escoltar`: `routine: true`; `durationMs = GAME_MS_PER_HOUR / 4`; `destination: () => ({ kind: 'rei' })`; `followsKing: true`; `extendWhile: onDuty`.
  - Em `progressTask`, o destino `rei` atualiza `task.target = king.pos` a cada passo e chega a `INTERACT_DIST`.
  - Na rotina, `onDuty` vem antes do café e do trabalho. O plebeu de turno `noite` fora do serviço dorme das 6h às 14h no quartel.
  - `descansar` usa `params.local ?? a.home` (preso continua na prisão).

- [ ] **Step 4: Rodar o teste → PASS; suíte inteira → PASS; tsc → ok**

- [ ] **Step 5: Commit** `feat(sim): guarda em turnos escolta o rei; o rei mexe na escala`

### Task 3: Defesa, ataque ao rei e o fim do reinado

**Files:**
- Create: `src/sim/regicide/attack.ts`, `src/sim/regicide/attack.test.ts`
- Modify:
  - `src/sim/types.ts`: `World.conspiracies: Conspiracy[]` e `World.contracts: Contract[]`, vazios por enquanto;
  - `src/sim/actions/catalog.ts`: ação `atacar_rei`;
  - `src/sim/world.ts`.

**Interfaces:**
- Consumes: Tasks 1–2 (`onDuty`, `ESCOLTA_RAIO`, `world.king`).
- Produces:
  - `interface Conspiracy { id: string; liderId: NpcId; membros: NpcId[]; criadaMin: number }`
  - `interface Contract { id: string; contratanteId: NpcId; contratadoId: NpcId; valor: number; pago: number; criadoMin: number; veneno: boolean }`
  - `isAccomplice(world, npcId): boolean`: membro de alguma conspiração ou contratado.
  - `hasRegicideMotive(world, npc): boolean`, pela regra de 8.2:
    - afinidade com o rei ≤ −30; **ou**
    - ambição ≥ 80 e afinidade com o rei < 0; **ou**
    - `isAccomplice`.
  - `defendersOf(world): Npc[]`: guardas (`isGuard`) e o guarda-costas, vivos e livres, a ≤ `ESCOLTA_RAIO` do rei.
  - `blockChance(world, d: Npc): number`: a fórmula das Global Constraints. O guarda-costas usa `(afinidade + 100) / 2`.
  - `resolveAttack(world, attacker: Npc, roll = () => withRng(world, r => r.next())): 'morto' | 'preso' | 'agressor_morto'`
  - `killKing(world, byId: NpcId, how: string): void`: `king.alive = false`, `killedBy`, `gameOver = { reason: \`O rei foi ${how} por ${nome}\` }`, evento público de importância 10, `kind: 'regicidio'`.
  - `heirOf(world): string`: o nome do irmão do rei se estiver vivo e livre; senão a filha; senão "ninguém".

- [ ] **Step 1: Testes em `attack.test.ts`**
  - Sem defensores perto (rei na praça, guardas longe): `resolveAttack` dá `'morto'`, `w.king.alive === false`, e `gameOver.reason` contém "assassinado" e o nome do agressor.
  - Com 1 defensor `lealdadeRei = 100` (p = 0,75) e roll fixo `() => 0.5`: barra. Com roll `() => 0.8`: não barra.
  - Barrado com roll seguinte `< 0.7`: agressor `status = 'preso'` e proclamação (`proclaim`; todas as mentes ficam sabendo) `tentativa_regicidio`: "<nome> tentou matar o rei e foi preso". Com roll ≥ 0.7: agressor morto e proclamação "<nome> tentou matar o rei e morreu na luta".
  - Defensor descansando (tarefa `descansar` em `performing`): `blockChance` cai à metade. Defensor cúmplice (membro de conspiração): 0.
  - `atacar_rei` não aparece no catálogo (`buildThinkMessages`) para quem tem afinidade com o rei 0 e ambição 50. Aparece com afinidade −35.
  - Review Focus 1: com o rei morto, tarefas `atacar_rei` e `escoltar` terminam (`task === null` depois de um passo), `atacar_rei` some do catálogo, e `chooseRoutineTask` não devolve `escoltar`.

- [ ] **Step 2: Rodar `npx vitest run src/sim/regicide/attack.test.ts` → FAIL**

- [ ] **Step 3: Implementar.**
  - `atacar_rei`: `params: []`; `destination: { kind: 'rei' }`; `durationMs: 2000`; `available` = `king.alive && hasRegicideMotive`; `execute: resolveAttack`.
  - Cada defensor rola na ordem de `defendersOf`, e o primeiro que barra encerra.
  - Na ação, `progressTask` com destino `rei` e o rei morto encerra a tarefa (`npc.task = null`).

- [ ] **Step 4: Rodar o teste → PASS; suíte inteira → PASS; tsc → ok**

- [ ] **Step 5: Commit** `feat(sim): atacar o rei, defesa da escolta e fim do reinado`

### Task 4: Guarda-costas (cargo)

**Files:**
- Modify:
  - `src/sim/economy/types.ts`: `Cargo` ganha `'guarda_costas'`;
  - `src/sim/economy/orders.ts`: `CARGO_NAMES.guarda_costas = 'guarda-costas do rei'`;
  - `src/sim/economy/index.ts`: cargo inicial null;
  - `src/sim/royal.ts`: nomear e demitir mudam casa e trabalho;
  - `src/sim/types.ts`: `Npc.prevHome?` e `Npc.prevWorkplace?`;
  - `src/sim/regicide/guard.ts`: `onDuty` do guarda-costas;
  - `src/mind/prompt.ts`: linha do dever.
- Test: `src/sim/regicide/bodyguard.test.ts`

**Interfaces:**
- Consumes: Tasks 2–3 (`onDuty`, `defendersOf`).
- Produces:
  - `bodyguardOf(world): Npc | null`
  - `onDuty` true para o guarda-costas, menos à noite, quando a rotina dele é `descansar` com `local` = `kingLocationId ?? 'sala_do_trono'`.

- [ ] **Step 1: Testes em `bodyguard.test.ts`**
  - `appoint(w, 'ferreiro', 'guarda_costas')`: `home` e `workplace` passam a `'sala_do_trono'`, e os anteriores ficam guardados. Às 10h, `chooseRoutineTask` dá `escoltar`. Às 23h, dá `descansar` com local `sala_do_trono`. Com o rei na praça, às 23h, dá `descansar` com local `'praca'`.
  - Nomear um plebeu sem mente (ex.: o primeiro soldado) dá mente a ele (`promoteToMind` já existente).
  - Review Focus 4: `dismiss(w, 'guarda_costas')` restaura `home` e `workplace`. Ser preso, exilado ou executado (que tiram os cargos) também restaura quando ele sai do cargo. Nomear outro guarda-costas restaura o anterior.
  - Pelo prompt (`buildThinkMessages`), o guarda-costas vê a linha "Seu dever: ficar ao lado do rei e protegê-lo".
  - `defendersOf` inclui o guarda-costas quando ele está a ≤ 3 tiles.

- [ ] **Step 2: Rodar `npx vitest run src/sim/regicide/bodyguard.test.ts` → FAIL**

- [ ] **Step 3: Implementar.** Restaurar casa e trabalho em `setCargo` quando `guarda_costas` muda de dono, para cobrir nomear, demitir e `removeFromCargos` num ponto só.

- [ ] **Step 4: Rodar o teste → PASS; suíte → PASS; tsc → ok** (o `cargoOptions` do painel pega o cargo novo sozinho)

- [ ] **Step 5: Commit** `feat(sim): guarda-costas como cargo, com mente e rotina ao lado do rei`

### Task 5: Ordens da guarda à capitã

**Files:**
- Modify:
  - `src/sim/economy/types.ts`: `DecreeKind` ganha `organizar_guarda`, `recrutar` e `escolher_guarda_costas`:
    - `{ kind: 'organizar_guarda'; dia: number; noite: number }`
    - `{ kind: 'recrutar'; quantidade: number }`
    - `{ kind: 'escolher_guarda_costas' }`
  - `src/sim/economy/orders.ts`: `DECREE_CARGO` para `capitao`, `describeDecree`, `pendingCosts` (recrutar = 15 × q), `applyOrderDecision`;
  - `src/mind/order-decision.ts`: candidatos no prompt; campos `escolhidos` e `escolhido`;
  - `src/mind/king-chat.ts`: tipos novos no `OrderSchema`, `toDecree` e no texto do formato;
  - `src/ai/providers/fake.ts`.
- Test: `src/sim/regicide/guard-orders.test.ts`

**Interfaces:**
- Consumes: Tasks 2 e 4 (`escala`, `setShift` interno, `appoint`).
- Produces:
  - `ParsedOrderDecision` ganha `escolhidos: string[]` e `escolhido: string | null`. Ambos opcionais no JSON, com default `[]` e `null`.
  - `applyOrderDecision(world, order, dec)` aceita esses campos.
  - Constante `RECRUTA_OURO = 15` em `orders.ts`.

- [ ] **Step 1: Testes em `guard-orders.test.ts`**
  - `organizar_guarda {dia: 2, noite: 1}`, modo bem, `escolhidos` com 3 ids de soldados válidos: `escala` tem esses 3 nos turnos, na ordem (os primeiros `dia` vão para o dia), e `escalaRelatada` é igual.
  - O mesmo com modo `fingir`: `escala` não muda, e `escalaRelatada` vira o pedido. Os ids vêm de `escolhidos`, ou, se faltarem, dos soldados de maior lealdade.
  - Modo `parcial`: metade de cada turno, com `Math.floor`.
  - Review Focus 5: `escolhidos` com id inexistente, repetido ou de quem não é guarda é ignorado, e os que faltam vêm dos guardas livres de maior lealdade.
  - `recrutar {quantidade: 2}`, modo bem: 2 plebeus sem mente, livres, que não são servo, coroinha nem carcereiro, viram `role 'soldado'`, `lealdadeRei 50`, `home`/`workplace` `quartel`. O tesouro cai 30. Com `desviar` 50%: 1 recruta, e o responsável embolsa 15.
  - `escolher_guarda_costas`, modo bem, `escolhido` = id válido: vira o guarda-costas (via `appoint`). Com `escolhido` inválido: nada muda, e a ordem fica com `mode 'fingir'`.
  - `parseKingChat` com `ordem: {tipo:'recrutar', quantidade: 2}` dá o decreto `{kind:'recrutar', quantidade: 2}`. Com `{tipo:'organizar_guarda', dia: 1, noite: 1}` também.
  - `buildOrderMessages` para `organizar_guarda` lista os guardas como `- id: nome (lealdade ao rei N)`. Para `escolher_guarda_costas`, lista as pessoas com mente, livres, como `- id: nome, profissão`.

- [ ] **Step 2: Rodar `npx vitest run src/sim/regicide/guard-orders.test.ts` → FAIL**

- [ ] **Step 3: Implementar.**
  - O formato JSON do prompt de ordem ganha `"escolhidos": ["ids"]` só para `organizar_guarda` e `"escolhido": "id"` só para `escolher_guarda_costas`.
  - A IA falsa, em `MODO: ordem`, devolve `escolhidos`/`escolhido` com os primeiros ids listados.
  - Os decretos novos de mesmo tipo seguem `SUPERSEDES` para `organizar_guarda`.

- [ ] **Step 4: Rodar o teste → PASS; suíte → PASS; tsc → ok**

- [ ] **Step 5: Commit** `feat(sim): ordens da guarda à capitã (organizar, recrutar, escolher guarda-costas)`

### Task 6: Conspirações e contratos pela conversa

**Files:**
- Create: `src/sim/regicide/plots.ts`, `src/sim/regicide/plots.test.ts`
- Modify:
  - `src/sim/types.ts`: `PendingConversation.proposta?: { tipo: 'conspiracao' | 'contrato'; valor?: number }`;
  - `src/sim/actions/catalog.ts`: `conspirar_com` e `contratar_assassino`, que reaproveitam a abertura de conversa de `conversar_com`;
  - `src/mind/conversation.ts`: prompt e campo `resposta_b`;
  - `src/sim/economy/types.ts` e `src/sim/economy/index.ts`: `ScheduledEvent.kind` ganha `'ataque_contratado' | 'veneno_contratado'`;
  - `src/ai/providers/fake.ts`.

**Interfaces:**
- Consumes: Task 3 (`Conspiracy`, `Contract`, `isAccomplice`, `hasRegicideMotive`).
- Produces:
  - `joinConspiracy(world, liderId, membroId): Conspiracy`: cria uma conspiração se o líder ainda não tiver.
  - `conspiracyOf(world, npcId): Conspiracy | null`
  - `makeContract(world, contratanteId, contratadoId, valor): Contract | null`: paga metade na hora; null se o contratante não tiver a metade.
  - `contractOf(world, contratadoId): Contract | null`
  - `ConversationOutcome.resposta_b?: 'aceitou' | 'recusou' | 'fingiu_aceitar'`
  - `applyProposal(world, conv, resposta)`, chamado de dentro de `applyConversation`.

- [ ] **Step 1: Testes em `plots.test.ts`**
  - `applyConversation` com `proposta conspiracao` e `resposta_b 'aceitou'`: B vira membro da conspiração de A, A vira líder, e há um evento `secreto` `conspiracao` de importância 7.
  - Com `'recusou'`: ninguém entra. Evento `secreto` `proposta_traicao` de importância 8 com `actorId` A e `targetId` B. B ganha a memória "<A> me chamou para derrubar o rei".
  - Com `'fingiu_aceitar'`: ninguém entra na conspiração, e B ganha a mesma memória de recusa.
  - `proposta contrato valor 20` aceita: o contratante perde 10, o contratado ganha 10, existe o contrato e `isAccomplice(contratado)` é true. Com o contratante só com 5 de ouro: sem contrato, e a conversa segue normal.
  - Contratado sem mente, que não é servo: agenda `ataque_contratado` para as próximas 23h. Quando a hora chega, ele recebe a tarefa `atacar_rei`. Se for servo do castelo, agenda `veneno_contratado` para as próximas 12h. Aqui só se testa o agendamento; quem trata o vencimento é a Task 7, que cria `envenenar_rei`.
  - `conspirar_com` e `contratar_assassino` só aparecem no catálogo para quem tem `hasRegicideMotive`. `contratar_assassino` exige o parâmetro `valor` (gold) e bolsa suficiente.
  - O prompt da conversa com proposta contém "Objetivo secreto de A:" com o texto da proposta e pede `"resposta_b"` no formato.

- [ ] **Step 2: Rodar `npx vitest run src/sim/regicide/plots.test.ts` → FAIL**

- [ ] **Step 3: Implementar.**
  - Os objetivos fixos são:
    - conspiração: "chamar <B> para se juntar a você e derrubar o rei";
    - contrato: "pagar <valor> de ouro para <B> matar o rei".
  - A IA falsa, em conversa com proposta, devolve `resposta_b` sorteado: 50% recusou, 30% aceitou, 20% fingiu.

- [ ] **Step 4: Rodar o teste → PASS; suíte → PASS; tsc → ok**

- [ ] **Step 5: Commit** `feat(sim): conspirar e contratar assassino pela conversa (a IA de B decide)`

### Task 7: Veneno e golpe

**Files:**
- Create: `src/sim/regicide/coup.ts`, `src/sim/regicide/coup.test.ts`
- Modify: `src/sim/actions/catalog.ts` (`envenenar_rei` e `tentar_golpe`)

**Interfaces:**
- Consumes: Tasks 3 e 6 (`killKing`, `defendersOf`, `blockChance`, `conspiracyOf`).
- Produces:
  - `tryPoison(world, actor, roll?): boolean`: chance `VENENO_CHANCE`, só com `kingInCastle`.
    - Sucesso: `killKing(world, id, 'envenenado')`.
    - Falha: proclamação (`proclaim`) `tentativa_veneno` de importância 9, "Tentaram envenenar o rei", sem culpado. O agressor ganha a memória "Tentei envenenar o rei e falhei" e entra em `world.king.poisonAttempts`.
  - `coupStrength(world, c: Conspiracy): number` e `coupDefense(world, c: Conspiracy): number`, pela regra 8.3 do spec.
  - `tryCoup(world, leader): 'deposto' | 'fracassou'`

- [ ] **Step 1: Testes em `coup.test.ts`**
  - `envenenar_rei` disponível para o servo do castelo com motivo e para o guarda-costas com contrato. Indisponível para quem mora fora e não trabalha no castelo, e com o rei fora do castelo.
  - `tryPoison` com roll 0.2 mata (`gameOver.reason` contém "envenenado"). Com 0.5 falha, e há o evento `tentativa_veneno` sem o nome do agressor na descrição.
  - Agendamento `veneno_contratado` (Task 6) vencido com o rei no castelo: o servo recebe a tarefa `envenenar_rei`. Com o rei fora: reagenda para +1 dia.
  - Golpe com 2 soldados membros (força 2) contra o rei com 1 defensor leal `p = 0,51` mais 1 guarda leal fora (0,5), com a capitã fora da conspiração (+1): defesa 2,01, então fracassa. O líder e os membros a ≤ `VISION_RADIUS` do rei ficam presos, e há a proclamação `tentativa_golpe` de importância 10, "<líder> tentou tomar o trono", sem nomear os outros membros.
  - Golpe com 3 soldados membros, a capitã membro e o nobre ambicioso líder: força 4,5 contra defesa ≤ 1, então `'deposto'`, `king.deposedBy = líder`, e `gameOver.reason` = "<líder> tomou o trono".
  - `tentar_golpe` só aparece para o líder de uma conspiração com membros e a ≤ `ESCOLTA_RAIO` do rei. Para não-líder, não aparece.

- [ ] **Step 2: Rodar `npx vitest run src/sim/regicide/coup.test.ts` → FAIL**

- [ ] **Step 3: Implementar** (ver Interfaces).

- [ ] **Step 4: Rodar o teste → PASS; suíte → PASS; tsc → ok**

- [ ] **Step 5: Commit** `feat(sim): envenenar o rei e tentar o golpe`

### Task 8: Sementes, raiva do povo e surto

**Files:**
- Create: `src/sim/regicide/unrest.ts`, `src/sim/regicide/unrest.test.ts`
- Modify:
  - `src/sim/economy/index.ts`: `hourlyRegicide` no `runHour`;
  - `src/sim/types.ts`: `Npc.lastSeedMin?`, `Npc.releasedAtMin?`, `Npc.lostCargoMin?`;
  - `src/sim/royal.ts`: marcar `releasedAtMin` em `release` e `lostCargoMin` em `loseCargo`;
  - `EconomyState.lastSurtoMin`.

**Interfaces:**
- Consumes: Tasks 1 e 3 (`kingLocationId`, `atacar_rei`). O multiplicador de presença no surto é lido de `kingLocationId` aqui mesmo.
- Produces:
  - `hourlyRegicide(world, roll?: () => number): void`, que roda `seedIdeas`, `driftCommonersAnger` e `rollOutburst`.
  - `seedIdeas(world): void`: evento `secreto` `kind 'semente'`, com `actorId` a própria mente, importância 7 e a descrição "<nome> pensa que o reino estaria melhor sem este rei".
  - `driftCommonersAnger(world)`: afinidade com o rei de cada plebeu sem mente anda 5% para `(satisfação − 50) × 1,2`.
  - `rollOutburst(world, roll)`

- [ ] **Step 1: Testes em `unrest.test.ts`**
  - Semente:
    - mente com afinidade com o rei −45 e satisfação 20 ganha o evento `semente` uma vez;
    - na hora seguinte, não ganha de novo (cooldown de 2 dias);
    - depois de 2 dias, ganha de novo;
    - com afinidade −30, nunca ganha;
    - com afinidade −45, satisfação 60 e ambição 50, sem outro motivo, não ganha;
    - com `lostCargoMin` recente, ganha;
    - se um amigo (afinidade ≥ 40) foi preso há menos de 2 dias (evento `prisao` com `targetId`), ganha.
  - Raiva do povo: plebeu com satisfação 0 e afinidade com o rei 0, depois de 1 hora, fica com −3. Com satisfação 50, a afinidade não muda.
  - Surto:
    - plebeu livre com satisfação 5, afinidade −50 e fome 95, roll 0.01: recebe a tarefa `atacar_rei`, e `lastSurtoMin` é marcado;
    - um segundo candidato na mesma hora não recebe (um por dia);
    - com roll 0.05 sem o rei por perto, nada acontece;
    - com o rei no mesmo local e o estágio em `protesto`, a chance vira 15%, e o roll 0.05 dispara;
    - o surto dispara também às 2h da manhã.

- [ ] **Step 2: Rodar `npx vitest run src/sim/regicide/unrest.test.ts` → FAIL**

- [ ] **Step 3: Implementar.** "Viu alguém próximo morrer de fome" = `heardStarvationAtMin` nos últimos 2 dias. "Solto há menos de 2 dias" = `releasedAtMin`.

- [ ] **Step 4: Rodar o teste → PASS; suíte → PASS; tsc → ok**

- [ ] **Step 5: Commit** `feat(sim): sementes de ideia, raiva do povo e surto de desespero`

### Task 9: Presença do rei

**Files:**
- Create: `src/sim/regicide/presence.ts`, `src/sim/regicide/presence.test.ts`
- Modify:
  - `src/sim/economy/stock.ts`: `workingAt` multiplica por 1,25 no local do rei;
  - `src/sim/audiences.ts`: audiência sem fila quando o rei está no mesmo local;
  - `src/sim/regicide/king.ts`: evento de chegada;
  - `src/sim/economy/index.ts`: `hourlyPresence`.

**Interfaces:**
- Consumes: Task 1 (`kingLocationId`, `kingArrived`).
- Produces:
  - `hourlyPresence(world): void`
  - `kingVisitEvent`: emitido por `stepKing` ao chegar a um local que não é a sala do trono, `kind 'visita_rei'`, público, importância 6, "O rei veio à <local>".
  - `workingAt` passa a devolver número fracionário. Conferir quem usa (farm, buildings) e manter as comparações.

- [ ] **Step 1: Testes em `presence.test.ts`**
  - Com 2 camponeses trabalhando nas fazendas e o rei lá: `workingAt(w, 'camponês', 'fazendas')` = 2,5. Sem o rei: 2.
  - Estágio calmo, com o rei na praça e um plebeu na praça: depois de `hourlyPresence`, satisfação +3 e afinidade com o rei +2. Em protesto: satisfação +1 e afinidade sem mudança.
  - Ao chegar à praça, há o evento `visita_rei` público, e quem está na praça vê.
  - Com 3 audiências pendentes e o rei no mesmo local que a mente: `canRequestAudience` é true. Em outro local: false.

- [ ] **Step 2: Rodar `npx vitest run src/sim/regicide/presence.test.ts` → FAIL**

- [ ] **Step 3: Implementar** (ver Interfaces).

- [ ] **Step 4: Rodar o teste → PASS; suíte (farm e balance incluídos) → PASS; tsc → ok**

- [ ] **Step 5: Commit** `feat(sim): a presença do rei anima o trabalho e o povo do local`

### Task 10: Sinais e crônica

**Files:**
- Modify:
  - `src/sim/economy/orders.ts`: `investigationFacts`;
  - `src/ui/game-over.ts`: `chronicle`;
  - `src/sim/economy/satisfaction.ts`: deposição com líder;
  - `src/mind/prompt.ts`: linhas de cumplicidade.
- Test: `src/sim/regicide/signals.test.ts`

**Interfaces:**
- Consumes: Tasks 3, 6 e 7.
- Produces:
  - `chronicle(world)` ganha:
    - `tentativas: { quando: string; texto: string }[]`, a partir dos eventos `tentativa_regicidio`, `tentativa_veneno`, `tentativa_golpe` e `regicidio`;
    - `herdeiro: string`.

- [ ] **Step 1: Testes em `signals.test.ts`**
  - `investigationFacts`:
    - membro de conspiração dá "Conspira contra o rei com <nomes dos outros membros>";
    - contratante dá "Contratou <nome> para matar o rei";
    - contratado dá "Foi contratado por <nome> para matar o rei";
    - quem está em `king.poisonAttempts` dá "Tentou envenenar o rei".
  - Prompt (`buildThinkMessages`):
    - membro vê "Você conspira contra o rei com: <nomes>";
    - contratado vê "Você aceitou <valor> de ouro de <nome> para matar o rei (já recebeu <pago>)".
  - Deposição pelo povo com o líder dos camponeses vivo e livre: `gameOver.reason` = "O povo, liderado por <nome>, depôs o rei". Sem líder: o texto atual.
  - `chronicle` depois de 1 tentativa barrada e 1 regicídio: `tentativas.length === 2`, e `herdeiro` é o nome do irmão do rei.

- [ ] **Step 2: Rodar `npx vitest run src/sim/regicide/signals.test.ts` → FAIL**

- [ ] **Step 3: Implementar.** A tela de fim mostra "Tentativas contra o rei" (lista) e "Herdeiro: <nome>".

- [ ] **Step 4: Rodar o teste → PASS; suíte → PASS; tsc → ok**

- [ ] **Step 5: Commit** `feat: sinais do golpe (investigação, prompt) e crônica das tentativas`

### Task 11: Interface (painel do rei, observador, rei no mapa)

**Files:**
- Modify:
  - `src/ui/kingdom-panel.ts`: ir a local, turno, decretos novos, escala relatada;
  - `src/ui/observer-panel.ts`: seção "Contra o rei";
  - `src/art/tiles.ts`: sprite `king`, 8×8 com coroa amarela `y`;
  - `src/render/world-scene.ts`: desenha o rei;
  - `src/ui/styles.css`.
- Test: `src/ui/kingdom-panel.test.ts` e `src/ui/observer-panel.test.ts` (que já existem, se houver; senão, criar)

**Interfaces:**
- Consumes: todas as anteriores.
- Produces:
  - `KingdomDeps` ganha `goTo(localId): string | null` e `setShift(npcId, turno | null): string | null`.
  - `kingView(world)`: `{ onde: string; destino: string; escala: { nome: string; turno: string }[] }`, a partir de `escalaRelatada`.
  - `againstKingView(world)`:
    - `{ conspiracoes: { lider: string; membros: string[] }[] }`
    - `contratos: { contratante: string; contratado: string; valor: number; pago: number }[]`
    - `sementes: string[]` (as 5 últimas)
    - `escalaReal: { nome: string; turno: string; noPosto: boolean }[]`

- [ ] **Step 1: Testes**
  - `kingView`:
    - no começo, `onde = 'Sala do Trono'` e a escala tem 2 linhas (dia e noite);
    - depois da capitã fingir uma organização, mostra a relatada, não a real.
  - `againstKingView` mostra a conspiração e o contrato criados à mão. `escalaReal.noPosto` é false para um guarda escalado que está longe do rei.
  - `subjectView` de um soldado: `podeTurno = true`. De um padeiro: false.

- [ ] **Step 2: Rodar `npx vitest run src/ui` → FAIL**

- [ ] **Step 3: Implementar.**
  - **Painel do reino:**
    - seção "O rei", com o select de locais, "Ir" e "Voltar ao castelo", mais "Onde está" e a escala relatada;
    - poder "Turno no castelo" (dia / noite / quartel) na ficha de guardas;
    - linhas de decreto: "Organizar a guarda" (dia 0–4, noite 0–4), "Recrutar soldados" (1–3, 15 de ouro cada) e "Escolher guarda-costas".
  - **Observador:** seção "Contra o rei".
  - **Render:** sprite `king` em `world.king.pos`, com profundidade acima dos NPCs. Some quando `!alive || deposedBy`. Clicar nele não seleciona NPC.

- [ ] **Step 4: Rodar `npx vitest run` → PASS; tsc → ok**

- [ ] **Step 5: Commit** `feat(ui): o rei no mapa, ir a locais, escala da guarda e a seção Contra o rei`

### Task 12: Equilíbrio, IA falsa e conferência no jogo

**Files:**
- Create: `src/sim/regicide/balance.test.ts`
- Modify: `src/ai/providers/fake.ts` (o que faltar)

**Interfaces:**
- Consumes: tudo.

- [ ] **Step 1: Teste de equilíbrio em `balance.test.ts`.** Seeds 7, 21 e 3. `stepWorld` com `advanceClock` por 5 dias de jogo, sem nenhuma ação do rei e sem mentes pensando: só simulação, surto e contratos agendados. Espera-se `w.king.alive === true` em todas. Um segundo teste força condições extremas (todos os plebeus com satisfação 0 e fome 95) por 5 dias, e o rei pode morrer. Ele confere que, se morreu, `gameOver.reason` cita um agressor real (`killedBy` existe em `world.npcs`).

- [ ] **Step 2: Rodar `npx vitest run src/sim/regicide/balance.test.ts`.** Se o primeiro falhar, ajustar só as constantes do surto, ledgerando o ajuste.

- [ ] **Step 3: Conferência no jogo.**
  - Subir com `VITE_AI_MODE=fake npx vite --port 5181`.
  - Pelo `playwright-cli`, conferir:
    - o rei no trono;
    - "Ir à praça" faz o rei e a escolta andarem juntos;
    - o turno na ficha do soldado;
    - os decretos novos;
    - a seção "Contra o rei";
    - 0 erros no console.
  - Fechar o servidor e o navegador.

- [ ] **Step 4: `npx vitest run` → PASS; `npm run build` → ok**

- [ ] **Step 5: Commit** `test: equilíbrio do regicídio e IA falsa para os campos novos`
