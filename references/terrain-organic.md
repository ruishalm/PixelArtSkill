# Organic Micro-Voxel Terrain 1080×1080 (Pull-Chain, Tight-Crop Slices, Foliage)

> Reference for the `pixel-art-3d` skill. Read [`../SKILL.md`](../SKILL.md) first; the mandatory rules there take precedence.

## 10. Motor de Terreno Voxel 3D com Relevo, Colisão por Altura e Controle WASD + Pulo

> [!IMPORTANT]
> **Padrão Preferencial para Paisagens Naturais:** Utilize a **Seção 10B (Terreno Micro-Voxel Orgânico em Fatias "Pull-Chain" `1080×1080` com Tight-Crop Bounded Slices)** sempre que criar mapas externos naturais, colinas contínuas, rios sinuosos e falésias orgânicas. A **Seção 10A** abaixo fica preservada como referência para terrenos discretos em blocos geométricos (`16×16`).

### 10B. Terreno Micro-Voxel Orgânico em Fatias ("Pull-Chain" + Tight-Crop Bounded Slices — Padrão Preferencial para Paisagens Naturais)

Arquitetura de relevo contínuo sobre **Pure HTML5 Canvas 2D** (`squash = 0.75`, rotação orbital 360°), substituindo cubões quadriculados de `16×16` por um **heightfield fino `1080 × 1080` micro-voxels com `VOX = 2u`** (`2.160 × 2.160u` de mundo contínuo, proporção **Anti-Kaiju `1.5×`**) fatiado horizontalmente em pixel art orgânica via **Tight-Crop Bounded Slices** (~60 FPS).

#### 1. Heightfield Fino `1080 × 1080` (`VOX = 2u`), Escultura "Pull-Chain" & Regra Anti-Kaiju
Em vez de degraus cúbicos rígidos por tile, o solo é esculpido sobre uma grade densa `Float32Array(1080 * 1080)` com resolução espacial de `2u` por micro-célula através de operadores geológicos em corrente elástica:

- **`fbm2d(x, y, octaves, ...)`**: Ruído fractal multi-oitava (*Fractional Brownian Motion*) aplicado para micro-ondulação orgânica de planícies, bordas de praia, textura de solo e variação natural de declives. Para *domain warping*, use **`fbm2dFast`** (2 oitavas rápidas) visando manter o pré-bake em `1080 × 1080` ágil.
- **`pullHill(cx, cy, radius, height, steepness)`**: Puxa uma colina orgânica usando curva elástica **`cos^steepness`** a partir do raio normalizado, produzindo cumes arredondados e transições suaves sem cantos quadrados.
- **`pullPlateau(cx, cy, radius, height, cliffMask)`**: Eleva platôs e terraços de topo nivelado; quando `cliffMask` está ativo na borda selecionada, mantém encosta abrupta de **falésia rochosa**, enquanto nas demais direções decai suavemente para rampa caminhável.
- **`carveRiverPath(waypoints, width, depth)`**: Escava o leito de rios sinuosos ao longo de curvas contínuas, moldando **margens em degraus suaves** para leitura em pixel art e entrada gradual na água.
- **`elasticChainRelax(iterations)`**: Relaxamento em corrente elástica ("Pull-Chain"): **puxar 1 pixel arrasta os vizinhos em corrente proporcionalmente enquanto o chão ancora e segura a base**, eliminando picos isolados e serrilhados de escultura sem destruir falésias mascaradas.
- **Proporção Mundo vs. Personagem (Anti-Kaiju `1.5×`)**: No mapa `1080 × 1080` (`2.160 × 2.160u`), mantenha folga espacial realista `1.5×` relativa ao personagem (`~18u` de largura, `H = 16u`) para evitar que construções/biomas se espremam e o personagem pareça um gigante: rios principais com largura **`>= 3×`** a largura do personagem (`~54u`); trilhas e alamedas **`>= 2×`**; lagos **`>= 4×`**; e biomas com **`>= 250–400u`** de diâmetro/espaçamento.

