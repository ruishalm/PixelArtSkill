    // =========================================================================
    // 3DISH STUDIO — ARQUIVO DE JOGO + EXPORTAÇÃO
    // O produto do Studio é o jogo exportado. Um formato só leva TUDO:
    //   { format: '3dish-game', v, name, gridW, gridH, project: {configs, props, regras, scripts},
    //     world: base64(gzip do mundo binário: terreno inteiro + void + cobertura + assets + chunks editados) }
    // .json = o arquivo puro · .html = player com o jogo embutido · .zip = player + game.json separados.
    // "Jogar versão exportada" abre exatamente o .html que seria baixado.
    // =========================================================================
    (function initStudioGameFile() {
      const S = window.__STUDIO__;
      if (!S || !S.io || !S.world || typeof document.createElement !== 'function') return;
      const { loadProject, buildProjectPayload, downloadText, fetchAssetText, buildZipBlob, transferPut, transferTake } = S.io;
      const FORMAT = '3dish-game';
      const VERSION = 1;
      // scripts que só servem ao editor (Home, barras): ficam fora do jogo exportado
      const EDITOR_ONLY = /(04-studio-home|05-studio-topbars)\.js$/;

      const toB64 = (u8) => {
        let s = '';
        for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
        return btoa(s);
      };
      const fromB64 = (b) => {
        const s = atob(b), u8 = new Uint8Array(s.length);
        for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
        return u8;
      };
      const gameName = () => (S.cloud && S.cloud.project && S.cloud.project.name) || 'Meu jogo';
      const slug = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'jogo';

      // ---------- montar / carregar ----------
      async function buildGame() {
        if (S.infinite && S.infinite.on) S.infinite.payload(); // termina a população pendente antes de copiar
        const project = buildProjectPayload();
        delete project.pinnedCells; // o terreno vai inteiro no binário
        delete project.caveSparse;
        const assetsBytes = new TextEncoder().encode(JSON.stringify(project.customAssets || []));
        delete project.customAssets;
        if (project.void) delete project.void.runs;
        const extra = { assetsJson: assetsBytes };
        if (S.infinite && S.infinite.on) extra.chunkStore = S.infinite.packStore();
        const gz = await S.world.encode(extra);
        return { format: FORMAT, v: VERSION, name: gameName(), gridW: mw, gridH: mh, project, world: toB64(gz) };
      }
      const isGame = (d) => !!d && d.format === FORMAT;

      async function loadGame(g) {
        if (!isGame(g)) throw new Error('Não é um arquivo de jogo do 3Dish.');
        if (g.v > VERSION) throw new Error('Jogo feito numa versão mais nova do Studio.');
        const world = await S.world.decode(fromB64(g.world));
        const project = { ...g.project };
        project.customAssets = world.arrays.assetsJson ? JSON.parse(new TextDecoder().decode(world.arrays.assetsJson)) : [];
        loadProject(project);
        S.world.apply(world);
      }
      // aceita o arquivo de jogo e o .json antigo (só configs + células travadas)
      async function loadAny(data) {
        if (isGame(data)) await loadGame(data);
        else loadProject(data);
      }
      const gridOf = (data) => (isGame(data) ? data.gridW : data.gridW) || mw;

      // ---------- player (o .html do jogo) ----------
      // Mesmo motor do Studio, sem Home/barras/nuvem; a interface de edição fica fora de vista (body.player).
      async function buildPlayerHtml(game, mode) {
        const inline = mode === 'inline';
        const files = []; // modo zip: [nome, texto]
        const doc = document.documentElement.cloneNode(true);
        const body = doc.querySelector('body');
        body.className = 'player play-only';
        doc.querySelector('#homeView')?.replaceChildren();
        doc.querySelectorAll('#cloudProjectsModal, .acervo-bg').forEach((el) => el.remove());
        doc.querySelector('#modelerView')?.classList.remove('show');
        const ws = doc.querySelector('.workspace'); if (ws) ws.style.display = '';
        doc.querySelector('#customAssetGrid')?.replaceChildren();
        doc.querySelectorAll('#avatarSelect option[value^="custom_"]').forEach((el) => el.remove());
        doc.querySelectorAll('script[data-studio-boot]').forEach((el) => el.remove());
        doc.querySelectorAll('.inf-hud').forEach((el) => el.remove());
        const title = doc.querySelector('title'); if (title) title.textContent = game.name;

        const cssLinks = [...doc.querySelectorAll('link[rel="stylesheet"][href]')];
        const scripts = [...doc.querySelectorAll('script[src]')].filter((el) => {
          if (EDITOR_ONLY.test(el.getAttribute('src'))) { el.remove(); return false; }
          return true;
        });
        const workerSrc = 'src/worker/bake-worker.js';
        const workerUrl = new URL(window.__BAKE_WORKER_URL__ || '../src/worker/bake-worker.js', window.location.href).href;
        const [cssTexts, jsTexts, workerText] = await Promise.all([
          Promise.all(cssLinks.map((el) => fetchAssetText(el.getAttribute('href')))),
          Promise.all(scripts.map((el) => fetchAssetText(el.getAttribute('src')))),
          fetchAssetText(workerUrl).catch(() => null)
        ]);
        const clean = (src) => src.replace(/^(\.\.\/)+/, '').replace(/^src\//, '');
        cssLinks.forEach((el, i) => {
          if (inline) {
            const st = document.createElement('style');
            st.textContent = cssTexts[i].replace(/<\/style/gi, '<\\/style');
            el.replaceWith(st);
          } else {
            const name = i ? `style-${i}.css` : 'style.css';
            el.setAttribute('href', name);
            files.push([name, cssTexts[i]]);
          }
        });
        scripts.forEach((el, i) => {
          const name = clean(el.getAttribute('src'));
          if (inline) {
            el.removeAttribute('src');
            el.dataset.src = name;
            el.textContent = jsTexts[i].replace(/<\/script/gi, '<\\/script');
          } else {
            el.setAttribute('src', name);
            files.push([name, jsTexts[i]]);
          }
        });
        // configuração + jogo antes do primeiro script do motor
        const cfgEl = [...doc.querySelectorAll('script:not([src])')].find((el) => /__BAKE_WORKER_URL__/.test(el.textContent));
        const cfg = `window.__WORLD_CFG__=${JSON.stringify({ gridW: game.gridW, gridH: game.gridH })};window.__IS_STUDIO__=true;`;
        const workerCfg = inline ? 'window.__BAKE_WORKER_INLINE__=true;' : `window.__BAKE_WORKER_URL__=${JSON.stringify('worker/bake-worker.js')};`;
        if (cfgEl) cfgEl.remove();
        const boot = document.createElement('script');
        boot.setAttribute('data-studio-boot', '1');
        if (inline) boot.textContent = cfg + workerCfg + `window.__STUDIO_BOOT__=${JSON.stringify(game).replace(/</g, '\\u003c')};`;
        else {
          boot.setAttribute('src', 'game.js');
          files.push(['game.js', cfg + workerCfg + `window.__STUDIO_BOOT__=${JSON.stringify(game)};`]);
        }
        const first = body.querySelector('script');
        if (first) first.parentNode.insertBefore(boot, first); else body.appendChild(boot);
        if (workerText) {
          if (inline) {
            const w = document.createElement('script');
            w.type = 'text/plain';
            w.dataset.src = workerSrc;
            w.textContent = workerText.replace(/<\/script/gi, '<\\/script');
            boot.parentNode.insertBefore(w, boot); // antes do motor: o primeiro bake já liga o Worker
          } else files.push(['worker/bake-worker.js', workerText]);
        }
        return { html: '<!DOCTYPE html>\n' + doc.outerHTML, files };
      }

      // ---------- botões ----------
      const busy = async (btn, label, fn) => {
        const orig = btn ? btn.textContent : '';
        if (btn) { btn.disabled = true; btn.textContent = label; }
        try { await fn(); } catch (err) {
          console.error(err);
          alert(err.message + (/HTTP|fetch|Failed/i.test(err.message) ? '\nDica: o export precisa do Studio servido por HTTP.' : ''));
        } finally { if (btn) { btn.disabled = false; btn.textContent = orig; } }
      };
      const $ = (id) => document.getElementById(id);

      $('btnExportJson')?.addEventListener('click', (e) => busy(e.currentTarget, '⏳ Exportando...', async () => {
        const g = await buildGame();
        downloadText(`${slug(g.name)}.3dish.json`, JSON.stringify(g), 'application/json');
      }));
      $('btnPublishHtml')?.addEventListener('click', (e) => busy(e.currentTarget, '⏳ Publicando...', async () => {
        const g = await buildGame();
        downloadText(`${slug(g.name)}.html`, (await buildPlayerHtml(g, 'inline')).html, 'text/html');
      }));
      $('btnExportZip')?.addEventListener('click', (e) => busy(e.currentTarget, '⏳ Zipando...', async () => {
        const g = await buildGame();
        const { html, files } = await buildPlayerHtml(g, 'zip');
        const entries = [{ name: 'index.html', data: html }, { name: 'game.json', data: JSON.stringify(g) }];
        for (const [name, data] of files) entries.push({ name, data });
        // assets e scripts também soltos, para reaproveitar fora do jogo
        const assets = await S.world.decode(fromB64(g.world)).then((w) => (w.arrays.assetsJson ? JSON.parse(new TextDecoder().decode(w.arrays.assetsJson)) : []));
        for (const a of assets) {
          const kind = a.category || a.kind || (a.solid ? 'solid' : 'decor');
          const folder = kind === 'avatar' ? 'assets/characters' : kind === 'pickable' ? 'assets/equips' : kind === 'foliage' ? 'assets/foliage' : 'assets/props';
          entries.push({ name: `${folder}/${a.key}.json`, data: JSON.stringify(a, null, 2) });
        }
        for (const m of (g.project.gameDef && g.project.gameDef.modules) || []) entries.push({ name: `scripts/${slug(m.name)}.js`, data: m.code || '' });
        if (g.project.customScript) entries.push({ name: 'scripts/custom.js', data: g.project.customScript });
        const blob = buildZipBlob(entries);
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `${slug(g.name)}.zip`;
        a.click();
      }));
      // prévia: o mesmo .html do export, aberto numa aba
      async function previewExport() {
        const tab = window.open('', '_blank');
        if (tab) tab.document.write('<p style="font:16px system-ui;padding:24px">Montando o jogo exportado…</p>');
        const g = await buildGame();
        const url = URL.createObjectURL(new Blob([(await buildPlayerHtml(g, 'inline')).html], { type: 'text/html' }));
        if (tab) tab.location.href = url; else window.open(url, '_blank');
      }
      $('btnPreviewExport')?.addEventListener('click', (e) => busy(e.currentTarget, '⏳ Montando...', previewExport));

      // importar no editor: tamanho diferente recarrega o Studio no grid do arquivo (IndexedDB atravessa o reload)
      async function importText(text, name) {
        let data;
        try { data = JSON.parse(text); } catch (_) { throw new Error('Arquivo .json inválido.'); }
        const gw = gridOf(data);
        if (gw !== mw) {
          await transferPut(text, 'import');
          const url = new URL(window.location.href);
          url.searchParams.set('grid', String(gw));
          url.searchParams.set('import', '1');
          if (name) url.searchParams.set('name', name);
          window.location.href = url.toString();
          return false;
        }
        await loadAny(data);
        return true;
      }
      $('btnImportJson')?.addEventListener('click', () => $('fileImportInput').click());
      $('fileImportInput')?.addEventListener('change', (e) => {
        const file = e.target.files[0];
        e.target.value = '';
        if (!file) return;
        file.text().then((t) => importText(t, file.name.replace(/(\.3dish)?\.json$/i, ''))).catch((err) => alert('Erro ao importar: ' + err.message));
      });

      S.game = Object.assign(S.game || {}, {
        FORMAT, VERSION, build: buildGame, load: loadGame, loadAny, isGame, gridOf, importText,
        takeImport: () => transferTake('import'), playerHtml: buildPlayerHtml, preview: previewExport
      });
    })();
