# Diorama Core Math (project/unproject, drawStackObject, Wall Culling, Hollow Furniture Occlusion, Hi-Res Overlay)

> Reference for the `pixel-art-3d` skill. Read [`../SKILL.md`](../SKILL.md) first; the mandatory rules there take precedence.

### Core Matemático Copiável do Diorama 3D

Snippets de referência direta usados na engine oficial em Canvas 2D:

#### 1. Projeção Global (`project` e `unproject` com `squash = 0.75` e `turn`)
```javascript
const squash = 0.75; // Fator oficial de inclinação da câmera (nunca < 0.60)

function project(x, y, z) {
  const cosA = Math.cos(turn);
  const sinA = Math.sin(turn);
  const rx = x * cosA - y * sinA;
  const ry = x * sinA + y * cosA;
  const cx = Math.floor(LOW_W / 2);
  const cy = Math.floor(LOW_H / 2) + 48;
  return {
    x: Math.round(cx + rx),
    y: Math.round(cy + ry * squash - z),
    depth: ry
  };
}

// Projeção Inversa (Screen -> World no plano do chão Z = 0)
function unproject(screenX, screenY) {
  const cx = Math.floor(LOW_W / 2);
  const cy = Math.floor(LOW_H / 2) + 48;
  const rx = screenX - cx;
  const ry = (screenY - cy) / squash;
  const cosA = Math.cos(turn);
  const sinA = Math.sin(turn);
  return {
    x: rx * cosA + ry * sinA,
    y: -rx * sinA + ry * cosA
  };
}
```

#### 2. `drawStackObject(...)` + Pipeline de Contorno Único de Silhueta 1px
```javascript
function drawStackObject(targetCtx, model, worldX, worldY, liftZ = 0, selfAngle = 0, scale = 1.35) {
  const p = project(worldX, worldY, liftZ);
  const totalAngle = selfAngle + turn;
  const { sheet, count, w, h } = model;
  const originX = Math.floor(w / 2);
  const originY = Math.floor(h / 2);

  for (let z = 0; z < count; z++) {
    targetCtx.save();
    targetCtx.translate(p.x, Math.round(p.y - z * scale));
    targetCtx.scale(scale, squash * scale);
    targetCtx.rotate(totalAngle);
    targetCtx.drawImage(sheet, z * w, 0, w, h, -originX, -originY, w, h);
    targetCtx.restore();
  }
}

// Pipeline de Contorno Único em Canvas Scratch/Offscreen (ZERO listras entre fatias)
// OUTLINE_COLOR: '#3B2A20' ou '#3B2219' (nunca preto puro)
function compositeWithSingleOutline(lowCtx, stackCanvas, outlineCanvas, outlineColor = '#3B2219') {
  const outCtx = outlineCanvas.getContext('2d');
  outCtx.imageSmoothingEnabled = false;
  outCtx.globalCompositeOperation = 'source-over';
  outCtx.clearRect(0, 0, outlineCanvas.width, outlineCanvas.height);

  const offsets = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (const [dx, dy] of offsets) {
    outCtx.drawImage(stackCanvas, dx, dy);
  }
  outCtx.globalCompositeOperation = 'source-in';
  outCtx.fillStyle = outlineColor;
  outCtx.fillRect(0, 0, outlineCanvas.width, outlineCanvas.height);

  lowCtx.drawImage(outlineCanvas, 0, 0);
  lowCtx.drawImage(stackCanvas, 0, 0);
}
```

#### 3. Smart Dynamic Wall Culling & Hitbox Gate
Paredes voltadas para a câmera colapsam em um rodapé de `3px` para nunca tampar o interior, e itens montados nessas paredes consultam o culling antes de aceitar cliques:
```javascript
function drawWalls(WALLS, ROOM_R, WALL_H) {
  const cosA = Math.cos(turn);
  const sinA = Math.sin(turn);

  const sortedWalls = WALLS.map(w => {
    const mx = (w.a.x + w.b.x) / 2;
    const my = (w.a.y + w.b.y) / 2;
    const rCenter = project(mx, my, WALL_H / 2);
    const nyRot = w.normal.x * sinA + w.normal.y * cosA;
    return { ...w, depth: rCenter.depth, isFrontWall: nyRot > 0.05 };
  }).sort((a, b) => a.depth - b.depth);

  for (const w of sortedWalls) {
    if (w.isFrontWall) {
      // Colapsa a parede frontal para um rodapé discreto de 3px
      const pA0 = project(w.a.x, w.a.y, 0), pB0 = project(w.b.x, w.b.y, 0);
      const pA1 = project(w.a.x, w.a.y, 3), pB1 = project(w.b.x, w.b.y, 3);
      lowCtx.fillStyle = P.baseboard;
      lowCtx.beginPath();
      lowCtx.moveTo(pA0.x, pA0.y); lowCtx.lineTo(pB0.x, pB0.y);
      lowCtx.lineTo(pB1.x, pB1.y); lowCtx.lineTo(pA1.x, pA1.y);
      lowCtx.closePath(); lowCtx.fill();
      continue;
    }
    // Renderiza parede completa (traseira/lateral visível) até WALL_H...
  }
}

// Gate de clique para itens de parede (ex.: parede Leste normal +X -> nyRot = Math.sin(turn))
function getEastWallItemQuad(item, ROOM_R) {
  if (Math.sin(turn) > -0.08) return null; // Parede oculta / culled: desativa cliques!
  const p1 = project(ROOM_R - 0.5, item.y - 24, item.liftZ - 26);
  const p2 = project(ROOM_R - 0.5, item.y + 24, item.liftZ - 26);
  const p3 = project(ROOM_R - 0.5, item.y + 24, item.liftZ + 26);
  const p4 = project(ROOM_R - 0.5, item.y - 24, item.liftZ + 26);
  const projW = Math.max(p1.x, p2.x, p3.x, p4.x) - Math.min(p1.x, p2.x, p3.x, p4.x);
  return projW < 8 ? null : { p1, p2, p3, p4 };
}
```

