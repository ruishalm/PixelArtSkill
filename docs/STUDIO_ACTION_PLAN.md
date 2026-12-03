# Plano de Ação — PixelArt 3D Engine & Voxel 3D Studio

> Documento vivo de arquitetura e execução para evoluir o projeto de um mostruário hardcodado (`Vale Felino 3D`) para uma **engine 2.5D/3D Sprite-Stacking desacoplada** e um **Studio completo de navegador** (Editor de Mundo + Editor de Modelos Voxel + Exportador Autocontido).

---

## 1. Diagnóstico Atual e Arquitetura Alvo

### O que temos hoje (após modularização completa)
- **`src/engine/` (10 módulos compartilhados):** `00-math-noise.js`, `00-world-config.js`, `01-voxel-audio.js`, `02-slice-baker.js`, `03-terrain-sculptor.js`, `04-renderer.js`, `05-humanoid.js`, `06-fluids-weather.js`, `07-physics-movement.js`, `08-destruction-carry.js`.
- **`src/examples/terrain-world/` (`shell.html`, `terrain-world.css`, `01`..`07`):** avatar do gato, terreno, props, cachoeira e regras do mostruário *Vale Felino 3D* (pendurados nos eventos da engine: `onEngine`, `registerAvatarRenderer`, `setWaterFlowFallback`), gerado em `examples/terrain-world.html` + `examples/terrain-world.css` + `assets/voxels/voxel-data.js` por `scripts/generate_terrain_world.py`.
- **`src/studio/` (`shell.html`, `studio.css`, `00`..`03`):** Voxel 3D Studio completo (Editor de Mundo + Modelador Voxel por fatias + Publicador `.html` standalone), gerado em `studio/index.html` + `studio/studio.css` + `assets/voxels/props-data.js` por `scripts/generate_studio.py` (só engine + studio; não carrega nada do Vale Felino).
- **`src/examples/` (`room-3d/`, `cat-3d/`, `chicken-3d/`):** todos os demais exemplos também foram modularizados em `shell.html` + `.css` + `.js` + `assets/voxels/*-voxel-data.js`, gerados por `generate_mega_room.py`, `generate_html.py` e `generate_chicken_html.py`.

### Arquitetura Alvo (Separação Limpa)
```mermaid
flowchart TD
  E["src/engine/ (Núcleo Puro & Parametrizado)"]
  W["src/examples/terrain-world/ (Demo Vale Felino 3D)"]
  S["src/studio/ (Voxel 3D Studio: Mundo + Modelador)"]
  A["assets/voxels/ (Biblioteca Base RLE/Base-36)"]

  E --> W
  E --> S
  A --> W
  A --> S
```

### Política de Branches
- **`main` e `dev`**: permanecem intactas (estado estável do repositório/skill).
- **`dev-engine`**: refatorações puras de `src/engine/` e compatibilidade com `examples/terrain-world.html`.
- **`dev-studio`**: desenvolvimento do `Voxel 3D Studio` (`src/studio/`, `scripts/generate_studio.py`, `studio/index.html` e este plano).

---

## 2. Fase 1 — Desacoplamento Total do Núcleo (`src/engine/`)

**Objetivo:** eliminar qualquer dependência de `src/terrain-world/` no Studio e tornar o tamanho do mapa e a física 100% configuráveis.

### Passos
1. **Parametrizar o Grid do Mundo (`initWorldGrid`):**
   - Trocar constantes fixas (`const mw = 1080`, `const mh = 1080`, `HALF_GRID`, `WORLD_MIN/MAX`) por um estado mutável/configurável (`initWorldGrid(gridW, gridH, voxSize, zMin, zMax)`).
   - Recriar dinamicamente `hmap`, `matMap`, `biomeMap`, `cliffMask`, `shadowMask`, `noGrassMask`, `standableMap`, `cliffTopMap`, `pinnedMask`, além das grades de vento/correnteza (`FLOW_GRID_W = Math.ceil(mw / FLOW_GRID_STEP)`) e dos caches de fatias em `02-slice-baker.js`.
   - Suportar presets de tamanho nativamente:
     - **Micro Diorama:** `128×128` (`256×256u`, bake ultra-rápido)
     - **Diorama:** `256×256` (`512×512u`)
     - **Ilha / Fase Média:** `512×512` (`1024×1024u`)
     - **Mundo Aberto:** `1080×1080` (`2160×2160u`)
2. **Extrair Física & Fluidos Genéricos para `src/engine/`:**
   - Criar `src/engine/05-physics-core.js`:
     - Movimento de entidade/player (colisão com terreno, `AUTO_STEP_MAX`, deslizamento tangencial, pulo com coyote time e jump buffer, gravidade configurável).
     - Colisores de props genéricos (`PROP_COLLIDER_META` extensível em runtime).
     - Destrutibilidade genérica (HP, impacto, queda rígida/balanço e spawn de drops) + **sistema de pegar/carregar/arremessar itens (`carry/throw`)**.
   - Criar `src/engine/06-fluids-weather.js`:
     - Campo de vento (`sampleWind`, `injectWindImpulse`, grade pintável `customWindVx/Vy`, `ENGINE_TUNING.windMul`).
     - Campo de correnteza (`sampleWaterFlow`, deflexão Rankine-dipole em obstáculos, grade pintável `customFlowVx/Vy`, streaks e flutuabilidade de Arquimedes).
     - Autômato granular (areia/talus), difusão térmica de fogo (`fireCool`) e tecidos/bandeiras Verlet.
3. **Manter `Vale Felino 3D` 100% íntegro:**
   - `src/terrain-world/` passa a conter apenas a configuração específica do Vale Felino (8 biomas, NPCs, peixes, galinhas, falas do gato, HUD do mostruário).
   - **Critério de aceite:** `python scripts/generate_terrain_world.py` + `python tests/test_physics_invariants.py` passando **5/5 `OK`** sem regressão visual ou física.

---

## 3. Fase 2 — Studio de Mundo Independente, Proporções & Humanoide de Teste

**Objetivo:** desligar `src/terrain-world/` do Studio e transformar `studio/index.html` em um editor de mundos/dioramas de verdade.

### Passos
1. **Desligar `src/terrain-world/` de `scripts/generate_studio.py`:**
   - `generate_studio.py` passa a empacotar apenas `src/engine/*.js` + biblioteca base de assets (`assets/voxels/`) + `src/studio/*.js`.
   - Zero código de peixes, galinhas, HUD de biomas do Vale Felino ou pontes hardcodadas no Studio.
2. **Fluxo "Novo Projeto" (Modal/Barra):**
   - Escolher **Tamanho do Mapa:** `128×128 (Micro Diorama)`, `256×256 (Diorama)`, `512×512 (Médio)`, `1080×1080 (Grande)`.
   - Escolher **Base Inicial:**
     - `Plano Vazio` (grama em `Z=0`, sem props — modo 100% manual)
     - `Ilha Procedural` (relevo `fbm2d + ridgedFbm` com praia e água nas bordas)
     - `Terreno Continental` (colinas, vales e lagos internos)
   - Definir `WORLD_SEED` inicial.
