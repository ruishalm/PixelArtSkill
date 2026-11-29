---
name: pixel-art-3d
description: Build 3D / pseudo-3D pixel art scenes, dioramas, characters, furniture, rooms, terrain and games in pure HTML5 Canvas 2D using Sprite Stacking with Python-generated voxel JSON slices (zero WebGL / Three.js). Use whenever the user asks for sprite stacking, voxel pixel art, rotatable 3D pixel art, cozy dioramas, voxel terrain/worlds, or works in the PixelArtSkill / 3Dish Studio repo. Covers squash camera, single 1px silhouette, wall culling, 6-class asset taxonomy, 1080×1080 organic terrain, 2.5D fluids and procedural destruction.
---

# pixel-art-3d

Engine and design rules for rotatable, interactive, procedural **3D Pixel Art** in **pure HTML5 Canvas 2D Sprite Stacking** (fake 3D from stacked 2D slices, zero dependencies, ~60 FPS).

## 0. How to use this skill (progressive disclosure)

This file holds the **mandatory rules**. Detailed specs live in `references/` — read only the file(s) the task needs:

| Task | Read |
|---|---|
| Modeling any asset in Python (`make_grid` / `fill_box` / `to_strings`, Base-36, RLE) | [`references/python-voxel-modeling.md`](references/python-voxel-modeling.md) |
| Projection, `drawStackObject`, silhouette pipeline, wall culling, hollow furniture, hi-res text | [`references/diorama-core-math.md`](references/diorama-core-math.md) |
| Classifying assets (Character / Fixed / Movable / Prop / Wall-Portal / Foliage) in detail | [`references/asset-taxonomy.md`](references/asset-taxonomy.md) |
| Interior rooms (living room layouts, wall furniture, minimap button) | [`references/interior-layouts.md`](references/interior-layouts.md) |
| Save/load decoration slots, LocalStorage → cloud | [`references/persistence.md`](references/persistence.md) |
| Natural landscapes (1080×1080 Pull-Chain terrain, geological kit, bridges, foliage physics) | [`references/terrain-organic.md`](references/terrain-organic.md) |
| Grid/block terrain, traversal, WASD, prop colliders, grass blades, 1:1 monumental scale | [`references/terrain-grid-props.md`](references/terrain-grid-props.md) |
| Wind/water/waves, destruction (`zCut`), buoyancy, fire, sand, ropes/cloth, seeded worlds | [`references/physics-fluids-destruction.md`](references/physics-fluids-destruction.md) |
| Gaussian Splatting / software rasterizer (legacy, only if explicitly requested) | [`references/legacy-paradigms.md`](references/legacy-paradigms.md) |

In the PixelArtSkill repo, the living implementation is `src/engine/` (+ `src/studio/`, `scripts/`); prefer reading the real code over re-deriving from docs.

---

## 1. Paradigm Selector

> [!CAUTION]
> **PADRÃO OURO OFICIAL E OBRIGATÓRIO DESTE PROJETO:**
> **Pure HTML5 Canvas 2D Sprite Stacking + Matrizes Voxel JSON geradas por scripts Python** é a **ÚNICA** arquitetura autorizada para dioramas, personagens, móveis, cômodos e terrenos 3D neste repositório.
>
> **PROIBIDO:** NÃO utilize Three.js, WebGL, shaders GLSL, `Canvas` 3D ou bibliotecas externas de renderização para este estilo. Zero dependências em runtime — tudo deve rodar diretamente em Canvas 2D puro (`imageSmoothingEnabled = false`) com fatias voxel JSON e integer upscaling.

| Requirement | Recommended Paradigm | Key Technologies |
|---|---|---|
| **Dioramas, personagens, cômodos, terrenos, mini-games e UI pixel art 3D (PADRÃO OFICIAL)** | **Sprite Stacking (OBRIGATÓRIO)** | Pure HTML5 Canvas 2D, OffscreenCanvas, Matrizes Voxel JSON (Python) |
| *(Legado / Opcional — NÃO usar por padrão)* Orbit 3D / GLTF importado | *Pixel-Art Gaussian Splatting* | Three.js, Spark, WebGL 2 *(Proibido no padrão oficial)* |
| *(Legado / Opcional — NÃO usar por padrão)* Câmera isométrica fixa | *Software Depth Rasterizer* | ImageData, Float32Array Z-buffer |

