    // =========================================================================
    // VOXEL 3D STUDIO — FERRAMENTAS DO MUNDO (coluna de ícones + barra de opções)
    // =========================================================================
    // 8 grupos na coluna da esquerda (teclas 1–8). A barra de cima mostra as variantes do grupo,
    // raio/força e as ações do grupo. Shift inverte a ferramenta (subir→descer, void→restaurar…).
    (function initStudioTools() {
      const S = window.__STUDIO__;
      const opts = document.getElementById('toolOpts');
      if (!S || !opts || typeof document.querySelectorAll !== 'function') return;

      const GROUPS = {
        relief: { name: 'Relevo', key: '1', hint: 'Shift: rebaixar', variants: [
          { tool: 'raise', label: 'Elevar', shift: 'lower' }, { tool: 'flatten', label: 'Aplainar' }, { tool: 'smooth', label: 'Suavizar' }] },
        cave: { name: 'Caverna', key: '2', hint: 'Shift: fechar', variants: [{ tool: 'cave_carve', label: 'Escavar', shift: 'cave_fill' }] },
        paint: { name: 'Pintar', key: '3', variants: [
          { tool: 'mat_grass', label: 'Grama', swatch: '#5FB84A' }, { tool: 'mat_sand', label: 'Areia', swatch: '#F3DDA9' },
          { tool: 'mat_peak', label: 'Neve', swatch: '#F1F5F9' }, { tool: 'mat_path', label: 'Caminho', swatch: '#DFB684' }] },
        water: { name: 'Água', key: '4', variants: [
          { tool: 'mat_water', label: 'Funda', swatch: '#38BDF8' }, { tool: 'mat_shallow', label: 'Rasa', swatch: '#67E8F9' },
          { tool: 'spring', label: 'Nascente', noBrush: true }] },
        void: { name: 'Void', key: '5', hint: 'Shift: restaurar o chão', variants: [{ tool: 'void_paint', label: 'Apagar chão', shift: 'void_restore' }] },
        wind: { name: 'Vento', key: '6', hint: 'Shift: limpar vetores', variants: [
          { tool: 'wind', label: 'Vento', shift: 'vec_erase' }, { tool: 'flow', label: 'Correnteza', shift: 'vec_erase' }] },
        lock: { name: 'Travar', key: '7', hint: 'Shift: destravar', variants: [
          { tool: 'pin', label: 'Pincel', shift: 'unpin' }, { tool: 'select_box', label: 'Seleção', noBrush: true }] },
        erase: { name: 'Borracha', key: '8', hint: 'Zera relevo, props e trava', variants: [{ tool: 'eraser', label: 'Borracha' }] }
      };
      const lastVariant = {};
      let group = 'relief';
      let variant = GROUPS.relief.variants[0];
      let shiftDown = false;

      const $ = (id) => document.getElementById(id);
      const rail = [...document.querySelectorAll('.rail-btn')];

      // ferramenta efetiva = variante escolhida, ou o inverso dela com Shift
      function applyActive() {
        if (!variant) return;
        S.activeTool = shiftDown && variant.shift ? variant.shift : variant.tool;
      }

      function render() {
        const g = GROUPS[group];
        rail.forEach((b) => b.classList.toggle('active', b.dataset.group === group));
        $('toolName').textContent = g ? g.name : 'Objeto';
        const seg = $('toolVariants');
        seg.innerHTML = '';
        if (g && g.variants.length > 1) {
          for (const v of g.variants) {
            const b = document.createElement('button');
            b.className = 'seg-btn' + (v === variant ? ' active' : '');
            if (v.swatch) { const sw = document.createElement('span'); sw.className = 'swatch'; sw.style.background = v.swatch; b.appendChild(sw); }
            b.appendChild(document.createTextNode(v.label));
            b.addEventListener('click', () => { variant = v; lastVariant[group] = v; applyActive(); render(); });
            seg.appendChild(b);
          }
        }
        const brush = !!g && !(variant && variant.noBrush);
        opts.querySelectorAll('[data-opt]').forEach((el) => { el.hidden = !brush; });
        opts.querySelectorAll('[data-grp]').forEach((el) => { el.hidden = el.dataset.grp !== group; });
        $('toolHint').textContent = g ? (g.hint || '') : 'Clique no mapa para colocar';
      }

      function selectGroup(id) {
        const g = GROUPS[id];
        if (!g) return;
        group = id;
        variant = lastVariant[id] || g.variants[0];
        document.querySelectorAll('.sidebar .tool-btn').forEach((b) => b.classList.remove('active'));
        applyActive();
        render();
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

      // Shift inverte enquanto estiver pressionado (também no clique, via e.shiftKey)
      const setShift = (v) => { if (v !== shiftDown) { shiftDown = v; if (group) applyActive(); } };
      window.addEventListener('keydown', (e) => {
        if (e.key === 'Shift') setShift(true);
        const tag = (e.target && e.target.tagName) || '';
        if (!window.__STUDIO_EDIT_MODE__ || /INPUT|TEXTAREA|SELECT/.test(tag) || e.ctrlKey || e.metaKey || e.altKey) return;
        if (document.body.classList.contains('in-modeler')) return;
        const id = Object.keys(GROUPS).find((k) => GROUPS[k].key === e.key);
        if (id) { selectGroup(id); e.preventDefault(); }
      });
      window.addEventListener('keyup', (e) => { if (e.key === 'Shift') setShift(false); });
      window.addEventListener('blur', () => setShift(false));
      const cv = $('viewport');
      if (cv) cv.addEventListener('pointerdown', (e) => setShift(!!e.shiftKey), true);

      // barra direita: abas Objetos / Mundo e ocultar
      document.querySelectorAll('.rtab').forEach((t) => t.addEventListener('click', () => {
        document.querySelectorAll('.rtab').forEach((o) => o.classList.toggle('active', o === t));
        document.querySelectorAll('.rpanel').forEach((p) => { p.hidden = p.dataset.rpanel !== t.dataset.rtab; });
      }));
      const btnRight = $('btnToggleRight');
      if (btnRight) btnRight.addEventListener('click', () => {
        document.body.classList.toggle('right-collapsed');
        window.dispatchEvent(new Event('resize'));
      });

      S.tools = { selectGroup, get group() { return group; } };
      selectGroup('relief');
    })();
