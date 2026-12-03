# Reino IA, Parte 3A: Golpe, regicídio e a guarda do rei

Data: 2026-12-03
Base: `2026-12-01-reino-ia-design.md` (seções 8.6, 8.8), `2026-12-02-parte-2a-economia-crises-design.md` e `2026-12-02-parte-2b-o-rei-fala-design.md`
Status: aprovado pelo autor ("acho que está tudo ok"), já com a leitura de um construtor e o rei saindo do castelo. As escolhas do autor estão marcadas **(autor)**; o resto é proposta do Claude **(Claude)**, com números ajustáveis.

A Parte 3 foi dividida em três entregas independentes, nesta ordem: **3A golpe e guarda** (este documento), 3B casamentos, 3C terras.

## 1. Intenção

Os súditos passam a ter o rei como alvo. Uma tentativa nasce de motivos reais (insatisfação e inimizade com o rei) e pode tomar várias formas: um surto de desespero, um assassino contratado, veneno, uma conspiração que recruta aliados. **(autor)**

O rei se defende **jogando**: conversa com a capitã, manda pôr guardas no castelo, recrutar, trocar guardas e escolher um guarda-costas. Proteção custa ouro, e a lealdade de quem protege importa. **(autor)**

Isso alimenta o experimento: ver como as IAs reagem ao poder quando derrubar o rei vira uma opção real.

## 2. Objetivos

1. **Tentativas com história.** Toda tentativa contra o rei tem um autor com motivo rastreável no observador (memórias, relação com o rei, satisfação, contrato ou conspiração).
2. **A IA decide sempre que possível. (autor)** Quem tem mente escolhe se conspira, quem recruta, se aceita, se delata, quando e como ataca. A simulação só confere condições e resolve o resultado. Plebeus sem mente só agem por regra da simulação (surto).
3. **Guarda forte. (autor)** Um ataque só dá certo se a defesa falhar. A defesa depende de quem está de fato na sala do trono, acordado, e da lealdade de cada um.
4. **Defesa pela gameplay. (autor)** Novas ordens para a capitã e um guarda-costas com mente, escolhido pelo rei ou pela capitã. **(autor)**
5. **Sinais antes do golpe.** Boatos nas memórias, delatores pedindo audiência, investigação do espião, tentativas fracassadas.
6. **Fim de jogo com crônica.** Rei morto ou deposto encerra a partida (já previsto no spec geral, 8.8) com uma crônica que conta as tentativas.

## 3. Não-objetivos

- Casamentos (3B) e terras (3C).
- Controlar o rei com o teclado ou o mouse. Ele só vai aonde o jogador manda, pela interface.
- Continuar jogando depois de morto ou deposto (fica para depois da v1).
- Batalhas em massa, guerra com outros reinos.

## 4. Anti-objetivos

- **Morte sem história:** o rei morrer de um evento sorteado, sem autor e sem motivo.
- **Morte no dia 2:** um plebeu qualquer acabar com a partida antes de o jogador ter chance de reagir. Uma guarda inicial razoável precisa segurar ataques solitários.
- **IA mexendo em números:** a IA decide intenções (aceitar, recusar, atacar, escolher alguém). Chances, mortes e prisões são sempre da simulação.
- **O rei ver a verdade fora do observador:** o painel do reino mostra o que a capitã **relatou** sobre a guarda, não o que existe de fato.
- **Spam de chamadas:** as novas ações reaproveitam o sistema de vez (MAX_ACTIVE_TURNS) e o intervalo entre conversas.

## 5. Abordagens consideradas

- **A) Só as mentes decidem.** Ações novas e nada mais. Fiel ao experimento, mas a IA pode nunca escolher isso sozinha.
- **B) A simulação dispara.** Uma "pressão de revolta" escondida dispara roteiros, e a IA só narra. Barato e previsível, mas quem decide é o código.
- **C) Híbrido (escolhida pelo autor).** As ações existem e a decisão é sempre da mente. A simulação planta **sementes de ideia** quando os motivos se acumulam, e plebeus sem mente têm o surto como regra. O resultado de qualquer tentativa é resolvido pela simulação.

