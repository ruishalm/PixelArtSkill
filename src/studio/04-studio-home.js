    // =========================================================================
    // 3DISH STUDIO — HOME (login, projetos na nuvem, novo mundo, novo asset, importar)
    // Depende de S.cloud (03-studio-ui-io.js). Fluxos que trocam o tamanho do grid
    // recarregam a página com ?grid=N + ?open=slotX ou ?new=1&base=&seed=&name=&slot=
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
      const BASES = [
        { v: 'island', t: '🏝️ Ilha', d: 'Ilha procedural' },
        { v: 'continental', t: '🏔️ Continental', d: 'Montanhas e vales' },
        { v: 'flat', t: '🟩 Plano', d: 'Terreno vazio' }
      ];
      const GOOGLE_G = '<svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';

      let entered = false;      // usuário já entrou no editor nesta sessão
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
      }
      if (pending) busy = pending.kind === 'open' ? 'Abrindo projeto…' : 'Criando mundo…';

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
        ['open', 'new', 'base', 'seed', 'name', 'slot'].forEach(k => url.searchParams.delete(k));
        history.replaceState(null, '', url.toString());
      }

      function show() { root.hidden = false; document.body.classList.add('home-open'); render(); }
      function hide() { root.hidden = true; document.body.classList.remove('home-open'); entered = true; window.dispatchEvent(new Event('resize')); }
      const canEnter = () => cloud.status === 'signed-in' || cloud.status === 'unavailable';
      const firstEmptySlot = () => cloud.SLOT_IDS.find(s => !cloud.slots[s]) || null;

      // ---------- Ações ----------
      function regenInPlace(base, seed) {
        const seedEl = document.getElementById('seedInput');
        if (seedEl) seedEl.value = seed;
        if (S.baseKindSel) S.baseKindSel.value = base;
        if (base === 'flat') { document.getElementById('btnNewFlat').click(); return; } // já empilha undo
        S.pushUndoSnapshot();
        S.regenWorld(seed, false, base);
      }

      async function createWorld({ name, size, base, seed, slot }) {
        if (size !== mw) {
          const url = new URL(window.location.href);
          url.searchParams.set('grid', String(size));
          url.searchParams.set('new', '1');
          url.searchParams.set('base', base);
          url.searchParams.set('seed', String(seed));
          if (name) url.searchParams.set('name', name);
          if (slot) url.searchParams.set('slot', slot);
          window.location.href = url.toString();
          return;
        }
        busy = 'Criando mundo…'; render();
        await new Promise(r => setTimeout(r, 30)); // deixa a UI pintar antes do trabalho pesado
        regenInPlace(base, seed);
        cloud.currentSlot = null;
        if (slot && cloud.status === 'signed-in') {
          busy = 'Salvando na nuvem…'; render();
          try { await cloud.save(slot, name); } catch (err) { alert('Mundo criado, mas não foi salvo na nuvem: ' + err.message); }
        }
        busy = ''; view = 'projects';
        hide();
      }

      async function openSlot(slot) {
        busy = 'Abrindo projeto…'; render();
        await new Promise(r => setTimeout(r, 30));
        try {
          if (cloud.open(slot) === false) return; // recarregando com outro grid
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
        if (cloud.status === 'signed-in' && !cloud.slotsLoaded) return;
        const p = pending; pending = null;
        cleanUrl();
        if (p.kind === 'open') openSlot(p.slot);
        else createWorld({ name: p.name, size: mw, base: p.base, seed: p.seed, slot: cloud.SLOT_IDS.includes(p.slot) ? p.slot : '' });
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
          return `<button class="home-card home-card-empty" data-act="new-in" data-slot="${slotId}">
            <span class="home-plus">+</span><b>Novo mundo</b><small>Slot ${idx + 1} livre</small></button>`;
        }
        const size = SIZES.find(s => s.v === d.gridW);
        const thumb = d.thumb ? `<img src="${esc(d.thumb)}" alt="">` : '<div class="home-thumb-ph">🌍</div>';
        return `<div class="home-card${cloud.currentSlot === slotId ? ' current' : ''}">
          <button class="home-thumb" data-act="open" data-slot="${slotId}" title="Abrir">${thumb}</button>
          <div class="home-card-body">
            <b title="${esc(d.name)}">${esc(d.name)}</b>
            <small>${d.gridW}×${d.gridW}${size ? ' · ' + size.t : ''} · seed ${d.seed}</small>
            <small>Editado ${ago(d.updatedAt || Date.now())}</small>
          </div>
          <div class="home-card-actions">
            <button class="btn accent" data-act="open" data-slot="${slotId}">Abrir</button>
            <button class="btn" data-act="delete" data-slot="${slotId}" title="Apagar projeto">🗑️</button>
          </div>
        </div>`;
      }

      function projectsView() {
        const online = cloud.status === 'signed-in';
        const cards = online
          ? `<div class="home-grid">${cloud.slotsLoaded ? cloud.SLOT_IDS.map(slotCard).join('') : '<div class="home-loading"><span class="home-spin"></span> Carregando projetos…</div>'}</div>`
          : `<div class="home-banner">☁️ Nuvem indisponível — você está no modo offline. Use Exportar/Importar .json para guardar seu trabalho.</div>`;
        return `<section>
            <h2>Meus projetos</h2>${cards}
          </section>
          <section>
            <h2>Começar</h2>
            <div class="home-actions">
              ${entered ? '<button class="home-tile" data-act="resume"><span>↩️</span><b>Voltar ao editor</b><small>Continuar de onde parou</small></button>' : ''}
              <button class="home-tile" data-act="new"><span>🌍</span><b>Novo mundo</b><small>Escolha tamanho, base e seed</small></button>
              <button class="home-tile" data-act="asset"><span>🧱</span><b>Novo asset</b><small>Personagens, props e árvores</small></button>
              <button class="home-tile" data-act="import"><span>📂</span><b>Importar .json</b><small>Abrir uma cena exportada</small></button>
            </div>
          </section>`;
      }

      function newWorldView() {
        const online = cloud.status === 'signed-in';
        const slot = newSlot || firstEmptySlot();
        const slotOpts = online
          ? cloud.SLOT_IDS.map((s, i) => {
            const d = cloud.slots[s];
            return `<option value="${s}" ${s === slot ? 'selected' : ''}>Slot ${i + 1} — ${d ? 'substituir "' + esc(d.name) + '"' : 'livre'}</option>`;
          }).join('') + `<option value="" ${slot ? '' : 'selected'}>Não salvar agora</option>`
          : '<option value="">Nuvem indisponível</option>';
        const seed = 1000 + Math.floor(Math.random() * 90000);
        return `<section class="home-new">
          <button class="home-link" data-act="back">← Voltar</button>
          <h2>Novo mundo</h2>
          <label class="home-field"><span>Nome</span><input id="hnName" maxlength="80" placeholder="Meu mundo" value="Mundo ${new Date().toLocaleDateString()}"></label>
          <div class="home-field"><span>Tamanho</span><div class="home-seg" data-group="size">
            ${SIZES.map(s => `<button data-v="${s.v}" class="${s.v === 256 ? 'on' : ''}"><b>${s.v}</b>${s.t}<small>${s.d}</small></button>`).join('')}
          </div></div>
          <div class="home-field"><span>Base</span><div class="home-seg" data-group="base">
            ${BASES.map((b, i) => `<button data-v="${b.v}" class="${i === 0 ? 'on' : ''}"><b>${b.t}</b><small>${b.d}</small></button>`).join('')}
          </div></div>
          <div class="home-row">
            <label class="home-field"><span>Seed</span><div class="home-row"><input id="hnSeed" type="number" value="${seed}"><button class="btn" data-act="dice" title="Seed aleatória">🎲</button></div></label>
            <label class="home-field"><span>Salvar em</span><select id="hnSlot" ${online ? '' : 'disabled'}>${slotOpts}</select></label>
          </div>
          <button class="home-primary" data-act="create">Criar mundo</button>
          <small class="home-fine">Mudar o tamanho recarrega o Studio.</small>
        </section>`;
      }

      function render() {
        if (root.hidden) return;
        const signedOut = cloud.status === 'signed-out' || cloud.status === 'loading';
        let body;
        if (cloud.status === 'signed-out') body = loginView();
        else if (busy) body = `<div class="home-busy"><span class="home-spin big"></span><b>${esc(busy)}</b></div>`;
        else if (signedOut) body = loginView();
        else body = view === 'new' ? newWorldView() : projectsView();
        root.innerHTML = `<div class="home-shell${signedOut ? ' is-login' : ''}">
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
        if (act === 'login') {
          loginMsg = ''; el.disabled = true;
          try { await cloud.signIn(); } catch (err) { loginMsg = authError(err); render(); }
        } else if (act === 'logout') {
          await cloud.signOut();
        } else if (act === 'open') {
          openSlot(slot);
        } else if (act === 'delete') {
          const d = cloud.slots[slot];
          if (d && confirm(`Apagar "${d.name}"? Isso não pode ser desfeito.`)) {
            try { await cloud.remove(slot); } catch (err) { alert(err.message); }
          }
        } else if (act === 'new' || act === 'new-in') {
          newSlot = act === 'new-in' ? slot : null;
          view = 'new'; render();
          root.querySelector('#hnName')?.select();
        } else if (act === 'back') {
          view = 'projects'; render();
        } else if (act === 'dice') {
          e.preventDefault();
          root.querySelector('#hnSeed').value = 1000 + Math.floor(Math.random() * 90000);
        } else if (act === 'create') {
          const pick = (g) => root.querySelector(`.home-seg[data-group="${g}"] .on`).dataset.v;
          const slotSel = root.querySelector('#hnSlot');
          const chosen = slotSel ? slotSel.value : '';
          if (chosen && cloud.slots[chosen] && !confirm(`Substituir "${cloud.slots[chosen].name}"?`)) return;
          createWorld({
            name: root.querySelector('#hnName').value.trim(),
            size: parseInt(pick('size'), 10),
            base: pick('base'),
            seed: parseInt(root.querySelector('#hnSeed').value, 10) || 1337,
            slot: chosen
          });
        } else if (act === 'asset') {
          hide();
          document.getElementById('btnTabModeler').click();
        } else if (act === 'import') {
          document.getElementById('btnImportJson').click();
        } else if (act === 'resume') {
          hide();
        }
      });

      document.getElementById('fileImportInput')?.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0] && !root.hidden) hide();
      });
      document.getElementById('btnHome')?.addEventListener('click', () => { view = 'projects'; show(); });

      show();
      cloud.onChange(() => {
        if (cloud.status === 'signed-out' && root.hidden) { entered = false; show(); }
        render();
        runPending();
      });
    })();
