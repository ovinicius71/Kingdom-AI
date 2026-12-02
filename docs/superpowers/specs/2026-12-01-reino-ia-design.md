# Reino IA — Documento de Design

Data: 2026-12-01
Status: rascunho para aprovação

## 1. Intenção e o porquê

Um jogo medieval de gestão de reino, em 2D visto de cima, inspirado no clima de WorldBox e RimWorld (não é recriação de nenhum dos dois). O jogador é o **Rei**. Os súditos e conselheiros importantes têm **uma mente movida por um modelo de linguagem (LLM)**: cada um tem personalidade, memória, relações e objetivos próprios, e age como quiser dentro das regras do mundo.

**Por que existe:** o autor adora WorldBox e RimWorld, mas sente que, com o tempo, eles ficam previsíveis. Ele quer:
1. **Imprevisibilidade real**: súditos que surpreendem, traem, se apaixonam, desistem, conspiram.
2. **Observar um modelo de IA de verdade agindo como pessoa num mundo**: o que ele faz, o que muda, onde vai bem e onde falha. O jogo também é um **experimento**.

**Como saber se deu certo:** numa sessão de cerca de 1 hora, acontece algo que o jogador não previu (um desvio de ouro, um romance, um complô, um conselheiro que abandona o cargo), e o modo observador mostra *por que* aquilo aconteceu.

## 2. Objetivos (v1)

- **Conversa livre com súditos**: o rei digita para qualquer NPC com mente e ele responde no personagem.
- **Súditos tomam a iniciativa**: pedem audiência para pedir algo, reclamar, avisar, bajular ou delatar.
- **Ordens com resultado incerto**: o rei manda (ex.: "Barão, melhore a economia") e o NPC decide como executar, de acordo com quem ele é e com o que viveu: cumpre bem, cumpre pela metade, sabota ou rouba.
- **Interações entre NPCs** no estilo RimWorld: conversar, fazer amizade e inimizade, namorar, casar, brigar, atacar, se aliar, espalhar boatos, conspirar, abandonar o cargo, planejar um golpe.
- **Modo observador**: um painel que mostra o pensamento privado de cada NPC, ao vivo e em histórico.
- **Mundo em tempo real** que nunca congela esperando a IA.

## 3. Não-objetivos (v1, ficam para depois)

- Guerras, outros reinos, diplomacia externa, invasões.
- Mapa grande gerado proceduralmente.
- Construção direta pelo jogador (clicar e colocar prédios).
- Multiplayer, publicação ou distribuição para outras pessoas.
- Gráficos elaborados, voz, áudio sofisticado.

## 4. Anti-objetivos (fracasso mesmo que "funcione")

- **NPCs que parecem roteirizados**: se o comportamento fica previsível, o jogo perdeu o motivo de existir.
- **IA quebrando as regras**: um NPC não pode inventar "+9999 de ouro" ou agir fora do que o mundo permite. A IA escolhe ações, e a simulação aplica os efeitos.
- **NPCs oniscientes**: um NPC que "sabe" de algo que não viu nem ouviu mata a intriga.
- **Jogo travando enquanto espera a IA.**
- **Conta surpresa** na OpenRouter.

## 5. Restrições

- **Hardware local:** RTX 5050 (8 GB de VRAM). Comporta modelos de ~7–8B parâmetros quantizados (ex.: Qwen 3 8B, Llama 3.1 8B) via **Ollama**. Estimativa: 3–8 s por decisão, ~10–15 decisões/min.
- **Nuvem:** OpenRouter com US$10 de crédito. Recomendação: usar **modelos pagos baratos** (estilo DeepSeek ou Gemini Flash), que não têm o limite diário dos modelos grátis (20 req/min; 1000/dia com crédito). Modelos grátis continuam como opção configurável. Preços e disponibilidade mudam: confirmar na hora de implementar.
- **Latência da IA:** de 2 a 10 s por chamada. O design inteiro parte disso.
- **Uso pessoal:** roda na máquina do autor. Não precisa proteger a chave de API contra terceiros, mas ela não deve ir parar no código versionado.
- **Idioma:** interface e falas dos NPCs em **português do Brasil**.