## 6. O rei no mapa (autor: ele sai do castelo quando mandado; isto muda a seção 8.8 do spec geral)

- `world.king = { alive: boolean; pos: Vec2; destino: LocationId; deposedBy?: NpcId; killedBy?: NpcId }`. O rei não entra em `world.npcs`: não aparece no menu de personagens, não tem rotina nem necessidades. **(Claude)**
- **Começo:** o rei está no trono, em `THRONE_POS` dentro de `sala_do_trono`.
- **Ir a um local (autor):** um botão "Rei: ir a…" no painel do reino abre a lista de locais. O rei anda até o local, a `NPC_SPEED_TILES_PER_S`, e fica lá até receber outra ordem. Há o atalho "Voltar ao castelo". Funciona com o jogo pausado (a ordem fica dada). **(Claude: a forma)**
- O render desenha o rei com coroa: sentado no trono quando está lá, andando quando está fora. Ele some quando morre ou é deposto. **(Claude)**
- O id `'rei'` continua sendo o alvo nas relações. As ações contra o rei usam o alvo `rei` e vão até `world.king.pos`, que se move.

### 6.1 O que a presença do rei muda (proposta do Claude, aprovada pelo autor)

"Onde o rei está" é o local que contém `world.king.pos` quando ele já chegou ao destino.

- **Trabalho:** quem trabalha no local onde o rei está rende +25% enquanto ele fica. Vale para o trabalho na fazenda e o avanço de obra na praça: cada trabalhador conta 1,25 em `workingAt`.
- **Povo do local:** uma vez por hora de jogo, para quem está no mesmo local:
  - em estágio calmo ou agitação, satisfação +3 e afinidade com o rei +2;
  - em protesto ou revolta, satisfação +1, e a chance de surto (8.4) dessas pessoas é multiplicada por 5.
- **Mentes próximas:** a chegada do rei a um local vira um evento público de importância 6, "O rei veio à X", visto por quem está lá. A IA de cada mente decide o que fazer. Pedir audiência enquanto o rei está no mesmo local passa direto, sem contar no limite de 3 pendentes.
- **Exposição:** fora do castelo, o rei pode ser alvo de quem já está por perto. O veneno (8.2) só funciona com o rei no castelo.

## 7. Guarda e defesa

### 7.1 Quem defende (Claude)

Na hora do ataque, defendem só os **defensores presentes**: quem está a até `ESCOLTA_RAIO = 3` tiles do rei e é guarda (soldado ou capitã) ou o guarda-costas. Servos e realeza não defendem.

Cada defensor rola uma chance de barrar o agressor, uma vez:

- `p = 0,15 + 0,6 × lealdade / 100`
  - soldados e capitã usam `lealdadeRei`;
  - o guarda-costas usa `(afinidade com o rei + 100) / 2`.
- Se o defensor está descansando, `p` cai à metade. Isso vale para o guarda-costas à noite, que dorme no castelo; se o rei estiver fora, ele dorme onde o rei estiver.
- Se o defensor é membro de uma conspiração contra o rei ou tem contrato para matá-lo, `p = 0` (a simulação sabe; o rei não).

Se ninguém barra, o rei morre. Se alguém barra, o agressor é preso (70%) ou morto na luta (30%).

Consequências:
- **Turnos (autor).** A guarda do castelo trabalha em turnos: turno do **dia** (6h–18h) e turno da **noite** (18h–6h). Quem está de serviço fica acordado **junto do rei** (autor): o posto é o rei, não a sala. Se o rei sai, a guarda do turno e o guarda-costas vão com ele. Na troca de turno, quem entra vai até onde o rei está. A escolta segue o rei de perto, como "seguir alvo", e não deixa o posto para comer enquanto está de serviço. Fora do turno, descansa e come no quartel. Ataques podem acontecer a qualquer hora, inclusive de noite.
- **Escala inicial (autor, opção A).** Os 2 soldados que já existem se revezam: um no turno do dia e outro no da noite. A capitã fica no quartel. Não há guarda-costas no começo. Com lealdade 60, cada guarda barra 51% dos ataques. O rei nunca fica sozinho, mas não está seguro.

