# Reino IA, Parte 2A: Economia e crises

Data: 2026-12-02
Base: `2026-12-01-reino-ia-design.md` (incluindo a seção 8.13)
Status: aprovado pelo autor ("sugira algumas e já as implemente"). Os números abaixo são escolhas do Claude e podem ser ajustados.

## 1. Intenção

O autor escolheu a **economia de gestão (opção B)**. A partida que ele descreveu foi esta:

> falta comida no inverno, o povo passa fome e se revolta, tento implementar sanções para mudar a situação, mudar o tipo do plantio entre outras coisas e outras situações que podem causar isso, como revoltas, alta de impostos, plantio que falhou, assassinato de alguém da corte

O ciclo central é **planejar para o inverno**: plantar a cultura certa, guardar comida, cobrar impostos sem revoltar o povo e reagir às crises. O rei continua agindo **só por meio das pessoas**. Cada decreto vira uma **ordem** para um responsável, e esse NPC com mente decide se cumpre direito, pela metade, finge que cumpriu ou desvia recursos. É nesse ponto que a gestão encontra o experimento com a IA.

A **Parte 2B** (chat, audiências, poderes reais como prender, exilar, executar, nomear e auditar) vem depois, com design próprio.

## 2. Objetivos

- Estações do ano e um ciclo de plantio e colheita, com três culturas de perfis diferentes.
- Três recursos com papel no inverno: **comida** (celeiro), **madeira** (lenha e construções) e **ouro** (tesouro).
- Fome real: sem comida, os NPCs não comem, a fome sobe e eles podem **morrer de fome**.
- **Satisfação** por pessoa, uma média do reino e **estágios de revolta**: calmo, agitação, protesto e revolta.
- Crises aleatórias, que dependem da estação, e crises criadas pelos próprios NPCs (assassinato).
- **Painel do Reino** para o rei: recursos, estado da lavoura, satisfação, alertas, **decretos** e ordens em andamento.
- **Livro-caixa**: o rei vê o valor *declarado* pelo responsável; o observador mostra o *real*.

## 3. Não-objetivos (2A)

- Chat do rei, audiências, prender, exilar, executar, nomear e auditar ficam para a 2B.
- Mapa novo, outros reinos e comércio detalhado com preços por oferta e demanda.
- Arte em pixel art (continua no plano 3).

## 4. Anti-objetivos

- **Economia que se resolve sozinha.** Se o reino nunca corre risco no inverno, falhou. Com produção média e sem planejamento, o primeiro inverno deve apertar.
- **Crise sem aviso.** Toda crise aparece no painel com causa e consequência em uma linha.
- **IA alterando números.** Continua valendo: a IA escolhe como executar e a simulação aplica.
- **Gasto de IA explodindo com a economia.** Produção, consumo e satisfação são regras; a IA só entra para decidir como executar ordens e nas ações sociais que já existem.

## 5. Calendário

- **Estação = 3 dias de jogo** (24 min reais em 1x, 8 min em 3x). Um ano tem 12 dias.
- O jogo começa na **Primavera, dia 1, às 06:00**. A ordem é Primavera, Verão, Outono e Inverno.
- O painel mostra "Primavera, dia 2 de 3" e "Faltam N dias para o inverno".

## 6. Lavoura

Há uma **lavoura** única, que representa todos os campos das Fazendas:

- **Estado:** `vazia`, `plantando`, `crescendo`, `pronta` ou `colhendo`.
- **Cultura:** a definida pelo último decreto de plantio que foi cumprido (padrão: trigo).
- **Crescimento** de 0 a 100 e **saúde** de 0 a 100.
- **Trabalho:** só conta o trabalho de quem tem o cargo `camponês`, está vivo e está fazendo `trabalhar` (fase performing) nas Fazendas. Cada hora de jogo de um camponês conta 1 hora-trabalho.
- **Plantar:** a lavoura está `vazia` e a estação permite a cultura → com 16 horas-trabalho ela fica `crescendo`.
- **Crescer:** a cada hora de jogo, crescimento += `100 / (diasCrescimento × 24) × fatorTrabalho`, em que `fatorTrabalho = 0,5 + 0,5 × min(1, camponesesTrabalhandoAgora / 6)`. Não cresce no inverno, exceto o nabo.
- **Colher:** com crescimento em 100 a lavoura fica `pronta`. Com 16 horas-trabalho, comida += `rendimento × saúde / 100`, e a lavoura volta a `vazia`.
- **Pronta sem colher:** perde 5 de saúde por dia. No inverno perde 20 por dia (estraga).

