    // =========================================================================
    // 3DISH STUDIO — HOME (login + projetos)
    // Tudo acontece dentro de um PROJETO (mundo + biblioteca de assets).
    // A Home só lista/cria/abre projetos; o editor só abre com um projeto aberto.
    // Depende de S.cloud (03-studio-ui-io.js). Fluxos que trocam o tamanho do grid
    // recarregam com ?grid=N + ?open=slotX | ?new=1&base=&seed=&name=&slot= | ?import=1&slot=
    // =========================================================================
    (function initStudioHome() {
      const S = window.__STUDIO__;
      const root = document.getElementById('homeView');
      if (!root || !S || !S.cloud || window.__STUDIO_BOOT__) return;
      const cloud = S.cloud;

      const SIZES = [
        { v: 128, t: 'Micro', d: 'Diorama de mesa' },
        { v: 256, t: 'Diorama', d: 'Uma cena pequena' },
        { v: 512, t: 'Médio', d: 'Ilha ou fase' },
        { v: 1080, t: 'Grande', d: 'Mundo aberto' }
      ];
      const GOOGLE_G = '<svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
      const IMPORT_KEY = '3dish_import_pending';

      let busy = '';            // mensagem de operação em andamento
      let loginMsg = '';
      let view = 'projects';    // 'projects' | 'new'
      let newSlot = null;
      const params = new URLSearchParams(window.location.search);
      let pending = null;       // ação vinda da URL depois de um reload de grid
      if (params.get('open')) pending = { kind: 'open', slot: params.get('open') };
      else if (params.get('new')) {
        pending = {
          kind: 'new', base: params.get('base') || 'island', seed: parseInt(params.get('seed'), 10) || 1337,
          name: params.get('name') || '', slot: params.get('slot') || ''
        };
      } else if (params.get('import')) {
        pending = { kind: 'import', slot: params.get('slot') || '', name: params.get('name') || '' };
      }
      if (!pending && S.isResizeBoot) pending = { kind: 'resize' };
      if (pending) busy = pending.kind === 'open' ? 'Abrindo projeto…' : pending.kind === 'resize' ? 'Redimensionando mundo…' : 'Criando projeto…';

      const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
      function ago(ts) {
        const m = Math.round((Date.now() - ts) / 60000);
        if (m < 1) return 'agora';
        if (m < 60) return `há ${m} min`;
        const h = Math.round(m / 60);
        if (h < 24) return `há ${h} h`;
        const d = Math.round(h / 24);
        return d === 1 ? 'ontem' : d < 30 ? `há ${d} dias` : new Date(ts).toLocaleDateString();
      }
      function authError(err) {
        const code = (err && err.code) || '';
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return '';
        if (code === 'auth/popup-blocked') return 'O navegador bloqueou o popup de login. Libere popups para este site e tente de novo.';
        if (code === 'auth/unauthorized-domain') return `Este endereço (${window.location.hostname}) não está autorizado no Firebase Auth.`;
        if (code === 'auth/network-request-failed') return 'Sem conexão com a internet.';
        return (err && err.message) || 'Não foi possível entrar.';
      }
      function cleanUrl() {
        const url = new URL(window.location.href);
        ['open', 'new', 'base', 'seed', 'name', 'slot', 'import', 'resize'].forEach(k => url.searchParams.delete(k));
        history.replaceState(null, '', url.toString());
      }
      function reloadWith(grid, extra) {
        const url = new URL(window.location.href);
        url.searchParams.set('grid', String(grid));
        Object.entries(extra).forEach(([k, v]) => { if (v) url.searchParams.set(k, String(v)); });
        window.location.href = url.toString();
      }

      function show() { root.hidden = false; document.body.classList.add('home-open'); render(); }
      function hide() { root.hidden = true; document.body.classList.remove('home-open'); window.dispatchEvent(new Event('resize')); }
      const online = () => cloud.status === 'signed-in';
      const canEnter = () => online() || cloud.status === 'unavailable';
      const firstEmptySlot = () => cloud.SLOT_IDS.find(s => !cloud.slots[s]) || null;

      // Projeto aberto no editor (nome + slot). Sem projeto, o editor não abre.
      function setProject(name, slot) {
        cloud.project = { name: name || 'Sem título', slot: slot || null };
        cloud.currentSlot = slot || null;
        cloud.emit();
      }

      // ---------- Ações ----------
      function regenInPlace(base, seed) {
        const seedEl = document.getElementById('seedInput');
        if (seedEl) seedEl.value = seed;
        if (S.baseKindSel) S.baseKindSel.value = base;
        if (base === 'flat') { document.getElementById('btnNewFlat').click(); return; } // já empilha undo
        S.pushUndoSnapshot();
        S.regenWorld(seed, false, base);
      }

      async function saveNewProject(name, slot) {
        setProject(name, null);
        if (!slot || !online()) return;
        busy = 'Salvando na nuvem…'; render();
        try { await cloud.save(slot, name); } catch (err) { alert('Projeto criado, mas não foi salvo na nuvem: ' + err.message); }
      }

      async function createProject({ name, size, base, seed, slot }) {
        if (base === 'infinite') size = 64 * 9; // janela de 9×9 chunks em volta do foco
        if (size !== mw) { reloadWith(size, { new: 1, base, seed, name, slot }); return; }
        busy = 'Criando projeto…'; render();
        await new Promise(r => setTimeout(r, 30)); // deixa a UI pintar antes do trabalho pesado
        if (window.StudioModeler && window.StudioModeler.clearAssets) window.StudioModeler.clearAssets(); // projeto novo = biblioteca vazia
        if (S.genParams) { S.genParams.relief = 1; S.genParams.sea = 6; if (S.syncGenUi) S.syncGenUi(); }
        if (S.groups) S.groups.reset();
        if (S.scatter) { S.scatter.reset(); S.scatter.loadVeg(null); }
        if (S.cover) S.cover.reset();
        if (S.gameDef) S.gameDef.reset();
        if (S.maps) S.maps.reset();
        if (S.flora) S.flora.reset(); // e flora padrão (não herda as árvores clássicas de um projeto antigo)
        regenInPlace(base, seed);
        await saveNewProject(name, slot);
        busy = ''; view = 'projects';
        hide();
        // tamanho, base e seed se ajustam dentro do editor (🌱 Gerar)
        setTimeout(() => {
          if (!document.body.classList.contains('in-modeler')) document.querySelector('[data-menu="genMenu"]')?.click();
        }, 200);
      }

      // arquivo de jogo (.3dish.json, mundo inteiro) ou .json antigo; tamanho diferente recarrega no grid dele
      async function importProject(text, name, slot) {
        let data;
        try { data = JSON.parse(text); } catch (err) { alert('Arquivo .json inválido.'); return; }
        const gw = S.game ? S.game.gridOf(data) : (data.gridW || mw);
        if (gw !== mw) {
          try { await S.io.transferPut(text, 'import'); } catch (_) { sessionStorage.setItem(IMPORT_KEY, text); }
          reloadWith(gw, { import: 1, slot, name });
          return;
        }
        busy = 'Importando projeto…'; render();
        await new Promise(r => setTimeout(r, 30));
        try {
          if (S.game) await S.game.loadAny(data); else cloud.loadProject(data);
        } catch (err) {
          busy = ''; render();
          alert('Erro ao importar: ' + err.message);
          return;
        }
        await saveNewProject(name, slot);
        busy = ''; view = 'projects';
        hide();
      }

      async function openSlot(slot) {
        if (cloud.project && cloud.project.slot === slot) { hide(); return; } // já está aberto
        busy = 'Abrindo projeto…'; render();
        await new Promise(r => setTimeout(r, 30));
        try {
          if ((await cloud.open(slot)) === false) return; // recarregando com outro grid
          setProject(cloud.slots[slot].name, slot);
          busy = '';
          hide();
        } catch (err) {
          busy = '';
          alert('Não foi possível abrir: ' + err.message);
          render();
        }
      }

      function runPending() {
        if (!pending || !canEnter()) return;
        if (online() && !cloud.slotsLoaded) return;
        const p = pending; pending = null;
        cleanUrl();
        const slot = cloud.SLOT_IDS.includes(p.slot) ? p.slot : '';
        if (p.kind === 'resize') {
          S.finishResize().then((res) => {
            busy = '';
            if (!res) { render(); return; } // nada a transferir (ex.: F5): fica na Home
            setProject(res.project ? res.project.name : 'Sem título', res.project ? res.project.slot : null);
            hide();
          }).catch((err) => { busy = ''; render(); alert('Erro ao redimensionar: ' + err.message); });
        } else if (p.kind === 'open') openSlot(p.slot);
        else if (p.kind === 'new') createProject({ name: p.name, size: mw, base: p.base, seed: p.seed, slot });
        else if (p.kind === 'import') {
          const legacy = sessionStorage.getItem(IMPORT_KEY);
          sessionStorage.removeItem(IMPORT_KEY);
          (S.game ? S.game.takeImport().catch(() => null) : Promise.resolve(null)).then((text) => {
            text = text || legacy;
            if (text) importProject(text, p.name, slot); else { busy = ''; render(); }
          });
        }
      }

      // ---------- Render ----------
      function userChip() {
        const u = cloud.user;
        if (!u) return '';
        const photo = u.photoURL ? `<img src="${esc(u.photoURL)}" alt="" referrerpolicy="no-referrer">` : `<span class="home-avatar-fallback">${esc((u.displayName || u.email || '?')[0].toUpperCase())}</span>`;
        return `<div class="home-user">${photo}<div><b>${esc(u.displayName || 'Conectado')}</b><small>${esc(u.email || '')}</small></div><button class="home-link" data-act="logout">Sair</button></div>`;
      }

      function loginView() {
        const loading = cloud.status === 'loading';
        return `<div class="home-login">
          <div class="home-logo">🍽️</div>
          <h1>3Dish Studio</h1>
          <p class="home-tag">Crie mundos e personagens em pixel art 3D, direto no navegador.</p>
          <ul class="home-feats">
            <li>🌍 Esculpa terrenos, rios e cavernas</li>
            <li>🧱 Modele assets voxel camada por camada</li>
            <li>🚀 Publique seu mundo como um jogo .html</li>
          </ul>
          <button class="home-google" data-act="login" ${loading ? 'disabled' : ''}>${loading ? '<span class="home-spin"></span> Carregando…' : GOOGLE_G + ' Entrar com Google'}</button>
          <div class="home-err">${esc(loginMsg)}</div>
          <small class="home-fine">Seus projetos ficam salvos na sua conta (até 3).</small>
        </div>`;
      }

      function slotCard(slotId, idx) {
        const d = cloud.slots[slotId];
        if (!d) {
          return `<button class="home-card home-card-empty" data-act="new" data-slot="${slotId}">
            <span class="home-plus">+</span><b>Novo projeto</b><small>Slot ${idx + 1} livre</small></button>`;
        }
        const isOpen = cloud.project && cloud.project.slot === slotId;
        const size = SIZES.find(s => s.v === d.gridW);
        const thumb = d.thumb ? `<img src="${esc(d.thumb)}" alt="">` : '<div class="home-thumb-ph">🌍</div>';
        return `<div class="home-card${isOpen ? ' current' : ''}">
          <button class="home-thumb" data-act="open" data-slot="${slotId}" title="Abrir">${thumb}${isOpen ? '<span class="home-open-tag">Aberto</span>' : ''}</button>
          <div class="home-card-body">
            <b title="${esc(d.name)}">${esc(d.name)}</b>
            <small>${d.gridW}×${d.gridW}${size ? ' · ' + size.t : ''} · seed ${d.seed}</small>
            <small>Editado ${ago(d.updatedAt || Date.now())}</small>
          </div>
          <div class="home-card-actions">
            <button class="btn accent" data-act="open" data-slot="${slotId}">${isOpen ? 'Continuar' : 'Abrir'}</button>
            <button class="btn" data-act="delete" data-slot="${slotId}" title="Apagar projeto">🗑️</button>
          </div>
        </div>`;
      }

      function projectsView() {
        if (!online()) {
          const local = cloud.project
            ? `<div class="home-card current"><div class="home-thumb"><div class="home-thumb-ph">🌍</div><span class="home-open-tag">Aberto</span></div>
                <div class="home-card-body"><b>${esc(cloud.project.name)}</b><small>Projeto local (não salvo na nuvem)</small></div>
                <div class="home-card-actions"><button class="btn accent" data-act="resume">Continuar</button></div></div>`
            : '';
          return `<section><h2>Meus projetos</h2>
            <div class="home-banner">☁️ Nuvem indisponível — modo offline. O projeto fica só neste navegador: use Arquivo → Exportar .json para guardar.</div>
            <div class="home-grid" style="margin-top:14px;">${local}
              <button class="home-card home-card-empty" data-act="new"><span class="home-plus">+</span><b>Novo projeto local</b><small>Offline</small></button>
            </div></section>`;
        }
        const full = cloud.slotsLoaded && !firstEmptySlot();
        return `<section>
            <h2>Meus projetos</h2>
            <div class="home-grid">${cloud.slotsLoaded ? cloud.SLOT_IDS.map(slotCard).join('') : '<div class="home-loading"><span class="home-spin"></span> Carregando projetos…</div>'}</div>
            ${full ? '<p class="home-fine" style="margin-top:10px;">Os 3 slots estão ocupados — apague um projeto para criar outro.</p>' : ''}
          </section>`;
      }

      function newProjectView() {
        const slot = newSlot || firstEmptySlot();
        const slotOpts = online()
          ? cloud.SLOT_IDS.map((s, i) => {
            const d = cloud.slots[s];
            return `<option value="${s}" ${s === slot ? 'selected' : ''}>Slot ${i + 1} — ${d ? 'substituir "' + esc(d.name) + '"' : 'livre'}</option>`;
          }).join('')
          : '<option value="">Local (offline)</option>';
        return `<section class="home-new">
          <button class="home-link" data-act="back">← Voltar</button>
          <h2>Novo projeto</h2>
          <div class="home-row">
            <label class="home-field"><span>Nome do projeto</span><input id="hnName" maxlength="80" placeholder="Meu projeto" value="Projeto ${new Date().toLocaleDateString()}"></label>
            <label class="home-field"><span>Salvar em</span><select id="hnSlot" ${online() ? '' : 'disabled'}>${slotOpts}</select></label>
          </div>
          <div class="home-kind" role="radiogroup" aria-label="Tipo de mundo">
            <label class="home-kind-opt"><input type="radio" name="hnKind" value="map" checked><b>Mapa</b><small>Tamanho fixo (128 a 2048), bordas e ilha. Bom para cenas e fases.</small></label>
            <label class="home-kind-opt"><input type="radio" name="hnKind" value="infinite"><b>Mundo infinito</b><small>Sem borda: continentes e oceanos gerados conforme você anda. Só o que você editar é salvo.</small></label>
          </div>
          <button class="home-primary" data-act="create">Criar projeto</button>
          <div class="home-or"><span>ou</span></div>
          <button class="home-secondary" data-act="import">📂 Criar a partir de um jogo exportado (.json)</button>
          <small class="home-fine">O Mapa começa com uma ilha 256×256 — tamanho, base e seed você ajusta dentro do editor, em Gerar.</small>
          <input id="hnFile" type="file" accept=".json" hidden>
        </section>`;
      }

      function render() {
        if (root.hidden) return;
        const signedOut = cloud.status === 'signed-out';
        const isLoading = cloud.status === 'loading';
        let body;
        if (signedOut) body = loginView();
        else if (busy) body = `<div class="home-busy"><span class="home-spin big"></span><b>${esc(busy)}</b></div>`;
        else if (isLoading) body = `<div class="home-busy"><span class="home-spin big"></span><b>Carregando sessão…</b></div>`;
        else body = view === 'new' ? newProjectView() : projectsView();
        root.innerHTML = `<div class="home-shell${signedOut || isLoading ? ' is-login' : ''}">
          <header class="home-top"><div class="home-brand">🍽️ 3Dish Studio</div>${userChip()}</header>
          <main class="home-main">${body}</main>
        </div>`;
      }

      // ---------- Eventos ----------
      root.addEventListener('click', async (e) => {
        const segBtn = e.target.closest('.home-seg button');
        if (segBtn) {
          segBtn.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === segBtn));
          return;
        }
        const el = e.target.closest('[data-act]');
        if (!el || el.disabled) return;
        const act = el.dataset.act;
        const slot = el.dataset.slot;
        const formSlot = () => {
          const sel = root.querySelector('#hnSlot');
          const chosen = sel ? sel.value : '';
          if (chosen && cloud.slots[chosen] && !confirm(`Substituir "${cloud.slots[chosen].name}"? Isso não pode ser desfeito.`)) return null;
          return chosen;
        };
        if (act === 'login') {
          loginMsg = ''; el.disabled = true;
          try { await cloud.signIn(); } catch (err) { loginMsg = authError(err); render(); }
        } else if (act === 'logout') {
          await cloud.signOut();
        } else if (act === 'open') {
          openSlot(slot);
        } else if (act === 'resume') {
          hide();
        } else if (act === 'delete') {
          const d = cloud.slots[slot];
          if (d && confirm(`Apagar "${d.name}"? Isso não pode ser desfeito.`)) {
            try {
              await cloud.remove(slot);
              if (cloud.project && cloud.project.slot === slot) cloud.project = null;
              render();
            } catch (err) { alert(err.message); }
          }
        } else if (act === 'new') {
          newSlot = slot || null;
          view = 'new'; render();
          root.querySelector('#hnName')?.select();
        } else if (act === 'back') {
          view = 'projects'; render();
        } else if (act === 'create') {
          const chosen = formSlot();
          if (chosen === null) return;
          const kind = root.querySelector('input[name="hnKind"]:checked');
          createProject({
            name: root.querySelector('#hnName').value.trim(),
            size: 256,
            base: kind && kind.value === 'infinite' ? 'infinite' : 'island',
            seed: 1000 + Math.floor(Math.random() * 90000),
            slot: chosen
          });
        } else if (act === 'import') {
          root.querySelector('#hnFile').click();
        }
      });
      root.addEventListener('change', (e) => {
        if (e.target.id !== 'hnFile' || !e.target.files[0]) return;
        const chosen = (() => {
          const sel = root.querySelector('#hnSlot');
          const c = sel ? sel.value : '';
          if (c && cloud.slots[c] && !confirm(`Substituir "${cloud.slots[c].name}"?`)) return null;
          return c;
        })();
        if (chosen === null) return;
        const file = e.target.files[0];
        const name = root.querySelector('#hnName').value.trim() || file.name.replace(/\.json$/i, '');
        const reader = new FileReader();
        reader.onload = () => importProject(String(reader.result), name, chosen);
        reader.readAsText(file);
      });

      S.home = { show: () => { view = 'projects'; show(); }, hide };
      document.getElementById('btnHome')?.addEventListener('click', () => S.home.show());

      show();
      cloud.onChange(() => {
        if (cloud.status === 'signed-out' && root.hidden) { cloud.project = null; show(); }
        render();
        runPending();
      });
    })();