## 6. Abordagens consideradas

### 6.1 Ritmo do tempo

| Opção | Como funciona | Trade-off |
|---|---|---|
| **A. Tempo real contínuo** ✅ escolhida | Mundo sempre rodando. A IA é chamada em segundo plano, e o NPC segue a rotina até a resposta chegar. | Mais vivo. Cada NPC pensa a cada 30–60 s, e não o tempo todo. Exige fila e prioridade. |
| B. Ciclo de dias | Dia roda com regras simples, e os NPCs "pensam" à noite. | Barato e coerente, mas tem ritmo de turnos. |
| C. Turnos puros | Rei age, todos agem, e o jogo espera. | Mais simples, mas perde o mundo vivo. |

**Por que A:** o autor quer o mundo vivo do WorldBox/RimWorld. A combinação de modelo local com nuvem paga barata sustenta o volume de chamadas.

### 6.2 Plataforma

| Opção | Trade-off |
|---|---|
| **1. TypeScript na web (Phaser + HTML)** ✅ escolhida | O jogo é cheio de texto (chat, audiências, observador), e é isso que HTML faz melhor. `async/await` facilita várias chamadas de IA ao mesmo tempo. Exige mais código à mão para mapa e animação. |
| 2. Godot (GDScript) | Engine pronta e mais "cara de jogo", mas telas de texto dão mais trabalho e há menos ferramentas de IA. |
| 3. Python (simulação + IA) + front web | Melhor ecossistema de IA, mas são dois programas: mais peças e mais demora até ficar jogável. |

**Por que 1:** o coração do jogo é conversa, pensamento e intriga, e o visual é simples.

### 6.3 Papel do jogador

**Escolhido:** o rei age **só por meio de pessoas** (decretos, poderes reais, conversa), sem construção direta. Toda ação do rei vira um evento que os NPCs percebem e sobre o qual formam opinião, e até uma obra pode sair torta se quem executa for desonesto. A alternativa descartada foi construção direta no estilo RimWorld, que deixaria o reino "do jogador" e não "dos súditos".

## 7. O que foi decidido (pelo autor)

- Escopo da v1: **só o reino** (um castelo e uma vila). Guerras ficam depois.
- **Tempo real** (A), com **sistema híbrido**: rotina por regras e mente por IA.
- **Divisão de modelos:** local (Ollama) para rotina e conversas entre súditos; nuvem (OpenRouter) para conversas com o rei, ordens do rei e momentos de alto risco (complô, traição, golpe).
- **~10–15 NPCs com mente.** O resto da população só tem rotina.
- **Modo observador:** no jogo normal, o pensamento dos NPCs fica escondido. Um botão revela o pensamento de cada NPC, ao vivo e em histórico.
- **Chat livre** com súditos e **súditos que procuram o rei**.
- **Ordens com resultado incerto:** a IA escolhe entre ações oferecidas pelo jogo, e o jogo aplica o efeito.
- **Rei age via pessoas:** decretos, poderes reais, conversa.
- **TypeScript na web.**
- **Ordens por lista fechada de tipos**, cada uma com alavancas. A verba é definida pelo rei, e ordens dadas no chat passam por confirmação.
- **Capacidade adaptativa:** quando o PC está cheio, os NPCs pensam com menos frequência. A rotina não transborda para a nuvem.

## 8. Design

### 8.1 Visão geral da arquitetura

```
┌──────────────── Navegador ────────────────┐
│  Render (Phaser)   │  UI (HTML/TS)         │
│  mapa, NPCs        │  chat, audiências,    │
│                    │  decretos, observador │
├────────────────────┴───────────────────────┤
│  Simulação (TS puro, sem dependência de UI)│
│  relógio · mundo · economia · NPCs · ações │
│  eventos · percepção · relações · memória  │
├────────────────────────────────────────────┤
│  Camada de Mente                           │
│  gatilhos → montagem de prompt → fila →    │
│  validação da resposta → ações             │
├────────────────────────────────────────────┤
│  Gateway de IA                             │
│  provedores: Ollama | OpenRouter | Falso   │
│  roteamento · prioridade · limites · custo │
└────────────────────────────────────────────┘
         │ proxy do servidor de dev (Vite)
         ├──► Ollama (localhost:11434)
         └──► OpenRouter (chave em .env.local)
```