##### Kit de 6 Fórmulas Geológicas Procedurais + Primitivas Hidrológicas & Ruínas
Para gerar relevo orgânico com silhuetas geológicas verossímeis em vez de elipses ou discos empilhados:
- **Domain Warping 2-Pass (`warp2d` com `fbm2dFast`)**: $\mathbf{p}' = \mathbf{p} + A \cdot \text{fbm2dFast}(\mathbf{p}f + A\,\text{fbm2dFast}(\mathbf{p}f_1))$ — distorce as coordenadas antes da avaliação de distância para gerar baías, escarpas e penínsulas assimétricas sem elipses visíveis, preservando performance rápida no grid `1080×1080`.
- **Smooth Union / Carve (`smax` / `smin`)**: interpolação polinomial $h = \text{clamp}(0.5 + 0.5(b-a)/k,\, 0,\, 1)$, $\text{smax}(a,b,k) = a + (b-a)h + k\,h(1-h)$ — funde esporões e morros como argila sem vincos duros.
- **Ridged Multifractal & Espinhas (`ridgedFbm` + `pullRidge`)**: cristas em $\sum w_i\,(1 - |\text{noise}|)^2$ ao longo de polilinhas com ramificações naturais em vez de cones/discos isolados.
- **Estratos Rochosos Irregulares (`rockTerrace`)**: degraus suaves com passo modulado por ruído (`step * (1 + 0.22*fbm)`) para falésias geológicas orgânicas.
- **Trilha Recortada na Encosta (`carveBenchTrail`)**: após esculpir a montanha inteira, uma spline 3D recorta uma faixa estreita na própria encosta (`innerW` plano em `MAT_PATH` + `blendWidth` com *smoothstep* no talude), eliminando "panquecas marrons" empilhadas.
- **Erosão Térmica & Gotas Hidráulicas (`thermalAndHydraulicErosion`)**: relaxamento por ângulo de talus (`talus = 4` pedra, `2` terra) + ~260 gotas determinísticas descendo o gradiente formando saias aluviais e sulcos naturais.
- **Lagos Orgânicos (`warp2d`)**: escave bacias lacustres passando as coordenadas por `warp2d` antes do teste radial para criar contornos naturais assimétricos (enseadas e reentrâncias orgânicas) em vez de círculos perfeitos.
- **Blocos de Ruína Desgastados (`pullRuinsBlock`)**: SDF retangular $\max(|dx|/\text{halfW},\, |dy|/\text{halfD})$ com bordas lascadas via `fbm2d` (`* 0.08`), reservado exclusivamente a estruturas antigas e ruínas humanas (`useWarp = false` em `pullPlateau` para fundações retas; todo relevo natural usa o Kit Geológico).
- **Ponte em Arco Parabólico com Vão Real (`addArchBridge` / `getBridgeDeckZ`)**: tabuleiro elevado segundo a parábola $z_{\text{deck}}(u) = z_{\text{base}} + H_{\text{arch}}(1 - (2u - 1)^2)$ para $u \in [0, 1]$, com tabuleiro fino de **`3` fatias** sobre **`MAT_WATER` intacto** (preservando o vão livre sobre a água), pilares apenas nas margens (**`u <= 0.09 || u >= 0.91`**) e guarda-corpos laterais; `getBridgeDeckZ(wx, wy)` retorna a cota contínua do tabuleiro para física e travessia caminhável.

