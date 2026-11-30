    // =========================================================================
    // VOXEL 3D STUDIO — FERRAMENTAS DO MUNDO (coluna de ícones + painel de detalhes)
    // =========================================================================
    // 8 grupos na coluna (teclas 1–8). Clicar abre o detalhe do grupo no painel ao lado: as ações
    // (inclusive as inversas, como toggle), as ações extras do grupo e o pincel GLOBAL (raio/força,
    // arrastando ou digitando, sem limite superior). Shift troca para o par da ação enquanto pressionado.
    (function initStudioTools() {
      const S = window.__STUDIO__;
      const panel = document.getElementById('toolOpts');
      if (!S || !panel || typeof document.querySelectorAll !== 'function') return;

      // pair: a ação inversa (Shift ou o próprio toggle)
      const GROUPS = {
        relief: { name: 'Relevo', key: '1', hint: 'Shift alterna Elevar ↔ Rebaixar', variants: [
          { tool: 'raise', label: 'Elevar', pair: 'lower' }, { tool: 'lower', label: 'Rebaixar', pair: 'raise' },
          { tool: 'flatten', label: 'Aplainar' }, { tool: 'smooth', label: 'Suavizar' }] },
        cave: { name: 'Caverna', key: '2', hint: 'Shift alterna Escavar ↔ Fechar', variants: [
          { tool: 'cave_carve', label: 'Escavar', pair: 'cave_fill' }, { tool: 'cave_fill', label: 'Fechar', pair: 'cave_carve' }] },
        paint: { name: 'Pintar', key: '3', hint: 'Material do chão e cobertura (grama, capim, flores, seixos). Shift na cobertura limpa', variants: [
          { tool: 'mat_grass', label: 'Grama', swatch: '#5FB84A', section: 'Material do chão' }, { tool: 'mat_sand', label: 'Areia', swatch: '#F3DDA9' },
          { tool: 'mat_peak', label: 'Neve', swatch: '#F1F5F9' }, { tool: 'mat_path', label: 'Caminho', swatch: '#DFB684' },
          { tool: 'cover_short', label: 'Grama baixa', swatch: '#52C14B', pair: 'cover_none', section: 'Cobertura' },
          { tool: 'cover_tall', label: 'Grama alta', swatch: '#388C32', pair: 'cover_none' },
          { tool: 'cover_reed', label: 'Capim / matagal', swatch: '#8AA33F', pair: 'cover_none' },
          { tool: 'cover_flowers', label: 'Flores', swatch: '#F472B6', pair: 'cover_none' },
          { tool: 'cover_pebbles', label: 'Seixos', swatch: '#96928C', pair: 'cover_none' },
          { tool: 'cover_litter', label: 'Folhiço (chão de mata)', swatch: '#6E542E', pair: 'cover_none' },
          { tool: 'cover_none', label: 'Chão limpo', swatch: '#7C5A3A', pair: 'cover_short' },
          { tool: 'cover_auto', label: 'Automática', swatch: '#6BBF59' }] },
        water: { name: 'Água', key: '4', hint: 'Nascente: clique; a água escoa até o mar', variants: [
          { tool: 'mat_water', label: 'Funda', swatch: '#38BDF8' }, { tool: 'mat_shallow', label: 'Rasa', swatch: '#67E8F9' },
          { tool: 'spring', label: 'Nascente', noBrush: true }] },
        void: { name: 'Void', key: '5', hint: 'Shift alterna Apagar ↔ Restaurar', variants: [
          { tool: 'void_paint', label: 'Apagar chão', pair: 'void_restore' }, { tool: 'void_restore', label: 'Restaurar chão', pair: 'void_paint' }] },
        wind: { name: 'Vento', key: '6', hint: 'Arraste na direção do vento. Shift limpa', variants: [
          { tool: 'wind', label: 'Vento', pair: 'vec_erase' }, { tool: 'flow', label: 'Correnteza', pair: 'vec_erase' },
          { tool: 'vec_erase', label: 'Limpar vetores' }] },
        lock: { name: 'Travar', key: '7', hint: 'Travado não muda ao regenerar. Shift alterna', variants: [
          { tool: 'pin', label: 'Travar (pincel)', pair: 'unpin' }, { tool: 'unpin', label: 'Destravar (pincel)', pair: 'pin' },
          { tool: 'select_box', label: 'Selecionar retângulo', noBrush: true }] },
        erase: { name: 'Borracha', key: '8', hint: 'Zera relevo, props, vetores e trava', variants: [{ tool: 'eraser', label: 'Borracha' }] },
        biome: { name: 'Bioma', key: 'b', hint: 'Arraste para pintar o bioma inteiro. Shift apaga só os objetos dele', variants: [
          { tool: 'biome_floresta', label: 'Floresta', swatch: '#2F6B2F', pair: 'biome_erase_floresta' },
          { tool: 'biome_campina', label: 'Campina', swatch: '#9BD45A', pair: 'biome_erase_campina' },
          { tool: 'biome_matagal', label: 'Matagal', swatch: '#7D8F3A', pair: 'biome_erase_matagal' },
          { tool: 'biome_pedregal', label: 'Pedregal', swatch: '#8A8F98', pair: 'biome_erase_pedregal' },
          { tool: 'biome_praia', label: 'Praia', swatch: '#F3DDA9', pair: 'biome_erase_praia' }] },
        path: { name: 'Caminho', key: 'c', hint: 'Arraste para traçar. Largura = raio do pincel. Shift apaga o caminho', variants: [
          { tool: 'path_dirt', label: 'Terra batida', swatch: '#DFB684', pair: 'path_erase' }, { tool: 'path_gravel', label: 'Cascalho', swatch: '#B0A696', pair: 'path_erase' },
          { tool: 'path_cobble', label: 'Calçamento', swatch: '#9C9892', pair: 'path_erase' }, { tool: 'path_planks', label: 'Tábuas', swatch: '#9E6A40', pair: 'path_erase' },
          { tool: 'path_erase', label: 'Apagar caminho', swatch: '#5FB84A', pair: 'path_dirt' }] },
        veg: { name: 'Vegetação', key: 'v', hint: 'Arraste para plantar árvores e arbustos. Shift apaga qualquer vegetação', variants: [
          { tool: 'veg', label: 'Plantar', pair: 'veg_erase' }, { tool: 'veg_erase', label: 'Apagar vegetação', pair: 'veg' }] },
        scatter: { name: 'Espalhar', key: '9', hint: 'Arraste para espalhar a mistura. Shift apaga só o que é dela', variants: [
          { tool: 'scatter', label: 'Espalhar', pair: 'scatter_erase' }, { tool: 'scatter_erase', label: 'Apagar desta mistura', pair: 'scatter' }] }
      };
      // botão do Espalhar na coluna (criado aqui para não pesar o shell) + área de painel próprio por grupo
      const railNav = document.querySelector('.tool-rail');
      if (railNav && !railNav.querySelector('[data-group="biome"]')) {
        const b = document.createElement('button');
        b.className = 'rail-btn';
        b.dataset.group = 'biome';
        b.title = 'Bioma: chão + cobertura + objetos (B) — Shift apaga os objetos';
        b.innerHTML = window.studioIcon ? window.studioIcon('biome') : 'B';
        railNav.insertBefore(b, railNav.querySelector('[data-group="lock"]'));
      }
      if (railNav && !railNav.querySelector('[data-group="path"]')) {
        const b = document.createElement('button');
        b.className = 'rail-btn';
        b.dataset.group = 'path';
        b.title = 'Caminho (C) — Shift apaga';
        b.innerHTML = window.studioIcon ? window.studioIcon('path') : 'C';
        railNav.insertBefore(b, railNav.querySelector('[data-group="lock"]'));
      }
      if (railNav && !railNav.querySelector('[data-group="veg"]')) {
        const b = document.createElement('button');
        b.className = 'rail-btn';
        b.dataset.group = 'veg';
        b.title = 'Vegetação: árvores e arbustos (V) — Shift apaga';
        b.innerHTML = window.studioIcon ? window.studioIcon('tree') : 'V';
        railNav.appendChild(b);
      }
      if (railNav && !railNav.querySelector('[data-group="scatter"]')) {
        const b = document.createElement('button');
        b.className = 'rail-btn';
        b.dataset.group = 'scatter';
        b.title = 'Espalhar mistura (9) — Shift apaga';
        b.innerHTML = window.studioIcon ? window.studioIcon('scatter') : 'E';
        railNav.appendChild(b);
      }
      const brushBoxEl = document.getElementById('brushBox');
      let customBox = document.getElementById('toolCustom');
      if (!customBox && brushBoxEl && brushBoxEl.parentNode) {
        customBox = document.createElement('div');
        customBox.id = 'toolCustom';
        customBox.className = 'td-custom';
        brushBoxEl.parentNode.insertBefore(customBox, brushBoxEl);
      }
      const lastVariant = {};
      let group = 'relief';
      let variant = GROUPS.relief.variants[0];
      let shiftDown = false;

      const $ = (id) => document.getElementById(id);
      const rail = [...document.querySelectorAll('.rail-btn')];

      function applyActive() {
        if (!variant) return;
        S.activeTool = shiftDown && variant.pair ? variant.pair : variant.tool;
        highlight();
      }
      // destaca a ação efetiva (com Shift, o par acende)
      function highlight() {
        const eff = S.activeTool;
        $('toolVariants').querySelectorAll('.td-opt').forEach((b) => b.classList.toggle('active', b.dataset.tool === eff));
      }

      function render() {
        const g = GROUPS[group];
        rail.forEach((b) => b.classList.toggle('active', b.dataset.group === group));
        $('toolName').textContent = g ? g.name : 'Objeto';
        $('toolHint').textContent = g ? (g.hint || '') : 'Clique no mapa para colocar';
        const list = $('toolVariants');
        list.innerHTML = '';
        if (g && g.variants.length > 1) {
          for (const v of g.variants) {
            if (v.section) {
              const h = document.createElement('div');
              h.className = 'td-section';
              h.textContent = v.section;
              list.appendChild(h);
            }
            const b = document.createElement('button');
            b.className = 'td-opt';
            b.dataset.tool = v.tool;
            if (v.swatch) { const sw = document.createElement('span'); sw.className = 'swatch'; sw.style.background = v.swatch; b.appendChild(sw); }
            b.appendChild(document.createTextNode(v.label));
            b.addEventListener('click', () => { variant = v; lastVariant[group] = v; applyActive(); if (group === 'biome') render(); });
            list.appendChild(b);
          }
        }
        panel.querySelectorAll('[data-grp]').forEach((el) => { el.hidden = el.dataset.grp !== group; });
        if (customBox) {
          customBox.innerHTML = '';
          const fn = group && S.toolPanels && S.toolPanels[group];
          customBox.hidden = !fn;
          if (fn) fn(customBox);
        }
        $('brushBox').classList.toggle('dim', !g || !!(variant && variant.noBrush));
        highlight();
      }

      function selectGroup(id) {
        const g = GROUPS[id];
        if (!g) return;
        group = id;
        variant = lastVariant[id] || g.variants[0];
        document.querySelectorAll('.sidebar .tool-btn').forEach((b) => b.classList.remove('active'));
        S.activeTool = variant.tool;
        render();
        applyActive();
      }

      rail.forEach((b) => b.addEventListener('click', () => selectGroup(b.dataset.group)));

      // props / meus modelos (barra direita) também são ferramentas: a coluna fica sem seleção
      document.querySelectorAll('.sidebar-right').forEach((sb) => sb.addEventListener('click', (e) => {
        const btn = e.target.closest('.tool-btn');
        if (!btn || !btn.dataset.tool) return;
        group = null; variant = null;
        render();
        $('toolName').textContent = btn.textContent.trim();
      }));

      // Shift troca para o par enquanto pressionado (também no clique, via e.shiftKey)
      const setShift = (v) => { if (v !== shiftDown) { shiftDown = v; if (group) applyActive(); } };
      window.addEventListener('keydown', (e) => {
        if (e.key === 'Shift') setShift(true);
        const tag = (e.target && e.target.tagName) || '';
        if (!window.__STUDIO_EDIT_MODE__ || /INPUT|TEXTAREA|SELECT/.test(tag) || e.ctrlKey || e.metaKey || e.altKey) return;
        if (document.body.classList.contains('in-modeler')) return;
        const id = Object.keys(GROUPS).find((k) => GROUPS[k].key === e.key.toLowerCase());
        if (id) { if (S.ws) S.ws.ensureGroup(id); selectGroup(id); e.preventDefault(); }
      });
      window.addEventListener('keyup', (e) => { if (e.key === 'Shift') setShift(false); });
      window.addEventListener('blur', () => setShift(false));
      const cv = $('viewport');
      if (cv) cv.addEventListener('pointerdown', (e) => setShift(!!e.shiftKey), true);

      // ---------- Pincel global: slider (faixa comum) + número (qualquer valor) ----------
      const slR = $('slRadius'), nR = $('numRadius'), slF = $('slStrength'), nF = $('numStrength');
      function setBrush({ radius, strength } = {}) {
        if (Number.isFinite(radius)) {
          S.brushRadius = Math.max(1, Math.round(radius));
          if (slR) slR.value = String(Math.min(Number(slR.max), S.brushRadius));
          if (nR && document.activeElement !== nR) nR.value = String(S.brushRadius);
        }
        if (Number.isFinite(strength)) {
          S.brushStrength = Math.max(0.1, Math.round(strength * 10) / 10);
          if (slF) slF.value = String(Math.min(Number(slF.max), S.brushStrength));
          if (nF && document.activeElement !== nF) nF.value = String(S.brushStrength);
        }
      }
      if (slR) slR.addEventListener('input', () => setBrush({ radius: parseFloat(slR.value) }));
      if (slF) slF.addEventListener('input', () => setBrush({ strength: parseFloat(slF.value) }));
      if (nR) {
        nR.addEventListener('input', () => { const v = parseFloat(nR.value); if (v > 0) setBrush({ radius: v }); });
        nR.addEventListener('change', () => { nR.value = String(S.brushRadius); });
      }
      if (nF) {
        nF.addEventListener('input', () => { const v = parseFloat(nF.value); if (v > 0) setBrush({ strength: v }); });
        nF.addEventListener('change', () => { nF.value = String(S.brushStrength); });
      }
      S.setBrush = setBrush;

      // painel direito: abas Objetos / Mundo e ocultar
      document.querySelectorAll('.rtab').forEach((t) => t.addEventListener('click', () => {
        if (S.ws) return; // com as abas do topo, quem decide o painel é a aba (05-studio-topbars.js)
        document.querySelectorAll('.rtab').forEach((o) => o.classList.toggle('active', o === t));
        document.querySelectorAll('.rpanel').forEach((p) => { p.hidden = p.dataset.rpanel !== t.dataset.rtab; });
      }));
      const btnRight = $('btnToggleRight');
      if (btnRight) btnRight.addEventListener('click', () => {
        document.body.classList.toggle('right-collapsed');
        window.dispatchEvent(new Event('resize'));
      });

      S.tools = { selectGroup, get group() { return group; } };
      setBrush({ radius: S.brushRadius || 16, strength: S.brushStrength || 1.2 });
      selectGroup('relief');
    })();
