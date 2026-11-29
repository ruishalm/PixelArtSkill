# Grid Terrain, Traversal, Colliders, Grass & 1:1 Architecture

> Reference for the `pixel-art-3d` skill. Read [`../SKILL.md`](../SKILL.md) first; the mandatory rules there take precedence.

### 10A. Referência de Terrenos em Blocos Geométricos (Grid Discreto)

Arquitetura clássica para ilhas modulares, escadas em degraus rígidos e tabuleiros em grid (`16×16u` por tile) sobre o mesmo motor **Pure HTML5 Canvas 2D** (`squash = 0.75`, `turn` livre 360°).

### 1. Traversão Back-to-Front em 360° sem `Array.sort` no Grid
Na projeção oficial, a profundidade de uma célula cresce ao longo do vetor da câmera:
$$\text{depth} = \Delta x \cdot \sin(\text{turn}) + \Delta y \cdot \cos(\text{turn})$$

Portanto, a ordem exata de trás para frente (*back-to-front*) em qualquer ângulo `turn` é determinística em $O(W \times H)$ sem nenhuma alocação ou `Array.sort` nos tiles do terreno:

```javascript
const stepX = Math.sin(turn) >= 0 ? 1 : -1;
const stepY = Math.cos(turn) >= 0 ? 1 : -1;

const startX = stepX > 0 ? 0 : GRID_W - 1;
const endX   = stepX > 0 ? GRID_W : -1;
const startY = stepY > 0 ? 0 : GRID_H - 1;
const endY   = stepY > 0 ? GRID_H : -1;

for (let gx = startX; gx !== endX; gx += stepX) {
  for (let gy = startY; gy !== endY; gy += stepY) {
    drawTerrainColumn(gx, gy);
    drawCellBucketEntities(gx, gy); // Desenhadas imediatamente após a coluna!
  }
}
```

### 2. Cell-Bucketing de Entidades + Promoção de Ledge em Pulo
- **Cell-Bucketing**: Cada prop estático e personagem entra no bucket `(gx, gy)` correspondente à célula onde seu pé toca o plano (`gx = clamp(Math.floor(x / TILE), 0, GRID_W - 1)`), sendo desenhado logo após a coluna `(gx, gy)` (com ordenação por `depth` apenas dentro de células que contenham mais de uma entidade).
- **Promoção de Ledge em Pulo**: Quando o personagem está no ar (`!entity.grounded`) próximo a uma borda frontal de degrau onde a célula adjacente em direção à câmera (`(gx + stepX, gy)` ou `(gx, gy + stepY)`) possui altura `h <= entity.z + 2`, promova o bucket do personagem para a célula frontal (`gx + stepX` e/ou `gy + stepY`) em direção à câmera. Isso evita que patas ou parte do corpo sofram *clipping* atrás da quina do degrau recém-saltado.

### 3. Face Culling Vertical e Estratos Geológicos
Para cada coluna `(gx, gy)` com altura de topo `z`:
- **Desenhe apenas as 2 faces verticais voltadas à câmera**:
  - **Face X**: desenhe a face `+X` (`x + TILE`) se `Math.sin(turn) > 0`; caso contrário desenhe a face `-X` (`x`).
  - **Face Y**: desenhe a face `+Y` (`y + TILE`) se `Math.cos(turn) > 0`; caso contrário desenhe a face `-Y` (`y`).
- **Oclusão por Vizinho (`minNeighborZ`)**: Para cada uma das 2 faces visíveis, consulte a altura `neighborZ` da célula adjacente naquela direção (`0` se estiver fora do mapa, formando a "saia" nas bordas externas). Só desenhe o paredão vertical do topo `z` até `minNeighborZ` quando `z > minNeighborZ`.
- **Estratos Geológicos nas Faces Verticais**:
  1. **Borda de grama / musgo pendurada (`~3px`)**: Faixa superior no topo da face (`z` até `z - 3`).
  2. **Terra quente (`soil`)**: Camada intermediária com **sombreamento direcional distinto** entre a face X (tom mais iluminado) e a face Y (tom mais sombreado) para leitura volumétrica imediata.
  3. **Rocha ardósia estratificada (`slate`)**: Camada basal abaixo da terra com listras horizontais de estratificação rochosa.