3. **Proporções Reais & Avatares de Teste:**
   - **Humanoide Cru (Avatar Padrão de Teste):**
     - Modelo voxel limpo (cabeça, tronco, braços e pernas em fatias ou sub-partes articuladas) dimensionado em escala realista frente a portas, cabanas, árvores e toras (não gigante).
     - Animação de caminhada (passo/braços), pulo, golpe de quebra e pose carregando item.
   - **Gato (Avatar Alternativo):**
     - Escala padrão corrigida para **`0.45x`** (proporção realista de um gato ao lado de uma casa/humano), com slider de escala (`0.35x` até `1.2x`) no painel de Teste para quem quiser estilo chibi ou realista.
4. **Ações de Interação Separadas no Modo Testar:**
   - **Interagir — Quebrar (`Clique Esq` ou `F`):**
     - Atinge o prop destrutível à frente (árvore, pedregulho, tora, asset customizado com flag `destructible`), reduz HP, dispara partículas/som e gera drops físicos no chão.
   - **Interagir — Pegar / Soltar / Arremessar (`E`):**
     - Se mãos vazias: procura o item pegável (`pickable` ou drop de tora/pedra) mais próximo na frente do avatar e acopla acima da cabeça/mãos.
     - Se segurando item: solta suavemente (toque curto em `E`) ou arremessa na direção do olhar (segurar/apertar `F` ou `E` em movimento), reagindo à gravidade, terreno, vento e correnteza.
5. **Polimento das Ferramentas do Editor de Mundo:**
   - Adicionar **Redo (`Ctrl+Y` / `Ctrl+Shift+Z`)** junto ao `Undo (Ctrl+Z)`.
   - Atalhos rápidos de pincel (`[` e `]` para raio, `1..9` para ferramentas, `Espaço` no modo Editar para alternar rápido com Teste).
   - Seletor explícito de **Modo de Geração**: `Tudo Procedural` | `Híbrido (Fixo + Procedural)` | `Tudo Fixo (Manual)` com botão `Travar Tudo` / `Destravar Tudo`.

---

## 4. Fase 3 — Aba `🧱 Estúdio de Modelos Pixel` (Editor Voxel / Sprite-Stacking)

**Objetivo:** permitir que o usuário crie seus próprios props, itens pegáveis, estruturas e personagens pixel 3D dentro do mesmo `studio/index.html`, sem precisar de ferramentas externas.

### Passos
1. **Navegação por Abas na Topbar do Studio:**
   - **`🌍 Mundo`**: editor de terreno, fluidos, props e teste.
   - **`🧱 Modelador`**: editor de modelos voxel em fatias 2D empilhadas.
2. **Canvas de Edição por Camadas (`Z`):**
   - Dimensões suportadas: `16×16×16` (itens/objetos), `24×24×24` (personagens/props médios) e `32×32×32` (estruturas/árvores).
   - Slider + botões `▲/▼` para subir/descer fatia `Z`, com **Onion Skin** (camada `Z-1` visível semi-transparente abaixo para alinhar o volume 3D com precisão).
   - Ferramentas de pintura de fatia:
     - `✏️ Lápis` (voxel 1×1)
     - `🧽 Borracha`
     - `🪣 Balde (Flood Fill)`
     - `💉 Conta-Gotas`
     - `🪞 Espelho X` (simetria bilateral — essencial para personagens e móveis)
     - `📋 Copiar Fatia Anterior` / `⬆️ Duplicar para Z+1` / `🧹 Limpar Fatia`
3. **Editor de Paleta Indexada (Base-36):**
   - Paleta editável com cor `0` sempre transparente e até 35 cores sólidas (compatível 1:1 com o encoder Base-36/RLE da engine).
   - Presets prontos de paleta (Madeira, Folhagem, Pedra, Personagem/Roupas, Cozy Pastel).
   - Botão opcional de **Auto-Shading por Altura `Z`** (escurece sutilmente base e clareia topo).
4. **Preview 3D Giratório ao Vivo:**
   - Painel lateral renderizando o modelo em tempo real via `buildSliceSheet` + `stampModelSlice` (a mesma matemática de Sprite Stacking da engine).
   - Botão de **Auto-Girar**, arraste para orbitar `360°`, zoom e opção **"Comparar escala com Humanoide"** lado a lado.
5. **Propriedades de Comportamento & Biblioteca Dinâmica:**
   - Formulário compacto por asset:
     - Nome e ID do modelo
     - Categoria: `Prop Estático` | `Destrutível` (HP + drop) | `Item Pegável` | `Folhagem (Vento)` | `Fogo/Luz` | `Avatar de Teste`
     - Raio de colisão e escala padrão
   - Botão **`➕ Salvar na Biblioteca do Mundo`**: compila o `sliceSheet`, registra na paleta da Aba `🌍 Mundo` imediatamente e permite plantar no mapa (ou escolher como Avatar no modo Testar).
   - Importar / Exportar modelo individual no formato `.json` RLE compatível com `assets/voxels/`.

---

## 5. Fase 4 — Exportação de Projeto e Build Jogável Autocontido

**Objetivo:** fechar o ciclo de criação, permitindo salvar o trabalho em andamento ou publicar um diorama/jogo pronto.

### Passos
1. **Exportar / Importar Projeto Completo (`.voxelstudio.json`):**
   - Salva `version`, `gridW`, `gridH`, `voxSize`, `seed`, `generationMode`, `tuning`, `pinnedCells` (compactado em RLE), `windSparse`, `flowSparse`, `props` (fixos + procedurais se `Tudo Fixo`) e `customAssets` (todos os modelos criados no Modelador em formato RLE).
2. **Exportar HTML Autocontido (`🚀 Publicar .html`):**
   - Gera no próprio navegador um arquivo `.html` standalone contendo apenas o runtime mínimo (`src/engine/` + dados da cena exportada + avatar de teste escolhido + controles simples), sem sidebar de edição — pronto para abrir offline ou hospedar direto no GitHub Pages / itch.io.

---

## 6. Ordem de Execução & Verificação por Etapa

| Etapa | Entregável Principal | Verificação Obrigatória |
|---|---|---|
| **1A** | `initWorldGrid(w, h, vox)` em `src/engine/` | `terrain-world.html` gera `1080×1080` idêntico; teste em Node cria `128×128` e `256×256` sem erros |
| **1B** | `05-physics-core.js` e `06-fluids-weather.js` em `src/engine/` | `tests/test_physics_invariants.py` **5/5 `OK`** |
| **2A** | `generate_studio.py` sem `src/terrain-world/` + Modal Novo Projeto (tamanhos) | `node --check` saída `0`; alternar `256×256` ↔ `512×512` ↔ `1080×1080` sem travar |
| **2B** | Humanoide Cru + Gato `0.45x` + Ações `[Quebrar]` e `[Pegar/Soltar]` | Teste em modo Testar: cortar árvore, pegar tora, carregar, arremessar na água e ver boiar/derivar |
| **3** | Aba `🧱 Modelador Voxel` integrada à Biblioteca da Aba Mundo | Criar um prop/item no Modelador, salvar na biblioteca, plantar no mapa e interagir no modo Testar |
| **4** | Exportação `.voxelstudio.json` (com assets) + `.html` autocontido | Exportar cena, reimportar em aba limpa e abrir o `.html` exportado sem erros de console |

