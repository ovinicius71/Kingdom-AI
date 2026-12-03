# Parte 3B: Amor, casamentos e filhos — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:**
- As mentes namoram, casam e traem por decisão da IA.
- O rei arranja casamentos.
- Os casais têm filhos, que crescem em 12 dias de jogo e mudam a sucessão.

**Architecture:**
- **Família:** fica em `src/sim/family/`, com estes módulos:
  - `people.ts`: sexo, nomes, idade e parentesco;
  - `couples.ts`: pares, casos, casar e separar;
  - `romance.ts`: ações e propostas;
  - `arranged.ts`: casamento arranjado;
  - `births.ts`: gravidez e nascimento;
  - `growth.ts`: infância e crescimento;
  - `commoners.ts`: casais do povo.
- **Propostas de amor:** reaproveitam a proposta na conversa da 3A (`PendingConversation.proposta` + `resposta_b`).
- **Arranjo:** usa uma chamada de IA nova (`MODO: casamento_arranjado`), puxada pelo `MindSystem` como as ordens.

**Tech Stack:** TypeScript strict, Vitest, Zod 4, Phaser 3, HTML/CSS.

**Spec:** `docs/superpowers/specs/2026-12-03-parte-3b-casamentos-e-filhos-design.md`

## Global Constraints

- **Texto e IA:**
  - todo texto visível em pt-BR;
  - a IA decide intenções (aceitar, recusar, fingir), e a simulação decide números e resultados.
- **Constantes:**
  - idade mínima 16;
  - fertilidade feminina de 16 a 45 anos;
  - `GRAVIDEZ_CHANCE = 0.08` (num caso, 0.03);
  - gravidez de 3 dias;
  - máximo de 3 filhos por casal;
  - `CRESCER_MIN = 12 * 1440`;
  - `MAX_MINDS = 20`;
  - 4 casais do povo no início;
  - `CASAL_POVO_CHANCE = 0.03` por dia, às 18h, e o casal casa depois de 2 dias.
- **Segredos:** o padre não namora nem casa. Bastardos, casos, `fingido` e o pai verdadeiro aparecem só no observador.
- **Testes:**
  - sem IA paga, só IA falsa;
  - a conferência no jogo usa `VITE_AI_MODE=fake` na porta 5181;
  - o mundo continua determinístico (`createWorld(5)` igual a `createWorld(5)`).
- **Branch e envio:** branch `parte-3b`, fast-forward na `main` e push, conferindo segredos antes.

## Review Focus

1. **Pessoa morta, presa ou exilada com par, caso, gravidez ou arranjo pendente.**
   - Os pares e casos dela se desfazem ou param sem erro.
   - Uma gravidez da mãe morta não gera nascimento.
   - O arranjo pendente é cancelado.
   - Teste nas Tasks 3 e 8.
2. **NPC que nasce no meio da partida.**
   - Aparece no mapa (sprite criado dinamicamente), no menu e no observador.
   - Se tiver mente, entra na vez do `MindSystem`.
   - Teste nas Tasks 8 e 11.
3. **Proposta ou arranjo para quem já tem par**, quando o par mudou entre a decisão e a resposta. Nunca se forma um segundo par ativo. Teste nas Tasks 3 e 5.
4. **Criança alvo de poderes, cargos e ações adultas.** Não pode ser executada, nomeada, cortejada, casada nem contratada. Teste na Task 9.
5. **Muitos nascimentos com o celeiro baixo.** A natalidade cai, e o teste de equilíbrio segura. Teste na Task 12.

---

### Task 1: Pessoas: sexo, nomes, idade e parentesco

**Files:**
- Create: `src/sim/family/people.ts`, `src/sim/family/people.test.ts`
- Modify:
  - `src/sim/types.ts`: Npc ganha `sexo`, `paiId?`, `maeId?`, `paiVerdadeiroId?`, `gravidaAteMin?`, `gravidaDeId?`, `nasceuMin?`; World ganha `couples: Couple[]` e `affairs: Affair[]`;
  - `src/sim/cast.ts`: nomes femininos e masculinos, e o sexo das mentes;
  - `src/sim/world.ts`;
  - `src/sim/test-helpers.ts`.

