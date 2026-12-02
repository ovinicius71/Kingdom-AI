# Reino IA — Plano 2B: O rei fala

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ficha do súdito com chat, audiências e poderes reais (nomear, demitir, prender, soltar, exilar, executar, dar ouro e investigar), com proclamações que fazem as mentes reagirem.

**Architecture:**
- Os cargos ficam em `world.economy.cargos` e a situação de cada NPC em `npc.status`.
- Os poderes são funções puras em `src/sim/royal.ts`.
- Audiências e chat ficam no `World` (`audiences`, `kingChats`). As chamadas de IA ficam no `MindSystem` (`king_chat` com prioridade 1, e `order` para investigar).
- A UI é a ficha dentro do Painel do Reino.

**Tech Stack:** TypeScript, Vite, Phaser 3, Vitest, Zod.

**Spec:** `docs/superpowers/specs/2026-12-02-parte-2b-o-rei-fala-design.md`

## Global Constraints

- O rei nunca vê pensamentos, relações ou bolsas fora do observador. Todo texto vindo do LLM é escapado antes de ir ao DOM.
- `src/sim/**` não importa phaser, DOM nem `src/ai`. A IA só sugere; quem cria o decreto é o rei, ao confirmar.
- No máximo uma mensagem pendente por NPC no chat e no máximo 3 audiências pendentes no reino.
- Afinidades e medos sempre via `adjustRelation` (com os limites que ela já aplica).
- A fala no chat é truncada em 400 caracteres.

## Review Focus

1. **Rei age sobre quem não pode:** prender alguém já preso ou morto, ou executar alguém exilado. O esperado é recusa com mensagem, sem efeito duplo. → teste na Task 2.
2. **Ordem detectada no chat com dados inválidos** (tipo desconhecido, verba negativa, construção inexistente). O esperado é ignorar a ordem e mostrar só a fala. → teste na Task 5.
3. **Preso tentando agir:** uma decisão antiga com `conversar_com` chega depois da prisão. O esperado é que ele não saia da prisão. → teste na Task 1.
4. **Chat com NPC que morre ou é exilado** enquanto a resposta não chega. O esperado é descartar a resposta e liberar o envio. → teste na Task 5.
5. **Investigar alguém que morreu** depois do decreto. O esperado é o espião relatar com os fatos que existirem, sem travar. → teste na Task 3.

---

### Task 1: Cargos e situação do NPC

**Files:**
- Modify: `src/sim/economy/types.ts`, `src/sim/economy/index.ts`, `src/sim/economy/orders.ts`, `src/sim/types.ts`, `src/sim/world.ts`, `src/sim/test-helpers.ts`, `src/sim/routine.ts`, `src/sim/actions/execute.ts`, `src/mind/mind-system.ts`, `src/mind/prompt.ts`
- Test: `src/sim/cargos.test.ts`

**Interfaces:**
- Produces:
  - `type Cargo = 'tesoureiro' | 'lider_camponeses' | 'chanceler' | 'mestre_obras' | 'capitao' | 'espiao'`;
  - `CARGO_NAMES: Record<Cargo, string>` (pt-BR: "tesoureiro real", "líder dos camponeses", "chanceler", "mestre de obras", "capitão da guarda", "espião-mor");
  - `economy.cargos: Record<Cargo, NpcId | null>` (valores iniciais da spec, §4);
  - `DECREE_CARGO: Record<DecreeKind, Cargo>`, que **substitui** `RESPONSIBLE` (e `DecreeKind` ganha `'investigar'`);
  - `cargosOf(world, npcId): Cargo[]`;
  - `isFree(npc)` = `alive && status === 'livre'`;
  - `responsibleFor` segue a spec, §4.
- `Npc.status: 'livre' | 'preso' | 'exilado' | 'executado'`, que começa `livre` (em `createWorld` e no `mkNpc`).
- Preso:
  - em `chooseRoutineTask`, se `fome ≥ 60`, `comer` na Prisão; senão `ir_a` Prisão;
  - `validateAction` só aceita `descansar` e `pedir_audiencia` (esta vem na Task 4);
  - `stepNpc` descarta uma tarefa do plano que não seja permitida;
  - `MindSystem.grantTurns` pula quem não está livre.
