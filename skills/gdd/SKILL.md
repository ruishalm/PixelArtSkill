---
name: gdd
description: Escreve, revisa e mantém um GDD (Game Design Document) que serve de plano de execução, não de pitch. Use quando o usuário pedir um GDD, documento de design, "planejar o jogo", transformar uma ideia de jogo em plano, revisar ou atualizar um GDD existente, escolher entre premissas/mecânicas, definir vertical slice, ou escrever o CLAUDE.md/AGENTS.md (regras para agentes) de um projeto de jogo. Agnóstico de engine e gênero.
---

# gdd — Game Design Document que vira plano

Um bom GDD responde três perguntas: **o que é o jogo** (pilares), **o que ainda não sabemos** (questões em aberto, riscos) e **o que construir primeiro** (módulos em ordem + vertical slice). Tudo que não ajuda a responder isso é decoração.

## Tamanho e formato

- **Jogo pequeno ou primeiro rascunho:** um arquivo `docs/GDD.md` (ou `Docs/GDD.md`).
- **Jogo com muitos sistemas** (mais de ~6 áreas, ou o arquivo passou de ~30 KB): pasta `docs/GDD/` com um arquivo numerado por área (`01-visao-e-pilares.md`, `02-…`) e um `README.md` com data, versão do rascunho, autor, índice (arquivo → conteúdo) e as convenções de marcação. Questões em aberto ganham arquivo próprio, com o registro das já decididas no topo.
- **Pivô** (mudou o tema, o gênero ou o escopo): o `README.md` abre com uma tabela *Antes | Agora*, e o documento antigo fica marcado como histórico, nunca apagado nem misturado ao novo.

## Modos

| Pedido | Modo | Saída |
|---|---|---|
| "Quero fazer um jogo de…", "monta o GDD" | **Criar** | Entrevista curta → esqueleto → seções preenchidas |
| "Dá uma olhada no meu GDD" | **Revisar** | Checklist abaixo, com achados por severidade, sem reescrever o documento do autor |
| "Decidimos X", "mudou Y" | **Manter** | Fecha a questão em aberto, propaga a decisão para as seções afetadas, registra a data |
| "Escreve o CLAUDE.md / AGENTS.md do jogo" | **Regras de agente** | Ver [`references/agent-rules.md`](references/agent-rules.md) |

Esqueleto completo com orientação por seção: [`references/template.md`](references/template.md).

## Criar: o processo

1. **Entrevista curta (no máximo 8 perguntas, só as que mudam o documento).** Gênero e referência mais próxima; o que o jogador faz minuto a minuto; o que faz este jogo ser diferente; plataforma/engine; quem desenvolve (solo? arte própria?); restrições (IP, prazo, orçamento); o que já existe (código, assets, regras). O que o usuário não souber vira questão em aberto, não chute.
2. **Esqueleto primeiro**, com todas as seções aplicáveis do template e uma linha de intenção em cada. Mostre e só então preencha.
3. **Preencha na ordem que destrava decisões:** pilares → mecânica central (com números) → decomposição em módulos → vertical slice → riscos e questões. Narrativa, arte e conteúdo vêm depois, porque dependem do núcleo.
4. **Onde salvar:** no repositório do jogo (`docs/GDD.md` ou `docs/gdd/<jogo>.md`). Cabeçalho com data e autor. É documento vivo: versione no git.

## Princípios (o que separa um GDD bom de um pitch)