**Interfaces — Produces:**
- `interface Couple { id: string; aId: NpcId; bId: NpcId; estado: 'namorando' | 'casados'; desdeMin: number; arranjado: boolean; fingido?: NpcId }`
- `interface Affair { id: string; aId: NpcId; bId: NpcId; desdeMin: number; descoberto: boolean }`
- `isAdult(n)`: `age >= 16`
- `isChild(n)`: `role === 'criança'`
- `canRomance(n)`: adulto, vivo, livre e `id !== 'sacerdote'`
- `isFertile(n)`: `sexo === 'f'`, de 16 a 45 anos
- `childrenOf(world, id)`: pelo pai oficial ou pela mãe
- `parentsOf(world, n)`
- `FEMALE_NAMES` e `MALE_NAMES`

- [ ] **Step 1: Testes em `people.test.ts`**
  - **Sexo das mentes:** capitã, espiã, padeira e princesa são `f`; o resto é `m`. Todo NPC do povo tem sexo, e o primeiro nome dele está na lista do seu sexo.
  - **Funções de idade e romance:** `canRomance(sacerdote)` é false; um NPC com `age: 15` não é adulto.
  - **Determinismo:** `createWorld(5)` continua determinístico.
  - **Pares do início:**
    - há 4 casais do povo `casados` (sem mente, adultos, sexos diferentes) e cada par mora na mesma casa;
    - entre mentes adultas (fora o padre) o romance começa entre 0 e 20, e há algum par com romance > 0.
- [ ] **Step 2: Rodar `npx vitest run src/sim/family/people.test.ts` → FAIL**
- [ ] **Step 3: Implementar** (o sorteio dos casais iniciais usa o rng do `createWorld`, depois das relações)
- [ ] **Step 4: Suíte inteira → PASS; `npx tsc --noEmit` → ok**
- [ ] **Step 5: Commit** `feat(sim): sexo, nomes, parentesco e os primeiros casais`

### Task 2: O romance cresce (conversa e cortejar)

**Files:**
- Modify: `src/mind/conversation.ts`, `src/sim/actions/catalog.ts` (`cortejar`), `src/ai/providers/fake.ts`
- Test: `src/sim/family/romance-grow.test.ts`

**Interfaces — Produces:**
- `SideOutcome.romance: number`, preso entre −10 e 15; ausente vale 0.

- [ ] **Step 1: Testes**
  - `applyConversation` com `resultado.a.romance = 12` faz o romance de A por B subir 12. Com 40, sobe só 15.
  - O formato do prompt de conversa pede `"romance"`.
  - `cortejar`:
    - com o alvo tendo afinidade 25 pelo cortejador: o alvo ganha +10 de romance pelo cortejador, e o cortejador ganha +5 pelo alvo;
    - com afinidade 10: o alvo perde 5 de afinidade, e o cortejador ganha +5 de romance.
- [ ] **Step 2: FAIL**
- [ ] **Step 3: Implementar.** A IA falsa devolve `romance: 0`.
- [ ] **Step 4: PASS; tsc ok**
- [ ] **Step 5: Commit** `feat(mind): o romance cresce nas conversas e ao cortejar`

### Task 3: Pares e propostas de amor

**Files:**
- Create: `src/sim/family/couples.ts`, `src/sim/family/romance.ts`, `src/sim/family/couples.test.ts`
- Modify:
  - `src/sim/actions/catalog.ts`: `pedir_namoro`, `pedir_em_casamento`, `terminar`, `ter_um_caso`;
  - `src/sim/types.ts`: `proposta.tipo` ganha `'namoro' | 'casamento' | 'caso'`;
  - `src/sim/regicide/plots.ts`: `applyProposal` delega as propostas de amor;
  - `src/mind/conversation.ts`: proposta de amor não é "secreta" (só o caso é).

