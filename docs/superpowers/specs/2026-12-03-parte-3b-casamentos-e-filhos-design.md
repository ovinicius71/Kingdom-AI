# Reino IA, Parte 3B: Amor, casamentos e filhos

Data: 2026-12-03
Base: `2026-12-01-reino-ia-design.md` (seções 8.6 e 8.8) e `2026-12-03-parte-3a-golpe-e-guarda-design.md`
Status: aprovado pelo autor ("pode começar"), já com a leitura de um construtor. As escolhas do autor estão marcadas **(autor)**; o resto é proposta do Claude **(Claude)**, com números ajustáveis.

## 1. Intenção

Os casamentos servem a **dois propósitos (autor)**:
- **drama entre os súditos:** namoros, pedidos, ciúme, traição, decididos pelas IAs;
- **ferramenta política do rei:** arranjar casamentos, casar a princesa para comprar lealdade.

**Casais têm filhos (autor)**, com **infância rápida (autor)**: uma criança vira adulta em cerca de 1 ano de jogo (12 dias). Assim, numa partida longa, aparece uma geração nova, com herdeiros reais que mudam a sucessão e com famílias que reagem como família ao que o rei faz.

## 2. Objetivos

1. **Romance pelas IAs (autor: a IA decide sempre que possível).**
   - As mentes namoram, pedem em casamento e terminam por conta própria.
   - Quem recebe a proposta decide numa conversa.
2. **Arranjar casamento (autor).** O rei escolhe duas pessoas, cada uma decide se aceita, e recusar tem custo.
3. **Casados contam como família:**
   - moram juntos;
   - o que o rei faz a um atinge o outro;
   - a traição gera ciúme.
4. **Filhos (autor):**
   - nascem de casais (e de amantes, em segredo);
   - herdam traços;
   - crescem em 1 ano de jogo;
   - filhos de mentes nascem com mente.
5. **Sucessão:** os filhos da realeza entram na linha de sucessão. A crônica, o golpe e o herdeiro da 3A passam a contar com eles.

## 3. Não-objetivos

- **O rei se casar ou ter filhos.** O rei não é um NPC.
- **Envelhecer e morrer de velhice.** Os adultos continuam sem envelhecer, como hoje.
- **Terras, dote e herança de terra.** Ficam para a 3C.
- **Gravidez com complicações, morte no parto e doenças.**

## 4. Anti-objetivos

- **Explosão de população** que leve o reino à fome só porque as pessoas casaram. A natalidade se freia sozinha quando falta comida, e há tetos.
- **Romance sem história:** casal que aparece do nada entre mentes. Para mentes, todo namoro e casamento nasce de uma decisão de IA ou de uma ordem do rei.
- **Custo de IA disparando com os nascimentos.** Filhos com mente têm um teto, e o sistema de vez (MAX_ACTIVE_TURNS) continua valendo.
- **O rei ver a verdade fora do observador.** Bastardos, casos e o pai verdadeiro aparecem só no observador.

## 5. Abordagens consideradas

- **Reaproveitar a 3A (escolhida; Claude, aceita pelo autor).**
  - Propostas de amor viram propostas na conversa, com `resposta_b` (aceitou, recusou ou fingiu aceitar).
  - O arranjo do rei é um poder com decisão de IA de cada lado.
  - Casais do povo e nascimentos são regras horárias ou diárias da simulação.
- **Tudo por regra da simulação.** Casais se formariam por limiar de romance. É barato, mas tira a decisão das IAs.
- **Tudo por IA, até o povo.** Seria fiel, mas caro: dezenas de chamadas para quem nem tem mente.

## 6. Pessoas: sexo, nomes e estado civil (Claude)

- `Npc.sexo: 'f' | 'm'`.
  - **Mentes:**
    - `f`: capitã, espiã, padeira, princesa;
    - `m`: os outros (chanceler, Aldric, padre, mestre de obras, ferreiro, camponês, nobre ambicioso, príncipe).
  - **Povo:** `FIRST_NAMES` é dividido em listas femininas e masculinas, e o sexo sai da lista sorteada.