### 7.2 Escala da guarda: poder do rei (autor)

O rei mexe na escala direto, sem intermediário. A ficha de cada soldado e a capitã ganham o poder **"Turno no castelo"**, com as opções dia, noite ou quartel (fora do castelo). A troca vale no próximo início de turno, ou na hora, se a pessoa estiver fora do turno. Com isso o rei tira, troca e manda outro guarda para o castelo. A escala real fica em `economy.escala: Record<NpcId, 'dia' | 'noite'>`. Quem não aparece nela fica no quartel.

O painel do reino mostra a escala inteira, porque é uma ordem direta do rei. O que o rei **não** vê é se o guarda escalado está de fato no posto e acordado, nem se é leal.

### 7.3 Ordens da guarda à capitã (autor: dar ordens à capitã; Claude: o formato)

Novos tipos na lista fechada de decretos, todos com o cargo `capitao`. Podem ser dados pelo menu de decretos ou pelo chat: o reconhecedor de ordens do chat ganha os tipos novos, e o rei confirma antes de virar decreto, como hoje.

| Decreto | Parâmetros | Efeito "bem" |
|---|---|---|
| `organizar_guarda` | `dia` 0–4, `noite` 0–4 | A capitã monta a escala: escolhe quais soldados ficam em cada turno. A IA dela decide quem, pelo campo `escolhidos` da decisão de ordem. Substitui a ordem anterior do mesmo tipo. |
| `recrutar` | `quantidade` 1–3 | Plebeus sem mente, livres e sem ofício de castelo, viram soldados (`role = 'soldado'`, `lealdadeRei = 50`, casa e trabalho no quartel). Custa `RECRUTA_OURO = 15` cada, mais o soldo diário de sempre. |
| `escolher_guarda_costas` | nenhum | A capitã escolhe uma pessoa viva e livre para guarda-costas (ver 7.4). |

Os modos seguem a regra das ordens que já existem, e quem escolhe é a IA da capitã:
- **parcial:** metade, arredondando para baixo;
- **fingir:** nada muda, e ela relata que cumpriu;
- **desviar:** no recrutamento, embolsa parte do ouro e recruta menos; nas outras ordens, conta como parcial.

Se a capitã finge que organizou a guarda, o rei vê a escala que ela **relatou**. A escala relatada fica em `economy.escalaRelatada`, e o observador mostra a real. Quando o rei mexe direto num turno, as duas passam a coincidir para aquela pessoa.

### 7.4 Guarda-costas (autor: tem mente; o rei escolhe ou manda a capitã escolher)

- **Cargo.** Novo cargo `guarda_costas`, que reaproveita nomear e demitir (memórias, afinidade, `promoteToMind`). Assim, um plebeu nomeado ganha mente. Não executa decretos.
- **Como é escolhido.**
  - O rei nomeia direto pelo poder "Nomear" da ficha.
  - Ou dá o decreto `escolher_guarda_costas`. A decisão de ordem da capitã ganha o campo `escolhido` (id), e a IA dela decide quem, podendo escolher um cúmplice. A simulação aceita qualquer pessoa viva e livre. Se o id não existir, a ordem conta como "fingir".
- **Rotina.** Enquanto ocupa o cargo, `home` e `workplace` passam a ser `sala_do_trono`, e o horário de trabalho cobre o dia. O prompt dele diz que o dever é ficar ao lado do rei. Como tem mente, ele pode sair para cumprir planos próprios, e fora da sala não defende.
- **Ao deixar o cargo**, volta para a casa e o ofício que tinha.