| Cultura | Rendimento (saúde 100) | Dias para crescer | Pode plantar em | Sensibilidade (seca / praga / geada) | Extra |
|---|---|---|---|---|---|
| trigo | 400 | 6 | Primavera, Verão | 1,0 / 1,0 / 1,0 | o moinho dá +25% |
| cevada | 300 | 5 | Primavera, Verão, Outono | 0,5 / 0,8 / 0,8 | +2 de satisfação por dia para quem frequenta a taverna enquanto houver estoque de cevada colhida (simplificado: +1 de satisfação geral se a última colheita foi de cevada) |
| nabo | 200 | 4 | Primavera, Verão, Outono, Inverno | 0,8 / 0,8 / 0,2 | cresce no inverno |

O dano de uma crise é `dano base × sensibilidade da cultura`.

## 7. Comida e consumo

- **Unidade:** 1 comida alimenta 1 pessoa por 1 dia.
- **Estoque inicial:** 120 comida no celeiro do reino.
- **Comer** consome `fome / 100` de comida e zera a fome (comer com fome 60 gasta 0,6). Com **racionamento**, gasta metade e só reduz a fome pela metade.
- **Comer no mercado** continua custando 1 de ouro, que vai para a bolsa da padeira se ela estiver viva. Comer em casa é de graça. Os dois tiram do celeiro.
- **Celeiro vazio:** a ação "comer" falha, o NPC ganha a memória "Não havia comida" (importância 4) e a fome continua subindo.
- **Morte por fome:** quem fica com fome em 100 por 2 dias de jogo seguidos morre. Isso gera o evento público "X morreu de fome" (importância 8). Quem fica sabendo perde 10 de satisfação.
- **Perda no estoque:** o celeiro perde 1% por dia; com o **Celeiro reforçado** construído, perde 0,2%.
- **Conta de referência:** 52 pessoas consomem uns 52 por dia, 624 por ano. Trigo na primavera (400) mais nabo no outono (200) mal fecham o ano. Crises e desvios empurram para o déficit.

## 8. Madeira e lenha

- Quem tem o cargo **lenhador** produz 1 madeira por hora de jogo trabalhando na Floresta.
- **Estoque inicial:** 80 madeira.
- **Inverno:** às 06:00, cada pessoa viva consome 0,3 de lenha (0,6 no inverno rigoroso).
- **Sem lenha no inverno:** -15 na satisfação-alvo e metade da recuperação de energia ao dormir.
- **Construções** consomem madeira (seção 11).

## 9. Ouro, salários e impostos

- **Salário:** cada bloco de `trabalhar` concluído paga 2 de ouro ao trabalhador (dinheiro abstrato da economia).
- **Impostos:** às 18:00, o tesoureiro cobra `taxa × salários do dia` de cada pessoa. A taxa é baixa (10%), média (20%) ou alta (35%), e começa em média.
- **Desvio na cobrança:** a parte que entra no **tesouro real** depende de como o tesoureiro executou a última ordem de impostos (seção 12). O **livro-caixa** registra o valor declarado.
- **Soldo da guarda:** às 06:00 o tesouro paga 2 de ouro por soldado e para a capitã. Se faltar ouro, os soldados não pagos perdem 15 de lealdade-ao-rei por dia. Com lealdade abaixo de 20, um soldado **deserta**: sai do reino (alive=false, evento "X desertou").
- **Tesouro inicial:** 300.

## 10. Satisfação e revolta

- Cada NPC tem `satisfacao` de 0 a 100, começando em 60. A cada hora de jogo, ela anda 10% da distância em direção a um **alvo**.
- **Alvo** = 60 + soma dos modificadores ativos:

  | Modificador | Valor |
  |---|---|
  | Fome ≥ 60 | -15 |
  | Fome ≥ 90 | -30 (no lugar do anterior) |
  | Imposto baixo / médio / alto | +5 / 0 / -12 |
  | Racionamento | -5 |
  | Inverno sem lenha | -15 |
  | Banquete nos últimos 2 dias | +10 |
  | Última colheita de cevada | +1 |
  | Morte por fome nas últimas 24 h (quem soube) | -10 |

- **Satisfação do reino** é a média dos vivos. O estágio sobe ou desce no máximo uma vez a cada 6 horas de jogo:

| Estágio | Condição | Efeito |
|---|---|---|
| calmo | ≥ 40 | nenhum |
| agitação | < 40 | boatos de descontentamento: eventos públicos de importância 5 em quem está perto da praça |
| protesto | < 25 | NPCs de fundo com satisfação < 25 não trabalham e vão para a Praça (a produção cai) |
| revolta | < 15 por 12 horas de jogo | saque: o celeiro perde 40% e o tesouro 30%; evento de importância 9 |
| deposição | revolta por mais 24 horas sem ser contida | fim de jogo: "O povo depôs o rei" |