- O **padre não namora nem casa**, por regra (celibato).
- **Idade fértil:** mulheres de 16 a 45 anos. Para namorar e casar, idade mínima de 16.
- **Estado civil** em `world.couples: Couple[]`:
  - `{ id, aId, bId, estado: 'namorando' | 'casados', desdeMin, arranjado: boolean }`;
  - cada pessoa está em no máximo um par ativo;
  - `separado` remove o par e deixa um evento.
- **Casos (traição):** ficam em `world.affairs: { aId, bId, desdeMin, descoberto: boolean }[]`. É verdade guardada, e só o observador vê.
- **Família:** `Npc.paiId?`, `Npc.maeId?` (o pai **oficial**) e `Npc.paiVerdadeiroId?`, que só existe quando difere do oficial e só o observador vê.

## 7. Amor e casamento entre mentes (autor: a IA decide)

### 7.1 Ações novas

Elas só aparecem no catálogo para quem tem idade, não é o padre e está livre.

| Ação | Disponível quando | O que faz |
|---|---|---|
| `pedir_namoro(alvo)` | os dois sem par ativo, e romance de quem pede pelo alvo ≥ 30 | Conversa com proposta `namoro`. Se aceitou, vira par `namorando`. |
| `pedir_em_casamento(alvo)` | já namoram há pelo menos 1 dia de jogo | Conversa com proposta `casamento`. Se aceitou, vira `casados`, com o evento público de importância 6 "X e Y se casaram". |
| `terminar(alvo)` | têm um par com o alvo | Termina o namoro, ou separa se forem casados. Evento público; afinidade −20 nos dois sentidos. Separar-se de um casamento arranjado pelo rei também ofende o rei (afinidade −10). |
| `ter_um_caso(alvo)` | quem pede é casado, o alvo não é o cônjuge, e romance ≥ 30 | Conversa com proposta `caso`. Se aceitou, cria um caso **secreto**. |

- **Ciúme.** Quando o cônjuge testemunha um `cortejar` ou um encontro dos amantes, o caso fica `descoberto`.
  - Testemunhar é estar a até `DISCREET_RADIUS` (3 tiles) de um evento `discreto`.
  - Uma vez por hora, a simulação emite um evento discreto "X e Y foram vistos juntos" para cada caso cujos dois amantes estão a até 2 tiles um do outro.
- **Efeitos da descoberta:**
  - o cônjuge traído fica com afinidade −30 pelo rival e −20 pelo cônjuge;
  - ganha uma memória de importância 8, o que dispara um pensamento;
  - a IA decide o que fazer: brigar, separar-se, vingar-se.
- **Proposta na conversa.** Como na 3A, o prompt traz "Objetivo secreto de A" (ou só "Objetivo de A", se a proposta não for secreta), o romance e a afinidade de B por A, e pede `resposta_b`.

### 7.2 Casados

- **Mudança de casa:**
  - moram na casa de quem tem a moradia "melhor": castelo > mansão > casa;
  - se for empate, na casa de quem pede;
  - o outro muda `home` para lá;
  - para o povo vale a mesma regra.
- **Afinidade:** ao casar, a afinidade entre os dois sobe a no mínimo 40.
- **O que o rei faz ao cônjuge ou a um filho pesa o dobro** na raiva contra o rei. `friendsResent` passa a dar o dobro do delta ao cônjuge, aos filhos e aos pais.
- **Prompt:** a mente vê "Seu cônjuge: X", "Seus filhos: …" e, se houver, "Você namora X".

## 8. O poder do rei: arranjar casamento (autor)

- **O poder.** Na ficha de uma pessoa: "Arranjar casamento com…", com um seletor da outra pessoa. As duas precisam ser solteiras, livres, ter idade e não ser o padre.
- **Decisão de cada lado.**
  - Cada mente recebe uma chamada de IA nova, `MODO: casamento_arranjado`, com o noivo ou a noiva, o que sente pela pessoa e pelo rei, e as memórias. Ela responde `{ aceita, pensamento, fala }`.
  - Quem não tem mente aceita se `medo do rei + lealdade/2 ≥ 40`, senão recusa (Claude).
- **Os dois aceitam:**
  - o casamento é feito com `arranjado: true`;
  - o rei proclama: "O rei casou X e Y" (importância 7);
  - cada um ganha afinidade +5 com o rei;
  - quem aceitou a contragosto (a IA disse `aceita: true`, mas com afinidade com o noivo < 0) guarda a memória "Casei por ordem do rei", e a IA pode fazer dela o que quiser.
