# 2.5D Fluids, Destruction, Buoyancy, Thermo, Granular, Verlet & Seeded Generation

> Reference for the `pixel-art-3d` skill. Read [`../SKILL.md`](../SKILL.md) first; the mandatory rules there take precedence.

### 10. Mecânica de Fluidos 2.5D (Vento, Correnteza com Escoamento & Buffer de Ondas 2D)
Para dar vida atmosférica e hidrodinâmica em **Pure Canvas 2D** dentro do motor micro-voxel `1080×1080` (~60 FPS) sem dependências externas:

- **Campo de Vento Vetorial (`WindField`)**:
  $$\mathbf{W}(x,y,t) = \mathbf{W}_{\text{base}} + \mathbf{W}_{\text{gust}}\sin(\mathbf{k}\cdot\mathbf{p} - \omega t) + A_{\text{turb}}\,\text{fbm}(\mathbf{p}f - \mathbf{v}_w t) + \sum \mathbf{I}_i e^{-d^2/r^2}$$
  - Combina vento predominante ($\mathbf{W}_{\text{base}}$), rajadas senoidais viajantes ($\mathbf{W}_{\text{gust}}$), turbulência advectada (`fbm`) e impulsos locais transitórios ($\mathbf{I}_i$, como passos, saltos ou golpes).
  - **Modulação Topográfica**: aplique ganho por altitude (**`altBoost`**) em cristas/platôs expostos e **sombra topográfica de paredões (`∇h · W < 0`)** para atenuar o vento a sotavento de falésias e morros, criando bolsas naturais de calmaria e alimentando `grassTipSlices` e `particlesByZ`.

- **Correnteza (`WaterFlow` / `sampleWaterFlow`), Escoamento & Dipolo de Rankine**:
  - **Advecção tangente ao rio**: partículas flutuantes (`floatingItems`), folhas e espumas seguem o campo tangencial $\mathbf{u}(\mathbf{p}_t)$ do curso d'água via $\mathbf{p}_{t+\Delta t} = \mathbf{p}_t + \mathbf{u}(\mathbf{p}_t)\,\Delta t$.
  - **Desvio Potencial por Dipolo de Rankine (`sampleWaterFlow`) & Linhas de Corrente RK2 (`flowStreaks`, pool `180`)**: deflexão analítica sem grade adicional ao redor de obstáculos cilíndricos (`boulders`, pilares de margem `ruin_pillar`, `logs` e `Character` vadeando em `MAT_SHALLOW` com raio `r`) retornados por **`getActiveWaterObstacles`** (em cache por frame):
    $$\mathbf{u}(\mathbf{p}) = \mathbf{u}_0 + \sum_k \frac{r_k^2}{\|\mathbf{d}_k\|^4}\Big(\|\mathbf{d}_k\|^2\mathbf{u}_0 - 2(\mathbf{u}_0\cdot\mathbf{d}_k)\mathbf{d}_k\Big)$$
    dividindo `floatingItems`, desprendendo espuma de esteira (*wake foam*) e integrando **`flowStreaks`** (pool `180`) por **Runge-Kutta de 2ª ordem (Midpoint RK2)** diretamente sobre `sampleWaterFlow`, com detector de obstáculo em estêncil de 5 pontos para partir linhas de fluxo fisicamente e modular cor/opacidade no cisalhamento de proa/flanco pela deflexão normalizada **`deflect`**.
  - **Escoamento Obrigatório (*Drain Sink*)**: todo `WaterFlow` deve possuir um ponto ou zona terminal de sumidouro na **foz/mar aberto** (ou no **centro de lago**), aplicando **atenuação obrigatória por *smoothstep* até zero (`u -> 0`)** seguida de *fade-out*/despawn no dreno — evitando acúmulo infinito de partículas na foz ou presas nas margens.

- **Simulação Conservativa de Cachoeira por Tubos Virtuais (`waterfallSim` `40×26`, `WF_CELL = 4`)**:
  - **Solver Local de Fluxo em 4 Vizinhos & Queda Balística em Paredão**: malha `40×26` (`WF_CELL = 4`) com fluxos virtuais conservativos nos 4 vizinhos dirigidos pelo gradiente de carga hidráulica total $H = h + \text{bedZ}$, fonte de entrada (*inflow source*) no topo e sumidouro do poço (*plunge-pool sink*) acoplado ao `WaveBuffer`. Em declives íngremes de falésia, a **supressão de tubos laterais** (**`latGain = 0.025`**, **`latDamp = 0.45`**) evita sangramento transversal artificial na queda vertical, garantindo que rochas intactas esculpam um verdadeiro vão de rocha seca (*dry rock cleft*) entre os jatos bifurcados; qualquer espuma estática pintada na base do poço é removida para que a espuma de impacto siga apenas os jatos vivos.
  - **Acoplamento Dinâmico com `Destructible` (`wfBlockH` / `rebuildWaterfallBlocks()`)**: grade de obstáculos `wfBlockH` integrada ao `bedZ` faz o fluxo da cachoeira se dividir ao redor de rochas e ruínas; quando uma rocha de represa (**`isDamBoulder`**) é fragmentada (`'crumble'` via `tool_pickaxe`), ela estilhaça completamente (sem toco remanescente e com obstrução zero em `wfBlockH`) e **`rebuildWaterfallBlocks()`** reconstrói `wfBlockH` em tempo real para que a queda volte a se unir sobre o leito liberado.

