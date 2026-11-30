    // =========================================================================
    // VOXEL 3D STUDIO — FLORA DO PROJETO (espécies → variantes → bosques)
    // =========================================================================
    // Poucas espécies (receitas do gerador de árvores do modelador), 3 variantes de cada,
    // instâncias com rotação/escala próprias, agrupadas em bosques por ruído de baixa frequência.
    (function initStudioFlora() {
      const S = window.__STUDIO__;
      if (!document.getElementById('studioOverlay') || !S) return;

      const VARIANTS = 3;
      const DEFAULT_SPECIES = [
        { id: 'carvalho', name: 'Carvalho', crownType: 'spheres', size: 132, branchCount: 3, thick: 3, curve: 1, colTrunk: '#6B4226', colLeaf: '#4A9A3C', zone: 'mid', weight: 1.0 },
        { id: 'pinheiro', name: 'Pinheiro', crownType: 'cones', size: 160, branchCount: 2, thick: 2, curve: 0, colTrunk: '#5E3A22', colLeaf: '#2D6A4F', zone: 'high', weight: 1.1 },
        { id: 'salgueiro', name: 'Salgueiro', crownType: 'weeping', size: 128, branchCount: 3, thick: 3, curve: 2, colTrunk: '#6E4A2E', colLeaf: '#7CB342', zone: 'low', weight: 0.6 },
        { id: 'sakura', name: 'Sakura', crownType: 'dome', size: 120, branchCount: 3, thick: 3, curve: 2, colTrunk: '#5C3A28', colLeaf: '#F472B6', colFlower: '#FCE7F3', flowerPct: 18, zone: 'mid', weight: 0.6 },
        { id: 'seca', name: 'Árvore seca', crownType: 'none', size: 100, branchCount: 4, thick: 2, curve: 2, colTrunk: '#7A6A58', zone: 'any', weight: 0.12 },
        // arbustos: não formam bosque (peso 0); entram como sub-bosque em volta das árvores e no pincel de vegetação
        { id: 'arbusto', name: 'Arbusto', kind: 'bush', crownType: 'bush', size: 32, branchCount: 3, thick: 3, curve: 0, colTrunk: '#5C3A28', colLeaf: '#3E8E3A', zone: 'any', weight: 0 },
        { id: 'arbusto_flor', name: 'Arbusto florido', kind: 'bush', crownType: 'bush', size: 30, branchCount: 2, thick: 2, curve: 0, colTrunk: '#5C3A28', colLeaf: '#4A9A3C', colFlower: '#F9A8D4', flowerPct: 22, zone: 'any', weight: 0 },
        { id: 'frutinhas', name: 'Frutinhas', kind: 'bush', crownType: 'bush', size: 28, branchCount: 2, thick: 2, curve: 0, colTrunk: '#5C3A28', colLeaf: '#2F7D32', colFruit: '#DC2626', fruitPct: 16, zone: 'any', weight: 0 }
      ];

      let state = { legacy: false, density: 1, species: DEFAULT_SPECIES.map((s) => ({ ...s })) };
      const cache = new Map(); // receita+variante → { pal, slices, size } (não depende da seed do mundo)

      const clamp01 = (v) => Math.max(0, Math.min(1, v));
      const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
      // tom da folha por variante: mais escuro / igual / mais claro (sem sair da família de cor)
      function tint(hex, f) {
        const n = parseInt(String(hex).slice(1), 16);
        if (!Number.isFinite(n)) return hex;
        const ch = (v) => Math.max(0, Math.min(255, Math.round(f >= 1 ? v + (255 - v) * (f - 1) : v * f)));
        return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => ch(v).toString(16).padStart(2, '0')).join('');
      }
      const VARIANT_TINT = [1.0, 0.9, 1.08];
      const keyOf = (sp, v) => `flora_${sp.id}_${v}`;
      const recipeOf = (sp, v) => ({
        branchCount: sp.branchCount, thick: sp.thick, curve: sp.curve, crownType: sp.crownType,
        flowerPct: sp.flowerPct || 0, fruitPct: sp.fruitPct || 0,
        colTrunk: sp.colTrunk, colLeaf: tint(sp.colLeaf || '#3F8F3A', VARIANT_TINT[v % VARIANT_TINT.length]),
        colFlower: sp.colFlower || '#F472B6', colFruit: sp.colFruit || '#EF4444'
      });
      const seedOf = (sp, v) => {
        let h = 2166136261;
        for (const ch of sp.id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
        return ((h ^ Math.imul(v + 1, 2654435761)) >>> 0) % 100000;
      };

      // raio do tronco (colisor) e da copa (sombra/empurrão) a partir das fatias
      function measure(slices, size) {
        const c = (size - 1) / 2;
        let trunk2 = 0, crown2 = 0;
        slices.forEach((rows, z) => {
          for (let y = 0; y < rows.length; y++) {
            const row = rows[y];
            for (let x = 0; x < row.length; x++) {
              if (row[x] === '0') continue;
              const d2 = (x - c) * (x - c) + (y - c) * (y - c);
              if (z < 4 && d2 > trunk2) trunk2 = d2;
              if (d2 > crown2) crown2 = d2;
            }
          }
        });
        return { trunkR: Math.sqrt(trunk2) + 0.5, crownR: Math.sqrt(crown2) + 0.5 };
      }

      // garante que todas as variantes de todas as espécies existam em propModels
      function ensureModels() {
        const M = window.StudioModeler;
        if (!M || typeof M.bakeTrees !== 'function') return false;
        const jobs = [], targets = [];
        for (const sp of state.species) {
          for (let v = 0; v < VARIANTS; v++) {
            const recipe = recipeOf(sp, v), seed = seedOf(sp, v);
            const ck = JSON.stringify([recipe, seed, sp.size]);
            const key = keyOf(sp, v);
            if (cache.has(ck)) { if (cache.get(ck).key !== key || !propModels[key]) targets.push({ sp, v, ck, hit: true }); continue; }
            jobs.push({ opts: recipe, seed, size: sp.size });
            targets.push({ sp, v, ck, hit: false });
          }
        }
        const baked = jobs.length ? M.bakeTrees(jobs) : [];
        let bi = 0;
        for (const t of targets) {
          const data = t.hit ? cache.get(t.ck) : baked[bi++];
          if (!data || !data.slices.length) continue;
          const key = keyOf(t.sp, t.v);
          cache.set(t.ck, { ...data, key });
          propModels[key] = buildSliceSheet(data.slices, data.pal);
          const m = measure(data.slices, data.size);
          const leaf = [data.pal[6], data.pal[5], data.pal[7]].filter(Boolean);
          const trunk = [data.pal[2], data.pal[3]].filter(Boolean);
          PROP_COLLIDER_META[key] = { mode: 'solid', r: Math.max(2.5, m.trunkR), h: data.slices.length, shadowR: Math.max(6, m.crownR * 0.75) };
          if (typeof FOLIAGE_META !== 'undefined') {
            FOLIAGE_META[key] = t.sp.crownType === 'none' ? undefined : { isFoliage: true, rigidity: 0.6, windScale: 3.4, pushRadius: Math.max(10, m.crownR * 0.7), pushStrength: 3.2, leafColors: leaf };
            if (!FOLIAGE_META[key]) delete FOLIAGE_META[key];
          }
          if (typeof DESTRUCTIBLE_META !== 'undefined') {
            DESTRUCTIBLE_META[key] = { mode: 'chop', hp: 3, zCut: Math.max(4, Math.round(data.slices.length * 0.12)), drops: 3, dropKey: 'wood_log', bestTool: 'tool_axe', colors: leaf.concat(trunk) };
          }
        }
        return true;
      }

      // preferência de terreno: alto (pedra/montanha), médio (grama), baixo (perto da água)
      function zoneFactor(zone, h) {
        if (zone === 'high') return h > 18 ? 1.8 : (h > 8 ? 0.8 : 0.25);
        if (zone === 'low') return h < 6 ? 2.0 : (h < 14 ? 0.6 : 0.15);
        if (zone === 'mid') return h >= 3 && h <= 24 ? 1.2 : 0.5;
        return 1;
      }

      // Bosques: grade com jitter (distância mínima) + ruído de densidade (mata x clareira)
      // + um ruído por espécie (manchas de dominância) + preferência de altitude. Devolve false no modo antigo.
      // rect (mundo infinito): só um chunk, grade alinhada à coordenada absoluta (cada ponto da grade pertence
      // ao chunk que contém o centro dele) e sem teto global — a densidade sai da probabilidade por zona.
      function avgTreeSize() {
        const t = state.species.filter((sp) => sp.weight > 0 && sp.kind !== 'bush');
        return t.length ? t.reduce((a, sp) => a + (sp.size || 56), 0) / t.length : 56;
      }
      function scatter(rng, isBlocked, rect) {
        if (state.legacy || !state.species.length || !ensureModels()) return false;
        // grade dos bosques acompanha o tamanho médio das árvores (escala real: copa ~2,3× a de antes)
        const CELL = Math.round(30 * Math.max(1, avgTreeSize() / 56));
        const kSp = CELL / 30;
        const AX = WORLD_OX * VOX, AY = WORLD_OY * VOX; // local → absoluto (mapa fechado: 0)
        let n = 0, cap = Infinity, centers = null;
        if (rect) {
          const ax0 = (rect.x0 - HALF_GRID) * VOX + AX, ax1 = (rect.x1 + 1 - HALF_GRID) * VOX + AX;
          const ay0 = (rect.y0 - HALF_GRID) * VOX + AY, ay1 = (rect.y1 + 1 - HALF_GRID) * VOX + AY;
          centers = [];
          for (let gy = Math.ceil(ay0 / CELL - 0.5); (gy + 0.5) * CELL < ay1; gy++) {
            for (let gx = Math.ceil(ax0 / CELL - 0.5); (gx + 0.5) * CELL < ax1; gx++) centers.push([(gx + 0.5) * CELL - AX, (gy + 0.5) * CELL - AY]);
          }
        } else {
          n = Math.floor((HALF_WORLD * 2) / CELL);
          cap = Math.max(6, Math.round(400 * state.density * (mw * mh) / (1080 * 1080) / (kSp * kSp)));
        }
        const order = Array.from({ length: rect ? centers.length : n * n }, (_, i) => i);
        for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = order[i]; order[i] = order[j]; order[j] = t; }
        const species = state.species.filter((sp) => sp.weight > 0 && sp.kind !== 'bush');
        const bushes = state.species.filter((sp) => sp.kind === 'bush');
        let placed = 0;
        for (const cell of order) {
          if (placed >= cap) break;
          let wx, wy;
          if (rect) {
            wx = centers[cell][0] + (rng() - 0.5) * 0.6 * CELL;
            wy = centers[cell][1] + (rng() - 0.5) * 0.6 * CELL;
          } else {
            const gx = cell % n, gy = Math.floor(cell / n);
            wx = -HALF_WORLD + (gx + 0.5 + (rng() - 0.5) * 0.6) * CELL;
            wy = -HALF_WORLD + (gy + 0.5 + (rng() - 0.5) * 0.6) * CELL;
          }
          const zn = S.biomes ? S.biomes.zoneAt(wx, wy) : 0;
          let p;
          if (zn) {
            // matagal: arbustos densos no lugar das árvores
            if (zn === 3 && bushes.length && rng() < 0.55 * state.density) {
              if (!isBlocked(wx, wy)) {
                const bs = bushes[Math.floor(rng() * bushes.length)];
                const nb = props.length;
                addProp(keyOf(bs, Math.floor(rng() * VARIANTS)), wx, wy, { allowOnPath: false, angle: rng() * Math.PI * 2, scale: 0.85 + rng() * 0.3 });
                if (props.length > nb) props[props.length - 1].pinned = false;
              }
              continue;
            }
            p = (zn === 1 ? 0.66 : (zn === 2 ? 0.035 : (zn === 3 ? 0.04 : 0))) * state.density;
          } else {
            const forest = smooth(-0.02, 0.32, fbm2d((wx + AX) * 0.0045 + 31.7, (wy + AY) * 0.0045 - 12.9));
            p = (0.03 + 0.6 * forest) * state.density;
          }
          if (rng() >= p) continue;
          if (isBlocked(wx, wy)) continue;
          const c = getCellAt(wx, wy);
          const relief = (S.genParams && S.genParams.relief) || 1;
          if (!c || isWetMat(c.mat) || c.mat === MAT_SAND || c.mat === MAT_PATH || c.h > 52 * relief) continue;
          // espécie dominante da região vence (ruído por espécie + peso + altitude); borda com leve jitter.
          // Espécies raras (peso < 0.3, ex.: árvore seca) aparecem soltas, sem formar bosque.
          const rare = species.filter((s) => s.weight < 0.3);
          let sp = null;
          if (rare.length && rng() < rare.reduce((a, s) => a + s.weight, 0) * 0.25) sp = rare[Math.floor(rng() * rare.length)];
          if (!sp) {
            let best = -1e9;
            species.forEach((s, si) => {
              if (s.weight < 0.3) return;
              const v = fbm2d((wx + AX) * 0.0022 + 101.3 * (si + 1), (wy + AY) * 0.0022 - 57.1 * (si + 1))
                + 0.12 * Math.log(s.weight) + 0.25 * Math.log(zoneFactor(s.zone, c.h / relief)) + (rng() - 0.5) * 0.1;
              if (v > best) { best = v; sp = s; }
            });
          }
          if (!sp) sp = species[0];
          const v = Math.floor(rng() * VARIANTS);
          const before = props.length;
          addProp(keyOf(sp, v), wx, wy, { allowOnPath: false, angle: rng() * Math.PI * 2, scale: (sp.scale || 1) * (0.88 + rng() * 0.24) });
          if (props.length > before) {
            props[props.length - 1].pinned = false; placed++;
            // sub-bosque: 0–2 arbustos em volta da árvore
            if (bushes.length && rng() < 0.65) {
              const nB = 1 + (rng() < 0.4 ? 1 : 0);
              for (let k = 0; k < nB; k++) {
                const ba = rng() * Math.PI * 2, bd = (12 + rng() * 14) * kSp;
                const bx = wx + Math.cos(ba) * bd, by = wy + Math.sin(ba) * bd;
                const bc = getCellAt(bx, by);
                if (!bc || bc.isVoid || isWetMat(bc.mat) || bc.mat === MAT_SAND || bc.mat === MAT_PATH || isBlocked(bx, by)) continue;
                const bs = bushes[Math.floor(rng() * bushes.length)];
                const nb = props.length;
                addProp(keyOf(bs, Math.floor(rng() * VARIANTS)), bx, by, { allowOnPath: false, angle: rng() * Math.PI * 2, scale: 0.85 + rng() * 0.3 });
                if (props.length > nb) props[props.length - 1].pinned = false;
              }
            }
          }
        }
        return true;
      }

      S.flora = {
        DEFAULT_SPECIES,
        get species() { return state.species; },
        get legacy() { return state.legacy; },
        keyOf,
        VARIANTS,
        ensureModels,
        scatter,
        // projeto salvo: espécies + densidade (sem campo = projeto antigo → árvores clássicas)
        save: () => (state.legacy ? { legacy: true } : { v: 1, density: state.density, species: state.species.map((s) => ({ ...s })) }),
        load(data) {
          if (!data || data.legacy) { state = { legacy: true, density: 1, species: [] }; return; }
          const list = Array.isArray(data.species) ? data.species.filter((s) => s && /^[a-z0-9_]{1,24}$/.test(s.id)) : [];
          const sp = list.length ? list : DEFAULT_SPECIES.map((s) => ({ ...s }));
          for (const d of DEFAULT_SPECIES) if (d.kind === 'bush' && !sp.some((x) => x.id === d.id)) sp.push({ ...d });
          state = { legacy: false, density: Number.isFinite(data.density) ? data.density : 1, species: sp };
        },
        reset() { state = { legacy: false, density: 1, species: DEFAULT_SPECIES.map((s) => ({ ...s })) }; }
      };
    })();