**Interfaces — Produces:**
- `coupleOf(world, id): Couple | null` (par ativo)
- `spouseOf(world, id): Npc | null`
- `affairsOf(world, id): Affair[]`
- `startDating(world, a, b, fingido?)`
- `marry(world, a, b, opts: { arranjado: boolean; fingido?: NpcId }): Couple`
- `separate(world, couple, porId)`
- `startAffair(world, a, b, fingido?)`
- `cleanupFamilyOf(world, npcId)`: chamado quando alguém sai do reino (morte, exílio, execução); desfaz pares e casos e cancela a gravidez se a mãe saiu.
- `isRoyal(id)`: `'filha_rei' | 'irmao_rei'`
- `isConsort(world, id)`: casado com alguém da realeza

- [ ] **Step 1: Testes em `couples.test.ts`**
  - **Namoro:** proposta `namoro` aceita cria um par `namorando`; `recusou` não cria; `fingiu_aceitar` cria o par com `fingido = B`, e B tem a memória "Aceitei só por interesse".
  - **Casamento:**
    - proposta `casamento` exige o par namorando; se aceita, vira `casados`;
    - quem tem moradia pior se muda (ex.: padeira casada com aldric → `home = 'mansao_2'`);
    - a afinidade mútua fica em no mínimo 40;
    - há evento público "X e Y se casaram".
  - **Disponibilidade das ações:**
    - `pedir_namoro` só aparece com romance ≥ 30 pelo alvo e os dois sem par;
    - `pedir_em_casamento` só aparece depois de 1 dia de namoro;
    - `ter_um_caso` só aparece para casados com romance ≥ 30 pelo alvo;
    - o padre não vê nenhuma delas.
  - **Terminar:** termina o namoro ou separa o casamento, com evento e afinidade −20 nos dois sentidos. Separar-se de um casamento arranjado dá afinidade −10 com o rei.
  - **Review Focus 3:** se B arranjou outro par antes da resposta, a proposta aceita não forma par nenhum.
  - **Review Focus 1:** se um dos dois é exilado (`exile` chama `cleanupFamilyOf`), o par some e o cônjuge ganha a memória "Perdi X".
  - **Consorte:** casar com a princesa faz de A um consorte (`isConsort`).
- [ ] **Step 2: FAIL**
- [ ] **Step 3: Implementar.** `cleanupFamilyOf` é chamado de `removeFromKingdom` (royal.ts), de `killKing`/`dieInFight` (attack.ts), do assassinato (catalog) e da morte de fome (stock.ts), através de um único helper `onLeaveKingdom(world, n)`.
- [ ] **Step 4: PASS; tsc ok**
- [ ] **Step 5: Commit** `feat(sim): namoro, casamento, separação e casos por proposta na conversa`

### Task 4: Ciúme

**Files:**
- Create: `src/sim/family/jealousy.ts` (+ teste)
- Modify: `src/sim/economy/index.ts` (por hora), `src/sim/actions/catalog.ts` (cortejar)

**Interfaces — Produces:** `hourlyAffairs(world)` e `discoverAffair(world, affair, witnessId)`.

- [ ] **Step 1: Testes**
  - **Encontros dos amantes:** amantes a ≤ 2 tiles numa hora geram um evento discreto `vistos_juntos`. Se o cônjuge de um deles está a ≤ 3 tiles, o caso fica descoberto: o cônjuge fica com afinidade −30 pelo rival e −20 pelo cônjuge, e ganha uma memória de importância 8.
  - **Cortejar à vista:** um casado que corteja alguém com o próprio cônjuge a ≤ 3 tiles provoca ciúme pela mesma regra, mesmo sem caso.
- [ ] **Step 2: FAIL**
- [ ] **Step 3: Implementar.** O caso descoberto é marcado e não repete o efeito.
- [ ] **Step 4: PASS**
- [ ] **Step 5: Commit** `feat(sim): ciúme e casos descobertos`

### Task 5: Casamento arranjado pelo rei

**Files:**
- Create:
  - `src/sim/family/arranged.ts`;
  - `src/mind/arranged-marriage.ts` (prompt e parse);
  - testes `src/sim/family/arranged.test.ts`.