- **Água Rasa Caminhável (`MAT_SHALLOW = 8`)**:
  - Faixas de praia, vaus de rio (*river fords*) e bordas de poço de cachoeira marcadas com `MAT_SHALLOW = 8` mantêm **`standable = 1`** (atravessáveis a pé com **zero dano/respawn**).
  - Integradas ao `WaveBuffer` via predicado unificado **`isWetMat`** (`MAT_WATER` ou `MAT_SHALLOW`), aplicando **arrasto de vadeio `0.86×`** ao `Character`, marolas direcionais de esteira (*directional wake ripples*) e partículas de respingo em `particlesByZ`.

- **Buffer Local de Ondas 2D (`WaveBuffer` `120×80`, 30 Hz)**:
  $$u_{t+1} = \left(\frac{u(x-1,y) + u(x+1,y) + u(x,y-1) + u(x,y+1)}{2} - u_{t-1}\right)\cdot\gamma$$
  - Grade local centrada na janela da câmera (`120×80`, passo fixo **30 Hz**) para custo mínimo de CPU.
  - **Margens Secas, Máscara de Obstáculos & Advecção *Upwind* de Esteiras de Kelvin**: células fora de `isWetMat` (`MAT_WATER` / `MAT_SHALLOW`) e células ocupadas por obstáculos sólidos (`getActiveWaterObstacles`) impõem $u = 0$ para reflexão natural, enquanto a **advecção semi-Lagrangiana *upwind*** (deslocamento de `waveCurr` a montante ao longo do fluxo) transforma anéis estáticos em **esteiras de Kelvin em V a jusante** ao redor de rochas, pilares, troncos e do `Character` vadeando.
  - **Camada Esponja nas 6 Células de Borda + Cutoff**: nas **6 células mais externas** do buffer, reduza o amortecimento de **$\gamma = 0.955$** (interior) para **$\gamma = 0.72$** (borda esponja) e aplique corte de repouso **`|u| < 0.008 -> 0`**, eliminando ecos nas bordas da tela e garantindo que toda energia tenda a zero em repouso.
  - **Oclusão 3D Real no Loop Z-Slice**: desenhe as cristas do `WaveBuffer` **dentro do loop *slice-by-slice*** nas cotas de superfície aquática (ex.: **`z = -2`** no nível baixo/mar e **`z = 13`** em lagos elevados), mantendo oclusão correta sob pontes em arco, penhascos e personagens.

### 11. Destruição Procedural de Componentes (`Destructible` & `zCut`)
Para tornar árvores, estruturas/ruínas/pedras e folhagem baixa destrutíveis/colhíveis em **Pure Canvas 2D** sem modelar sprites de queda separados:

- **Divisão por Fatia de Corte (`zCut`)**: O mesmo *slice sheet* voxel é dividido logicamente no eixo Z em duas partes sem duplicar assets:
  - **Base / Toco Fixo (`0 .. zCut - 1`)**: permanece ancorado no solo e tem seu collider convertido dinamicamente para **`'platform'`** (permitindo que personagens pulem e subam no toco/base remanescente).
  - **Parte Superior Dinâmica (`zCut .. count - 1`)**: desacoplada para animar queda, fratura ou colheita conforme o modo de destruição configurado.

- **3 Modos Unificados (`'chop'`, `'crumble'`, `'trim'`)**:
  1. **`'chop'` (Árvores) — Pêndulo Invertido 3D**:
     $$\ddot{\phi} = \frac{3g}{2L}\sin(\phi), \qquad \phi_0 = 0.08 \longrightarrow \frac{\pi}{2}$$
     Projeta cada fatia $s_z \in [z_{\text{cut}},\, \text{count}-1]$ em coordenadas 3D reais com $\Delta z = s_z - z_{\text{cut}}$ e direção unitária de tombamento $(\hat{d}_x, \hat{d}_y)$:
     $$x(s_z) = x_0 + \Delta z\sin(\phi)\hat{d}_x, \qquad y(s_z) = y_0 + \Delta z\sin(\phi)\hat{d}_y, \qquad z(s_z) = z_{\text{cut}} + \Delta z\cos(\phi)$$
     Desenhado **dentro do loop *slice-by-slice*** para oclusão 3D real atrás de morros, pontes e outros props. Ao impactar o solo ($\phi \ge \pi/2$): emite rajada de folhas amostradas da própria paleta do modelo (`particlesByZ`), gera onda no **`WaveBuffer`** caso a copa caia sobre `MAT_WATER`, e gera drops `wood_log` quicando com gravidade e arrasto por correnteza (`WaterFlow`).
  2. **`'crumble'` (Estruturas / Ruínas / Pedras)**: mantém a base lascada (`0 .. zCut - 1`) no mundo como collider **`'platform'`** e fratura o topo (`zCut .. count - 1`) em fragmentos balísticos (`stone_chunk`) e nuvem de poeira amostrada da própria paleta; para rochas de represa de cachoeira (**`isDamBoulder`**), estilhaça completamente sem deixar toco remanescente nem obstrução residual em `wfBlockH` e dispara **`rebuildWaterfallBlocks()`** ao quebrar (`tool_pickaxe`).
  3. **`'trim'` (Folhagem Baixa)**: dispara vibração elástica intensa na mola da **`Foliage`** e colhe a copa em uma nuvem de pétalas/folhas conduzidas pelo **`WindField`** (e `WaterFlow` ao atingir água).

