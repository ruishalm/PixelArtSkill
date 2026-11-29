# 6-Class Asset Taxonomy — Full Specification

> Reference for the `pixel-art-3d` skill. Read [`../SKILL.md`](../SKILL.md) first; the mandatory rules there take precedence.

## 6. Taxonomia e Arquitetura de Classes de Assets

Para garantir escalabilidade, integridade de arrasto e comportamentos autônomos sem bugs, todo elemento do mundo 3D pertence estritamente a uma das seguintes **6 classes oficiais**:

| # | Classe | Flag Canônica | Papel no Mundo 3D | Propriedades-Chave |
|---|---|---|---|---|
| 1 | **Character** | `isCharacter: true` *(alias legado: `isPet`)* | Qualquer personagem jogável, NPC, humano, animal ou criatura autônoma | `isCharacter`, `role`, `selfAngle`, `velocity`, estado de IA |
| 2 | **Fixed** | `isFixed: true` | Âncoras estruturais e cenográficas não arrastáveis | `isFixed: true`, `isMovable: false`, `category` |
| 3 | **Movable** | `isMovable: true` | Móveis e objetos reposicionáveis/rotacionáveis com filhos parentados | `isMovable: true`, `radius`, `selfAngle`, `children` |
| 4 | **Surface Prop** | `isProp: true` | Objetos menores apoiados em tampos, prateleiras ou suportes | `isProp: true`, `surface`, `offX`, `offY`, `liftZ`, `tier` |
| 5 | **Wall / Portal** | `isWallItem: true` / `isDoor: true` | Itens de parede, janelas e portas com hitbox 3D e culling direcional | `isWallItem: true`, `wall`, `isDoor`, `targetRoom` |
| 6 | **Foliage** | `isFoliage: true` | Vegetação reativa ao vento, colisão de entidades e acoplamento com fluidos | `isFoliage: true`, `rigidity` (`0..1`), `windScale`, `pushRadius`, `pushStrength`, `leafColors` |

### 1. Personagens / Characters (`isCharacter: true`)
- **Exemplos**: Humanos (jogador, aldeões, NPCs), criaturas, animais e pets (Popó, Pipoca, Pompom).
- **Propriedades Principais**: `isCharacter: true` *(compatibilidade legada: `isPet`)*, subtipos/papéis opcionais (`role`, `isHuman`, `isNPC`, `isCreature`, `isCat`, `isChicken`, `isChick`).
- **Comportamentos**:
  - **IA Autônoma & Máquina de Estados**: `idle`, `wander`, `walk`, `peck`, `sit`, `loaf`, `brood`, `sleep`, `perch`, `swing`, `interact`.
  - **Ciclo de Locomoção Biomecânica em 2 Fases**: Swing (avanço aéreo $+D$) e Stance (apoio no solo $-D$) sincronizados ao vetor de velocidade real (`theta = atan2(vy, vx)`).
  - **Poleiros & Superfícies**: Subida em superfícies elevadas (mesas `liftZ = 21`, estantes `liftZ = 61.5`, balanço de pneu `liftZ = 34`).
  - **Confinamento Infantil ("Bolinha")**: Personagens pequenos/filhotes vulneráveis (ex.: Pompom) são confinados aos limites do móvel onde sobem, sem risco de queda desajeitada.
  - **Migração Coesa entre Cômodos**: Ao mudar de cômodo via portas ou minimapa, os personagens se despedem com balões de fala e migram para o novo ambiente.

### 2. Móveis Fixos / Fixed (`isFixed: true`)
- **Exemplos**: Bancada contínua de ponta a ponta na Cozinha (com pia e fogão embutidos), Geladeira Retrô pastel interativa, Carvalho Centenário massivo no Jardim, Balanço de Pneu vertical ancorado, Canteiros de flores nas bordas perimetrais.
- **Propriedades Principais**: `isFixed: true`, `isMovable: false`, `category: 'furniture'`.
- **Regras no Modo Decoração**:
  - **Não Arrastáveis**: Não podem ser deslocados nem rotacionados pelo jogador no modo Decor, servindo como a âncora arquitetural do cômodo.
  - **Interatividade Especial**: Podem abrir modais dedicados (ex: Geladeira Retrô abre a lista de compras/post-its funcional estilizada como porta de geladeira pastel com ímãs).