---

## 2. Paradigm 1: Sprite Stacking Engine (Canvas 2D)

Based on the architecture of `@nazim.builds` (Pixel Stack & Stack Farm).

### The Math & Drawing Loop
Each 3D object is composed of a series of horizontal 2D slices stacked along the Z-axis (slice 0 = base, slice N-1 = top).

```typescript
function drawStack(
  ctx: CanvasRenderingContext2D,
  sheet: CanvasImageSource,
  count: number,
  pos: { x: number; y: number },
  turn: number,          // object rotation in radians
  squash: number = 0.75, // camera tilt (1.0 = top-down, ~0.6 min)
  spacing: number = 1    // layer height lift in pixels
) {
  const w = (sheet.width as number) / count;
  const h = sheet.height as number;
  const rect = [-Math.floor(w / 2), -Math.floor(h / 2), w, h];

  for (let z = 0; z < count; z++) {
    ctx.save();
    // 1. Move to integer screen coordinates with height lift
    ctx.translate(Math.round(pos.x), Math.round(pos.y - Math.round(z * spacing)));
    // 2. Camera squash (vertical compression creating the oblique perspective)
    ctx.scale(1, squash);
    // 3. Rotate every slice around its center
    ctx.rotate(turn);
    // 4. Draw slice with nearest-neighbor sampling
    ctx.drawImage(sheet, z * w, 0, w, h, rect[0], rect[1], rect[2], rect[3]);
    ctx.restore();
  }
}
```

### Golden Rules for Sprite Stacking
1. **Camera Squash Factor**:
   - Default: `0.75`.
   - Never drop below `0.60`, or horizontal roofs become paper-thin and artifacted.
2. **Nearest-Neighbor Scaling Only**:
   - Set `ctx.imageSmoothingEnabled = false` on every canvas and buffer.
3. **Low-Res Offscreen Buffer + Integer Upscale (e Regra Obrigatória de Texto Hi-Res)**:
   - Never render 3D geometry directly to high-res display pixels.
   - Render the scene into an offscreen canvas (`lowCanvas`) at logical resolution (e.g. `270x480` for 9:16 mobile reels, `320x180`, `440x440`, or `480x300` for landscape/diorama).
   - Upscale onto the screen canvas by an integer multiplier (`x2`, `x3`, `x4`) with `imageSmoothingEnabled = false`.
   - Snap all entity coordinates to integer values (`Math.round`) inside the low-res buffer to stop subpixel jitter and shimmering.
   - **NUNCA Pixelizar Letras nem Balões**: É **proibido** desenhar balões de fala, textos ou emojis dentro do `lowCanvas` (`440x440` ou `480x300`) antes do upscale *nearest-neighbor* — isso pixeliza e borra as letras e pode cortar o balão atrás de paredes ou penhascos. Sempre use o padrão obrigatório **Overlay Pass Hi-Res** (ver snippet 5 abaixo).
   - **Regra de Viewport Responsivo 1:1 (Sem Distorção de Pixels)**: Nunca estique um `lowCanvas` de razão de aspecto fixa (`480x300`) diretamente para `window.innerWidth x window.innerHeight` — isso achata ou alonga pixels em telas quadradas, ultrawide ou celulares verticais. No resize, calcule uma escala inteira quadrada (`pixelScale = Math.max(2, Math.min(4, Math.floor(Math.min(viewW, viewH) / 260) || 2))`), dimensione `LOW_W = Math.ceil(viewW / pixelScale)` e `LOW_H = Math.ceil(viewH / pixelScale)`, configure `canvas.width = Math.round(viewW * dpr)` com `ctx.setTransform(dpr, 0, 0, dpr, 0, 0)`, escale para `LOW_W * pixelScale` por `LOW_H * pixelScale` mantendo **pixels 1:1 quadrados** em qualquer tela, e calcule o raio de culling dinamicamente (`Math.ceil(Math.hypot(LOW_W, LOW_H) / (TILE * 1.45)) + 5`).
