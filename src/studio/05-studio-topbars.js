    // =========================================================================
    // 3DISH STUDIO — BARRAS (global + contextual Mundo/Assets)
    // Barra 1: início, projeto, abas, salvar, arquivo, conta.
    // Barra 2 Mundo: desfazer/refazer, Gerar ▾, ▶️ Testar. Barra 2 Assets: biblioteca.
    // Abas com endereço próprio: #mundo / #assets.
    // =========================================================================
    (function initStudioTopbars() {
      const S = window.__STUDIO__;
      if (!S || !S.cloud || !document.querySelector('.topbar-main') || window.__STUDIO_BOOT__) return;
      const cloud = S.cloud;
      const $ = (id) => document.getElementById(id);
      const KIND_ICONS = { decor: '🌸', solid: '🪨', destructible: '💥', pickable: '✋', foliage: '🌿', fire: '🔥', avatar: '🧍' };

      // ---------- Menus suspensos ----------
      function closeMenus(except) {
        document.querySelectorAll('.menu-pop').forEach(m => { if (m !== except) m.hidden = true; });
      }
      document.addEventListener('click', (e) => {
        const trigger = e.target.closest('[data-menu]');
        if (trigger) {
          const pop = $(trigger.dataset.menu);
          closeMenus(pop);
          pop.hidden = !pop.hidden;
          if (!pop.hidden && pop.id === 'libMenu') renderLibrary();
          if (!pop.hidden && pop.id === 'dressMenu') renderDress();
          return;
        }
        if (e.target.closest('.menu-pop') && !e.target.closest('.menu-item')) return; // inputs do Gerar ▾
        closeMenus(null);
      });
      window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenus(null); });
      document.querySelectorAll('[data-go-home]').forEach(b => b.addEventListener('click', () => S.home && S.home.show()));

      // ---------- Projeto + salvar ----------
      const btnSave = $('btnSaveCloud');
      function renderProject() {
        const p = cloud.project;
        const online = cloud.status === 'signed-in';
        $('projName').textContent = p ? p.name : 'Sem projeto';
        let status = 'local (offline)';
        if (online) {
          const d = p && p.slot ? cloud.slots[p.slot] : null;
          status = d ? `☁️ Slot ${cloud.SLOT_IDS.indexOf(p.slot) + 1} · salvo ${new Date(d.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'não salvo';
        }
        $('projCloud').textContent = status;
        btnSave.disabled = !online;
        btnSave.title = online ? 'Salvar na nuvem (Ctrl+S)' : 'Nuvem indisponível — use Arquivo → Exportar .json';
      }
      async function saveProject() {
        if (cloud.status !== 'signed-in') return;
        const p = cloud.project;
        if (!p || !p.slot) { $('btnCloudProjects').click(); return; } // escolher um slot
        const lbl = btnSave.querySelector('.lbl') || btnSave;
        const label = lbl.textContent;
        btnSave.disabled = true; lbl.textContent = 'Salvando…';
        try {
          await cloud.save(p.slot, p.name);
          lbl.textContent = 'Salvo';
        } catch (err) {
          lbl.textContent = label;
          alert('Erro ao salvar: ' + err.message);
        } finally {
          setTimeout(() => { lbl.textContent = label; renderProject(); }, 1400);
        }
      }
      btnSave.addEventListener('click', saveProject);
      $('projTitle').addEventListener('click', async () => {
        const p = cloud.project;
        if (!p) return;
        const name = (prompt('Nome do projeto:', p.name) || '').trim().slice(0, 80);
        if (!name || name === p.name) return;
        p.name = name;
        renderProject();
        if (p.slot && cloud.status === 'signed-in') saveProject();
      });
      $('btnCloudProjects').textContent = 'Salvar em outro slot…';

      // ---------- Mundo: ▶️ Testar / ⏹ Parar ----------
      const btnPlay = $('btnPlay');
      function syncPlay() {
        const testing = window.__STUDIO_EDIT_MODE__ === false;
        btnPlay.innerHTML = window.studioIcon(testing ? 'stop' : 'play') + `<span class="lbl">${testing ? 'Parar' : 'Testar'}</span>`;
        btnPlay.classList.toggle('playing', testing);
        document.body.classList.toggle('is-testing', testing);
      }
      btnPlay.addEventListener('click', () => {
        (window.__STUDIO_EDIT_MODE__ === false ? $('btnModeEdit') : $('btnModeTest')).click();
      });
      $('btnModeEdit').addEventListener('click', syncPlay);
      $('btnModeTest').addEventListener('click', syncPlay);

      window.addEventListener('keydown', (e) => {
        const t = e.target || {};
        if (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable) return;
        if (document.body.classList.contains('home-open')) return;
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveProject(); return; }
        if (e.key.toLowerCase() === 'p' && !e.ctrlKey && !e.metaKey && !document.body.classList.contains('in-modeler')) btnPlay.click();
      });

      // ---------- Assets: biblioteca ----------
      const M = () => window.StudioModeler;
      const lib = () => cloud.library;
      function libRow(a, actions) {
        const row = document.createElement('div');
        row.className = 'lib-row';
        const kind = a.kind || a.category || 'decor';
        const open = document.createElement('button');
        open.className = 'menu-item';
        open.textContent = `${KIND_ICONS[kind] || '🧱'} ${a.name}`;
        const meta = document.createElement('small');
        meta.textContent = `${a.size}³`;
        open.appendChild(meta);
        row.appendChild(open);
        actions.forEach(([icon, title, fn, isOpen]) => {
          const b = isOpen ? open : document.createElement('button');
          if (!isOpen) { b.className = 'lib-act'; b.textContent = icon; b.title = title; row.appendChild(b); }
          else b.title = title;
          b.addEventListener('click', async (ev) => {
            if (!isOpen) ev.stopPropagation();
            try { await fn(); } catch (err) { alert(err.message); }
          });
        });
        return row;
      }
      async function renderLibrary() {
        const pop = $('libMenu');
        const project = M() ? M().exportAssets() : [];
        pop.innerHTML = '';
        const head = (t) => { const h = document.createElement('div'); h.className = 'lib-head'; h.textContent = t; pop.appendChild(h); };
        head('Neste projeto');
        if (!project.length) {
          pop.insertAdjacentHTML('beforeend', '<div class="lib-empty">Nenhum asset ainda. Desenhe ou gere um modelo e clique em ➕ Salvar na Biblioteca (painel à esquerda).</div>');
        }
        project.forEach((a) => pop.appendChild(libRow(a, [
          ['', 'Abrir no editor', () => M().loadModelIntoEditor({ ...a, palette: a.pal }), true],
          ['⭐', 'Guardar na minha biblioteca (todos os projetos)', async () => { await lib().put(a); renderLibrary(); }]
        ])));
        head(`Minha biblioteca · ${lib().where()}`);
        const loading = document.createElement('div');
        loading.className = 'lib-empty';
        loading.textContent = 'Carregando…';
        pop.appendChild(loading);
        let global = [];
        try { global = await lib().list(); } catch (err) { loading.textContent = 'Erro: ' + err.message; return; }
        loading.remove();
        if (!global.length) {
          pop.insertAdjacentHTML('beforeend', '<div class="lib-empty">Vazia. Use ⭐ num asset do projeto para guardá-lo aqui e reaproveitar em qualquer projeto.</div>');
        }
        const inProject = new Set(project.map((a) => a.key));
        global.forEach((a) => pop.appendChild(libRow(a, [
          ['', inProject.has(a.key) ? 'Já está neste projeto — abrir no editor' : 'Trazer para este projeto e abrir no editor', () => {
            if (!inProject.has(a.key)) M().importAssets([a]);
            M().loadModelIntoEditor({ ...a, palette: a.pal });
          }, true],
          ['🗑️', 'Remover da minha biblioteca', async () => {
            if (!confirm(`Remover "${a.name}" da sua biblioteca? (os projetos que já usam continuam com ele)`)) return;
            await lib().remove(a.key);
            renderLibrary();
          }]
        ])));
      }
      // ---------- Assets: vestir personagem com peças soltas ----------
      const SLOT_LABEL = { outfit_only: '👕 Roupa', headgear_only: '🎩 Cabeça', back_only: '🧥 Costas', rhand_only: '🗡️ Mão direita', lhand_only: '🛡️ Mão esquerda' };
      function renderDress() {
        const pop = $('dressMenu');
        const all = M() ? M().exportAssets() : [];
        const bases = all.filter((a) => M().isCharBase(a));
        const equips = all.filter((a) => M().isCharEquip(a));
        if (!bases.length) {
          pop.innerHTML = '<div class="lib-empty">Nenhum personagem base ainda.<br>Gere um personagem (Completo ou Só corpo) e salve na biblioteca sem editar à mão.<br><br>Peças soltas: gere em modo "Só cabeça / roupa / costas / mão" e salve também.</div>';
          return;
        }
        const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
        pop.innerHTML = `<label class="dress-row"><small>Personagem base</small><select id="dressBase" class="seed-input">${bases.map((a) => `<option value="${esc(a.key)}">${esc(a.name)}</option>`).join('')}</select></label>
          <small class="dress-head">Peças soltas</small>
          ${equips.length ? equips.map((a) => `<label class="dress-item"><input type="checkbox" value="${esc(a.key)}"><span>${esc(a.name)}</span><small>${SLOT_LABEL[a.gen.opts.partMode] || ''}</small></label>`).join('') : '<div class="lib-empty">Nenhuma peça solta salva ainda.</div>'}
          <hr><button class="menu-item" id="btnDressApply">🧥 Vestir no editor</button>`;
        $('btnDressApply').addEventListener('click', () => {
          const keys = [...pop.querySelectorAll('.dress-item input:checked')].map((i) => i.value);
          try { M().dressCharacter($('dressBase').value, keys); } catch (err) { alert(err.message); }
        });
      }

      $('btnLibUse').addEventListener('click', () => {
        $('mBtnSave').click();
        const key = M() && M().currentKey();
        $('btnTabWorld').click();
        const tool = key && document.querySelector(`#customAssetGrid [data-tool="prop_${key}"]`);
        if (tool) tool.click();
      });

      // ---------- Abas: Mapa | Construção | Jogo | Assets (endereço próprio: #mapa #construcao #jogo #assets) ----------
      // As três primeiras são o mesmo mundo com ferramentas diferentes; Assets é o modelador.
      const WS = {
        map: { tab: 'btnTabWorld', hash: '#mapa', panel: 'world', groups: ['relief', 'cave', 'paint', 'water', 'biome', 'path', 'void', 'wind', 'lock', 'erase'] },
        build: { tab: 'btnTabBuild', hash: '#construcao', panel: 'objects', groups: ['veg', 'scatter'] },
        game: { tab: 'btnTabGame', hash: '#jogo', panel: 'game', groups: [] }
      };
      const TABS = ['btnTabWorld', 'btnTabBuild', 'btnTabGame', 'btnTabModeler'];
      let ws = 'map';
      let routing = false;
      const wsOfGroup = (g) => Object.keys(WS).find((k) => WS[k].groups.includes(g)) || null;
      function markTab(id) { TABS.forEach((t) => { const el = $(t); if (el) el.className = 'mode-btn' + (t === id ? ' active-edit' : ''); }); }
      function setWs(next, { keepTool = false } = {}) {
        const def = WS[next];
        if (!def) return;
        if (document.body.classList.contains('in-modeler')) { routing = true; $('btnTabWorld').click(); routing = false; }
        ws = next;
        document.body.dataset.ws = next;
        markTab(def.tab);
        document.querySelectorAll('.tool-rail .rail-btn').forEach((b) => { b.hidden = !def.groups.includes(b.dataset.group); });
        document.querySelectorAll('.rtab').forEach((t) => t.classList.toggle('active', t.dataset.rtab === def.panel));
        document.querySelectorAll('.rpanel').forEach((p) => { p.hidden = p.dataset.rpanel !== def.panel; });
        // ferramenta ativa tem que pertencer à aba (objeto do painel = Construção)
        const g = S.tools ? S.tools.group : null;
        const toolOk = !!S.activeTool && (g ? def.groups.includes(g) : (next === 'build' && /^prop_/.test(S.activeTool || '')));
        if (!keepTool && !toolOk) {
          if (def.groups.length && S.tools) S.tools.selectGroup(def.groups[0]);
          else S.activeTool = null;
        }
        const pill = $('helpPill');
        if (pill && window.__STUDIO_EDIT_MODE__ !== false) {
          pill.textContent = next === 'game' ? 'Jogo: personagem, itens, receitas e scripts no painel à direita • P ou Testar para jogar'
            : 'Arraste: pincel • Shift: inverte • 1–9: ferramentas • Scroll: Zoom • [ ] raio • Dir.: orbita • WASD câmera • Q/E gira';
        }
        if (location.hash !== def.hash) history.replaceState(null, '', def.hash);
        closeMenus(null);
        window.dispatchEvent(new Event('resize'));
      }
      $('btnTabWorld').addEventListener('click', () => { if (!routing) setWs('map'); });
      $('btnTabBuild').addEventListener('click', () => setWs('build'));
      $('btnTabGame').addEventListener('click', () => setWs('game'));
      $('btnTabModeler').addEventListener('click', () => {
        if (window.__STUDIO_EDIT_MODE__ === false) $('btnModeEdit').click(); // sai do teste ao trocar de área
        markTab('btnTabModeler');
        history.replaceState(null, '', '#assets');
        closeMenus(null);
      });
      // abas internas do painel direito (escondidas) e objetos do painel levam à aba certa
      document.querySelectorAll('.rtab').forEach((t) => t.addEventListener('click', () => {
        const k = Object.keys(WS).find((w) => WS[w].panel === t.dataset.rtab);
        if (k && k !== ws) setWs(k, { keepTool: true });
      }));
      document.querySelector('.sidebar-right')?.addEventListener('click', (e) => {
        const btn = e.target.closest('.tool-btn');
        if (btn && /^prop_/.test(btn.dataset.tool || '') && ws !== 'build') setWs('build', { keepTool: true });
      });
      S.ws = {
        set: setWs,
        get current() { return document.body.classList.contains('in-modeler') ? 'assets' : ws; },
        // atalho de teclado de um grupo de outra aba: troca de aba antes de selecionar
        ensureGroup(g) { const k = wsOfGroup(g); if (k && k !== ws) setWs(k, { keepTool: true }); }
      };
      const fromHash = (h) => {
        if (h === '#assets') return $('btnTabModeler').click();
        const k = Object.keys(WS).find((w) => WS[w].hash === h) || (h === '#construcao' ? 'build' : 'map');
        setWs(k);
      };
      window.addEventListener('hashchange', () => fromHash(location.hash));
      fromHash(location.hash === '#mundo' ? '#mapa' : location.hash);

      cloud.onChange(renderProject);
      syncPlay();
    })();