- O prompt do NPC mostra `- Seus cargos: …` e, se estiver preso, `- Você está PRESO na prisão do castelo.` na seção Agora.

- [ ] **Step 1: Testes que falham:**
  - cargos iniciais;
  - com o tesoureiro preso, a ordem de impostos vai para o chanceler;
  - um preso às 10h escolhe `ir_a prisao`, e com fome escolhe `comer` com `local: 'prisao'`;
  - `validateAction` recusa `elogiar` de um preso;
  - um preso com plano `[conversar_com]` não sai da Prisão após 50 passos;
  - `grantTurns` não dá a vez a um preso;
  - o prompt mostra os cargos e "PRESO".
- [ ] **Step 2:** `npx vitest run src/sim/cargos.test.ts` → FAIL.
- [ ] **Step 3:** Implementar e ajustar os testes antigos que usavam `RESPONSIBLE`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat(sim): cargos da corte e prisão`

---

### Task 2: Poderes reais e proclamações

**Files:** Create `src/sim/royal.ts`; Modify `src/sim/types.ts` (`WorldEvent.notified?: NpcId[]`), `src/mind/mind-system.ts` (`scanImportantEvents` inclui `notified`); Test `src/sim/royal.test.ts`

**Interfaces:**
- Produces, todos com retorno `RoyalResult = { ok: true } | { ok: false; error: string }`:
  - `appoint(world, npcId, cargo)`;
  - `dismiss(world, cargo)`;
  - `imprison(world, npcId)`;
  - `release(world, npcId)`;
  - `exile(world, npcId)`;
  - `execute(world, npcId)`;
  - `giveGold(world, npcId, valor)`;
  - `proclaim(world, kind, description, importance, targetId?)`, que emite o evento público na `sala_do_trono` com `actorId: 'rei'`, cria a memória "Soube: …" (fonte `ouvido`, `fromNpcId: 'rei'`) em todas as mentes vivas e livres, e as coloca em `notified`.
- Os efeitos e as importâncias seguem a tabela da spec, §6.
- Recusas: alvo morto, exilado ou executado; prender quem já está preso; soltar quem não está preso; nomear quem não está livre; dar ouro ≤ 0 ou acima do tesouro declarado.
- **Executar:** `alive = false`, `status = 'executado'` e tira o NPC de todos os cargos.
- **Exilar:** `alive = false`, `status = 'exilado'` e também tira o NPC dos cargos.

- [ ] **Step 1: Testes que falham:**
  - `appoint`: Severino vira tesoureiro; Aldric recebe a memória "O rei me tirou do cargo de tesoureiro real" e sua afinidade cai 15, enquanto a de Severino sobe 10; o decreto de impostos passa a ir para Severino.
  - `imprison`: o status vira preso, e um amigo do alvo (afinidade 50) perde 10 de afinidade com o rei.
  - Prender de novo é recusado.
  - `execute`: o alvo morre e sai dos cargos; uma mente qualquer ganha +15 de medo e a memória "Soube: …".
  - O evento tem `notified` e o `MindSystem` dispara `think_important` para uma mente longe do trono.
  - `giveGold` 50: o tesouro real e o declarado caem 50 e a afinidade sobe 10.
  - `exile` de alguém já executado é recusado.
- [ ] **Step 2–4:** FAIL → implementar → `npm test` PASS.
- [ ] **Step 5: Commit** `feat(sim): poderes reais e proclamações`

---

### Task 3: Investigar

**Files:** Modify `src/sim/economy/types.ts` (Decree `{ kind: 'investigar'; alvo: NpcId }`), `src/sim/economy/orders.ts` (`describeDecree`, `decreeError`, `investigationFacts`, `applyInvestigation`), `src/mind/order-decision.ts` (`buildInvestigationMessages`, `parseInvestigation`), `src/mind/mind-system.ts` (o ramo de investigar em `decideOrder`), `src/ai/providers/fake.ts` (`MODO: investigacao`); Test `src/mind/investigation.test.ts`

**Interfaces:**
- `describeDecree` → `"Investigar Barão Aldric"`.
- `decreeError`: alvo inexistente, morto ou fora do reino → "Não dá para investigar quem não está no reino."
- `investigationFacts(world, alvoId): string[]` em pt-BR, ex.:
  - `"Desviou 40 de ouro"` (do `skimmedBy`);
  - `"Matou Chanceler Otávio"` (de eventos `assassinato` em que o alvo é o ator).
  - Lista vazia → `["Nada de suspeito"]`.
- `applyInvestigation(world, order, d: { pensamento; relato; verdade: boolean }): void`:
  - marca a ordem como `executada` e grava `relato`/`pensamento`;
  - grava `order.verdade` (novo campo opcional da ordem) e `order.fatos`;
  - dá ao espião a memória dos fatos (importância 7).
- `parseInvestigation`: Zod `{ pensamento, relato_ao_rei, contou_a_verdade: boolean }`.
- O `MindSystem` usa esse caminho quando `order.decree.kind === 'investigar'`. O fallback é `{ relato: 'Não encontrei nada, majestade.', verdade: false }`.

- [ ] **Step 1: Testes que falham:**
  - fatos com desvio e assassinato;
  - o prompt traz os fatos e "MODO: investigacao";
  - o parse funciona;
  - `MindSystem` + ordem de investigar → `executada`, com o relato da resposta falsa e `verdade` gravada;
  - alvo morto depois do decreto → ainda conclui;
  - decreto contra alvo executado é recusado.
- [ ] **Step 2–4:** FAIL → implementar → `npm test` PASS.
- [ ] **Step 5: Commit** `feat: investigações do espião-mor (que pode mentir)`

---

### Task 4: Audiências

**Files:** Create `src/sim/audiences.ts`; Modify `src/sim/types.ts` (`World.audiences`), `src/sim/world.ts`, `src/sim/test-helpers.ts`, `src/sim/actions/catalog.ts` (ação `pedir_audiencia`), `src/sim/economy/index.ts` (expiração horária); Test `src/sim/audiences.test.ts`

**Interfaces:**
- `Audience = { id: string; npcId: NpcId; motivo: string; atMin: number; status: 'pendente' | 'recebida' | 'dispensada' | 'ignorada' }`.
- Constantes: `MAX_PENDING_AUDIENCES = 3`, `AUDIENCE_COOLDOWN_MIN = 360`, `AUDIENCE_EXPIRE_MIN = 1440`.
- Ação `pedir_audiencia(motivo)`:
  - parâmetro `motivo` do tipo `text`;
  - sem destino e com duração 1000;
  - `available` segue a spec, §8 (precisa de `npc.lastAudienceMin`);
  - `execute` cria a audiência e emite um evento discreto de importância 3.
- `receiveAudience(world, id): Audience | null` (afinidade +3 e memória).
- `dismissAudience(world, id)` (afinidade −5 e memória).
- `hourlyAudiences(world)` (expira as pendentes com afinidade −8 e memória).

- [ ] **Step 1: Testes que falham:**
  - pedir cria uma pendente;
  - um segundo pedido do mesmo NPC fica indisponível;
  - o 4º pedido no reino fica indisponível;
  - receber dá +3; dispensar dá −5;
  - depois de 1 dia, a pendente vira `ignorada` com −8;
  - um preso pode pedir audiência.
- [ ] **Step 2–4:** FAIL → implementar → `npm test` PASS.
- [ ] **Step 5: Commit** `feat(sim): audiências com o rei`

---

### Task 5: Chat do rei

**Files:** Create `src/mind/king-chat.ts`; Modify `src/sim/types.ts` (`World.kingChats`), `src/sim/world.ts`, `src/sim/test-helpers.ts`, `src/mind/mind-system.ts` (`sendKingMessage`), `src/ai/providers/fake.ts` (`MODO: chat`), `src/observer/log.ts` (`kind?: 'ordem' | 'chat'`); Test `src/mind/king-chat.test.ts`

**Interfaces:**
- `ChatLine = { from: 'rei' | 'npc'; text: string; timeMin: number }`, `MAX_CHAT_LINES = 40`, `CHAT_HISTORY_TO_LLM = 10`, `MAX_FALA = 400`.
- `buildKingChatMessages(world, npc, kingText): ChatMessage[]`. O system contém "MODO: chat".
- `parseKingChat(text): { ok: true; reply: { fala; pensamento; memoria; afinidade: number; promessa: string | null; ordem: Decree | null } } | { ok: false; error }`.
  - A `ordem` é validada com Zod por tipo; se for inválida, vira `null` sem invalidar o resto.
  - A afinidade é limitada a ±10.
- `MindSystem.sendKingMessage(npcId, text): Promise<{ ok: true; ordem: Decree | null } | { ok: false; error: string }>`:
  - recusa se já houver uma mensagem pendente para esse NPC, se ele não tiver mente ou se não estiver vivo;
  - adiciona a linha do rei e chama `request({ kind: 'king_chat', priority: 1, npcId })`;
  - se o NPC morreu ou foi exilado enquanto esperava, descarta a resposta;
  - aplica os efeitos da spec, §9, registra no observador um pensamento do tipo `chat` e libera o envio em `finally`;
  - em caso de erro, adiciona a linha do NPC "(sem resposta)".
- `isAwaitingReply(npcId): boolean`.

- [ ] **Step 1: Testes que falham:**
  - o prompt tem "MODO: chat", o histórico e a mensagem nova, e não tem memórias de outros NPCs;
  - o parse limita a afinidade e transforma uma ordem inválida em null;
  - uma ordem `comprar_comida` com verba 100 vira Decree;
  - enviar → linhas do rei e do NPC, memória, promessa vira memória de importância 7 e a afinidade muda;
  - um segundo envio enquanto o primeiro está pendente é recusado;
  - NPC executado antes da resposta → a resposta é descartada e `isAwaitingReply` fica false;
  - funciona com o jogo pausado.
- [ ] **Step 2–4:** FAIL → implementar → `npm test` PASS.
- [ ] **Step 5: Commit** `feat(mente): chat do rei com os súditos`

---

### Task 6: Ficha do súdito, audiências e chat na UI

**Files:** Modify `src/ui/kingdom-panel.ts` (audiências, ficha, chat; `selectNpc`), `src/main.ts` (o clique no mapa abre a ficha; `deps` com poderes, chat e audiências), `src/ui/styles.css`, `src/ui/observer-panel.ts` (rótulo "falou com o rei" / "decidiu a ordem" na linha do tempo); Test `src/ui/kingdom-panel.test.ts` (view models)

**Interfaces:**
- `subjectView(world, id): { nome; profissao; cargos: string[]; situacao: string; temMente: boolean; podePrender: boolean; podeSoltar: boolean; chat: { quem: string; texto: string }[] }`. Não expõe pensamentos, relações nem bolsa.
- `audiencesView(world): { id; nome; motivo }[]` (só as pendentes).
- `mountKingdomPanel` ganha:
  - `deps.royal(acao, ...)`, que retorna um erro ou null;
  - `deps.chat(npcId, text): Promise<{ ordem: Decree | null; error?: string }>`;
  - `deps.awaiting(npcId)`;
  - `deps.receive(id)` e `deps.dismiss(id)`;
  - o retorno ganha `selectNpc(id)`.
- Executar e Exilar precisam de dois cliques: o primeiro troca o texto do botão para "Confirmar execução?".
- Ordem detectada: o chat mostra "Entendi a ordem: X." com os botões [Confirmar] e [Ignorar]. Confirmar chama `deps.issue`.

- [ ] **Step 1: Testes que falham:**
  - `subjectView` de Aldric mostra o cargo "tesoureiro real", situação "livre" e as linhas do chat;
  - `subjectView` não contém `pensamento` nem `purse`;
  - um preso tem `podeSoltar` true;
  - `audiencesView` lista só as pendentes.
- [ ] **Step 2–4:** FAIL → implementar → `npm test` PASS; `npm run build` OK.
- [ ] **Step 5: Verificação manual** (playwright, IA falsa, porta separada). Confira que:
  - clicar num NPC abre a ficha;
  - enviar uma mensagem recebe a resposta falsa;
  - Prender move o NPC para a prisão e o observador mostra a proclamação;
  - Nomear troca o responsável;
  - uma audiência aparece e "Receber" abre o chat;
  - o console não tem erros.
- [ ] **Step 6: Commit** `feat(ui): ficha do súdito, poderes reais, chat e audiências`