---

## 7. Status de execução

> Atualizado após a modularização completa do repositório e auditoria da suíte de testes (`tests/test_physics_invariants.py`, 11/11 testes passando com `node --check`, verificação de sincronismo dos HTMLs/CSS/JS gerados, integridade de links, redirecionamento de scripts legados e validação LF/UTF-8).

### Feito (cada item na sua branch, mergeado em `dev-engine` / `dev-studio`)
- **Grid configurável (parte da 1A):** `src/engine/00-world-config.js`; tamanhos 128 / 256 / 512 / 1080 escolhidos na carga (`?grid=N`), com seletor no Studio que recarrega a página. O Vale Felino continua em 1080.
- **Extração de física e fluidos (1B — `feat/engine-physics-split`):** `src/engine/06-fluids-weather.js`, `src/engine/07-physics-movement.js` e `src/engine/08-destruction-carry.js` extraídos de `src/terrain-world/05-physics-fluids.js` mantendo a ordem de carga dos `<script src="...">`.
- **Modularização completa de Studio, Exemplos e `index.html` (`refactor/modular-studio-files` & `refactor/modular-all-examples`):** nenhum HTML gerado tem CSS/JS/JSON inline gigante — `studio/index.html`, `index.html`, `examples/*.html` ficam `< 15 KB`, carregando `.css` externos, `assets/voxels/*-voxel-data.js` e módulos em `src/`.
- **Mundo limpo no Studio & polimento (2A + Fase 2 — `feat/studio-blank-world`):** flag `window.__IS_STUDIO__` no `src/studio/shell.html` pula `initOrganicWorld()`, `populateWorldObjects()`, `spawnPushableLog()`, `rebuildWaterfallBlocks()` e `createVerletChain()` do Vale Felino na carga do Studio; adicionados seletores de Base Inicial (`Ilha Procedural`, `Continental`, `Plano Vazio`) e Modo de Geração (`Tudo Procedural`, `Híbrido`, `Tudo Fixo`), botões `Travar Tudo` / `Destravar Tudo`, **Redo (`Ctrl+Y` / `Ctrl+Shift+Z`)**, atalhos `[` e `]` para raio do pincel, e colisão/sensor do avatar acompanhando `cat.scale`.
- **Escala do personagem (`feat/avatar-scale`):** `cat.scale` agora escala posições, alturas, sombra e balão; Studio usa 0.45 para o gato.
- **Ações (`feat/interact-pick-throw`):** `F` quebra (ou arremessa se carregando), `G` pega/solta drops. `E` não foi usado porque já gira a câmera.
- **Humanoide cru (`feat/humanoid-avatar`):** `src/engine/05-humanoid.js`, avatar padrão do Studio.
- **Publicar `.html` (`feat/studio-publish-html`):** HTML autocontido que abre em modo Testar; payload do projeto versionado (grid, avatar, `baseKind`, `generationMode`).
- **Modelador Voxel MVP (`feat/studio-modeler`) & Polimento (`feat/modeler-polish`):** editor por camadas Z (16/24/32), lápis/borracha/balde/conta-gotas, espelho X, onion skin, paleta editável com presets (Padrão, Madeira, Folhagem, Pedra, Personagem, Cozy Pastel), botão `Auto-Shading (Z)`, preview 3D girando, categorias (`decor`, `solid`, `destructible` com HP/drop, `pickable`, `foliage`, `fire`), salvar na biblioteca do mundo ("Meus Modelos"), importar/exportar modelo `.json` (compatível com RLE), modelos incluídos no projeto e no `.html` publicado.
- **Geradores Procedurais, Extrusão Z e Avatares Customizados (`feat/modeler-generators-and-custom-avatar`):** extrusão em pilha Z (1..10 camadas), gerador procedural de personagens (4 arquétipos + 6 cabeças) e 6 props em 1 clique (árvore, rocha, casinha, baú, cogumelo, espada) com variação por seed; categoria `avatar` com suporte a renderização e animação customizada no renderizador da engine e ferramentas de ataque (`swingTimer`/`equippedTool`).
- **UX 3 Colunas do Modelador, Topbar Limpa, Tree Studio Modular & Conversor 2D → 3D (`feat/tree-studio-2d3d-and-modeler-ux`):** `.world-only-top` oculta controles de mundo na aba Modelador, scrollbar discreta na topbar, `#modelerView` reorganizado em 3 colunas (ferramentas/paleta/salvar à esquerda, Fatia 2D + Preview 3D lado a lado no centro, sub-abas de geradores à direita), além da implementação completa da Seção 8.1 e Seção 8.2.

---

## 8. Suíte Modular de Árvores & Conversor Matemático 2D → 3D (Sem IA) — ✅ Implementado

Implementado em `src/studio/shell.html`, `src/studio/studio.css` e `src/studio/00-modeler-*.js` (`feat/tree-studio-2d3d-and-modeler-ux`):

### 8.1. Tree & Flora Studio Modular (✅ Implementado)
- **Troncos com bifurcação/trifurcação configurável:** seletor de ramificação (`1` tronco único, `2` bifurcado em Y, `3` trifurcado, `4` multi-galhos retorcido) com espessura (`1..5`), curvatura & raízes (`0..3`) e conicidade 3D.
- **Copas modulares:** seleção de geradores (`spheres` Nuvens/Carvalho, `cones` Camadas/Pinheiro, `weeping` Pendente/Salgueiro, `dome` Domo/Sakura, `none` Seca/Morta).
- **Switches de flores (%) e frutas (%):** distribuição estocástica na superfície externa da copa (`0..40%` flores, `0..30%` frutas).
- **Mini-paletas independentes:** 4 pickers (`Tronco`, `Folhas`, `Flores`, `Frutas`) que geram automaticamente a paleta sombreada dedicada no Modelador.

### 8.2. Conversor Matemático 2D → 3D ("3D-ização" sem IA) (✅ Implementado)
1. *Inflação por Transformada de Distância Euclidiana (EDT Inflation):* perfis `edt_blade` (Chanfrado / Lâmina com borda afiada de 1 voxel) e `edt_organic` (Orgânico / Arredondado com perfil elíptico) a partir da Vista Frontal 2D (desenhada, copiada da fatia Z ou importada de `.png`).
2. *Torno / Revolução 360° (Lathe):* rotação 360° da Vista Frontal em torno do eixo central Z para vasos, poções, cogumelos, colunas e chapéus.
3. *Interseção Ortogonal `Frente 2D × Lado 2D` (Visual Hull / Space Carving):* cruzamento de duas projeções ortogonais (`m2dFrontCanvas` × `m2dSideCanvas`) com seleção de cor pela superfície mais próxima e chanfro opcional nas 4 quinas extremas em seções `>= 4×4`, acompanhado de 3 silhuetas 2D de demonstração (`🗡️ Espada`, `🏺 Vaso/Poção`, `🧸 Bichinho Frente+Lado`).
- **Redirecionamento de scripts legados (`chore/project-full-audit`):** `scripts/generate_room.py` e `scripts/generate_full_3d_room.py` redirecionados para `generate_mega_room.build_mega_room()` para evitar sobrescrita monolítica acidental de `examples/room-3d.html`.

