    // =========================================================================
    // VOXEL 3D STUDIO — VOID & ILHAS (pincel, restaurar, auto-ilha, opções do projeto)
    // =========================================================================
    (function initStudioVoid() {
      const S = window.__STUDIO__;
      if (!document.getElementById('studioOverlay') || !S || typeof voidMask === 'undefined') return;

      const { pinnedMask, sculptH } = S;
      const DEFAULT_CFG = { border: 'island', fall: 'fall', water: 'fall', bg: 'sky', bgColor: '#1E1B4B' };

      function rebakeAll() {
        if (typeof buildStandableMap === 'function') buildStandableMap();
        if (typeof initFlowStreaks === 'function') initFlowStreaks();
        bakeTerrainSlices();
        bakeMinimapBase();
      }

      function setVoidCell(idx) {
        voidMask[idx] = 1;
        hmap[idx] = VOID_FLOOR_Z;
        sculptH[idx] = VOID_FLOOR_Z;
        matMap[idx] = MAT_GRASS;
        waterDepth[idx] = 0;
        caveFloor[idx] = -32768;
        caveCeil[idx] = -32768;
        pinnedMask[idx] = 1;
      }

      function removePropsOnVoid() {
        for (let i = props.length - 1; i >= 0; i--) {
          const c = getCellAt(props[i].wx, props[i].wy);
          if (!c || c.isVoid) S.removePropObj(props[i]);
        }
      }

      // Auto-ilha: todo o oceano ligado à borda do mapa vira void (a ilha passa a flutuar)
      function autoIsland() {
        const isOcean = (i) => isWetMat(matMap[i]) && hmap[i] <= 0.5; // inclui o raso da praia (h = 0)
        const seen = new Uint8Array(mw * mh);
        const stack = [];
        const push = (i) => { if (!seen[i] && (voidMask[i] || isOcean(i))) { seen[i] = 1; stack.push(i); } };
        for (let x = 0; x < mw; x++) { push(x); push((mh - 1) * mw + x); }
        for (let y = 0; y < mh; y++) { push(y * mw); push(y * mw + mw - 1); }
        let n = 0;
        while (stack.length) {
          const i = stack.pop();
          if (!voidMask[i]) { setVoidCell(i); n++; }
          const x = i % mw, y = (i - x) / mw;
          if (x > 0) push(i - 1);
          if (x < mw - 1) push(i + 1);
          if (y > 0) push(i - mw);
          if (y < mh - 1) push(i + mw);
        }
        return n;
      }

      // Limpar: o void volta a ser oceano raso-fundo (o desfazer recupera o terreno original)
      function clearVoid() {
        let n = 0;
        for (let i = 0; i < voidMask.length; i++) {
          if (!voidMask[i]) continue;
          voidMask[i] = 0;
          hmap[i] = -4;
          sculptH[i] = -4;
          matMap[i] = MAT_WATER;
          n++;
        }
        return n;
      }

      // void em "runs" [início, comprimento] para o .json exportado
      function encodeRuns() {
        const runs = [];
        for (let i = 0; i < voidMask.length; i++) {
          if (!voidMask[i]) continue;
          let j = i;
          while (j + 1 < voidMask.length && voidMask[j + 1]) j++;
          runs.push([i, j - i + 1]);
          i = j;
        }
        return runs;
      }

      // ---------- UI: seção "Void & Ilhas" logo abaixo de Materiais & Água ----------
      const opt = (v, label) => `<option value="${v}">${label}</option>`;
      const sec = document.createElement('div');
      sec.innerHTML = `
    <div class="sec-title">Void &amp; Ilhas</div>
    <div class="tool-grid">
     <button class="tool-btn" data-tool="void_paint" title="Apaga o chão: vira abismo">🕳️ Pincel Void</button>
     <button class="tool-btn" data-tool="void_restore" title="Devolve chão às células void">🧱 Restaurar</button>
     <button class="tool-btn" id="btnAutoIsland" title="Todo o oceano ligado à borda vira void">🏝️ Auto-ilha</button>
     <button class="tool-btn" id="btnClearVoid" title="O void volta a ser oceano">♻️ Limpar Void</button>
    </div>
    <div class="void-opts" style="display:grid;grid-template-columns:auto 1fr;gap:4px 6px;align-items:center;margin-top:6px;font-size:11px;">
     <span>Borda</span><select id="voidBorder" class="seed-input">${opt('island', '🏝️ Ilha flutuante')}${opt('cut', '✂️ Corte seco')}</select>
     <span>Cair</span><select id="voidFall" class="seed-input">${opt('fall', '⬇️ Cai e reaparece')}${opt('wall', '🧱 Parede invisível')}</select>
     <span>Água</span><select id="voidWater" class="seed-input">${opt('fall', '💧 Cachoeira')}${opt('hold', '🧊 Segura')}</select>
     <span>Fundo</span><div style="display:flex;gap:4px;"><select id="voidBg" class="seed-input" style="flex:1;">${opt('sky', '🌅 Céu')}${opt('abyss', '🌑 Abismo')}${opt('color', '🎨 Cor')}</select><input type="color" id="voidBgColor" value="#1E1B4B" style="width:32px;height:26px;padding:0;border:0;background:none;"></div>
    </div>`;
      const matTitle = [...document.querySelectorAll('.sidebar .sec-title')].find((el) => /^Materiais/.test(el.textContent));
      const anchor = matTitle ? matTitle.parentElement : null;
      if (anchor && anchor.parentElement) anchor.parentElement.insertBefore(sec, anchor.nextSibling);

      const ui = {
        border: document.getElementById('voidBorder'), fall: document.getElementById('voidFall'),
        water: document.getElementById('voidWater'), bg: document.getElementById('voidBg'), bgColor: document.getElementById('voidBgColor')
      };
      function syncUi() {
        for (const k of Object.keys(ui)) if (ui[k]) ui[k].value = VOID_CFG[k];
        if (ui.bgColor) ui.bgColor.style.display = VOID_CFG.bg === 'color' ? '' : 'none';
      }
      for (const k of Object.keys(ui)) {
        const el = ui[k];
        if (!el) continue;
        el.addEventListener(k === 'bgColor' ? 'input' : 'change', () => {
          VOID_CFG[k] = el.value;
          if (k === 'bg' && el.value === 'color' && ui.bgColor) VOID_CFG.bgColor = ui.bgColor.value;
          syncUi();
          // borda e água mudam o desenho; cair e fundo valem na hora
          if (k === 'border' || k === 'water') bakeTerrainSlices();
          if (k === 'fall' && typeof buildStandableMap === 'function') buildStandableMap();
        });
      }
      const btnAuto = document.getElementById('btnAutoIsland');
      if (btnAuto) btnAuto.addEventListener('click', (e) => {
        e.stopPropagation();
        S.pushUndoSnapshot();
        const n = autoIsland();
        removePropsOnVoid();
        rebakeAll();
        if (n === 0 && typeof catSpeak === 'function') catSpeak('Nenhum oceano ligado à borda para virar void.', 120);
      });
      const btnClear = document.getElementById('btnClearVoid');
      if (btnClear) btnClear.addEventListener('click', (e) => {
        e.stopPropagation();
        S.pushUndoSnapshot();
        if (clearVoid()) rebakeAll();
      });
      syncUi();

      S.voidTools = {
        autoIsland: () => { const n = autoIsland(); removePropsOnVoid(); rebakeAll(); return n; },
        clear: () => { const n = clearVoid(); rebakeAll(); return n; },
        save: () => ({ ...VOID_CFG, runs: encodeRuns() }),
        loadCfg(data) {
          Object.assign(VOID_CFG, DEFAULT_CFG);
          if (data && typeof data === 'object') {
            for (const k of Object.keys(DEFAULT_CFG)) if (typeof data[k] === 'string') VOID_CFG[k] = data[k];
          }
          syncUi();
        },
        loadRuns(runs) {
          if (!Array.isArray(runs)) return;
          for (const r of runs) {
            const a = r[0] | 0, n = r[1] | 0;
            for (let i = Math.max(0, a); i < Math.min(voidMask.length, a + n); i++) setVoidCell(i);
          }
        },
        count: () => voidCellCount()
      };
    })();