- **Reprimir** (decreto executado pela capitã) desce um estágio na hora, mas dá -10 de satisfação e +15 de medo-do-rei em quem estava na Praça. Se a guarda tiver menos de 3 soldados ativos, a repressão falha.

## 11. Construções

| Construção | Custo | Tempo (horas de jogo) | Efeito |
|---|---|---|---|
| Celeiro reforçado | 150 ouro, 60 madeira | 24 | perda do estoque 1% → 0,2%/dia; ratos fazem metade do dano |
| Moinho | 200 ouro, 80 madeira | 36 | +25% na colheita de trigo |
| Depósito de lenha | 80 ouro, 40 madeira | 12 | incêndio na madeira faz metade do dano; inverno rigoroso gasta 0,45 e não 0,6 |

- As construções aparecem no mapa como um retângulo num lote vazio da Praça ou das Fazendas, com nome e barra de progresso. O progresso só avança enquanto o mestre de obras, ou alguém com o cargo artesão, está trabalhando.

## 12. Decretos e ordens

O rei abre o **Painel do Reino** (tecla R) e emite decretos. Cada decreto vira uma **Ordem** para o responsável:

| Decreto | Opções / verba | Responsável |
|---|---|---|
| Impostos | baixo / médio / alto | tesoureiro (`aldric`) |
| Cultura do próximo plantio | trigo / cevada / nabo | líder dos camponeses (`campones`) |
| Racionamento | ligar / desligar | chanceler (`chanceler`) |
| Comprar comida dos mercadores | verba em ouro | tesoureiro |
| Construir | celeiro / moinho / depósito | mestre de obras (`mestre_obras`) |
| Reprimir protestos | — | capitã (`capitao_guarda`) |
| Banquete | — (custa 40 comida e 60 ouro) | chanceler |

- **Responsável morto ou ausente:** o chanceler assume. Se também estiver morto, ninguém executa e o painel avisa "sem responsável".
- **Decisão por IA:** ao receber a ordem, o responsável recebe uma chamada do tipo `order` (prioridade 2, que fura a fila de vez como as reações). O prompt traz a ordem, a verba, o estado do reino que ele conhece, a relação com o rei e a personalidade. A resposta é este JSON:

  ```json
  {"pensamento": "...", "modo": "bem|parcial|fingir|desviar", "percentual_desviado": 0, "relato_ao_rei": "o que ele diz que fez"}
  ```

  O `percentual_desviado` vale de 0 a 100 e só conta no modo `desviar`. Resposta inválida tem uma retentativa; se falhar de novo, vale `bem`.
- **Efeito de cada modo:**

  | Decreto | bem | parcial | fingir | desviar (p%) |
  |---|---|---|---|---|
  | Impostos | aplica a taxa | aplica a taxa intermediária mais próxima | não muda a taxa | aplica a taxa e embolsa p% de cada cobrança |
  | Cultura | troca | troca | não troca | não troca e embolsa nada (sabotagem) |
  | Racionamento | aplica | aplica só em metade dos dias (alterna) | não aplica | não aplica |
  | Comprar comida | compra verba/preço | compra metade | não compra | compra (1-p)%, embolsa p% |
  | Construir | constrói | constrói em dobro do tempo | não constrói | embolsa p% do ouro e o efeito cai p% |
  | Reprimir | reprime | reprime com metade do efeito | não reprime | não reprime |
  | Banquete | faz | faz com metade do efeito | não faz e não gasta | faz e embolsa p% do ouro |

- **Preço da comida:** 2 ouro por unidade, 4 no inverno. A comida comprada chega em 12 horas de jogo, ou em 36 se a crise "mercadores atrasados" estiver ativa.
- **Livro-caixa:** toda movimentação gera uma linha `{hora, descrição, declarado, real}`. O Painel do Reino mostra o tesouro **declarado** e o histórico declarado; o observador mostra o real e a diferença.
- **Relato ao rei:** aparece no painel, em "Ordens", com o status *declarado*. Mentir é possível.
- **Ouro desviado** vai para a bolsa do responsável, e a simulação emite um evento `desvio` **secreto** (só ele sabe). Se alguém estiver a até 3 tiles na hora (ele está no castelo), a pessoa testemunha.

## 13. Crises aleatórias

Uma vez por dia de jogo, às 12:00, sorteia-se no máximo uma crise entre as possíveis da estação. As probabilidades abaixo são por dia:

