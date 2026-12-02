# Reino IA

Um reino medieval em tempo real em que os súditos importantes pensam com um modelo de linguagem. Este é o **núcleo vivo** (plano 1): os NPCs vivem, percebem o que acontece, conversam entre si e decidem o que fazer. O modo observador mostra o que cada um está pensando.

Design: `docs/superpowers/specs/2026-12-01-reino-ia-design.md`

## Rodar

Precisa do Node 20 ou mais novo.

```bash
npm install
cp .env.example .env.local   # no Windows: copy .env.example .env.local
npm run dev
```

Abra o endereço que aparecer (normalmente http://localhost:5173).

## IA falsa e IA de verdade

Em `.env.local`:

- `VITE_AI_MODE=fake`: respostas prontas, sem gastar nada e sem precisar do Ollama. Serve para mexer no jogo.
- `VITE_AI_MODE=real`: usa o Ollama no seu PC e, se configurada, a OpenRouter.
- `VITE_AI_MODE=cloud`: usa só a OpenRouter, sem Ollama. Tudo vai para a nuvem, inclusive a rotina, então gasta mais.

### Só nuvem (sem Ollama)

1. Configure a OpenRouter como abaixo (chave e `VITE_CLOUD_MODEL`).
2. Coloque `VITE_AI_MODE=cloud` no `.env.local` e rode `npm run dev`.
3. Fique de olho no gasto na barra superior. Com 12 NPCs pensando, são cerca de 20 chamadas por minuto. Num modelo barato isso dá, por estimativa, entre US$0,30 e US$1 por hora. Ajuste `VITE_BUDGET_USD` (teto por sessão; ao atingir, os NPCs ficam só na rotina) e `VITE_CLOUD_PER_MINUTE` (com a fila cheia, os NPCs pensam com menos frequência).

### Ollama (modelo local)

1. Instale em https://ollama.com/download.
2. Baixe o modelo: `ollama pull qwen3:8b`
3. Confira: `ollama list` deve mostrar `qwen3:8b`.

O jogo fala com o Ollama em `http://localhost:11434`. Para mudar, use `OLLAMA_URL`. Para trocar de modelo, use `VITE_LOCAL_MODEL`.

### OpenRouter (nuvem, opcional)

1. Crie uma chave em https://openrouter.ai/keys e coloque em `OPENROUTER_API_KEY` no `.env.local`.
2. Escolha um modelo barato que aceite resposta em JSON em https://openrouter.ai/models e coloque o id em `VITE_CLOUD_MODEL`.
3. `VITE_BUDGET_USD` é o teto de gasto por sessão (padrão: 0.50). Ao atingir o teto, tudo vai para o modelo local.

A chave nunca vai para o navegador: o servidor de desenvolvimento (Vite) a injeta nas chamadas. Por isso o jogo precisa rodar com `npm run dev`, e `.env.local` fica fora do git.

Nesta versão, a nuvem só é usada se o Ollama estiver fora do ar. O chat com o rei e as ordens, que usam a nuvem, chegam no plano 2.

## Controles

| Tecla | Ação |
|---|---|
| Espaço | Pausar ou continuar |
| 1, 2, 3 | Velocidade 1x, 2x, 3x |
| O | Abrir ou fechar o observador |
| Arrastar | Mover o mapa |
| Roda do mouse | Zoom |
| Clique num NPC | Ver a pessoa no observador |

## Barra superior

- **Aviso vermelho**: Ollama fora do ar, teto de gasto atingido ou nenhuma IA disponível. Nesses casos os NPCs seguem só a rotina.
- **Local / nuvem**: se cada provedor está ligado e quantos pedidos esperam na fila. Com o PC sobrecarregado, os NPCs pensam com menos frequência, sem mandar a rotina para a nuvem.
- **US$**: gasto da sessão / teto.

## Testes

```bash
npm test
npm run build
```