#### 4. Oclusão Angular de Móveis Ocos (Estantes, Nichos e Balanços)
Móveis com vãos internos (ex.: estantes de 3 nichos) devem possuir fundo (`y = 0`) e painéis laterais (`x = 0..wallThick` e `x = w - wallThick..w - 1`) sólidos na matriz voxel e usar ordenação/culling angular para impedir que itens internos atravessem as paredes laterais ou traseira quando a câmera gira:
```javascript
function drawHollowCabinetWithOcclusion(shelfItem, propsByTier, renderItem) {
  const totalAngle = (shelfItem.selfAngle || 0) + turn;
  const cosFront = Math.cos(totalAngle);
  // Abertura frontal está em +Y (y = H - 1).
  // Se cosFront <= 0.22, a câmera olha de lado ou de trás: fundo e laterais ocluem 100% o interior!
  const isFrontVisible = cosFront > 0.22;

  if (!isFrontVisible) {
    drawShelfSlices(0, shelfItem.model.count - 1);
    for (const prop of propsByTier.top) renderItem(prop); // Só o topo fica visível
    return;
  }

  // Visão frontal/isométrica: desenha por faixas Z intercalando props e sobrepondo paredes laterais
  for (const tier of tiers) { // Ex: [0..13], [14..26], [27..39]
    drawShelfSlices(tier.z0, tier.z1);
    tier.props.sort((a, b) => a.depth - b.depth);
    for (const prop of tier.props) renderItem(prop);
    drawShelfSideWalls(tier.z0, tier.z1, 5); // Redesenha bordas laterais sólidas (wallThick = 5px) por cima
  }
  drawShelfSlices(topZ0, shelfItem.model.count - 1);
  for (const prop of propsByTier.top) renderItem(prop);
}
```

#### 5. Regra Obrigatória de Texto Hi-Res (`Overlay Pass Hi-Res`)
**PROIBIDO** desenhar balões de fala, textos ou emojis dentro do `lowCanvas` (`440x440` ou `480x300`) antes do upscale *nearest-neighbor* — isso pixeliza e borra as letras e pode cortar o balão atrás de paredes/penhascos. Use sempre o fluxo em 3 passos:

1. Durante a passada de render 3D no `lowCanvas`, apenas enfileire `{ lowX, lowY, text }` em `speechQueue`.
2. Faça o `ctx.drawImage(lowCanvas, 0, 0, canvas.width, canvas.height)` no canvas principal da tela.
3. **Depois** do upscale (usando a API vetorial do `ctx` principal em alta resolução, escalando `sx = item.lowX * (canvas.width / LOW_W)` e `sy = item.lowY * (canvas.height / LOW_H)`), desenhe todos os balões de fala com `roundRect`, borda `#3B2219`, fonte nítida (`13px bold`) e rabicho apontando para o personagem. Resultado: texto 100% legível e sempre acima de qualquer penhasco ou mobília!

```javascript
const speechQueue = [];

// Passo 1 (durante o render 3D no lowCanvas): apenas enfileira coordenadas lógicas
function queueSpeechBubble(worldX, worldY, headZ, text) {
  const p = project(worldX, worldY, headZ);
  speechQueue.push({ lowX: p.x, lowY: p.y, text });
}

// Passo 2 + Passo 3 (no loop principal de render):
function renderFrame(ctx, canvas, lowCanvas) {
  // ... renderiza todo o mundo 3D no lowCanvas (chamando queueSpeechBubble) ...

  // 2. Upscale nearest-neighbor do lowCanvas para o canvas principal
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(lowCanvas, 0, 0, canvas.width, canvas.height);

  // 3. Overlay Pass Hi-Res: desenha textos e balões vetoriais em alta resolução
  const scaleX = canvas.width / LOW_W;
  const scaleY = canvas.height / LOW_H;
  ctx.save();
  ctx.font = 'bold 13px sans-serif';
  ctx.textBaseline = 'middle';

  while (speechQueue.length > 0) {
    const item = speechQueue.shift();
    const sx = item.lowX * scaleX;
    const sy = item.lowY * scaleY;
    const padX = 10;
    const textW = ctx.measureText(item.text).width;
    const boxW = textW + padX * 2;
    const boxH = 26;
    const bx = Math.round(sx - boxW / 2);
    const by = Math.round(sy - boxH - 12);

    // Balão com roundRect e borda #3B2219
    ctx.fillStyle = '#FFFDF7';
    ctx.strokeStyle = '#3B2219';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 8);
    ctx.fill();
    ctx.stroke();

    // Rabicho apontando para o personagem
    ctx.beginPath();
    ctx.moveTo(sx - 5, by + boxH - 1);
    ctx.lineTo(sx, by + boxH + 7);
    ctx.lineTo(sx + 5, by + boxH - 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Texto nítido em alta resolução
    ctx.fillStyle = '#3B2219';
    ctx.fillText(item.text, bx + padX, by + boxH / 2);
  }
  ctx.restore();
}
```

---