### 4. Regras de Transponibilidade Calibradas pela Altura do Personagem (`H`)
Sendo `H` a altura física total do personagem em unidades Z do mundo e $\Delta Z = Z_{\text{destino}} - Z_{\text{atual}}$:

| Condição de Altura / Tile | Classificação | Comportamento Físico |
|---|---|---|
| `ΔZ <= 0.4 * H` | **Rampa / Degrau Suave (`AUTO_STEP`)** | Transponível andando automaticamente sem precisar pular. |
| `0.4 * H < ΔZ <= 2.0 * H` | **Degrau de Pulo** | Bloqueia caminhada; transponível com pulo usando `vz = Math.sqrt(2 * g * (2 * H + margin))`. |
| `ΔZ > 2.0 * H` ou `type === 'water'` | **Parede / Água (Intransponível)** | Bloqueia entrada com **deslizamento separado nos eixos X e Y** (testa `X` e `Y` independentemente) + feedback visual/balão (ex.: *"Muito alto!"*, *"Água!"*). |

- **Game Feel de Pulo Obrigatório**:
  - **Coyote Time**: `~0.10s–0.11s` de tolerância após deixar uma borda onde o pulo ainda é aceito.
  - **Jump Buffer**: `~0.12s` de buffer ao pressionar pulo logo antes de aterrissar.

### 5. Controle WASD Relativo à Câmera + Coerência de Direção (`+Y` = Frente)
Com `ix` (`-1` esquerda / `+1` direita) e `iy` (`-1` W / `+1` S) vindos do teclado/D-pad, converta o input para o espaço de mundo invertendo a rotação `turn` da câmera e alinhe à convenção canônica `+Y` (`y = H - 1`) = Frente:

```javascript
const worldMoveX = ix * Math.cos(turn) + iy * Math.sin(turn);
const worldMoveY = -ix * Math.sin(turn) + iy * Math.cos(turn);
const targetAngle = Math.atan2(-worldMoveX, worldMoveY);
```

### 6. Overlay Pass Hi-Res para Balões e Textos de Terreno (NUNCA no `lowCanvas`)
- **Proibido** desenhar balões de fala, textos ou emojis dentro do `lowCanvas` (`440x440` ou `480x300`) antes do upscale *nearest-neighbor* — isso pixeliza/borra as letras e pode cortar o balão atrás de paredes ou penhascos.
- **Padrão Obrigatório (`Overlay Pass Hi-Res`)**:
  1. Durante a passada de render 3D no `lowCanvas`, apenas enfileire `{ lowX, lowY, text }` em `speechQueue`.
  2. Faça o `ctx.drawImage(lowCanvas, 0, 0, canvas.width, canvas.height)` no canvas principal da tela.
  3. **Depois** do upscale (usando a API vetorial do `ctx` principal em alta resolução, escalando `sx = item.lowX * (canvas.width / LOW_W)` e `sy = item.lowY * (canvas.height / LOW_H)`), desenhe todos os balões de fala com `roundRect`, borda `#3B2219`, fonte nítida (`13px bold`) e rabicho apontando para o personagem. Assim o texto fica 100% legível e sempre acima de qualquer penhasco ou mobília!

### 7. 5 Modos de Collider para Props de Terreno (`propColliders`) + Desobstrução de Trilhas
Todo prop colocado sobre o terreno deve declarar explicitamente seu modo em `propColliders`:

| Modo | Geometria / Regra de Colisão | Exemplos |
|---|---|---|
| `'solid'` | Cilindro `(wx, wy, colR, baseZ, colH)` bloqueando quando `cat.z < baseZ + colH - 1.5`. | Árvores altas, faróis, fogueiras, placas, pilares, lanternas. |
| `'box'` | Caixa retangular rotacionada `(halfW, halfD, angle, baseZ, colH)` — permite deslizar rente às paredes retas sem cantos invisíveis. | Cabanas (`cozy_cabin`), barcos (`wood_boat`), casas grandes. |
| `'platform'` | Bloqueia lateralmente abaixo de `topZ - 2` e fornece superfície de pouso sólida no topo `topZ` ao pular. **Atenção**: nunca disparar `AUTO_STEP` se `topZ - cat.z > 4` para props altos. | Cogumelos gigantes, pedras grandes, fardos de feno, tocos de árvore. |
| `'arch'` | Dois cilindros apenas nas colunas laterais, deixando o vão central 100% livre para passar por baixo. | Portal Torii gigante (`torii_gate`). |
| `'none'` | Decorativo atravessável (sem bloqueio físico). | Florzinhas, tufos de grama. |