- **Ação & Multiplicadores de Ferramenta (`KeyR` / Clique = Ação / `KeyQ` & `KeyE` = Girar / `KeyC` = Spawn)**:
  - `KeyR` ou clique simples no canvas executa a ação direcional (e `KeyQ` / `KeyE` mantêm o giro orbital da câmera; `KeyC` retorna ao spawn).
  - **3ª Lei de Newton (Ação e Reação)**: direção de queda/estilhaços combina `65% (alvo - gato) + 35% (olhar)` com recuo leve no personagem.
  - **Multiplicadores por afinidade**: `tool_axe` aplica **`2×`** em `'chop'`; `tool_pickaxe` aplica **`2×`** em `'crumble'`; `tool_hoe` aplica **`2×`** em `'trim'`; e a interação padrão sem ferramenta aplica **`1×`** em todos os modos.

### 13. Empuxo de Arquimedes, Deslocamento Local & Acoplamento Onda ↔ Corpo Rígido
- **Empuxo Vertical (`debrisDrops`)**: corpos pouco densos (`wood_log`, persistentes) oscilam em mola-amortecedor sobre `WaveBuffer` ($z_{\text{surf}} + 1.4\,u$), enquanto densos (`stone_chunk`) afundam até o leito `dc.h`.
- **Deriva por Gradiente & Deslocamento Local (`getLocalArchimedesRise`)**: leitura de $-\nabla u$ via `sampleWaveHeightAndGrad`; entrada/saída irradia $\Delta V_{\text{sub}}$ no `WaveBuffer` e eleva o nível apenas na mesma cota d'água num raio **`<= 64u`** (lagos isolados não afetam outros corpos d'água).

### 14. Termodinâmica 2D, Difusão de Calor & Combustão (`stepThermodynamics` `48×36`, 15 Hz)
- **Difusão + Advecção pelo Vento + Resfriamento**:
  $$\frac{\partial T}{\partial t} = \alpha\,\nabla^2 T - \beta\,(\mathbf{W}\cdot\nabla T) - \lambda\,T$$
- **Umidade & Limiar de Ignição**: calor evapora umidade $M$ antes de $T$ atingir $T_{\text{ign}} = 42$; apenas células secas com `fuel > 0.05` queimam até exaurir `fuel`, enquanto `MAT_WATER` / `MAT_SHALLOW` zeram $T$ soltando vapor.

### 15. Matéria Granular (Ângulo de Repouso) & Re-Bake Incremental (`Dirty Rect`)
- **Avalanche por Talus (`relaxGranularBox`)**: células granulares (`MAT_SAND` `talus = 2`, `MAT_PEAK` `talus = 3`) transferem `1u` para vizinhos mais baixos conservando massa.
- **Re-Bake Incremental (`rebakeTerrainDirtyRect`)**: atualiza apenas o retângulo `[mx0..mx1, my0..my1]` nos `terrainSlices[z]` afetados via `getImageData` / `putImageData` (~60 FPS).

### 16. Tecidos, Cordas & Bandeirinhas (Integração de Verlet 3D)
- **Verlet com Restrições de Distância (`verletChains`)**:
  $$\mathbf{x}_{t+1} = \mathbf{x}_t + (\mathbf{x}_t - \mathbf{x}_{t-1})\,\gamma + \mathbf{a}\,\Delta t^2, \qquad \mathbf{a} = \mathbf{g} + \mathbf{W}(x,y,t)\,k_{\text{wind}} + \mathbf{F}_{\text{cat}}$$
  4 iterações de Gauss-Seidel por passo, renderizadas por fatia Z com oclusão 3D real.

### 17. Geração Procedural por Seed (`WORLD_SEED`) & Arquétipos de Árvores
- PRNG determinístico `mulberry32(WORLD_SEED)` (`?seed=<N>` + botão `🎲 Seed`), variando `hash2i`, meandros do rio, costa, cordilheiras, lagos e **árvores procedurais** (`buildProceduralPineVariant` em 4 arquétipos — cipreste, cedro, torto, clássico — e `buildProceduralSakuraVariant` com troncos, raízes, galhos e nuvens únicas).

---
