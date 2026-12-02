# GDD — Oásis (título provisório)

2026-12-02 · Rafael (rascunho inicial via brainstorm)

> **Estado do documento:** rascunho vivo. Regras aprovadas estão marcadas como **Decidido**; números e sugestões de design estão marcados como **Proposta** ou **[sugerido]**; decisões pendentes estão em **Questões em aberto**.

---

## Visão e pilares

Jogo lento e contemplativo em voxel 3D (dezenas de horas de gameplay): o jogador começa sozinho em um terreno desértico e pedregoso com um único olho d'água mínimo. Ao cavar canais de irrigação, gerar resíduos orgânicos, adubar o solo e erguer as primeiras estruturas, transforma o microclima local, atrai fauna, recebe caravanas passantes e vê um vilarejo orgânico crescer ao seu redor — sem microgerenciamento dos moradores e sem obrigação de seguir um único ofício.

**Pilares**

- **Transformação física visível:** cada avanço ecológico (água, umidade, adubo, sombra, flora, fauna) altera o mapa voxel real; nada é apenas contador abstrato.
- **Autonomia do vilarejo:** moradores e caravanas têm rotina própria e reagem às condições do lugar (casa, água, comida, banca); o jogador cria condições em vez de dar ordens diretas.
- **Desafio ambiental pacífico:** sem combate obrigatório; o atrito do jogo vem do **clima e do ciclo da água** (seca, evaporação, tempestade de areia → sombra, irrigação, orvalho, chuva).
- **Liberdade de ritmo e ofício:** sem *game over* nem pressa; o jogador alterna livremente entre cavar canais, plantar, cuidar de compostagem ou fabricar itens/equipamentos para vender e usar.

**Restrições:** projeto autoral na engine **3Dish** (Canvas 2D *sprite stacking*, sem WebGL). Produto final é o jogo exportado (`.html` / `.zip` / `.json` no formato `3dish-game`), portanto todo sistema deve rodar fora do Studio.

---

## Referências

| Referência | O que pegar | Fase |
| --- | --- | --- |
| *Terra Nil* | Sucessão ecológica em estágios (solo morto → úmido → fértil → vida) e reação visual do mapa | Núcleo |
| *Stardew Valley* | Ritmo tranquilo de plantação, ofícios variados e rotina de vila | Núcleo / Pós-núcleo |
| *RimWorld* (modo pacífico) | Colonos autônomos por necessidade/ofício e caravanas visitantes que negociam | Pós-núcleo |

---

## Plataforma (Engine 3Dish)

**O que a engine já entrega (`00..08` + `07-game.js`)**
- Terreno voxel 3D, fluidos/água, areia/talus, vento, iluminação/dia e cavernas.
- Construção/edição de mundo, casinhas (`cozy_cabin`), bancas (`stall`), fogueira (`campfire`), baús, placas e ferramentas (`tool_hoe`, `tool_axe`, `tool_pickaxe`).
- Inventário, receitas, lojas, baús, coleta (`F` / `G` / `I`), save local (`game.save`) e API `game`.
- Criação de avatares e **slots de equipamento ao vivo** (`outfit`, `headgear`, `back`, `rhand`, `lhand`) com composição voxel em tempo real (`composeEquippedModel`).

**O que falta construir (módulos próprios / extensões)**
- **Camada de regras puras** (JS sem `window`/DOM/canvas, testável em Node com RNG com seed): simulação de umidade, fertilidade/adubo, ciclo da água/clima, sucessão vegetal e economia de caravana.
- **Módulos de mundo/render**: NPCs autônomos andando pelo terreno usando avatares + equipamentos; fauna simples reagindo ao bioma; render de estágios de plantação.

---

## Mecânica central: Ciclo da Água, Solo & Clima

**Status:** *Proposta* (números iniciais a validar no protótipo).

**Fluxo do loop ecológico**
1. **Irrigar:** jogador cava valetas ligando o olho d'água inicial (ou cisternas) a áreas secas.
2. **Umedecer:** células de água irradiam umidade no grid ao redor (`areia seca → areia úmida`).
3. **Adubar:** resíduos orgânicos (folhas secas, restos de colheita, cinza de fogueira, esterco) viram adubo; `areia úmida + adubo → terra fértil`.
4. **Proteger do clima:** sol forte e vento evaporam umidade exposta; plantar arbustos/árvores e cercas cria **sombra / quebra-vento**, reduzindo evaporação e segurando tempestades de areia.
5. **Mudar o clima local:** conforme a fração de área verde + espelho d'água do mapa sobe, tempestades de areia ficam mais raras e surgem **orvalho matinal → garoa → chuva**, recarregando nascentes e cisternas.

