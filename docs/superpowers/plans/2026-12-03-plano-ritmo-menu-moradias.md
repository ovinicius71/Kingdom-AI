# Plano: Ritmo, menu de personagens e moradias
> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans.
**Spec:** docs/superpowers/specs/2026-12-03-ritmo-menu-moradias-design.md
## Global Constraints
- Determinismo pela seed. Os testes existentes continuam passando (ajustar só os que dependiam dos valores antigos de velocidade e timeout, usando as constantes).
## Review Focus
1. Alguém indo a um local longe com 1,5 tile/s não desiste no meio (timeout de 90 s).
2. A realeza à noite volta ao castelo, e não para uma casa.
3. Mansões não se sobrepõem às casas nem aos lotes, e as portas delas são ligadas por caminho.
4. Busca no menu com acento ("tomé" acha "Tomé").
5. Menu aberto com o jogo rodando não engole cliques (HTML só muda quando mudam os dados).
### Task 1: Movimento (velocidade, permanência, despertar escalonado, timeouts)
### Task 2: Moradias (mansões, quem mora onde, nascer dentro de casa, layout das mansões)
### Task 3: Menu Personagens (view pura + UI + tecla P; remover seção Pessoas do painel)