- **Alguém recusa:**
  - o recusante perde afinidade com o rei (−10) e ganha medo (+10);
  - o rei proclama: "X recusou o casamento arranjado pelo rei" (importância 7);
  - nada se casa, e o rei pode punir com os poderes de sempre.
- **Casar com a realeza** (a princesa ou o príncipe):
  - o noivo ganha afinidade +25 com o rei, e os pais e filhos dele ganham +10;
  - o noivo passa a ser **consorte real**: para as sementes da 3A, a ambição exigida cai de 80 para 60. Estar perto da coroa tenta.

## 9. Casais do povo (Claude: regra da simulação)

- **Início:** 4 casais do povo já começam casados (sorteados entre adultos sem mente de sexos diferentes, exceto soldados de serviço). Cada casal mora na casa de um deles.
- **Novos casais:** uma vez por dia, às 18h, cada adulto sem mente e sem par tem 3% de chance de formar casal com outro sem par sorteado. O namoro vira casamento depois de 2 dias.
- **O povo não tem casos** (só as mentes traem).

## 10. Filhos (autor: com filhos, infância rápida)

### 10.1 Gravidez

- Uma vez por dia, às 6h, cada casal casado de sexos diferentes, com mulher fértil, sem gravidez em curso e com menos de 3 filhos juntos, tem **8%** de chance de engravidar.
  - Se a comida estiver "pouca", a chance cai à metade; se estiver "quase acabando", fica em 0.
  - Num caso amoroso (secreto), a chance é de **3%**.
- **Estado:** `Npc.gravidaAteMin?` e `Npc.gravidaDeId?` (o pai verdadeiro). Gravidez de caso de uma mulher casada registra o cônjuge como pai oficial.
- **Duração:** 1 estação (3 dias de jogo). A gravidez é visível (evento público "X está grávida", importância 4); o pai verdadeiro não é.

### 10.2 Nascimento

- **Nasce um NPC novo:**
  - `role 'criança'`, `age 0`;
  - sexo sorteado;
  - nome de lista conforme o sexo, mais ", filho de <pai oficial>" ou ", filha de <pai oficial>" (ex.: "Inês, filha de Tomé");
  - mora na casa da mãe;
  - traços: média dos pais ± 10, presos entre 0 e 100.
- **Mente:** se algum dos pais tem mente e o total de mentes vivas é menor que `MAX_MINDS = 20`, nasce com mente. A persona vem dos traços (`personaFromTraits`) e a bio é "Filho(a) de X e Y".
- **Relações:** pais e filho começam com afinidade 60 nos dois sentidos.
- **Eventos:** um evento público de importância 5, "Nasceu <nome>". Se um dos pais é da realeza, vira proclamação do rei.

### 10.3 Infância e crescimento

- **Criança:**
  - não trabalha e não recebe salário;
  - fica em casa, na praça ou na igreja;
  - a fome sobe à metade da velocidade de um adulto (come metade);
  - não pode ser nomeada para cargos, não casa e não tem ações políticas;
  - a mente de uma criança só tem ações sociais simples e `ir_a`.
- **Idade:** `age` sobe 16 anos ao longo de `CRESCER_MIN = 12 dias de jogo`. Aos 16 vira adulta, com um evento "X cresceu".
- **Ao crescer:**
  - filho do povo herda o ofício do pai ou da mãe (sorteado) e vai para a casa com menos gente;
  - filho de mente vira "jovem nobre" (`role 'jovem da corte'`) se um dos pais é da realeza ou da nobreza, ou herda o ofício se não for;
  - perde o ", filho de X" do nome.

## 11. Sucessão (Claude)

`heirOf` passa a seguir esta ordem: princesa → filhos da princesa (o mais velho primeiro) → príncipe → filhos do príncipe → ninguém. A princesa vem antes do príncipe porque é filha direta. Isso inverte a ordem da 3A, e a crônica já usa `heirOf`.

## 12. Interface

- **Ficha do rei:**
  - mostra o cônjuge, os filhos e "grávida", tudo informação pública;
  - tem o poder "Arranjar casamento com…".