- **Studio 3Dish, export `.zip` & scripts (`feat/project-zip-and-script-injection`, `feat/3dish-branding`):** rebrand para *3Dish Studio*, API `window.ThreeDish`, exportação de projeto `.zip` com pastas de assets separadas e injeção de scripts de gameplay (preset *Blink 10u*).
- **Projetos na nuvem (Firebase):** login Google obrigatório no Studio servido via `http(s)` (`authGateOverlay`), 3 slots por usuário em `users/{uid}/projects/{slot1..3}` com `firestore.rules` validando dono, slot e schema (`payloadJson` ≤ 600 KB). HTML publicado (`__STUDIO_BOOT__`) e `file://` não exigem login. Se o SDK do Firebase não carregar (offline / CDN bloqueado), o gate é fechado e só o botão ☁️ fica desabilitado (`fix/studio-offline-auth-gate`).
- **Verificação em navegador (Chrome headless, 2026-11-28):** `index.html`, `studio/index.html` e os 4 `examples/*.html` carregam sem erros de console/rede; Studio percorrido (Mundo ↔ Modelador, Testar com WASD/pulo, Regenerar, Undo/Redo, Zoom, Projetos) sem erros, ~58 fps.

### Pendente / Observações
- **Login obrigatório (decidido):** sem modo "continuar sem login" online; só `file://`, HTML publicado e falha de carregamento do Firebase abrem sem login.
- **Login Google não testado ponta a ponta:** depende de domínio autorizado em *Firebase Auth → Authorized domains* (`ruishalm.github.io`).
- **Ícones emoji Unicode 13+ (🪣 🪵 🪨):** aparecem como quadrado vazio no Windows 10 (Segoe UI Emoji antiga) — trocar por emojis mais antigos ou ícones próprios.
- **1A (resize em runtime sem reload):** pendente. O desacoplamento de `generate_studio.py` está feito: `hmap`, `propModels` e o loop vivem em `src/engine/` (`00c-world-grid.js`, `02d-prop-models.js`, `03b-props.js`, `09-minimap-loop.js`) e o Studio não inclui mais `src/examples/terrain-world/`.
- **Verificação em navegador:** a suíte automatizada (`tests/test_physics_invariants.py`, 12/12, incluindo `tests/js/physics-real.test.js` e `tests/js/sample-valley.test.js` sobre o código real) valida packs, builds, sintaxe JS combinada, links, invariantes matemáticos em Node e execução real do Modelador 8.1/8.2; inspeção visual manual interativa segue recomendada após alterações de UI.

---

## 9. Leva Studio 3Dish (nov/2026) — ✅ Implementado na `dev`

Fluxo de branches a partir daqui: **cada feature num branch próprio → merge na `dev` → deploy manual em `studio-3dish-dev.web.app` → teste do dono → só então `dev` → `main` (prod `studio-3dish.web.app`), por comando explícito.**

