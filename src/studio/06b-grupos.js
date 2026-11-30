    // =========================================================================
    // VOXEL 3D STUDIO — GRUPOS (asset variável: receita + faixas de variação → N variantes)
    // =========================================================================
    // Um grupo parte de um asset. Com receita (árvore, prop, personagem), cada parâmetro ganha uma faixa
    // (números min–max, opções permitidas, cores com tom/brilho ±). Sem receita (feito à mão), varia só a cor.
    // As N variantes são geradas uma vez (determinístico pela seed) e cada colocação no mundo sorteia uma.
    // No projeto o grupo é salvo só como receita + faixas; as variantes são refeitas ao abrir.
    (function initStudioGroups() {
      const S = window.__STUDIO__;
      if (!S || !document.body || typeof document.createElement !== 'function' || !document.getElementById('btnTabWorld')) return;
      const M = () => window.StudioModeler;

      const noEmoji = (t) => String(t).replace(/\p{Extended_Pictographic}|️/gu, '').trim();
      const enumFromSelect = (id) => () => {
        const el = document.getElementById(id);
        return el ? [...el.options].map((o) => [o.value, noEmoji(o.textContent)]) : [];
      };
      const SCHEMA = {
        tree: [
          { k: 'crownType', label: 'Copa', type: 'enum', options: enumFromSelect('mTreeCrown') },
          { k: 'branchCount', label: 'Galhos', type: 'int', min: 1, max: 4 },
          { k: 'thick', label: 'Espessura', type: 'int', min: 1, max: 5 },
          { k: 'curve', label: 'Curvatura', type: 'int', min: 0, max: 3 },
          { k: 'flowerPct', label: 'Flores %', type: 'int', min: 0, max: 40 },
          { k: 'fruitPct', label: 'Frutas %', type: 'int', min: 0, max: 30 },
          { k: 'colLeaf', label: 'Folhas', type: 'color', vary: true },
          { k: 'colTrunk', label: 'Tronco', type: 'color', vary: true },
          { k: 'colFlower', label: 'Flores', type: 'color', vary: false },
          { k: 'colFruit', label: 'Frutas', type: 'color', vary: false }
        ],
        prop: [
          { k: 'subtype', label: 'Modelo', type: 'enum', options: (base) => ((M() && M().PROP_SUBTYPES[base.opts.family]) || []).map(([v, l]) => [v, noEmoji(l)]) },
          { k: 'width', label: 'Largura', type: 'int', min: 3, max: 11 },
          { k: 'height', label: 'Altura', type: 'int', min: 6, max: 22 },
          { k: 'depth', label: 'Profundidade', type: 'int', min: 2, max: 10 },
          { k: 'detail', label: 'Detalhe', type: 'int', min: 0, max: 2 },
          // casas modulares
          { k: 'floors', label: 'Andares', type: 'int', min: 1, max: 3, when: (b) => b.opts.roofType !== undefined },
          { k: 'roofType', label: 'Telhado', type: 'enum', options: () => (M() ? M().HOUSE_ROOFS : []), when: (b) => b.opts.roofType !== undefined },
          { k: 'wallMat', label: 'Paredes', type: 'enum', options: () => (M() ? M().HOUSE_WALLS : []), when: (b) => b.opts.roofType !== undefined },
          { k: 'roofMat', label: 'Cobertura', type: 'enum', options: () => (M() ? M().HOUSE_ROOFMATS : []), when: (b) => b.opts.roofType !== undefined },
          { k: 'towerPct', label: 'Torre %', type: 'int', min: 0, max: 100, step: 10, when: (b) => b.opts.roofType !== undefined },
          { k: 'towerRoof', label: 'Topo da torre', type: 'enum', options: () => (M() ? M().HOUSE_TOWER_ROOFS : []), when: (b) => b.opts.roofType !== undefined },
          { k: 'chimneyPct', label: 'Chaminé %', type: 'int', min: 0, max: 100, step: 10, when: (b) => b.opts.roofType !== undefined },
          { k: 'porchPct', label: 'Varanda %', type: 'int', min: 0, max: 100, step: 10, when: (b) => b.opts.roofType !== undefined },
          { k: 'balconyPct', label: 'Sacada %', type: 'int', min: 0, max: 100, step: 10, when: (b) => b.opts.roofType !== undefined },
          // recipientes de torno (relativos ao tipo: 100% = forma padrão do vaso/ânfora/...)
          { k: 'bellyShift', label: 'Barriga ±', type: 'int', min: -20, max: 20, when: (b) => b.opts.neckMul !== undefined },
          { k: 'neckMul', label: 'Gargalo %', type: 'int', min: 40, max: 180, step: 5, when: (b) => b.opts.neckMul !== undefined },
          { k: 'mouthMul', label: 'Boca %', type: 'int', min: 40, max: 180, step: 5, when: (b) => b.opts.neckMul !== undefined },
          { k: 'handles', label: 'Alças (-1 = do tipo)', type: 'int', min: -1, max: 2, when: (b) => b.opts.neckMul !== undefined },
          { k: 'lid', label: 'Tampa (-1 = do tipo)', type: 'int', min: -1, max: 1, when: (b) => b.opts.neckMul !== undefined },
          { k: 'bands', label: 'Faixas (-1 = do tipo)', type: 'int', min: -1, max: 3, when: (b) => b.opts.neckMul !== undefined },
          { k: 'colMain', label: 'Principal', type: 'color', vary: true },
          { k: 'colSec', label: 'Secundária', type: 'color', vary: true },
          { k: 'colAcc', label: 'Acento', type: 'color', vary: false },
          { k: 'colGem', label: 'Brilho', type: 'color', vary: false }
        ],
        char: [
          { k: 'legH', label: 'Pernas', type: 'int', min: 3, max: 9 },
          { k: 'torsoW', label: 'Tronco', type: 'int', min: 4, max: 10 },
          { k: 'headS', label: 'Cabeça', type: 'int', min: 4, max: 10 },
          { k: 'headStyle', label: 'Cabelo', type: 'enum', options: enumFromSelect('mCharHead') },
          { k: 'hatStyle', label: 'Chapéu', type: 'enum', options: enumFromSelect('mCharHat') },
          { k: 'torsoStyle', label: 'Roupa', type: 'enum', options: enumFromSelect('mCharTorso') },
          { k: 'legsStyle', label: 'Pernas (roupa)', type: 'enum', options: enumFromSelect('mCharLegs') },
          { k: 'backStyle', label: 'Costas', type: 'enum', options: enumFromSelect('mCharBack') },
          { k: 'rhandStyle', label: 'Mão direita', type: 'enum', options: enumFromSelect('mCharRHand') },
          { k: 'lhandStyle', label: 'Mão esquerda', type: 'enum', options: enumFromSelect('mCharLHand') },
          { k: 'colSkin', label: 'Pele', type: 'color', vary: true },
          { k: 'colHair', label: 'Cabelo', type: 'color', vary: true },
          { k: 'colShirt', label: 'Roupa', type: 'color', vary: true },
          { k: 'colPants', label: 'Calça', type: 'color', vary: true },
          { k: 'colArmor', label: 'Armadura', type: 'color', vary: false },
          { k: 'colEquip', label: 'Detalhe', type: 'color', vary: false }
        ],
        static: []
      };

      // ---------- cor: tom (graus) e brilho (fator) em HSL ----------
      function hexToHsl(hex) {
        const n = parseInt(String(hex).slice(1, 7), 16);
        if (!Number.isFinite(n)) return null;
        const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
        let h = 0, s = 0;
        if (mx !== mn) {
          const d = mx - mn;
          s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
          h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
          h *= 60;
        }
        return [h, s, l];
      }
      function hslToHex(h, s, l) {
        h = ((h % 360) + 360) % 360;
        const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
        const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
        return '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(1, v + m)) * 255).toString(16).padStart(2, '0')).join('');
      }
      function shiftColor(hex, dHue, fLight) {
        const hsl = hexToHsl(hex);
        if (!hsl) return hex;
        return hslToHex(hsl[0] + dHue, hsl[1], Math.max(0.03, Math.min(0.97, hsl[2] * fLight)));
      }

      // ---------- estado ----------
      let groups = [];           // { id, name, type, size, kind, count, seed, base, ranges, color }
      const built = new Map();   // id → { sig, keys: [...] }
      const keyOf = (g, i) => `grp_${g.id}_${i}`;
      const toolKey = (g) => `grp_${g.id}`;

      // receita de cada variante (determinística)
      function variantOpts(g, i) {
        const rng = mulberry32(((g.seed >>> 0) + Math.imul(i + 1, 2654435761)) >>> 0);
        const U = (a, b) => a + rng() * (b - a);
        if (g.type === 'static') {
          const dh = U(-g.color.hue, g.color.hue), fl = 1 + U(-g.color.light, g.color.light) / 100;
          return { pal: g.base.pal.map((c, j) => (j === 0 || !/^#/.test(c) ? c : shiftColor(c, dh, fl))) };
        }
        const o = { ...g.base.opts };
        for (const p of SCHEMA[g.type]) {
          const r = g.ranges[p.k];
          if (!r) continue;
          if (p.type === 'int') o[p.k] = r.min + Math.floor(rng() * (r.max - r.min + 1));
          else if (p.type === 'enum' && r.values && r.values.length) o[p.k] = r.values[Math.floor(rng() * r.values.length)];
          else if (p.type === 'color' && r.vary && o[p.k]) o[p.k] = shiftColor(o[p.k], U(-g.color.hue, g.color.hue), 1 + U(-g.color.light, g.color.light) / 100);
        }
        if (g.type === 'char') {
          // armadura/detalhe de cabeça e costas acompanham as cores sorteadas
          o.hatColArmor = o.colArmor; o.hatColEquip = o.colEquip; o.backColArmor = o.colArmor; o.backColEquip = o.colEquip;
        }
        return { opts: o, seed: (g.base.seed || 1) + (i + 1) * 7919 + (g.seed % 997) };
      }

      // gera as variantes (sem registrar): [{ size, pal, slices }]
      function bakeVariants(g) {
        if (g.type === 'static') {
          // aponta para o asset do projeto (que já vai no binário): o JSON do projeto não carrega as fatias
          const src = M().exportAssets().find((a) => a.key === g.base.assetKey);
          if (!src) return [];
          return Array.from({ length: g.count }, (_, i) => ({ size: g.size, slices: src.slices, pal: variantOpts(g, i).pal, gen: src.gen || null }));
        }
        const jobs = Array.from({ length: g.count }, (_, i) => { const v = variantOpts(g, i); return { type: g.type, opts: v.opts, seed: v.seed, size: g.size }; });
        return M().bakeGen(jobs);
      }

      const sigOf = (g) => JSON.stringify([g.type, g.size, g.count, g.seed, g.base.opts || g.base.pal, g.ranges, g.color, g.kind]);
      function ensureGroup(g) {
        const sig = sigOf(g);
        const cur = built.get(g.id);
        if (cur && cur.sig === sig && cur.keys.every((k) => propModels[k])) return cur.keys;
        const variants = bakeVariants(g);
        const keys = [];
        variants.forEach((v, i) => {
          if (!v || !v.slices || !v.slices.length) return;
          const key = keyOf(g, i);
          M().registerModelMeta({ key, name: `${g.name} ${i + 1}`, size: v.size, pal: v.pal, slices: v.slices, kind: g.kind, hp: g.hp, dropKey: g.dropKey, gen: v.gen || null });
          keys.push(key);
        });
        built.set(g.id, { sig, keys });
        return keys;
      }
      function ensureAll() { for (const g of groups) { try { ensureGroup(g); } catch (err) { console.error('grupo', g.name, err); } } syncButtons(); }

      // botões em "Meus modelos" (barra direita)
      function syncButtons() {
        const grid = document.getElementById('customAssetGrid');
        if (!grid) return;
        grid.querySelectorAll('[data-group-btn]').forEach((b) => b.remove());
        for (const g of groups) {
          const b = document.createElement('button');
          b.className = 'tool-btn';
          b.dataset.tool = 'prop_' + toolKey(g);
          b.dataset.groupBtn = '1';
          b.textContent = `${g.name} · grupo`;
          grid.appendChild(b);
        }
        const empty = document.getElementById('customAssetEmpty');
        if (empty && groups.length) empty.style.display = 'none';
      }

      // colocação no mundo: o tool prop_grp_<id> sorteia uma variante, rotação e escala
      function pick(key) {
        const g = groups.find((x) => toolKey(x) === key);
        if (!g) return null;
        const keys = ensureGroup(g);
        if (!keys.length) return null;
        return { key: keys[Math.floor(Math.random() * keys.length)], angle: Math.random() * Math.PI * 2, scale: 0.9 + Math.random() * 0.2 };
      }

      // ---------- criar grupo a partir de um asset ----------
      function newId() { return Date.now().toString(36).slice(-5) + Math.floor(Math.random() * 1296).toString(36); }
      function fromAsset(a) {
        const gen = a.gen && SCHEMA[a.gen.type] ? a.gen : null;
        const type = gen ? gen.type : 'static';
        if (!gen && M() && !M().exportAssets().some((x) => x.key === a.key)) M().importAssets([a]); // o grupo referencia o asset do projeto
        const base = gen ? { opts: { ...gen.opts }, seed: gen.seed } : { assetKey: a.key, pal: (a.pal || []).slice() };
        const ranges = {};
        for (const p of SCHEMA[type]) {
          if (p.when && !p.when(base)) continue;
          const v = base.opts[p.k];
          if (p.type === 'int') { const n = Number(v); const b = Number.isFinite(n) ? n : p.min; const st = p.step || 1; ranges[p.k] = { min: Math.max(p.min, b - st), max: Math.min(p.max, b + st) }; }
          else if (p.type === 'enum') ranges[p.k] = { values: v !== undefined ? [v] : [] };
          else if (p.type === 'color') ranges[p.k] = { vary: p.vary };
        }
        return { id: newId(), name: `${a.name} variado`, type, size: a.size || (a.slices && a.slices[0] && a.slices[0].length) || 24, kind: a.kind || a.category || 'decor', hp: a.hp, dropKey: a.dropKey, count: 6, seed: Math.floor(Math.random() * 1e6), base, ranges, color: { hue: 12, light: 10 } };
      }

      // ---------- tela do grupo ----------
      const bg = document.createElement('div');
      bg.className = 'acervo-bg grp-bg';
      bg.hidden = true;
      bg.innerHTML = `
  <div class="acervo grp-dlg" role="dialog" aria-label="Grupo de variações">
   <header class="ac-head"><b id="grpTitle">Novo grupo</b><button class="btn icon-btn" id="grpClose" title="Fechar (Esc)">✕</button></header>
   <div class="grp-body">
    <div class="grp-form" id="grpForm"></div>
    <div class="grp-preview">
     <div class="grp-prev-head"><b>Prévia</b><button class="btn" id="grpReroll" title="Mesmas faixas, outro sorteio">Sortear de novo</button><button class="btn" id="grpRefresh">Atualizar prévia</button></div>
     <div class="grp-grid" id="grpGrid"></div>
     <div class="grp-actions"><button class="btn" id="grpCancel">Cancelar</button><button class="btn accent" id="grpSave">Salvar grupo</button></div>
    </div>
   </div>
  </div>`;
      document.body.appendChild(bg);
      const $ = (id) => document.getElementById(id);
      let draft = null, editingId = null;

      function formRow(label, control) {
        const row = document.createElement('div');
        row.className = 'grp-row';
        const l = document.createElement('span');
        l.textContent = label;
        row.appendChild(l);
        row.appendChild(control);
        return row;
      }
      function numInput(val, min, max, step, onChange) {
        const i = document.createElement('input');
        i.type = 'number'; i.className = 'seed-input'; i.value = String(val);
        if (min !== undefined) i.min = String(min);
        if (max !== undefined) i.max = String(max);
        i.step = String(step || 1);
        i.addEventListener('change', () => { let v = parseFloat(i.value); if (!Number.isFinite(v)) v = Number(min) || 0; if (min !== undefined) v = Math.max(min, v); if (max !== undefined) v = Math.min(max, v); i.value = String(v); onChange(v); });
        return i;
      }
      function renderForm() {
        const f = $('grpForm');
        f.innerHTML = '';
        const name = document.createElement('input');
        name.className = 'seed-input'; name.value = draft.name; name.maxLength = 60;
        name.addEventListener('input', () => { draft.name = name.value.trim() || 'grupo'; });
        f.appendChild(formRow('Nome', name));
        f.appendChild(formRow('Variantes', numInput(draft.count, 2, 12, 1, (v) => { draft.count = v; })));
        if (draft.type === 'static') {
          const note = document.createElement('small');
          note.className = 'grp-note';
          note.textContent = 'Asset feito à mão (sem receita): as variantes mudam a cor; no mundo, cada cópia também gira e varia de escala.';
          f.appendChild(note);
        }
        for (const p of SCHEMA[draft.type]) {
          const r = draft.ranges[p.k];
          if (!r) continue;
          if (p.type === 'int') {
            const box = document.createElement('div');
            box.className = 'grp-range';
            box.appendChild(numInput(r.min, p.min, p.max, 1, (v) => { r.min = v; if (r.max < v) { r.max = v; renderForm(); } }));
            box.appendChild(document.createTextNode('até'));
            box.appendChild(numInput(r.max, p.min, p.max, 1, (v) => { r.max = v; if (r.min > v) { r.min = v; renderForm(); } }));
            f.appendChild(formRow(p.label, box));
          } else if (p.type === 'enum') {
            const opts = p.options(draft.base);
            if (!opts.length) continue;
            const box = document.createElement('div');
            box.className = 'grp-chips';
            for (const [v, label] of opts) {
              const c = document.createElement('button');
              c.className = 'grp-chip' + (r.values.includes(v) ? ' on' : '');
              c.textContent = label || v;
              c.addEventListener('click', () => {
                const i = r.values.indexOf(v);
                if (i >= 0) { if (r.values.length > 1) r.values.splice(i, 1); } else r.values.push(v);
                c.classList.toggle('on', r.values.includes(v));
              });
              box.appendChild(c);
            }
            f.appendChild(formRow(p.label, box));
          } else if (p.type === 'color') {
            const box = document.createElement('label');
            box.className = 'grp-color';
            const sw = document.createElement('span');
            sw.className = 'swatch'; sw.style.background = draft.base.opts[p.k] || '#888';
            const cb = document.createElement('input');
            cb.type = 'checkbox'; cb.checked = !!r.vary;
            cb.addEventListener('change', () => { r.vary = cb.checked; });
            box.appendChild(sw); box.appendChild(cb); box.appendChild(document.createTextNode('variar'));
            f.appendChild(formRow(p.label, box));
          }
        }
        const sec = document.createElement('div');
        sec.className = 'sec-title';
        sec.textContent = 'Variação de cor';
        f.appendChild(sec);
        f.appendChild(formRow('Tom ± (graus)', numInput(draft.color.hue, 0, 180, 1, (v) => { draft.color.hue = v; })));
        f.appendChild(formRow('Brilho ± (%)', numInput(draft.color.light, 0, 60, 1, (v) => { draft.color.light = v; })));
      }
      function renderPreview() {
        const grid = $('grpGrid');
        grid.innerHTML = '<div class="ac-empty">Gerando…</div>';
        setTimeout(() => {
          let vars = [];
          try { vars = bakeVariants(draft); } catch (err) { grid.innerHTML = `<div class="ac-empty">Erro: ${err.message}</div>`; return; }
          grid.innerHTML = '';
          for (const v of vars) {
            if (!v || !v.slices || !v.slices.length) continue;
            const model = buildSliceSheet(v.slices, v.pal);
            grid.appendChild(S.acervo && S.acervo.thumbModel ? S.acervo.thumbModel(model, 104) : document.createElement('canvas'));
          }
        }, 20);
      }
      function openEditor(g, isNew) {
        draft = JSON.parse(JSON.stringify(g));
        editingId = isNew ? null : g.id;
        $('grpTitle').textContent = isNew ? 'Novo grupo' : `Editar grupo · ${g.name}`;
        bg.hidden = false;
        renderForm();
        renderPreview();
      }
      function closeEditor() { bg.hidden = true; draft = null; }
      $('grpClose').addEventListener('click', closeEditor);
      $('grpCancel').addEventListener('click', closeEditor);
      $('grpRefresh').addEventListener('click', renderPreview);
      $('grpReroll').addEventListener('click', () => { draft.seed = Math.floor(Math.random() * 1e6); renderPreview(); });
      $('grpSave').addEventListener('click', () => {
        const g = JSON.parse(JSON.stringify(draft));
        const i = groups.findIndex((x) => x.id === editingId);
        if (i >= 0) groups[i] = g; else groups.push(g);
        built.delete(g.id);
        ensureAll();
        closeEditor();
        if (S.acervo) S.acervo.refresh && S.acervo.refresh();
      });
      window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !bg.hidden) { closeEditor(); e.stopPropagation(); } }, true);

      function remove(id) {
        const g = groups.find((x) => x.id === id);
        if (!g) return;
        for (const k of (built.get(id) || { keys: [] }).keys) {
          for (let i = props.length - 1; i >= 0; i--) if (props[i].modelKey === k && S.removePropObj) S.removePropObj(props[i]);
          delete propModels[k];
        }
        built.delete(id);
        groups = groups.filter((x) => x.id !== id);
        syncButtons();
      }

      S.groups = {
        SCHEMA,
        get list() { return groups; },
        isGroupKey: (k) => typeof k === 'string' && k.startsWith('grp_') && groups.some((g) => toolKey(g) === k),
        toolKey,
        variantKeys: (g) => ensureGroup(g),
        pick,
        create: (asset) => openEditor(fromAsset(asset), true),
        edit: (id) => { const g = groups.find((x) => x.id === id); if (g) openEditor(g, false); },
        remove,
        bakeVariants,
        save: () => groups.map((g) => JSON.parse(JSON.stringify(g))),
        load(list) {
          for (const g of groups) for (const k of (built.get(g.id) || { keys: [] }).keys) delete propModels[k];
          built.clear();
          groups = Array.isArray(list) ? list.filter((g) => g && g.id && SCHEMA[g.type] && g.base) : [];
          ensureAll();
        },
        reset() { this.load([]); }
      };
    })();