#### 2. Pré-Bake em Tight-Crop Bounded Slices (`terrainSlices[z]`), Água Calma vs. Cachoeira & Grama (`fbm2d`)
Em tempo de inicialização, o heightfield `1080 × 1080` é convertido em fatias horizontais pré-renderizadas:
- **Tight-Crop Bounded Slices (`{ canvas, offX, offY, w, h }`)**: Durante o pré-bake de cada fatia `z`, calcule os limites ocupados `[minX, maxX, minY, maxY]` e aloque o canvas apenas no recorte justo **`{ canvas, offX, offY, w, h }`** escrevendo pixels ABGR via **`Uint32Array`**. Isso evita alocar buffers `1080 × 1080` inteiros para fatias parciais, mantendo a RAM enxuta e **~60 FPS** mesmo na escala `2.160 × 2.160u`.
- **Casca com Espessura `min8 - 2` (Zero Pinholes em 360°)**: Para cada micro-voxel `(gx, gy)` de altura `h`, em vez de preencher apenas a superfície `z = h`, calcula-se `min8` (a menor altura entre os 8 vizinhos imediatos) e preenche-se a coluna da casca de `Math.max(Z_MIN, min8 - 2)` até `h`. Isso garante **zero pinholes** (zero frestas transparentes entre fatias) em qualquer ângulo de câmera `360°`.
- **Água Calma vs. Cachoeira (`h - min8 > 4`)**: Listras verticais de espuma são estritamente restritas a quedas d'água reais onde **`h - min8 > 4`**; lagos elevados, rios calmos e nascentes mantêm superfície cristalina e casca fina (**`max(Z_MIN, h - 1)..h`**) sem espuma artificial.
- **Iluminação Direcional por Gradiente Local**: A cor de cada micro-voxel em `terrainSlices[z]` consulta o gradiente local $(\nabla_x h, \nabla_y h)$ para aplicar destaque ensolarado nas faces voltadas à luz, tom base nos platôs e sombreamento frio/terroso nas contra-encostas e falésias rochosas.
- **Moitas Orgânicas de Grama (`fbm2d`)**: Distribua lâminas de grama `2–3px` (`grassTipSlices`, `noOutline: true`) usando ruído coerente (**`fbm2d > 0.43`**) + hash sem grade, alternando clareiras limpas com moitas vivas animadas ao vento em **8 FPS** (+ *rustle* ao pisar) e evitando padrões quadriculados repetitivos.

#### 3. Renderização Unificada Slice-by-Slice, `entityLayer` (`destination-out`) & Oclusão 360° de Partículas (`particlesByZ`)
Para que personagens, partículas e props gigantes convivam com morros curvos, pontes em arco e portais sem *clipping* nem ordenação quebrada:
1. **Interseção de Janela Visível & Skip em `O(1)`**: No render loop, intersecte a janela visível da câmera com **`[offX..offX+w]`** (e o intervalo `Y` correspondente) de cada fatia `{ canvas, offX, offY, w, h }`, **pulando fatias sem interseção em `O(1)`** e blitando apenas a sub-região `srcRect` visível — mantendo **~60 FPS** estáveis mesmo em mapas `1080 × 1080` (`2.160 × 2.160u`).
2. **Passagem Unificada Slice-by-Slice + `entityLayer`**:
   - Renderiza-se o mundo verticalmente fatia por fatia (`z = Z_MIN .. MAX_Z`), alternando `terrainSlices[z]` + `grassTipSlices` com o buffer auxiliar **`entityLayer`** (onde entidades e estruturas `1:1` são compostas na faixa Z correspondente).
   - As fatias superiores do terreno/arcos aplicam **`globalCompositeOperation = 'destination-out'`** sobre o `entityLayer` para recortar com precisão sub-voxel qualquer parte de entidade oculta atrás de um morro, penhasco ou pilar.
   - Em seguida, aplica-se a **Silhueta Única 1px `#3B2219`** ao contorno externo composto e desenha-se sobre o `lowCanvas`, garantindo **100% de oclusão real atrás de morros e sob arcos/pontes**.
3. **Oclusão 360° de Partículas 3D (`particlesByZ`)**:
   - Agrupe as partículas ativas por **`Math.round(p.z)`** no mapa/array `particlesByZ`.
   - Desenhe cada camada de partículas no `lowCtx` **dentro** do loop *slice-by-slice*, imediatamente após `terrainSlices[z]` (e **nunca** após o fim do loop `z`), garantindo ocultação real atrás de morros, pontes e falésias em `360°` **sem contorno preto**.