- **Projetos:** Home só com projetos (3 slots na nuvem); editor só abre com projeto aberto; projeto = mundo + biblioteca de assets. Novo projeto pede só nome + slot.
- **Barras:** barra global (projeto, abas `#mundo` / `#assets`, Salvar Ctrl+S, Arquivo, conta) + barra contextual (Mundo: desfazer, 🌱 Gerar, ▶️ Testar/⏹ Parar com P; Assets: desfazer, 📚 Biblioteca, 🧥 Vestir, Usar no Mundo).
- **Mundo elástico:** tamanho livre 64..2048 (presets são atalhos) e bordas ±32/+128, preservando o mundo centralizado (transferência por IndexedDB + reload). Mapa sempre quadrado.
- **Salvamento binário:** mundo inteiro em gzip (`3DW1` + seções) em pedaços de 900 KB no Firestore (`projects/{slot}/chunks`); assets do projeto vão no mesmo binário (seção `assetsJson`). Sem Firebase Storage (exige plano Blaze).
- **Modelador:** desfazer/refazer (limitado por memória), traço sem buracos (Bresenham), espelho também no balde, sliders regeram ao vivo só se não houve edição manual, rampas OKLab com hue-shift, colisor/sombra pelo tamanho real do modelo, mão direita em −X, grade livre 8..64, EDT exato O(N²) (Felzenszwalb).
- **Personagens modulares + Vestir:** pipeline corpo → cabelo → chapéu → costas → mãos; assets gerados guardam a receita (`gen`); 🧥 Vestir regera um personagem base com peças soltas (rampas próprias de cabeça e costas).
- **Biblioteca global:** `users/{uid}/library` (offline: localStorage); ⭐ guarda um asset do projeto, ↙ traz para outro projeto. Corrigido vazamento de assets entre projetos.
- **Importar sprite / spritesheet (só cálculo):** detecção de grade (screenshots ampliados), remoção de fundo, quadros por componentes conexos, marcação Frente/Lado/Costas, casco visual ou inflação EDT, costas pela vista de costas ou por filtro de moda.
- **Escala do relevo fixa:** o tamanho do mapa muda a quantidade de terreno, não o tamanho das formas (antes um mapa 256 espremia o relevo do 1080, 4,2× mais denso).
- **Flora do projeto (fase 1):** 5 espécies padrão (uma por copa do gerador de árvores) × 3 variantes geradas uma vez cada; rotação/escala por instância; bosques por ruído de densidade + ruído de dominância por espécie + preferência de altitude; espaçamento mínimo por grade com jitter; teto de 400 árvores por 1080². Espécies salvas no projeto (`flora`); projeto antigo sem o campo mantém as árvores clássicas.
- **Void / ilhas flutuantes (fase 1):** `voidMask` (seção do binário + `void.runs` no .json); seção Void & Ilhas na barra do Mundo: 🕳️ pincel void, 🧱 restaurar, 🏝️ auto-ilha (oceano ligado à borda vira void), ♻️ limpar. Toggles por projeto: borda (ilha flutuante com rocha embaixo em meia resolução / corte seco), cair (cai até z −70 e reaparece / parede invisível), água na beira (cachoeira com spray / face lisa), fundo (céu / abismo com estrelas / cor livre).
- **Editor do Mundo enxuto:** à esquerda, coluna de 8 ícones (Relevo, Caverna, Pintar, Água, Void, Vento, Travar, Borracha; teclas 1–8) + painel de detalhes da ferramenta clicada (ações como toggle, inclusive as inversas; ações extras do grupo). **Shift troca para o par** (elevar↔rebaixar, escavar↔fechar, apagar↔restaurar chão, travar↔destravar, vento→limpar). **Pincel global** no pé do painel: slider (até 64) + campo numérico sem limite superior; `[ ]` em passos de ~10%. Barra direita com abas Objetos / Mundo (bordas & void, física, scripts) e botão de ocultar. Ícones SVG (`00a-icons.js`) no lugar de emojis nas barras do Mundo.
- **Desempenho de props (impostores):** cada prop estático é desenhado como uma imagem pronta por (modelo, ângulo em 256 passos, escala), em vez de ~50 fatias; vento aplicado na hora em faixas horizontais (mesma curva quadrática); cache LRU de 48 MB e no máximo 10 imagens novas por quadro (girar a câmera cai no desenho por fatias). Entidades desenhadas de trás para frente por objeto (jogador = grupo com fatias intercaladas). Medido com 40 árvores perto: 43–50 ms → 5,4 ms/quadro (vento forte 8,8 ms; girando ≈ antes); exemplo do mundo 30 → 60 FPS.
- **Acervo (fase 1):** painel grande sobre o mapa (botão Acervo na barra do Mundo e na aba Objetos): origens Projeto / Minha biblioteca / Padrões, tipos (Árvores, Construções, Pedras, Objetos, Itens, Personagens — pela receita do gerador ou pelo comportamento), busca por nome, miniaturas 3D, ações Usar no mundo (duplo clique), Adicionar ao projeto, Editar no modelador, Guardar/Remover na biblioteca; importar .json (asset, lista ou projeto exportado) e Sprite → 3D. 
- **Grupos (asset variável):** "Criar grupo" no Acervo a partir de um asset. Com receita (árvore, prop, personagem): faixas por parâmetro (números min–max, opções permitidas como chips, cores com "variar" + tom ±/brilho ±); sem receita: variantes de cor da paleta. Prévia ao vivo, "Sortear de novo". N variantes (2–12) geradas uma vez e determinísticas pela seed; cada colocação sorteia variante, rotação e escala. Salvo no projeto só como receita + faixas (grupo sem receita aponta para o asset do projeto: ~2 KB). Aparece no Acervo (Editar/Excluir grupo) e em Meus modelos.
- **Recipientes (família de props, ex-Baús):** gerador de *torno* — perfil raio(altura) base→barriga→gargalo→boca girado no eixo: vaso, ânfora, jarro, pote com tampa, garrafa (vidro), urna, caldeirão (pés), barril (aduelas + aros); mais baús, caixote, cesto (trançado + alça) e saco. Forma relativa ao tipo (barriga ±, gargalo %, boca %) + alças/tampa/faixas (padrão do tipo ou fixo), também como faixas de Grupo (um grupo mistura vaso/ânfora/urna/jarro). Cerâmica e vidro são destrutíveis. Chave interna `chest` mantida (assets antigos valem).
- **Casas modulares:** plantas I, L, C/U, T, cruz e pátio montadas por alas (alas laterais mais finas no C/pátio para sobrar o vão); andares 1–3 (reduz sozinho para caber); telhado por *mapa de altura* = máximo dos perfis das alas (2 águas, 4 águas, íngreme, abóbada, plano com ameias) — encontros de alas e empenas saem sozinhos; fachada por regra (porta na frente da ala principal, janelas por espaçamento longe dos cantos); paredes madeira/pedra/reboco/enxaimel e cobertura telha/palha/ardósia; anexos por chance: torre redonda (cone, domo, ameias), chaminé, varanda na porta, sacada. Escala fixa em voxels (pé-direito 28–35, porta maior que o personagem); a grade é calculada pela casa, até **96** (o resto do modelador segue até 64). Tudo vira faixa de Grupo (vila inteira de uma receita). As 4 casas clássicas continuam.
- **Escala real dos recipientes:** altura em voxels por tipo, relativa ao personagem (~27): barril 12–17, vaso 7–14, ânfora 11–18, jarro 6–11, pote 5–9, garrafa 4–9, urna 9–16, caldeirão 8–13, baús 8–13, caixote 8–14, cesto 6–10, saco 7–12, mesa 12–16; o slider de altura escolhe dentro da faixa e a grade é só a necessária. Antes o modelo crescia com a grade (barril em 64 ≈ 3× o de 24). Partes finas (paredes, alças) têm no mínimo 1 voxel.
- **Espalhar (pincel de dispersão, tecla 9):** *Misturas* salvas no projeto (criar, renomear, excluir) com itens e pesos — Grupos, assets do projeto e Padrões; densidade (por 1000 u², multiplicada pela força do pincel), espaçamento mínimo (pela pegada real de cada modelo), agrupamento por ruído, escala mín/máx, onde pode nascer (grama/areia/neve-pedra/caminho, inclinação máx; nunca na água ou void), aplainar o chão sob construções (mediana do disco + transição). Em cada pincelada cada item recebe sua cota pelo peso e as construções são postas primeiro (os pequenos preenchem os vãos); construções alinhadas a 0/90/180/270°. Cópias nascem travadas e marcadas com a mistura: Shift (ou "Apagar desta mistura") remove só elas; a marca sobrevive ao desfazer e ao salvar/abrir.
- **Cobertura do solo:** camada `coverMap` (binário + desfazer) com grama baixa, grama alta (4–7 px), capim/matagal (tufos 7–11 px com pendões), flores, seixos, chão limpo e automática; desenhada pelo mesmo mecanismo das pontas de grama (balança com o vento). Pincel na ferramenta Pintar (seção Cobertura, borda irregular; Shift = chão limpo); atualiza ao vivo em mapas até 512, nos maiores ao soltar. Flores: 6 paletas prontas + 3 livres (cores salvas no projeto; mudar a cor atualiza as já pintadas).
- **Arbustos + pincel de Vegetação (tecla V):** copa "Arbusto" no gerador de árvores (sem tronco: tufo de bolotas no chão; galhos = nº de bolotas, espessura = largura; flores/frutinhas valem). Flora ganhou 3 espécies de arbusto (Arbusto, Arbusto florido, Frutinhas, ~10–12 voxels) que entram como sub-bosque em volta das árvores no Gerar (projetos antigos recebem as 3 ao abrir). Pincel de Vegetação = mistura própria com as espécies da flora + grupos/assets de árvore do projeto (peso por espécie, densidade, espaço, grupos, escala, onde nasce); Shift apaga qualquer vegetação (inclusive a do Gerar).
- **Caminhos (tecla C):** estilos terra batida, cascalho, calçamento (pedras com rejunte desencontrado) e tábuas — guardados na camada de cobertura das células de caminho (`pathRGB` no motor). Largura = raio do pincel, borda irregular, leve aplainamento; tira cobertura e props pequenos do traço (arbustos, barris; árvores e casas ficam). Shift apaga o caminho (volta grama).
- **Biomas (tecla B + Gerar por zonas):** bioma = chão + cobertura (pesos por tipo, estável por célula) + Mistura do Espalhar (`bio_<bioma>`, criada na 1ª vez e editável — botão "Editar a mistura"). Floresta (grama, árvores densas + arbustos), Campina (grama alta + flores, árvores raras; paleta muda por região), Matagal (capim + arbustos densos), Pedregal (pedra + seixos + pedregulhos), Praia (areia + seixos + troncos). Pincel pinta tudo de uma vez (borda irregular; Shift apaga só os objetos do bioma). No Gerar: areia da beira → praia, picos/altura > 22/inclinação ≥ 3 → pedregal, resto por ruído de umidade → floresta/matagal/campina; a flora segue a zona (floresta 0,66, campina 0,035, matagal = arbustos) e uma passada própria põe pedregulhos no pedregal e troncos na praia. Projetos com árvores clássicas (legado) não são zoneados.
- **Ajustes de bioma (teste do dono):** densidade do Espalhar/Vegetação/Biomas virou *alvo por 1000 u² dentro do pincel* (passar de novo só completa, não acumula); árvores grandes espaçadas pela copa (dá para andar na floresta); floresta com chão de *folhiço* (nova cobertura, também no Pintar) e densidade 0,7; campina bem mais florida; praia com mais seixos e troncos raros; projeto com árvores clássicas usa pinheiro/cerejeira nos biomas; misturas de bioma antigas migram para as densidades novas; marcas de "travado" só aparecem com a ferramenta Travar.
- **Faixa vertical −64..256** (antes −6..66; nível do mar continua no 0): ~2,4 personagens abaixo do mar e ~9,5 acima. Fundo do mar só nas faces expostas (sem a margem de 2 sob a água; leito abaixo de −12 nem é desenhado — só a superfície); mar escurece com a profundidade (raso / fundo / mais fundo / abismo); borda do mapa e estacas de ponte não descem até o fundo do mundo; void com base rasa própria (`VOID_FLOOR_Z`). Renderer e picker usam a faixa real desenhada (`terrainZBottom/Top`), não o limite teórico. Física: reaparece só na água funda, no void ou caindo muito abaixo do chão (dá para entrar em buracos/cânions). Gerar: *Altura do relevo* (×1–×4) e *Profundidade do mar* (6–60), salvos no projeto; neve, pedregal e flora acompanham o relevo. Exemplo do mundo: 15,7 → 11,8 ms/quadro, memória +2%.
- **Chunks — fase 1 (desenho em blocos):** cada bloco de 64×64 células vira um atlas com seus níveis de altura (+16 de folga acima e 4 abaixo, +1 célula de sobreposição para não abrir emenda); só existem os blocos perto da câmera (LRU, teto 128 MB); o renderer gera os que faltam por orçamento de ~4 ms/quadro do centro para fora e pré-carrega um anel em volta; o pincel recalcula só o retângulo e cola nos níveis afetados do atlas. Medido no Studio, projeto 1080 (em regime): quadro parado 12,1 → 8,8 ms, pincel 46 → 19 ms, memória 158 → 57 MB (≤128 MB); andando média 9,1 → 11,8 ms com trancos ao gerar blocos novos (próximo: gerar blocos num Web Worker). `terrainPixel(z, x, y)` substitui a leitura das fatias inteiras nos testes.

