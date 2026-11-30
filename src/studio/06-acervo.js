    // =========================================================================
    // VOXEL 3D STUDIO — ACERVO (navegador de assets: projeto, biblioteca, padrões, importar)
    // =========================================================================
    // Painel grande sobre o mapa: busca, filtro por origem e por tipo, miniaturas 3D e ações
    // (usar no mundo, adicionar ao projeto, editar no modelador, guardar/remover na biblioteca).
    (function initStudioAcervo() {
      const S = window.__STUDIO__;
      if (!S || !document.body || typeof document.createElement !== 'function' || !document.getElementById('btnTabWorld')) return;
      const M = () => window.StudioModeler;
      const lib = () => (S.cloud && S.cloud.library) || null;

      // Padrões do Studio (os props que já vêm com o motor)
      const BUILTINS = [
        { key: 'pine_tree', name: 'Pinheiro', cat: 'trees' },
        { key: 'sakura_oak', name: 'Cerejeira', cat: 'trees' },
        { key: 'boulder_large', name: 'Pedregulho', cat: 'rocks' },
        { key: 'campfire', name: 'Fogueira', cat: 'objects' },
        { key: 'wood_log', name: 'Tora', cat: 'objects' },
        { key: 'cozy_cabin', name: 'Cabana', cat: 'buildings' }
      ];
      const CATS = [
        ['all', 'Todos'], ['trees', 'Árvores'], ['buildings', 'Construções'], ['rocks', 'Pedras'],
        ['objects', 'Objetos'], ['items', 'Itens'], ['chars', 'Personagens']
      ];
      const SOURCES = [['project', 'Projeto'], ['library', 'Minha biblioteca'], ['builtin', 'Padrões']];
      const CAT_NAME = Object.fromEntries(CATS);

      // tipo pela receita do gerador; sem receita, pelo comportamento (kind)
      function categoryOf(a) {
        const g = a.gen;
        if (g && g.type === 'tree') return 'trees';
        if (g && g.type === 'char') return 'chars';
        if (g && g.type === 'prop') {
          const fam = g.opts && g.opts.family;
          if (fam === 'house') return 'buildings';
          if (fam === 'rock') return 'rocks';
          if (fam === 'weapon') return 'items';
          if (fam === 'furniture') return 'objects';
          if (fam === 'stall') return 'buildings';
          return 'objects';
        }
        const kind = a.kind || a.category;
        if (kind === 'avatar') return 'chars';
        if (kind === 'foliage') return 'trees';
        if (kind === 'pickable') return 'items';
        return 'objects';
      }

      // ---------- miniaturas: pilha de fatias num ângulo fixo ----------
      const thumbCache = new Map();
      function modelFor(entry) {
        if (entry.source === 'builtin' || entry.source === 'project') {
          const m = propModels[entry.modelKey || entry.key];
          if (m) return m;
        }
        if (entry.data && entry.data.slices && typeof buildSliceSheet === 'function') {
          try { return buildSliceSheet(entry.data.slices, entry.data.pal); } catch (_) { return null; }
        }
        return null;
      }
      function thumb(entry, size = 112) {
        const ck = `${entry.source}|${entry.key}|${entry.stamp || ''}|${size}`;
        if (thumbCache.has(ck)) return thumbCache.get(ck);
        const cv = thumbModel(modelFor(entry), size);
        thumbCache.set(ck, cv);
        return cv;
      }
      function thumbModel(model, size = 112) {
        const cv = document.createElement('canvas');
        cv.width = size; cv.height = size;
        if (model && model.sheet) {
          const g = cv.getContext('2d');
          g.imageSmoothingEnabled = false;
          const a = 0.65, sq = 0.6, c = Math.cos(a), s = Math.sin(a);
          const span = Math.hypot(model.w, model.h);
          const sc = Math.min((size - 10) / span, (size - 10) / (span * sq + model.count));
          const ox = model.w / 2, oy = model.h / 2;
          const baseY = size / 2 + (model.count * sc) / 2 + (span * sq * sc) / 4;
          // uma camada por pixel de altura (ampliado não abre fresta entre fatias)
          const steps = Math.ceil(model.count * sc);
          for (let j = 0; j < steps; j++) {
            const k = Math.min(model.count - 1, Math.floor(j / sc));
            g.setTransform(sc * c, sq * sc * s, -sc * s, sq * sc * c, size / 2, baseY - j);
            drawSlice(g, model, k, -ox, -oy);
          }
        }
        return cv;
      }

      // ---------- dados ----------
      let libItems = null; // null = não carregou ainda
      async function loadLibrary(force) {
        if (libItems && !force) return;
        const L = lib();
        if (!L) { libItems = []; return; }
        try { libItems = await L.list(); } catch (_) { libItems = []; }
      }
      function entries() {
        const project = M() ? M().exportAssets() : [];
        const inProject = new Set(project.map((a) => a.key));
        const out = [];
        for (const a of project) out.push({ source: 'project', key: a.key, name: a.name, cat: categoryOf(a), size: a.size, data: a, stamp: a.slices && a.slices.length });
        if (S.groups) {
          for (const g of S.groups.list) {
            const keys = S.groups.variantKeys(g);
            out.push({ source: 'project', key: S.groups.toolKey(g), modelKey: keys[0], name: g.name, cat: g.type === 'static' ? categoryOf({ kind: g.kind }) : categoryOf({ gen: { type: g.type, opts: g.base.opts } }), size: g.size, group: g, stamp: JSON.stringify([g.seed, g.count, g.ranges, g.color]).length + g.seed });
          }
        }
        for (const a of libItems || []) out.push({ source: 'library', key: a.key, name: a.name, cat: categoryOf(a), size: a.size, data: a, inProject: inProject.has(a.key) });
        for (const b of BUILTINS) if (propModels[b.key]) out.push({ source: 'builtin', key: b.key, name: b.name, cat: b.cat, size: propModels[b.key].w });
        return out;
      }

      // ---------- UI ----------
      const state = { source: 'project', cat: 'all', q: '', sel: null };
      const bg = document.createElement('div');
      bg.className = 'acervo-bg';
      bg.hidden = true;
      bg.innerHTML = `
  <div class="acervo" role="dialog" aria-label="Acervo de assets">
   <header class="ac-head">
    <b>Acervo</b>
    <input id="acSearch" class="seed-input" type="search" placeholder="Buscar por nome…" />
    <button class="btn icon-btn" id="acClose" title="Fechar (Esc)">✕</button>
   </header>
   <div class="ac-body">
    <nav class="ac-nav">
     <div class="sec-title">Origem</div><div id="acSources" class="ac-list"></div>
     <div class="sec-title">Tipo</div><div id="acCats" class="ac-list"></div>
     <div class="sec-title">Importar</div>
     <div class="ac-list">
      <button class="ac-nav-btn" id="acImportJson">Arquivo .json</button>
      <button class="ac-nav-btn" id="acImportSprite">Sprite → 3D</button>
      <input id="acJsonInput" type="file" accept=".json" hidden />
     </div>
    </nav>
    <section class="ac-grid" id="acGrid"></section>
    <aside class="ac-detail" id="acDetail"></aside>
   </div>
  </div>`;
      document.body.appendChild(bg);
      const $ = (id) => document.getElementById(id);

      function navButtons(boxId, list, key, counts) {
        const box = $(boxId);
        box.innerHTML = '';
        for (const [id, label] of list) {
          const b = document.createElement('button');
          b.className = 'ac-nav-btn' + (state[key] === id ? ' active' : '');
          b.innerHTML = `<span>${label}</span>${counts && counts[id] !== undefined ? `<small>${counts[id]}</small>` : ''}`;
          b.addEventListener('click', () => { state[key] = id; state.sel = null; render(); });
          box.appendChild(b);
        }
      }

      function render() {
        const all = entries();
        const srcCounts = {};
        for (const [id] of SOURCES) srcCounts[id] = all.filter((e) => e.source === id).length;
        if (state.source === 'library' && libItems === null) srcCounts.library = '…';
        navButtons('acSources', SOURCES, 'source', srcCounts);
        const inSource = all.filter((e) => e.source === state.source);
        const catCounts = { all: inSource.length };
        for (const [id] of CATS) if (id !== 'all') catCounts[id] = inSource.filter((e) => e.cat === id).length;
        navButtons('acCats', CATS, 'cat', catCounts);

        const q = state.q.trim().toLowerCase();
        const shown = inSource.filter((e) => (state.cat === 'all' || e.cat === state.cat) && (!q || e.name.toLowerCase().includes(q)));
        const grid = $('acGrid');
        grid.innerHTML = '';
        if (!shown.length) {
          const empty = document.createElement('div');
          empty.className = 'ac-empty';
          empty.textContent = state.source === 'project'
            ? 'Nenhum asset neste projeto ainda. Crie na aba Assets ou traga da sua biblioteca.'
            : (state.source === 'library' ? (libItems === null ? 'Carregando…' : 'Sua biblioteca está vazia. Guarde assets do projeto aqui para usar em qualquer projeto.') : 'Nada encontrado.');
          grid.appendChild(empty);
        }
        for (const e of shown) {
          const card = document.createElement('button');
          card.className = 'ac-card' + (state.sel && state.sel.source === e.source && state.sel.key === e.key ? ' active' : '');
          card.appendChild(thumb(e));
          const t = document.createElement('span');
          t.className = 'ac-name';
          t.textContent = e.name;
          card.appendChild(t);
          const m = document.createElement('small');
          m.textContent = e.group ? `Grupo · ${e.group.count} variantes` : `${CAT_NAME[e.cat] || ''}${e.size ? ` · ${e.size}³` : ''}${e.inProject ? ' · no projeto' : ''}`;
          card.appendChild(m);
          card.addEventListener('click', () => { state.sel = e; render(); });
          card.addEventListener('dblclick', () => useInWorld(e));
          grid.appendChild(card);
        }
        renderDetail();
      }

      function renderDetail() {
        const box = $('acDetail');
        box.innerHTML = '';
        const e = state.sel;
        if (!e) {
          box.innerHTML = '<div class="ac-empty">Selecione um asset para ver as ações. Duplo clique usa direto no mundo.</div>';
          return;
        }
        box.appendChild(thumb(e, 180));
        const h = document.createElement('b');
        h.textContent = e.name;
        box.appendChild(h);
        const meta = document.createElement('small');
        meta.textContent = e.group
          ? `Grupo · ${e.group.count} variantes · ${CAT_NAME[e.cat] || ''}`
          : `${CAT_NAME[e.cat] || ''}${e.size ? ` · grade ${e.size}³` : ''}${e.data && e.data.gen ? ' · com receita' : ''}`;
        box.appendChild(meta);
        const act = (label, fn, opts = {}) => {
          const b = document.createElement('button');
          b.className = 'btn' + (opts.accent ? ' accent' : '');
          b.textContent = label;
          if (opts.title) b.title = opts.title;
          if (opts.disabled) b.disabled = true;
          b.addEventListener('click', async () => { try { await fn(); } catch (err) { alert(err.message); } });
          box.appendChild(b);
        };
        act('Usar no mundo', () => useInWorld(e), { accent: true });
        if (e.group) {
          act('Editar grupo', () => { close(); S.groups.edit(e.group.id); });
          act('Excluir grupo', () => {
            if (!confirm(`Excluir o grupo "${e.name}"? As cópias dele no mundo também somem.`)) return;
            S.groups.remove(e.group.id); state.sel = null; render();
          });
          return;
        }
        if (e.source === 'library' && !e.inProject) act('Adicionar ao projeto', () => { addToProject(e); render(); });
        if (e.source !== 'builtin') act('Editar no modelador', () => editInModeler(e));
        if (e.source === 'project' && lib()) act('Guardar na minha biblioteca', async () => { await lib().put(e.data); await loadLibrary(true); render(); }, { title: `Fica disponível em todos os projetos (${lib().where()})` });
        if (e.source === 'library') act('Remover da biblioteca', async () => {
          if (!confirm(`Remover "${e.name}" da sua biblioteca? Os projetos que já usam continuam com ele.`)) return;
          await lib().remove(e.key); state.sel = null; await loadLibrary(true); render();
        });
        if (e.data && S.groups) act('Criar grupo', () => { close(); S.groups.create(e.data); }, { title: e.data.gen ? 'Variações com faixas (formato, cores) a partir da receita' : 'Sem receita: as variações mudam a cor' });
      }

      // ---------- ações ----------
      function addToProject(e) {
        if (!M() || !e.data) return;
        M().importAssets([e.data]);
        e.inProject = true;
      }
      function useInWorld(e) {
        if (e.source === 'library' && !e.inProject) addToProject(e);
        close();
        if (document.body.classList.contains('in-modeler')) $('btnTabWorld').click();
        document.body.classList.remove('right-collapsed');
        const objTab = document.querySelector('.rtab[data-rtab="objects"]');
        if (objTab) objTab.click();
        const btn = document.querySelector(`.sidebar-right [data-tool="prop_${CSS.escape(e.key)}"]`);
        if (btn) { btn.click(); btn.scrollIntoView({ block: 'nearest' }); }
      }
      function editInModeler(e) {
        if (e.source === 'library' && !e.inProject) addToProject(e);
        close();
        $('btnTabModeler').click();
        M().loadModelIntoEditor({ ...e.data, palette: e.data.pal });
      }
      function importJsonText(text) {
        const data = JSON.parse(text);
        const list = Array.isArray(data) ? data : (Array.isArray(data.customAssets) ? data.customAssets : [data]);
        const ok = list.filter((a) => a && Array.isArray(a.slices) && a.slices.length);
        if (!ok.length) throw new Error('Nenhum asset com "slices" neste arquivo.');
        for (const a of ok) {
          if (!a.key) a.key = 'custom_' + String(a.name || 'importado').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
          if (!a.name) a.name = a.key.replace(/^custom_/, '');
          if (!a.size) a.size = a.slices[0].length;
        }
        M().importAssets(ok);
        return ok.length;
      }
      $('acImportJson').addEventListener('click', () => $('acJsonInput').click());
      $('acJsonInput').addEventListener('change', async (ev) => {
        const f = ev.target.files && ev.target.files[0];
        ev.target.value = '';
        if (!f) return;
        try {
          const n = importJsonText(await f.text());
          state.source = 'project'; state.cat = 'all'; state.sel = null;
          render();
          alert(`${n} asset(s) importado(s) para o projeto.`);
        } catch (err) { alert('Não deu para importar: ' + err.message); }
      });
      $('acImportSprite').addEventListener('click', () => {
        close();
        $('btnTabModeler').click();
        const tab = document.querySelector('.m-rtab-btn[data-mtab="conv2d"]');
        if (tab) tab.click();
        const inp = $('mSpriteInput');
        if (inp) inp.click();
      });

      // ---------- abrir / fechar ----------
      async function open(source) {
        if (source) state.source = source;
        bg.hidden = false;
        render();
        $('acSearch').focus();
        if (libItems === null) { await loadLibrary(); if (!bg.hidden) render(); }
      }
      function close() { bg.hidden = true; }
      $('acClose').addEventListener('click', close);
      bg.addEventListener('mousedown', (e) => { if (e.target === bg) close(); });
      $('acSearch').addEventListener('input', (e) => { state.q = e.target.value; render(); });
      window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !bg.hidden) { close(); e.stopPropagation(); } }, true);
      document.querySelectorAll('[data-open-acervo]').forEach((b) => b.addEventListener('click', () => open()));

      S.acervo = { open, close, categoryOf, importJsonText, thumbModel, refresh: () => { thumbCache.clear(); if (!bg.hidden) render(); else open('project'); }, get state() { return state; } };
    })();