4. **Single Silhouette Outline (Crucial Rule)**:
   - **NEVER outline individual slices** (this creates horizontal striped lines through the body).
   - Draw the finished stack into its own offscreen canvas.
   - Dilate the alpha mask by 1px (or draw 1px offset in 4/8 cardinal directions).
   - Fill the dilated silhouette with a dark outline color (e.g. `#3B2A20`, warm dark brown, never pure black).
   - Draw the original stack on top of the outline.
5. **Depth Sorting (Z-Order)**:
   - Never interleave slices from different objects.
   - Sort entire objects by their screen ground contact point `pos.y` (back to front).
   - Tie-break equal `pos.y` by `pos.x`, then by a persistent entity ID.
6. **Moving Entity Orientation & Directional Coherence**:
   - Entities must move strictly in the direction they are facing (no sideways crab-walking or moonwalking):
     - World velocity angle: `theta = Math.atan2(velocity.y, velocity.x)`.
     - When voxel model forward axis is $+X$, the 2D slice rotation angle on screen must match:
       ```typescript
       const totalAngle = theta + cameraTurn;
       ctx.rotate(totalAngle);
       ```
     - Never invert `cameraTurn` sign or introduce arbitrary $\pm \pi/2$ phase shifts without matching the voxel grid's forward axis.
     - Interpolate heading (`lerp` or angular difference) to produce smooth natural turns.

7. **Biomechanical Locomotion & Limb Cycles (No Treadmill Sliding)**:
   - For walking bipeds, quadrupeds, or birds, decompose each limb into a continuous 2-phase cycle:
     - **Swing Phase (No ar, $u \in [0, 0.5)$)**: Limb lifts off the ground at the back ($-D$) and arcs forward through the air to the front ($+D$):
       $$\text{offset}_X = -D + 2D \cdot (u / 0.5)$$
       $$\text{lift}_Z = \sin(\pi \cdot u / 0.5) \cdot H$$
     - **Stance Phase (No chão, $u \in [0.5, 1.0)$)**: Limb plants firmly on the ground ($\text{lift}_Z = 0$) and glides smoothly from front to back ($+D \to -D$) supporting body weight:
       $$\text{offset}_X = +D - 2D \cdot ((u - 0.5) / 0.5)$$
     - Right limb offset by half a period: $u_R = (u_L + 0.5) \pmod 1$.
     - Limb offsets on screen must project along the entity's facing vector:
       $$\text{screenOff}_X = \text{offset}_X \cdot \cos(\text{totalAngle}) \cdot \text{scale}$$
       $$\text{screenOff}_Y = \text{offset}_X \cdot \sin(\text{totalAngle}) \cdot \text{scale} \cdot \text{squash}$$

8. **Rigid Sub-Stack Articulation vs Slice Shearing**:
   - **The Shearing Trap**: In 2D horizontal sprite stacking, attempting to tilt or pitch a sub-mesh (such as a pecking head) by shearing slices horizontally ($x += h \cdot \sin\theta$) collapses the volume into an elongated, flat staircase/tube.
   - **The Solid Unit Rule**: Move sub-assemblies (head, ears, limbs) as **rigid solid blocks** by translating their entire slice sub-stack uniformly in local $(X_{\text{fwd}}, Z_{\text{down}})$:
     - The head plunges down to the ground to peck/eat while maintaining its 100% round, plump spherical 3D volume.
     - Body and feet stay completely still during isolated head gestures (pecking, nodding).

9. **Volume & Morphology: Adults vs Babies ("The Bolinha Principle")**:
   - **Never just scale down an adult mesh**: A baby animal (e.g. Pintinho Amarelinho) is morphologically distinct from a miniature adult.
   - **Baby Proportions**:
     - Monolithic spherical/ovoid silhouette ("bolinha") where head and body merge without a long neck.
     - Absence of mature secondary traits (e.g. ZERO red comb/crista on baby chicks; smooth rounded fluffy dome).
     - Higher eye-to-head ratio with shiny dark pupils and white specular highlights.
     - Stubby, rounded wing/ear bumps and miniature stick feet.
     - More energetic, bouncy waddle (`rollWobble` and `bodyBobZ` frequency $1.3\times - 1.5\times$ faster).

