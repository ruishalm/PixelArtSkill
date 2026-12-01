    // =========================================================================
    // VOXEL 3D STUDIO — BIOMAS (chão + cobertura + mistura de objetos)
    // =========================================================================
    // Pincel (tecla B): pinta o chão, a cobertura e espalha a mistura do bioma de uma vez.
    // Gerar por zonas: praia (areia da beira), pedregal (encostas/topos), floresta/matagal/campina por umidade.
    // A mistura de cada bioma é uma Mistura comum do Espalhar (id bio_<bioma>), editável e salva no projeto.
    (function initStudioBiomes() {
      const S = window.__STUDIO__;
      if (!S || typeof document.createElement !== 'function' || typeof coverMap === 'undefined') return;

      // cobertura: [tipo, peso] (2 grama baixa, 3 alta, 4 capim, 5 flores, 6 seixos, 1 limpo)
      const DEFS = {
        // densidade = cópias por 1000 u² (alvo; o pincel não acumula)
        floresta: { name: 'Floresta', mat: () => MAT_GRASS, covers: [[11, 0.55], [2, 0.3], [3, 0.15]], flowers: 4, swatch: '#2F6B2F',
          mix: () => ({ density: 0.16, spacing: 4, clump: 0.35, entries: floraEntries(1, 0.45) }) }, // árvores em escala real: menos cópias por área
        campina: { name: 'Campina', mat: () => MAT_GRASS, covers: [[5, 0.6], [3, 0.4]], flowers: 0, swatch: '#9BD45A',
          mix: () => ({ density: 0.05, spacing: 20, clump: 0.2, entries: floraEntries(0.4, 1) }) },
        matagal: { name: 'Matagal', mat: () => MAT_GRASS, covers: [[4, 0.7], [3, 0.3]], flowers: 5, swatch: '#7D8F3A',
          mix: () => ({ density: 1.6, spacing: 1, clump: 0.5, entries: floraEntries(0, 1) }) },
        pedregal: { name: 'Pedregal', mat: () => MAT_STONE, covers: [[6, 0.6], [4, 0.12], [1, 0.28]], flowers: 0, swatch: '#8A8F98',
          mix: () => ({ density: 0.3, spacing: 8, clump: 0.4, entries: [{ ref: 'asset:boulder_large', weight: 1 }], mats: { grass: true, sand: true, peak: true, path: false } }) },
        praia: { name: 'Praia', mat: () => MAT_SAND, covers: [[1, 0.55], [6, 0.45]], flowers: 0, swatch: '#F3DDA9',
          mix: () => ({ density: 0.025, spacing: 30, clump: 0, entries: [{ ref: 'asset:wood_log', weight: 1 }], mats: { grass: false, sand: true, peak: false, path: false } }) }
      };
      const ORDER = ['floresta', 'campina', 'matagal', 'pedregal', 'praia'];
      function floraEntries(treeW, bushW) {
        const out = [];
        const species = S.flora ? S.flora.species : [];
        for (const sp of species) {
          if (sp.kind === 'bush') { if (bushW > 0) out.push({ ref: 'flora:' + sp.id, weight: bushW }); }
          else if (sp.weight >= 0.3 && treeW > 0) out.push({ ref: 'flora:' + sp.id, weight: treeW * sp.weight });
        }
        // projeto com árvores clássicas (sem espécies): usa as árvores padrão do motor
        if (!out.length && treeW > 0) out.push({ ref: 'asset:pine_tree', weight: treeW }, { ref: 'asset:sakura_oak', weight: treeW * 0.6 });
        return out;
      }
      // mistura do bioma (criada na primeira vez; depois é editável no Espalhar)
      function mixOf(id) {
        const mid = 'bio_' + id;
        let m = S.scatter && S.scatter.mixes.find((x) => x.id === mid);
        if (!m && S.scatter) {
          const d = DEFS[id].mix();
          m = S.scatter.addMix({ id: mid, name: `Bioma: ${DEFS[id].name}`, ...d });
        } else if (m) {
          const d = DEFS[id].mix();
          if (!m.v) { m.density = d.density; m.spacing = d.spacing; m.clump = d.clump; } // misturas da 1ª versão: densidade nova (alvo por área)
          if (!m.entries.length) m.entries = d.entries; // mistura do bioma ficou vazia: volta aos itens padrão
        }
        if (m) m.v = 2;
        return m;
      }
      // cobertura estável por célula (hash), sorteada pelos pesos do bioma
      function coverFor(def, mx, my, slot) {
        const h = (((((mx + WORLD_OX) * 73856093) ^ ((my + WORLD_OY) * 19349663)) >>> 0) % 1000) / 1000; // absoluta: igual depois que a janela anda
        let acc = 0;
        for (const [t, w] of def.covers) { acc += w; if (h < acc) return t === 5 ? (t | (slot << 4)) : t; }
        return def.covers[0][0];
      }

      // ---------- pincel ----------
      let lastPaint = null;
      function apply(id, wx, wy, isInitial, erase) {
        const def = DEFS[id];
        if (!def) return;
        const mix = mixOf(id);
        if (erase) { if (mix && S.scatter) S.scatter.apply(wx, wy, isInitial, true, mix); return; }
        const R = S.brushRadius || 16;
        if (!isInitial && lastPaint && Math.hypot(wx - lastPaint[0], wy - lastPaint[1]) < Math.max(4, R * 0.35)) return;
        lastPaint = [wx, wy];
        const cx = Math.floor(wx / VOX + HALF_GRID), cy = Math.floor(wy / VOX + HALF_GRID), rc = Math.max(1, Math.round(R / VOX));
        const mat = def.mat();
        const slot = def.flowers;
        for (let y = -rc; y <= rc; y++) for (let x = -rc; x <= rc; x++) {
          const d = Math.hypot(x, y) / rc;
          if (d > 1) continue;
          const mx = cx + x, my = cy + y;
          if (mx < 1 || my < 1 || mx >= mw - 1 || my >= mh - 1) continue;
          const i = my * mw + mx;
          if (isWetMat(matMap[i]) || matMap[i] === MAT_PATH || matMap[i] === MAT_BRIDGE || voidMask[i]) continue;
          // borda irregular
          const eh = (((mx * 19349663) ^ (my * 73856093)) >>> 0) % 100 / 100;
          if (d > 0.75 && eh < (d - 0.75) * 4) continue;
          if (!(matMap[i] === MAT_PEAK && mat !== MAT_STONE)) matMap[i] = mat;
          coverMap[i] = coverFor(def, mx, my, slot);
          if (S.pinnedMask) S.pinnedMask[i] = 1;
        }
        rebakeTerrainDirtyRect(cx - rc - 2, cy - rc - 2, cx + rc + 2, cy + rc + 2);
        S.coverDirty = true;
        if (S.scheduleCoverBake) S.scheduleCoverBake(false);
        if (mix && S.scatter) S.scatter.apply(wx, wy, isInitial, false, mix);
      }
      function finish() { lastPaint = null; if (S.scatter) S.scatter.finish(); bakeMinimapBase(); }

      // ---------- Gerar por zonas ----------
      let zone = null; // Uint8Array: 0 nada, 1 floresta, 2 campina, 3 matagal, 4 pedregal, 5 praia
      const ZID = { floresta: 1, campina: 2, matagal: 3, pedregal: 4, praia: 5 };
      function zoneWorld() {
        zone = new Uint8Array(mw * mh);
        zoneRegion(1, 1, mw - 2, mh - 2);
      }
      // zonas de um retângulo (mundo infinito: por chunk, inclusive a beirada da janela — vizinho fora dela = a própria célula)
      // own = true (mundo infinito): a inclinação só olha células do próprio retângulo — a zona do chunk
      // não depende de quem está em volta, e regenerar dá sempre o mesmo resultado
      function zoneRegion(x0, y0, x1, y1, own = false) {
        if (!zone) zone = new Uint8Array(mw * mh);
        const pin = S.pinnedMask;
        const lx = own ? x0 : 0, ly = own ? y0 : 0, hx = own ? x1 : mw - 1, hy = own ? y1 : mh - 1;
        for (let my = y0; my <= y1; my++) for (let mx = x0; mx <= x1; mx++) {
          const i = my * mw + mx;
          if (isWetMat(matMap[i]) || matMap[i] === MAT_PATH || voidMask[i]) continue;
          const h = hmap[i];
          const hL = mx > lx ? hmap[i - 1] : h, hR = mx < hx ? hmap[i + 1] : h, hU = my > ly ? hmap[i - mw] : h, hD = my < hy ? hmap[i + mw] : h;
          const slope = Math.max(Math.abs(h - hL), Math.abs(h - hR), Math.abs(h - hU), Math.abs(h - hD));
          const wx = (mx - HALF_GRID + WORLD_OX) * VOX, wy = (my - HALF_GRID + WORLD_OY) * VOX;
          let id;
          if (matMap[i] === MAT_SAND) id = 'praia';
          else if (matMap[i] === MAT_PEAK || h > 22 * ((S.genParams && S.genParams.relief) || 1) || slope >= 3) id = 'pedregal';
          else {
            const m = fbm2d(wx * 0.004 + 11.1, wy * 0.004 - 4.4);
            id = m > 0.1 ? 'floresta' : (m > 0.0 ? 'matagal' : 'campina');
          }
          zone[i] = ZID[id];
          if (pin && pin[i]) continue;
          const def = DEFS[id];
          if (id === 'pedregal' && matMap[i] !== MAT_PEAK) matMap[i] = MAT_STONE;
          // campinas trocam de paleta de flores por região
          const slot = id === 'campina' ? [0, 1, 4][Math.floor((fbm2d(wx * 0.003 - 7, wy * 0.003 + 3) + 1) * 1.5) % 3] : def.flowers;
          coverMap[i] = coverFor(def, mx, my, slot);
        }
      }
      // objetos das zonas sem árvore: pedregulhos no pedregal, troncos na praia (proporcional à área)
      function scatterZones(rng, isBlocked, rect) {
        if (!zone) return;
        const cells = { 4: [], 5: [] };
        if (rect) {
          for (let my = rect.y0; my <= rect.y1; my++) for (let mx = rect.x0; mx <= rect.x1; mx++) { const i = my * mw + mx; if (zone[i] === 4 || zone[i] === 5) cells[zone[i]].push(i); }
        } else {
          for (let i = 0; i < zone.length; i++) if (zone[i] === 4 || zone[i] === 5) cells[zone[i]].push(i);
        }
        const place = (list, key, per, minDist) => {
          const n = rect ? Math.floor(list.length / per + rng()) : Math.floor(list.length / per);
          const placed = [];
          for (let k = 0, tries = 0; k < n && tries < n * 6; tries++) {
            const i = list[Math.floor(rng() * list.length)];
            const mx = i % mw, my = (i - mx) / mw;
            const wx = (mx - HALF_GRID + rng()) * VOX, wy = (my - HALF_GRID + rng()) * VOX;
            if (isBlocked(wx, wy) || placed.some(([x, y]) => Math.hypot(x - wx, y - wy) < minDist)) continue;
            const before = props.length;
            addProp(key, wx, wy, { allowOnPath: false, angle: rng() * Math.PI * 2, scale: 0.8 + rng() * 0.4 });
            if (props.length > before) { props[props.length - 1].pinned = false; placed.push([wx, wy]); k++; }
          }
        };
        if (propModels.boulder_large) place(cells[4], 'boulder_large', 140, 14);
        if (propModels.wood_log) place(cells[5], 'wood_log', 900, 30);
      }

      // densidade de árvores por zona (usada pela flora no Gerar)
      function zoneAt(wx, wy) {
        if (!zone) return 0;
        const mx = Math.floor(wx / VOX + HALF_GRID), my = Math.floor(wy / VOX + HALF_GRID);
        if (mx < 0 || my < 0 || mx >= mw || my >= mh) return 0;
        return zone[my * mw + mx];
      }

      // ---------- painel ----------
      function renderPanel(box) {
        box.innerHTML = '';
        const note = document.createElement('small');
        note.className = 'grp-note';
        note.textContent = 'Pinta chão, cobertura e objetos do bioma. Shift apaga só os objetos do bioma escolhido.';
        box.appendChild(note);
        const t = S.activeTool && S.activeTool.startsWith('biome_') ? S.activeTool.replace(/^biome_(erase_)?/, '') : 'floresta';
        const b = document.createElement('button');
        b.className = 'btn';
        b.textContent = `Editar a mistura de ${DEFS[t] ? DEFS[t].name : 'Floresta'}`;
        b.addEventListener('click', () => {
          const m = mixOf(DEFS[t] ? t : 'floresta');
          if (m && S.scatter) S.scatter.select(m.id);
          if (S.tools) S.tools.selectGroup('scatter');
        });
        box.appendChild(b);
      }

      S.toolPanels = S.toolPanels || {};
      S.toolPanels.biome = renderPanel;
      S.biomes = { DEFS, ORDER, apply, finish, zoneWorld, zoneRegion, zoneAt, scatterZones, ZID, zones: () => zone, clearZones: () => { zone = null; }, setZones: (z) => { zone = z && z.length === mw * mh ? z : null; } };
    })();