## 10. Backlog / Ideias para o futuro

### Decisões já tomadas
- **O produto é o jogo exportado**, não o Studio. Toda feature tem que sair inteira no export e rodar fora do Studio; perda no export é bug, não limite.
- **IA:** evitar por enquanto. Quando entrar, **só um assistente geral** (mapa, assets, tudo) — não botões de IA por feature. Candidatos naturais quando chegar a hora: gerar vista lateral/costas de um sprite só de frente (alimenta o casco visual), separar partes do personagem (cabeça/braço/rabo) para dar profundidade própria a cada uma.
- **Login obrigatório** no Studio online (sem "continuar sem login").
- **Mapa quadrado:** formas livres virão pelo *void*, não por grid retangular (o motor usa um único `HALF_GRID` para os dois eixos em ~190 lugares).

### Próximas features combinadas
- **Export = jogo completo: concluído.** Formato único `3dish-game` (`project` + `world` = binário gzip em base64 com terreno inteiro, void, cobertura, assets e chunks editados do infinito). Arquivo → Exportar jogo: `.json` (o arquivo puro), `.html` (player com o jogo embutido, abre por `file://`, Worker de blocos montado num Blob), `.zip` (index.html + game.json + scripts/ + assets/ soltos). "Jogar versão exportada" abre o mesmo .html numa aba. Importar aceita o arquivo de jogo e o .json antigo; tamanho diferente recarrega no grid do arquivo (IndexedDB). O player é o motor + módulos do Studio sem Home/barras/nuvem e com a interface de edição escondida (`body.player`).
- **Abas Mapa | Construção | Jogo | Assets: concluído.** Mapa: relevo, caverna, pintar, água, bioma, caminho, void, vento, travar, borracha, Gerar, bordas. Construção: vegetação, espalhar, props, meus modelos, acervo. Jogo: regras, personagem, física, script legado. Atalhos de ferramenta e clique em prop trocam para a aba dona. Endereços `#mapa #construcao #jogo #assets`.
- **Regras do jogo + API `game` v1: concluído.** Aba Jogo, sem código: itens (cor, pilha, equipa ferramenta), coleta (Quebrar com F / Pegar com G → item × n; fontes: espécies da flora, destrutíveis, grupos, assets), receitas (ingredientes → item, "perto de" um objeto), mochila inicial. Com código: módulos JS (`export default function (game) {…}`) com eventos (start, stop, tick, key, break, pick, pickup, inventory, craft, use) e `game.player/world/items/inventory/crafting/gather/ui/fx/save/key`. No jogo: barra da mochila, I abre mochila + receitas. No jogo exportado o progresso (mochila + `game.save`) fica no localStorage; no Testar do editor começa do zero. `ThreeDish`/`VoxelEngine` continuam como apelido legado.
  - Próximos: ícone do item a partir de um asset; NPCs/diálogo e missões como tabelas; "interagir" (tecla dedicada) com objetos; rodar módulos de terceiros isolados num Worker (API por mensagens) se houver compartilhamento de mecânicas; o player ainda carrega o código do editor (modelador etc.) escondido — enxugar quando os geradores saírem dos módulos de UI.
- **Mundo infinito: concluído (fases 1–4).** Tipo de projeto escolhido no Novo projeto: **Mapa** (tamanho fixo) ou **Mundo infinito**. 1) desenho em blocos de 64×64 (atlas por nível, sobreposição de 0,5 célula nos dois eixos — sem linha na água translúcida); 4) blocos gerados num **Web Worker** (`src/worker/bake-worker.js`, cópia dos dados: tudo no `bakeTerrainSlices`, só o retângulo nos pincéis; resultado velho descartado por carimbo; pixels idênticos ao síncrono); 2) gerador por célula em coordenada absoluta (`genHeight`/`genTerrainRegion`, base `infinite` = continentes e oceanos por ruído de baixa frequência), zonas e flora por chunk (sorteio por seed + posição; nada atravessa para o vizinho); 3) **janela deslizante** de 9×9 chunks (grade 576) com origem flutuante `WORLD_OX/OY`: quando o foco (personagem ou câmera) sai do chunk central, dados e objetos deslocam, os blocos de desenho só trocam de índice, chunks que saem e foram editados (assinatura de terreno + objetos ≠ gerada) vão para a **loja**, os que entram vêm da loja ou são gerados (terreno pré-gerado em tempo ocioso; zonas/flora nos quadros seguintes). A loja é salva junto do mundo (seção `chunkStore`); relevo/mar ficam congelados no mundo. Zoom mínimo 0,7 no infinito. Medido (Studio): deslocamento mediano 15 ms (p90 24), andar 35 chunks e voltar = idêntico, reabrir = idêntico; Mapa 1080 andando pior quadro 107 → ~35 ms com o Worker, pincel 19 → 14 ms.
  - Limites conhecidos: desfazer é zerado quando a janela anda; NPCs/peixes que saem da janela ficam estacionados só na sessão; void/cachoeiras de borda não têm sentido no infinito (borda desligada).
