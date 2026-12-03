    // =========================================================================
    // STUDIO: MUNDO INFINITO — janela deslizante de chunks com origem flutuante.
    // O mapa em memória é uma janela de NC×NC chunks (64×64 células) em volta do foco (personagem ou câmera).
    // Quando o foco sai do chunk central, a janela anda: dados e objetos deslocam juntos, a origem absoluta
    // (WORLD_OX/OY) acompanha, chunks que saem e foram editados vão para a loja e os que entram vêm da loja
    // ou são gerados (terreno + zonas + flora são função de seed + posição absoluta).
    // "Editado" = assinatura (terreno + objetos) diferente da gerada.
    // =========================================================================
    (function initStudioInfinite() {
      const S = window.__STUDIO__;
      if (!document.getElementById('studioOverlay') || !S) return;
      const CH = 64;
      const NC = Math.floor(mw / CH);
      const MID = Math.floor(NC / 2);
      const INF_ZOOM_MIN = 0.7; // janela 9×9: a vista afastada até aqui não chega na beirada
      const supported = mw === mh && NC * CH === mw && NC >= 5 && typeof TILE !== 'undefined' && TILE === CH;
      const st = { on: false, store: new Map(), sig: new Map(), parked: [], pendingOrigin: null, pendingGen: null, gen: { relief: 1, sea: 6 }, busy: false, shifts: 0, lastMs: 0 };
      // relevo/mar ficam congelados no mundo: mexer no controle sem regerar não pode criar emenda nos chunks novos
      function withGen(fn) {
        const g = S.genParams;
        if (!g) return fn();
        const r0 = g.relief, s0 = g.sea;
        g.relief = st.gen.relief; g.sea = st.gen.sea;
        try { return fn(); } finally { g.relief = r0; g.sea = s0; }
      }
      const keyOf = (ax, ay) => ax + ',' + ay;
      const absKey = (cx, cy) => keyOf(cx + WORLD_OX / CH, cy + WORLD_OY / CH);
      const rectOf = (cx, cy) => ({ x0: cx * CH, y0: cy * CH, x1: cx * CH + CH - 1, y1: cy * CH + CH - 1 });
      const cellOf = (wx, wy) => [Math.floor(wx / VOX + HALF_GRID), Math.floor(wy / VOX + HALF_GRID)];
      const inRect = (r, wx, wy) => { const [mx, my] = cellOf(wx, wy); return mx >= r.x0 && mx <= r.x1 && my >= r.y0 && my <= r.y1; };
      const inWindow = (wx, wy) => { const [mx, my] = cellOf(wx, wy); return mx >= 0 && my >= 0 && mx < mw && my < mh; };

      // ---------- coordenadas de objetos ----------
      const FX = ['x', 'wx', 'homeX', 'lastSafeX', 'xMin', 'xMax', 'botWx'];
      const FY = ['y', 'wy', 'homeY', 'lastSafeY', 'yMin', 'yMax', 'botWy'];
      function moveObj(o, sx, sy) {
        if (!o) return;
        for (const k of FX) if (typeof o[k] === 'number') o[k] += sx;
        for (const k of FY) if (typeof o[k] === 'number') o[k] += sy;
      }
      const has = (name) => { try { return typeof window.eval(name) !== 'undefined'; } catch (e) { return false; } };
      // listas de objetos com coordenada de mundo (as que existirem nesta página)
      function entityLists() {
        const out = [];
        for (const n of ['props', 'propColliders', 'platformColliders', 'fallingBodies', 'debrisDrops', 'npcs', 'collectibles', 'toolPickups',
          'particles', 'floatingItems', 'windImpulses', 'voidWetEdges', 'waterSprings', 'bridges', 'waterfallDrops']) {
          if (has(n)) out.push([n, window.eval(n)]);
        }
        return out;
      }
      const filterInPlace = (arr, keep) => { let j = 0; for (let i = 0; i < arr.length; i++) if (keep(arr[i])) arr[j++] = arr[i]; arr.length = j; };

      // ---------- células de um chunk (loja) ----------
      function cellArrays() {
        const z = S.biomes && S.biomes.zones ? S.biomes.zones() : null;
        return [['h', hmap], ['cf', caveFloor], ['cc', caveCeil], ['m', matMap], ['wd', waterDepth], ['p', S.pinnedMask],
          ['v', voidMask], ['cov', coverMap], ['sh', shadowMask], ['ng', noGrassMask], ['z', z]].filter(([, a]) => a);
      }
      function propsIn(r) { return props.filter((p) => !p.destroyed && inRect(r, p.wx, p.wy)); }
      // assinatura do chunk: terreno + objetos (posição/modelo/travado)
      function chunkHash(cx, cy) {
        let h = 2166136261;
        const r = rectOf(cx, cy);
        for (const A of [hmap, matMap, coverMap, voidMask, waterDepth, caveFloor, caveCeil, S.pinnedMask]) {
          for (let y = r.y0; y <= r.y1; y++) { const row = y * mw; for (let x = r.x0; x <= r.x1; x++) h = Math.imul(h ^ (A[row + x] & 0xffff), 16777619); }
        }
        const ax = WORLD_OX * VOX, ay = WORLD_OY * VOX; // posição absoluta: a local muda a cada deslocamento
        const list = propsIn(r).map((p) => p.modelKey + '@' + Math.round((p.wx + ax) * 4) + ',' + Math.round((p.wy + ay) * 4) + (p.pinned ? '!' : '')).sort();
        for (const s of list) for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
        return h >>> 0;
      }
      const isEdited = (cx, cy) => { const k = absKey(cx, cy); return !st.sig.has(k) || st.sig.get(k) !== chunkHash(cx, cy); };

      function packChunk(cx, cy) {
        const r = rectOf(cx, cy);
        const cells = {};
        for (const [k, A] of cellArrays()) {
          const out = new A.constructor(CH * CH);
          for (let y = 0; y < CH; y++) out.set(A.subarray((r.y0 + y) * mw + r.x0, (r.y0 + y) * mw + r.x0 + CH), y * CH);
          cells[k] = out;
        }
        const bx = (r.x0 - HALF_GRID) * VOX, by = (r.y0 - HALF_GRID) * VOX; // canto do chunk (mundo local)
        const local = (o) => { const c = Object.assign({}, o); moveObj(c, -bx, -by); return c; };
        return {
          cells,
          props: propsIn(r).map((p) => ({
            k: p.modelKey, x: +(p.wx - bx).toFixed(2), y: +(p.wy - by).toFixed(2), z: p.wz, a: +p.selfAngle.toFixed(3), s: +p.scale.toFixed(3),
            ...(p.pinned ? { p: 1 } : {}), ...(p.mix ? { m: p.mix, r: p.scatterR } : {})
          })),
          bridges: bridges.filter((b) => inRect(r, (b.xMin + b.xMax) / 2, (b.yMin + b.yMax) / 2)).map(local),
          springs: waterSprings.filter((s) => inRect(r, s.wx, s.wy)).map(local)
        };
      }
      function unpackChunk(cx, cy, e) {
        const r = rectOf(cx, cy);
        if (e.cells.z && S.biomes && S.biomes.zones && !S.biomes.zones()) S.biomes.zoneRegion(0, 0, -1, -1); // cria o mapa de zonas vazio
        for (const [k, A] of cellArrays()) {
          const src = e.cells[k];
          if (!src || src.length !== CH * CH) continue;
          for (let y = 0; y < CH; y++) A.set(src.subarray(y * CH, y * CH + CH), (r.y0 + y) * mw + r.x0);
        }
        const bx = (r.x0 - HALF_GRID) * VOX, by = (r.y0 - HALF_GRID) * VOX;
        for (const b of e.bridges || []) { const c = Object.assign({}, b); moveObj(c, bx, by); bridges.push(c); }
        for (const s of e.springs || []) { const c = Object.assign({}, s); moveObj(c, bx, by); waterSprings.push(c); }
        for (const p of e.props || []) {
          const before = props.length;
          addProp(p.k, bx + p.x, by + p.y, { allowOnPath: true, allowInWater: true, liftZ: p.z, angle: p.a, scale: p.s });
          if (props.length > before) {
            const np = props[props.length - 1];
            np.pinned = !!p.p;
            if (p.m) { np.mix = p.m; np.scatterR = p.r; }
          }
        }
      }
      function resetCells(cx, cy) {
        const r = rectOf(cx, cy);
        const z = S.biomes && S.biomes.zones ? S.biomes.zones() : null;
        for (let y = r.y0; y <= r.y1; y++) {
          const a = y * mw + r.x0, b = a + CH;
          caveFloor.fill(-32768, a, b); caveCeil.fill(-32768, a, b);
          waterDepth.fill(0, a, b); voidMask.fill(0, a, b); coverMap.fill(0, a, b); S.pinnedMask.fill(0, a, b);
          shadowMask.fill(0, a, b); noGrassMask.fill(0, a, b); biomeMap.fill(0, a, b); cliffMask.fill(0, a, b);
          if (z) z.fill(0, a, b);
        }
      }

      // ---------- geração por chunk (determinística: seed + posição absoluta) ----------
      function chunkRng(cx, cy) {
        const ax = cx + WORLD_OX / CH, ay = cy + WORLD_OY / CH;
        let h = (Math.imul(ax, 73856093) ^ Math.imul(ay, 19349663) ^ Math.imul(WORLD_SEED | 0, 83492791)) >>> 0;
        h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
        return mulberry32(h);
      }
      function populate(cx, cy) {
        const r = rectOf(cx, cy);
        const rng = chunkRng(cx, cy);
        // fora do chunk = bloqueado: objetos nunca atravessam para o vizinho (cada chunk se regenera sozinho)
        const isBlocked = (wx, wy) => !inRect(r, wx, wy) || S.pinnedMask[cellOf(wx, wy)[1] * mw + cellOf(wx, wy)[0]] === 1;
        const flora = !!(S.flora && S.flora.scatter(rng, isBlocked, r));
        if (flora && S.biomes) S.biomes.scatterZones(rng, isBlocked, r);
        // pedras soltas / árvores clássicas, na mesma média por área do Gerar do mapa (140 por 1080²)
        const n = Math.floor(140 * (CH * CH) / (1080 * 1080) + rng());
        for (let i = 0; i < n; i++) {
          const wx = (r.x0 + rng() * CH - HALF_GRID) * VOX, wy = (r.y0 + rng() * CH - HALF_GRID) * VOX;
          const c = getCellAt(wx, wy);
          if (!c || isWetMat(c.mat) || c.h > 38 || isBlocked(wx, wy)) continue;
          const zn = flora && S.biomes ? S.biomes.zoneAt(wx, wy) : 0;
          const key = flora
            ? (zn === 4 || zn === 5 ? null : (rng() < 0.08 ? 'boulder_large' : null))
            : (rng() < 0.55 ? 'pine_tree' : (rng() < 0.8 ? 'sakura_oak' : 'boulder_large'));
          if (!key) continue;
          const before = props.length;
          addProp(key, wx, wy, { allowOnPath: false, angle: rng() * Math.PI * 2, scale: 0.9 + rng() * 0.22 });
          if (props.length > before) props[props.length - 1].pinned = false;
        }
      }
      // chunks entrando na janela: da loja (editados) ou gerados agora
      // defer = true (deslocamento): o terreno entra já; zonas + flora + assinatura ficam para os próximos quadros
      // (o chunk novo está a ~4 chunks do foco, fora da tela) — ver finishPending
      function enterChunks(list, defer = false) { return withGen(() => enterChunksRaw(list, defer)); }
      const pendingPop = new Set(); // chaves absolutas de chunks com terreno mas ainda sem zonas/flora
      function finishChunk(cx, cy) {
        const r = rectOf(cx, cy);
        if (S.biomes && S.flora && !S.flora.legacy) S.biomes.zoneRegion(r.x0, r.y0, r.x1, r.y1, true);
        populate(cx, cy);
        st.sig.set(absKey(cx, cy), chunkHash(cx, cy));
      }
      function finishPending(budgetMs, fcx, fcy) {
        const t0 = performance.now();
        const ocx = WORLD_OX / CH, ocy = WORLD_OY / CH;
        const list = [...pendingPop].map((k) => { const [ax, ay] = k.split(',').map(Number); return [ax - ocx, ay - ocy, k]; })
          .sort((a, b) => ((a[0] - fcx) ** 2 + (a[1] - fcy) ** 2) - ((b[0] - fcx) ** 2 + (b[1] - fcy) ** 2));
        for (const [cx, cy, k] of list) {
          if (performance.now() - t0 > budgetMs) break;
          pendingPop.delete(k);
          withGen(() => finishChunk(cx, cy));
          // cobertura/pedregal/sombras mudaram: refaz os blocos de desenho do chunk
          const r = rectOf(cx, cy);
          invalidateTiles(r.x0 - 1, r.y0 - 1, r.x1 + 1, r.y1 + 1);
        }
      }
      function enterChunksRaw(list, defer) {
        const gen = [];
        for (const [cx, cy] of list) {
          resetCells(cx, cy);
          const k = absKey(cx, cy);
          const e = st.store.get(k);
          if (e) { unpackChunk(cx, cy, e); st.store.delete(k); st.sig.delete(k); }
          else {
            const r = rectOf(cx, cy);
            const pre = pregen.get(k);
            if (pre) {
              for (let y = 0; y < CH; y++) { hmap.set(pre.h.subarray(y * CH, y * CH + CH), (r.y0 + y) * mw + r.x0); matMap.set(pre.m.subarray(y * CH, y * CH + CH), (r.y0 + y) * mw + r.x0); }
              pregen.delete(k);
            } else S.genTerrainRegion('infinite', r.x0, r.y0, r.x1, r.y1);
            gen.push([cx, cy]);
          }
        }
        if (defer) { for (const [cx, cy] of gen) pendingPop.add(absKey(cx, cy)); return; }
        if (S.biomes && S.flora && !S.flora.legacy) for (const [cx, cy] of gen) { const r = rectOf(cx, cy); S.biomes.zoneRegion(r.x0, r.y0, r.x1, r.y1, true); }
        for (const [cx, cy] of gen) populate(cx, cy);
        for (const [cx, cy] of gen) st.sig.set(absKey(cx, cy), chunkHash(cx, cy));
      }

      // ---------- pré-geração: terreno do anel de chunks logo fora da janela, em tempo ocioso ----------
      const pregen = new Map();
      let pregenSig = '';
      function pregenStep(budgetMs, fcx, fcy) {
        const sig = WORLD_SEED + ':' + st.gen.relief + ':' + st.gen.sea;
        if (sig !== pregenSig) { pregen.clear(); pregenSig = sig; }
        const t0 = performance.now();
        const ocx = WORLD_OX / CH, ocy = WORLD_OY / CH;
        const want = [];
        for (let cy = -1; cy <= NC; cy++) for (let cx = -1; cx <= NC; cx++) {
          if (cx >= 0 && cy >= 0 && cx < NC && cy < NC) continue;
          const k = keyOf(cx + ocx, cy + ocy);
          if (!pregen.has(k) && !st.store.has(k)) want.push([cx, cy, k, (cx - fcx) ** 2 + (cy - fcy) ** 2]);
        }
        want.sort((a, b) => a[3] - b[3]);
        for (const [cx, cy, k] of want) {
          if (performance.now() - t0 > budgetMs) break;
          pregen.set(k, withGen(() => S.genTerrainChunk('infinite', cx + ocx, cy + ocy, CH)));
        }
        if (pregen.size > 6 * NC) {
          for (const k of [...pregen.keys()]) {
            const [ax, ay] = k.split(',').map(Number);
            if (ax - ocx < -2 || ay - ocy < -2 || ax - ocx > NC + 1 || ay - ocy > NC + 1) pregen.delete(k);
          }
        }
      }

      // ---------- deslocamento ----------
      function shiftArr(A, dx, dy) {
        const W = mw, H = mh;
        const xs = Math.max(0, -dx), xe = Math.min(W, W - dx);
        if (xe <= xs) return;
        const rowCopy = (y) => { const sy = y + dy; if (sy < 0 || sy >= H) return; A.copyWithin(y * W + xs, sy * W + xs + dx, sy * W + xe + dx); };
        if (dy >= 0) for (let y = 0; y < H; y++) rowCopy(y);
        else for (let y = H - 1; y >= 0; y--) rowCopy(y);
      }
      function shiftFlowGrid(A, dx, dy) {
        if (typeof FLOW_GRID_STEP === 'undefined' || dx % FLOW_GRID_STEP || dy % FLOW_GRID_STEP) { A.fill(0); return; }
        const W = FLOW_GRID_W, gx = dx / FLOW_GRID_STEP, gy = dy / FLOW_GRID_STEP;
        const tmp = new Float32Array(A.length);
        for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const sx = x + gx, sy = y + gy; if (sx >= 0 && sy >= 0 && sx < W && sy < W) tmp[y * W + x] = A[sy * W + sx]; }
        A.set(tmp);
      }
      function shift(dcx, dcy) {
        const t0 = performance.now();
        st.busy = true;
        const dx = dcx * CH, dy = dcy * CH;
        // 1. chunks que saem: editados vão para a loja
        for (let cy = 0; cy < NC; cy++) for (let cx = 0; cx < NC; cx++) {
          const nx = cx - dcx, ny = cy - dcy;
          if (nx >= 0 && ny >= 0 && nx < NC && ny < NC) continue;
          const k = absKey(cx, cy);
          if (pendingPop.has(k)) pendingPop.delete(k); // nunca terminou de nascer: não foi editado
          else if (isEdited(cx, cy)) st.store.set(k, packChunk(cx, cy));
          st.sig.delete(k);
        }
        // 2. objetos: deslocam; os de fora saem (personagens/peixes ficam estacionados até a área voltar)
        const sx = -dx * VOX, sy = -dy * VOX;
        for (const [, list] of entityLists()) for (const o of list) moveObj(o, sx, sy);
        if (has('verletChains')) for (const ch of verletChains) for (const nd of ch.nodes || []) moveObj(nd, sx, sy);
        // rastros da correnteza: posição + histórico (pares x, y); os que saem renascem sozinhos ao envelhecer
        if (has('flowStreaks')) for (const s of flowStreaks) { s.x += sx; s.y += sy; if (s.hist) for (let k = 0; k < s.hLen; k++) { s.hist[k * 2] += sx; s.hist[k * 2 + 1] += sy; } }
        moveObj(player, sx, sy);
        if (has('carriedDrop') && carriedDrop) moveObj(carriedDrop, sx, sy);
        camX += sx; camY += sy;
        for (const p of st.parked) moveObj(p.o, sx, sy);
        const parkOut = (name) => { if (!has(name)) return; const L = window.eval(name); filterInPlace(L, (o) => { const x = o.wx ?? o.x, y = o.wy ?? o.y; if (inWindow(x, y)) return true; st.parked.push({ name, o }); return false; }); };
        ['npcs', 'collectibles', 'toolPickups'].forEach(parkOut);
        filterInPlace(props, (p) => inWindow(p.wx, p.wy));
        filterInPlace(foliageProps, (p) => inWindow(p.wx, p.wy));
        for (const n of ['propColliders', 'platformColliders', 'fallingBodies', 'debrisDrops', 'particles', 'floatingItems', 'windImpulses', 'voidWetEdges', 'waterSprings', 'waterfallDrops']) {
          if (has(n)) filterInPlace(window.eval(n), (o) => inWindow(o.wx ?? o.x, o.wy ?? o.y));
        }
        filterInPlace(bridges, (b) => inWindow((b.xMin + b.xMax) / 2, (b.yMin + b.yMax) / 2));
        if (has('verletChains')) filterInPlace(verletChains, (c) => !c.nodes || !c.nodes.length || inWindow(c.nodes[0].x, c.nodes[0].y));
        // 3. dados por célula
        const z = S.biomes && S.biomes.zones ? S.biomes.zones() : null;
        for (const A of [hmap, caveFloor, caveCeil, waterDepth, waterfallDropMask, biomeMap, matMap, voidMask, coverMap, cliffMask,
          shadowMask, noGrassMask, standableMap, cliffTopMap, S.pinnedMask, S.sculptH, z]) if (A) shiftArr(A, dx, dy);
        for (const A of [customWindVx, customWindVy, customFlowVx, customFlowVy]) shiftFlowGrid(A, dx, dy);
        // 4. origem + blocos de desenho
        setWorldOrigin(WORLD_OX + dx, WORLD_OY + dy);
        shiftTileCache(dcx, dcy);
        // 5. chunks que entram
        const enter = [];
        for (let cy = 0; cy < NC; cy++) for (let cx = 0; cx < NC; cx++) {
          const ox = cx + dcx, oy = cy + dcy;
          if (ox < 0 || oy < 0 || ox >= NC || oy >= NC) enter.push([cx, cy]);
        }
        enterChunks(enter, true);
        for (const [cx, cy] of enter) { const r = rectOf(cx, cy); for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) S.sculptH[y * mw + x] = hmap[y * mw + x]; }
        filterInPlace(st.parked, (p) => { const x = p.o.wx ?? p.o.x, y = p.o.wy ?? p.o.y; if (!inWindow(x, y)) return true; window.eval(p.name).push(p.o); return false; });
        // 6. derivados (janela inteira: barato no tamanho da janela)
        // pisável: só os chunks novos + 6 células da beirada antiga (que deixou de ser borda)
        if (typeof buildStandableMap === 'function') for (const [cx, cy] of enter) { const r = rectOf(cx, cy); buildStandableMap(r.x0 - 6, r.y0 - 6, r.x1 + 6, r.y1 + 6); }
        computeWaterfallDrops();
        for (const [cx, cy] of enter) { const r = rectOf(cx, cy); recomputeTerrainRange(r.x0, r.y0, r.x1, r.y1, true); }
        if (typeof bakeVoidLayers === 'function' && typeof voidCellCount === 'function' && voidCellCount() > 0) bakeVoidLayers();
        bakeMinimapBase();
        // desfazer guarda a janela antiga: não vale mais depois que ela andou
        S.undoStack.length = 0; S.redoStack.length = 0;
        st.busy = false;
        st.shifts++;
        st.lastMs = performance.now() - t0;
        updateHud();
      }

      // ---------- mundo novo / abrir / trocar de tipo ----------
      function findLandOrigin() {
        for (let r = 0; r < 30; r++) {
          const steps = Math.max(1, r * 8);
          for (let a = 0; a < steps; a++) {
            const ang = (a / steps) * Math.PI * 2;
            const ox = Math.round(Math.cos(ang) * r * 3) * CH, oy = Math.round(Math.sin(ang) * r * 3) * CH;
            let land = 0;
            for (const [ddx, ddy] of [[0, 0], [48, 0], [-48, 0], [0, 48], [0, -48]]) if (S.genHeight('infinite', (ox + ddx) * VOX, (oy + ddy) * VOX) > 3) land++;
            if (land >= 4) return [ox, oy];
          }
        }
        return [0, 0];
      }
      function generate(seed) {
        if (!supported) { alert(`Mundo infinito precisa de uma janela múltipla de ${CH} (abra com ?grid=${CH * 9}).`); return; }
        st.on = true;
        applyUiMode();
        setWorldSeed(seed);
        const seedEl = document.getElementById('seedInput');
        if (seedEl) seedEl.value = WORLD_SEED;
        st.gen = st.pendingGen || { relief: S.genParams ? S.genParams.relief : 1, sea: S.genParams ? S.genParams.sea : 6 };
        st.pendingGen = null;
        const o = st.pendingOrigin || withGen(findLandOrigin);
        st.pendingOrigin = null;
        setWorldOrigin(o[0], o[1]);
        st.store.clear(); st.sig.clear(); st.parked.length = 0; pregen.clear(); pendingPop.clear();
        bridges.length = 0; npcs.length = 0; collectibles.length = 0; waterSprings.length = 0;
        customWindVx.fill(0); customWindVy.fill(0); customFlowVx.fill(0); customFlowVy.fill(0);
        S.clearAllProps();
        S.resetTerrainLayers();
        if (S.biomes) S.biomes.clearZones();
        const all = [];
        for (let cy = 0; cy < NC; cy++) for (let cx = 0; cx < NC; cx++) all.push([cx, cy]);
        enterChunks(all);
        S.syncSculptFromHmap();
        if (typeof buildStandableMap === 'function') buildStandableMap();
        if (typeof initFlowStreaks === 'function') initFlowStreaks();
        bakeTerrainSlices();
        bakeMinimapBase();
        updateHud();
      }
      function disable() {
        if (!st.on && !WORLD_OX && !WORLD_OY) return;
        st.on = false;
        st.store.clear(); st.sig.clear(); st.parked.length = 0; pendingPop.clear();
        setWorldOrigin(0, 0);
        applyUiMode();
      }

      // ---------- loja: binário para salvar junto do mundo ----------
      function packStore() {
        // os chunks editados da janela atual vão pelas seções normais do mundo; aqui só os de fora
        const head = [], blobs = [];
        let total = 0;
        for (const [k, e] of st.store) {
          const secs = Object.entries(e.cells).map(([n, a]) => ({ n, t: a.constructor.name, b: a.byteLength }));
          head.push({ k, secs, props: e.props, bridges: e.bridges, springs: e.springs });
          for (const a of Object.values(e.cells)) { blobs.push(new Uint8Array(a.buffer, a.byteOffset, a.byteLength)); total += a.byteLength; }
        }
        const hj = new TextEncoder().encode(JSON.stringify(head));
        const out = new Uint8Array(4 + hj.length + total);
        new DataView(out.buffer).setUint32(0, hj.length, true);
        out.set(hj, 4);
        let o = 4 + hj.length;
        for (const b of blobs) { out.set(b, o); o += b.length; }
        return out;
      }
      function unpackStore(u8) {
        st.store.clear();
        if (!u8 || u8.length < 4) return;
        const hl = new DataView(u8.buffer, u8.byteOffset, u8.byteLength).getUint32(0, true);
        const head = JSON.parse(new TextDecoder().decode(u8.subarray(4, 4 + hl)));
        let o = 4 + hl;
        const CT = { Int16Array, Uint8Array, Float32Array };
        for (const h of head) {
          const cells = {};
          for (const s of h.secs) { const C = CT[s.t]; if (C) cells[s.n] = new C(u8.slice(o, o + s.b).buffer); o += s.b; }
          st.store.set(h.k, { cells, props: h.props || [], bridges: h.bridges || [], springs: h.springs || [] });
        }
      }

      // ---------- interface ----------
      let hud = null;
      function updateHud() {
        if (!hud) {
          hud = document.createElement('div');
          hud.className = 'inf-hud';
          const vp = document.getElementById('viewport');
          if (vp && vp.parentElement) vp.parentElement.appendChild(hud);
        }
        hud.hidden = !st.on;
        if (!st.on) return;
        const ax = WORLD_OX / CH, ay = WORLD_OY / CH; // chunk central, a partir do centro do mundo
        hud.textContent = `Mundo infinito · chunk ${ax}, ${ay}` + (st.store.size ? ` · ${st.store.size} editados guardados` : '');
      }
      function applyUiMode() {
        const sel = S.baseKindSel;
        if (sel) {
          let opt = sel.querySelector('option[value="infinite"]');
          if (st.on && !opt) { opt = document.createElement('option'); opt.value = 'infinite'; opt.textContent = 'Mundo infinito'; sel.appendChild(opt); }
          if (st.on) sel.value = 'infinite';
          else if (opt) { opt.remove(); if (sel.value === 'infinite' || !sel.value) sel.value = 'island'; }
          sel.disabled = st.on;
        }
        document.body.classList.toggle('world-infinite', st.on);
        if (typeof CAM_ZOOM_MIN !== 'undefined') { CAM_ZOOM_MIN = st.on ? INF_ZOOM_MIN : 0.35; if (typeof setCamZoom === 'function') setCamZoom(camZoom); }
        updateHud();
      }

      // ---------- foco: anda a janela quando ele sai do chunk central ----------
      let pointerDown = false;
      window.addEventListener('pointerdown', () => { pointerDown = true; }, true);
      window.addEventListener('pointerup', () => { pointerDown = false; }, true);
      window.addEventListener('pointercancel', () => { pointerDown = false; }, true);
      function tick() {
        requestAnimationFrame(tick);
        if (!st.on || st.busy) return;
        const edit = !!window.__STUDIO_EDIT_MODE__;
        if (edit && pointerDown) return; // pincelando/arrastando: espera soltar
        const fx = edit ? camX : player.x, fy = edit ? camY : player.y;
        const cx = Math.floor((fx / VOX + HALF_GRID) / CH), cy = Math.floor((fy / VOX + HALF_GRID) / CH);
        if (cx !== MID || cy !== MID) { shift(cx - MID, cy - MID); return; }
        const fcx = (fx / VOX + HALF_GRID) / CH - 0.5, fcy = (fy / VOX + HALF_GRID) / CH - 0.5;
        if (pendingPop.size) finishPending(4, fcx, fcy);
        else pregenStep(3, fcx, fcy);
      }
      if (supported) requestAnimationFrame(tick);

      S.infinite = {
        CH, NC, supported,
        get on() { return st.on; },
        get stats() { return { shifts: st.shifts, lastMs: st.lastMs, stored: st.store.size, parked: st.parked.length, pending: pendingPop.size, origin: [WORLD_OX, WORLD_OY] }; },
        generate, disable, shift,
        prepareLoad(info) {
          st.pendingOrigin = info && Number.isFinite(info.ox) ? [info.ox, info.oy] : null;
          st.pendingGen = info && info.gen && Number.isFinite(info.gen.relief) ? { relief: info.gen.relief, sea: info.gen.sea } : null;
        },
        payload() {
          if (!st.on) return undefined;
          // salvar: termina os chunks que ainda esperam zonas/flora (o que está na tela é o que vai)
          if (pendingPop.size) finishPending(Infinity, MID, MID);
          return { v: 1, ox: WORLD_OX, oy: WORLD_OY, gen: { relief: st.gen.relief, sea: st.gen.sea } };
        },
        packStore, unpackStore: (u8) => { unpackStore(u8); updateHud(); },
        isEdited, absKey
      };
    })();