| Faixa de cobertura verde + água **[sugerido]** | Clima dominante | Efeito no mundo |
| --- | --- | --- |
| `0% – 15%` | Sol forte + vento seco + tempestade de areia | Alta evaporação; brotos sem quebra-vento podem ser soterrados por areia |
| `15% – 45%` | Brisa moderada + orvalho matinal | Evaporação cai; musgo/capim se espalha sozinho nas bordas úmidas |
| `45%+` | Chuvas leves periódicas | Cisternas enchem sozinhas; nascentes secas nas pedras voltam a correr |

**Consequência numérica:** no início, cada balde/valeta rende pouco se não houver sombra ou quebra-vento; isso incentiva crescer o oásis em **bolsões protegidos** em vez de tentar molhar o mapa inteiro de uma vez.

---

## Sistemas de jogo

### 1. Solo, Sucessão & Fauna Termômetro
- **Estágios do solo:** `Pedra/Areia seca` → `Úmida` → `Fértil` → `Gramado/Musgo`.
- **Sucessão vegetal:** capim resistente → arbustos/flores → árvores jovens → árvores maduras (soltam sementes ao redor).
- **Fauna por condição (sem spawn manual):**
  - Poça + capim → besouros, sapos, pássaros (trazem sementes aleatórias).
  - Flores → abelhas (aceleram frutificação).
  - Gramado + sombra → coelhos/cabras (geram resíduo orgânico natural).
  - Lago fundo + árvores → peixes e vagalumes à noite.

### 2. Clima & Equipamento Funcional
- **Capas, chapéus e armaduras leves** modelados no Studio e equipados nos 5 slots (`outfit`, `headgear`, `back`, `rhand`, `lhand`) passam a ter efeito prático **[proposta]**:
  - Chapéu/capa de areia reduz penalidade de lentidão/desgaste na tempestade de areia.
  - Roupas/ferramentas de ofício melhoram eficiência de irrigação, compostagem ou venda.

### 3. Vilarejo, NPCs & Caravanas
- **Moradores:** surgem atraídos por água + comida + casa disponível. Têm rotina simples (cuidar da roça, juntar gravetos, aquecer na fogueira à noite) e podem usar equipamentos da vila.
- **Caravanas:** chegam periodicamente pela borda do mapa; ficam acampadas por um tempo, compram/trocam itens da **Banca** do jogador (comida, artesanato, armadurinhas) e trazem sementes/receitas de fora. Se o vilarejo estiver acolhedor, 1 viajante pode pedir para ficar.

---

## Decomposição em módulos

| # | Módulo | Custo | Depende de | Observação |
| --- | --- | --- | --- | --- |
| 1 | Grid de Umidade & Fertilidade (puro JS) | M | — | Difusão de água, evaporação por sombra/vento, conversão de solo |
| 2 | Ciclo da Água & Clima Local (puro JS) | M | 1 | Estados de clima, tempestade de areia, orvalho, chuva |
| 3 | Sucessão Vegetal & Plantação | M | 1, 2 | Semente → broto → adulto; integração com `tool_hoe` |
| 4 | Compostagem & Resíduos Orgânicos | P | 3 | Restos → adubo aplicável no solo |
| 5 | Fauna Termômetro | M | 1, 3 | Spawn/despawn por estado do bioma; movimento simples |
| 6 | NPCs Autônomos & Rotina | G | 3 | Maior risco técnico: pathing leve em terreno voxel + tarefas |
| 7 | Caravanas & Banca de Vendas | M | 6 | Eventos de visita, trocas, recrutamento de morador |
| 8 | Efeitos Climáticos de Equipamento | P | 2 | Ligar `player.equips` às resistências climáticas |

---

## Vertical Slice mínimo (proposta)

**Objetivo:** validar se **transformar um vale seco usando água, sombra e adubo** é divertido por 15–30 minutos antes de construir toda a camada social.

**Cena de teste (`Vale Seco`):**
- Terreno pequeno/médio com 90% areia/pedra + 1 olho d'água + fogueira + baú inicial (enxada, sementes, adubo).
- Ferramentas de debug para teste rápido: forçar `Seca / Tempestade / Chuva`, avançar tempo (`×5`), inspecionar % verde e umidade.

---

## Questões em aberto

- [ ] **Nome oficial do jogo** (provisório: *Oásis*).
- [ ] **Relógio do jogo:** dia/noite contínuo sem punição ou ciclo de dias com dormir/descansar?
- [ ] **Ordem do 1º Vertical Slice:** começar por **(A) Ciclo da água + deserto ficando verde** ou **(B) Casinha + 1º NPC/caravana**?
- [ ] **Escala do terreno:** tamanho ideal do mapa inicial para equilibrar caminhada lenta e visão da transformação.