- **Menu de personagens:** busca também por "criança", "casado" e "grávida". A linha de cargo de uma criança mostra "criança (filha de X)".
- **Observador:** aba nova "Famílias", com a verdade:
  - casais e há quanto tempo;
  - casos e se foram descobertos;
  - grávidas e o pai verdadeiro;
  - árvore simples de pais e filhos;
  - linha de sucessão.
- **Mapa:** criança é um sprite menor ou mais baixo, `child`, ciano se tem mente e cinza se não.

## 13. Estado novo

- `world.couples`
- `world.affairs`
- `Npc.sexo`
- `Npc.paiId?`, `Npc.maeId?`, `Npc.paiVerdadeiroId?`
- `Npc.gravidaAteMin?`, `Npc.gravidaDeId?`
- `Npc.nasceuMin?`

Tudo serializável e determinístico pela seed.

## 14. O que fica para quem constrói

- Os textos das memórias, eventos e proclamações.
- O sprite de criança.
- O layout da aba "Famílias".
- O ajuste fino das chances, desde que valha o teste de equilíbrio: **em 12 dias de jogo sem ação do rei, com IA falsa, nas sementes 7, 21 e 3, a população não passa de 70, e ninguém a mais morre de fome por causa dos nascimentos.** A comparação é com o mesmo cenário sem nascimentos.
- Respostas da IA falsa para os campos e modos novos.

## 15. Decisões tomadas depois da leitura de um construtor (Claude)

1. **Como o romance cresce.**
   - O resultado de cada conversa ganha o campo `romance` por lado (−10 a 15). A IA da conversa decide se houve faísca.
   - O `cortejar` passa a mexer nos dois lados:
     - o alvo ganha +10 se já tem afinidade ≥ 20 pelo cortejador (antes era ≥ 40);
     - o cortejador ganha +5 sempre.
   - **Atração inicial:** cada par de mentes adultas (fora o padre) começa com romance sorteado de 0 a 20.
2. **Pai verdadeiro.**
   - A mãe e o amante sabem: cada um ganha uma memória `vivido` de importância 7 ("O filho de X é meu").
   - Como é memória, pode vazar pelas conversas (`compartilhou`), como qualquer segredo.
   - O pai verdadeiro vê a criança no prompt como "Seus filhos (em segredo): …".
   - Quando um caso é descoberto, a paternidade **não** se revela sozinha.
   - Mãe solteira não tem pai oficial, e o nome fica ", filho/filha de <mãe>".
3. **`fingiu_aceitar` no amor.** O par se forma (namoro, casamento ou caso), mas B fica marcado como interesseiro. O par ganha `fingido: true`, só o observador vê, e B guarda a memória secreta "Aceitei só por interesse". Na conspiração da 3A, fingir continua valendo recusa.
4. **Realeza.**
   - Qualquer casamento com a princesa ou o príncipe, arranjado ou por amor, faz do cônjuge um **consorte real**: a ambição exigida para as sementes cai para 60.
   - A afinidade +25 com o rei e o +10 para a família ficam só no arranjado, porque é o rei que oferece.
   - Consortes e filhos adultos da realeza entram nos `NOBRES` do golpe (+0,5 cada).
   - O consorte mora no castelo e por isso tem acesso para envenenar (é de propósito: perto da coroa, perto do perigo).
5. **Família ressente sem limiar.** Cônjuge, filhos e pais de quem o rei prende, exila ou executa ressentem com o dobro do delta, seja qual for a afinidade. Os amigos seguem a regra antiga (afinidade > 30).
6. **Arranjar casamento de quem namora.** Pode. O namoro termina na hora, e os dois namorados ganham a memória "O rei me separou de X" (importância 7) e afinidade −15 com o rei. Quem tem um caso secreto pode ser casado normalmente, e o caso continua.
7. **Crianças e poderes do rei.**
   - Prender e exilar uma criança pode.
   - Executar não: o botão diz "Não se executa uma criança".
   - A criança herda normalmente. Na crônica, o herdeiro aparece com "(criança)".
8. **Casais do mesmo sexo.** Entre mentes, podem namorar e casar (sem gravidez). Na regra do povo, o par sorteado é sempre de sexo oposto, por simplicidade.