- **Terrenos: concluído** (cobertura, arbustos + vegetação, caminhos, biomas). Próximos ganchos: ligar casas da vila com caminhos automáticos; paleta/espécies por bioma editáveis numa tela própria; pântano/neve/deserto. Depois: **Armas e ferramentas**, **Móveis**, escala real para Pedras e Plantas.
- **Armas e ferramentas: concluído.** Família por partes em escala real (1 voxel = 1u, humano ~28u): espada 13–17, espadão 21–26, adaga 7–10, machado 10–14, machado duplo 18–24, martelo 9–12, martelo de guerra 17–22, lança 28–34, cajado 24–28, arco 18–22, escudo ~12, picareta 12–15, pá 17–20, enxada 19–23, foice 22–26, vara de pesca 34–40. Partes: cabeça trocável, guarda (cruzeta/disco/nenhuma) e cabo 60–160%. Ficam de pé (pegáveis).
- **Móveis: concluído.** Família própria em escala real, frente para +Y (altura em voxels; humano ~28u): mesa 11–13 (tampo 18–28 × 11–15), mesa redonda 11–13 (Ø 12–18), cadeira (assento 7, encosto 13–15), banqueta 7–9, banco 7–8 (20–30 de comprimento), estante com livros 26–30, armário 28–31, cama (cabeceira 12–15, 30–32 de comprimento, solteiro → casal pela largura), balcão 14–16 (22–36), altar de pedra 13–16. A Mesa/Altar saiu de Recipientes. Detalhe liga veio das tábuas, ripas, livros, almofada, toalha e velas.
- **Barracas e tendas: concluído.** Família em escala real, entrada para +Y: banca de feira (altura 38–46, 30–46 × 14–18, balcão e toldo inclinado), tenda em A (28–36, com cordas e estacas), tenda cônica (38–50, Ø 30–44), pavilhão de mercador (44–56, 40–56², sanefa, mastro e bandeira), yurt (32–40, Ø 40–56, porta de madeira), carroça-barraca (rodas com raios, cobertura em arco, varal). Opções: cobertura listrada/lisa/remendada, aba em ondas/reta/franja, laterais abertas/amarradas/fechadas, mercadoria frutas/peixe/tecidos/potes/armas/nada. Pendente: colisor só nos postes/paredes (hoje pavilhão e banca bloqueiam a área toda), pano balançando com o vento, pincel "Bazar" (barracas em fileira ao longo de um caminho).
- **Espessura mínima 2: concluído.** Regra de construção para casas, barracas, móveis e baús: tudo que numa camada tem 1 voxel de espessura em X ou Y (pano, grade de sacada, ameia, travessa, diagonal) é engrossado para 2 voxels para dentro do modelo, mesma cor (`thickenThinWalls` no fim de `generateModularProp`). Ferramentas e plantas ficam de fora (lâmina fina é escala real).
- **Pontos de interação (fase 1): concluído.** Cada asset gerado ganha pontos pela receita (`INTERACT_META`): cadeira/banqueta/banco = sentar (banco com vários lugares), cama = deitar (casal: 2 lugares), estante = ler, armário/baú/caixote/barril/cesto/saco/pote/urna/caldeirão = abrir, balcão/banca/pavilhão/carroça = comprar, altar = orar, tendas/yurt = entrar, casa modular = porta. Perto aparece "F · Sentar" (F faz a ação no lugar de golpear); item pegável mostra "G · Pegar …"; sentado/deitado, andar ou pular levanta. Poses reais no humanoide (sentado com coxas/canelas; deitado com o rosto para cima) e o móvel entra no grupo de desenho do jogador. Sem ação definida: mensagem padrão (porta trancada, vazio, nada à venda…). API: evento `interact` (com `preventDefault()`), `stand`, `game.player.pose/stand()`, `game.interact.near/doNear/points/set`.
  - **Lojas, baús e textos (aba Jogo, sem código): concluído.** Lojas: nome, em qual objeto (asset, grupo ou qualquer banca/balcão), moeda (um item), linhas "vende item · preço" e "compra item · paga". Baús: em qual objeto e o que dá — uma vez por objeto no mapa (fica no progresso salvo). Textos: em qual objeto, quando (qualquer ação, ler, porta, entrar, usar, abrir, comprar), título e texto. Regra mais específica vence (asset > grupo > qualquer). Módulo JS que der `preventDefault()` assume antes da tabela. Eventos novos: `buy`, `sell`, `loot`. Corrigido: no Testar do editor salvar progresso apagava o próprio objeto salvo (baú dava itens de novo, `save.set` sumia).
  - **Vários mapas + portais: concluído.** Projeto = assets, grupos, flora, regras (compartilhados) + N mapas do mesmo tamanho de grade, cada um com terreno, objetos, nascentes, pontes, void, seed e portais próprios. Botão "Mapa ▾" na barra do Mapa: trocar, renomear, excluir, marcar início (⚑), novo mapa Interior (piso de tábuas no escuro, parede invisível, portal "Saída"), Plano ou Gerado. Aba Jogo → Portais do mapa aberto: posicionar clicando no mapa, destino (mapa + portal de lá), ativação Porta perto / F, Encostar ou Tecla F, "+ volta" cria/liga o portal de retorno no destino. F na porta de casa/tenda com portal a até 40u entra; chegada desarma o portal até sair de perto; tela escurece na troca. Em memória o mapa fechado guarda as listas vivas (objetos quebrados continuam quebrados); ao salvar/exportar os mapas fechados vão na seção `mapsPack` do binário e o mapa aberto segue no formato antigo (`payload.maps` = lista, atual, início, portais). Testar → Parar volta ao mapa que estava sendo editado; o jogo exportado começa no mapa de início. API: `game.maps.list()/current/start/go(id ou nome, portal)/portals()`, evento `map({id,name,from})`. Limites: mundo infinito não aceita outros mapas; projeto com vários mapas não muda de tamanho; interior sem paredes (monte com props).
  - Próximos: interior gerado a partir da casa (paredes + móveis); diálogo com NPC; avatar não humanoide só sobe no assento (sem pose); exemplo pronto "vila com loja" no botão de exemplos.
- **Futuro — interações com móveis e objetos** (depende da tecla "interagir" do backlog do Jogo): cada asset gerado ganha um ponto de interação na receita (altura do assento, para onde olha, onde deitar), sem configurar à mão.
  - Cadeira, banco e banqueta: sentar (animação + câmera parada); banco comprido aceita 2–3 pessoas.
  - Cama: deitar/dormir (passa o tempo, salva o progresso, recupera vida).
  - Armário, baú e caixote: abrir como mochila do lugar (inventário do recipiente).
  - Estante: ler livro (texto/diálogo definido na aba Jogo).
  - Balcão e barraca: loja (tabela de compra/venda na aba Jogo); mesa e altar: receitas que exigem estar perto (já existe o "perto de" nas receitas).
  - Armas e ferramentas geradas: equipar de verdade (hoje só machado/picareta fixos cortam e quebram).