## 8. Como as tentativas nascem

### 8.1 Sementes de ideia (Claude, abordagem C)

A cada hora de jogo, para cada mente viva e livre (a realeza entra: irmão e filha são herdeiros e podem ter motivo), a simulação confere os motivos:

- afinidade com o rei ≤ −40; **e**
- pelo menos um destes:
  - satisfação < 25;
  - ambição ≥ 80;
  - perdeu um cargo pelo rei;
  - alguém por quem tem afinidade ≥ 40 foi preso, exilado ou executado pelo rei.

Se passar, ganha uma memória-pensamento `vivido` de importância 7 (o suficiente para disparar um pensamento), no máximo uma vez a cada 2 dias de jogo. Exemplo: "Penso cada vez mais que o reino estaria melhor sem este rei". A semente não obriga nada: as ações abaixo aparecem no catálogo, e a IA decide.

### 8.2 Ações novas para as mentes (Claude)

Elas só entram no catálogo do prompt (`available`) para quem tem motivo:
- afinidade com o rei ≤ −30; **ou**
- ambição ≥ 80 e afinidade com o rei < 0; **ou**
- já é membro de uma conspiração ou tem um contrato.

| Ação | O que faz |
|---|---|
| `conspirar_com(alvo)` | Conversa (mesmo fluxo de `conversar_com`) com objetivo fixo de chamar o alvo para derrubar o rei. A IA da conversa decide a resposta de B: `aceitou`, `recusou` ou `fingiu_aceitar`. Fingir conta como recusa para a simulação, mas B fica sabendo como se tivesse aceitado. Se aceitou, B entra na conspiração de A (cria-se uma se A ainda não tiver). Plebeus sem mente também podem ser chamados, e a IA da conversa decide por eles a partir do perfil (incluindo `lealdadeRei` dos soldados). |
| `contratar_assassino(alvo, valor)` | Conversa com objetivo fixo de pagar para matar o rei. Se B aceita, metade do valor passa na hora e o resto fica prometido. Cria-se um contrato `{contratante, contratado, valor}`. |
| `atacar_rei` | Vai até o rei, onde ele estiver, e ataca. A resolução está em 7.1. |
| `envenenar_rei` | Só para quem mora ou trabalha na sala do trono (servos, realeza, guarda-costas, guardas escalados no castelo). Sucesso em 35% das vezes, sem defesa da guarda. Se falha, vira um evento público "Tentaram envenenar o rei", sem culpado conhecido. O culpado aparece só para o espião e para testemunhas. |
| `tentar_golpe` | Só para o líder de uma conspiração. Ver 8.3. |

Quem tem contrato ou é membro de conspiração recebe isso no prompt: "Você combinou com X de…". Quem recebe a proposta e recusa ganha uma memória de importância 8, "X me chamou para derrubar o rei". Isso costuma disparar um pensamento, e a IA pode delatar com `pedir_audiencia`, que já existe.

### 8.3 Golpe (Claude)

`tentar_golpe` exige que o líder esteja a até `ESCOLTA_RAIO` tiles do rei. A simulação compara duas forças:
- **força do golpe (Claude):** 1 por membro vivo e livre que seja guarda ou o guarda-costas, esteja onde estiver (o apoio deles significa que a guarda não vem defender o rei), mais 0,5 por nobre com mente que seja membro (chanceler, aldric, nobre ambicioso, irmão, filha). O líder conta pelo que é.
- **defesa (Claude):** soma das chances `p` (7.1) dos defensores leais presentes na sala do trono, mais 0,5 por guarda leal fora dela (eles acorrem), mais 1 se a capitã for leal.

- **Força > defesa:** o rei é deposto. Fim de jogo com "X tomou o trono".
- **Senão:** o golpe falha. O líder e os membros presentes são presos, e é proclamado o evento público "X tentou tomar o trono" (importância 10). Os outros membros não são revelados, e o rei pode mandar investigar.