10. **Dynamic 3D Hitboxes for Wall and Movable Items**:
    - Interactive elements on walls (like corkboards, clocks, frames) move and rotate in 3D:
      - Project the 4 wall corners to screen: $p_1(x_w, y_0, z_0) \dots p_4(x_w, y_1, z_1)$.
      - Compute screen bounding box: `minX..maxX, minY..maxY`.
      - **Wall Culling Gate**: Check wall normal visibility (`Math.sin(turn) <= 0.05`). When a wall is facing away / culled, disable clicks immediately so invisible items cannot be clicked in empty space.
      - On `pointermove`, provide visual feedback (`canvas.style.cursor = 'pointer'`) when hovering inside the projected 3D bounding box.

11. **Baking Voxel Models in Code**:
    - Represent objects as a 3D grid `Volume(w, d, h)` of palette indices (`0 = empty`).
    - Use CSG primitives: `box`, `cylinder`, `cone`, `sphere`, `wedge`, `carve` (subtraction), `paint(fn)`, and `mirrorX`.
    - Bake 3 directional shades per material: Top (highlight), Light-facing side (mid), Shadow-facing side (dark).
    - Pre-render static stacks to offscreen canvases and cache them per camera angle.

> Python modeling template and the copyable diorama core math moved to `references/python-voxel-modeling.md` and `references/diorama-core-math.md`.

> Sections 3–4 (Gaussian Splatting, software rasterizer) are legacy and moved to `references/legacy-paradigms.md`.

## 5. Verification & Quality Checklist

Before completing any pixel art 3D implementation:

1. [ ] **No Subpixel Shimmering**: During slow camera movement or object rotation, do pixel edges remain completely crisp with zero blurring or shimmering?
2. [ ] **No Slice Striping**: Does every stacked object have a single continuous outer outline rather than visible horizontal slice lines?
3. [ ] **Palette Discipline**: Are all colors strictly snapped to a controlled 4-6 tone palette without intermediate gradient fuzz?
4. [ ] **Depth Sorting**: Do characters, trees, and buildings properly occlude each other based on ground Y coordinates?
5. [ ] **Integer Coordinates**: Are all render coordinates snapped using `Math.round` or integer shifts inside the low-res buffer?
6. [ ] **Reduced Motion Support**: Does the application respect `prefers-reduced-motion` by skipping fast tweens and excessive camera pans?

> Interior layout rules (Living Room L-Shape / Center-TV): `references/interior-layouts.md`.

## 6. Taxonomia de Classes de Assets (resumo)

Todo elemento do mundo pertence a **exatamente uma** das 6 classes oficiais. Especificação completa: [`references/asset-taxonomy.md`](references/asset-taxonomy.md).

| # | Classe | Flag Canônica | Papel |
|---|---|---|---|
| 1 | **Character** | `isCharacter` *(alias legado `isPet`)* | Humanos, NPCs, animais, criaturas; locomoção Swing + Stance, sub-stacks rígidos |
| 2 | **Fixed** | `isFixed` | Âncoras estruturais/cenográficas, não arrastáveis |
| 3 | **Movable** | `isMovable` | Móveis reposicionáveis com filhos parentados (`children`) |
| 4 | **Surface Prop** | `isProp` | Objetos sobre tampos/prateleiras, snap ao `liftZ` do pai |
| 5 | **Wall / Portal** | `isWallItem` / `isDoor` | Itens de parede, janelas, portas; hitbox desativada quando a parede é culled |
| 6 | **Foliage** | `isFoliage` | Vegetação reativa (`rigidity`, `windScale`, `pushRadius`, `pushStrength`, `leafColors`) |

## 7. Regra Canônica de Orientação e Rotação no Código

Para eliminar ambiguidades de móveis virados para a parede de costas para a câmera, adota-se esta convenção geométrica universal para todo o codebase:

### 1. Convenção do Slice Grid 2D
Ao modelar ou programar as fatias horizontais `grid[y][x]` de um voxel model:
- `y = 0`: **TRASEIRA (Back)** do móvel (costas de estantes, parte de trás da geladeira, encosto traseiro do sofá).
- `y = H - 1`: **FRENTE (Front)** do móvel (onde ficam portas, puxadores, ímãs, gavetas, telas de TV, rostos de personagens).
- `x = 0`: Lateral Esquerda.
- `x = W - 1`: Lateral Direita.