- **Desobstrução Automática de Trilhas e Escadas**: Implemente um validador explícito em `addProp(...)` que impeça gerar props sólidos (`'solid'`, `'platform'` ou colunas de `'arch'`) sobre células com `type === 'path'`, `type === 'bridge'` ou degraus estreitos de escada, garantindo rotas de circulação sempre livres:

```javascript
function addProp(prop) {
  const gx = clamp(Math.floor(prop.wx / TILE), 0, GRID_W - 1);
  const gy = clamp(Math.floor(prop.wy / TILE), 0, GRID_H - 1);
  const cell = grid[gx][gy];
  const blocksRoute = prop.colliderMode && prop.colliderMode !== 'none';
  if (blocksRoute && (cell.type === 'path' || cell.type === 'bridge' || cell.isNarrowStair)) {
    return false; // Protege trilhas, pontes e escadas estreitas contra obstrução
  }
  props.push(prop);
  return true;
}
```

### 8. Sistema de Lâminas de Grama Voxel (2–3px de Altura no mesmo Sprite Stacking)
Para vegetação baixa densa e leve diretamente no motor de Sprite Stacking:
- **Modelagem em `3–4` fatias finas**:
  - `z = 0`: base verde-escuro `#2F7A2B` dando ancoragem visual sem contorno.
  - `z = 1`: corpo verde médio `#4DB848`.
  - `z = 2..3`: pontinhas `1px` em verde claro `#8BE064`.
- **Renderização com `noOutline: true`**: Sem contorno `#3B2219`, pois `1px` de contorno transformaria uma lâmina fina de `1px` num bloco grosso de `3px`.
- **Pré-cache em 3 frames de vento (8 FPS)** por ângulo quantizado `qAngle`:
  - Desloque as fatias superiores conforme a fase do vento `wf` em `+0.5 * wf`, `+1.0 * wf`, `+1.5 * wf` para `z = 1, 2, 3`.
  - Aplique nos tiles `grass` com onda espacial baseada em `(gx + gy)` + efeito de ***rustle*** (inclinação extra + partícula verde) quando o personagem pisa no tile.

### 9. Proporção Arquitetural em Densidade `1:1` (Estruturas Monumentais)
Para que construções e árvores grandes imponham presença ao lado do personagem (`H = 16u`) no mundo `1080×1080` **sem nunca esticar o `scale` deixando pixels borrados/gigantes**:
- Modele estruturas arquiteturais diretamente em **resolução voxel real monumental (`1.5×`)** mantendo `scale = 1.0` (mesma densidade `1:1` do personagem e do chão):
  - **Cabanas / Casas**: `~5.0×H` (`78×69×81` fatias) com porta aberta de `~33u` de altura.
  - **Faróis / Torres**: `~7.9×H` (`51×51×126` fatias) com base octogonal, varanda e cúpula luminosa.
  - **Portais / Arcos (`torii_gate`)**: `~5.0×H` (`75×24×81` fatias) com vão central livre superior a `3×H` de altura.
  - **Árvores Monumentais (`pine_tree` / `sakura_oak`)**: `~4.5×H` (`pine_tree` `42×42×72` fatias) a `~6.4×H` (`sakura_oak` `81×81×102` fatias).
- Quantize o cache de pré-render dessas estruturas gigantes em passos de `3°` (`Math.round((turn * 180 / Math.PI) / 3) * 3`) para garantir rotação orbital fluida a 60 FPS mesmo com `72–126` fatias.
- **Compressão RLE em Linha Base-36 (`*ch<len>;`)**: para embutir pacotes voxel monumentais dentro de HTMLs autocontidos de arquivo único de forma leve (~75% menor no JSON sem penalizar o tempo de decodificação de `buildSliceSheet`), comprima repetições consecutivas de um mesmo caractere Base-36 em cada linha usando o marcador `*<ch><len>;` e expanda na inicialização do `buildSliceSheet`.