- **Giro da câmera em passos de 45°: concluído.** Girar livre distorcia/serrilhava a pixel art em ângulos quebrados. Agora a câmera parada fica sempre num dos 8 ângulos: Q/E dá um passo de 45° por toque (~0,2 s, segurar repete), arrastar com o botão direito também anda em passos (~70 px = 45°); vale no editor e no jogo (`stepCameraTurn`/`snapTurn` em 07-physics-movement). Antes: casas giravam atrasadas enquanto o impostor do ângulo novo não ficava pronto (corrigido com prefetch + tolerância estrita).
- **Fachada com 3 voxels de profundidade: concluído.** A parede das casas é maciça; com janelas/porta/vigas só na casca de 1 voxel, a vista de cima achatada amostrava o miolo branco e a frente saía lisa. Agora o desenho da fachada vai 3 voxels para dentro.
- **Ideias vindas do Chickxel (editor de pixel art; licença só-uso, então nada de código dele — só a ideia, feita do nosso jeito):**
  1. **Limpeza dos impostores: concluído.** Com a câmera parando em 8 ângulos, cada prop vira imagem uma vez por ângulo e passa por limpeza: pixel solto some (pontilhado), buraco de 1 px é tapado e entra um contorno de 1 px escurecido por fora (`cleanImpostorPixels` em 04-renderer, chave `IMPOSTOR_CLEAN`). Montagem limitada a ~8 ms por quadro. Falta: contorno também no personagem/NPC (não usam impostor) e contorno entre partes (precisa de profundidade por pixel).
  2. **Conversor 2D→3D com vista de cima: concluído.** Modo "Esculpir 3 vistas": frente × lado × cima recortam o bloco e cada face da casca pega a cor da vista que olha para ela (pinta frente, lado e topo separados).
  3. **Importar modelo 3D: concluído.** Aba 2D→3D → "Importar modelo 3D": .glb/.gltf (cor do material, cor por vértice, textura) e .obj + .mtl + texturas; põe em pé, ajusta à grade, preenche o miolo e reduz para a paleta (até 35 cores). FBX: exportar como .glb.
  4. **Desenhar por vistas no editor principal: concluído.** O editor da aba Assets ganhou os modos Frente / Lado / Cima (além de Fatias). A frente desenhada vira bloco na hora, com espessura automática: Reto (largura do desenho), Redondo (cada linha gira na própria largura: círculo vira bola) ou Auto (redondo para partes parecidas com elipse); limite de espessura opcional. Lado e cima começam automáticos (fantasma do bloco visto dali); a linha/coluna em que se mexe vira desenho e esculpe: apagar recorta a forma automática sem perder o perfil, pintar fora dela engrossa reto. Cor por face. Falta: costas/baixo, rampas lisas por linha reta, formas 3D (esfera/cilindro) e "só cor".
- **Fila (atualizada):** 2) **Armas e ferramentas** (família geral, por partes: cabo + cabeça + guarda — espadas, machados, martelos, lanças, arcos, cajados, picaretas, pás, enxadas, foices, varas de pesca…) **com escala real**; 3) **Móveis** (mesa, cadeira, banco, estante, cama; a Mesa/Altar sai de Recipientes) com escala real; 4) escala real também para Pedras e Plantas (hoje ainda crescem com a grade).
- **Acervo + Grupos + Pincel de dispersão (aprovado):** *Acervo* = painel grande sobre o mapa (miniaturas, busca, filtros; origens Projeto / Minha biblioteca / Padrões / Importar), com a aba Objetos como atalho. *Grupo* = asset variável (receita do gerador + faixas por parâmetro: números min–max, escolhas, cor ± tom/brilho; N variantes geradas uma vez; salva só receita+faixas; asset editado à mão varia só rotação/escala/tom). *Pincel de dispersão* (ferramenta Espalhar) com *Misturas* salvas (entradas com peso, densidade, espaçamento, agrupamento, escala, filtros de material/inclinação; Shift apaga só a mistura; cópias nascem travadas; casas não se sobrepõem e podem aplainar o chão). Depois: o Gerar usa misturas por zona (substitui as espécies fixas da flora). Ordem: desempenho de props → Acervo → Grupos → Espalhar → flora por misturas.
- **Futuro — casas e vilas:** melhorar o gerador de casas; props procedurais no Espalhar; com 4+ casas, gerar **caminhos entre elas** e espalhar props escolhidos em volta (vila procedural).
- **Sem emojis no resto do Studio:** aba Assets (modelador), Home e menus gerados (Biblioteca/Vestir) ainda usam emojis; trocar por ícones SVG do mesmo conjunto.
- **Flora fase 2:** seção 🌳 Flora no popover Gerar (lista de espécies, peso, altitude, densidade, 🎲 rerolar variantes), espécie a partir de uma árvore do modelador (`gen`), 6ª copa **palmeira** (zona areia/praia).
- **Void fase 2:** recortar forma (elipse/retângulo com borda orgânica), inverter (crateras), cachoeira animada (hoje a cortina é estática + spray).
- **Spritesheet animada:** um modelo por quadro de animação + reprodução por quadros no motor (stepped animation); preset de layout "4 direções estilo RPG".

### Melhorias técnicas conhecidas
- **Pincel em escala global:** cada aplicação percorre todas as células do raio e re-assa o retângulo sujo; num mapa 1080 com raio que cobre tudo, ~1–5 s por pincelada. Se virar uso comum: aplicar por pincelada (não por movimento) acima de um raio, ou em blocos assíncronos.
- **Casco visual não enxerga concavidades** (IoU ~0,72 no teste com gabarito): com 4+ vistas, refinar por *space carving* fotoconsistente (remover voxels cuja cor não bate com nenhuma vista).
- **Vestir:** a cor de detalhe das duas mãos é compartilhada (paleta no limite de 36); peças editadas à mão não têm receita e não entram no Vestir.
- **Grade do modelador > 64 (96/128):** atenção ao limite de largura de canvas (~16384 px) na folha de fatias (`N × camadas`).
- **`studio/index.html`**: limite do teste subiu de 40 para 80 KB (o shell estava em ~39,8 KB). Interfaces dinâmicas continuam criadas por JS; markup estático pode ficar no shell.
- **Redimensionar o mundo sem recarregar** (1A) e desacoplar `generate_studio.py` de `src/terrain-world/`.

### Infra
- **Deploy automático:** o projeto Google Cloud proíbe chaves de conta de serviço; caminho recomendado é Workload Identity Federation (precisa `gcloud`). Hoje o deploy é manual (`firebase deploy --only hosting:dev` / `hosting:prod`).
- **Prod e dev compartilham o mesmo Firestore:** testes no dev gravam nos dados reais; considerar um database separado para dev. Regras são publicadas à mão e valem para os dois.
- **Emulador do Firebase** (precisa Java) para testar `firestore.rules` de verdade — hoje elas só são compiladas no deploy.
- **Ícones emoji Unicode 13+ (🪣 🪵 🪨)** aparecem como quadrado no Windows 10.