1. **Pilares testáveis.** 3 a 5 pilares, cada um com uma frase que permite dizer "isto viola o pilar". "Continuidade: entrar em combate não troca de modo" ou "Transformação física: todo progresso ecológico altera o mapa visível" são testáveis; "imersivo" não é.
2. **Referências com recorte.** Tabela *Referência | O que pegar | Fase*. O que não está na coluna "O que pegar" fica fora do escopo por padrão. Isso mata o "igual ao jogo X" vago.
3. **Mecânica central com números.** Probabilidades, taxas de fluxo/consumo, médias e consequência no ritmo (ex.: *"evaporação supera irrigação sem sombra → força criar bolsões protegidos"* ou *"~36% de acerto mantém a vez → ~1,6 ação por janela"*). Toda regra que altera balanço ou probabilidade passa por simulação antes de entrar; se não dá para calcular, diga o que precisa ser simulado.
4. **Proposta ≠ decisão.** Marque o status: *decidido*, *proposta*, *experimento*, *em aberto*. Nunca escreva uma proposta como se fosse decisão. Quando dois modelos disputam, o documento manda implementar atrás de uma interface trocável e não assumir nenhum.
5. **Opções com critério e teste barato.** Ao comparar premissas ou mecânicas: tabela de critérios lado a lado + o que pesa a favor de cada + um teste barato que decide (ex.: "escrever uma página com a primeira hora de jogo de cada opção"). Diga também até quando a decisão pode esperar ("não bloqueia o slice; prazo real é o início da fase de conteúdo").
6. **Contrato antes da arte.** O que precisa existir cedo são os campos dos dados (ex.: item = slot, efeitos, referência visual, ponto de encaixe; save = versão, estado persistente) e as convenções de nome, não os assets finais. Placeholder preso ao contrato certo vira asset real trocando uma referência.
7. **A lógica lê dados, não a apresentação.** Regras (cobertura, alcance, umidade, visão) saem do modelo de dados, nunca de meshes, sprites ou colisores. Trocar a arte não pode quebrar regra.
8. **Decomposição honesta.** Tabela *# | Módulo | Custo (P/M/G/GG) | Depende de | Observação*, na ordem de implementação. Custo relativo, nunca prazo em semanas. Nomeie explicitamente os 2–3 módulos de maior risco técnico.
9. **Diga onde está o gargalo.** Quase sempre é conteúdo (mapas, diálogos, encontros, receitas), não sistemas. Se for conteúdo, o GDD precisa prever ferramentas de autoria cedo e geração por templates/dados.
10. **Vertical slice mínimo + cenas de teste em ordem.** O primeiro marco prova o maior risco de design e nada mais. Cada cena de teste lista o que contém e as ferramentas de debug (forçar evento/clima/resultado, avançar tempo, reiniciar, log). O resto do jogo "só entra depois que X se provar divertido".
11. **Riscos com mitigação.** Tabela *Risco | Por que pesa | Mitigação*. Risco sem mitigação é questão em aberto.
12. **Questões em aberto como checklist.** `- [ ]` no fim do documento. Decisões em aberto são do autor; o agente pergunta, não decide.
13. **Adaptação de outra mídia** (jogo de mesa, livro, outro jogo): inventário do que já existe + tabela "elemento do original → ocorrências → tradução para o digital" + lacunas. Não reinvente o que a fonte já resolve.
14. **Restrições legais no topo.** IP de terceiros = projeto de fã, não comercial; mantenha o núcleo agnóstico (conteúdo em dados) para que um jogo com IP própria seja possível sobre a mesma base. Licenças de regras, de assets comprados e de animações também entram aqui, com o que precisa ser verificado antes de qualquer decisão comercial.
15. **Marque a autoria.** *Decidido (data)* é decisão do autor; *Proposta* ainda não foi aprovada; **[sugerido]** marca nome, lore ou fato do mundo criado por um agente, pendente de aprovação. Sem isso, invenção de IA vira cânone sem ninguém perceber.
16. **Fases que terminam numa pergunta.** Tabela *Fase | Conteúdo (módulos) | Pergunta*. Cada fase entrega um build jogável e responde uma pergunta de design ("irrigar e sombrear sustenta o loop por 20 minutos?"). Distinga o slice **horizontal** (um sistema, arte provisória) do **vertical** (todos os pilares juntos, com aparência perto da final, quantidades de conteúdo em tabela).
17. **Reuso do que existe.** Quando há código ou protótipo anterior: tabela *Parte | Estado | Reuso*, antes da lista de módulos novos.
18. **Base do gênero.** Liste o que o jogador do gênero espera sem que ninguém peça (atalhos, HUD clara, salvar/carregar, feedback de ação, tooltip de termos…), com estado de cada item. Toda tela nova é conferida contra essa lista.
19. **Referências por mecânica.** Em jogos grandes, a tabela de referências vira *Mecânica | Referência | O que pegar*: cada referência é o modelo de **uma** mecânica, não do jogo inteiro.

## Estilo de escrita

- Tabelas para comparar; listas curtas para regras; parágrafos só para explicar o porquê.
- Frases declarativas e específicas. Sem adjetivos de marketing ("épico", "imersivo", "revolucionário").
- Números com unidade e origem ("alcance 1 célula, provisório"; "evaporação 2%/ciclo, a simular").
- Um termo por conceito, definido na primeira vez (glossário se passar de ~10 termos).
- Cada seção começa com uma frase que diz o que ela decide.

## Revisar: checklist

Reporte cada item como **bloqueia** (impede começar o slice), **importante** ou **sugestão**. Elogie o que está bom em uma linha; o autor precisa saber o que não mexer.

- [ ] Pilares testáveis (cada um permite dizer "isto viola")?
- [ ] Referências com recorte e fase?
- [ ] Mecânica central tem números ou diz o que simular?
- [ ] Status de cada regra claro (decidido / proposta / em aberto)?
- [ ] Decomposição em módulos com custo, dependências e ordem?
- [ ] Riscos técnicos e de design nomeados, com mitigação?
- [ ] Vertical slice pequeno, focado no maior risco, com cenas de teste e ferramentas de debug?
- [ ] Gargalo (conteúdo vs sistemas) identificado e tratado?
- [ ] Contratos de dados (incluindo save/persistência) definidos antes da arte?
- [ ] Questões em aberto listadas, e nenhuma delas bloqueia o slice sem prazo?
- [ ] Documentos citados existem (compêndios, regras-base)?
- [ ] Escopo compatível com o time (dev solo × número de sistemas e de conteúdo)?
- [ ] Restrições de IP/legal tratadas (inclusive licença de assets comprados e onde o repositório está publicado)?
- [ ] Conteúdo criado por agente marcado como `[sugerido]`?
- [ ] Fases com pergunta de design e build jogável no fim de cada uma?
- [ ] O tamanho do escopo foi confrontado com o time? (Contar módulos G/GG. Se o número assusta, dizer.)
