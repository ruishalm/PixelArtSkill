    // =========================================================================
    // MODELADOR VOXEL — EDIÇÃO: ferramentas de pincel, camadas e desenho por vistas (frente / lado / cima)
    // Os arquivos 00-modeler-*.js rodam em ordem e dividem o mesmo escopo global (como os da engine).
    // =========================================================================
    // ---------- Edição ----------
    const cell = () => (editCv.width / N) * editZoom;

    function clampEditPan() {
      const maxPanX = Math.max(0, editCv.width * (editZoom - 1));
      const maxPanY = Math.max(0, editCv.height * (editZoom - 1));
      editPanX = Math.max(0, Math.min(maxPanX, editPanX));
      editPanY = Math.max(0, Math.min(maxPanY, editPanY));
    }

    function setEditZoom(newZoom, focusCanvasX = editCv.width / 2, focusCanvasY = editCv.height / 2) {
      const oldZoom = editZoom;
      const v = Number.isFinite(newZoom) ? newZoom : 1.0;
      editZoom = Math.max(1.0, Math.min(4.0, +v.toFixed(4)));
      const worldX = (focusCanvasX + editPanX) / oldZoom;
      const worldY = (focusCanvasY + editPanY) / oldZoom;
      editPanX = worldX * editZoom - focusCanvasX;
      editPanY = worldY * editZoom - focusCanvasY;
      clampEditPan();
      const lbl = document.getElementById('mEditZoomReset');
      if (lbl) lbl.textContent = `${Math.round(editZoom * 100)}%`;
      drawEdit();
      return editZoom;
    }

    function getExtrudeZ() {
      const el = document.getElementById('mExtrudeZ');
      const v = el ? parseInt(el.value, 10) : 1;
      return Math.max(1, Math.min(10, Number.isFinite(v) ? v : 1));
    }
    const extrudeEl = document.getElementById('mExtrudeZ');
    const extrudeValEl = document.getElementById('mExtrudeZVal');
    if (extrudeEl) {
      const syncExt = () => { if (extrudeValEl) extrudeValEl.textContent = String(getExtrudeZ()); };
      extrudeEl.addEventListener('input', syncExt);
      extrudeEl.addEventListener('change', syncExt);
      syncExt();
    }

    function cellAt(e) {
      const r = editCv.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      const cs = cell();
      const px = ((e.clientX - r.left) / r.width) * editCv.width + editPanX;
      const py = ((e.clientY - r.top) / r.height) * editCv.height + editPanY;
      const x = Math.floor(px / cs);
      const y = Math.floor(py / cs);
      if (x < 0 || y < 0 || x >= N || y >= N) return null;
      return { x, y };
    }

    function setVoxel(x, y, v) {
      const zEnd = Math.min(N - 1, curZ + getExtrudeZ() - 1);
      const mirror = !!document.getElementById('mMirror')?.checked;
      for (let z = curZ; z <= zEnd; z++) {
        vol[z][y * N + x] = v;
        if (mirror) vol[z][y * N + (N - 1 - x)] = v;
      }
    }

    function floodFill(x, y, v) {
      const layer = vol[curZ];
      const target = layer[y * N + x];
      if (target === v) return;
      const zEnd = Math.min(N - 1, curZ + getExtrudeZ() - 1);
      const filled = [];
      const stack = [[x, y]];
      while (stack.length) {
        const [cx, cy] = stack.pop();
        if (cx < 0 || cy < 0 || cx >= N || cy >= N) continue;
        const idx = cy * N + cx;
        if (layer[idx] !== target) continue;
        layer[idx] = v;
        filled.push(idx);
        stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
      }
      if (document.getElementById('mMirror')?.checked) {
        // espelho X: a região preenchida também é refletida (mesma regra do lápis)
        const n0 = filled.length;
        for (let i = 0; i < n0; i++) {
          const idx = filled[i];
          const mi = (idx - (idx % N)) + (N - 1 - (idx % N));
          if (layer[mi] !== v) { layer[mi] = v; filled.push(mi); }
        }
      }
      for (let z = curZ + 1; z <= zEnd; z++) {
        const zLayer = vol[z];
        for (let i = 0; i < filled.length; i++) zLayer[filled[i]] = v;
      }
    }

    function applyTool(c) {
      if (!c) return;
      if (viewMode !== 'slices') { viewApplyTool(c); return; }
      if (tool === 'pencil') setVoxel(c.x, c.y, curColor);
      else if (tool === 'eraser') setVoxel(c.x, c.y, 0);
      else if (tool === 'fill') floodFill(c.x, c.y, curColor);
      else if (tool === 'pick') {
        const v = vol[curZ][c.y * N + c.x];
        if (v > 0) { curColor = v; document.getElementById('mColor').value = pal[v]; renderPalette(); }
        return;
      }
      voxCache = null;
      handEdited = true;
      drawEdit();
    }

    editCv.addEventListener('contextmenu', (e) => { if (e.preventDefault) e.preventDefault(); });
    editCv.addEventListener('wheel', (e) => {
      if (e.preventDefault) e.preventDefault();
      const r = editCv.getBoundingClientRect();
      const fx = r.width ? ((e.clientX - r.left) / r.width) * editCv.width : editCv.width / 2;
      const fy = r.height ? ((e.clientY - r.top) / r.height) * editCv.height : editCv.height / 2;
      if (e.deltaY < 0) setEditZoom(editZoom * 1.15, fx, fy);
      else if (e.deltaY > 0) setEditZoom(editZoom / 1.15, fx, fy);
    }, { passive: false });

    const mEditZoomOut = document.getElementById('mEditZoomOut');
    const mEditZoomReset = document.getElementById('mEditZoomReset');
    const mEditZoomIn = document.getElementById('mEditZoomIn');
    if (mEditZoomOut) mEditZoomOut.addEventListener('click', () => setEditZoom(editZoom / 1.25));
    if (mEditZoomReset) mEditZoomReset.addEventListener('click', () => setEditZoom(1.0));
    if (mEditZoomIn) mEditZoomIn.addEventListener('click', () => setEditZoom(editZoom * 1.25));

    editCv.addEventListener('pointerdown', (e) => {
      if (e.button === 1 || e.button === 2) {
        if (e.preventDefault) e.preventDefault();
        if (editZoom > 1) {
          isPanningEdit = true;
          panLastX = e.clientX;
          panLastY = e.clientY;
          if (editCv.style) editCv.style.cursor = 'grabbing';
          editCv.setPointerCapture(e.pointerId);
        }
        return;
      }
      if (e.button !== undefined && e.button !== 0) return;
      painting = true;
      editCv.setPointerCapture(e.pointerId);
      const c0 = cellAt(e);
      if (c0 && tool !== 'pick') pushUndo();
      if (viewMode !== 'slices') viewStrokeStart();
      lastPaintCell = c0;
      applyTool(c0);
    });
    editCv.addEventListener('pointermove', (e) => {
      if (isPanningEdit) {
        const r = editCv.getBoundingClientRect();
        const sx = r.width ? (editCv.width / r.width) : 1;
        const sy = r.height ? (editCv.height / r.height) : 1;
        editPanX -= (e.clientX - panLastX) * sx;
        editPanY -= (e.clientY - panLastY) * sy;
        panLastX = e.clientX;
        panLastY = e.clientY;
        clampEditPan();
        drawEdit();
        return;
      }
      hover = cellAt(e);
      if (painting && hover && (tool === 'pencil' || tool === 'eraser')) {
        // arrasto rápido: liga a célula anterior à atual (Bresenham) para não deixar buracos
        const from = lastPaintCell || hover;
        let x0 = from.x, y0 = from.y;
        const dx = Math.abs(hover.x - x0), dy = -Math.abs(hover.y - y0);
        const sx = x0 < hover.x ? 1 : -1, sy = y0 < hover.y ? 1 : -1;
        let err = dx + dy;
        const inViews = viewMode !== 'slices';
        for (;;) {
          if (inViews) viewSetCell(x0, y0, tool === 'pencil' ? curColor : 0);
          else setVoxel(x0, y0, tool === 'pencil' ? curColor : 0);
          if (x0 === hover.x && y0 === hover.y) break;
          const e2 = 2 * err;
          if (e2 >= dy) { err += dy; x0 += sx; }
          if (e2 <= dx) { err += dx; y0 += sy; }
        }
        lastPaintCell = hover;
        handEdited = true;
        if (inViews) scheduleViewRebuild();
        else voxCache = null;
        drawEdit();
      } else drawEdit();
    });
    function endEditPointer(e) {
      if (isPanningEdit) {
        isPanningEdit = false;
        if (editCv.style) editCv.style.cursor = '';
      }
      painting = false;
      lastPaintCell = null;
      if (e && e.pointerId !== undefined) {
        try { editCv.releasePointerCapture(e.pointerId); } catch (_) {}
      }
    }
    editCv.addEventListener('pointerup', endEditPointer);
    editCv.addEventListener('pointercancel', endEditPointer);
    editCv.addEventListener('pointerleave', () => { hover = null; drawEdit(); });

    function drawEdit() {
      if (viewMode !== 'slices') { drawViewEdit(); return; }
      const cs = cell();
      const ox = -editPanX;
      const oy = -editPanY;
      const gridSpan = N * cs;
      eCtx.clearRect(0, 0, editCv.width, editCv.height);
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          eCtx.fillStyle = ((x + y) & 1) ? '#1F1B19' : '#171412';
          eCtx.fillRect(x * cs + ox, y * cs + oy, cs, cs);
        }
      }
      if (document.getElementById('mOnion').checked && curZ > 0) {
        eCtx.globalAlpha = 0.35;
        const below = vol[curZ - 1];
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          const v = below[y * N + x];
          if (v > 0) { eCtx.fillStyle = pal[v]; eCtx.fillRect(x * cs + ox, y * cs + oy, cs, cs); }
        }
        eCtx.globalAlpha = 1;
      }
      const layer = vol[curZ];
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const v = layer[y * N + x];
        if (v > 0) { eCtx.fillStyle = pal[v]; eCtx.fillRect(x * cs + ox, y * cs + oy, cs, cs); }
      }
      eCtx.strokeStyle = 'rgba(255,255,255,0.06)';
      eCtx.lineWidth = 1;
      eCtx.beginPath();
      for (let i = 0; i <= N; i++) {
        eCtx.moveTo(i * cs + ox + 0.5, oy); eCtx.lineTo(i * cs + ox + 0.5, oy + gridSpan);
        eCtx.moveTo(ox, i * cs + oy + 0.5); eCtx.lineTo(ox + gridSpan, i * cs + oy + 0.5);
      }
      eCtx.stroke();
      if (document.getElementById('mMirror')?.checked) drawCenterAxis(cs, ox, oy, gridSpan);
      if (hover) {
        eCtx.strokeStyle = '#FBBF24';
        eCtx.lineWidth = 2;
        eCtx.strokeRect(hover.x * cs + ox + 1, hover.y * cs + oy + 1, cs - 2, cs - 2);
      }
      document.getElementById('mZLabel').textContent = `Z ${curZ} / ${N - 1}`;
    }

    // ---------- Camadas ----------
    function setZ(z) {
      curZ = Math.max(0, Math.min(N - 1, z));
      document.getElementById('mZ').value = String(curZ);
      drawEdit();
    }
    document.getElementById('mZ').addEventListener('input', (e) => setZ(parseInt(e.target.value, 10)));
    document.getElementById('mZUp').addEventListener('click', () => setZ(curZ + 1));
    document.getElementById('mZDown').addEventListener('click', () => setZ(curZ - 1));
    document.getElementById('mCopyDown').addEventListener('click', () => {
      if (curZ > 0) { pushUndo(); vol[curZ].set(vol[curZ - 1]); voxCache = null; handEdited = true; drawEdit(); }
    });
    document.getElementById('mCopyUp').addEventListener('click', () => {
      if (curZ < N - 1) { pushUndo(); vol[curZ + 1].set(vol[curZ]); voxCache = null; handEdited = true; setZ(curZ + 1); }
    });
    document.getElementById('mBtnClearLayer').addEventListener('click', () => {
      if (viewMode !== 'slices') { resetCurrentView(); return; }
      pushUndo(); vol[curZ].fill(0); voxCache = null; handEdited = true; drawEdit();
    });
    document.getElementById('mBtnNew').addEventListener('click', () => {
      pushUndo();
      editingKey = null;
      newVolume(parseInt(document.getElementById('mSize').value, 10));
      front2D.fill(0);
      side2D.fill(0);
      top2D.fill(0);
      voxCache = null;
      drawEdit();
      if (typeof drawAll2d === 'function') drawAll2d();
      say('Modelo limpo (Ctrl+Z para desfazer).');
    });
    document.getElementById('mSize').addEventListener('change', () => {
      const s = clampGrid(parseInt(document.getElementById('mSize').value, 10));
      if (s === N) { document.getElementById('mSize').value = String(N); return; }
      if (!confirm('Mudar o tamanho descarta o modelo atual. Continuar?')) {
        document.getElementById('mSize').value = String(N);
        return;
      }
      pushUndo();
      newVolume(s);
      drawEdit();
      if (typeof drawAll2d === 'function') drawAll2d();
    });
    document.getElementById('mBtnOdd')?.addEventListener('click', () => {
      const next = (N % 2 === 0) ? Math.max(GRID_MIN, N - 1) : Math.min(GRID_MAX, N + 1);
      const sizeEl = document.getElementById('mSize');
      if (sizeEl) { sizeEl.value = String(next); sizeEl.dispatchEvent(new Event('change')); }
    });
    document.getElementById('mMirror')?.addEventListener('change', drawEdit);
    document.getElementById('mOnion').addEventListener('change', drawEdit);
    document.querySelectorAll('#mTools .tool-btn').forEach((b) => {
      b.addEventListener('click', () => {
        document.querySelectorAll('#mTools .tool-btn').forEach((o) => o.classList.remove('active'));
        b.classList.add('active');
        tool = b.dataset.mtool;
      });
    });

    // ---------- Desenhar por vistas (frente / lado / cima) ----------
    // A tela principal passa a mostrar uma vista do modelo. A frente desenhada vira bloco na hora, com espessura
    // automática (reta, redonda, ou escolhida sozinha para cada parte do desenho). Lado e cima começam
    // automáticos: mostram em fantasma como o bloco é visto dali. Mexer numa linha do lado (ou numa coluna de
    // cima) faz o fantasma dela virar desenho, e a partir daí ela esculpe a espessura; linhas intocadas seguem o
    // automático. Buffers usam (alto * N + col): frente = (z, x); lado = (z, y) visto da direita (frente à
    // direita); cima = (N-1-y, x), com a frente embaixo.
    let strokeGhost = null;
    let viewRebuildPending = false;
    const VIEW_MODES = ['slices', 'front', 'side', 'top'];
    const VIEW_TITLES = {
      slices: 'Editor de Fatias (Camada Z)',
      front: 'Vista de Frente',
      side: 'Vista do Lado (direita)',
      top: 'Vista de Cima (frente embaixo)'
    };
    const VIEW_HINTS = {
      front: 'Desenhe a frente: o 3D aparece na hora. Para espessuras diferentes em cada parte (ex.: lâmina fina + guarda grossa), ajuste por altura em ◧ Lado ou por coluna em ⬒ Cima.',
      side: 'Lado direito, com a frente à direita. O fantasma é o bloco visto daqui: apague para afinar, pinte para engrossar. A linha em que você mexe passa a valer o desenho; as outras seguem o automático.',
      top: 'Vista de cima, com a frente embaixo. Apague o fantasma para recortar, pinte para alargar. A coluna em que você mexe passa a valer o desenho; as outras seguem o automático.'
    };
    const viewBuf = (m = viewMode) => (m === 'front' ? front2D : m === 'side' ? side2D : top2D);
    const bufAny = (b) => { for (let i = 0; i < b.length; i++) if (b[i] > 0) return true; return false; };
    const viewMirrorOn = () => viewMode !== 'side' && !!document.getElementById('mMirror')?.checked;

    // Como o volume atual é visto de cada lado (primeiro voxel a partir de quem olha), no índice do buffer.
    function viewGhost(m = viewMode) {
      const g = new Uint8Array(N * N);
      if (m === 'front') {
        for (let z = 0; z < N; z++) {
          const L = vol[z];
          for (let x = 0; x < N; x++) for (let y = N - 1; y >= 0; y--) { const v = L[y * N + x]; if (v > 0) { g[z * N + x] = v; break; } }
        }
      } else if (m === 'side') {
        for (let z = 0; z < N; z++) {
          const L = vol[z];
          for (let y = 0; y < N; y++) for (let x = N - 1; x >= 0; x--) { const v = L[y * N + x]; if (v > 0) { g[z * N + y] = v; break; } }
        }
      } else {
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          for (let z = N - 1; z >= 0; z--) { const v = vol[z][y * N + x]; if (v > 0) { g[(N - 1 - y) * N + x] = v; break; } }
        }
      }
      return g;
    }

    // Linhas desenhadas: frente = tudo junto; lado = por altura; cima = por coluna X.
    function drawnLines(m = viewMode) {
      const buf = viewBuf(m);
      const lines = new Uint8Array(N);
      if (m === 'front') { if (bufAny(buf)) lines.fill(1); return lines; }
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        if (buf[r * N + c] > 0) lines[m === 'side' ? r : c] = 1;
      }
      return lines;
    }

    // Antes de mexer numa linha automática, o fantasma dela vira desenho (ponto de partida para esculpir).
    function seedAt(col, gz) {
      const buf = viewBuf();
      if (!strokeGhost) strokeGhost = viewGhost();
      const g = strokeGhost;
      if (viewMode === 'front') {
        if (!bufAny(buf)) {
          buf.set(g);
          if (!bufAny(side2D)) side2D.set(viewGhost('side'));
          if (!bufAny(top2D)) top2D.set(viewGhost('top'));
        }
        return;
      }
      if (viewMode === 'side') {
        const o = gz * N;
        for (let c = 0; c < N; c++) if (buf[o + c] > 0) return;
        for (let c = 0; c < N; c++) buf[o + c] = g[o + c];
        return;
      }
      for (let r = 0; r < N; r++) if (buf[r * N + col] > 0) return;
      for (let r = 0; r < N; r++) buf[r * N + col] = g[r * N + col];
    }

    function viewSetCell(col, row, v) {
      const gz = N - 1 - row;
      const buf = viewBuf();
      seedAt(col, gz);
      buf[gz * N + col] = v;
      if (viewMirrorOn()) {
        const mc = N - 1 - col;
        seedAt(mc, gz);
        buf[gz * N + mc] = v;
      }
    }

    function viewStrokeStart() { strokeGhost = viewGhost(); }

    function viewApplyTool(c) {
      const gz = N - 1 - c.y, idx = gz * N + c.x;
      const buf = viewBuf();
      if (tool === 'pick') {
        const v = buf[idx] || viewGhost()[idx];
        if (v > 0) { curColor = v; document.getElementById('mColor').value = pal[v]; renderPalette(); }
        return;
      }
      if (tool === 'fill') {
        if (viewMode === 'front') seedAt(0, 0);
        else for (let k = 0; k < N; k++) seedAt(k, k);
        const target = buf[idx];
        if (target !== curColor) {
          const filled = [];
          const st = [idx];
          while (st.length) {
            const i = st.pop();
            if (buf[i] !== target) continue;
            buf[i] = curColor;
            filled.push(i);
            const cx = i % N, r = (i - cx) / N;
            if (cx > 0) st.push(i - 1);
            if (cx < N - 1) st.push(i + 1);
            if (r > 0) st.push(i - N);
            if (r < N - 1) st.push(i + N);
          }
          if (viewMirrorOn()) for (const i of filled) { const cx = i % N; buf[i - cx + (N - 1 - cx)] = curColor; }
        }
      } else viewSetCell(c.x, c.y, tool === 'pencil' ? curColor : 0);
      handEdited = true;
      scheduleViewRebuild();
      drawEdit();
    }

    // Monta o volume a partir das vistas. Onde nenhuma vista lateral/de cima foi desenhada, a espessura vem da
    // forma automática; onde foi, valem só as células pintadas (e todas as desenhadas juntas, se forem várias).
    // Cor: cada voxel da casca pega a cor da vista que olha para a face mais próxima dele.
    function buildFromViews() {
      if (!bufAny(front2D)) return { ok: false, voxels: 0 };
      const mode = document.getElementById('mViewDepth')?.value || 'auto';
      const lim = Math.min(N, Math.max(0, parseInt(document.getElementById('mViewThick')?.value || '0', 10) || 0));
      const F = (x, z) => front2D[z * N + x];
      const S = (y, z) => side2D[z * N + y];
      const T = (x, y) => top2D[(N - 1 - y) * N + x];
      const sideRow = drawnLines('side');
      const topCol = drawnLines('top');

      // Forma automática: reta = bloco da largura do desenho (ou do limite); redonda = cada linha da frente
      // gira em volta da própria largura (círculo vira bola, quadrado vira cilindro em pé).
      let xMin = N, xMax = -1, maxRun = 0;
      const roundRaw = new Float32Array(N * N);
      for (let z = 0; z < N; z++) {
        let x = 0;
        while (x < N) {
          if (!F(x, z)) { x++; continue; }
          const a = x;
          while (x < N && F(x, z)) x++;
          const len = x - a, r = len / 2, cx = a + r;
          if (len > maxRun) maxRun = len;
          if (a < xMin) xMin = a;
          if (x - 1 > xMax) xMax = x - 1;
          for (let k = a; k < x; k++) { const dx = k + 0.5 - cx; roundRaw[z * N + k] = 2 * Math.sqrt(Math.max(0, r * r - dx * dx)); }
        }
      }
      const straightT = Math.min(N, lim || (xMax - xMin + 1));
      const rScale = lim && maxRun ? lim / maxRun : 1;

      // Auto: cada parte ligada da frente é redonda se for parecida com a elipse da caixa dela (85%+ das células batem),
      // e usa a mediana das larguras horizontais (compThick) para que uma aba/guarda larga não engrosse o objeto inteiro.
      const roundCell = new Uint8Array(N * N);
      const compWidth = new Uint16Array(N * N);
      if (mode === 'round') roundCell.fill(1);
      if (mode !== 'round') {
        const seen = new Uint8Array(N * N);
        for (let i0 = 0; i0 < N * N; i0++) {
          if (!front2D[i0] || seen[i0]) continue;
          const cells = [];
          const st = [i0];
          seen[i0] = 1;
          let bx0 = N, bx1 = -1, bz0 = N, bz1 = -1;
          while (st.length) {
            const i = st.pop();
            cells.push(i);
            const x = i % N, z = (i - x) / N;
            if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (z < bz0) bz0 = z; if (z > bz1) bz1 = z;
            const nb = [x > 0 ? i - 1 : -1, x < N - 1 ? i + 1 : -1, z > 0 ? i - N : -1, z < N - 1 ? i + N : -1];
            for (const j of nb) if (j >= 0 && front2D[j] && !seen[j]) { seen[j] = 1; st.push(j); }
          }
          const w = bx1 - bx0 + 1, h = bz1 - bz0 + 1;
          const inPart = new Set(cells);
          const runLens = [];
          for (let z = bz0; z <= bz1; z++) {
            let run = 0;
            for (let x = bx0; x <= bx1 + 1; x++) {
              if (x <= bx1 && inPart.has(z * N + x)) run++;
              else if (run > 0) { runLens.push(run); run = 0; }
            }
          }
          runLens.sort((a, b) => a - b);
          const medT = runLens.length ? runLens[(runLens.length - 1) >> 1] : w;
          for (const i of cells) compWidth[i] = medT;
          if (mode !== 'auto' || w < 3 || h < 3) continue;
          const rx = w / 2, rz = h / 2, cx = bx0 + rx, cz = bz0 + rz;
          let match = 0;
          for (let z = bz0; z <= bz1; z++) for (let x = bx0; x <= bx1; x++) {
            const ex = (x + 0.5 - cx) / rx, ez = (z + 0.5 - cz) / rz;
            if ((ex * ex + ez * ez <= 1) === inPart.has(z * N + x)) match++;
          }
          if (match / (w * h) >= 0.85) for (const i of cells) roundCell[i] = 1;
        }
      }

      pushUndoIfNeeded();
      // Faixa automática (y0..y1) de cada célula da frente, e por onde ela aparece vista do lado e de cima.
      const span0 = new Int16Array(N * N).fill(-1), span1 = new Int16Array(N * N).fill(-2);
      const autoSide = new Uint8Array(N * N), autoTop = new Uint8Array(N * N);
      for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
        if (!F(x, z)) continue;
        const i = z * N + x;
        const partT = Math.min(N, lim || compWidth[i] || straightT);
        const t = roundCell[i] ? Math.max(1, Math.min(N, Math.round(roundRaw[i] * rScale))) : partT;
        const y0 = (N - t) >> 1, y1 = y0 + t - 1;
        span0[i] = y0; span1[i] = y1;
        for (let y = y0; y <= y1; y++) { autoSide[z * N + y] = 1; autoTop[y * N + x] = 1; }
      }
      // Lado/cima desenhados recortam a forma automática onde ela já aparecia (apagar afina sem perder o
      // perfil redondo) e, onde a pintura passa da silhueta automática, a parte cresce reta até ali.
      const occ = new Uint8Array(N * N * N);
      for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
        if (!F(x, z)) continue;
        const i = z * N + x;
        const y0 = span0[i], y1 = span1[i];
        const sd = sideRow[z], td = topCol[x];
        for (let y = 0; y < N; y++) {
          const inAuto = y >= y0 && y <= y1;
          const sideOk = !sd || (S(y, z) > 0 && (inAuto || !autoSide[z * N + y]));
          const topOk = !td || (T(x, y) > 0 && (inAuto || !autoTop[y * N + x]));
          if (sideOk && topOk && (sd || td || inAuto)) occ[(z * N + y) * N + x] = 1;
        }
      }
      const at = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < N && y < N && z < N && occ[(z * N + y) * N + x] === 1;
      const far = 6;
      const run = (x, y, z, dx, dy, dz) => { for (let k = 1; k <= far; k++) if (!at(x + dx * k, y + dy * k, z + dz * k)) return k; return far + 1; };
      let count = 0;
      for (let z = 0; z < N; z++) {
        const L = vol[z];
        L.fill(0);
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          if (!occ[(z * N + y) * N + x]) continue;
          const dF = Math.min(run(x, y, z, 0, 1, 0), run(x, y, z, 0, -1, 0));
          const dS = sideRow[z] ? Math.min(run(x, y, z, 1, 0, 0), run(x, y, z, -1, 0, 0)) : far + 2;
          const dT = topCol[x] ? Math.min(run(x, y, z, 0, 0, 1), run(x, y, z, 0, 0, -1)) : far + 2;
          let c = F(x, z);
          if (dT < dF && dT <= dS) c = T(x, y) || c;
          else if (dS < dF && dS < dT) c = S(y, z) || c;
          L[y * N + x] = c;
          count++;
        }
      }
      voxCache = null;
      return { ok: true, voxels: count, sideRows: sideRow.reduce((a, b) => a + b, 0), topCols: topCol.reduce((a, b) => a + b, 0) };
    }
    // Undo de mudanças de controle (forma, espessura): um passo por gesto, não por valor do slider.
    let viewUndoArmed = false;
    function pushUndoIfNeeded() { if (viewUndoArmed) { viewUndoArmed = false; pushUndo(); } }

    function scheduleViewRebuild() {
      if (viewRebuildPending) return;
      viewRebuildPending = true;
      const go = () => {
        viewRebuildPending = false;
        buildFromViews();
        drawEdit();
        if (typeof drawAll2d === 'function') drawAll2d();
      };
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(go); else setTimeout(go, 0);
    }

    function drawCenterAxis(cs, ox, oy, gridSpan) {
      if (N % 2 === 1) {
        const midCol = (N - 1) >> 1;
        const x0 = midCol * cs + ox;
        eCtx.fillStyle = 'rgba(251, 191, 36, 0.09)';
        eCtx.fillRect(x0, oy, cs, gridSpan);
        eCtx.strokeStyle = 'rgba(251, 191, 36, 0.28)';
        eCtx.lineWidth = 1;
        eCtx.beginPath();
        eCtx.moveTo(x0 + 0.5, oy); eCtx.lineTo(x0 + 0.5, oy + gridSpan);
        eCtx.moveTo(x0 + cs + 0.5, oy); eCtx.lineTo(x0 + cs + 0.5, oy + gridSpan);
        eCtx.stroke();
        return;
      }
      eCtx.strokeStyle = 'rgba(251, 191, 36, 0.28)';
      eCtx.lineWidth = 1;
      eCtx.beginPath();
      eCtx.moveTo(ox + gridSpan / 2, oy); eCtx.lineTo(ox + gridSpan / 2, oy + gridSpan);
      eCtx.stroke();
    }

    function drawViewEdit() {
      const cs = cell();
      const ox = -editPanX, oy = -editPanY;
      const gridSpan = N * cs;
      eCtx.clearRect(0, 0, editCv.width, editCv.height);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        eCtx.fillStyle = ((x + y) & 1) ? '#1F1B19' : '#171412';
        eCtx.fillRect(x * cs + ox, y * cs + oy, cs, cs);
      }
      const buf = viewBuf();
      const ghost = viewGhost();
      const lines = drawnLines();
      for (let row = 0; row < N; row++) {
        const gz = N - 1 - row;
        for (let col = 0; col < N; col++) {
          const idx = gz * N + col;
          const drawn = lines[viewMode === 'top' ? col : gz];
          const v = drawn ? buf[idx] : ghost[idx];
          if (!v) continue;
          eCtx.globalAlpha = drawn ? 1 : 0.4;
          eCtx.fillStyle = pal[v] || '#FFFFFF';
          eCtx.fillRect(col * cs + ox, row * cs + oy, cs, cs);
        }
      }
      eCtx.globalAlpha = 1;
      eCtx.strokeStyle = 'rgba(255,255,255,0.06)';
      eCtx.lineWidth = 1;
      eCtx.beginPath();
      for (let i = 0; i <= N; i++) {
        eCtx.moveTo(i * cs + ox + 0.5, oy); eCtx.lineTo(i * cs + ox + 0.5, oy + gridSpan);
        eCtx.moveTo(ox, i * cs + oy + 0.5); eCtx.lineTo(ox + gridSpan, i * cs + oy + 0.5);
      }
      eCtx.stroke();
      // eixo do meio (simetria na frente/cima, meio da profundidade no lado)
      drawCenterAxis(cs, ox, oy, gridSpan);
      // marca as linhas já esculpidas (lado: por altura, à esquerda; cima: por coluna, embaixo)
      if (viewMode !== 'front') {
        eCtx.fillStyle = '#F59E0B';
        for (let k = 0; k < N; k++) {
          if (!lines[k]) continue;
          if (viewMode === 'side') eCtx.fillRect(ox, (N - 1 - k) * cs + oy + 1, Math.max(2, cs * 0.15), cs - 2);
          else eCtx.fillRect(k * cs + ox + 1, oy + gridSpan - Math.max(2, cs * 0.15), cs - 2, Math.max(2, cs * 0.15));
        }
      }
      if (hover) {
        eCtx.strokeStyle = '#FBBF24';
        eCtx.lineWidth = 2;
        eCtx.strokeRect(hover.x * cs + ox + 1, hover.y * cs + oy + 1, cs - 2, cs - 2);
      }
      const lbl = document.getElementById('mZLabel');
      if (lbl) lbl.textContent = VIEW_TITLES[viewMode];
    }

    function setViewMode(m) {
      viewMode = VIEW_MODES.includes(m) ? m : 'slices';
      const inViews = viewMode !== 'slices';
      document.querySelectorAll('#mViewBar [data-mview]').forEach((b) => b.classList.toggle('active', b.dataset.mview === viewMode));
      const title = document.getElementById('mEditTitle');
      if (title) title.textContent = VIEW_TITLES[viewMode];
      const show = (id, on) => { const el = document.getElementById(id); if (el) el.hidden = !on; };
      show('mSliceCtrls', !inViews);
      show('mSliceCtrls2', !inViews);
      show('mExtrudeRow', !inViews);
      show('mViewCtrls', inViews);
      show('mViewHint', inViews);
      const hint = document.getElementById('mViewHint');
      if (hint) hint.textContent = VIEW_HINTS[viewMode] || '';
      strokeGhost = null;
      hover = null;
      drawEdit();
      return viewMode;
    }
    document.querySelectorAll('#mViewBar [data-mview]').forEach((b) => b.addEventListener('click', () => setViewMode(b.dataset.mview)));
    const viewDepthEl = document.getElementById('mViewDepth');
    const viewThickEl = document.getElementById('mViewThick');
    const viewThickVal = document.getElementById('mViewThickVal');
    const syncThickLabel = () => {
      if (!viewThickEl) return;
      if (viewThickVal) viewThickVal.textContent = viewThickEl.value === '0' ? 'auto (proporcional)' : viewThickEl.value;
      document.querySelectorAll('#mViewThickPresets [data-thick]').forEach((b) => {
        b.classList.toggle('active', b.dataset.thick === String(viewThickEl.value));
      });
    };
    if (viewThickEl) {
      viewThickEl.addEventListener('pointerdown', () => { viewUndoArmed = bufAny(front2D); });
      viewThickEl.addEventListener('keydown', () => { viewUndoArmed = bufAny(front2D); });
      viewThickEl.addEventListener('input', () => { syncThickLabel(); scheduleViewRebuild(); });
      syncThickLabel();
    }
    document.querySelectorAll('#mViewThickPresets [data-thick]').forEach((b) => b.addEventListener('click', () => {
      if (!viewThickEl) return;
      viewUndoArmed = bufAny(front2D);
      viewThickEl.value = b.dataset.thick;
      syncThickLabel();
      scheduleViewRebuild();
    }));
    if (viewDepthEl) viewDepthEl.addEventListener('change', () => { viewUndoArmed = bufAny(front2D); scheduleViewRebuild(); });
    document.querySelectorAll('#mCamBar [data-cam]').forEach((b) => b.addEventListener('click', () => {
      angle = parseFloat(b.dataset.cam) || 0;
      const spin = document.getElementById('mAutoSpin');
      if (spin) spin.checked = false;
      document.querySelectorAll('#mCamBar [data-cam]').forEach((btn) => btn.classList.toggle('active', btn === b));
    }));
    function resetCurrentView() {
      pushUndo();
      viewBuf().fill(0);
      if (viewMode === 'front') { for (let z = 0; z < N; z++) vol[z].fill(0); voxCache = null; }
      else buildFromViews();
      handEdited = true;
      drawEdit();
      if (typeof drawAll2d === 'function') drawAll2d();
      say(viewMode === 'front' ? 'Frente limpa: modelo vazio.' : 'Vista limpa: volta a seguir a forma automática.');
    }
    const viewResetBtn = document.getElementById('mViewResetFace');
    if (viewResetBtn) viewResetBtn.addEventListener('click', resetCurrentView);