### 3. Móveis Móveis / Movable (`isMovable: true`)
- **Exemplos**: Mesa de Jantar Quadrada grande, Cadeiras de Jantar, Sofá Aconchegante, TV Retrô central, Cadeira de Varanda rústica, Carrinho de Mão com flores.
- **Propriedades Principais**: `isMovable: true`, `category: 'furniture'`, `radius`, `selfAngle`.
- **Regras & Parenting Hierárquico Sincronizado**:
  - **Arrastáveis e Rotacionáveis**: Podem ser reposicionados e girados no modo Decor.
  - **Parenting Hierárquico Sincronizado (Regra de Ouro)**:
    - Qualquer móvel que sirva de base ou suporte para outros itens (ex: Mesa de Jantar é pai de 4 Cadeiras e da Fruteira; Estante de Livros é pai dos livros em cada prateleira).
    - **Ao arrastar ou rotacionar o móvel pai, todos os filhos se movem e giram juntos**, mantendo suas posições relativas (`offX, offY, liftZ, initialAngle`).
    - **Fórmula de Atualização dos Filhos no Drag do Pai**:
      ```javascript
      const rad = parent.selfAngle;
      child.x = parent.x + child.offX * Math.cos(rad) - child.offY * Math.sin(rad);
      child.y = parent.y + child.offX * Math.sin(rad) + child.offY * Math.cos(rad);
      child.selfAngle = parent.selfAngle + child.initialAngle;
      ```

### 4. Acessórios de Superfície / Surface Prop (`isProp: true`)
- **Exemplos**: Fruteira com maçãs/bananas/laranjas, bule de chá e xícaras de cerâmica, livros e tomos encadernados, luminária de cabeceira, vaso de plantas de mesa.
- **Propriedades Principais**: `isProp: true`, `surface: '<parent_id>'`, `offX`, `offY`, `liftZ`, `tier` (para prateleiras múltiplas).
- **Regras**:
  - **Snapping Inteligente de Superfície**: Possuem altura de repouso (`liftZ`) correspondente ao tampo do móvel de apoio.
  - **Deslocamento com o Móvel**: Permanecem colados ao topo do móvel mesmo durante rotações ou deslocamentos da mobília base.

### 5. Itens de Parede e Portas / Wall & Portal (`isWallItem: true`, `isDoor: true`)
- **Exemplos**: Portas de transição de cômodos com plaquinhas rústicas de batente, Janelas coloniais com cortinas e floreiras, Lousa de Cortiça com post-its coloridos funcionais, Quadros artísticos e Relógios de parede.
- **Propriedades Principais**: `isWallItem: true`, `wall: 'north' | 'west' | 'east' | 'south'`, `isDoor: true`, `targetRoom`.
- **Regras**:
  - **Hitbox 3D Projetada com Wall Culling**: Coordenadas de clique calculadas projetando os 4 vértices do quad 3D da parede na tela. Se a parede estiver de costas para a câmera (`Math.sin(turn) <= 0.05`), o clique é estritamente ignorado.
  - **Placas de Batente**: Cada porta renderiza uma plaquinha estilizada acima do vão com o nome do cômodo de destino.

### 6. Folhagem Reativa / Foliage (`isFoliage: true`)
- **Exemplos**: Arbustos floridos, juncos de rio, samambaias, canteiros densos, sebes e árvores flexíveis com copa reativa.
- **Propriedades Principais**: `isFoliage: true`, `rigidity` (`0..1`, onde `0` = muito flexível e `1` = tronco rígido), `windScale`, `pushRadius`, `pushStrength`, `leafColors` (paleta de folhas/pétalas soltas).
- **Regras & Física de Fatias**:
  - **Flexão Parabólica em Balanço (*Cantilever Slice Bend*)**: cada fatia $s_z \in [0, H - 1]$ desloca-se por $\Delta\mathbf{p}(s_z) = \big(s_z / (H - 1)\big)^2 \mathbf{b}$, mantendo a base (`s_z = 0`) 100% cravada no solo enquanto a copa enverga suavemente sem rotacionar ou borrar pixels.
  - **Mola Amortecida + Interferência (`WindField` & Entidades)**: a flexão $\mathbf{b}$ responde continuamente ao vento local $\mathbf{W}(x,y,t)$ escalado por `windScale * (1 - rigidity)` e ao empuxo radial $\mathbf{F}_{\text{push}}$ de personagens dentro de `pushRadius` (com intensidade `pushStrength`).
  - **Acoplamento Fluido ↔ Folhagem**: personagens abrindo caminho desprendem partículas (`leafColors`) para `particlesByZ` (advectadas por `WindField`), e pétalas que atingem `MAT_WATER` convertem-se em `floatingItems` levados pela correnteza `WaterFlow` até o ponto de escoamento (*Drain Sink*).

---