### 2. Relação com a Câmera Isométrica
- A câmera padrão do diorama utiliza ângulo `turn = -Math.PI * 0.25` (-45°).
- O ângulo total de rotação na tela é `totalAngle = selfAngle + turn`.
- **Com `selfAngle = 0`**, a face frontal (`y = H - 1`) aponta diretamente para o **Sul-Sudeste**, ou seja, voltada 100% para o interior da sala e para o observador/câmera!

### 3. Tabela Canônica de Orientação por Parede

| Parede de Fixação / Posição | Direção Desejada da Frente | Ângulo Canônico (`selfAngle`) | Resultado Visual |
|---|---|---|---|
| **Parede Norte (`y = -ROOM_R`)** | Voltado para o Sul / Interior da Sala | **`selfAngle = 0`** | Frente totalmente exposta para o jogador e centro do cômodo. |
| **Parede Oeste (`x = -ROOM_R`)** *(Modo Foco no Jogador)* | Voltado para o Sudeste / Câmera | **`selfAngle = 0`** | Portas, gavetas, ímãs e puxadores ficam visíveis em ângulo aberto para o jogador. |
| **Parede Oeste (`x = -ROOM_R`)** *(Modo 90° Perpendicular)* | Voltado para o Leste (+X, centro) | **`selfAngle = Math.PI / 2`** | Móvel fica alinhado estritamente perpendicular à parede Oeste. |
| **Parede Leste (`x = ROOM_R`)** | Voltado para o Oeste (-X, centro) | **`selfAngle = Math.PI / 2`** | Sofá e estantes olham para dentro da sala e em direção à parede Oeste. |
| **Parede Sul (`y = ROOM_R`)** | Voltado para o Norte (-Y, interior) | **`selfAngle = Math.PI`** | Móvel olha de volta para o fundo do diorama. |
| **Centro da Sala (Ponto Focal)** | Orientado ao ponto de interesse | Variável | Ex: TV Retrô no centro voltada para o Sofá (`selfAngle = -Math.PI / 2`). |

---

## 8. Questionário de Concepção de Novos Assets (Checklist Pré-Modelagem)

Antes de escrever qualquer código gerador de fatias (Python/JS) ou modelar um novo asset para o diorama, responda obrigatoriamente a este checklist de 8 perguntas:

1. **Qual é a Categoria Estrita do Asset?**
   - É um *Character* (humano, NPC, animal ou criatura), um *Fixed* (estrutural), um *Movable* (arrastável), um *Surface Prop*, um *Wall / Portal* ou uma *Foliage* (folhagem reativa)?
2. **Qual é o Voxel Budget e Dimensões do Grid?**
   - Dimensões exatas em voxels ($W \times D \times H$ fatias).
   - Altura por fatia (`spacing = 1` ou escalonado) e escala global do render (`scale = 1.4` a `2.0`).
3. **Onde está a Frente do Modelo?**
   - A frente (com gavetas, portas, puxadores, telas ou faces) está estritamente localizada em `y = H - 1` e as costas em `y = 0`?
4. **Qual é a Parede ou Ponto Focal e seu `selfAngle` Canônico?**
   - Onde o objeto nasce? Parede Norte (`selfAngle = 0`), Parede Leste (`Math.PI / 2`), Parede Sul (`Math.PI`) ou Parede Oeste (`0` ou `Math.PI / 2`)?
5. **Possui Hierarquia / Filhos Parentados?**
   - Ele carrega outros itens? Se sim, quais os offsets relativos (`offX, offY, liftZ, initialAngle`) de cada filho para que se movam em perfeita sincronia?
6. **Possui Superfície para Apoio de Props ou Characters?**
   - Qual a altura útil do tampo (`surfaceHeight` / `liftZ`)? Há slots específicos para fruteiras, copos, livros ou para descanso/interação de personagens (humanos, NPCs, criaturas)?
7. **É Interativo ao Clique do Jogador?**
   - O que acontece ao clicar? Abre um modal estilizado (ex: Geladeira, Lousa, Livro)? Toca um som retro? Dispara partículas de amor/estrelinhas?