A **simulação é TS puro** e não sabe nada de Phaser nem de HTML. Assim dá para testar sem tela e com um provedor de IA falso.

### 8.2 O mundo

- **Mapa:** tilemap top-down pequeno, feito à mão na v1 (ex.: castelo com sala do trono, praça, mercado, fazendas, floresta, quartel, prisão, igreja, casas).
- **Relógio:** o jogo tem dias e horas. O jogador pode pausar e mudar a velocidade (1x/2x/3x). Pausar também pausa novos gatilhos de mente. Chamadas em andamento terminam normalmente.
- **Recursos (v1):** comida, ouro e madeira. Há o **tesouro real**, com um **livro-caixa** em que ficam as entradas e saídas registradas, e a **bolsa pessoal** de cada NPC. O livro-caixa registra o que quem cuida dele *declara*, e não necessariamente a verdade. É isso que permite o roubo e a auditoria.
- **Estado do povo:** comida disponível, impostos, segurança e um índice de **satisfação/ordem** agregado da população de fundo.

### 8.3 NPCs

**Dois tipos:**
- **Com mente** (10–15): conselheiros e pessoas notáveis. Exemplos de elenco inicial: Chanceler, Tesoureiro/Barão da economia, Capitão da Guarda, Sacerdote, Mestre de Obras, Espião-mor, mais alguns artesãos, camponeses, um nobre ambicioso, um ou dois familiares do rei. O jogador escolhe o elenco no início, entre candidatos gerados.
- **De fundo** (30–60): só rotina e estatísticas. Alimentam a economia e o humor geral. Também **testemunham eventos**, guardam uma memória simples (fatos, sem resumo por IA) e **repassam boatos por regras**: quando conversam por rotina, há chance de contar o que viram. Assim, o ajudante do Barão pode ser um NPC de fundo e mesmo assim espalhar o que viu.
- **Um só modelo de NPC**, em que a "mente" é um componente opcional. Um NPC de fundo pode **ganhar mente** durante o jogo, quando o rei o nomeia para um cargo ou quando é preciso substituir alguém que morreu, fugiu ou foi exilado. Nesse momento a IA gera a personalidade dele a partir dos traços e das memórias que já tem. O limite de NPCs com mente continua valendo.

**Cada NPC com mente tem:**
- **Identidade:** nome, idade, cargo, biografia curta, personalidade em texto livre.
- **Traços numéricos** (0–100): ex. lealdade, ganância, ambição, honestidade, coragem, compaixão, vaidade. Servem de base para a IA e para a rotina.
- **Necessidades:** fome, sono, segurança. São tratadas pela rotina.
- **Bens:** bolsa pessoal, casa, posses.
- **Relações** com cada outro NPC e com o rei: afinidade, confiança, medo e, opcionalmente, romance. São numéricas e alteradas por eventos.
- **Memória:** lista de eventos que o NPC *percebeu* (viu, ouviu, ou soube por boato com a fonte registrada), cada um com uma importância. Periodicamente, a IA resume as memórias antigas para caberem no prompt.
- **Objetivos e planos ativos:** o que o NPC está tentando fazer agora, incluindo planos secretos.

### 8.4 Percepção e informação

- Tudo que acontece gera um **evento** com local, participantes e grau de visibilidade (público, discreto, secreto).
- **Testemunhas** são os NPCs no raio de visão. Só elas registram o evento.
- **Boatos:** em conversas, os NPCs podem repassar o que sabem, verdadeiro ou distorcido. O receptor registra "ouvi de X que...".
- **Regra central:** o prompt de um NPC só contém o que *ele* sabe. Isso impede a onisciência (anti-objetivo).

### 8.5 A mente (ciclo de decisão)

