# Reino IA — Ritmo, menu de personagens e moradias

Data: 2026-12-03. Pedido do autor ("os bonecos estão se movimentando demais e rápido demais… menu onde eu escolha nome/cargo… posição inicial deve fazer sentido… casas melhores para a corte e a realeza começa no castelo"). As decisões numéricas são do Claude.

## 1. Movimento
- Velocidade: **1,5 tile/s** (era 4) em 1x.
- `ir_a` passa a ter **permanência de 20 s de simulação** (1 hora de jogo) no local antes de a rotina decidir de novo.
- **Despertar escalonado:** cada NPC começa "descansando" por um tempo sorteado entre 2 e 40 s de simulação. Assim nem todos saem juntos.
- Timeouts acompanham a velocidade:
  - perseguir um alvo: **60 s**;
  - ir a um local: **90 s**;
  - espera de conversa: **60 s**.

## 2. Menu "Personagens"
- Botão na barra superior e tecla **P**. Abre um painel flutuante com busca (por nome, cargo, profissão ou local).
- Cada linha mostra nome, cargos (ou profissão) e onde a pessoa está, com "(dentro)" quando está escondida no modo telhados.
- Cada linha tem dois botões:
  - **Ficha:** seleciona em todo lugar e abre o painel do rei com a ficha;
  - **Observar:** seleciona e abre o observador nessa pessoa.
- Lista os NPCs com mente vivos, com a realeza e a corte primeiro. Também há um filtro "mostrar todos" que inclui o povo.
- Substitui a seção "Pessoas" do painel do rei.

## 3. Moradias e posição inicial
- Novo tipo de local **`mansao`**: três mansões no canto sudeste, cada uma com a casa chique do protótipo (telhado roxo, enxaimel, chaminé) e jardim. É um local fechado, como a casa.
- **Quem mora onde:**

| Quem | Onde mora |
|---|---|
| Chanceler, Barão Aldric, Lorde Severino | mansões 1–3 |
| Príncipe Rodrigo, Princesa Beatriz, servos do castelo | Sala do Trono (castelo) |
| Capitã Brunhilda, soldados | Quartel |
| Padre Anselmo, coroinhas | Igreja |
| carcereiro | Prisão |
| demais NPCs com mente | uma casa cada |
| demais NPCs de fundo | 3 por casa |

- **Posição inicial:** todos nascem num ponto sorteado **dentro** da própria moradia.
- **Casas:** menos casas são necessárias, e elas ocupam só as duas fileiras centrais. O canto sudeste fica para as mansões.