- Modify:
  - `src/sim/types.ts`: `World.arrangements`;
  - `src/mind/mind-system.ts`: puxa as decisões pendentes, como as ordens;
  - `src/ai/providers/fake.ts`;
  - `src/sim/royal.ts`: `arrangeMarriage`.

**Interfaces — Produces:**
- `interface Arrangement { id: string; aId: NpcId; bId: NpcId; respostas: Partial<Record<NpcId, boolean>>; criadoMin: number; status: 'pendente' | 'feito' | 'recusado' | 'cancelado' }`
- `arrangeMarriage(world, aId, bId): RoyalResult`:
  - valida os dois (`canRomance`, solteiros ou só namorando, diferentes);
  - quem não tem mente responde na hora pela regra `medo + lealdade/2 ≥ 40`;
  - quem namora tem o namoro desfeito ao fechar o casamento.
- `answerArrangement(world, arrId, npcId, aceita: boolean, fala: string)`: com as duas respostas, resolve.
- `buildArrangedMessages(world, arr, npc)` e `parseArranged(text)`: `{ aceita: boolean; pensamento: string; fala: string }`.

- [ ] **Step 1: Testes**
  - **Validação:** `arrangeMarriage` recusa o padre, uma criança, quem já é casado ou a mesma pessoa duas vezes, sempre com mensagem.
  - **Os dois aceitam:**
    - casa com `arranjado: true`;
    - o rei proclama "O rei casou X e Y" (importância 7);
    - cada um ganha afinidade +5 com o rei;
    - quem aceitou com afinidade < 0 pelo noivo ganha a memória "Casei por ordem do rei".
  - **Um recusa:** o recusante ganha afinidade −10 e medo +10 com o rei; o rei proclama "X recusou o casamento arranjado pelo rei"; o arranjo fica `recusado`.
  - **Realeza:** com a princesa, o noivo ganha afinidade +25 com o rei e os pais e filhos dele +10.
  - **Namorado:** quem namorava outra pessoa perde o namoro; os dois ganham a memória "O rei me separou de X" e afinidade −15 com o rei.
  - **Review Focus 3:** se B casou com outra pessoa antes de responder, o arranjo é `cancelado`.
  - **Review Focus 1:** se A sai do reino, o arranjo é `cancelado`.
  - **Prompt e parse:** o prompt contém `MODO: casamento_arranjado`, o nome do noivo e o que sente por ele e pelo rei; o parse aceita cercas de código.
- [ ] **Step 2: FAIL**
- [ ] **Step 3: Implementar.** O `MindSystem` faz no máximo uma decisão por mente em voo, prioridade 2. A IA falsa aceita em 70% das vezes.
- [ ] **Step 4: PASS**
- [ ] **Step 5: Commit** `feat: o rei arranja casamentos (cada um decide se aceita)`

### Task 6: Família no prompt, no ressentimento e na política

**Files:**
- Modify:
  - `src/mind/prompt.ts`: linhas de família;
  - `src/sim/royal.ts`: `friendsResent` com família;
  - `src/sim/regicide/unrest.ts`: consorte com ambição 60;
  - `src/sim/regicide/coup.ts`: NOBRES;
  - `src/mind/conversation.ts`: o perfil mostra o cônjuge.
- Test: `src/sim/family/family-politics.test.ts`

- [ ] **Step 1: Testes**
  - **Prompt:** a mente vê "- Seu cônjuge: X", "- Você namora X", "- Seus filhos: A, B" e, para o pai verdadeiro, "- Seus filhos (em segredo): C".
  - **Raiva da família:** quando a mãe é presa, o filho fica com o dobro da raiva mesmo com afinidade 0 por ela (a família ignora o limiar 30). O amigo com afinidade 40 segue o delta normal.
  - **Semente do consorte:** o consorte com ambição 65 e afinidade com o rei −45 recebe a semente.
  - **Golpe:** o consorte e o filho adulto da realeza somam +0,5 na força do golpe.
- [ ] **Step 2: FAIL**
- [ ] **Step 3: Implementar**
- [ ] **Step 4: PASS**
- [ ] **Step 5: Commit** `feat: família no prompt, no ressentimento e no golpe`