**Gatilhos para "pensar":**
- Temporizador: a cada ~30–60 s de jogo real, com jitter para que os NPCs não pensem todos juntos.
- Evento importante percebido: foi ameaçado, viu um crime, recebeu uma ordem, alguém próximo morreu.
- Interação direta: o rei falou com ele, ou outro NPC o abordou.

**Entrada (prompt):** identidade, traços, estado atual, relações relevantes, memórias relevantes (recentes e importantes, mais o resumo), planos ativos e o **catálogo de ações disponíveis agora**, com parâmetros válidos.

**Saída (JSON validado):**
```json
{
  "pensamento": "texto privado, só aparece no modo observador",
  "intencao": "resumo curto do que pretende",
  "acoes": [{ "tipo": "conversar_com", "alvo": "npc_07", "objetivo": "sondar se apoiaria um golpe" }],
  "fala": "opcional, se estiver falando com alguém"
}
```

**Validação:** ação inexistente, alvo inválido ou JSON quebrado fazem o sistema tentar uma vez de novo. Se falhar de novo, o NPC volta à rotina e o erro aparece no observador. A IA nunca altera números do mundo diretamente.

### 8.6 Catálogo de ações (v1)

As ações são executadas pela simulação, que pode exigir deslocamento, tempo e condições.

- **Rotina/básicas:** ir a, trabalhar, descansar, comer.
- **Sociais:** conversar com (com objetivo), elogiar/insultar, dar presente, cortejar, propor casamento, fazer as pazes.
- **Informação:** espalhar boato, contar segredo, delatar ao rei, investigar alguém.
- **Com o rei:** pedir audiência (com motivo).
- **Executar ordem:** cumprir bem, cumprir parcialmente, fingir que cumpriu, desviar recursos.
- **Ilícitas/conflito:** roubar (tesouro ou pessoa), subornar, ameaçar, sabotar, atacar, assassinar.
- **Carreira:** pedir promoção, abandonar o cargo, fugir do reino.
- **Conspiração:** recrutar conspirador, marcar reunião secreta, tentar golpe. O golpe exige condições, como apoio suficiente da guarda ou de nobres.

Os efeitos de cada ação, as condições e a visibilidade padrão ficam em dados, para facilitar ajustes.

### 8.7 Conversas entre NPCs

Quando A decide conversar com B, uma chamada (modelo local) recebe o objetivo de A, os perfis de A e B, o que cada um sabe e a relação entre eles. Ela devolve um **diálogo curto** e o **resultado para cada lado**: mudança de relação, informação passada, acordo feito, recusa. Se B esconde algo, o prompt instrui a não revelar. O diálogo aparece num balão sobre os NPCs e no histórico. Testemunhas próximas podem ouvir trechos, conforme a visibilidade.

### 8.8 O rei

O rei é um personagem no castelo. Os NPCs sabem quem ele é e reagem às ações dele. **O jogador não anda com o rei pelo mapa** (sem controles de movimento): o rei fica no castelo e age pela interface.

- **Quem escuta:** conversas do rei são **privadas** por padrão, como se fosse um mensageiro ou uma conversa reservada. **Audiências na sala do trono e ações públicas** (execução, banquete, decreto) são vistas por quem está presente ou pela cidade, e podem virar boato. Uma conversa privada só vaza se o próprio NPC contar.
- **Chat com o jogo pausado:** permitido. O mundo fica parado, só aquele NPC responde, e a conversa vira memória normalmente.
- **Chat:** o rei clica num NPC com mente, de qualquer lugar do mapa, e abre o chat. Essas respostas usam o modelo da nuvem. A conversa vira memória do NPC e pode gerar **promessas e compromissos** registrados. Uma ordem dada pelo chat é interpretada e vira uma ordem formal (ver abaixo), e o jogo mostra o que entendeu.
- **Audiências:** quando um NPC pede audiência, aparece uma notificação com o motivo resumido. O rei pode receber ou ignorar, e ignorar é um evento que afeta a relação.
- **Decretos (menu):** construir (celeiro, muralha, casa...), mudar imposto, dobrar a guarda, racionar comida e similares. Cada decreto vira uma **ordem atribuída** a alguém, que decide como executar.
- **Poderes reais:** nomear e demitir, prender, exilar, executar, perdoar, dar ouro ou terra, dar banquete, arranjar casamento, mandar investigar ou auditar alguém (o investigador também pode mentir).
- **Fim de jogo (v1):** o rei é deposto ou assassinado. A tela final mostra uma **crônica** do reinado gerada a partir dos eventos.

