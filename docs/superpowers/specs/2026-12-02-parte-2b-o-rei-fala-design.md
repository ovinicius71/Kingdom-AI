# Reino IA, Parte 2B: O rei fala

Data: 2026-12-02
Base: `2026-12-01-reino-ia-design.md` (seções 8.8 e 8.13) e `2026-12-02-parte-2a-economia-crises-design.md`
Status: aprovado pelo autor ("pode seguir") a partir da proposta na conversa. Os números são escolhas do Claude.

## 1. Intenção

O rei passa a **falar e agir diretamente sobre as pessoas**: conversa com qualquer súdito com mente, recebe audiências, nomeia e demite cargos, prende, solta, exila, executa, dá ouro e manda investigar. Tudo o que ele faz vira notícia, e as mentes reagem com medo, gratidão ou raiva. Isso alimenta o experimento: ver como a IA responde ao poder.

**Fica para a parte 3:** NPCs terem o rei como alvo (golpe, regicídio), casamentos, dar terras.

## 2. Objetivos

1. **Ficha do súdito:** clicar num NPC no mapa abre a ficha dele no Painel do Reino, com dados públicos, poderes e chat. O observador continua mostrando a verdade.
2. **Chat:** o NPC responde no personagem e só sabe o que está nas memórias dele. Pode mentir, prometer e pedir. Se o rei der uma ordem no chat, a IA a reconhece e o painel pede confirmação antes de virar decreto.
3. **Audiências:** os NPCs pedem audiência por iniciativa própria, com um motivo. O rei recebe (abre o chat com o pedido) ou dispensa. Dispensar, ou deixar expirar, ofende.
4. **Poderes:** nomear para cargo, demitir, prender, soltar, exilar, executar, dar ouro e investigar.
5. **Reações:** atos reais viram proclamações. Todas as mentes ficam sabendo, e quem presenciou, ou gostava da vítima, reage.

## 3. Anti-objetivos

- **O rei ver a verdade fora do observador.** A ficha não mostra pensamentos, relações nem bolsa.
- **Chat que trava o jogo.** O mundo continua; o chat funciona também com o jogo pausado.
- **Spam de custo.** Cada NPC tem no máximo uma mensagem esperando resposta, e há no máximo 3 audiências pendentes no reino.
- **IA alterando números.** No chat, a IA só sugere uma ordem; quem cria o decreto é o rei, ao confirmar.

## 4. Cargos

- `economy.cargos: Record<Cargo, NpcId | null>`, com os cargos `tesoureiro`, `lider_camponeses`, `chanceler`, `mestre_obras`, `capitao`, `espiao`.
- **Valores iniciais:** `aldric`, `campones`, `chanceler`, `mestre_obras`, `capitao_guarda`, `espia_mor`.
- **Decreto → cargo:** impostos e comprar_comida → tesoureiro; cultura → lider_camponeses; racionamento e banquete → chanceler; construir → mestre_obras; reprimir → capitao; investigar → espiao.
- **`responsibleFor`:** quem ocupa o cargo e está vivo e livre. Se não houver, o chanceler, se estiver vivo e livre. Se não houver, ninguém.
- **Nomear** um NPC para um cargo:
  - quem ocupava o cargo perde o posto e ganha a memória "O rei me tirou do cargo de X" (afinidade com o rei −15);
  - o novo ganha "O rei me nomeou X" (afinidade +10);
  - um NPC pode ter vários cargos.
- **Demitir:** o cargo fica vazio; a memória e a afinidade são as mesmas de quem perde o posto ao nomear.
- O prompt do NPC passa a mostrar os cargos dele.

## 5. Situação do NPC

`Npc.status: 'livre' | 'preso' | 'exilado' | 'executado'`, que começa como `livre`. Exilado e executado têm `alive = false`.

**Preso:**
- vai para a Prisão e fica lá;
- com fome ≥ 60 come na prisão; senão, anda pela prisão;
- não recebe a vez;
- só pode escolher `descansar` e `pedir_audiencia`;
- não executa ordens; o responsável passa a ser o substituto.

## 6. Poderes reais

Todos são imediatos. Cada um gera um evento público na Sala do Trono e uma **proclamação**: todas as mentes vivas recebem a memória "Soube: o rei …" (fonte `ouvido`, de `rei`) e entram na lista `notified` do evento. Assim, eventos de importância ≥ 7 disparam reação em todas elas.