8. **Qual é a Paleta Reduzida e Animações Procedurais?**
   - Máximo de 8 a 12 tons indexados por objeto (sem interpolações frouxas, índice 0 transparente).
   - Tem partes dinâmicas (vapor subindo da panela, pneu balançando no vento, asas batendo, rabo abanando, ou parâmetros de `Foliage`: `rigidity` `0..1`, `windScale`, `pushRadius`, `pushStrength`, `leafColors`)?

---

## 9–10. Persistence, Terrain & Physics

Moved to `references/` — see the table in section 0 (`persistence.md`, `terrain-organic.md`, `terrain-grid-props.md`, `physics-fluids-destruction.md`). For natural landscapes the **1080×1080 organic Pull-Chain terrain** is the preferred default.

## 11. Guia Rápido de Prompt para Qualquer IA Reproduzir o Padrão

Copie e cole este bloco como instrução base ao pedir para qualquer IA criar novos assets, cômodos, personagens ou terrenos neste repositório:

```text
REGRAS INEGOCIÁVEIS DO PROJETO (Pure Canvas 2D Sprite Stacking):
1. TECNOLOGIA: Use EXCLUSIVAMENTE HTML5 Canvas 2D puro (ctx.imageSmoothingEnabled = false), buffer offscreen em baixa resolução + upscale inteiro e matrizes voxel JSON geradas em Python. PROIBIDO usar Three.js, WebGL, shaders ou bibliotecas 3D externas.
2. MODELAGEM PYTHON -> JSON: Gere cada modelo com make_grid(w, h, fill=0), fill_box(...) e to_strings(slices) retornando list[list[str]] (NUNCA concatene todas as linhas de uma fatia em uma única string). Suporte base-36 ('0'..'9','a'..'z'), '0' transparente, y=0 TRASEIRA e y=H-1 FRENTE.
3. RENDER & SILHUETA: Use squash = 0.75, drawStackObject com totalAngle = selfAngle + turn, e contorno único 1px (#3B2219 ou #3B2A20) via canvas offscreen após empilhar todas as fatias (PROIBIDO contornar fatias individuais).
4. PAREDES & MÓVEIS OCOS: Use Wall Culling dinâmico (nyRot = nx*sin(turn) + ny*cos(turn) > 0.05 -> rodapé 3px + desativar hitbox) e oclusão angular em estantes/nichos (fundo + laterais sólidas + redesenho de paredes laterais por tier quando cosFront > 0.22).
5. TERRENO & FÍSICA (se aplicável): Para paisagens naturais, prefira o Motor Micro-Voxel Orgânico 1080x1080 ("Pull-Chain", VOX=2u = 2.160x2.160u, Anti-Kaiju 1.5x; rios >= 3x largura do personagem ~54u, trilhas >= 2x, lagos >= 4x, biomas >= 250-400u): escultura via fbm2d/fbm2dFast/pullHill(cos^steepness)/pullPlateau(cliffMask; useWarp=false apenas em ruínas/estruturas humanas)/carveRiverPath/elasticChainRelax + Kit de 6 Fórmulas Geológicas (warp2d com fbm2dFast, smax/smin, ridgedFbm/pullRidge, rockTerrace, carveBenchTrail, thermalAndHydraulicErosion) + addArchBridge/getBridgeDeckZ (z_deck(u) = z_base + H_arch*(1-(2u-1)^2), tabuleiro 3 fatias sobre MAT_WATER intacto, pilares u <= 0.09 || u >= 0.91 + guarda-corpos) + lagos orgânicos (warp2d) + listras de espuma restritas a quedas reais (h - min8 > 4; lagos/nascentes com superfície cristalina max(Z_min, h-1)..h, sem espuma estática pintada no poço) + pullRuinsBlock (max(|dx|/halfW, |dy|/halfD) com bordas lascadas fbm2d * 0.08), pré-bake em Tight-Crop Bounded Slices ({canvas,offX,offY,w,h} via Uint32Array) com casca min8-2 + iluminação por gradiente + moitas orgânicas de grama 2-3px (fbm2d > 0.43 + hash sem grade, noOutline, 8 FPS), render slice-by-slice com interseção da câmera e skip em O(1) + entityLayer (destination-out + silhueta única 1px #3B2219) + particlesByZ (agrupar por Math.round(p.z) e desenhar no lowCtx dentro do loop após terrainSlices[z], sem contorno preto) + Mecânica de Fluidos 2.5D (WindField com altBoost e sombra ∇h·W<0; WaterFlow/sampleWaterFlow tangente com Dipolo de Rankine sobre getActiveWaterObstacles em cache por frame para boulders/ruin_pillar/logs/Character(r) dividindo floatingItems + wake foam e flowStreaks pool 180 integrados por Midpoint RK2 com estêncil de 5 pontos e cisalhamento por deflect + Drain Sink obrigatório via smoothstep até u->0 e despawn; waterfallSim conservativo 40x26 WF_CELL=4 por tubos virtuais 4-vizinhos sobre carga h+bedZ com supressão lateral em falésias latGain=0.025/latDamp=0.45 para vão seco real entre jatos bifurcados, inflow, plunge-pool sink no WaveBuffer e wfBlockH reconstruído por rebuildWaterfallBlocks() com estilhaçamento limpo de isDamBoulder; MAT_SHALLOW=8 standable=1 em margens/vaus/poços com isWetMat, arrasto 0.86x, wake ripples/splash e zero dano; WaveBuffer local 120x80 a 30 Hz com margens !isWetMat + máscara sólida de obstáculos u=0, advecção semi-Lagrangiana upwind de waveCurr formando esteiras de Kelvin em V, borda esponja 6 células γ=0.72 vs 0.955 + cutoff |u|<0.008->0 renderizado no loop Z-slice em z=-2/13) e física contínua (AUTO_STEP_MAX=5.5 + deslizamento tangencial ±35° + threshold mínimo de plataforma standableMap/cliffTopMap >= ~3.7x3.7 micro-voxels na janela 5x5). Para terrenos em blocos discretos (16x16), use traversão back-to-front O(W*H) via stepX/stepY, cell-bucketing, face culling até minNeighborZ e WASD relativo à câmera com targetAngle = Math.atan2(-worldMoveX, worldMoveY).
6. TAXONOMIA DE 6 CLASSES & FOLHAGEM REATIVA (isCharacter / isFoliage): Classifique todo asset estritamente em uma das 6 classes oficiais: Character (isCharacter, humanos/NPCs/animais/criaturas; alias legado isPet), Fixed (isFixed), Movable (isMovable), Surface Prop (isProp), Wall/Portal (isWallItem/isDoor) ou Foliage (isFoliage com rigidity 0..1, windScale, pushRadius, pushStrength, leafColors). Para Foliage, aplique Flexão Parabólica em Balanço Δp(s_z) = (s_z/(H-1))^2 * b (base s_z=0 cravada no solo, sem rotacionar/borrar pixels), Mola Amortecida a = k_stiff*(W(x,y,t)*windScale*(1-rigidity) - b) + F_push(entidades) - c_damp*v, e acoplamento Fluido<->Folhagem: personagens desprendem folhas/pétalas para particlesByZ (WindField), e pétalas que tocam MAT_WATER viram floatingItems levados por WaterFlow até o Drain Sink.
7. DESTRUIÇÃO PROCEDURAL (Destructible & zCut): Sem modelar sprites de queda separados, divida o mesmo slice sheet em base fixa (0..zCut-1 -> collider 'platform') e topo dinâmico (zCut..count-1). Suporte os 3 modos unificados: 'chop' (pêndulo invertido 3D φ''=(3g/2L)sin(φ), φ0=0.08->π/2, projetando cada fatia s_z no loop slice-by-slice + folhas da paleta + onda no WaveBuffer se cair na água + wood_log com gravidade/correnteza), 'crumble' (base lascada 'platform' + stone_chunk balísticos + poeira da paleta; em isDamBoulder estilhaço completo sem toco nem resíduo em wfBlockH + rebuildWaterfallBlocks()) e 'trim' (mola Foliage + nuvem no WindField), acionados por KeyR ou clique no canvas (e KeyQ/KeyE para girar, KeyC para spawn) com multiplicadores 2x (tool_axe->'chop', tool_pickaxe->'crumble', tool_hoe->'trim') ou 1x padrão sem ferramenta.
```