### 8.9 Ordens: lista fechada de tipos (decidido pelo autor)

- As ordens vêm de uma **lista fechada de tipos**, definida em dados. Exemplos: melhorar a economia, construir X, investigar fulano, reforçar a segurança, cobrar impostos, organizar banquete, prender fulano.
- Cada tipo tem um conjunto de **alavancas** que o NPC pode acionar. Para "melhorar a economia", por exemplo: investir no mercado, investir nas fazendas, baixar imposto, contratar trabalhadores, desviar uma parte. As alavancas têm efeitos definidos pela simulação.
- Cada tipo também tem as variantes de execução: cumprir bem, cumprir parcialmente, fingir que cumpriu, desviar.
- **O rei define a verba** (e o prazo, quando fizer sentido).
- **Ordem dada pelo chat:** uma chamada de IA tenta encaixar o texto num tipo e extrair os parâmetros. O jogo mostra "Entendi: *melhorar a economia*, verba de 200 de ouro. Confirma?", e o rei confirma ou ajusta. Se o texto não encaixar em nenhum tipo, o súdito responde no personagem pedindo esclarecimento, e nenhuma ordem é criada.
- A **decisão de como executar** usa o modelo da nuvem e escolhe alavancas e variantes de acordo com os traços, as relações e as memórias do NPC.

### 8.9.1 Exemplo: o caso do Barão

```
Rei: "Barão Aldric, melhore a economia."
  → vira Ordem{alvo: Aldric, objetivo: "melhorar economia", verba: 200 ouro}
  → mente do Aldric (nuvem): ganancioso, ressentido com o rei
  → escolhe: investir 40% no mercado + desviar 60% para a bolsa pessoal
  → simulação: mercado melhora pouco ao longo de dias; o livro-caixa registra "200 investidos"
  → testemunhas? O ajudante do Aldric viu o ouro ir pra casa dele (memória + possível boato)
  → o rei só descobre por boato, por delação ou mandando auditar
```

### 8.10 Gateway de IA

- **Provedores:** `Ollama` (local), `OpenRouter` (nuvem) e `Falso` (respostas determinísticas para testes e para desenvolver sem gastar).
- **Roteamento por tipo de tarefa** (configurável): pensamento de rotina e conversa NPC-NPC vão para o local. Chat com o rei, decisão sobre ordem do rei e planos de alto risco vão para a nuvem. Se um provedor falhar ou estiver no limite, a chamada vai para o outro.
- **Fila com prioridade:** 1) conversa com o rei, 2) eventos importantes e ordens, 3) pensamento periódico. Há um limite de chamadas simultâneas por provedor (local ~1–2, nuvem configurável) e rate limit por minuto.
- **Capacidade adaptativa (decidido pelo autor):** o trabalho de rotina (pensamento periódico, conversa entre NPCs, resumo de memória) **nunca transborda para a nuvem**. Quando o modelo local está cheio, **o intervalo de pensamento aumenta automaticamente** (de ~30–60 s para até ~1–2 min por NPC) e volta ao normal quando a fila esvazia. Pensamentos periódicos atrasados podem ser descartados, porque basta o mais recente. A nuvem fica reservada para chat com o rei, ordens e momentos de alto risco. Assim, o custo esperado é de centavos por hora. A nuvem só assume a rotina se o Ollama estiver fora do ar, e um aviso aparece quando isso acontece.
- **Timeout** (ex.: 30 s). Se a chamada estourar, o NPC continua na rotina.
- **Controle de custo:** contador de tokens e custo por sessão, e **teto de gasto configurável** (padrão sugerido: US$0,50 por sessão). Ao atingir o teto, tudo vai para o modelo local e um aviso aparece.
- **Chave e CORS:** as chamadas passam pelo **proxy do servidor de desenvolvimento (Vite)**. A chave da OpenRouter fica em `.env.local` (fora do versionamento), e o proxy também resolve o CORS do Ollama.