### Task 7: Casais do povo

**Files:**
- Create: `src/sim/family/commoners.ts` (+ teste)
- Modify: `src/sim/economy/index.ts`

- [ ] **Step 1: Testes**
  - Às 18h, com roll 0.01, um adulto sem mente e sem par forma par `namorando` com alguém sem par do sexo oposto.
  - Depois de 2 dias, o par vira `casados` e muda de casa.
  - Mentes e crianças não entram nessa regra.
- [ ] **Step 2: FAIL**
- [ ] **Step 3: Implementar**
- [ ] **Step 4: PASS**
- [ ] **Step 5: Commit** `feat(sim): casais do povo se formam aos poucos`

### Task 8: Gravidez e nascimento

**Files:**
- Create: `src/sim/family/births.ts` (+ teste)
- Modify: `src/sim/economy/index.ts` (às 6h e por hora), `src/mind/mind-system.ts` (mente nova entra nas vezes)

**Interfaces — Produces:**
- `dailyPregnancies(world, roll?)`
- `hourlyBirths(world)`
- `createChild(world, mae, paiOficialId, paiVerdadeiroId): Npc`

- [ ] **Step 1: Testes**
  - **Chance de gravidez:**
    - casal fértil com roll 0.05 engravida: grávida até agora + 3 dias, e há o evento público "X está grávida";
    - com comida "pouca", o roll 0.05 não engravida (chance 4%);
    - com comida "quase acabando", nunca engravida;
    - com 3 filhos, nunca engravida.
  - **Caso:** com roll 0.02, a mulher casada engravida do amante. O pai oficial é o cônjuge, e o verdadeiro é o amante. A mãe e o amante têm a memória "O filho de X é meu".
  - **Nascimento:**
    - nasce um NPC novo com `role 'criança'`, idade 0, `home` da mãe, nome ", filho de <pai oficial>" ou ", filha de …";
    - traços entre os dos pais ± 10;
    - afinidade 60 mútua com os pais.
  - **Mente:**
    - se um dos pais tem mente e o reino tem menos de 20 mentes, a criança nasce com mente (persona `personaFromTraits`);
    - com 20 mentes, nasce sem.
  - **Mãe solteira:** o nome fica ", filho de <mãe>".
  - **Realeza:** o nascimento é proclamado.
  - **Review Focus 1:** se a mãe morre durante a gravidez, não nasce ninguém.
  - **Review Focus 2:** um `MindSystem` com IA falsa faz a criança com mente pensar dentro de poucos minutos simulados.
- [ ] **Step 2: FAIL**
- [ ] **Step 3: Implementar**
- [ ] **Step 4: PASS**
- [ ] **Step 5: Commit** `feat(sim): gravidez e nascimento`

### Task 9: Infância e crescimento

**Files:**
- Create: `src/sim/family/growth.ts` (+ teste)
- Modify:
  - `src/sim/routine.ts`: rotina da criança;
  - `src/sim/routine.ts` `updateNeeds`: fome à metade para criança;
  - `src/sim/economy/index.ts`: crescimento por hora;
  - `src/sim/royal.ts`: execução e nomeação de criança recusadas;
  - `src/mind/prompt.ts`: catálogo da criança.

- [ ] **Step 1: Testes**
  - **Rotina:** a criança nunca recebe `trabalhar`; de dia, a rotina devolve `ir_a` (praça ou igreja) ou fica em casa.
  - **Fome:** a fome da criança sobe à metade da de um adulto no mesmo tempo.
  - **Idade:** cresce 16 anos em `CRESCER_MIN`; na metade do tempo, `age` é 8.
  - **Ao crescer:**
    - o filho do povo vira o ofício de um dos pais e muda para a casa com menos moradores;
    - o filho de nobre ou da realeza vira "jovem da corte";
    - o nome perde ", filho de X";
    - há o evento "X cresceu".
  - **Review Focus 4:**
    - `execute(criança)` dá ok false com "Não se executa uma criança";
    - `appoint(criança, ...)` dá ok false;
    - o catálogo da criança com mente não contém `cortejar`, `pedir_namoro`, `contratar_assassino`, `conspirar_com`, `atacar_rei`, `assassinar` nem `ter_um_caso`;
    - `arrangeMarriage` com uma criança dá ok false.
