    // =========================================================================
    // VOXEL 3D STUDIO — ESPALHAR (pincel de dispersão com Misturas)
    // =========================================================================
    // Uma Mistura = itens com peso (grupos, assets do projeto, padrões) + densidade, espaçamento,
    // agrupamento, escala e filtros de terreno. Arrastar espalha cópias travadas dentro do raio global;
    // Shift (ou "Apagar mistura") remove só as cópias desta mistura. Construções podem aplainar o chão.
    (function initStudioScatter() {
      const S = window.__STUDIO__;
      if (!S || typeof document.createElement !== 'function' || !document.getElementById('toolOpts')) return;

      const BUILTINS = [['pine_tree', 'Pinheiro'], ['sakura_oak', 'Cerejeira'], ['boulder_large', 'Pedregulho'], ['campfire', 'Fogueira'], ['wood_log', 'Tora'], ['cozy_cabin', 'Cabana']];
      const MATS = [['grass', 'Grama'], ['sand', 'Areia'], ['peak', 'Neve/pedra'], ['path', 'Caminho']];
      const newMix = (name) => ({
        id: Date.now().toString(36).slice(-5) + Math.floor(Math.random() * 1296).toString(36),
        name, entries: [], density: 1.5, spacing: 6, clump: 0.3, scaleMin: 0.9, scaleMax: 1.1,
        mats: { grass: true, sand: false, peak: false, path: false }, slopeMax: 8, flatten: true
      });
      let mixes = [];
      let current = null;
      let lastDab = null;
      let terrainTouched = null; // [mx0, my0, mx1, my1] aplainado nesta pincelada

      // ---------- itens disponíveis ----------
      function catalog() {
        const out = [];
        if (S.groups) for (const g of S.groups.list) out.push({ ref: 'grp:' + g.id, name: `${g.name} (grupo)` });
        const M = window.StudioModeler;
        if (M) for (const a of M.exportAssets()) out.push({ ref: 'asset:' + a.key, name: a.name });
        for (const [k, n] of BUILTINS) if (propModels[k]) out.push({ ref: 'asset:' + k, name: n });
        return out;
      }
      const nameOf = (ref) => (catalog().find((c) => c.ref === ref) || { name: ref.replace(/^\w+:/, '') }).name;
      function isBuilding(ref) {
        if (ref === 'asset:cozy_cabin') return true;
        if (ref.startsWith('grp:') && S.groups) {
          const g = S.groups.list.find((x) => 'grp:' + x.id === ref);
          return !!(g && g.base && g.base.opts && g.base.opts.family === 'house');
        }
        const M = window.StudioModeler;
        const a = M && M.exportAssets().find((x) => 'asset:' + x.key === ref);
        return !!(a && S.acervo && S.acervo.categoryOf(a) === 'buildings');
      }
      // escolhe a chave do modelo + rotação/escala de uma entrada
      function realize(ref) {
        if (ref.startsWith('flora:')) {
          if (!S.flora || !S.flora.ensureModels()) return null;
          const sp = S.flora.species.find((x) => x.id === ref.slice(6));
          if (!sp) return null;
          const key = S.flora.keyOf(sp, Math.floor(Math.random() * S.flora.VARIANTS));
          return propModels[key] ? { key, angle: Math.random() * Math.PI * 2, scale: (sp.scale || 1) * (0.88 + Math.random() * 0.24) } : null;
        }
        if (ref.startsWith('grp:')) {
          const p = S.groups ? S.groups.pick('grp_' + ref.slice(4)) : null;
          return p ? { key: p.key, angle: p.angle, scale: p.scale } : null;
        }
        const key = ref.slice(6);
        return propModels[key] ? { key, angle: Math.random() * Math.PI * 2, scale: 1 } : null;
      }
      function footprint(key, scale, building) {
        const meta = PROP_COLLIDER_META[key] || {};
        const m = propModels[key];
        const r = meta.mode === 'box' ? Math.max(meta.halfW || 0, meta.halfD || 0) : (meta.r || 3);
        // árvores (folhagem grande): espaço pela copa, para dar para andar entre elas
        const canopy = m && m.w >= 40 && typeof FOLIAGE_META !== 'undefined' && FOLIAGE_META[key] ? m.w * 0.24 : 0;
        return Math.max(r, canopy, building && m ? m.w * 0.45 : 0) * scale;
      }

      // vegetação = espécies da flora, árvores clássicas, folhagem e tudo que a mistura de vegetação pôs
      function isFoliageProp(p) {
        return p.mix === 'veg' || p.modelKey.startsWith('flora_') || p.modelKey === 'pine_tree' || p.modelKey === 'sakura_oak' ||
          (typeof FOLIAGE_META !== 'undefined' && !!FOLIAGE_META[p.modelKey]);
      }

      // ---------- pincel de vegetação: mistura própria (id 'veg') ----------
      let veg = null;
      function vegDefault() {
        const m = newMix('Vegetação');
        m.id = 'veg'; m.density = 0.6; m.spacing = 4; m.clump = 0.4; m.eraseAnyFoliage = true; m.flatten = false;
        if (S.flora) {
          for (const sp of S.flora.species) {
            if (sp.kind === 'bush') m.entries.push({ ref: 'flora:' + sp.id, weight: 1 });
            else if (sp.weight >= 0.3) m.entries.push({ ref: 'flora:' + sp.id, weight: 0.6 });
          }
        }
        return m;
      }
      function vegCatalog() {
        const out = [];
        if (S.flora) for (const sp of S.flora.species) out.push({ ref: 'flora:' + sp.id, name: sp.kind === 'bush' ? `${sp.name} (arbusto)` : sp.name });
        if (S.groups) for (const g of S.groups.list) if (g.type === 'tree') out.push({ ref: 'grp:' + g.id, name: `${g.name} (grupo)` });
        const M = window.StudioModeler;
        if (M && S.acervo) for (const a of M.exportAssets()) if (S.acervo.categoryOf(a) === 'trees') out.push({ ref: 'asset:' + a.key, name: a.name });
        return out;
      }

      // ---------- filtros de terreno ----------
      function cellOk(mix, wx, wy) {
        const c = getCellAt(wx, wy);
        if (!c || c.isVoid || isWetMat(c.mat) || c.mat === MAT_BRIDGE) return null;
        const m = c.mat === MAT_SAND ? 'sand' : (c.mat === MAT_PATH ? 'path' : ((c.mat === MAT_PEAK || c.mat === MAT_STONE) ? 'peak' : 'grass'));
        if (!mix.mats[m]) return null;
        const d = VOX * 2;
        const hs = [getHeightAt(wx + d, wy), getHeightAt(wx - d, wy), getHeightAt(wx, wy + d), getHeightAt(wx, wy - d)].filter((h) => h !== null);
        const slope = hs.length ? Math.max(...hs.map((h) => Math.abs(h - c.h))) : 0;
        if (slope > mix.slopeMax) return null;
        return c;
      }
      function spacingOk(wx, wy, r, mix) {
        for (const p of props) {
          if (p.destroyed) continue;
          const pr = p.scatterR || ((PROP_COLLIDER_META[p.modelKey] || {}).r || 3) * (p.scale || 1);
          if (Math.hypot(p.wx - wx, p.wy - wy) < r + pr + mix.spacing) return false;
        }
        return true;
      }
      // aplaina o chão sob uma construção (mediana do disco, com transição suave)
      function flattenUnder(wx, wy, r) {
        const cx = Math.floor(wx / VOX + HALF_GRID), cy = Math.floor(wy / VOX + HALF_GRID);
        const rc = Math.ceil(r / VOX) + 1, rb = rc + 4;
        const hs = [];
        for (let y = -rc; y <= rc; y++) for (let x = -rc; x <= rc; x++) {
          if (x * x + y * y > rc * rc) continue;
          const mx = cx + x, my = cy + y;
          if (mx < 1 || my < 1 || mx >= mw - 1 || my >= mh - 1) return false;
          const i = my * mw + mx;
          if (isWetMat(matMap[i]) || (typeof voidMask !== 'undefined' && voidMask[i])) return false;
          hs.push(hmap[i]);
        }
        hs.sort((a, b) => a - b);
        const target = Math.round(hs[hs.length >> 1]);
        for (let y = -rb; y <= rb; y++) for (let x = -rb; x <= rb; x++) {
          const d = Math.hypot(x, y);
          if (d > rb) continue;
          const mx = cx + x, my = cy + y;
          if (mx < 1 || my < 1 || mx >= mw - 1 || my >= mh - 1) continue;
          const i = my * mw + mx;
          if (isWetMat(matMap[i])) continue;
          const t = d <= rc ? 1 : 1 - (d - rc) / (rb - rc);
          const h = Math.round(hmap[i] + (target - hmap[i]) * t);
          hmap[i] = h;
          if (S.sculptH) S.sculptH[i] = h;
          if (S.pinnedMask) S.pinnedMask[i] = 1;
        }
        const box = [cx - rb, cy - rb, cx + rb, cy + rb];
        terrainTouched = terrainTouched ? [Math.min(terrainTouched[0], box[0]), Math.min(terrainTouched[1], box[1]), Math.max(terrainTouched[2], box[2]), Math.max(terrainTouched[3], box[3])] : box;
        rebakeTerrainDirtyRect(box[0], box[1], box[2], box[3]);
        return true;
      }

      // ---------- pincel ----------
      function apply(wx, wy, isInitial, erase, mixOverride) {
        const mix = mixOverride || current;
        if (!mix) return;
        const R = S.brushRadius || 16;
        if (!isInitial && lastDab && Math.hypot(wx - lastDab[0], wy - lastDab[1]) < Math.max(6, R * 0.5)) return;
        lastDab = [wx, wy];
        if (erase) {
          for (let i = props.length - 1; i >= 0; i--) {
            const p = props[i];
            const hit = mix.eraseAnyFoliage ? isFoliageProp(p) : p.mix === mix.id;
            if (hit && Math.hypot(p.wx - wx, p.wy - wy) <= R && S.removePropObj) S.removePropObj(p);
          }
          return;
        }
        const entries = mix.entries.filter((e) => e.weight > 0);
        if (!entries.length) { if (typeof catSpeak === 'function') catSpeak('Adicione itens à mistura no painel ao lado.', 90); return; }
        const total = entries.reduce((a, e) => a + e.weight, 0);
        const area = Math.PI * R * R;
        // densidade = alvo de cópias por 1000 u² dentro do pincel: passar de novo só completa, não acumula
        const target = mix.density * area / 1000 * (S.brushStrength || 1.2) / 1.2;
        let existing = 0;
        for (const p of props) if (p.mix === mix.id && !p.destroyed && Math.hypot(p.wx - wx, p.wy - wy) <= R) existing++;
        const want = target - existing;
        if (want < 0.5 && !(isInitial && existing === 0 && Math.random() < target)) return;
        // cota de cada item pelo peso; grandes primeiro (construções, depois o resto) — os pequenos preenchem os vãos
        const plan = entries.map((e) => {
          const exact = Math.max(0, want) * e.weight / total;
          return { e, n: Math.floor(exact) + (Math.random() < exact % 1 ? 1 : 0), big: isBuilding(e.ref) };
        }).sort((x, y) => (y.big - x.big));
        for (const it of plan) {
          let placed = 0;
          for (let tries = 0; tries < it.n * 8 + 4 && placed < it.n; tries++) {
            const a = Math.random() * Math.PI * 2, rr = R * Math.sqrt(Math.random());
            const px = wx + Math.cos(a) * rr, py = wy + Math.sin(a) * rr;
            // agrupamento: ruído de baixa frequência decide onde aceita mais
            if (mix.clump > 0) {
              const n = fbm2d(px * 0.012 + 7.3, py * 0.012 - 2.1);
              const keep = 1 - mix.clump + mix.clump * Math.max(0, Math.min(1, (n + 0.15) / 0.5));
              if (Math.random() > keep) continue;
            }
            if (!cellOk(mix, px, py)) continue;
            const pick = realize(it.e.ref);
            if (!pick) break;
            const scale = pick.scale * (mix.scaleMin + Math.random() * Math.max(0, mix.scaleMax - mix.scaleMin));
            const fr = footprint(pick.key, scale, it.big);
            if (!spacingOk(px, py, fr, mix)) continue;
            if (it.big && mix.flatten && !flattenUnder(px, py, fr)) continue;
            const before = props.length;
            // construções alinhadas à grade (0/90/180/270°); o resto gira livre
            addProp(pick.key, px, py, { allowOnPath: false, angle: it.big ? Math.round(pick.angle / (Math.PI / 2)) * (Math.PI / 2) : pick.angle, scale });
            if (props.length > before) {
              const p = props[props.length - 1];
              p.pinned = true; p.mix = mix.id; p.scatterR = fr;
              placed++;
            }
          }
        }
      }
      function finish() {
        lastDab = null;
        if (terrainTouched) {
          terrainTouched = null;
          if (typeof buildStandableMap === 'function') buildStandableMap();
          bakeMinimapBase();
        }
      }

      // ---------- painel de detalhes ----------
      function slider(label, min, max, step, val, fmt, on) {
        const row = document.createElement('label');
        row.className = 'brush-row';
        const sp = document.createElement('span'); sp.textContent = label;
        const r = document.createElement('input'); r.type = 'range'; r.min = min; r.max = max; r.step = step; r.value = val;
        const out = document.createElement('small'); out.className = 'sc-val'; out.textContent = fmt(val);
        r.addEventListener('input', () => { const v = parseFloat(r.value); out.textContent = fmt(v); on(v); });
        row.append(sp, r, out);
        return row;
      }
      function renderPanel(box) {
        box.innerHTML = '';
        if (!current) { current = mixes[0] || null; }
        if (!current) { const m = newMix('Mistura 1'); mixes.push(m); current = m; }
        // escolher / criar / renomear / excluir mistura
        const head = document.createElement('div'); head.className = 'sc-head';
        const sel = document.createElement('select'); sel.className = 'seed-input';
        for (const m of mixes) { const o = document.createElement('option'); o.value = m.id; o.textContent = m.name; if (m === current) o.selected = true; sel.appendChild(o); }
        sel.addEventListener('change', () => { current = mixes.find((m) => m.id === sel.value) || current; renderPanel(box); });
        const btn = (t, title, fn) => { const b = document.createElement('button'); b.className = 'btn icon-btn'; b.textContent = t; b.title = title; b.addEventListener('click', fn); return b; };
        head.append(sel,
          btn('+', 'Nova mistura', () => { const m = newMix(`Mistura ${mixes.length + 1}`); mixes.push(m); current = m; renderPanel(box); }),
          btn('✎', 'Renomear', () => { const n = (prompt('Nome da mistura:', current.name) || '').trim(); if (n) { current.name = n.slice(0, 40); renderPanel(box); } }),
          btn('✕', 'Excluir mistura (as cópias no mundo ficam)', () => { if (!confirm(`Excluir a mistura "${current.name}"?`)) return; mixes = mixes.filter((m) => m !== current); current = null; renderPanel(box); }));
        box.appendChild(head);
        // itens
        const t = document.createElement('div'); t.className = 'sec-title'; t.textContent = 'Itens e pesos'; box.appendChild(t);
        const list = document.createElement('div'); list.className = 'sc-items';
        if (!current.entries.length) { const em = document.createElement('small'); em.className = 'sc-empty'; em.textContent = 'Vazia: adicione grupos, assets ou padrões abaixo.'; list.appendChild(em); }
        for (const e of current.entries) {
          const row = document.createElement('div'); row.className = 'sc-item';
          const n = document.createElement('span'); n.textContent = nameOf(e.ref); n.title = n.textContent;
          const w = document.createElement('input'); w.type = 'number'; w.className = 'seed-input'; w.min = '0'; w.step = '0.5'; w.value = String(e.weight); w.title = 'Peso (mais = aparece mais)';
          w.addEventListener('change', () => { e.weight = Math.max(0, parseFloat(w.value) || 0); });
          row.append(n, w, btn('✕', 'Tirar da mistura', () => { current.entries = current.entries.filter((x) => x !== e); renderPanel(box); }));
          list.appendChild(row);
        }
        box.appendChild(list);
        const add = document.createElement('div'); add.className = 'sc-add';
        const pick = document.createElement('select'); pick.className = 'seed-input';
        const cat = catalog().filter((c) => !current.entries.some((e) => e.ref === c.ref));
        for (const c of cat) { const o = document.createElement('option'); o.value = c.ref; o.textContent = c.name; pick.appendChild(o); }
        const addBtn = document.createElement('button'); addBtn.className = 'btn'; addBtn.textContent = 'Adicionar';
        addBtn.disabled = !cat.length;
        addBtn.addEventListener('click', () => { if (pick.value) { current.entries.push({ ref: pick.value, weight: 1 }); renderPanel(box); } });
        add.append(pick, addBtn);
        box.appendChild(add);
        // parâmetros
        const t2 = document.createElement('div'); t2.className = 'sec-title'; t2.textContent = 'Distribuição'; box.appendChild(t2);
        box.appendChild(slider('Densid.', 0.1, 8, 0.1, current.density, (v) => v.toFixed(1), (v) => { current.density = v; }));
        box.appendChild(slider('Espaço', 0, 60, 1, current.spacing, (v) => String(v), (v) => { current.spacing = v; }));
        box.appendChild(slider('Grupos', 0, 1, 0.05, current.clump, (v) => v.toFixed(2), (v) => { current.clump = v; }));
        box.appendChild(slider('Esc. mín', 0.5, 1.5, 0.05, current.scaleMin, (v) => v.toFixed(2), (v) => { current.scaleMin = v; }));
        box.appendChild(slider('Esc. máx', 0.5, 1.5, 0.05, current.scaleMax, (v) => v.toFixed(2), (v) => { current.scaleMax = v; }));
        const t3 = document.createElement('div'); t3.className = 'sec-title'; t3.textContent = 'Onde pode nascer'; box.appendChild(t3);
        const mats = document.createElement('div'); mats.className = 'sc-mats';
        for (const [k, n] of MATS) {
          const l = document.createElement('label'); const c = document.createElement('input'); c.type = 'checkbox'; c.checked = !!current.mats[k];
          c.addEventListener('change', () => { current.mats[k] = c.checked; });
          l.append(c, document.createTextNode(n)); mats.appendChild(l);
        }
        box.appendChild(mats);
        box.appendChild(slider('Inclin.', 0, 20, 1, current.slopeMax, (v) => String(v), (v) => { current.slopeMax = v; }));
        const fl = document.createElement('label'); fl.className = 'sc-flat';
        const fc = document.createElement('input'); fc.type = 'checkbox'; fc.checked = !!current.flatten;
        fc.addEventListener('change', () => { current.flatten = fc.checked; });
        fl.append(fc, document.createTextNode('Aplainar o chão sob construções'));
        box.appendChild(fl);
      }

      function renderVegPanel(box) {
        if (!veg) veg = vegDefault();
        box.innerHTML = '';
        const t = document.createElement('div'); t.className = 'sec-title'; t.textContent = 'Espécies e pesos (0 = desliga)'; box.appendChild(t);
        const list = document.createElement('div'); list.className = 'sc-items';
        for (const c of vegCatalog()) {
          const e = veg.entries.find((x) => x.ref === c.ref);
          const row = document.createElement('div'); row.className = 'sc-item';
          const n = document.createElement('span'); n.textContent = c.name; n.title = c.name;
          const w = document.createElement('input'); w.type = 'number'; w.className = 'seed-input'; w.min = '0'; w.step = '0.5'; w.value = String(e ? e.weight : 0);
          w.addEventListener('change', () => {
            const v = Math.max(0, parseFloat(w.value) || 0);
            const cur = veg.entries.find((x) => x.ref === c.ref);
            if (cur) cur.weight = v; else if (v > 0) veg.entries.push({ ref: c.ref, weight: v });
          });
          row.append(n, w, document.createElement('span'));
          list.appendChild(row);
        }
        box.appendChild(list);
        const t2 = document.createElement('div'); t2.className = 'sec-title'; t2.textContent = 'Distribuição'; box.appendChild(t2);
        box.appendChild(slider('Densid.', 0.1, 8, 0.1, veg.density, (v) => v.toFixed(1), (v) => { veg.density = v; }));
        box.appendChild(slider('Espaço', 0, 40, 1, veg.spacing, (v) => String(v), (v) => { veg.spacing = v; }));
        box.appendChild(slider('Grupos', 0, 1, 0.05, veg.clump, (v) => v.toFixed(2), (v) => { veg.clump = v; }));
        box.appendChild(slider('Esc. mín', 0.5, 1.5, 0.05, veg.scaleMin, (v) => v.toFixed(2), (v) => { veg.scaleMin = v; }));
        box.appendChild(slider('Esc. máx', 0.5, 1.5, 0.05, veg.scaleMax, (v) => v.toFixed(2), (v) => { veg.scaleMax = v; }));
        const mats = document.createElement('div'); mats.className = 'sc-mats';
        for (const [k, n] of MATS) {
          const l = document.createElement('label'); const c = document.createElement('input'); c.type = 'checkbox'; c.checked = !!veg.mats[k];
          c.addEventListener('change', () => { veg.mats[k] = c.checked; });
          l.append(c, document.createTextNode(n)); mats.appendChild(l);
        }
        box.appendChild(mats);
      }

      S.toolPanels = S.toolPanels || {};
      S.toolPanels.scatter = renderPanel;
      S.toolPanels.veg = renderVegPanel;
      S.scatter = {
        apply, finish,
        applyVeg: (wx, wy, isInitial, erase) => { if (!veg) veg = vegDefault(); apply(wx, wy, isInitial, erase, veg); },
        get veg() { return veg; },
        saveVeg: () => (veg ? JSON.parse(JSON.stringify(veg)) : null),
        loadVeg(d) { veg = d && Array.isArray(d.entries) ? { ...vegDefault(), ...d, id: 'veg', eraseAnyFoliage: true } : null; },
        get mixes() { return mixes; },
        get current() { return current; },
        select(id) { current = mixes.find((m) => m.id === id) || current; },
        addMix(partial) { const m = { ...newMix(partial.name || 'Mistura'), ...partial }; m.mats = { ...newMix('').mats, ...(partial.mats || {}) }; mixes.push(m); return m; },
        save: () => mixes.map((m) => JSON.parse(JSON.stringify(m))),
        load(list) { mixes = Array.isArray(list) ? list.filter((m) => m && m.id && Array.isArray(m.entries)) : []; current = null; },
        reset() { this.load([]); }
      };
    })();