### 8.11 Modo observador

Ele atende diretamente ao lado "experimento" do jogo.

- Alternado por botão ou tecla. Desligado, o jogo esconde todos os pensamentos.
- **Por NPC:** pensamento atual, intenção, planos ativos, memórias e relações.
- **Linha do tempo** de todos os pensamentos e ações, filtrável por NPC.
- **Mapa de relações** (tabela ou grafo) entre os NPCs.
- **Log técnico** de cada chamada: modelo usado, latência, tokens, custo, prompt e resposta crus, e erros de validação.
- **Proposta para o experimento:** poder **trocar o modelo de um NPC específico** (ex.: Aldric no modelo local, o Chanceler na nuvem) para comparar como modelos diferentes se comportam no mesmo papel.

### 8.12 Salvar e carregar

O estado completo (mundo, NPCs, memórias, relações, logs do observador) é salvo automaticamente no navegador (IndexedDB) e pode ser exportado e importado como arquivo JSON.

## 8.13 Mudanças decididas depois da parte 1 (2026-12-02)

Depois de jogar a parte 1, o autor mudou algumas decisões. Estas valem por cima do que está escrito antes:

- **Modo só nuvem** (`VITE_AI_MODE=cloud`): tudo, inclusive a rotina, vai para a OpenRouter, sem Ollama. O modo local + nuvem continua existindo (`real`). A capacidade adaptativa passa a olhar também a fila da nuvem.
- **Provedor mais barato:** toda chamada à OpenRouter pede `provider: { sort: "price", require_parameters: true }`.
- **Sistema de vez:** no máximo **4 NPCs com mente agem ao mesmo tempo**. Só eles pensam e escolhem ações sociais; a vez passa adiante quando o NPC termina o plano (ou após 90 s), para quem espera há mais tempo. Os demais ficam na rotina sem chamar a IA. Reações a eventos importantes furam a fila e não ocupam vaga. Quem tem a vez ganha um anel dourado no mapa.
- **Conversas só com motivo:** o prompt pede motivo concreto; depois de uma conversa, os dois participantes ficam 3 min (sim, em 1x) sem puxar outra.
- **Parte 2: economia de gestão (opção B)**, e não de pano de fundo: produção, estoques e construções com efeito. O rei continua agindo só por meio das pessoas (decretos, ordens, poderes). Detalhes no design da parte 2.

## 9. Decisões tomadas por mim (Claude), para revisão do autor

- **Phaser** como engine de render, por ter tilemap, câmera e input prontos.
- **Vite** como servidor de dev, com proxy para Ollama e OpenRouter.
- **Visual:** pixel art top-down simples usando um pacote gratuito (CC0) como placeholder.
- **Três recursos** na v1: comida, ouro e madeira.
- **Livro-caixa declarado vs. real**, como mecanismo de roubo e auditoria.
- **Elenco escolhido no início** entre candidatos gerados.
- **Fim de jogo** por deposição ou morte do rei, com crônica final.
- **Troca de modelo por NPC** no observador, para comparar modelos.
- **Teto de gasto** com fallback para o modelo local, com padrão de US$0,50 por sessão.
- **NPCs de fundo** testemunham, lembram fatos e espalham boatos por regras. Podem **ganhar mente** quando nomeados ou para substituir alguém.
- **O rei não anda pelo mapa.** Conversas privadas não vazam sozinhas, audiências e atos públicos são vistos. O chat funciona com o jogo pausado.

## 10. Deixado para quem for construir

- A lista exata de tipos de ordem e de alavancas da v1 (os exemplos da seção 8.9 servem de ponto de partida).
- Valores exatos: intervalos de pensamento, raios de visão, efeitos numéricos, preços e custos de construção.
- Texto exato dos prompts e o formato de resumo de memória.
- Layout do mapa e das telas.
- Escolha dos modelos específicos, conforme disponibilidade e preço na hora.
- Estrutura interna de código, desde que a simulação fique separada da UI e testável com o provedor falso.