- [ ] **Step 2: FAIL**
- [ ] **Step 3: Implementar**
- [ ] **Step 4: PASS**
- [ ] **Step 5: Commit** `feat(sim): infância rápida e o crescer`

### Task 10: Sucessão

**Files:** modificar `src/sim/regicide/attack.ts` (`heirOf`) e `src/ui/game-over.ts`. Teste: `src/sim/family/succession.test.ts`

- [ ] **Step 1: Testes**
  - **Ordem:** princesa → filhos da princesa, o mais velho primeiro → príncipe → filhos do príncipe → "ninguém".
  - **Crônica:** um herdeiro criança aparece na crônica como "<nome> (criança)".
- [ ] **Step 2: FAIL**
- [ ] **Step 3: Implementar.** Ajustar os testes da 3A que esperavam o irmão primeiro (é uma mudança do spec 3B §11).
- [ ] **Step 4: PASS**
- [ ] **Step 5: Commit** `feat: linha de sucessão com os filhos da realeza`

### Task 11: Interface

**Files:**
- Modify:
  - `src/ui/kingdom-panel.ts`: família na ficha e o poder "Arranjar casamento com…";
  - `src/main.ts`: royal 'arranjar';
  - `src/ui/people-menu.ts`: busca por estado;
  - `src/ui/observer-panel.ts`: aba "Famílias";
  - `src/render/world-scene.ts`: sprites criados para NPCs novos, sprite de criança;
  - `src/art/tiles.ts`: `child`, `child_peasant`.
- Test: `src/ui/family-ui.test.ts`

**Interfaces — Produces:**
- `subjectView` ganha `conjuge`, `filhos`, `gravida`, `podeArranjar`.
- `familiesView(world)` devolve `{ casais, casos, gravidas, sucessao }`.
- `peopleMenuView` passa a achar "casado", "criança" e "grávida".

- [ ] **Step 1: Testes**
  - **Ficha (`subjectView`):**
    - mostra o cônjuge e os filhos;
    - não mostra o pai verdadeiro nem o caso;
    - `podeArranjar` é false para o padre e para uma criança.
  - **Observador (`familiesView`):**
    - mostra o caso e o pai verdadeiro;
    - a linha de sucessão bate com `heirOf`.
  - **Menu de personagens:** a busca "grávida" acha a grávida, e "criança" acha as crianças.
- [ ] **Step 2: FAIL**
- [ ] **Step 3: Implementar.** No `world-scene`, o `sync` cria o sprite quando aparece um id novo em `world.npcs` (Review Focus 2).
- [ ] **Step 4: PASS; build ok**
- [ ] **Step 5: Commit** `feat(ui): famílias na ficha e no observador, arranjar casamento, crianças no mapa`

### Task 12: Equilíbrio, IA falsa e conferência no jogo

**Files:** criar `src/sim/family/balance.test.ts`.

- [ ] **Step 1: Teste de equilíbrio**
  - **Cenário:** sementes 7, 21 e 3, 12 dias, só simulação.
  - **População:** termina com no máximo 70 pessoas vivas.
  - **Fome:** as mortes de fome com nascimentos não passam das do mesmo cenário sem nascimentos (a gravidez é desligada por uma flag de teste) + 1.
- [ ] **Step 2: Rodar o teste.** Se falhar, ajustar só as chances e ledgerar.
- [ ] **Step 3: Conferência no jogo, com `VITE_AI_MODE=fake` na porta 5181:**
  - a ficha mostra o cônjuge;
  - "Arranjar casamento" funciona;
  - a aba Famílias aparece;
  - forçar um nascimento por `run-code` não é preciso: basta conferir com a IA falsa que não há erro de console em 3x por 2 minutos.
- [ ] **Step 4: `npx vitest run` → PASS; `npm run build` → ok**
- [ ] **Step 5: Commit** `test: equilíbrio dos nascimentos`