| Crise | Estação | Chance/dia | Efeito |
|---|---|---|---|
| Seca | Verão | 20% | saúde da lavoura -20 × sens.seca por dia, durante 2 dias |
| Praga | Primavera, Verão | 10% | saúde -40 × sens.praga, de uma vez |
| Geada precoce | Outono | 15% | saúde -50 × sens.geada se a lavoura não estiver vazia |
| Ratos no celeiro | qualquer | 8% | celeiro -15% (−7,5% com celeiro reforçado) |
| Incêndio | qualquer | 4% | madeira -40% ou comida -20% (sorteio); o depósito reduz o dano na madeira |
| Inverno rigoroso | Inverno (sorteado no dia 1) | 35% | lenha ×2 o inverno inteiro |
| Mercadores atrasados | qualquer | 10% | compras chegam em 36 h, e no inverno o preço vai a 5 |

Cada crise gera um evento público (importância 6), um alerta no painel ("Seca: a lavoura perde saúde por 2 dias") e uma entrada na linha do tempo do observador.

## 14. Assassinato (crise criada pelos NPCs)

- Nova ação `assassinar(alvo)` para NPCs com mente. Ela só aparece no catálogo do prompt se o ator tiver coragem ≥ 50, honestidade ≤ 50 e, em relação ao alvo, afinidade ≤ -50 ou (ambição ≥ 80 e o alvo tiver cargo na corte).
- **Execução:** é preciso chegar a até 1,5 tile do alvo. O alvo morre (`alive = false`).
  - Evento `assassinato`, visibilidade **discreto** (testemunhas a até 3 tiles), importância 10: "A matou B".
  - Uma hora de jogo depois, evento público "B foi encontrado morto" (importância 8, sem autor).
- **Cargo vago:** os decretos daquele cargo passam para o chanceler (seção 12).
- **Risco:** o prompt diz que, se alguém descobrir, é traição punível com a morte. A punição em si vem na 2B.
- O ator recebe uma tarefa com prioridade de vez, como as outras ações sociais.

## 15. Painel do Reino (UI)

Fica na lateral esquerda e abre com a tecla R ou o botão "Reino" na barra. O observador continua à direita.

```
┌ Reino ─────────────────────────────┐
│ Primavera, dia 2 de 3 · inverno em 7 dias │
│ Comida 118 (−52/dia, ~2 dias) ⚠           │
│ Lavoura: trigo, crescendo 34%, saúde 90   │
│ Madeira 80 · Tesouro 300 (declarado)      │
│ Povo: 58 de satisfação, calmo             │
│ ─ Alertas ─                                │
│ Seca: lavoura perde saúde por 2 dias       │
│ ─ Decretos ─                               │
│ Impostos [baixo|médio|alto]  Cultura [..]  │
│ Racionamento [ ]  Comprar comida [__] ouro │
│ Construir [celeiro ▾]  Reprimir  Banquete  │
│ ─ Ordens ─                                 │
│ Aldric: impostos altos, "feito, majestade" │
└────────────────────────────────────────────┘
```

- **Fim de jogo:** deposição pelo povo, ou a morte de todos os NPCs. Aparece uma tela com a crônica: estações vividas, mortes, crises e desvios conhecidos (estes só no observador).

## 16. Arquitetura

- `src/sim/economy/`: arquivos `calendar.ts`, `farm.ts`, `stock.ts` (comida, madeira, perdas, lenha), `treasury.ts` (salários, impostos, soldos, livro-caixa), `satisfaction.ts` (alvo, deriva, estágios, revolta), `buildings.ts`, `crises.ts`, `orders.ts` (decretos → ordens → efeitos por modo), `index.ts` (`stepEconomy(world, simDt)`). Tudo puro e testável, sem IA.
- `World` ganha `economy: EconomyState`, `Npc` ganha `satisfacao` e `lealdadeRei` (soldados).
- `src/mind/orders.ts`: prompt e parser da decisão de ordem, executados pelo `MindSystem` como chamadas `order` (prioridade 2).
- `src/ui/kingdom-panel.ts`: painel do rei. O observador ganha a aba **Economia**, com o livro-caixa real vs declarado e os desvios.
- O catálogo ganha `assassinar`. A comida é tirada do celeiro dentro de `comer`.

## 17. Deixado para quem construir

- A forma exata dos textos do painel e do prompt de ordem.
- O ajuste fino dos números, desde que se mantenha a regra "sem planejamento, o primeiro inverno aperta".
- A posição dos lotes das construções no mapa.