#### 4. Física Contínua (`AUTO_STEP_MAX = 5.5`) & Deslizamento Tangencial (`±35°`)
- **Amostragem Contínua**: A altura do solo `getGroundHeight(wx, wy)` interpola o heightfield `1080 × 1080` (`VOX = 2u`) continuamente e considera `getBridgeDeckZ(wx, wy)` para travessia sobre pontes em arco parabólico.
- **Escalabilidade Orgânica (`AUTO_STEP_MAX = 5.5`)**: Subidas suaves com $\Delta Z \le \text{AUTO\_STEP\_MAX}$ (`5.5u`) são escaladas continuamente andando, permitindo subir colinas curvas, pontes em arco e margens em degraus suaves com fluidez.
- **Deslizamento Tangencial (`±35°`) em Encostas Curvas**: Quando o movimento esbarra em uma falésia (`ΔZ > AUTO_STEP_MAX`), borda de rio profundo ou collider sólido, em vez de testar apenas desvios rígidos nos eixos X/Y (que travam em encostas diagonais/curvas), o resolvedor testa rotações incrementais do vetor de movimento em até **`±35°`** ao longo da tangente da curva, deslizando organicamente ao redor de morros e rochedos.
- **Threshold Mínimo de Plataforma (`standableMap` + `cliffTopMap`)**: Pré-computar após `elasticChainRelax()` uma máscara `standableMap` (`Uint8Array`) exigindo área mínima de apoio (`>= 14` de `25` micro-voxels na janela `5×5` com `|Δh| <= 3u`, equivalente a ~`3.7×3.7` pixels, preservando pisos de vale com `h0 - min5 <= 2` e pontes/vitórias-régias, enquanto rejeita degraus estreitos de meio de falésia). `evaluateSupport()` ignora células com `standable === 0` e `checkCollisionAt()` bloqueia contra `cliffTopMap` (pico local `r = 5` da falésia), impedindo escalar paredões verticais usando saliências de `1–2px` como apoio.

#### 5. Folhagem Reativa (`Foliage` / `isFoliage`): Flexão Parabólica, Mola Amortecida & Acoplamento Fluido
A 6ª classe oficial (**`Foliage`**, `isFoliage: true`) permite que arbustos, flores, juncos, samambaias e árvores voxel respondam organicamente ao vento e à passagem de personagens (`Character`) em **Pure Canvas 2D** mantendo nitidez pixel-perfect:

- **Propriedades Oficiais do Asset `Foliage`**:
  - `isFoliage: true`
  - `rigidity` (`0..1`): rigidez estrutural (`0` = muito flexível, ex.: juncos/flores; `1` = quase rígido, ex.: troncos grossos).
  - `windScale`: multiplicador da resposta ao campo de vento `WindField`.
  - `pushRadius`: raio (em unidades de mundo) no qual personagens/entidades exercem empuxo lateral ao atravessar ou roçar a folhagem.
  - `pushStrength`: intensidade da força repulsiva $\mathbf{F}_{\text{push}}$ aplicada ao vetor de flexão.
  - `leafColors`: paleta de cores das folhas/pétalas desprendidas para partículas e itens flutuantes.

1. **Flexão Parabólica em Balanço (*Cantilever Slice Bend*)**:
   $$\Delta\mathbf{p}(s_z) = \left(\frac{s_z}{H - 1}\right)^2 \mathbf{b}$$
   - A base (`s_z = 0`) fica **100% cravada no solo** ($\Delta\mathbf{p}(0) = \mathbf{0}$) enquanto cada fatia superior $s_z$ translada em proporção quadrática até a copa ($s_z = H - 1$), curvando suavemente o volume sem rotacionar nem borrar pixels individuais.
2. **Mola Amortecida + Interferência (`WindField` & Entidades)**:
   $$\mathbf{a} = k_{\text{stiff}}\big(\mathbf{W}(x,y,t)\cdot \text{windScale}\cdot(1 - \text{rigidity}) - \mathbf{b}\big) + \mathbf{F}_{\text{push}}(\text{entidades}) - c_{\text{damp}}\,\mathbf{v}$$
   - Integra posição de flexão $\mathbf{b}$ e velocidade $\mathbf{v}$ com rigidez restauradora $k_{\text{stiff}}$, amortecimento $c_{\text{damp}}$, vento local $\mathbf{W}(x,y,t)$ ponderado por `windScale * (1 - rigidity)` e interferência radial $\mathbf{F}_{\text{push}}$ de personagens próximos (`pushRadius`, `pushStrength`).
3. **Acoplamento Fluido ↔ Folhagem**:
   - Personagens abrindo caminho dentro de `pushRadius` desprendem folhas/pétalas (`leafColors`) diretamente para `particlesByZ` (conduzidas pelo vento `WindField` com oclusão 360°).
   - Pétalas e folhas que tocam células `MAT_WATER` convertem-se em **`floatingItems`** levados pela correnteza **`WaterFlow`** até o ponto de escoamento (*Drain Sink* com *smoothstep* até `u -> 0` e *despawn*).

---