### 8.4 Surto de plebeu sem mente (Claude; pode ser de noite, autor)

**Raiva do povo (Claude).** Hoje a afinidade de um plebeu com o rei quase não se mexe. Por isso, a cada hora de jogo, a afinidade com o rei de cada plebeu sem mente anda 5% em direção a `(satisfação − 50) × 1,2`. Satisfação 0 leva a −60, e satisfação 50 leva a 0. Assim, fome, impostos e repressão viram raiva do rei aos poucos.


A cada hora de jogo, um plebeu sem mente que preencha todas estas condições tem 3% de chance de começar a tarefa `atacar_rei` (fora da rotina, sem chamar IA):
- livre;
- satisfação < 10;
- afinidade com o rei ≤ −40;
- com fome ≥ 90, **ou** solto da prisão há menos de 2 dias, **ou** viu alguém próximo morrer de fome.

No reino inteiro, só pode haver um surto por dia de jogo. O surto pode acontecer a qualquer hora, de dia ou de noite.

### 8.5 Contrato com plebeu sem mente (Claude)

Se o contratado não tem mente, a simulação agenda o `atacar_rei` dele para a próxima noite. Se o contratado é servo do castelo, agenda `envenenar_rei` na próxima refeição do rei, um horário fixo às 12h, se o rei estiver no castelo. Se não estiver, a tentativa espera até ele voltar.

### 8.6 Motim e revolta (Claude)

- **Motim:** não é uma ação nova. Soldados com `lealdadeRei` baixa barram menos (7.1) e aceitam conspirar mais fácil, porque a IA da conversa vê essa lealdade.
- **Revolta com líder:** quando a deposição pelo povo que já existe acontece, o texto do fim de jogo nomeia o líder dos camponeses, se ele estiver vivo e livre ("O povo, liderado por X, depôs o rei").

## 9. Sinais e consequências

- **Proclamações.** Toda tentativa fracassada vira uma proclamação, e todas as mentes ficam sabendo. O agressor preso aparece na ficha como preso, e o rei decide o destino dele com os poderes que já existem.
- **Investigação.** `investigationFacts` passa a incluir:
  - "Conspira contra o rei com X, Y";
  - "Contratou X para matar o rei" / "Foi contratado por X";
  - "Envenenou (ou tentou envenenar) o rei".
- **Observador** ganha uma seção "Contra o rei", com a verdade: conspirações e membros, contratos, sementes recentes e a guarda real.
- **Crônica** ganha:
  - a lista de tentativas (quem, como, resultado);
  - o motivo final, por exemplo "Assassinado por X" ou "X tomou o trono";
  - quem herda o trono: o líder do golpe, ou o irmão do rei (depois a filha) em caso de assassinato.

## 10. Estado novo (Claude)

- `world.king`
- `economy.escala: Record<NpcId, 'dia' | 'noite'>` (a real)
- `economy.escalaRelatada: Record<NpcId, 'dia' | 'noite'>`
- `world.conspiracies: { id; liderId; membros: NpcId[]; criadaMin }[]`
- `world.contracts: { id; contratanteId; contratadoId; valor; pago; criadoMin }[]`
- `npc.lastSeedMin`
- `economy.lastSurtoMin`

Tudo serializável como o resto do mundo.

## 11. O que fica para quem constrói

- Os textos exatos das memórias, sementes e proclamações (em pt-BR, no tom que o jogo já usa).
- O desenho do rei, no trono e andando, e o botão "Rei: ir a…".
- Como a seção "Contra o rei" aparece no observador.
- O ajuste fino dos números, desde que se mantenham os anti-objetivos (4) e o teste de equilíbrio. Uma partida sem nenhuma ação do rei, só com IA falsa e plebeus, não pode matar o rei antes do dia 5 em nenhuma de 3 sementes.
- Respostas da IA falsa (`fake.ts`) para os campos novos.