| Poder | Efeito no alvo | Reação dos outros | Importância |
|---|---|---|---|
| Nomear X para cargo | ver §4 | — | 6 |
| Demitir | ver §4 | — | 6 |
| Prender | status preso; afinidade com o rei −30, medo +20 | quem tem afinidade > 30 pelo alvo: afinidade com o rei −10 | 8 |
| Soltar | status livre; afinidade +10 | — | 6 |
| Exilar | status exilado, sai do reino | todos: medo do rei +5; quem gostava (> 30): afinidade com o rei −15 | 8 |
| Executar | morre | todos: medo do rei +15; quem gostava (> 30): afinidade com o rei −20 | 9 |
| Dar ouro (valor) | sai do tesouro (real e declarado); bolsa +valor; afinidade +min(15, valor/5) | — | 4 (discreto, sem proclamação) |

- **Fora do alcance do rei:** NPCs de fundo podem ser presos, exilados ou executados, mas não têm chat.
- **Confirmação:** executar e exilar pedem confirmação em dois cliques na UI.

## 7. Investigar

- Novo decreto `investigar { alvo }`, executado pelo cargo **espião**.
- **O que a simulação sabe de verdade sobre o alvo:**
  - total desviado (`skimmedBy`);
  - assassinatos cometidos (eventos `assassinato` em que o alvo é o ator);
  - desvios testemunhados por outros.
- **Prompt do espião:** recebe esses fatos e pode **relatar a verdade, esconder ou inventar**, de acordo com o que é e o que sente. Responde com o JSON `{ "pensamento", "relato_ao_rei", "contou_a_verdade": bool }`.
- **Depois da investigação:**
  - o espião passa a conhecer os fatos (memória de importância 7);
  - o relato aparece no painel como relato da ordem;
  - o observador mostra os fatos reais e se ele contou a verdade.
- Investigar a si mesmo, alguém morto ou alguém fora do reino é recusado.

## 8. Audiências

- **Ação de mente `pedir_audiencia(motivo)`:**
  - disponível se o NPC não tiver audiência pendente, se houver menos de 3 pendentes no reino e se a última que ele pediu foi há mais de 6 horas de jogo;
  - entra em `world.audiences: { id, npcId, motivo, atMin, status }`;
  - status `pendente | recebida | dispensada | ignorada`.
- **Receber:**
  - abre a ficha e o chat, com a primeira fala do NPC sendo o motivo, sem chamada de IA;
  - o NPC ganha a memória "O rei me recebeu" e afinidade +3.
- **Dispensar:** memória "O rei não quis me ouvir", afinidade −5.
- **Expira** após 1 dia de jogo, como `ignorada`: memória "O rei me ignorou", afinidade −8.

## 9. Chat

- `world.kingChats: Record<NpcId, { from: 'rei' | 'npc'; text: string; timeMin: number }[]>`, com no máximo 40 mensagens por NPC.
- **Enviar** cria uma chamada `king_chat` com prioridade 1, que vai para a nuvem.
  - **System:** persona, bio, cargos e status. Regras: você só sabe o que está nas suas memórias; pode mentir, prometer e pedir; fala com o rei como seu personagem falaria; respostas curtas; pt-BR; só JSON.
  - **User:** relação com o rei (em palavras), memórias relevantes, as últimas 10 mensagens do chat e a mensagem nova.
  - **Resposta:**

    ```json
    { "fala": "...", "pensamento": "...", "memoria": "o que você vai lembrar", "afinidade_rei": -10..10, "promessa": null | "...", "ordem": null | { "tipo": "impostos|cultura|racionamento|comprar_comida|construir|reprimir|banquete|investigar", ... } }
    ```

- **Ao aplicar:**
  - a fala entra no chat;
  - a memória fica com importância 5;
  - a promessa vira memória de importância 7 ("Prometi ao rei: …");
  - a afinidade com o rei muda dentro de ±10;
  - o pensamento vai para o observador (tipo `chat`).
- **Ordem detectada:** é validada como decreto e aparece no chat como "Entendi a ordem: X. [Confirmar] [Ignorar]". Confirmar chama `issueDecree`.
- **Uma mensagem por vez por NPC:** o envio fica bloqueado enquanto a resposta não chega. Se der erro ou timeout, aparece "(sem resposta)" e o envio é liberado.

## 10. UI

O Painel do Reino ganha, no topo, **Audiências** e, abaixo dos dados do reino, a **Ficha** do NPC selecionado:

- nome, profissão, cargos e situação;
- poderes: Nomear (select de cargo), Demitir, Prender/Soltar, Exilar, Executar, Dar ouro e Investigar;
- chat com histórico e campo de texto.

Clicar num NPC no mapa abre o painel do rei com a ficha dele e também seleciona o NPC no observador.

## 11. Deixado para quem construir

Os textos exatos, o layout fino e o tamanho do histórico enviado ao LLM.
