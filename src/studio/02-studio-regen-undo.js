    // =========================================================================
    // VOXEL 3D STUDIO — UNDO/REDO & REGENERAÇÃO PROCEDURAL / HÍBRIDA
    // =========================================================================
    (function initStudioRegenAndUndo() {
      const S = window.__STUDIO__;
      if (!document.getElementById('studioOverlay') || !S) return;

      const {
        pinnedMask, sculptH, syncSculptFromHmap,
        clearAllProps, resetTerrainLayers,
        undoStack, redoStack,
        baseKindSel, genModeSel
      } = S;

      function makeSnapshot() {
        return {
          h: new Float32Array(sculptH),
          cf: new Int16Array(caveFloor),
          cc: new Int16Array(caveCeil),
          m: new Uint8Array(matMap),
          wd: new Uint8Array(waterDepth),
          p: new Uint8Array(pinnedMask),
          v: typeof voidMask !== 'undefined' ? new Uint8Array(voidMask) : null,
          cov: typeof coverMap !== 'undefined' ? new Uint8Array(coverMap) : null,
          springs: waterSprings.map(sp => ({ wx: sp.wx, wy: sp.wy, z: sp.z })),
          props: props.filter(p => !p.destroyed).map(p => ({
            modelKey: p.modelKey, wx: p.wx, wy: p.wy, liftZ: p.wz,
            angle: p.selfAngle, scale: p.scale, pinned: !!p.pinned, mix: p.mix, scatterR: p.scatterR
          }))
        };
      }

      function restoreSnapshot(snap) {
        sculptH.set(snap.h);
        for (let i = 0; i < hmap.length; i++) hmap[i] = Math.round(sculptH[i]);
        if (snap.cf && snap.cc) {
          caveFloor.set(snap.cf);
          caveCeil.set(snap.cc);
        } else {
          caveFloor.fill(-32768);
          caveCeil.fill(-32768);
        }
        matMap.set(snap.m);
        if (typeof voidMask !== 'undefined') { if (snap.v) voidMask.set(snap.v); else voidMask.fill(0); }
        if (typeof coverMap !== 'undefined') { if (snap.cov) coverMap.set(snap.cov); else coverMap.fill(0); }
        if (snap.wd) waterDepth.set(snap.wd);
        else waterDepth.fill(0);
        pinnedMask.set(snap.p);
        waterSprings.length = 0;
        if (Array.isArray(snap.springs)) {
          for (const sp of snap.springs) waterSprings.push({ wx: sp.wx, wy: sp.wy, z: sp.z || 0 });
        }
        if (Array.isArray(snap.props)) {
          clearAllProps();
          for (const sp of snap.props) {
            const before = props.length;
            addProp(sp.modelKey, sp.wx, sp.wy, {
              allowOnPath: true, allowInWater: true,
              liftZ: sp.liftZ, angle: sp.angle, scale: sp.scale
            });
            if (props.length > before) {
              const np = props[props.length - 1];
              np.pinned = !!sp.pinned;
              if (sp.mix) { np.mix = sp.mix; np.scatterR = sp.scatterR; }
            }
          }
        }
        if (typeof buildStandableMap === 'function') buildStandableMap();
        if (typeof initFlowStreaks === 'function') initFlowStreaks();
        bakeTerrainSlices();
        bakeMinimapBase();
      }

      function pushUndoSnapshot(clearRedo = true) {
        if (undoStack.length >= 12) undoStack.shift();
        undoStack.push(makeSnapshot());
        if (clearRedo) redoStack.length = 0;
      }

      function popUndoSnapshot() {
        const snap = undoStack.pop();
        if (!snap) return;
        if (redoStack.length >= 12) redoStack.shift();
        redoStack.push(makeSnapshot());
        restoreSnapshot(snap);
      }

      function popRedoSnapshot() {
        const snap = redoStack.pop();
        if (!snap) return;
        if (undoStack.length >= 12) undoStack.shift();
        undoStack.push(makeSnapshot());
        restoreSnapshot(snap);
      }

      // Controles do Gerar: altura do relevo (×1..×4) e profundidade do mar (6..60)
      const GEN = (S.genParams = S.genParams || { relief: 1, sea: 6 });

      // 5. Terreno Procedural Genérico do Studio (sem mapa hardcodado do Vale Felino)
      function generateProceduralStudioTerrain(seed, baseKind = (baseKindSel ? baseKindSel.value : 'island')) {
        setWorldSeed(seed);
        document.getElementById('seedInput').value = WORLD_SEED;
        if (typeof bridges !== 'undefined') bridges.length = 0;
        if (typeof npcs !== 'undefined') npcs.length = 0;
        if (typeof collectibles !== 'undefined') collectibles.length = 0;

        if (baseKind === 'flat') {
          hmap.fill(0);
          caveFloor.fill(-32768);
          caveCeil.fill(-32768);
          waterDepth.fill(0);
          matMap.fill(MAT_GRASS);
          return;
        }
        caveFloor.fill(-32768);
        caveCeil.fill(-32768);
        waterDepth.fill(0);

        genTerrainRegion(baseKind, 0, 0, mw - 1, mh - 1);
      }

      // Altura procedural de um ponto do mundo (coordenada ABSOLUTA em unidades de mundo).
      // 'infinite': continentes e oceanos sem borda — um ruído de baixa frequência decide terra × mar.
      function genHeight(baseKind, wx, wy) {
        const fs = 1; // escala fixa em unidades de mundo: o tamanho do mapa muda a quantidade de relevo, não o tamanho das formas
        const nBase = fbm2d(wx * 0.0022 * fs, wy * 0.0022 * fs);
        const nRidge = ridgedFbm(wx * 0.0018 * fs + 19.3, wy * 0.0018 * fs - 7.1, 3);
        let h;
        if (baseKind === 'continental') {
          const nVal = fbm2d(wx * 0.0014 * fs - 11.7, wy * 0.0014 * fs + 5.3);
          h = nBase * 20 + nRidge * 28 + nVal * 12 - 2;
        } else if (baseKind === 'infinite') {
          const cont = fbm2d(wx * 0.00045 + 41.3, wy * 0.00045 - 17.9);
          const t = Math.max(0, Math.min(1, (cont + 0.1) / 0.26));
          const land = t * t * (3 - 2 * t);
          const nVal = fbm2d(wx * 0.0014 * fs - 11.7, wy * 0.0014 * fs + 5.3);
          const hl = nBase * 20 + nRidge * 28 * (0.5 + 0.5 * land) + nVal * 12 + 3;
          const hs = -9 + nBase * 6 + cont * 8;
          h = hs + (hl - hs) * land;
        } else {
          const distEdge = Math.max(Math.abs(wx), Math.abs(wy)) / HALF_WORLD;
          const islandMask = Math.max(0, 1 - Math.pow(distEdge, 3.2));
          h = (nBase * 24 + nRidge * 28 - 4) * islandMask - (1 - islandMask) * 6;
        }
        // relevo (positivo) e fundo do mar (negativo) escalados pelos controles do Gerar
        h = h > 0 ? h * GEN.relief : h * (GEN.sea / 6);
        return Math.max(Z_MIN, Math.min(TERRAIN_Z_MAX, h));
      }
      // Gera altura + material de um retângulo de células (inclusivo); coordenada absoluta = local + origem da janela
      function genMat(h, sandMax, peakMin) {
        if (h <= -3.5) return MAT_WATER;
        if (h <= -0.8) return MAT_SHALLOW;
        if (h <= sandMax) return MAT_SAND;
        if (h >= peakMin) return MAT_PEAK;
        return MAT_GRASS;
      }
      function genTerrainRegion(baseKind, x0, y0, x1, y1) {
        const sandMax = baseKind === 'continental' ? 0.6 : 2.2;
        const peakMin = 42 * Math.max(1, GEN.relief * 0.9);
        for (let my = y0; my <= y1; my++) {
          const wy = (my - HALF_GRID + WORLD_OY) * VOX;
          for (let mx = x0; mx <= x1; mx++) {
            const wx = (mx - HALF_GRID + WORLD_OX) * VOX;
            const idx = my * mw + mx;
            const h = genHeight(baseKind, wx, wy);
            hmap[idx] = h;
            matMap[idx] = genMat(h, sandMax, peakMin);
          }
        }
      }
      // terreno de um chunk pela coordenada absoluta do chunk (fora da janela: pré-geração em tempo ocioso)
      function genTerrainChunk(baseKind, ax, ay, CH) {
        const sandMax = baseKind === 'continental' ? 0.6 : 2.2;
        const peakMin = 42 * Math.max(1, GEN.relief * 0.9);
        const h = new Int16Array(CH * CH), m = new Uint8Array(CH * CH);
        for (let y = 0; y < CH; y++) {
          const wy = (ay * CH + y - HALF_GRID) * VOX;
          for (let x = 0; x < CH; x++) {
            const v = genHeight(baseKind, (ax * CH + x - HALF_GRID) * VOX, wy);
            h[y * CH + x] = v;
            m[y * CH + x] = genMat(v, sandMax, peakMin);
          }
        }
        return { h, m };
      }

      // 6. Regeneração Total vs Híbrida (preserva áreas e props fixos)
      function regenWorld(newSeed, preservePinned, baseKindOverride = null) {
        const baseKind = baseKindOverride || (baseKindSel ? baseKindSel.value : 'island');
        if (S.infinite) {
          if (baseKind === 'infinite') { S.infinite.generate(newSeed); return; }
          S.infinite.disable();
        }
        const genMode = genModeSel ? genModeSel.value : 'hybrid';
        let savedH = null, savedCf = null, savedCc = null, savedM = null, savedWd = null, savedProps = null, savedSprings = null;
        if (preservePinned) {
          savedH = new Float32Array(hmap);
          savedCf = new Int16Array(caveFloor);
          savedCc = new Int16Array(caveCeil);
          savedM = new Uint8Array(matMap);
          savedWd = new Uint8Array(waterDepth);
          savedSprings = waterSprings.map(sp => ({ wx: sp.wx, wy: sp.wy, z: sp.z }));
          savedProps = props.filter(p => p.pinned).map(p => ({
            modelKey: p.modelKey, wx: p.wx, wy: p.wy, angle: p.selfAngle, scale: p.scale
          }));
        } else {
          pinnedMask.fill(0);
          if (typeof coverMap !== 'undefined') coverMap.fill(0);
          if (typeof voidMask !== 'undefined') voidMask.fill(0); // mundo novo: sem void (o híbrido mantém o void, que é sempre fixo)
          caveFloor.fill(-32768);
          caveCeil.fill(-32768);
          waterDepth.fill(0);
          waterSprings.length = 0;
          customWindVx.fill(0); customWindVy.fill(0);
          customFlowVx.fill(0); customFlowVy.fill(0);
        }

        generateProceduralStudioTerrain(newSeed, baseKind);

        if (preservePinned && savedH) {
          for (let i = 0; i < hmap.length; i++) {
            if (pinnedMask[i] === 1) {
              hmap[i] = savedH[i];
              caveFloor[i] = savedCf[i];
              caveCeil[i] = savedCc[i];
              matMap[i] = savedM[i];
              waterDepth[i] = savedWd[i];
            }
          }
          waterSprings.length = 0;
          if (savedSprings) {
            for (const sp of savedSprings) waterSprings.push(sp);
          }
          // Transição suave de 3 células na borda das áreas fixas
          const copyH = new Float32Array(hmap);
          for (let y = 2; y < mh - 2; y++) {
            for (let x = 2; x < mw - 2; x++) {
              const i = y * mw + x;
              if (pinnedMask[i] === 1) continue;
              let nearPinned = 0;
              for (let dy = -2; dy <= 2; dy++) {
                for (let dx = -2; dx <= 2; dx++) {
                  if (pinnedMask[(y + dy) * mw + (x + dx)] === 1) nearPinned++;
                }
              }
              if (nearPinned > 0) {
                const avg = (copyH[i - 1] + copyH[i + 1] + copyH[i - mw] + copyH[i + mw]) * 0.25;
                hmap[i] = copyH[i] * 0.45 + avg * 0.55;
                if (isWetMat(matMap[i]) && hmap[i] > -2 && typeof drainElevatedWetCell === 'function') {
                  drainElevatedWetCell(i);
                }
              }
            }
          }
        }

        // biomas por zona (praia, pedregal, floresta, matagal, campina) — só com a flora nova
        if (S.biomes) {
          if (baseKind !== 'flat' && genMode !== 'manual' && S.flora && !S.flora.legacy) S.biomes.zoneWorld();
          else S.biomes.clearZones();
        }
        if (typeof buildStandableMap === 'function') buildStandableMap();

        clearAllProps();
        resetTerrainLayers();

        // Espalha natureza procedural leve fora das áreas travadas (exceto Plano Vazio ou Tudo Fixo)
        if (baseKind !== 'flat' && genMode !== 'manual') {
          const rng = mulberry32((WORLD_SEED ^ 0x9E3779B9) >>> 0);
          const propCount = Math.max(8, Math.round(140 * (mw / 1080) * (mh / 1080)));
          const spread = HALF_WORLD * 0.72;
          const isPinnedAt = (wx, wy) => {
            const mx = Math.floor(wx / VOX + HALF_GRID), my = Math.floor(wy / VOX + HALF_GRID);
            return mx < 0 || my < 0 || mx >= mw || my >= mh || pinnedMask[my * mw + mx] === 1;
          };
          // Flora do projeto (espécies em bosques); sem ela (projeto antigo), as árvores clássicas
          const flora = !!(S.flora && S.flora.scatter(rng, isPinnedAt));
          if (flora && S.biomes) S.biomes.scatterZones(rng, isPinnedAt);
          for (let i = 0; i < propCount; i++) {
            const wx = (rng() * 2 - 1) * spread;
            const wy = (rng() * 2 - 1) * spread;
            const mx = Math.floor(wx / VOX + HALF_GRID);
            const my = Math.floor(wy / VOX + HALF_GRID);
            if (mx < 0 || my < 0 || mx >= mw || my >= mh) continue;
            if (pinnedMask[my * mw + mx] === 1) continue;
            const c = getCellAt(wx, wy);
            if (!c || isWetMat(c.mat) || c.h > 38) continue;
            const zn = flora && S.biomes ? S.biomes.zoneAt(wx, wy) : 0;
            const key = flora
              ? (zn === 4 || zn === 5 ? null : (rng() < 0.08 ? 'boulder_large' : null))
              : (rng() < 0.55 ? 'pine_tree' : (rng() < 0.8 ? 'sakura_oak' : 'boulder_large'));
            if (!key) continue;
            const before = props.length;
            addProp(key, wx, wy, { allowOnPath: false });
            if (props.length > before) props[props.length - 1].pinned = false;
          }
        }

        if (preservePinned && savedProps) {
          for (const sp of savedProps) {
            const before = props.length;
            addProp(sp.modelKey, sp.wx, sp.wy, { allowOnPath: true, angle: sp.angle, scale: sp.scale });
            if (props.length > before) props[props.length - 1].pinned = true;
          }
        }
        if (genMode === 'manual') {
          pinnedMask.fill(1);
          for (let i = 0; i < props.length; i++) props[i].pinned = true;
        }
        syncSculptFromHmap();
        if (typeof buildStandableMap === 'function') buildStandableMap();
        if (typeof initFlowStreaks === 'function') initFlowStreaks();

        bakeTerrainSlices();
        bakeMinimapBase();
      }

      function findSafeSpawnNear(wx, wy) {
        const isDry = (x, y) => {
          const br = getBridgeAt(x, y);
          if (br) return { x, y, z: getBridgeDeckZ(br, x, y) };
          const c = getCellAt(x, y);
          if (c && !isWetMat(c.mat) && c.standable) return { x, y, z: c.h };
          return null;
        };
        const direct = isDry(wx, wy);
        if (direct) return direct;
        for (let rad = VOX * 2; rad <= HALF_WORLD; rad += VOX * 3) {
          for (let a = 0; a < 16; a++) {
            const ang = (a / 16) * Math.PI * 2;
            const hit = isDry(wx + Math.cos(ang) * rad, wy + Math.sin(ang) * rad);
            if (hit) return hit;
          }
        }
        const c0 = getCellAt(wx, wy);
        return { x: wx, y: wy, z: c0 ? Math.max(0, c0.h) : 0 };
      }

      S.pushUndoSnapshot = pushUndoSnapshot;
      S.popUndoSnapshot = popUndoSnapshot;
      S.popRedoSnapshot = popRedoSnapshot;
      S.generateProceduralStudioTerrain = generateProceduralStudioTerrain;
      S.genHeight = genHeight;
      S.genTerrainRegion = genTerrainRegion;
      S.genTerrainChunk = genTerrainChunk;
      S.regenWorld = regenWorld;
      S.findSafeSpawnNear = findSafeSpawnNear;

      // Inicializa o Studio com terreno procedural neutro (sem o mapa hardcodado do Vale Felino)
      camX = 0; camY = 0;
      regenWorld(WORLD_SEED, false);
    })();
