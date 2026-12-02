    // =========================================================================
    // MODELADOR VOXEL (Sprite-Stacking): edita fatias Z, preview 3D, biblioteca
    // Expõe window.StudioModeler para o Studio de Mundo (props personalizados)
    // =========================================================================
    (function initModeler() {
      const view = document.getElementById('modelerView');
      if (!view) return;

      const editCv = document.getElementById('mEditCanvas');
      const eCtx = editCv.getContext('2d');
      const prevCv = document.getElementById('mPreviewCanvas');
      const pCtx = prevCv.getContext('2d');
      const msgEl = document.getElementById('mMsg');

      const DEFAULT_PAL = [
        'rgba(0,0,0,0)', '#F2C9A0', '#4F83C2', '#3E4A6E', '#5B3A22', '#2A2018', '#8A5A2B', '#B07A3C',
        '#3F8F3A', '#6BBF59', '#9AA3A8', '#C9CED2', '#D94F4F', '#F2C94C', '#FFFFFF', '#1B1B1B'
      ];
      const PAL_PRESETS = {
        default: DEFAULT_PAL,
        wood: [
          'rgba(0,0,0,0)', '#2A1810', '#3E2315', '#5B3A22', '#7A4E2D', '#9B663B', '#B97F4B', '#D49E6A',
          '#E7BC8E', '#4A3728', '#6B5340', '#8C7058', '#A8896E', '#C4A688', '#3F6E35', '#689F52'
        ],
        foliage: [
          'rgba(0,0,0,0)', '#143628', '#1B4332', '#2D6A4F', '#40916C', '#52B788', '#74C69D', '#95D5B2',
          '#9D174D', '#DB2777', '#F472B6', '#F9A8D4', '#FCE7F3', '#FACC15', '#5B3A22', '#8A5A2B'
        ],
        stone: [
          'rgba(0,0,0,0)', '#272A30', '#3B4048', '#525864', '#6E7685', '#8C95A6', '#AAB3C2', '#CBD2DF',
          '#E2E8F0', '#5C5852', '#847F77', '#ADA79E', '#CFC9BE', '#3F8F3A', '#6BBF59', '#D97706'
        ],
        character: [
          'rgba(0,0,0,0)', '#F2C9A0', '#D9A173', '#9E6B47', '#5B3A22', '#2A2018', '#1B1B1B', '#FFFFFF',
          '#4F83C2', '#3E4A6E', '#D94F4F', '#8E2B2B', '#3F8F3A', '#F2C94C', '#9333EA', '#94A3A8'
        ],
        pastel: [
          'rgba(0,0,0,0)', '#FFF5EB', '#FDE2E4', '#FAD2E1', '#E2ECE9', '#BEE1E6', '#DFE7FD', '#CDDAFD',
          '#FDE68A', '#FDBA74', '#FCA5A5', '#A7F3D0', '#93C5FD', '#C4B5FD', '#8C6D59', '#3B2219'
        ],
        sweetie16: [
          'rgba(0,0,0,0)', '#1A1C2C', '#5D275D', '#B13E53', '#EF7D57', '#FFCD75', '#A7F070', '#38B764',
          '#257179', '#29366F', '#3B5DC9', '#41A6F6', '#73EFF7', '#F4F4F4', '#94B0C2', '#566C86', '#333C57'
        ],
        pico8: [
          'rgba(0,0,0,0)', '#000000', '#1D2B53', '#7E2553', '#008751', '#AB5236', '#5F574F', '#C2C3C7',
          '#FFF1E8', '#FF004D', '#FFA300', '#FFEC27', '#00E436', '#29ADFF', '#83769C', '#FF77A8', '#FFCCAA'
        ],
        endesga16: [
          'rgba(0,0,0,0)', '#E4A672', '#B86F50', '#743F39', '#3F2832', '#9E2835', '#E53B44', '#FB922B',
          '#FFE762', '#63C64D', '#327345', '#193D3F', '#4F6781', '#AFBFD2', '#FFFFFF', '#2CE8F4', '#0484D1'
        ]
      };
      let pal = DEFAULT_PAL.slice();
      let N = 24;
      let vol = [];
      let front2D = new Uint8Array(N * N);
      let side2D = new Uint8Array(N * N);
      let top2D = new Uint8Array(N * N); // vista de cima: linha do canvas = Y (em cima = fundo), guardada como as outras (r = N-1-linha)
      let curZ = 0;
      let viewMode = 'slices'; // 'slices' = fatias Z; 'front' | 'side' | 'top' = desenhar por vistas (ver 'Desenhar por vistas')
      let tool = 'pencil';
      let curColor = 2;
      let painting = false;
      let hover = null;
      let angle = 0.6;
      let dragRotX = null;
      let voxCache = null;
      let previewZoom = 1.0;
      let editZoom = 1.0;
      let editPanX = 0;
      let editPanY = 0;
      let isPanningEdit = false;
      let panLastX = 0;
      let panLastY = 0;
      let lastPaintCell = null;
      // true quando o modelo foi editado à mão depois da última geração: sliders deixam de regerar sozinhos
      let handEdited = false;
      const customAssets = []; // { key, name, size, pal, slices, kind, solid, hp, dropKey }
      let editingKey = null;   // asset da biblioteca aberto no editor (salvar nele não pede confirmação)
      let lastGen = null;      // receita do último gerador ({ type, opts, seed }); vai junto no asset salvo

      const GRID_MIN = 8, GRID_MAX = 64, GRID_HARD_MAX = 240; // acima de 64: só geradores em escala real (casas, árvores) e modelos abertos/assados
      const clampGrid = (n, max = GRID_MAX) => Math.max(GRID_MIN, Math.min(max, Math.round(Number(n)) || 24));
      function newVolume(size, max = GRID_MAX) {
        N = clampGrid(size, max);
        const sizeEl = document.getElementById('mSize');
        if (sizeEl) sizeEl.value = String(N);
        const oddBtn = document.getElementById('mBtnOdd');
        if (oddBtn) oddBtn.classList.toggle('active', N % 2 === 1);
        vol = Array.from({ length: N }, () => new Uint8Array(N * N));
        front2D = new Uint8Array(N * N);
        side2D = new Uint8Array(N * N);
        top2D = new Uint8Array(N * N);
        curZ = 0;
        editPanX = 0;
        editPanY = 0;
        voxCache = null;
        handEdited = false;
        const zEl = document.getElementById('mZ');
        zEl.max = String(N - 1);
        zEl.value = '0';
      }

      function say(text, ok = true) {
        msgEl.style.color = ok ? '#86EFAC' : '#FCA5A5';
        msgEl.textContent = text;
      }

      // ---------- Desfazer / Refazer (volume + paleta) ----------
      const undoStack = [];
      const redoStack = [];
      const UNDO_MAX = 60;
      let lastUndoTag = '';
      let lastUndoAt = 0;
      const snapState = () => ({ N, vol: vol.map((l) => l.slice()), pal: pal.slice(), front2D: front2D.slice(), side2D: side2D.slice(), top2D: top2D.slice(), handEdited });
      function restoreState(st) {
        if (st.N !== N) newVolume(st.N, GRID_HARD_MAX);
        for (let z = 0; z < N; z++) vol[z].set(st.vol[z]);
        pal = st.pal.slice();
        if (st.front2D) front2D.set(st.front2D);
        if (st.side2D) side2D.set(st.side2D);
        if (st.top2D) top2D.set(st.top2D); else top2D.fill(0);
        handEdited = !!st.handEdited;
        if (typeof drawAll2d === 'function') drawAll2d();
        const sizeEl = document.getElementById('mSize');
        if (sizeEl) sizeEl.value = String(N);
        curColor = Math.min(Math.max(1, curColor), pal.length - 1);
        voxCache = null;
        renderPalette();
        drawEdit();
      }
      // tag: ações repetidas em sequência (ex.: arrastar um slider de gerador) viram um único passo
      function pushUndo(tag = '') {
        const now = Date.now();
        if (tag && tag === lastUndoTag && now - lastUndoAt < 1500) { lastUndoAt = now; return; }
        undoStack.push(snapState());
        const maxSteps = Math.max(N > 128 ? 3 : 8, Math.min(UNDO_MAX, Math.floor(64e6 / (N * N * N + 2 * N * N + 64))));
        while (undoStack.length > maxSteps) undoStack.shift();
        redoStack.length = 0;
        lastUndoTag = tag;
        lastUndoAt = now;
      }
      function undoModel() {
        if (!undoStack.length) { say('Nada para desfazer.', false); return; }
        redoStack.push(snapState());
        restoreState(undoStack.pop());
        lastUndoTag = '';
        say(`Desfeito (${undoStack.length} passo(s) restante(s)).`);
      }
      function redoModel() {
        if (!redoStack.length) { say('Nada para refazer.', false); return; }
        undoStack.push(snapState());
        restoreState(redoStack.pop());
        lastUndoTag = '';
        say('Refeito.');
      }
      if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        window.addEventListener('keydown', (e) => {
          if (!view.classList.contains('show') || !(e.ctrlKey || e.metaKey)) return;
          const t = e.target || {};
          if (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA') return;
          const k = (e.key || '').toLowerCase();
          if (k === 'z' && !e.shiftKey) { e.preventDefault(); undoModel(); }
          else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redoModel(); }
        });
      }
      document.getElementById('btnMUndo')?.addEventListener('click', undoModel);
      document.getElementById('btnMRedo')?.addEventListener('click', redoModel);

      // ---------- Paleta ----------
      function renderPalette() {
        const box = document.getElementById('mPalette');
        box.innerHTML = '';
        pal.forEach((c, i) => {
          const b = document.createElement('button');
          b.className = 'swatch' + (i === 0 ? ' clear' : '') + (i === curColor ? ' sel' : '');
          if (i > 0) b.style.background = c;
          b.title = i === 0 ? 'Transparente' : `Cor ${i}`;
          b.addEventListener('click', () => {
            curColor = i;
            if (i > 0) document.getElementById('mColor').value = c;
            renderPalette();
          });
          box.appendChild(b);
        });
      }
      document.getElementById('mColor').addEventListener('input', (e) => {
        if (curColor === 0) return;
        pal[curColor] = e.target.value;
        voxCache = null;
        renderPalette();
        drawEdit();
      });

      function applyPaletteNext(nextPal, label) {
        if (!Array.isArray(nextPal) || nextPal.length < 2) return;
        pushUndo();
        const doRemap = document.getElementById('mRemapOklab')?.checked;
        if (doRemap && pal.length > 1) {
          const nextLabs = nextPal.map((c, idx) => idx === 0 ? null : rgbToOklab(parseHexRGB(c)));
          const mapIdx = new Uint8Array(pal.length);
          for (let i = 1; i < pal.length; i++) {
            const lab = rgbToOklab(parseHexRGB(pal[i]));
            let best = 1, bestD = Infinity;
            for (let j = 1; j < nextLabs.length; j++) {
              const nl = nextLabs[j];
              const d = (lab[0] - nl[0]) ** 2 + (lab[1] - nl[1]) ** 2 + (lab[2] - nl[2]) ** 2;
              if (d < bestD) { bestD = d; best = j; }
            }
            mapIdx[i] = best;
          }
          for (let z = 0; z < N; z++) {
            const layer = vol[z];
            for (let k = 0; k < layer.length; k++) {
              const v = layer[k];
              if (v > 0 && v < mapIdx.length) layer[k] = mapIdx[v];
            }
          }
        }
        pal = nextPal.slice(0, 36);
        curColor = Math.min(Math.max(1, curColor), pal.length - 1);
        document.getElementById('mColor').value = pal[curColor];
        voxCache = null;
        renderPalette();
        drawEdit();
        say(`Paleta "${label}" aplicada.`);
      }

      const palPresetEl = document.getElementById('mPalPreset');
      if (palPresetEl) {
        palPresetEl.addEventListener('change', () => {
          const next = PAL_PRESETS[palPresetEl.value];
          if (!next) return;
          applyPaletteNext(next, palPresetEl.options[palPresetEl.selectedIndex].textContent);
        });
      }

      const btnLospec = document.getElementById('mBtnLospec');
      if (btnLospec) {
        btnLospec.addEventListener('click', async () => {
          const raw = (document.getElementById('mLospecSlug')?.value || '').trim();
          const slugName = raw.replace(/^https?:\/\/lospec\.com\/palette-list\//i, '').replace(/\.json$/i, '').replace(/[^a-z0-9-]/gi, '').toLowerCase();
          if (!slugName) { say('Digite um slug do Lospec (ex: sweetie-16).', false); return; }
          btnLospec.disabled = true;
          try {
            const res = await fetch(`https://lospec.com/palette-list/${slugName}.json`);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = await res.json();
            if (!Array.isArray(data.colors) || !data.colors.length) throw new Error('Paleta vazia');
            const nextPal = ['rgba(0,0,0,0)', ...data.colors.slice(0, 35).map(h => h.startsWith('#') ? h : '#' + h)];
            applyPaletteNext(nextPal, data.name || slugName);
          } catch (err) {
            say('Erro Lospec: ' + err.message, false);
          } finally {
            btnLospec.disabled = false;
          }
        });
      }

      function parseHexRGB(hex) {
        if (!hex || !hex.startsWith('#') || hex.length < 7) return [200, 200, 200];
        const n = parseInt(hex.slice(1, 7), 16);
        return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
      }
      // ---- OKLab (Björn Ottosson): espaço perceptual para rampas e distância de cor ----
      const srgbToLin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
      const linToSrgb = (c) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
      function rgbToOklab([r8, g8, b8]) {
        const r = srgbToLin(r8), g = srgbToLin(g8), b = srgbToLin(b8);
        const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
        const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
        const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
        return [
          0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
          1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
          0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s
        ];
      }
      function oklabToRgb([L, A, B]) {
        const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
        const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
        const s = (L - 0.0894841775 * A - 1.2914855480 * B) ** 3;
        return [
          linToSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
          linToSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
          linToSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s)
        ];
      }
      const inGamut = (rgb) => rgb.every((v) => v >= -0.5 && v <= 255.5);
      // Rampa estilo pixel art: sombra = mais escura, mais saturada e puxada para o azul/violeta;
      // luz = mais clara, menos saturada e puxada para o amarelo quente. Fora do gamut, reduz o croma.
      const shadeCache = new Map();
      function shadeHex(hex, factor) {
        if (factor === 1) return hex;
        const key = hex + '|' + factor;
        let out = shadeCache.get(key);
        if (out === undefined) {
          out = shadeHexOklab(hex, factor);
          if (shadeCache.size > 4096) shadeCache.clear();
          shadeCache.set(key, out);
        }
        return out;
      }
      function shadeHexOklab(hex, factor) {
        const [L, A, B] = rgbToOklab(parseHexRGB(hex));
        let C = Math.hypot(A, B);
        let h = Math.atan2(B, A);
        const t = Math.min(0.5, Math.abs(factor - 1));
        let L2;
        const target = factor < 1 ? (265 * Math.PI) / 180 : (95 * Math.PI) / 180;
        if (factor < 1) {
          L2 = L * (1 - t * 0.95);
          C *= 1 + t * 0.35;
        } else {
          L2 = L + (1 - L) * Math.min(0.9, t * 1.7);
          C *= 1 - t * 0.55;
        }
        if (C > 0.02) {
          // gira o matiz em direção ao alvo pelo caminho mais curto, até ~40° no máximo
          let dh = target - h;
          dh = Math.atan2(Math.sin(dh), Math.cos(dh));
          h += dh * Math.min(1, t * 1.6) * 0.45;
        }
        let rgb;
        for (let i = 0; i < 12; i++) {
          rgb = oklabToRgb([L2, C * Math.cos(h), C * Math.sin(h)]);
          if (inGamut(rgb)) break;
          C *= 0.85;
        }
        const h2 = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
        return `#${h2(rgb[0])}${h2(rgb[1])}${h2(rgb[2])}`;
      }
      function findOrAddPalColor(hex) {
        const norm = hex.toLowerCase();
        for (let i = 1; i < pal.length; i++) {
          if (String(pal[i]).toLowerCase() === norm) return i;
        }
        if (pal.length < 36) {
          pal.push(hex);
          return pal.length - 1;
        }
        // paleta cheia (36 = limite base-36): cor mais próxima em OKLab (distância perceptual)
        const [tL, tA, tB] = rgbToOklab(parseHexRGB(hex));
        let bestIdx = 1, bestDist = Infinity;
        for (let i = 1; i < pal.length; i++) {
          if (!String(pal[i]).startsWith('#')) continue;
          const [L, A, B] = rgbToOklab(parseHexRGB(pal[i]));
          const d = (L - tL) ** 2 + (A - tA) ** 2 + (B - tB) ** 2;
          if (d < bestDist) { bestDist = d; bestIdx = i; }
        }
        return bestIdx;
      }
      const btnAutoShade = document.getElementById('mBtnAutoShade');
      if (btnAutoShade) {
        btnAutoShade.addEventListener('click', () => {
          let zMin = N, zMax = -1;
          for (let z = 0; z < N; z++) {
            const layer = vol[z];
            for (let i = 0; i < layer.length; i++) {
              if (layer[i] > 0) {
                if (z < zMin) zMin = z;
                if (z > zMax) zMax = z;
                break;
              }
            }
          }
          if (zMax < 0) { say('Modelo vazio: pinte algo antes do Auto-Shading.', false); return; }
          if (zMax === zMin) { say('Pinte em mais de uma camada Z para aplicar Auto-Shading.', false); return; }
          pushUndo();
          const origPal = pal.slice();
          for (let z = zMin; z <= zMax; z++) {
            const t = (z - zMin) / (zMax - zMin);
            const factor = t < 0.33 ? 0.80 : (t > 0.68 ? 1.18 : 1.0);
            if (factor === 1.0) continue;
            const layer = vol[z];
            for (let i = 0; i < layer.length; i++) {
              const v = layer[i];
              if (v > 0 && origPal[v]) {
                layer[i] = findOrAddPalColor(shadeHex(origPal[v], factor));
              }
            }
          }
          voxCache = null;
          handEdited = true;
          renderPalette();
          drawEdit();
          say(`Auto-Shading (Z ${zMin}..${zMax}) aplicado! Paleta com ${pal.length - 1} cores.`);
        });
      }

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

      // ---------- Preview 3D Real da Engine (Sprite-Stacking + silhueta 1px #3B2219 + aro curZ) ----------
      const PREV_LW = 100, PREV_LH = 100;
      let prevLowCv = null, prevLowCtx = null;
      let prevEntCv = null, prevEntCtx = null;
      let prevSilCv = null, prevSilCtx = null;
      let prevSheetModel = null;

      function ensurePreviewBuffers() {
        if (prevLowCv) return;
        const makeOff = (w, h) => {
          const cv = document.createElement('canvas');
          cv.width = w;
          cv.height = h;
          const cx = cv.getContext ? cv.getContext('2d') : null;
          if (cx) cx.imageSmoothingEnabled = false;
          return { cv, cx };
        };
        const low = makeOff(PREV_LW, PREV_LH);
        const ent = makeOff(PREV_LW, PREV_LH);
        const sil = makeOff(PREV_LW, PREV_LH);
        prevLowCv = low.cv; prevLowCtx = low.cx;
        prevEntCv = ent.cv; prevEntCtx = ent.cx;
        prevSilCv = sil.cv; prevSilCtx = sil.cx;
      }

      function rebuildPreviewModel() {
        const top = topUsedLayer();
        if (top < 0) {
          prevSheetModel = null;
          return null;
        }
        const count = top + 1;
        const shadedSlices = [];
        const shadedPal = ['rgba(0,0,0,0)'];
        const shadedMap = new Map();
        const getShadedIdx = (hex) => {
          const key = hex.toLowerCase();
          if (shadedMap.has(key)) return shadedMap.get(key);
          const idx = shadedPal.length;
          shadedPal.push(hex);
          shadedMap.set(key, idx);
          return idx;
        };
        const shColors = [];
        for (let z = 0; z < count; z++) {
          const layer = vol[z];
          const zFrac = count > 1 ? z / (count - 1) : 0.5;
          const zFactor = 0.90 + zFrac * 0.16;
          const rows = [];
          for (let y = 0; y < N; y++) {
            let rowStr = '';
            for (let x = 0; x < N; x++) {
              const v = layer[y * N + x];
              if (v > 0 && pal[v]) {
                const shHex = shadeHex(pal[v], zFactor);
                shColors.push({ z, y, x, shHex });
                rowStr += getShadedIdx(shHex).toString(36);
              } else {
                rowStr += '0';
              }
            }
            rows.push(rowStr);
          }
          shadedSlices.push(rows);
        }
        if (typeof buildSliceSheet === 'function' && shadedPal.length <= 36) {
          const built = buildSliceSheet(shadedSlices, shadedPal);
          if (built && built.count === count && built.sheet && built.w === N) {
            prevSheetModel = built;
            return prevSheetModel;
          }
        }
        const cv = document.createElement('canvas');
        cv.width = N * count;
        cv.height = N;
        const cx = cv.getContext ? cv.getContext('2d') : null;
        if (cx) {
          cx.imageSmoothingEnabled = false;
          for (let i = 0; i < shColors.length; i++) {
            const p = shColors[i];
            cx.fillStyle = p.shHex;
            cx.fillRect(p.z * N + p.x, p.y, 1, 1);
          }
        }
        prevSheetModel = { sheet: cv, count, w: N, h: N };
        return prevSheetModel;
      }

      function stampPreviewSlice(targetCtx, model, sz, lcx, sy, vScale, squash, rotAngle) {
        const ox = model.w / 2;
        const oy = model.h / 2;
        targetCtx.save();
        targetCtx.translate(lcx, sy);
        targetCtx.scale(vScale, squash * vScale);
        targetCtx.rotate(rotAngle);
        drawSlice(targetCtx, model, sz, -ox, -oy);
        targetCtx.restore();
      }

      function setPreviewZoom(z) {
        const v = Number.isFinite(z) ? z : 1.0;
        previewZoom = Math.max(0.4, Math.min(3.0, +v.toFixed(4)));
        const lbl = document.getElementById('mPrevZoomReset');
        if (lbl) lbl.textContent = `${Math.round(previewZoom * 100)}%`;
        return previewZoom;
      }

      prevCv.addEventListener('wheel', (e) => {
        if (e.preventDefault) e.preventDefault();
        if (e.deltaY < 0) setPreviewZoom(previewZoom * 1.12);
        else if (e.deltaY > 0) setPreviewZoom(previewZoom / 1.12);
      }, { passive: false });

      const mPrevZoomOut = document.getElementById('mPrevZoomOut');
      const mPrevZoomReset = document.getElementById('mPrevZoomReset');
      const mPrevZoomIn = document.getElementById('mPrevZoomIn');
      if (mPrevZoomOut) mPrevZoomOut.addEventListener('click', () => setPreviewZoom(previewZoom / 1.15));
      if (mPrevZoomReset) mPrevZoomReset.addEventListener('click', () => setPreviewZoom(1.0));
      if (mPrevZoomIn) mPrevZoomIn.addEventListener('click', () => setPreviewZoom(previewZoom * 1.15));

      function selectZFromPreviewEvent(e) {
        const r = prevCv.getBoundingClientRect();
        if (!r || !r.height) return curZ;
        const H = prevCv.height || 300;
        const py = ((e.clientY - r.top) / r.height) * H;
        const drawH = H * previewZoom;
        const dy = (H - drawH) / 2;
        const lBaseY = PREV_LH * 0.78;
        const vScale = 40 / N;
        const zStep = vScale * 0.95;
        const lyClick = ((py - dy) / drawH) * PREV_LH;
        const zPick = Math.max(0, Math.min(N - 1, Math.round((lBaseY - lyClick) / zStep)));
        setZ(zPick);
        say(`Camada Z=${zPick} selecionada pelo Preview 3D.`);
        return zPick;
      }

      prevCv.addEventListener('pointerdown', (e) => {
        if (e.altKey) {
          if (e.preventDefault) e.preventDefault();
          selectZFromPreviewEvent(e);
          return;
        }
        dragRotX = e.clientX;
        if (prevCv.setPointerCapture) prevCv.setPointerCapture(e.pointerId);
      });
      prevCv.addEventListener('dblclick', (e) => {
        if (e.preventDefault) e.preventDefault();
        selectZFromPreviewEvent(e);
      });
      prevCv.addEventListener('pointermove', (e) => {
        if (dragRotX === null) return;
        angle -= (e.clientX - dragRotX) * 0.012;
        dragRotX = e.clientX;
        document.querySelectorAll('#mCamBar [data-cam].active').forEach((btn) => btn.classList.remove('active'));
      });
      prevCv.addEventListener('pointerup', (e) => {
        dragRotX = null;
        if (e && e.pointerId !== undefined && prevCv.releasePointerCapture) {
          try { prevCv.releasePointerCapture(e.pointerId); } catch (_) {}
        }
      });
      prevCv.addEventListener('pointercancel', () => { dragRotX = null; });

      function drawPreview(now) {
        if (!view.classList.contains('show')) return;
        if (document.getElementById('mAutoSpin')?.checked && dragRotX === null) angle += 0.012;
        if (!voxCache) {
          voxCache = true; // volume mudou: refaz a folha do preview
          prevSheetModel = null;
        }
        const model = prevSheetModel || rebuildPreviewModel();
        ensurePreviewBuffers();

        const W = prevCv.width, H = prevCv.height;
        const squash = 0.5;
        const cosA = Math.cos(angle), sinA = Math.sin(angle);
        const lcx = PREV_LW / 2;
        const lBaseY = PREV_LH * 0.78;
        const vScale = 40 / N;
        const zStep = vScale * 0.95;

        const drawW = W * previewZoom;
        const drawH = H * previewZoom;
        const dx = (W - drawW) / 2;
        const dy = (H - drawH) / 2;
        const toScreenX = (lx) => dx + (lx / PREV_LW) * drawW;
        const toScreenY = (ly) => dy + (ly / PREV_LH) * drawH;
        const kScreen = vScale * (drawW / PREV_LW);

        pCtx.clearRect(0, 0, W, H);

        // Chão
        pCtx.fillStyle = 'rgba(255,255,255,0.05)';
        pCtx.beginPath();
        pCtx.ellipse(toScreenX(lcx), toScreenY(lBaseY + 2), N * kScreen * 0.60, N * kScreen * 0.60 * squash, 0, 0, Math.PI * 2);
        pCtx.fill();

        if (document.getElementById('mRefHuman')?.checked) {
          const hx = toScreenX(lcx) - N * kScreen * 0.78;
          const hyBot = toScreenY(lBaseY);
          const hPx = 28 * (zStep * (drawH / PREV_LH));
          const wPx = 8 * kScreen;
          pCtx.fillStyle = 'rgba(148,163,184,0.45)';
          pCtx.fillRect(hx, hyBot - hPx, wPx, hPx);
          pCtx.fillStyle = 'rgba(203,213,225,0.7)';
          pCtx.font = '10px sans-serif';
          pCtx.fillText('28u', hx, hyBot - hPx - 3);
        }

        if (model && prevEntCtx && prevSilCtx && prevLowCtx) {
          prevEntCtx.globalCompositeOperation = 'source-over';
          prevEntCtx.clearRect(0, 0, PREV_LW, PREV_LH);
          const totalPy = Math.max(1, Math.ceil(model.count * zStep));
          for (let pz = 0; pz < totalPy; pz++) {
            const sz = Math.min(model.count - 1, Math.floor(pz / zStep));
            stampPreviewSlice(prevEntCtx, model, sz, lcx, Math.round(lBaseY - pz), vScale, squash, angle);
          }

          // Contorno externo único 1px (#3B2219) por dilatação 4-vizinhos (idêntico à engine 04-renderer.js)
          prevSilCtx.globalCompositeOperation = 'source-over';
          prevSilCtx.clearRect(0, 0, PREV_LW, PREV_LH);
          prevSilCtx.drawImage(prevEntCv, 0, 0);
          prevSilCtx.globalCompositeOperation = 'source-in';
          prevSilCtx.fillStyle = '#3B2219';
          prevSilCtx.fillRect(0, 0, PREV_LW, PREV_LH);
          prevSilCtx.globalCompositeOperation = 'source-over';

          prevLowCtx.clearRect(0, 0, PREV_LW, PREV_LH);
          prevLowCtx.drawImage(prevSilCv, -1, 0);
          prevLowCtx.drawImage(prevSilCv, 1, 0);
          prevLowCtx.drawImage(prevSilCv, 0, -1);
          prevLowCtx.drawImage(prevSilCv, 0, 1);
          prevLowCtx.drawImage(prevEntCv, 0, 0);

          pCtx.imageSmoothingEnabled = false;
          pCtx.drawImage(prevLowCv, dx, dy, drawW, drawH);
        }

        // Aro luminoso da camada Z atual (plano rotacionado amarelo #FBBF24)
        const halfN = N / 2;
        const corners = [
          [-halfN, -halfN],
          [halfN, -halfN],
          [halfN, halfN],
          [-halfN, halfN]
        ];
        const ringPts = corners.map(([mx, my]) => {
          const rx = mx * cosA - my * sinA;
          const ry = mx * sinA + my * cosA;
          return {
            x: toScreenX(lcx + rx * vScale),
            y: toScreenY(lBaseY + ry * vScale * squash - curZ * zStep)
          };
        });
        pCtx.save();
        pCtx.fillStyle = 'rgba(251, 191, 36, 0.08)';
        pCtx.strokeStyle = '#FBBF24';
        pCtx.lineWidth = 1.5;
        if (typeof pCtx.setLineDash === 'function') pCtx.setLineDash([4, 3]);
        pCtx.beginPath();
        pCtx.moveTo(ringPts[0].x, ringPts[0].y);
        for (let i = 1; i < ringPts.length; i++) pCtx.lineTo(ringPts[i].x, ringPts[i].y);
        pCtx.closePath();
        pCtx.fill();
        pCtx.stroke();
        if (typeof pCtx.setLineDash === 'function') pCtx.setLineDash([]);
        pCtx.fillStyle = '#FDE68A';
        pCtx.font = 'bold 10px sans-serif';
        pCtx.fillText(`Z=${curZ}`, Math.min(W - 34, ringPts[2].x + 4), Math.max(12, Math.min(H - 6, ringPts[2].y)));
        pCtx.restore();
      }
      (function loop(now) {
        drawPreview(now);
        if (typeof requestAnimationFrame === 'function') requestAnimationFrame(loop);
      })();

      // ---------- Biblioteca / import / export ----------
      function topUsedLayer() {
        for (let z = N - 1; z >= 0; z--) {
          const layer = vol[z];
          for (let i = 0; i < layer.length; i++) if (layer[i] > 0) return z;
        }
        return -1;
      }

      function currentSlices() {
        const top = topUsedLayer();
        if (top < 0) return null;
        const slices = [];
        for (let z = 0; z <= top; z++) {
          const rows = [];
          for (let y = 0; y < N; y++) {
            let s = '';
            for (let x = 0; x < N; x++) s += vol[z][y * N + x].toString(36);
            rows.push(s);
          }
          slices.push(rows);
        }
        return slices;
      }

      function slug(name) {
        return String(name || 'modelo')
          .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
          .toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '') || 'modelo';
      }

      const KIND_ICONS = {
        decor: '🧱',
        solid: '🧊',
        destructible: '🪓',
        pickable: '🎒',
        foliage: '🌿',
        fire: '🔥',
        avatar: '🧍'
      };

      function syncAvatarOption(a, isAvatar) {
        const avSel = document.getElementById('avatarSelect');
        if (!avSel) return;
        let opt = avSel.querySelector ? avSel.querySelector(`option[value="${a.key}"]`) : null;
        if (!opt && avSel.options) {
          for (let oi = 0; oi < avSel.options.length; oi++) {
            if (avSel.options[oi] && avSel.options[oi].value === a.key) { opt = avSel.options[oi]; break; }
          }
        }
        if (isAvatar) {
          if (!opt && typeof document.createElement === 'function') {
            opt = document.createElement('option');
            opt.value = a.key;
            if (avSel.appendChild) avSel.appendChild(opt);
            else if (Array.isArray(avSel.options)) avSel.options.push(opt);
          }
          if (opt) opt.textContent = `🧍 ${a.name}`;
        } else if (opt) {
          if (opt.remove) opt.remove();
          else if (opt.parentNode && opt.parentNode.removeChild) opt.parentNode.removeChild(opt);
        }
      }

      function addAssetButton(a) {
        const grid = document.getElementById('customAssetGrid');
        if (!grid) return;
        document.getElementById('customAssetEmpty').style.display = 'none';
        const kind = a.kind || a.category || (a.solid ? 'solid' : 'decor');
        const label = a.name;
        const existing = grid.querySelector(`[data-tool="prop_${a.key}"]`);
        if (existing) {
          existing.textContent = label;
          return;
        }
        const b = document.createElement('button');
        b.className = 'tool-btn';
        b.dataset.tool = 'prop_' + a.key;
        b.textContent = label;
        grid.appendChild(b);
      }

      // Raio real ocupado (em voxels, a partir do centro da grade) e cores ordenadas por uso.
      function analyzeSlices(slices, size) {
        const c = (size - 1) / 2;
        let r2 = 0;
        const counts = new Map();
        for (const rows of slices) {
          for (let y = 0; y < rows.length; y++) {
            const row = typeof decodeRLERow === 'function' ? decodeRLERow(rows[y]) : rows[y];
            for (let x = 0; x < row.length; x++) {
              const v = parseInt(row[x], 36);
              if (!v) continue;
              counts.set(v, (counts.get(v) || 0) + 1);
              const d2 = (x - c) * (x - c) + (y - c) * (y - c);
              if (d2 > r2) r2 = d2;
            }
          }
        }
        return {
          radius: Math.sqrt(r2) + 0.5,
          colorsByUse: [...counts.entries()].sort((p, q) => q[1] - p[1]).map(([i]) => i),
          foot: baseFootprint(slices)
        };
      }

      // Pegada da base (30% de baixo das camadas): caixa ocupada em coordenadas locais do desenho
      // (voxel x ocupa [x − ⌊w/2⌋, x + 1 − ⌊w/2⌋]) e quanto da caixa está cheio.
      function baseFootprint(slices) {
        const count = slices.length;
        if (!count) return null;
        const h = slices[0].length;
        const first = typeof decodeRLERow === 'function' ? decodeRLERow(slices[0][0]) : slices[0][0];
        const w = first.length;
        const top = Math.max(1, Math.min(count, Math.ceil(count * 0.3)));
        const mask = new Uint8Array(w * h);
        for (let z = 0; z < top; z++) {
          const rows = slices[z];
          for (let y = 0; y < h; y++) {
            const row = typeof decodeRLERow === 'function' ? decodeRLERow(rows[y]) : rows[y];
            for (let x = 0; x < w; x++) if (row[x] !== '0' && parseInt(row[x], 36) > 0) mask[y * w + x] = 1;
          }
        }
        let x0 = w, x1 = -1, y0 = h, y1 = -1, n = 0;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          if (!mask[y * w + x]) continue;
          n++;
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
        if (!n) return null;
        const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
        const ox = Math.floor(w / 2), oy = Math.floor(h / 2);
        return {
          halfW: bw / 2, halfD: bh / 2,
          cx: (x0 + x1 + 1) / 2 - ox, cy: (y0 + y1 + 1) / 2 - oy,
          fill: n / (bw * bh)
        };
      }

      // pontos de interação por modelo (preenchidos pela receita do gerador; módulos podem pôr os seus)
      window.INTERACT_META = window.INTERACT_META || {};
      // Só o modelo e os metadados do mundo (colisor, sombra, vento, destruição): usado por assets e por variantes de grupo
      function registerModelMeta(a) {
        const ip = interactPointsOf(a.gen);
        if (ip) window.INTERACT_META[a.key] = ip; else if (!a.keepInteract) delete window.INTERACT_META[a.key];
        const kind = a.kind || a.category || (a.solid ? 'solid' : 'decor');
        const model = buildSliceSheet(a.slices, a.pal);
        const shape = analyzeSlices(a.slices, a.size);
        propModels[a.key] = model;
        const colors = shape.colorsByUse.map((i) => (a.pal || [])[i]).filter((c) => c && !c.startsWith('rgba')).slice(0, 4);
        const leafColors = colors.length ? colors : ['#6BBF59', '#3F8F3A'];
        const isSolid = kind === 'solid' || kind === 'destructible' || kind === 'fire';
        // sólido retangular (casa, muro, caixa) ou comprido usa caixa orientada pela pegada da base;
        // redondo/irregular segue no círculo
        const f = shape.foot;
        const boxy = isSolid && f && Math.max(f.halfW, f.halfD) >= 4
          && (f.fill >= 0.86 || Math.max(f.halfW, f.halfD) / Math.max(0.5, Math.min(f.halfW, f.halfD)) >= 1.25);
        const box = boxy ? {
          halfW: Math.max(1, f.halfW - 0.5), halfD: Math.max(1, f.halfD - 0.5), offX: f.cx, offY: f.cy
        } : {};
        PROP_COLLIDER_META[a.key] = {
          ...box,
          mode: boxy ? 'box' : (isSolid ? 'solid' : 'none'),
          // mesma proporção de antes (0.6 / 0.7 / 0.5 do meio-lado), mas sobre o tamanho REAL do modelo
          r: Math.max(3, shape.radius * 0.6),
          h: a.slices.length,
          shadowR: Math.max(3, shape.radius * (isSolid ? 0.7 : 0.5)),
          pickable: kind === 'pickable',
          isFire: kind === 'fire'
        };
        if (kind === 'destructible' && typeof DESTRUCTIBLE_META !== 'undefined') {
          DESTRUCTIBLE_META[a.key] = {
            mode: 'crumble',
            hp: Math.max(1, parseInt(a.hp, 10) || 3),
            zCut: Math.max(1, Math.floor(a.slices.length * 0.25)),
            drops: a.drops !== undefined ? a.drops : 2,
            dropKey: a.dropKey || 'stone_chunk',
            bestTool: 'none',
            colors: leafColors
          };
        } else if (typeof DESTRUCTIBLE_META !== 'undefined') {
          delete DESTRUCTIBLE_META[a.key];
        }
        if (kind === 'foliage' && typeof FOLIAGE_META !== 'undefined') {
          FOLIAGE_META[a.key] = {
            isFoliage: true,
            rigidity: 0.22,
            windScale: 3.0,
            pushRadius: Math.max(10, shape.radius * 1.2),
            pushStrength: 6.0,
            leafColors
          };
        } else if (typeof FOLIAGE_META !== 'undefined') {
          delete FOLIAGE_META[a.key];
        }
        return { model, kind, isSolid };
      }

      function registerAsset(a) {
        const { model, kind, isSolid } = registerModelMeta(a);
        if (typeof window !== 'undefined') {
          window.customAvatarModels = window.customAvatarModels || {};
          if (kind === 'avatar') window.customAvatarModels[a.key] = model;
          else delete window.customAvatarModels[a.key];
        }
        syncAvatarOption(a, kind === 'avatar');
        const saved = { ...a, kind, category: kind, solid: isSolid };
        const i = customAssets.findIndex((x) => x.key === a.key);
        if (i >= 0) customAssets[i] = saved; else customAssets.push(saved);
        addAssetButton(saved);
      }

      // Troca de projeto: remove todos os assets do projeto anterior (modelos, metadados, botões, avatares).
      function clearAssets() {
        for (const a of customAssets) {
          delete propModels[a.key];
          delete PROP_COLLIDER_META[a.key];
          if (typeof DESTRUCTIBLE_META !== 'undefined') delete DESTRUCTIBLE_META[a.key];
          if (typeof FOLIAGE_META !== 'undefined') delete FOLIAGE_META[a.key];
          if (typeof window !== 'undefined' && window.customAvatarModels) delete window.customAvatarModels[a.key];
          syncAvatarOption(a, false);
          const grid = document.getElementById('customAssetGrid');
          const btn = grid && grid.querySelector ? grid.querySelector(`[data-tool="prop_${a.key}"]`) : null;
          if (btn && btn.remove) btn.remove();
        }
        customAssets.length = 0;
        editingKey = null;
        const empty = document.getElementById('customAssetEmpty');
        if (empty) empty.style.display = '';
      }

      const kindSel = document.getElementById('mKind');
      const destrOptsEl = document.getElementById('mDestrOpts');
      if (kindSel && destrOptsEl) {
        kindSel.addEventListener('change', () => {
          destrOptsEl.style.display = kindSel.value === 'destructible' ? 'flex' : 'none';
        });
      }

      document.getElementById('mBtnSave').addEventListener('click', () => {
        const slices = currentSlices();
        if (!slices) { say('Modelo vazio: pinte alguma coisa antes de salvar.', false); return; }
        const name = document.getElementById('mName').value.trim() || 'modelo';
        const key = 'custom_' + slug(name);
        const existing = customAssets.find((x) => x.key === key);
        if (existing && key !== editingKey && !confirm(`Já existe "${existing.name}" na biblioteca. Substituir?`)) return;
        const kind = kindSel.value;
        const hp = parseInt(document.getElementById('mHp')?.value || '3', 10) || 3;
        const dropKey = document.getElementById('mDropKey')?.value || 'stone_chunk';
        editingKey = key;
        registerAsset({
          gen: handEdited || !lastGen ? null : lastGen,
          key, name, size: N, pal: pal.slice(), slices,
          kind, solid: kind === 'solid' || kind === 'destructible' || kind === 'fire',
          hp, drops: 2, dropKey
        });
        say(`"${name}" (${kind}) salvo na biblioteca (${slices.length} camadas). ${kind === 'avatar' ? 'Selecione em Avatar de Teste na aba 🌍 Mundo!' : 'Use na aba 🌍 Mundo → Meus Modelos.'}`);
      });

      // ---------- Geradores Procedurais (100% SDF + mulberry32) ----------
      function makeRng(seed) {
        if (typeof mulberry32 === 'function') return mulberry32(seed >>> 0);
        let t = seed >>> 0;
        return () => {
          t = (t + 0x6D2B79F5) | 0;
          let r = Math.imul(t ^ (t >>> 15), 1 | t);
          r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
          return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
        };
      }

      function applyPresetAndKind(presetKey, kindVal, suggestedName, dropKey) {
        const nextPal = PAL_PRESETS[presetKey] || DEFAULT_PAL;
        pal = nextPal.slice();
        if (palPresetEl) palPresetEl.value = presetKey;
        if (kindSel) kindSel.value = kindVal;
        if (destrOptsEl) destrOptsEl.style.display = kindVal === 'destructible' ? 'flex' : 'none';
        if (dropKey && document.getElementById('mDropKey')) document.getElementById('mDropKey').value = dropKey;
        if (suggestedName && document.getElementById('mName')) document.getElementById('mName').value = suggestedName;
        curColor = Math.min(Math.max(1, curColor), pal.length - 1);
        const colEl = document.getElementById('mColor');
        if (colEl && pal[curColor]) colEl.value = pal[curColor];
      }

      const bindRangeLabel = (id, valId, suffix = '') => {
        const el = document.getElementById(id);
        const out = document.getElementById(valId);
        if (!el) return;
        const sync = () => { if (out) out.textContent = String(el.value) + suffix; };
        el.addEventListener('input', sync);
        el.addEventListener('change', sync);
        sync();
      };

      function centerAndGroundVolume() {
        let minX = N, maxX = -1, minY = N, maxY = -1, minZ = N, maxZ = -1;
        for (let z = 0; z < N; z++) {
          const layer = vol[z];
          for (let y = 0; y < N; y++) {
            for (let x = 0; x < N; x++) {
              if (layer[y * N + x] > 0) {
                if (x < minX) minX = x; if (x > maxX) maxX = x;
                if (y < minY) minY = y; if (y > maxY) maxY = y;
                if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
              }
            }
          }
        }
        if (maxZ < 0) return;
        const shiftX = Math.round((N - 1) / 2 - (minX + maxX) / 2);
        const shiftY = Math.round((N - 1) / 2 - (minY + maxY) / 2);
        const shiftZ = -minZ;
        if (shiftX === 0 && shiftY === 0 && shiftZ === 0) return;
        const nextVol = Array.from({ length: N }, () => new Uint8Array(N * N));
        for (let z = minZ; z <= maxZ; z++) {
          const nz = z + shiftZ;
          if (nz < 0 || nz >= N) continue;
          const src = vol[z], dst = nextVol[nz];
          for (let y = minY; y <= maxY; y++) {
            const ny = y + shiftY;
            if (ny < 0 || ny >= N) continue;
            for (let x = minX; x <= maxX; x++) {
              const nx = x + shiftX;
              if (nx < 0 || nx >= N) continue;
              const v = src[y * N + x];
              if (v > 0) dst[ny * N + nx] = v;
            }
          }
        }
        for (let z = 0; z < N; z++) vol[z].set(nextVol[z]);
      }

      function setUiKindAndName(kindVal, suggestedName, dropKey) {
        if (kindSel) kindSel.value = kindVal;
        if (destrOptsEl) destrOptsEl.style.display = kindVal === 'destructible' ? 'flex' : 'none';
        if (dropKey && document.getElementById('mDropKey')) document.getElementById('mDropKey').value = dropKey;
        if (suggestedName && document.getElementById('mName')) document.getElementById('mName').value = suggestedName;
        curColor = Math.min(Math.max(1, curColor), pal.length - 1);
        const colEl = document.getElementById('mColor');
        if (colEl && pal[curColor]) colEl.value = pal[curColor];
      }

      // Sliders/cores dos geradores regeram ao vivo, mas nunca por cima de edição manual.
      function liveRegen(fn) {
        return () => {
          if (handEdited) {
            say('✋ Modelo editado à mão: o ajuste não regera sozinho. Clique em ⚡ Gerar / Atualizar para aplicar (Ctrl+Z desfaz).', false);
            return;
          }
          fn();
        };
      }

      // ---------- Construtor Modular de Personagens, Bichos (2 e 4 patas, Dino, Lagarto) & Equips Soltos ----------
      bindRangeLabel('mCharLegH', 'mCharLegHVal');
      bindRangeLabel('mCharTorsoW', 'mCharTorsoWVal');
      bindRangeLabel('mCharHeadS', 'mCharHeadSVal');

      let charSeed = 1;
      function getCharUiOpts() {
        return {
          charType: document.getElementById('mCharType')?.value || 'humanoid',
          legH: parseInt(document.getElementById('mCharLegH')?.value || '6', 10) || 6,
          torsoW: parseInt(document.getElementById('mCharTorsoW')?.value || '6', 10) || 6,
          headS: parseInt(document.getElementById('mCharHeadS')?.value || '6', 10) || 6,
          partMode: document.getElementById('mCharPartMode')?.value || 'full',
          headStyle: document.getElementById('mCharHead')?.value || 'short_hair',
          hatStyle: document.getElementById('mCharHat')?.value || 'none',
          torsoStyle: document.getElementById('mCharTorso')?.value || 'shirt',
          legsStyle: document.getElementById('mCharLegs')?.value || 'pants',
          backStyle: document.getElementById('mCharBack')?.value || 'none',
          rhandStyle: document.getElementById('mCharRHand')?.value || 'none',
          lhandStyle: document.getElementById('mCharLHand')?.value || 'none',
          colSkin: document.getElementById('mCharColSkin')?.value || '#F2C9A0',
          colHair: document.getElementById('mCharColHair')?.value || '#5B3A22',
          colShirt: document.getElementById('mCharColShirt')?.value || '#3B82F6',
          colPants: document.getElementById('mCharColPants')?.value || '#374151',
          colArmor: document.getElementById('mCharColArmor')?.value || '#9CA3AF',
          colEquip: document.getElementById('mCharColEquip')?.value || '#F59E0B'
        };
      }

      function generateCharacter(arg1 = {}, arg2, arg3) {
        const ui = getCharUiOpts();
        let opts, seed;
        if (typeof arg1 === 'string') {
          opts = { ...ui, charType: arg1, headStyle: arg2 ?? ui.headStyle };
          seed = arg3 ?? charSeed;
        } else {
          opts = { ...ui, ...(arg1 || {}) };
          seed = arg2 ?? charSeed;
        }
        pushUndo('gen-char');
        editingKey = null; // modelo novo: não é mais o asset aberto da biblioteca
        const charType = String(opts.charType || 'humanoid');
        const partMode = String(opts.partMode || 'full');
        const legH = Math.max(3, Math.min(9, parseInt(opts.legH, 10) || 6));
        const torsoW = Math.max(4, Math.min(10, parseInt(opts.torsoW, 10) || 6));
        const headS = Math.max(4, Math.min(10, parseInt(opts.headS, 10) || 6));

        const headStyle = String(opts.headStyle || 'short_hair');
        const hatStyle = String(opts.hatStyle || 'none');
        const torsoStyle = String(opts.torsoStyle || 'shirt');
        const legsStyle = String(opts.legsStyle || 'pants');
        const backStyle = String(opts.backStyle || 'none');
        const rhandStyle = String(opts.rhandStyle || 'none');
        const lhandStyle = String(opts.lhandStyle || 'none');

        const cSkin = opts.colSkin || '#F2C9A0';
        const cHair = opts.colHair || '#5B3A22';
        const cShirt = opts.colShirt || '#3B82F6';
        const cPants = opts.colPants || '#374151';
        const cArmor = opts.colArmor || '#9CA3AF';
        const cEquip = opts.colEquip || '#F59E0B';
        const cHatArmor = opts.hatColArmor || cArmor;
        const cHatEquip = opts.hatColEquip || cEquip;
        const cBackArmor = opts.backColArmor || cArmor;
        const cBackEquip = opts.backColEquip || cEquip;

        // Paleta modular sombreada (claro/médio/escuro por parte)
        // 1..3 Skin | 4..6 Hair | 7..9 Shirt | 10..12 Pants | 13..15 Armor | 16..18 Equip | 19 Eye | 20 White | 21 Boots/Leather | 22 Wood | 23 Glow/Gem
        pal = [
          'rgba(0,0,0,0)',
          shadeHex(cSkin, 0.78), cSkin, shadeHex(cSkin, 1.18),
          shadeHex(cHair, 0.75), cHair, shadeHex(cHair, 1.22),
          shadeHex(cShirt, 0.76), cShirt, shadeHex(cShirt, 1.20),
          shadeHex(cPants, 0.76), cPants, shadeHex(cPants, 1.22),
          shadeHex(cArmor, 0.75), cArmor, shadeHex(cArmor, 1.24),
          shadeHex(cEquip, 0.76), cEquip, shadeHex(cEquip, 1.25),
          '#1B1B1B', '#FFFFFF', '#2A2018', '#7A4E2D', '#38BDF8',
          // 24..35: rampas próprias de cabeça (elmo/chapéu) e costas (capa/mochila/asas) — peças vestidas mantêm a cor
          shadeHex(cHatArmor, 0.75), cHatArmor, shadeHex(cHatArmor, 1.24),
          shadeHex(cHatEquip, 0.76), cHatEquip, shadeHex(cHatEquip, 1.25),
          shadeHex(cBackArmor, 0.75), cBackArmor, shadeHex(cBackArmor, 1.24),
          shadeHex(cBackEquip, 0.76), cBackEquip, shadeHex(cBackEquip, 1.25)
        ];
        if (palPresetEl) palPresetEl.value = 'character';

        const SKIN_D = 1, SKIN = 2, SKIN_L = 3;
        const HAIR_D = 4, HAIR = 5, HAIR_L = 6;
        const SHIRT_D = 7, SHIRT = 8, SHIRT_L = 9;
        const PANTS_D = 10, PANTS = 11, PANTS_L = 12;
        const ARMOR_D = 13, ARMOR = 14, ARMOR_L = 15;
        const EQUIP_D = 16, EQUIP = 17, EQUIP_L = 18;
        const EYE = 19, WHITE = 20, BOOT = 21, WOOD = 22, GLOW = 23;
        const HAT = { ARMOR_D: 24, ARMOR: 25, ARMOR_L: 26, EQUIP_D: 27, EQUIP: 28, EQUIP_L: 29 };
        const BACK = { ARMOR_D: 30, ARMOR: 31, ARMOR_L: 32, EQUIP_D: 33, EQUIP: 34, EQUIP_L: 35 };

        for (let z = 0; z < N; z++) vol[z].fill(0);
        const s = N / 24;
        const cx = (N - 1) / 2;
        const cy = (N - 1) / 2;

        const putL = (lx, ly, lz, col) => {
          if (!col) return;
          const ix = Math.round(cx + lx * s);
          const iy = Math.round(cy + ly * s);
          const iz = Math.round(lz * s);
          if (ix < 0 || ix >= N || iy < 0 || iy >= N || iz < 0 || iz >= N) return;
          vol[iz][iy * N + ix] = col;
        };
        const boxL = (x0, x1, y0, y1, z0, z1, fn) => {
          const ix0 = Math.max(0, Math.floor(cx + x0 * s)), ix1 = Math.min(N - 1, Math.ceil(cx + x1 * s));
          const iy0 = Math.max(0, Math.floor(cy + y0 * s)), iy1 = Math.min(N - 1, Math.ceil(cy + y1 * s));
          const iz0 = Math.max(0, Math.floor(z0 * s)), iz1 = Math.min(N - 1, Math.ceil(z1 * s));
          for (let iz = iz0; iz <= iz1; iz++) {
            const lz = iz / s;
            for (let iy = iy0; iy <= iy1; iy++) {
              const ly = (iy - cy) / s;
              for (let ix = ix0; ix <= ix1; ix++) {
                const lx = (ix - cx) / s;
                if (lx >= x0 - 0.15 && lx <= x1 + 0.15 && ly >= y0 - 0.15 && ly <= y1 + 0.15 && lz >= z0 - 0.15 && lz <= z1 + 0.15) {
                  const v = typeof fn === 'function' ? fn(lx, ly, lz) : fn;
                  if (v > 0) vol[iz][iy * N + ix] = v;
                }
              }
            }
          }
        };
        const ellipL = (ox, oy, oz, rx, ry, rz, fn) => {
          const ix0 = Math.max(0, Math.floor(cx + (ox - rx) * s)), ix1 = Math.min(N - 1, Math.ceil(cx + (ox + rx) * s));
          const iy0 = Math.max(0, Math.floor(cy + (oy - ry) * s)), iy1 = Math.min(N - 1, Math.ceil(cy + (oy + ry) * s));
          const iz0 = Math.max(0, Math.floor((oz - rz) * s)), iz1 = Math.min(N - 1, Math.ceil((oz + rz) * s));
          for (let iz = iz0; iz <= iz1; iz++) {
            const lz = iz / s;
            for (let iy = iy0; iy <= iy1; iy++) {
              const ly = (iy - cy) / s;
              for (let ix = ix0; ix <= ix1; ix++) {
                const lx = (ix - cx) / s;
                const d = ((lx - ox) / rx) ** 2 + ((ly - oy) / ry) ** 2 + ((lz - oz) / rz) ** 2;
                if (d <= 1.04) {
                  const v = typeof fn === 'function' ? fn(lx, ly, lz, d) : fn;
                  if (v > 0) vol[iz][iy * N + ix] = v;
                }
              }
            }
          }
        };

        // Âncoras anatômicas parametrizadas por arquétipo e sliders de forma
        const rawTorsoHalfW = torsoW * 0.56;
        const isDwarf = charType === 'dwarf';
        const isChibi = charType === 'chibi';
        const isBipedBeast = charType === 'biped_beast';
        const isLizard = charType === 'lizard';
        const isQuad = charType === 'quadruped';
        const isMonster = charType === 'monster';

        const legTopRaw = isChibi ? Math.max(2.5, legH * 0.65)
          : (isDwarf ? Math.max(2.5, legH * 0.72)
          : (isLizard ? Math.max(1.8, legH * 0.42)
          : (isQuad ? Math.max(3.0, legH * 0.78)
          : (isBipedBeast ? Math.max(2.8, legH * 0.75) : legH))));
        const torsoHRaw = isChibi ? 4.8 : (isDwarf ? 6.0 : (isBipedBeast ? 5.8 : (isLizard ? 3.8 : (isQuad ? 4.8 : (isMonster ? 8.2 : 6.4)))));
        const headHRaw = isChibi ? headS * 1.32 : (isBipedBeast ? headS * 0.85 : (isLizard ? headS * 0.68 : (isQuad ? headS * 0.88 : headS * 0.94)));
        const totalRaw = legTopRaw + torsoHRaw + headHRaw;
        const vFit = totalRaw > 20.5 ? 20.5 / totalRaw : 1.0;

        const legTop = legTopRaw * vFit;
        const torsoH = torsoHRaw * vFit;
        const torsoTop = legTop + torsoH;
        const headH = headHRaw * vFit;
        let headTopZ = Math.min(22.2, torsoTop + headH);
        let headCenterZ = (torsoTop + headTopZ) * 0.5;

        const torsoHalfW = rawTorsoHalfW * (isDwarf ? 1.18 : (isMonster ? 1.32 : (isChibi ? 0.92 : 1.0)));
        const torsoDepth = isDwarf ? 2.4 : (isMonster ? 3.2 : (isBipedBeast ? 3.4 : (isLizard ? 4.8 : (isQuad ? 5.2 : 2.0))));
        const legSep = Math.max(1.6, torsoHalfW * 0.62);
        const legR = isDwarf ? 1.35 : (isMonster ? 1.7 : (isBipedBeast ? 0.95 : 1.12));

        let headCenterY = 0;
        let headRx = Math.min(5.8, headS * (isChibi ? 0.78 : (isMonster ? 0.62 : (isLizard ? 0.44 : 0.52))));
        let headRy = Math.min(4.8, headS * (isChibi ? 0.68 : (isLizard ? 0.60 : 0.48)));
        if (isBipedBeast) {
          headCenterY = 2.6;
          headRx = Math.min(4.4, headS * 0.52);
          headRy = Math.min(4.2, headS * 0.50);
        } else if (isLizard) {
          headCenterY = 4.6;
          headCenterZ = legTop + torsoH * 0.85;
          headTopZ = Math.min(22.2, headCenterZ + headH * 0.52);
        } else if (isQuad) {
          headCenterY = 4.2;
        } else if (isMonster) {
          headCenterY = 0.4;
        }
        const headBackY = headCenterY - headRy;
        const headFrontY = headCenterY + headRy;

        const armX = torsoHalfW + (isMonster ? 1.6 : 1.0);
        const handX = isBipedBeast ? torsoHalfW + 1.0 : (isQuad || isLizard ? torsoHalfW + 1.2 : armX + 0.3);
        const handY = isBipedBeast ? 2.4 : (isQuad || isLizard ? 3.2 : 1.4);
        const handZ = isBipedBeast ? legTop + 2.2 : (isQuad || isLizard ? legTop : legTop + 1.5);

        const drawBody = (partMode === 'full' || partMode === 'body_only');
        const withEquips = (partMode === 'full');
        const emptyOutfit = (torsoStyle === 'none' && legsStyle === 'none');
        const effTorso = withEquips ? torsoStyle : (partMode === 'outfit_only' ? (emptyOutfit ? 'armor' : torsoStyle) : 'none');
        const effLegs = withEquips ? legsStyle : (partMode === 'outfit_only' ? (emptyOutfit ? 'greaves' : legsStyle) : 'none');
        const effHead = withEquips ? headStyle : (partMode === 'headgear_only' && hatStyle === 'none' ? headStyle : 'none');
        const effHat = withEquips ? hatStyle : (partMode === 'headgear_only' ? (hatStyle === 'none' && headStyle === 'none' ? 'helmet' : hatStyle) : 'none');
        const effBack = withEquips ? backStyle : (partMode === 'back_only' ? (backStyle === 'none' ? 'cape' : backStyle) : 'none');
        const effRHand = withEquips ? rhandStyle : (partMode === 'rhand_only' ? (rhandStyle === 'none' ? 'sword' : rhandStyle) : 'none');
        const effLHand = withEquips ? lhandStyle : (partMode === 'lhand_only' ? (lhandStyle === 'none' ? 'shield' : lhandStyle) : 'none');

        const drawOutfitEnabled = (partMode === 'full' || partMode === 'outfit_only');

        // ===== Módulos do personagem: cada parte é uma etapa independente do pipeline =====
        const topLim = 23.4; // teto em unidades de 24 (compartilhado por cabelo, chapéu e mãos)
        // --- 1. Corpo Base & Roupas (Pernas + Tronco + Braços + Cabeça) ---
        const partBody = () => {
          if (drawBody || partMode === 'outfit_only') {
            if (isBipedBeast && partMode !== 'outfit_only') {
              // Bicho 2 Patas (Galinha / Dino): 2 patas com garras, corpo inclinado, asas/bracinhos, cauda, pescoço e bico/focinho
              if (drawBody) {
                for (const sx of [-1, 1]) {
                  const px = sx * legSep;
                  // 3 dedos com garras na frente
                  boxL(px - 1.1, px + 1.1, -0.4, 2.4, 0, 0.9, (lx, ly) => (Math.abs(lx - px) < 0.45 || Math.abs(Math.abs(lx - px) - 0.85) < 0.35 || ly < 0.8) ? EQUIP : 0);
                  // Canela bípede inclinada
                  for (let lz = 0.8; lz <= legTop; lz += 0.5) {
                    const ky = 0.2 - (lz / legTop) * 1.0;
                    ellipL(px, ky, lz, 0.75, 0.8, 0.65, lz < 1.8 ? EQUIP_D : EQUIP);
                  }
                  // Coxa fofa
                  ellipL(px, -0.8, legTop + 0.5, 1.5, 1.7, 1.3, SKIN_D);
                }
                // Corpo inclinado (+ly frente mais alta, -ly trás mais baixa)
                ellipL(0, 0.4, legTop + torsoH * 0.48, torsoHalfW, torsoDepth, torsoH * 0.52, (lx, ly, lz) => {
                  if (effTorso !== 'none' && lz > legTop + 1.4 && Math.abs(lx) <= torsoHalfW * 0.85) {
                    if (effTorso === 'armor') return (Math.abs(lx) < 1.2 && ly > 1.0) ? EQUIP : ARMOR;
                    return SHIRT;
                  }
                  if (lz < legTop + 1.4 && Math.abs(lx) < torsoHalfW * 0.6) return SKIN_L;
                  return ly > 1.2 && lz > legTop + 2.0 ? SKIN_L : SKIN;
                });
                // Asinhas / Bracinhos curtos nas laterais
                for (const sx of [-1, 1]) {
                  ellipL(sx * (torsoHalfW + 0.5), 0.6, legTop + torsoH * 0.52, 0.9, 1.9, 1.2, effTorso === 'armor' ? ARMOR_L : SKIN_D);
                }
                // Cauda traseira inclinada para trás/cima
                for (let t = 0; t <= 1; t += 0.08) {
                  const ty = -2.2 - t * 4.8;
                  const tz = legTop + 2.2 + t * 3.0;
                  const tr = (1.6 - t * 1.1) * (torsoW / 6);
                  ellipL(0, ty, tz, Math.max(0.5, tr), 1.0, Math.max(0.5, tr), t > 0.7 ? SKIN_L : SKIN_D);
                }
                // Pescoço & Cabeça avançada (+ly)
                ellipL(0, 2.0, torsoTop - 0.4, 1.9, 2.0, 1.8, SKIN);
                ellipL(0, headCenterY, headCenterZ, headRx, headRy, headH * 0.52, (lx, ly, lz) => {
                  if (lz >= headCenterZ - 0.3 && lz <= headCenterZ + 1.1 && Math.abs(Math.abs(lx) - headRx * 0.68) <= 0.65 && ly >= headCenterY + 0.6 && ly <= headCenterY + headRy * 0.85) {
                    return lz > headCenterZ + 0.45 && Math.abs(lx) > headRx * 0.6 ? WHITE : EYE;
                  }
                  return lz < headCenterZ - headH * 0.25 ? SKIN_D : SKIN;
                });
                // Bico / Focinho Dino-Galinha
                for (let t = 0; t <= 1; t += 0.14) {
                  const by = headFrontY - 0.3 + t * 2.4;
                  const bw = Math.max(0.45, 1.35 * (1 - t * 0.65));
                  const bh = Math.max(0.4, 0.95 * (1 - t * 0.55));
                  ellipL(0, by, headCenterZ - 0.4, bw, 0.7, bh, t > 0.6 ? EQUIP_D : EQUIP);
                }
                // Barbela / Crista sutil padrão quando não há cabelo/elmo
                if (effHead === 'none' || effHead === 'mohawk') {
                  boxL(-0.55, 0.55, headCenterY - 1.2, headFrontY - 0.2, headTopZ - 0.3, Math.min(23.5, headTopZ + 1.8), (lx, ly, lz) => (Math.sin(ly * 1.6) > -0.2 || lz < headTopZ + 0.6) ? HAIR : 0);
                }
              }
            } else if (isLizard && partMode !== 'outfit_only') {
              // Lagarto / Réptil: 4 patas abertas com garras, corpo reptiliano baixo, cauda longa curvada, focinho alongado e escamas dorsais
              if (drawBody) {
                const splay = torsoHalfW + 1.3;
                for (const sx of [-1, 1]) {
                  for (const py of [2.8, -2.8]) {
                    // Pata aberta com garras
                    boxL(sx * (splay - 0.6), sx * (splay + 1.2), py - 0.8, py + 1.4, 0, 1.0, (lx, ly) => (ly > py + 0.6 && Math.abs(lx - sx * splay) > 0.3) ? EQUIP_L : SKIN_D);
                    boxL(sx * (torsoHalfW - 0.3), sx * (splay + 0.3), py - 0.8, py + 0.8, 0.8, legTop + 1.2, SKIN_D);
                  }
                }
                // Corpo alongado e barriga clara
                ellipL(0, 0, legTop + torsoH * 0.52, torsoHalfW * 0.92, torsoDepth, torsoH * 0.56, (lx, ly, lz) => {
                  if (lz < legTop + 1.2 && Math.abs(lx) < torsoHalfW * 0.58) return SKIN_L;
                  if (effTorso !== 'none' && lz > legTop + torsoH * 0.35 && Math.abs(ly) < torsoDepth * 0.55) {
                    return effTorso === 'armor' ? ARMOR : SHIRT;
                  }
                  return SKIN;
                });
                // Escamas / crista dorsal ao longo do dorso
                for (let ly = -3.2; ly <= 3.6; ly += 1.4) {
                  boxL(-0.55, 0.55, ly - 0.35, ly + 0.35, torsoTop - 0.3, torsoTop + 0.8, HAIR);
                }
                // Cauda longa sinuosa em S (-ly)
                for (let t = 0; t <= 1; t += 0.04) {
                  const ty = -3.6 - t * 6.8;
                  const tx = Math.sin(t * Math.PI * 1.4) * 1.8;
                  const tz = legTop + 1.6 - t * 0.7 + Math.sin(t * Math.PI) * 0.6;
                  const tr = Math.max(0.45, 1.85 * (1 - t * 0.78));
                  ellipL(tx, ty, tz, tr, 0.85, tr * 0.85, (lx, ly, lz) => (Math.abs(lx - tx) < 0.45 && lz > tz + tr * 0.45 && (Math.round(t * 14) & 1) === 0) ? HAIR : (t > 0.65 ? SKIN_D : SKIN));
                }
                // Pescoço conectando tronco à cabeça reptiliana
                ellipL(0, 2.8, legTop + torsoH * 0.68, torsoHalfW * 0.52, 2.0, torsoH * 0.46, (lx, ly, lz) => lz < legTop + 1.5 ? SKIN_L : SKIN);
                // Cabeça reptiliana + focinho alongado
                ellipL(0, headCenterY, headCenterZ, headRx, headRy * 1.05, headH * 0.52, (lx, ly, lz) => {
                  if (lz >= headCenterZ - 0.1 && lz <= headCenterZ + 1.0 && Math.abs(Math.abs(lx) - headRx * 0.75) <= 0.55 && ly >= headCenterY - 0.2 && ly <= headCenterY + 1.2) {
                    return Math.abs(lx) > headRx * 0.7 ? EQUIP_L : EYE;
                  }
                  return lz < headCenterZ - 0.5 ? SKIN_L : SKIN;
                });
                for (let t = 0; t <= 1; t += 0.12) {
                  const sy = Math.min(10.6, headFrontY - 0.4 + t * 2.5);
                  const sw = Math.max(0.65, headRx * 0.76 * (1 - t * 0.5));
                  const sh = Math.max(0.55, headH * 0.36 * (1 - t * 0.4));
                  ellipL(0, sy, headCenterZ - 0.2, sw, 0.8, sh, (lx, ly, lz) => (t > 0.78 && Math.abs(Math.abs(lx) - 0.5) < 0.35 && lz > headCenterZ) ? SKIN_D : SKIN);
                }
              }
            } else if (isQuad && partMode !== 'outfit_only') {
              // Bicho 4 Patas (Gato / Lobo)
              if (drawBody) {
                for (const sx of [-1, 1]) {
                  for (const py of [3.5, -4.0]) {
                    boxL(sx * legSep - 1.1, sx * legSep + 1.1, py - 1.1, py + 1.1, 0, legTop, (lx, ly, lz) => lz < 1.2 ? SKIN_L : SKIN_D);
                  }
                }
                ellipL(0, -0.4, legTop + torsoH * 0.45, torsoHalfW * 0.9, torsoDepth, torsoH * 0.55, (lx, ly, lz) => (lz < legTop + 1.2 && Math.abs(lx) < torsoHalfW * 0.5) ? SKIN_L : SKIN);
                // Cauda curvada
                for (let t = 0; t <= 1; t += 0.08) {
                  const ty = -5.0 - t * 4.4;
                  const tz = legTop + 2.2 + t * 3.8;
                  ellipL(0, ty, tz, 0.95, 0.95, 0.95, t > 0.75 ? SKIN_L : SKIN);
                }
                ellipL(0, headCenterY, headCenterZ, headRx, headRy, headH * 0.55, (lx, ly, lz) => {
                  if (lz >= headCenterZ - 0.2 && lz <= headCenterZ + 1.1 && ly >= headFrontY - 1.2 && Math.abs(Math.abs(lx) - headRx * 0.45) <= 0.6) return EYE;
                  return SKIN;
                });
                ellipL(0, headFrontY + 0.6, headCenterZ - 0.7, headRx * 0.52, 1.3, 1.1, (lx, ly, lz) => (ly >= headFrontY + 1.3 && lz >= headCenterZ - 0.4 && Math.abs(lx) <= 0.65) ? EYE : SKIN_L);
              }
            } else {
              // Bípedes verticais: humanoid, chibi, dwarf, monster
              // Pernas / Calças / Grevas / Saia
              if (effLegs === 'robe' && drawOutfitEnabled) {
                for (let lz = 0.8; lz < legTop + 0.6; lz += 0.5) {
                  const frac = lz / Math.max(1, legTop);
                  const rX = torsoHalfW * (1.18 - frac * 0.22);
                  const rY = torsoDepth * (1.18 - frac * 0.2);
                  ellipL(0, 0, lz, rX, rY, 0.6, (lx, ly) => Math.abs(lx) < 0.8 && ly > rY * 0.6 ? EQUIP : (lz < 1.6 ? PANTS_D : PANTS));
                }
                if (drawBody) {
                  for (const sx of [-1, 1]) boxL(sx * legSep - legR, sx * legSep + legR, -1.2, 1.8, 0, 1.3, BOOT);
                }
              } else {
                for (const sx of [-1, 1]) {
                  const px = sx * legSep;
                  if (drawBody) {
                    boxL(px - legR, px + legR, -1.3, 2.0, 0, Math.min(1.8, legTop * 0.35), isMonster ? SKIN_D : BOOT);
                    boxL(px - legR * 0.9, px + legR * 0.9, -1.2, 1.2, Math.min(1.8, legTop * 0.35), legTop, isMonster ? SKIN_D : SKIN);
                  }
                  if (drawOutfitEnabled && effLegs !== 'none') {
                    const zStart = effLegs === 'shorts' ? legTop * 0.45 : 0;
                    const colLeg = effLegs === 'greaves' ? ARMOR : PANTS;
                    const colLegD = effLegs === 'greaves' ? ARMOR_D : PANTS_D;
                    const colLegL = effLegs === 'greaves' ? ARMOR_L : PANTS_L;
                    boxL(px - legR * 1.05, px + legR * 1.05, -1.35, 1.45, zStart, legTop + 0.2, (lx, ly, lz) => {
                      if (lz < 1.6) return effLegs === 'greaves' ? ARMOR_D : BOOT;
                      if (effLegs === 'greaves' && ly > 0.7 && Math.abs(lz - legTop * 0.65) < 0.7) return ARMOR_L;
                      return lx * sx > 0 ? colLegD : colLeg;
                    });
                  }
                }
              }

              // Tronco + Braços
              if (drawBody) {
                ellipL(0, 0, legTop + torsoH * 0.5, torsoHalfW, torsoDepth, torsoH * 0.54, (lx, ly, lz) => {
                  if (isMonster && Math.abs(lx) <= 1.3 && ly > torsoDepth * 0.55 && Math.abs(lz - (legTop + torsoH * 0.5)) <= 1.3) return EQUIP;
                  return lz < legTop + 1.2 ? SKIN_D : SKIN;
                });
                // Braços
                for (const sx of [-1, 1]) {
                  const ax = sx * armX;
                  const aR = isMonster ? 1.35 : (isDwarf ? 1.05 : 0.85);
                  boxL(ax - aR, ax + aR, -aR, aR, legTop + 0.5, torsoTop - 0.5, (lx, ly, lz) => (lz > torsoTop - 1.5 && effTorso === 'armor') ? ARMOR_L : SKIN);
                }
              }
              if (drawOutfitEnabled && effTorso !== 'none') {
                const pad = effTorso === 'armor' ? 0.55 : 0.3;
                const zBot = effTorso === 'tunic' ? Math.max(1.2, legTop - 2.2) : legTop - 0.2;
                boxL(-torsoHalfW - pad, torsoHalfW + pad, -torsoDepth - pad * 0.6, torsoDepth + pad * 0.6, zBot, torsoTop + 0.1, (lx, ly, lz) => {
                  if (effTorso === 'vest' && Math.abs(lx) < 1.3 && ly > 0) return 0; // colete aberto na frente
                  if (lz >= legTop - 0.2 && lz <= legTop + 1.0) return (Math.abs(lx) <= 0.9 && ly > torsoDepth * 0.6) ? EQUIP : BOOT;
                  if (effTorso === 'armor') {
                    if (lz > torsoTop - 1.2 && Math.abs(lx) <= 1.4 && ly > torsoDepth * 0.5) return EQUIP;
                    return ly > torsoDepth * 0.5 && Math.abs(lx) < torsoHalfW * 0.55 ? ARMOR_L : ARMOR;
                  }
                  if (effTorso === 'tunic' && Math.abs(lx) < 0.7 && ly > torsoDepth * 0.6) return EQUIP;
                  return lz > torsoTop - 1.0 ? SHIRT_L : SHIRT;
                });
                // Mangas / ombreiras nos braços
                if (effTorso !== 'vest') {
                  for (const sx of [-1, 1]) {
                    const ax = sx * armX;
                    const aR = (isMonster ? 1.45 : (isDwarf ? 1.15 : 0.95));
                    const sleeveBot = effTorso === 'armor' ? torsoTop - 2.6 : legTop + 2.5;
                    boxL(ax - aR, ax + aR, -aR, aR, sleeveBot, torsoTop - 0.2, effTorso === 'armor' ? ARMOR_L : SHIRT);
                  }
                }
              }

              // Cabeça
              if (drawBody) {
                if (isChibi) {
                  ellipL(0, headCenterY, headCenterZ, headRx, headRy, headH * 0.52, (lx, ly, lz) => {
                    if (lz >= headCenterZ - 1.2 && lz <= headCenterZ + 0.9 && ly > headRy * 0.62 && Math.abs(Math.abs(lx) - headRx * 0.42) <= 0.72) {
                      return (lz > headCenterZ + 0.2 && Math.abs(lx) > headRx * 0.38) ? WHITE : EYE;
                    }
                    if (lz >= headCenterZ - 2.1 && lz <= headCenterZ - 1.1 && ly > headRy * 0.6 && Math.abs(Math.abs(lx) - headRx * 0.68) <= 0.65) return EQUIP_L;
                    return SKIN;
                  });
                } else {
                  ellipL(0, headCenterY, headCenterZ, headRx, headRy, headH * 0.52, (lx, ly, lz) => {
                    if (lz >= headCenterZ - 0.4 && lz <= headCenterZ + 0.9 && ly >= headFrontY - 0.9 && Math.abs(Math.abs(lx) - headRx * 0.45) <= 0.6) {
                      return isMonster ? EQUIP_L : EYE;
                    }
                    if (isMonster && lz >= headCenterZ - 1.9 && lz <= headCenterZ - 1.1 && ly >= headFrontY - 0.7 && Math.abs(Math.abs(lx) - headRx * 0.4) <= 0.5) return WHITE;
                    return lz < headCenterZ - headH * 0.28 ? SKIN_D : SKIN;
                  });
                }
              }
            }
          }
        };

        // --- 2. Cabelo / Barba / Orelhas / Chifres / Crista ---
        const partHair = () => {
          if (effHead !== 'none') {
            if (effHead === 'short_hair') {
              boxL(-headRx - 0.3, headRx + 0.3, headBackY - 0.3, headFrontY + 0.2, headTopZ - 1.3, Math.min(topLim, headTopZ + 1.0), HAIR);
              boxL(-headRx - 0.2, headRx + 0.2, headBackY - 0.7, headBackY + 0.8, headCenterZ - 1.0, headTopZ, HAIR_D);
              boxL(-headRx + 0.2, headRx - 0.2, headFrontY - 0.7, headFrontY + 0.4, headTopZ - 1.6, headTopZ, HAIR_L);
            } else if (effHead === 'long_hair') {
              boxL(-headRx - 0.5, headRx + 0.5, headBackY - 0.6, headFrontY + 0.2, headTopZ - 1.3, Math.min(topLim, headTopZ + 1.0), HAIR);
              boxL(-headRx - 0.5, headRx + 0.5, headBackY - 1.2, headBackY + 0.7, Math.max(3.0, headCenterZ - 7.5), headTopZ + 0.5, HAIR_D);
              for (const sx of [-1, 1]) {
                boxL(sx * (headRx - 0.4), sx * (headRx + 1.0), headBackY, headCenterY + 1.0, Math.max(5.0, headCenterZ - 5.5), headTopZ, HAIR);
              }
            } else if (effHead === 'mohawk' && !isBipedBeast) {
              boxL(-0.95, 0.95, headBackY - 0.2, headFrontY + 0.2, headTopZ - 0.6, Math.min(topLim, headTopZ + 3.6), (lx, ly, lz) => (lz > headTopZ + 1.8) ? EQUIP : HAIR);
            } else if (effHead === 'ponytail') {
              boxL(-headRx - 0.3, headRx + 0.3, headBackY - 0.3, headFrontY + 0.2, headTopZ - 1.2, Math.min(topLim, headTopZ + 0.9), HAIR);
              boxL(-1.1, 1.1, headBackY - 1.4, headBackY, headCenterZ - 0.5, headCenterZ + 1.2, EQUIP);
              for (let t = 0; t <= 1; t += 0.12) {
                ellipL(0, headBackY - 1.2 - t * 1.6, headCenterZ + 0.5 - t * 4.5, 1.15 - t * 0.4, 1.0, 1.0, HAIR_D);
              }
            } else if (effHead === 'ears') {
              for (const sx of [-1, 1]) {
                for (let lz = headTopZ - 0.6; lz <= Math.min(topLim, headTopZ + 3.2); lz += 0.5) {
                  const halfW = Math.max(0.4, 1.35 - Math.max(0, lz - headTopZ) * 0.35);
                  boxL(sx * (headRx - 0.6) - halfW, sx * (headRx - 0.6) + halfW, headCenterY - 1.0, headCenterY + 1.0, lz, lz + 0.5, (lx, ly) => (Math.abs(lx - sx * (headRx - 0.6)) <= 0.4 && ly > headCenterY) ? SKIN_L : HAIR);
                }
              }
            } else if (effHead === 'horns') {
              for (const sx of [-1, 1]) {
                for (let t = 0; t <= 1; t += 0.1) {
                  const hx = sx * (headRx * 0.75 + t * 1.6);
                  const hy = headCenterY + 0.4 + t * 1.1;
                  const hz = Math.min(topLim, headTopZ - 0.5 + t * 3.2);
                  ellipL(hx, hy, hz, Math.max(0.45, 1.05 - t * 0.55), 0.9, 0.9, t > 0.7 ? EQUIP_L : EQUIP_D);
                }
              }
            } else if (effHead === 'beard') {
              boxL(-headRx * 0.85, headRx * 0.85, headFrontY - 0.6, headFrontY + 1.2, Math.max(torsoTop - 2.2, headCenterZ - 3.6), headCenterZ - 0.4, (lx, ly, lz) => lz < headCenterZ - 2.0 ? HAIR_D : HAIR);
              boxL(-1.4, 1.4, headFrontY + 0.3, headFrontY + 1.3, headCenterZ - 1.2, headCenterZ - 0.2, HAIR_L);
            }
          }
        };

        // --- 3. Chapéu / Elmo ---
        const partHat = () => {
          const { ARMOR_D, ARMOR, ARMOR_L, EQUIP_D, EQUIP, EQUIP_L } = HAT; // eslint-disable-line no-shadow
          if (effHat !== 'none') {
            if (effHat === 'helmet') {
              const z0 = headCenterZ - 0.4, z1 = Math.min(topLim, headTopZ + 1.4);
              boxL(-headRx - 0.8, headRx + 0.8, headBackY - 0.7, headFrontY + 0.7, z0, z1, (lx, ly, lz) => {
                const visorOpen = ly > headFrontY - 0.8 && lz < headTopZ - 0.7 && Math.abs(lx) <= headRx - 0.5;
                if (visorOpen) return 0;
                return (lz >= headTopZ - 0.6 && ly > headFrontY - 0.3) ? EQUIP : ARMOR;
              });
              boxL(-0.7, 0.7, headBackY, headFrontY - 0.4, z1, Math.min(topLim, z1 + 1.9), EQUIP_L);
            } else if (effHat === 'wizard_hat') {
              ellipL(0, headCenterY, headTopZ, headRx + 2.4, headRy + 2.4, 0.7, ARMOR_D);
              for (let t = 0; t <= 1; t += 0.08) {
                const cz = Math.min(topLim, headTopZ + 0.5 + t * 4.5);
                const cr = Math.max(0.5, (headRx + 0.3) * (1 - t * 0.85));
                ellipL(0, headCenterY - t * 1.4, cz, cr, cr, 0.75, t < 0.2 ? EQUIP : ARMOR);
              }
            } else if (effHat === 'crown') {
              const zBase = headTopZ - 0.4;
              boxL(-headRx - 0.3, headRx + 0.3, headBackY - 0.3, headFrontY + 0.3, zBase, Math.min(topLim, zBase + 1.1), EQUIP);
              for (const [px, py] of [[-headRx, headCenterY], [headRx, headCenterY], [0, headFrontY], [0, headBackY]]) {
                boxL(px - 0.7, px + 0.7, py - 0.7, py + 0.7, zBase + 1.0, Math.min(topLim, zBase + 2.4), EQUIP_L);
              }
              putL(0, headFrontY + 0.4, zBase + 0.6, GLOW);
            } else if (effHat === 'hood') {
              boxL(-headRx - 0.8, headRx + 0.8, headBackY - 0.9, headFrontY + 0.5, headCenterZ - 1.2, Math.min(topLim, headTopZ + 1.2), (lx, ly, lz) => {
                const faceOpen = ly > headFrontY - 0.8 && lz < headTopZ - 0.5 && Math.abs(lx) <= headRx - 0.3;
                return faceOpen ? 0 : (ly > headFrontY - 0.3 ? ARMOR_L : ARMOR_D);
              });
            } else if (effHat === 'straw_hat') {
              ellipL(0, headCenterY, headTopZ - 0.1, headRx + 2.8, headRy + 2.8, 0.65, EQUIP_L);
              ellipL(0, headCenterY, Math.min(topLim, headTopZ + 1.1), headRx + 0.2, headRy + 0.2, 1.3, (lx, ly, lz) => lz < headTopZ + 0.7 ? SHIRT : EQUIP);
            }
          }
        };

        // --- 4. Costas (Capa / Mochila / Asas) ---
        const partBack = () => {
          const { ARMOR_D, ARMOR, ARMOR_L, EQUIP_D, EQUIP, EQUIP_L } = BACK; // eslint-disable-line no-shadow
          if (effBack !== 'none') {
            const isLongBack = (isQuad || isLizard);
            const bY = isLongBack ? -0.6 : (-torsoDepth - 0.7);
            const bZTop = isLongBack ? Math.min(22.0, torsoTop + 1.2) : torsoTop;
            if (effBack === 'cape') {
              for (let lz = Math.max(1.5, legTop - 3.5); lz <= torsoTop - 0.2; lz += 0.5) {
                const frac = (torsoTop - lz) / Math.max(1, torsoTop - 1.5);
                const w = torsoHalfW * (0.85 + frac * 0.28);
                const yOff = -torsoDepth - 0.7 - frac * 1.1;
                boxL(-w, w, yOff - 0.6, yOff + 0.4, lz, lz + 0.6, (lz > torsoTop - 1.5 ? EQUIP : ARMOR));
              }
            } else if (effBack === 'backpack') {
              const z0 = isLongBack ? torsoTop - 0.4 : legTop + 0.8;
              const z1 = isLongBack ? Math.min(22.0, torsoTop + 3.2) : torsoTop - 0.5;
              boxL(-torsoHalfW * 0.75, torsoHalfW * 0.75, bY - 2.3, bY + 0.2, z0, z1, (lx, ly, lz) => {
                if (lz > z1 - 1.1) return EQUIP;
                return ly < bY - 1.6 ? PANTS_D : WOOD;
              });
            } else if (effBack === 'wings') {
              for (const sx of [-1, 1]) {
                for (let t = 0; t <= 1; t += 0.08) {
                  const wx = sx * (torsoHalfW * 0.6 + t * 5.2);
                  const wy = bY - 0.6 - t * 1.6;
                  const wz = bZTop - 1.2 + Math.sin(t * Math.PI * 0.7) * 4.5;
                  boxL(wx - 0.7, wx + 0.7, wy - 0.5, wy + 0.5, wz - 2.2 * (1 - t * 0.4), wz + 0.9, t < 0.2 ? ARMOR_D : ARMOR_L);
                }
              }
            }
          }
        };

        // --- 5. Armas & Itens de Mão (Acoplados ou Soltos Centralizados!) ---
        const partHands = () => {
          const drawHandWeapon = (wType, wx, wy, wz, sc = 1.0) => {
            if (wType === 'sword') {
              boxL(wx - 0.5 * sc, wx + 0.5 * sc, wy - 0.5 * sc, wy + 0.5 * sc, wz - 1.5 * sc, wz + 1.5 * sc, WOOD);
              boxL(wx - 2.2 * sc, wx + 2.2 * sc, wy - 0.7 * sc, wy + 0.7 * sc, wz + 1.4 * sc, wz + 2.4 * sc, EQUIP);
              boxL(wx - 0.8 * sc, wx + 0.8 * sc, wy - 0.4 * sc, wy + 0.4 * sc, wz + 2.4 * sc, Math.min(23.5, wz + 11.2 * sc), (lx) => Math.abs(lx - wx) < 0.35 * sc ? WHITE : ARMOR_L);
            } else if (wType === 'axe') {
              boxL(wx - 0.5 * sc, wx + 0.5 * sc, wy - 0.5 * sc, wy + 0.5 * sc, wz - 2.0 * sc, Math.min(23.5, wz + 9.5 * sc), WOOD);
              boxL(wx - 2.8 * sc, wx + 2.8 * sc, wy - 0.5 * sc, wy + 0.5 * sc, wz + 5.8 * sc, Math.min(23.5, wz + 9.2 * sc), (lx) => Math.abs(lx - wx) > 1.9 * sc ? WHITE : ARMOR);
            } else if (wType === 'staff') {
              boxL(wx - 0.5 * sc, wx + 0.5 * sc, wy - 0.5 * sc, wy + 0.5 * sc, wz - 3.0 * sc, Math.min(22.0, wz + 9.8 * sc), WOOD);
              ellipL(wx, wy, Math.min(22.2, wz + 10.6 * sc), 1.4 * sc, 1.4 * sc, 1.4 * sc, GLOW);
            } else if (wType === 'hammer') {
              boxL(wx - 0.5 * sc, wx + 0.5 * sc, wy - 0.5 * sc, wy + 0.5 * sc, wz - 2.0 * sc, Math.min(22.5, wz + 8.5 * sc), WOOD);
              boxL(wx - 2.5 * sc, wx + 2.5 * sc, wy - 1.3 * sc, wy + 1.3 * sc, wz + 6.2 * sc, Math.min(23.5, wz + 9.6 * sc), (lx) => Math.abs(lx - wx) > 1.8 * sc ? EQUIP : ARMOR);
            } else if (wType === 'torch') {
              boxL(wx - 0.5 * sc, wx + 0.5 * sc, wy - 0.5 * sc, wy + 0.5 * sc, wz - 1.5 * sc, wz + 5.0 * sc, WOOD);
              ellipL(wx, wy, wz + 6.2 * sc, 1.2 * sc, 1.2 * sc, 1.8 * sc, (lx, ly, lz) => lz > wz + 6.8 * sc ? WHITE : EQUIP_L);
            }
          };

          const drawLeftItem = (lType, lx0, ly0, lz0, sc = 1.0) => {
            if (lType === 'shield') {
              boxL(lx0 - 2.4 * sc, lx0 + 2.4 * sc, ly0 - 0.5 * sc, ly0 + 0.9 * sc, lz0 - 2.2 * sc, lz0 + 4.4 * sc, (lx, ly, lz) => {
                const edge = Math.abs(lx - lx0) > 1.7 * sc || lz < lz0 - 1.4 * sc || lz > lz0 + 3.6 * sc;
                if (Math.hypot(lx - lx0, lz - (lz0 + 1.1 * sc)) <= 1.0 * sc) return EQUIP_L;
                return edge ? EQUIP : ARMOR;
              });
            } else if (lType === 'book') {
              boxL(lx0 - 1.6 * sc, lx0 + 1.6 * sc, ly0 - 1.2 * sc, ly0 + 1.2 * sc, lz0 - 0.5 * sc, lz0 + 3.6 * sc, (lx, ly, lz) => {
                if (lx > lx0 + 0.8 * sc) return WHITE;
                if (Math.abs(lz - (lz0 + 1.5 * sc)) < 0.6 * sc && ly > ly0 + 0.5 * sc) return EQUIP_L;
                return SHIRT_D;
              });
            } else if (lType === 'lantern') {
              boxL(lx0 - 0.4 * sc, lx0 + 0.4 * sc, ly0 - 0.4 * sc, ly0 + 0.4 * sc, lz0 + 2.4 * sc, lz0 + 4.0 * sc, ARMOR_D);
              boxL(lx0 - 1.3 * sc, lx0 + 1.3 * sc, ly0 - 1.3 * sc, ly0 + 1.3 * sc, lz0 - 1.2 * sc, lz0 + 2.4 * sc, (lx, ly, lz) => {
                const frame = Math.abs(lx - lx0) > 0.85 * sc && Math.abs(ly - ly0) > 0.85 * sc;
                if (frame || lz < lz0 - 0.6 * sc || lz > lz0 + 1.8 * sc) return ARMOR_D;
                return EQUIP_L;
              });
            }
          };

          if (partMode === 'rhand_only') {
            drawHandWeapon(effRHand, 0, 0, 4.0, 1.35);
          } else if (partMode === 'lhand_only') {
            drawLeftItem(effLHand, 0, 0, 4.0, 1.45);
          } else {
            // Personagem olha para +Y (frente) e x cresce para o leste: a mão DIREITA fica em -X.
            if (effRHand !== 'none') drawHandWeapon(effRHand, -handX, handY, handZ, 1.0);
            if (effLHand !== 'none') drawLeftItem(effLHand, handX, handY, handZ, 1.0);
          }
        };

        // Pipeline: corpo -> cabelo -> chapéu -> costas -> mãos (ordem importa: cada parte pinta por cima da anterior)
        const CHAR_PARTS = [['body', partBody], ['hair', partHair], ['hat', partHat], ['back', partBack], ['hands', partHands]];
        for (const [, part] of CHAR_PARTS) part();

        // Centraliza e assenta em z = 0 para qualquer peça solta exportável!
        const isLoosePart = partMode !== 'full' && partMode !== 'body_only';
        if (isLoosePart) centerAndGroundVolume();

        // Define nome e tipo sugerido automaticamente para salvar/exportar
        const hatNames = { helmet: 'elmo_cavaleiro', wizard_hat: 'chapeu_mago', crown: 'coroa_ouro', hood: 'capuz_sombra', straw_hat: 'chapeu_palha' };
        const backNames = { cape: 'capa_heroi', backpack: 'mochila_aventureiro', wings: 'asas_heroi' };
        const rhandNames = { sword: 'espada_heroi', axe: 'machado_heroi', staff: 'cajado_magico', hammer: 'martelo_guerra', torch: 'tocha_aventureiro' };
        const lhandNames = { shield: 'escudo_heroi', book: 'grimorio_magico', lantern: 'lanterna_mao' };
        const torsoNames = { armor: 'armadura_peitoral', tunic: 'tunica_heroi', shirt: 'camisa_heroi', vest: 'colete_aventureiro' };

        let outKind = 'avatar';
        let outName = `char_${charType}`;
        if (partMode === 'body_only') {
          outKind = 'avatar';
          outName = `base_${charType}`;
        } else if (partMode === 'outfit_only') {
          outKind = 'pickable';
          outName = torsoNames[effTorso] || 'roupa_heroi';
        } else if (partMode === 'headgear_only') {
          outKind = 'pickable';
          outName = hatNames[effHat] || `cabelo_${effHead}`;
        } else if (partMode === 'back_only') {
          outKind = 'pickable';
          outName = backNames[effBack] || 'capa_heroi';
        } else if (partMode === 'rhand_only') {
          outKind = 'pickable';
          outName = rhandNames[effRHand] || 'espada_heroi';
        } else if (partMode === 'lhand_only') {
          outKind = 'pickable';
          outName = lhandNames[effLHand] || 'escudo_heroi';
        }
        setUiKindAndName(outKind, outName);
        lastGen = {
          type: 'char', seed,
          opts: { ...opts, charType, partMode, legH, torsoW, headS, headStyle, hatStyle, torsoStyle, legsStyle, backStyle, rhandStyle, lhandStyle,
            colSkin: cSkin, colHair: cHair, colShirt: cShirt, colPants: cPants, colArmor: cArmor, colEquip: cEquip,
            hatColArmor: cHatArmor, hatColEquip: cHatEquip, backColArmor: cBackArmor, backColEquip: cBackEquip }
        };

        voxCache = null;
        handEdited = false;
        renderPalette();
        drawEdit();
        say(`Modelo "${outName}" (${charType} / ${partMode}) gerado! Edite ou salve na biblioteca.`);
      }

      // Peças soltas que cada modo de "só X" contribui ao vestir um personagem
      const EQUIP_SLOTS = {
        outfit_only: (o, e) => {
          const empty = e.torsoStyle === 'none' && e.legsStyle === 'none';
          o.torsoStyle = empty ? 'armor' : e.torsoStyle;
          o.legsStyle = empty ? 'greaves' : e.legsStyle;
          Object.assign(o, { colShirt: e.colShirt, colPants: e.colPants, colArmor: e.colArmor, colEquip: e.colEquip });
        },
        headgear_only: (o, e) => {
          if (e.hatStyle !== 'none') o.hatStyle = e.hatStyle;
          else if (e.headStyle !== 'none') o.headStyle = e.headStyle;
          else o.hatStyle = 'helmet';
          Object.assign(o, { hatColArmor: e.hatColArmor || e.colArmor, hatColEquip: e.hatColEquip || e.colEquip });
          if (e.hatStyle === 'none') o.colHair = e.colHair;
        },
        back_only: (o, e) => { o.backStyle = e.backStyle === 'none' ? 'cape' : e.backStyle; Object.assign(o, { backColArmor: e.backColArmor || e.colArmor, backColEquip: e.backColEquip || e.colEquip }); },
        rhand_only: (o, e) => { o.rhandStyle = e.rhandStyle === 'none' ? 'sword' : e.rhandStyle; o.colEquip = e.colEquip; },
        lhand_only: (o, e) => { o.lhandStyle = e.lhandStyle === 'none' ? 'shield' : e.lhandStyle; o.colEquip = e.colEquip; }
      };
      const isCharBase = (a) => a && a.gen && a.gen.type === 'char' && (a.gen.opts.partMode === 'full' || a.gen.opts.partMode === 'body_only');
      const isCharEquip = (a) => a && a.gen && a.gen.type === 'char' && !!EQUIP_SLOTS[a.gen.opts.partMode];
      // Regera o personagem base vestindo as peças escolhidas (as cores da última peça de cada papel vencem).
      function dressCharacter(baseKey, equipKeys) {
        const base = customAssets.find((a) => a.key === baseKey);
        if (!isCharBase(base)) throw new Error('Escolha um personagem base gerado pelo criador (sem edição manual).');
        const o = { ...base.gen.opts, partMode: 'full' };
        if (base.gen.opts.partMode === 'body_only') {
          Object.assign(o, { torsoStyle: 'none', legsStyle: 'none', hatStyle: 'none', backStyle: 'none', rhandStyle: 'none', lhandStyle: 'none' });
        }
        const used = [];
        for (const k of equipKeys || []) {
          const e = customAssets.find((a) => a.key === k);
          if (!isCharEquip(e)) continue;
          EQUIP_SLOTS[e.gen.opts.partMode](o, e.gen.opts);
          used.push(e.name);
        }
        generateCharacter(o, base.gen.seed);
        const nameEl = document.getElementById('mName');
        if (nameEl) nameEl.value = `${base.name}_vestido`;
        say(`"${base.name}" vestido com ${used.length ? used.join(', ') : 'nada'}! Salve na biblioteca para usar no Mundo.`);
        return { opts: o, equips: used };
      }

      const charControlIds = [
        'mCharType', 'mCharLegH', 'mCharTorsoW', 'mCharHeadS',
        'mCharPartMode', 'mCharHead', 'mCharHat', 'mCharTorso', 'mCharLegs',
        'mCharBack', 'mCharRHand', 'mCharLHand',
        'mCharColSkin', 'mCharColHair', 'mCharColShirt', 'mCharColPants', 'mCharColArmor', 'mCharColEquip'
      ];
      const syncCharDefaultsForType = (cType) => {
        const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };
        const curHead = document.getElementById('mCharHead')?.value;
        const curTorso = document.getElementById('mCharTorso')?.value;
        const curLegs = document.getElementById('mCharLegs')?.value;
        const humanHairs = ['short_hair', 'long_hair', 'ponytail', 'beard'];
        if (cType === 'biped_beast') {
          if (humanHairs.includes(curHead) || curHead === 'ears') setVal('mCharHead', 'mohawk');
          if (curTorso === 'shirt') setVal('mCharTorso', 'none');
          if (curLegs === 'pants') setVal('mCharLegs', 'none');
        } else if (cType === 'lizard' || cType === 'quadruped') {
          if (humanHairs.includes(curHead)) setVal('mCharHead', cType === 'quadruped' ? 'ears' : 'none');
          if (curTorso === 'shirt') setVal('mCharTorso', 'none');
          if (curLegs === 'pants') setVal('mCharLegs', 'none');
        } else {
          if (curHead === 'none') setVal('mCharHead', 'short_hair');
          if (curTorso === 'none') setVal('mCharTorso', 'shirt');
          if (curLegs === 'none') setVal('mCharLegs', 'pants');
        }
      };
      charControlIds.forEach((id) => {
        const el = document.getElementById(id);
        if (!el) return;
        const evName = (el.type === 'range' || el.type === 'color') ? 'input' : 'change';
        const regen = liveRegen(() => generateCharacter({}, charSeed));
        el.addEventListener(evName, () => {
          if (id === 'mCharType') syncCharDefaultsForType(el.value);
          regen();
        });
      });

      const btnGenChar = document.getElementById('mBtnGenChar');
      const btnVaryChar = document.getElementById('mBtnVaryChar');
      if (btnGenChar) {
        btnGenChar.addEventListener('click', () => generateCharacter({}, charSeed));
      }
      if (btnVaryChar) {
        btnVaryChar.addEventListener('click', () => {
          charSeed++;
          const rng = makeRng(charSeed);
          const pick = (arr) => arr[Math.floor(rng() * arr.length)];
          const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };
          const cType = document.getElementById('mCharType')?.value || 'humanoid';
          setVal('mCharColSkin', pick(['#F2C9A0', '#D9A173', '#8D5524', '#6BBF59', '#93C5FD', '#FCA5A5']));
          setVal('mCharColHair', pick(['#5B3A22', '#1F2937', '#D97706', '#DC2626', '#9333EA', '#FDE68A']));
          setVal('mCharColShirt', pick(['#3B82F6', '#EF4444', '#10B981', '#8B5CF6', '#F59E0B', '#EC4899']));
          setVal('mCharColPants', pick(['#374151', '#1E3A8A', '#78350F', '#1F2937', '#4B5563']));
          setVal('mCharColArmor', pick(['#9CA3AF', '#D97706', '#475569', '#DC2626', '#6366F1']));
          setVal('mCharColEquip', pick(['#F59E0B', '#38BDF8', '#EF4444', '#A855F7', '#FDE047']));
          if (cType === 'biped_beast') {
            setVal('mCharHead', pick(['mohawk', 'horns', 'none']));
            setVal('mCharHat', pick(['none', 'none', 'crown', 'helmet']));
            setVal('mCharTorso', pick(['none', 'none', 'armor']));
            setVal('mCharLegs', 'none');
            setVal('mCharBack', pick(['none', 'wings', 'cape']));
          } else if (cType === 'lizard' || cType === 'quadruped') {
            setVal('mCharHead', pick(cType === 'quadruped' ? ['ears', 'horns', 'none'] : ['none', 'horns', 'mohawk']));
            setVal('mCharHat', pick(['none', 'none', 'crown', 'helmet']));
            setVal('mCharTorso', pick(['none', 'none', 'armor']));
            setVal('mCharLegs', 'none');
            setVal('mCharBack', pick(['none', 'wings', 'backpack']));
          } else {
            setVal('mCharHead', pick(['short_hair', 'long_hair', 'mohawk', 'ponytail', 'ears', 'horns', 'beard', 'none']));
            setVal('mCharHat', pick(['none', 'helmet', 'wizard_hat', 'crown', 'hood', 'straw_hat']));
            setVal('mCharTorso', pick(['shirt', 'tunic', 'armor', 'vest']));
            setVal('mCharLegs', pick(['pants', 'shorts', 'robe', 'greaves']));
            setVal('mCharBack', pick(['none', 'cape', 'backpack', 'wings']));
          }
          generateCharacter({}, charSeed);
        });
      }

      // ---------- Construtor Modular de Props (Armas, Casas, Baús, Rochas & Plantas) ----------
      const PROP_SUBTYPES = {
        weapon: [
          ['sword', 'Espada'], ['greatsword', 'Espadão'], ['dagger', 'Adaga'],
          ['axe', 'Machado'], ['battleaxe', 'Machado duplo'], ['hammer', 'Martelo'], ['warhammer', 'Martelo de guerra'],
          ['spear', 'Lança'], ['staff', 'Cajado com orbe'], ['bow', 'Arco'], ['shield', 'Escudo'],
          ['pickaxe', 'Picareta'], ['shovel', 'Pá'], ['hoe', 'Enxada'], ['scythe', 'Foice'], ['rod', 'Vara de pesca']
        ],
        house: [
          ['plan_i', 'Planta I (retangular)'],
          ['plan_l', 'Planta em L'],
          ['plan_c', 'Planta em C / U'],
          ['plan_t', 'Planta em T'],
          ['plan_cross', 'Planta em cruz'],
          ['plan_court', 'Com pátio'],
          ['gable', 'Clássica: cabana'],
          ['steep', 'Clássica: chalé'],
          ['tower', 'Clássica: torre'],
          ['dome', 'Clássica: domo']
        ],
        // família "Recipientes" (chave interna 'chest' mantida: assets antigos continuam valendo)
        chest: [
          ['vase', 'Vaso'],
          ['amphora', 'Ânfora'],
          ['jug', 'Jarro'],
          ['pot', 'Pote com tampa'],
          ['bottle', 'Garrafa'],
          ['urn', 'Urna'],
          ['cauldron', 'Caldeirão'],
          ['barrel', 'Barril'],
          ['chest_round', 'Baú arredondado'],
          ['chest_flat', 'Baú reto'],
          ['crate', 'Caixote'],
          ['basket', 'Cesto'],
          ['sack', 'Saco']
        ],
        stall: [
          ['market_stall', 'Banca de feira'], ['a_tent', 'Tenda em A'], ['cone_tent', 'Tenda cônica'],
          ['pavilion', 'Pavilhão de mercador'], ['yurt', 'Tenda redonda (yurt)'], ['cart', 'Carroça-barraca']
        ],
        furniture: [
          ['table', 'Mesa'], ['round_table', 'Mesa redonda'], ['chair', 'Cadeira'], ['stool', 'Banqueta'], ['bench', 'Banco'],
          ['shelf', 'Estante com livros'], ['wardrobe', 'Armário'], ['bed', 'Cama'], ['counter', 'Balcão'], ['altar', 'Altar']
        ],
        rock: [
          ['boulder', '🪨 Pedregulho'],
          ['crystal', '💎 Cluster de Cristais'],
          ['pillar', '🏛️ Pilar de Ruína'],
          ['arch', '🌉 Arco de Pedra']
        ],
        plant: [
          ['mushroom', '🍄 Cogumelo'],
          ['cluster', '🍄 Família de Cogumelos'],
          ['flower', '🌺 Flor Gigante'],
          ['cactus', '🌵 Cacto']
        ]
      };

      function syncPropSubtypes(family, preferredSubtype) {
        const subEl = document.getElementById('mPropSubtype');
        const list = PROP_SUBTYPES[family] || PROP_SUBTYPES.weapon;
        if (!subEl) return list[0][0];
        const prev = preferredSubtype || subEl.value;
        const valid = list.some(([k]) => k === prev);
        if (typeof document.createElement === 'function' && subEl.innerHTML !== undefined) {
          subEl.innerHTML = '';
          list.forEach(([val, label]) => {
            const opt = document.createElement('option');
            opt.value = val;
            opt.textContent = label;
            if (subEl.appendChild) subEl.appendChild(opt);
          });
        }
        const chosen = valid ? prev : list[0][0];
        subEl.value = chosen;
        return chosen;
      }

      // ---- Recipientes de torno: perfil raio(altura) = base -> barriga(1.0) -> gargalo -> boca ----
      // hMul: altura relativa; mat 'ceramic'/'glass' quebram (destrutível), os demais são sólidos
      const LATHE = {
        vase:     { base: 0.55, bellyPos: 0.38, neck: 0.45, neckPos: 0.82, mouth: 0.62, handles: 0, lid: 0, bands: 1, hMul: 1.0, mat: 'ceramic' },
        amphora:  { base: 0.22, bellyPos: 0.48, neck: 0.32, neckPos: 0.80, mouth: 0.45, handles: 2, lid: 0, bands: 2, hMul: 1.05, mat: 'ceramic' },
        jug:      { base: 0.70, bellyPos: 0.38, neck: 0.50, neckPos: 0.82, mouth: 0.62, handles: 1, lid: 0, bands: 1, hMul: 0.85, mat: 'ceramic' },
        pot:      { base: 0.78, bellyPos: 0.55, neck: 0.88, neckPos: 0.90, mouth: 0.92, handles: 2, lid: 1, bands: 0, hMul: 0.55, mat: 'ceramic' },
        bottle:   { base: 0.92, bellyPos: 0.35, neck: 0.24, neckPos: 0.80, mouth: 0.30, handles: 0, lid: 0, bands: 1, hMul: 1.0, mat: 'glass' },
        urn:      { base: 0.42, bellyPos: 0.48, neck: 0.62, neckPos: 0.84, mouth: 0.72, handles: 2, lid: 1, bands: 2, hMul: 1.0, mat: 'ceramic' },
        cauldron: { base: 0.50, bellyPos: 0.42, neck: 0.84, neckPos: 0.90, mouth: 0.90, handles: 2, lid: 0, bands: 0, hMul: 0.62, mat: 'metal', legs: true },
        barrel:   { base: 0.84, bellyPos: 0.50, neck: 0.86, neckPos: 0.96, mouth: 0.84, handles: 0, lid: 1, bands: 3, hMul: 0.85, mat: 'wood', staves: true }
      };
      // Escala real dos recipientes (altura em voxels; personagem ~27): o slider de altura escolhe dentro da faixa.
      // Independe da grade — antes o modelo crescia junto com N (um barril em 64 ficava quase 3x maior que em 24).
      const CONTAINER_REAL_H = {
        vase: [7, 14], amphora: [11, 18], jug: [6, 11], pot: [5, 9], bottle: [4, 9], urn: [9, 16], cauldron: [8, 13],
        barrel: [12, 17], chest_round: [9, 13], chest_flat: [8, 12], crate: [8, 14], basket: [6, 10], sack: [7, 12]
      };
      function containerRealScale(subtype, width, height) {
        const R = CONTAINER_REAL_H[subtype] || [8, 14];
        const target = R[0] + (R[1] - R[0]) * Math.max(0, Math.min(1, (height - 6) / 16));
        let designH;
        const L = LATHE[subtype];
        if (L) designH = Math.max(5, height * L.hMul) + (L.legs ? 2.4 : 0) + (L.lid ? 1.6 : 0);
        else designH = Math.min(18.0, Math.max(6.0, height * 0.82)) * (subtype === 'basket' ? 1.15 : 1);
        const sReal = target / designH;
        const footprint = (2 * Math.min(9.5, width * 0.9) + 5) * sReal; // largura + alças/tampa/arco
        const Nreal = Math.max(12, Math.min(GRID_MAX, 2 * Math.ceil((Math.max(target + 4, footprint + 2)) / 2)));
        return { sReal, N: Nreal };
      }
      // controles de forma (só para recipientes de torno), criados aqui para não pesar o shell
      (function buildLatheUi() {
        const subField = document.getElementById('mPropSubtype');
        const host = subField && subField.closest ? subField.closest('.m-mod-block') : null;
        if (!host || typeof document.createElement !== 'function') return;
        const box = document.createElement('div');
        box.id = 'mLatheBox';
        box.className = 'm-lathe';
        const rng = (id, label, min, max, val) => `<div class="slider-row" style="margin-bottom:0;"><div class="slider-head"><span>${label}</span><span id="${id}Val">${val}</span></div><input id="${id}" type="range" min="${min}" max="${max}" step="1" value="${val}" /></div>`;
        const sel = (id, label, opts) => `<div class="m-field"><span class="m-field-lbl">${label}</span><select id="${id}" class="mtxt" style="flex:1;">${opts.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></div>`;
        box.innerHTML = '<div class="m-block-title">Forma do recipiente</div>'
          + rng('mLatheBelly', 'Barriga (sobe/desce)', -20, 20, 0)
          + rng('mLatheNeck', 'Gargalo (% do padrão)', 40, 180, 100)
          + rng('mLatheMouth', 'Boca (% do padrão)', 40, 180, 100)
          + sel('mLatheHandles', 'Alças', [['-1', 'Padrão do tipo'], ['0', 'Nenhuma'], ['1', 'Uma'], ['2', 'Duas']])
          + sel('mLatheLid', 'Tampa', [['-1', 'Padrão do tipo'], ['0', 'Aberto'], ['1', 'Com tampa']])
          + sel('mLatheBands', 'Faixas', [['-1', 'Padrão do tipo'], ['0', '0'], ['1', '1'], ['2', '2'], ['3', '3']]);
        host.appendChild(box);
        ['mLatheBelly', 'mLatheNeck', 'mLatheMouth'].forEach((id) => bindRangeLabel(id, id + 'Val'));
      })();
      function syncLatheUi() {
        const box = document.getElementById('mLatheBox');
        if (!box) return;
        const fam = document.getElementById('mPropFamily')?.value;
        const sub = document.getElementById('mPropSubtype')?.value;
        box.style.display = fam === 'chest' && LATHE[sub] ? '' : 'none';
      }

      // ---- Armas e ferramentas: escala real (1 voxel = 1u, humano ~28u ≈ 1,8 m → 1 m ≈ 15,5u) ----
      // len = faixa de comprimento total (o slider de altura escolhe dentro); headW/headH = cabeça no tamanho padrão.
      const TOOL_SPECS = {
        sword: { len: [13, 17], head: 'blade', grip: 4, guard: 'cross', bladeW: 1.5 },
        greatsword: { len: [21, 26], head: 'blade', grip: 6, guard: 'cross', bladeW: 2.2 },
        dagger: { len: [7, 10], head: 'blade', grip: 3, guard: 'cross', bladeW: 1.1 },
        axe: { len: [10, 14], head: 'axe', headW: 5, headH: 5 },
        battleaxe: { len: [18, 24], head: 'axe2', headW: 6, headH: 7 },
        hammer: { len: [9, 12], head: 'hammer', headW: 5, headH: 3 },
        warhammer: { len: [17, 22], head: 'warhammer', headW: 7, headH: 4 },
        spear: { len: [28, 34], head: 'spear', headW: 1.6, headH: 6 },
        staff: { len: [24, 28], head: 'orb', headW: 3, headH: 5 },
        pickaxe: { len: [12, 15], head: 'pick', headW: 6, headH: 3 },
        shovel: { len: [17, 20], head: 'shovel', headW: 6, headH: 6 },
        hoe: { len: [19, 23], head: 'hoe', headW: 4, headH: 4 },
        scythe: { len: [22, 26], head: 'scythe', headW: 12, headH: 5 },
        bow: { len: [18, 22], head: 'bow', headW: 4, headH: 0 },
        rod: { len: [34, 40], head: 'rod', headW: 2, headH: 0 },
        shield: { len: [12, 15], head: 'shield', headW: 6, headH: 0 }
      };
      // cabeça trocada à mão herda o tamanho padrão do tipo que tem essa cabeça
      const TOOL_HEADS = [['blade', 'Lâmina'], ['axe', 'Machado'], ['axe2', 'Machado duplo'], ['hammer', 'Martelo'], ['warhammer', 'Martelo com bico'],
        ['spear', 'Ponta de lança'], ['orb', 'Orbe'], ['pick', 'Picareta'], ['shovel', 'Pá'], ['hoe', 'Enxada'], ['scythe', 'Foice']];
      const TOOL_GUARDS = [['cross', 'Cruzeta'], ['disc', 'Disco'], ['none', 'Nenhuma']];
      function toolLayout(subtype, width, height, o) {
        const base = TOOL_SPECS[subtype] || TOOL_SPECS.sword;
        let spec = base;
        const headSel = String(o.toolHead || 'auto');
        if (headSel !== 'auto' && TOOL_HEADS.some(([k]) => k === headSel) && headSel !== base.head && ['blade', 'axe', 'axe2', 'hammer', 'warhammer', 'spear', 'orb', 'pick', 'shovel', 'hoe', 'scythe'].includes(base.head)) {
          const donor = Object.values(TOOL_SPECS).find((s) => s.head === headSel) || base;
          spec = { ...donor, len: base.len };
        }
        const f = Math.max(0, Math.min(1, (height - 6) / 16));
        const wMul = 0.7 + Math.max(0, Math.min(1, (width - 3) / 8)) * 0.6;
        const gripMul = Math.max(0.6, Math.min(1.6, (Number(o.toolGrip) || 100) / 100));
        let L = Math.round(spec.len[0] + (spec.len[1] - spec.len[0]) * f);
        const headW = Math.max(1, Math.round((spec.headW || 4) * wMul));
        const headH = Math.max(spec.head === 'bow' || spec.head === 'rod' || spec.head === 'shield' ? 0 : 2, Math.round((spec.headH || 0) * (0.85 + 0.3 * f)));
        let grip = 0;
        if (spec.head === 'blade') grip = Math.max(2, Math.round((spec.grip || 4) * gripMul));
        else if (!['bow', 'rod', 'shield'].includes(spec.head)) L = Math.max(headH + 4, Math.round(headH + (L - headH) * gripMul)); // cabo mais curto/longo
        const guardSel = String(o.toolGuard || 'auto');
        const guard = guardSel !== 'auto' && TOOL_GUARDS.some(([k]) => k === guardSel) ? guardSel : (spec.guard || 'none');
        const bladeW = (spec.bladeW || 1.5) * wMul;
        let xExt = Math.max(3, headW + 2, bladeW * 2.4 + 1);
        if (spec.head === 'shield') { L = 2 * headW + 1; xExt = headW + 1; }
        const N = Math.max(12, Math.min(GRID_MAX, 2 * Math.ceil(Math.max(L + 2, 2 * xExt + 4) / 2)));
        return { head: spec.head, L, headW, headH, grip, guard, bladeW, wMul, N };
      }

      // ---- Móveis: escala real (1 voxel = 1u, humano ~28u ≈ 1,8 m → 1 m ≈ 15,5u), frente para +Y ----
      // h = faixa de altura (slider de altura), a = comprimento/largura (slider de largura), b = profundidade (slider de espessura)
      const FURN_SPECS = {
        table: { h: [11, 13], a: [18, 28], b: [11, 15] },
        round_table: { h: [11, 13], a: [12, 18], b: [12, 18] },
        chair: { h: [13, 15], a: [7, 9], b: [7, 9] },
        stool: { h: [7, 9], a: [6, 8], b: [6, 8] },
        bench: { h: [7, 8], a: [20, 30], b: [5, 6] },
        shelf: { h: [26, 30], a: [12, 18], b: [5, 6] },
        wardrobe: { h: [28, 31], a: [14, 20], b: [8, 9] },
        bed: { h: [12, 15], a: [15, 24], b: [30, 33] },
        counter: { h: [14, 16], a: [22, 36], b: [7, 9] },
        altar: { h: [13, 16], a: [16, 22], b: [9, 12] }
      };
      function furnLayout(subtype, width, height, depth) {
        const sp = FURN_SPECS[subtype] || FURN_SPECS.table;
        const pick = (r, f) => r[0] + (r[1] - r[0]) * Math.max(0, Math.min(1, f));
        const even = (v) => Math.max(2, 2 * Math.round(v / 2));
        const H = Math.round(pick(sp.h, (height - 6) / 16));
        const A = even(pick(sp.a, (width - 3) / 8));
        const B = even(pick(sp.b, (depth - 2) / 8));
        const N = Math.max(12, Math.min(GRID_MAX, even(Math.max(H + 4, A + 4, B + 4))));
        return { H, A, B, N };
      }
      // ---- Barracas e tendas: escala real (1 voxel = 1u, humano ~28u), frente/entrada para +Y ----
      // h = altura total, a = largura (X), b = profundidade (Y) — os sliders escolhem dentro da faixa
      const STALL_SPECS = {
        market_stall: { h: [38, 46], a: [30, 46], b: [14, 18] },
        a_tent: { h: [28, 36], a: [28, 38], b: [36, 52] },
        cone_tent: { h: [38, 50], a: [30, 44], b: [30, 44] },
        pavilion: { h: [44, 56], a: [40, 56], b: [40, 56] },
        yurt: { h: [32, 40], a: [40, 56], b: [40, 56] },
        cart: { h: [30, 36], a: [30, 40], b: [16, 20] }
      };
      const STALL_CLOTH = [['stripes', 'Listrada'], ['plain', 'Lisa'], ['patched', 'Remendada']];
      const STALL_FLAP = [['waves', 'Em ondas'], ['straight', 'Reta'], ['fringe', 'Com franja']];
      const STALL_SIDES = [['open', 'Abertas'], ['tied', 'Cortina amarrada'], ['closed', 'Fechadas']];
      const STALL_GOODS = [['fruit', 'Frutas'], ['fish', 'Peixe'], ['cloth', 'Tecidos'], ['pots', 'Potes'], ['weapons', 'Armas'], ['none', 'Nada']];
      function stallLayout(subtype, width, height, depth) {
        const sp = STALL_SPECS[subtype] || STALL_SPECS.market_stall;
        const pick = (r, f) => r[0] + (r[1] - r[0]) * Math.max(0, Math.min(1, f));
        const even = (v) => Math.max(2, 2 * Math.round(v / 2));
        const H = Math.round(pick(sp.h, (height - 6) / 16));
        let A = even(pick(sp.a, (width - 3) / 8));
        let B = even(pick(sp.b, (depth - 2) / 8));
        if (subtype === 'cone_tent' || subtype === 'yurt' || subtype === 'pavilion') B = A; // planta redonda/quadrada
        const extra = subtype === 'a_tent' ? 16 : (subtype === 'cart' ? 14 : 8); // cordas, varal, aba
        const N = Math.max(16, Math.min(GRID_HARD_MAX, even(Math.max(H + 12, A + extra, B + extra))));
        return { H, A, B, N };
      }
      // ---- Pontos de interação (sentar, deitar, porta, balcão…) a partir da receita do gerador ----
      // Coordenadas locais do modelo (voxels a partir do centro; frente = +Y); z = altura acima da base;
      // face = ângulo do personagem relativo ao prop (0 = olhando para +Y local, π = olhando para o prop pela frente);
      // y: null = frente automática pela pegada (colisor) + 5.
      function interactPointsOf(gen) {
        if (!gen || gen.type !== 'prop' || !gen.opts) return null;
        const o = gen.opts, fam = o.family, sub = o.subtype;
        const width = Number(o.width) || 6, height = Number(o.height) || 14, depth = Number(o.depth) || 5;
        const P = Math.PI, pts = [];
        const front = (type, label, y, x = 0) => pts.push({ type, label, x, y, z: 0, face: P });
        if (fam === 'furniture') {
          const { H, A, B } = furnLayout(sub, width, height, depth);
          if (sub === 'chair') pts.push({ type: 'sit', label: 'Sentar', x: 0, y: 0, z: 8, face: 0 });
          else if (sub === 'stool') pts.push({ type: 'sit', label: 'Sentar', x: 0, y: 0, z: H, face: null });
          else if (sub === 'bench') for (let x = -A / 2 + 6; x <= A / 2 - 6; x += 10) pts.push({ type: 'sit', label: 'Sentar', x, y: 0, z: H, face: 0 });
          else if (sub === 'bed') {
            const yb = -B / 2 + 14.5; // cabeça no travesseiro
            if (A >= 20) { pts.push({ type: 'lie', label: 'Deitar', x: -A / 4, y: yb, z: 8, face: 0 }); pts.push({ type: 'lie', label: 'Deitar', x: A / 4, y: yb, z: 8, face: 0 }); }
            else pts.push({ type: 'lie', label: 'Deitar', x: 0, y: yb, z: 8, face: 0 });
          } else if (sub === 'shelf') front('read', 'Ler', B / 2 + 5);
          else if (sub === 'wardrobe') front('open', 'Abrir', B / 2 + 6);
          else if (sub === 'counter') front('shop', 'Comprar', B / 2 + 6);
          else if (sub === 'altar') front('use', 'Orar', B / 2 + 6);
        } else if (fam === 'stall') {
          const { A, B } = stallLayout(sub, width, height, depth);
          if (sub === 'market_stall' || sub === 'pavilion') front('shop', 'Comprar', B / 2 + 6);
          else if (sub === 'cart') front('shop', 'Comprar', B / 2 + 6, A / 2 - 6);
          else front('enter', 'Entrar', B / 2 + 6);
        } else if (fam === 'house' && HOUSE_PLANS[sub]) {
          const L = layoutModularHouse(HOUSE_PLANS[sub], Math.max(3, Math.min(11, width)), Math.max(6, Math.min(22, height)), Math.max(2, Math.min(10, depth)), houseParamsFrom(o), gen.seed);
          front('door', 'Porta', L.main.y1 + (L.porch ? 18 : 6), L.doorX);
        } else if (fam === 'chest' && ['chest_round', 'chest_flat', 'crate', 'barrel', 'basket', 'sack', 'pot', 'urn', 'cauldron'].includes(sub)) {
          front('open', 'Abrir', null);
        }
        return pts.length ? pts : null;
      }
      // ---- Casas modulares: alas (retângulos) + telhado por mapa de altura + anexos ----
      // Escala real fixa em voxels (humano ~28u ≈ 1,8 m → 1 m ≈ 15,5u): pé-direito 42–48 (~3 m),
      // porta 34 × 15 (1,2× o humano), planta 74–130 × 58–106 (5–8 m). Os sliders escolhem dentro da faixa.
      const HOUSE_PLANS = { plan_i: 'I', plan_l: 'L', plan_c: 'C', plan_t: 'T', plan_cross: '+', plan_court: 'O' };
      const HOUSE_ROOFS = [['gable', '2 águas'], ['hip', '4 águas'], ['steep', 'Íngreme'], ['vault', 'Abóbada'], ['flat', 'Plano com ameias']];
      const HOUSE_WALLS = [['wood', 'Madeira'], ['stone', 'Pedra'], ['plaster', 'Reboco'], ['timber', 'Enxaimel']];
      const HOUSE_ROOFMATS = [['tile', 'Telha'], ['thatch', 'Palha'], ['slate', 'Ardósia']];
      const HOUSE_TOWER_ROOFS = [['cone', 'Cone'], ['dome', 'Domo'], ['battlement', 'Ameias']];
      function houseParamsFrom(o) {
        const num = (v, d, a, b) => { const n = Number(v); return Math.max(a, Math.min(b, Number.isFinite(n) ? Math.round(n) : d)); };
        const en = (v, list, d) => (list.some(([k]) => k === v) ? v : d);
        return {
          floors: num(o.floors, 1, 1, 3),
          roofType: en(o.roofType, HOUSE_ROOFS, 'gable'),
          wallMat: en(o.wallMat, HOUSE_WALLS, 'wood'),
          roofMat: en(o.roofMat, HOUSE_ROOFMATS, 'tile'),
          towerPct: num(o.towerPct, 0, 0, 100),
          towerRoof: en(o.towerRoof, HOUSE_TOWER_ROOFS, 'cone'),
          chimneyPct: num(o.chimneyPct, 50, 0, 100),
          porchPct: num(o.porchPct, 50, 0, 100),
          balconyPct: num(o.balconyPct, 0, 0, 100)
        };
      }
      const HOUSE_MAX = GRID_HARD_MAX;
      function layoutModularHouse(plan, width, height, depth, hp, seed) {
        const rng = makeRng((seed ^ 0x51ED) >>> 0);
        const roll = (pct) => rng() * 100 < pct;
        let W = 40 + width * 6, Lm = 60 + depth * 7;
        const storyH = Math.round(40 + height * 0.36);
        const found = 4, ov = 4;
        const pitch = hp.roofType === 'steep' ? 1.25 : (hp.roofType === 'flat' ? 0 : 0.8);
        const tower = roll(hp.towerPct), chimney = roll(hp.chimneyPct), porch = roll(hp.porchPct);
        const build = (W, Lm, floors) => {
          // C e pátio: alas laterais mais finas e fachada larga o bastante para sobrar o vão do meio
          const Ws = (plan === 'C' || plan === 'O') ? Math.max(28, Math.round(W * 0.7)) : W;
          if (plan === 'C' || plan === 'O') Lm = Math.max(Lm, 2 * Ws + 30);
          const Ls = Math.round(Math.max(Lm * 0.62, plan === 'O' ? 2 * Ws : 0)), sf = Math.max(1, floors - 1);
          const w = [{ x0: -Lm / 2, x1: Lm / 2, y0: -W / 2, y1: W / 2, floors, main: true }];
          const back = (x0, x1, len, fl) => w.push({ x0, x1, y0: -W / 2 - len, y1: -W / 2 + 1, floors: fl });
          if (plan === 'L') back(Lm / 2 - W, Lm / 2, Ls, sf);
          if (plan === 'C' || plan === 'O') { back(-Lm / 2, -Lm / 2 + Ws, Ls, sf); back(Lm / 2 - Ws, Lm / 2, Ls, sf); }
          if (plan === 'T' || plan === '+') back(-W / 2, W / 2, Ls, sf);
          if (plan === '+') w.push({ x0: -W / 2, x1: W / 2, y0: W / 2 - 1, y1: W / 2 + Math.round(Ls * 0.55), floors: sf });
          if (plan === 'O') w.push({ x0: -Lm / 2, x1: Lm / 2, y0: -W / 2 - Ls - Ws + 1, y1: -W / 2 - Ls + 1, floors: sf });
          return w;
        };
        let floors = hp.floors, wings = build(W, Lm, floors);
        const rT = Math.max(12, Math.round(W * 0.3));
        const roofOf = (wg) => (hp.roofType === 'flat' ? 3 : (hp.roofType === 'vault' ? Math.min(wg.x1 - wg.x0, wg.y1 - wg.y0) / 2 + ov : (Math.min(wg.x1 - wg.x0, wg.y1 - wg.y0) / 2 + ov) * pitch));
        const totalH = () => found + Math.max(...wings.map((wg) => wg.floors * storyH + roofOf(wg))) + (tower ? storyH * 0.7 + rT * 1.8 - roofOf(wings[0]) : 0) + 2;
        while (floors > 1 && totalH() > HOUSE_MAX - 4) { floors--; wings = build(W, Lm, floors); }
        // cabe na grade: encolhe as alas se a planta ficar larga demais
        const span = () => {
          const xs = wings.flatMap((wg) => [wg.x0, wg.x1]), ys = wings.flatMap((wg) => [wg.y0, wg.y1]);
          return Math.max(Math.max(...xs) - Math.min(...xs) + 2 * ov + (tower ? rT : 0), Math.max(...ys) - Math.min(...ys) + 2 * ov + (porch ? 16 : 0) + (tower ? rT : 0));
        };
        for (let k = 0; k < 6 && span() > HOUSE_MAX - 6; k++) { const f = (HOUSE_MAX - 8) / span(); W = Math.max(40, Math.round(W * f)); Lm = Math.max(50, Math.round(Lm * f)); wings = build(W, Lm, floors); }
        // centraliza a planta (porta na frente, +Y)
        const xs = wings.flatMap((wg) => [wg.x0, wg.x1]), ys = wings.flatMap((wg) => [wg.y0, wg.y1]);
        const mx = (Math.max(...xs) + Math.min(...xs)) / 2, my = (Math.max(...ys) + Math.min(...ys) + (porch ? 13 : 0)) / 2;
        for (const wg of wings) { wg.x0 -= mx; wg.x1 -= mx; wg.y0 -= my; wg.y1 -= my; wg.wallTop = found + wg.floors * storyH; }
        const main = wings[0];
        const balcony = main.floors >= 2 && roll(hp.balconyPct);
        const doorX = Math.round((rng() - 0.5) * (main.x1 - main.x0) * 0.3);
        const Nh = Math.min(HOUSE_MAX, Math.max(48, 2 * Math.ceil((Math.max(span(), totalH()) + 4) / 2)));
        return {
          wings, main, W, Lm, storyH, found, ov, pitch, floors, tower, chimney, porch, balcony, rT, doorX, N: Nh,
          towerC: [main.x1 - 1, main.y1 - 1], chimC: [main.x0 + (main.x1 - main.x0) * 0.25, main.y0 + (main.y1 - main.y0) * 0.35],
          winPhase: Math.floor(rng() * 5)
        };
      }
      // controles da casa modular (criados aqui para não pesar o shell)
      (function buildHouseUi() {
        const subField = document.getElementById('mPropSubtype');
        const host = subField && subField.closest ? subField.closest('.m-mod-block') : null;
        if (!host || typeof document.createElement !== 'function') return;
        const box = document.createElement('div');
        box.id = 'mHouseBox';
        box.className = 'm-lathe';
        const rng = (id, label, min, max, val, step = 1) => `<div class="slider-row" style="margin-bottom:0;"><div class="slider-head"><span>${label}</span><span id="${id}Val">${val}</span></div><input id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${val}" /></div>`;
        const sel = (id, label, opts, val) => `<div class="m-field"><span class="m-field-lbl">${label}</span><select id="${id}" class="mtxt" style="flex:1;">${opts.map(([v, l]) => `<option value="${v}"${v === val ? ' selected' : ''}>${l}</option>`).join('')}</select></div>`;
        box.innerHTML = '<div class="m-block-title">Casa modular</div>'
          + sel('mHouseFloors', 'Andares', [['1', '1'], ['2', '2'], ['3', '3']], '1')
          + sel('mHouseRoof', 'Telhado', HOUSE_ROOFS, 'gable')
          + sel('mHouseWall', 'Paredes', HOUSE_WALLS, 'wood')
          + sel('mHouseRoofMat', 'Cobertura', HOUSE_ROOFMATS, 'tile')
          + rng('mHouseTower', 'Torre (chance %)', 0, 100, 0, 10)
          + sel('mHouseTowerRoof', 'Topo da torre', HOUSE_TOWER_ROOFS, 'cone')
          + rng('mHouseChimney', 'Chaminé (chance %)', 0, 100, 50, 10)
          + rng('mHousePorch', 'Varanda na porta (chance %)', 0, 100, 50, 10)
          + rng('mHouseBalcony', 'Sacada (chance %, 2+ andares)', 0, 100, 0, 10);
        host.appendChild(box);
        ['mHouseTower', 'mHouseChimney', 'mHousePorch', 'mHouseBalcony'].forEach((id) => bindRangeLabel(id, id + 'Val'));
      })();
      // controles das partes (armas e ferramentas)
      (function buildToolUi() {
        const subField = document.getElementById('mPropSubtype');
        const host = subField && subField.closest ? subField.closest('.m-mod-block') : null;
        if (!host || typeof document.createElement !== 'function') return;
        const box = document.createElement('div');
        box.id = 'mToolBox';
        box.className = 'm-lathe';
        const sel = (id, label, opts) => `<div class="m-field"><span class="m-field-lbl">${label}</span><select id="${id}" class="mtxt" style="flex:1;">${opts.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></div>`;
        box.innerHTML = '<div class="m-block-title">Partes</div>'
          + sel('mToolHead', 'Cabeça', [['auto', 'Padrão do tipo'], ...TOOL_HEADS])
          + sel('mToolGuard', 'Guarda', [['auto', 'Padrão do tipo'], ...TOOL_GUARDS])
          + '<div class="slider-row" style="margin-bottom:0;"><div class="slider-head"><span>Cabo (% do padrão)</span><span id="mToolGripVal">100</span></div><input id="mToolGrip" type="range" min="60" max="160" step="10" value="100" /></div>';
        host.appendChild(box);
        bindRangeLabel('mToolGrip', 'mToolGripVal');
      })();
      function syncToolUi() {
        const box = document.getElementById('mToolBox');
        if (!box) return;
        const fam = document.getElementById('mPropFamily')?.value;
        box.style.display = fam === 'weapon' ? '' : 'none';
      }
      // controles das barracas e tendas
      (function buildStallUi() {
        const subField = document.getElementById('mPropSubtype');
        const host = subField && subField.closest ? subField.closest('.m-mod-block') : null;
        if (!host || typeof document.createElement !== 'function') return;
        const box = document.createElement('div');
        box.id = 'mStallBox';
        box.className = 'm-lathe';
        const sel = (id, label, opts) => `<div class="m-field"><span class="m-field-lbl">${label}</span><select id="${id}" class="mtxt" style="flex:1;">${opts.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></div>`;
        box.innerHTML = '<div class="m-block-title">Barraca</div>'
          + sel('mStallCloth', 'Cobertura', STALL_CLOTH)
          + sel('mStallFlap', 'Aba', STALL_FLAP)
          + sel('mStallSides', 'Laterais', STALL_SIDES)
          + sel('mStallGoods', 'Mercadoria', STALL_GOODS);
        host.appendChild(box);
      })();
      function syncStallUi() {
        const box = document.getElementById('mStallBox');
        if (!box) return;
        box.style.display = document.getElementById('mPropFamily')?.value === 'stall' ? '' : 'none';
      }
      function syncHouseUi() {
        const box = document.getElementById('mHouseBox');
        if (!box) return;
        const fam = document.getElementById('mPropFamily')?.value;
        const sub = document.getElementById('mPropSubtype')?.value;
        box.style.display = fam === 'house' && HOUSE_PLANS[sub] ? '' : 'none';
      }

      bindRangeLabel('mPropWidth', 'mPropWidthVal');
      bindRangeLabel('mPropHeight', 'mPropHeightVal');
      bindRangeLabel('mPropDepth', 'mPropDepthVal');

      let propSeed = 100;
      function getPropUiOpts() {
        const fam = document.getElementById('mPropFamily')?.value || 'weapon';
        const list = PROP_SUBTYPES[fam] || PROP_SUBTYPES.weapon;
        const rawSub = document.getElementById('mPropSubtype')?.value;
        const sub = list.some(([k]) => k === rawSub) ? rawSub : list[0][0];
        return {
          family: fam,
          subtype: sub,
          width: parseInt(document.getElementById('mPropWidth')?.value || '6', 10) || 6,
          height: parseInt(document.getElementById('mPropHeight')?.value || '14', 10) || 14,
          depth: parseInt(document.getElementById('mPropDepth')?.value || '5', 10) || 5,
          detail: parseInt(document.getElementById('mPropDetail')?.value ?? '1', 10),
          floors: parseInt(document.getElementById('mHouseFloors')?.value ?? '1', 10) || 1,
          roofType: document.getElementById('mHouseRoof')?.value || 'gable',
          wallMat: document.getElementById('mHouseWall')?.value || 'wood',
          roofMat: document.getElementById('mHouseRoofMat')?.value || 'tile',
          towerPct: parseInt(document.getElementById('mHouseTower')?.value ?? '0', 10) || 0,
          towerRoof: document.getElementById('mHouseTowerRoof')?.value || 'cone',
          chimneyPct: parseInt(document.getElementById('mHouseChimney')?.value ?? '50', 10),
          porchPct: parseInt(document.getElementById('mHousePorch')?.value ?? '50', 10),
          balconyPct: parseInt(document.getElementById('mHouseBalcony')?.value ?? '0', 10) || 0,
          toolHead: document.getElementById('mToolHead')?.value || 'auto',
          stallCloth: document.getElementById('mStallCloth')?.value || 'stripes',
          stallFlap: document.getElementById('mStallFlap')?.value || 'waves',
          stallSides: document.getElementById('mStallSides')?.value || 'open',
          stallGoods: document.getElementById('mStallGoods')?.value || 'fruit',
          toolGuard: document.getElementById('mToolGuard')?.value || 'auto',
          toolGrip: parseInt(document.getElementById('mToolGrip')?.value ?? '100', 10) || 100,
          bellyShift: parseInt(document.getElementById('mLatheBelly')?.value ?? '0', 10) || 0,
          neckMul: parseInt(document.getElementById('mLatheNeck')?.value ?? '100', 10) || 100,
          mouthMul: parseInt(document.getElementById('mLatheMouth')?.value ?? '100', 10) || 100,
          handles: parseInt(document.getElementById('mLatheHandles')?.value ?? '-1', 10),
          lid: parseInt(document.getElementById('mLatheLid')?.value ?? '-1', 10),
          bands: parseInt(document.getElementById('mLatheBands')?.value ?? '-1', 10),
          colMain: document.getElementById('mPropColMain')?.value || '#8A5A2B',
          colSec: document.getElementById('mPropColSec')?.value || '#9AA3A8',
          colAcc: document.getElementById('mPropColAcc')?.value || '#F59E0B',
          colGem: document.getElementById('mPropColGem')?.value || '#38BDF8'
        };
      }

      // Engrossa para 2 voxels tudo que, numa camada, tem 1 voxel de espessura em X ou em Y
      // (paredes de pano, grades, travessas, linhas diagonais). Cresce para dentro do modelo,
      // só ocupa vazios e usa a mesma cor; cálculo sobre uma cópia da camada (sem efeito cascata).
      function thickenThinWalls() {
        const c = (N - 1) / 2;
        for (let z = 0; z < N; z++) {
          const src = vol[z].slice(), dst = vol[z];
          const at = (x, y) => (x < 0 || y < 0 || x >= N || y >= N ? 0 : src[y * N + x]);
          const fill = (x, y, v) => { if (x >= 0 && y >= 0 && x < N && y < N && !dst[y * N + x]) dst[y * N + x] = v; };
          for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
            const v = src[y * N + x];
            if (!v) continue;
            const thinX = !at(x - 1, y) && !at(x + 1, y);
            const thinY = !at(x, y - 1) && !at(x, y + 1);
            if (!thinX && !thinY) continue;
            const dx = x < c ? 1 : -1, dy = y < c ? 1 : -1;
            if (thinX) fill(x + dx, y, v);
            if (thinY) fill(x, y + dy, v);
            if (thinX && thinY) fill(x + dx, y + dy, v);
          }
        }
      }

      function generateModularProp(opts = {}, seed = propSeed) {
        const ui = getPropUiOpts();
        const o = { ...ui, ...(opts || {}) };
        const family = String(o.family || 'weapon');
        const famSubs = PROP_SUBTYPES[family] || PROP_SUBTYPES.weapon;
        const subtype = famSubs.some(([k]) => k === o.subtype) ? o.subtype : famSubs[0][0];
        const width = Math.max(3, Math.min(11, parseInt(o.width, 10) || 6));
        const height = Math.max(6, Math.min(22, parseInt(o.height, 10) || 14));
        const depth = Math.max(2, Math.min(10, parseInt(o.depth, 10) || 5));
        const detail = Math.max(0, Math.min(2, Number.isFinite(o.detail) ? o.detail : 1));
        const rng = makeRng(seed);
        pushUndo('gen-prop');
        editingKey = null;
        let houseLay = null, houseParams = null, realScale = null, toolLay = null, toolParams = null, furnLay = null, stallLay = null, stallParams = null;
        if (family === 'stall') {
          const en = (v, list, d) => (list.some(([k]) => k === v) ? v : d);
          stallParams = { stallCloth: en(o.stallCloth, STALL_CLOTH, 'stripes'), stallFlap: en(o.stallFlap, STALL_FLAP, 'waves'), stallSides: en(o.stallSides, STALL_SIDES, 'open'), stallGoods: en(o.stallGoods, STALL_GOODS, 'fruit') };
          stallLay = stallLayout(subtype, width, height, depth);
          realScale = { sReal: 1, N: stallLay.N };
          if (N !== realScale.N) newVolume(realScale.N, GRID_HARD_MAX);
        }
        if (family === 'furniture') {
          furnLay = furnLayout(subtype, width, height, depth);
          realScale = { sReal: 1, N: furnLay.N };
          if (N !== realScale.N) newVolume(realScale.N, GRID_HARD_MAX);
        }
        if (family === 'weapon') {
          toolParams = { toolHead: String(o.toolHead || 'auto'), toolGuard: String(o.toolGuard || 'auto'), toolGrip: Number(o.toolGrip) || 100 };
          toolLay = toolLayout(subtype, width, height, toolParams);
          realScale = { sReal: 1, N: toolLay.N };
          if (N !== realScale.N) newVolume(realScale.N, GRID_HARD_MAX);
        }
        if (family === 'chest') {
          realScale = containerRealScale(subtype, width, height);
          if (N !== realScale.N) newVolume(realScale.N, GRID_HARD_MAX);
        }
        if (family === 'house' && HOUSE_PLANS[subtype]) {
          houseParams = houseParamsFrom(o);
          houseLay = layoutModularHouse(HOUSE_PLANS[subtype], width, height, depth, houseParams, seed);
          if (N !== houseLay.N) newVolume(houseLay.N, GRID_HARD_MAX);
        }

        const cMain = o.colMain || '#8A5A2B';
        const cSec = o.colSec || '#9AA3A8';
        const cAcc = o.colAcc || '#F59E0B';
        const cGem = o.colGem || '#38BDF8';

        // 1..3 Main | 4..6 Sec | 7..9 Acc | 10..12 Gem | 13 White | 14 Dark | 15 Outline
        pal = [
          'rgba(0,0,0,0)',
          shadeHex(cMain, 0.74), cMain, shadeHex(cMain, 1.24),
          shadeHex(cSec, 0.74), cSec, shadeHex(cSec, 1.24),
          shadeHex(cAcc, 0.75), cAcc, shadeHex(cAcc, 1.25),
          shadeHex(cGem, 0.75), cGem, shadeHex(cGem, 1.28),
          '#FFFFFF', '#1B1B1B', '#3B2219'
        ];
        const MAIN_D = 1, MAIN = 2, MAIN_L = 3;
        const SEC_D = 4, SEC = 5, SEC_L = 6;
        const ACC_D = 7, ACC = 8, ACC_L = 9;
        const GEM_D = 10, GEM = 11, GEM_L = 12;
        const WHITE = 13, DARK = 14;

        for (let z = 0; z < N; z++) vol[z].fill(0);
        const s = realScale ? realScale.sReal : N / 24; // recipientes: escala real; demais: proporcional à grade
        const cx = (N - 1) / 2;
        const cy = (N - 1) / 2;

        const pBox = (x0, x1, y0, y1, z0, z1, fn) => {
          const ix0 = Math.max(0, Math.floor(cx + x0 * s)), ix1 = Math.min(N - 1, Math.ceil(cx + x1 * s));
          const iy0 = Math.max(0, Math.floor(cy + y0 * s)), iy1 = Math.min(N - 1, Math.ceil(cy + y1 * s));
          const iz0 = Math.max(0, Math.floor(z0 * s)), iz1 = Math.min(N - 1, Math.ceil(z1 * s));
          for (let iz = iz0; iz <= iz1; iz++) {
            const lz = iz / s;
            for (let iy = iy0; iy <= iy1; iy++) {
              const ly = (iy - cy) / s;
              for (let ix = ix0; ix <= ix1; ix++) {
                const lx = (ix - cx) / s;
                if (lx >= x0 - 0.15 && lx <= x1 + 0.15 && ly >= y0 - 0.15 && ly <= y1 + 0.15 && lz >= z0 - 0.15 && lz <= z1 + 0.15) {
                  const v = typeof fn === 'function' ? fn(lx, ly, lz) : fn;
                  if (v > 0) vol[iz][iy * N + ix] = v;
                }
              }
            }
          }
        };
        const pEllip = (ox, oy, oz, rx, ry, rz, fn) => {
          const ix0 = Math.max(0, Math.floor(cx + (ox - rx) * s)), ix1 = Math.min(N - 1, Math.ceil(cx + (ox + rx) * s));
          const iy0 = Math.max(0, Math.floor(cy + (oy - ry) * s)), iy1 = Math.min(N - 1, Math.ceil(cy + (oy + ry) * s));
          const iz0 = Math.max(0, Math.floor((oz - rz) * s)), iz1 = Math.min(N - 1, Math.ceil((oz + rz) * s));
          for (let iz = iz0; iz <= iz1; iz++) {
            const lz = iz / s;
            for (let iy = iy0; iy <= iy1; iy++) {
              const ly = (iy - cy) / s;
              for (let ix = ix0; ix <= ix1; ix++) {
                const lx = (ix - cx) / s;
                const d = ((lx - ox) / rx) ** 2 + ((ly - oy) / ry) ** 2 + ((lz - oz) / rz) ** 2;
                if (d <= 1.04) {
                  const v = typeof fn === 'function' ? fn(lx, ly, lz, d) : fn;
                  if (v > 0) vol[iz][iy * N + ix] = v;
                }
              }
            }
          }
        };

        let outKind = 'solid';
        let dropKey = null;
        let latheParams = null;

        if (family === 'weapon') {
          // Armas e ferramentas por partes, em escala real (1 voxel = 1u; humano ~28u): cabo + cabeça + guarda.
          outKind = 'pickable';
          const T = toolLay;
          const L = T.L, top = L - 1, wm = T.wMul, head = T.head;
          const hw = T.headW, hh = T.headH;
          const shaft = (z0, z1, fn) => pBox(-0.5, 0.5, -0.5, 0.5, z0, z1, fn || ((lx, ly, lz) => (detail >= 1 && (Math.round(lz) % 6) === 0) ? MAIN_D : MAIN));
          const band = (z) => { if (detail >= 1) pBox(-1, 1, -1, 1, z, z, ACC); };
          if (head === 'blade') {
            const g = T.grip;
            pEllip(0, 0, 0.8, 1.3, 1.3, 1.0, detail >= 2 ? GEM : ACC); // pomo
            shaft(1, g, (lx, ly, lz) => (Math.round(lz) & 1) ? MAIN : MAIN_D); // empunhadura enrolada
            let bz = g + 1;
            if (T.guard === 'cross') {
              const gw = Math.max(2.5, T.bladeW * 2.4);
              pBox(-gw, gw, -0.5, 0.5, g + 1, g + 2, (lx) => Math.abs(lx) > gw - 0.8 ? ACC_L : ACC);
              if (detail >= 2) pBox(-0.5, 0.5, -1.5, 1.5, g + 1, g + 2, GEM);
              bz = g + 3;
            } else if (T.guard === 'disc') {
              pEllip(0, 0, g + 1.5, 2.2, 2.2, 0.9, ACC);
              bz = g + 3;
            }
            for (let z = bz; z <= top; z++) {
              const tip = Math.max(0, z - (top - 3)) / 3; // ponta: afina nos 3 últimos
              const w = Math.max(0.5, T.bladeW * (1 - tip * 0.75));
              pBox(-w, w, -0.5, 0.5, z, z, (lx) => (Math.abs(lx) < 0.6 && detail >= 1 && z < top - 1) ? SEC_L : (z === top ? SEC_L : SEC));
            }
          } else if (head === 'axe' || head === 'axe2') {
            shaft(0, top);
            const zc = top - hh / 2 - 0.5;
            const wing = (dir) => {
              for (let i = 0; i < hw; i++) {
                const x = dir * (i + 1.5), t = (i + 1) / hw;
                const half = hh * (0.35 + 0.65 * t * t) / 2;
                pBox(x, x, -0.5, 0.5, zc - half, zc + half, i >= hw - 1 ? SEC_L : SEC);
              }
            };
            wing(1);
            if (head === 'axe2') wing(-1);
            else pBox(-1.5, -1.5, -0.5, 0.5, zc - 1, zc + 1, SEC_D); // contrapeso
            band(Math.round(zc - hh / 2) - 1);
            if (detail >= 2) pBox(-0.5, 0.5, -1.5, 1.5, zc, zc, GEM);
          } else if (head === 'hammer' || head === 'warhammer') {
            shaft(0, top - hh);
            const z0 = top - hh + 1;
            if (head === 'hammer') {
              pBox(-hw / 2, hw / 2, -1.5, 1.5, z0, top, (lx) => Math.abs(lx) > hw / 2 - 0.8 ? SEC_L : SEC);
            } else {
              pBox(-hw / 2, 0.5, -1.5, 1.5, z0, top, (lx) => lx < -hw / 2 + 0.8 ? SEC_L : SEC);
              for (let i = 0; i < Math.ceil(hw / 2); i++) { // bico
                const x = 1.5 + i, t = i / Math.max(1, hw / 2 - 1);
                const half = Math.max(0, (hh - 1) / 2 * (1 - t));
                const zc = top - hh / 2 + 0.5;
                pBox(x, x, -0.5, 0.5, zc - half, zc + half, i === Math.ceil(hw / 2) - 1 ? SEC_L : SEC);
              }
            }
            band(z0 - 1);
            if (detail >= 2) pBox(-0.5, 0.5, -0.5, 0.5, top + 1, top + 1, GEM);
          } else if (head === 'spear') {
            shaft(0, top - hh - 1);
            pBox(-1, 1, -1, 1, top - hh - 1, top - hh, ACC); // alvado
            for (let z = top - hh + 1, k = 0; z <= top; z++, k++) {
              const t = (k + 0.5) / hh;
              const w = Math.max(0.5, hw * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.15)), 0.8));
              pBox(-w, w, -0.5, 0.5, z, z, (lx) => Math.abs(lx) < 0.6 ? SEC_L : SEC);
            }
          } else if (head === 'orb') {
            shaft(0, top - 4);
            for (const [x0, x1, y0, y1] of [[-2.5, -1.5, -0.5, 0.5], [1.5, 2.5, -0.5, 0.5], [-0.5, 0.5, -2.5, -1.5], [-0.5, 0.5, 1.5, 2.5]]) {
              pBox(x0, x1, y0, y1, top - 5, top - 2, ACC); // garras
            }
            const r = Math.max(1.5, hw * 0.6);
            pEllip(0, 0, top - 2, r, r, r, (lx, ly, lz, d) => d < 0.3 ? GEM_L : GEM);
          } else if (head === 'pick') {
            shaft(0, top);
            pBox(-1, 1, -1, 1, top - 2, top, ACC);
            for (let i = 1; i <= hw; i++) {
              const t = i / hw, zc = top - 1 - t * t * 2.5, th = Math.max(0, 1 - t);
              for (const dir of [-1, 1]) pBox(dir * (i + 0.5), dir * (i + 0.5), -0.5, 0.5, zc - th, zc + th * 0.5, i === hw ? SEC_L : SEC);
            }
          } else if (head === 'shovel') {
            for (let z = 0; z <= hh; z++) { // lâmina embaixo (pá fincada no chão)
              const w = hw / 2 * (z === 0 ? 0.55 : (z === 1 ? 0.85 : 1));
              pBox(-w, w, -0.5, 0.5, z, z, z === 0 ? SEC_L : SEC);
            }
            pBox(-1, 1, -1, 1, hh + 1, hh + 2, ACC);
            shaft(hh + 3, top - 2);
            pBox(-2.5, 2.5, -0.5, 0.5, top - 1, top, MAIN_D); // punho em T
          } else if (head === 'hoe') {
            shaft(0, top);
            pBox(0.5, 1.5, -0.5, 0.5, top - 1, top, SEC_D); // pescoço
            pBox(1.5, 2.5, -hw / 2, hw / 2, top - hh, top, (lx, ly, lz) => lz < top - hh + 1 ? SEC_L : SEC);
          } else if (head === 'scythe') {
            shaft(0, top);
            const pz = Math.round(L * 0.55);
            pBox(0.5, 2.5, -0.5, 0.5, pz, pz + 1, MAIN_D); // manete
            for (let i = 1; i <= hw; i++) {
              const t = i / hw, zc = top - 1 - t * t * 4, th = 1.6 * (1 - t) + 0.5;
              pBox(-(i + 0.5), -(i + 0.5), -0.5, 0.5, zc - th, zc + 0.5, (lx, ly, lz) => (lz < zc - th + 1 || i === hw) ? SEC_L : SEC);
            }
            band(top - 1);
          } else if (head === 'bow') {
            const mid = top / 2;
            for (let z = 0; z <= top; z++) {
              const u = (z - mid) / mid, x = hw * (1 - u * u) - hw / 2;
              const grip = Math.abs(u) < 0.14;
              pBox(x - 0.5, x + 0.5, -0.5, 0.5, z, z, grip ? (detail >= 1 ? ACC : MAIN_D) : (Math.abs(u) > 0.9 ? MAIN_D : MAIN));
            }
            pBox(-hw / 2 - 0.5, -hw / 2 - 0.5, 0.5, 0.5, 1, top - 1, WHITE); // corda
          } else if (head === 'rod') {
            pBox(-0.5, 0.5, -0.5, 0.5, 0, 5, MAIN_D); // cabo de cortiça
            pBox(0.5, 0.5, 0.5, 0.5, 6, top, (lx, ly, lz) => (detail >= 1 && (Math.round(lz) % 7) === 0) ? ACC : MAIN_L);
            pBox(1.5, 2.5, -0.5, 0.5, 4, 6, ACC); // carretilha
            pBox(1.5, 1.5, 0.5, 0.5, top, top, WHITE);
            const bob = Math.max(8, Math.round(L * 0.3));
            pBox(1.5, 1.5, 0.5, 0.5, top - bob + 2, top, WHITE); // linha
            pEllip(1.5, 0.5, top - bob, 1.0, 1.0, 1.2, (lx, ly, lz) => lz > top - bob ? WHITE : GEM); // boia
          } else {
            // escudo redondo, de pé sobre a borda
            const R = hw;
            pEllip(0, 0, R, R, 1.0, R, (lx, ly, lz, d) => {
              if (d > 0.78) return detail >= 1 ? ACC : MAIN_D;
              if (d < 0.06) return detail >= 2 ? GEM : SEC_L;
              if (d < 0.14) return SEC;
              return (Math.floor((lx + R) / 3) & 1) ? MAIN : MAIN_D;
            });
          }
        } else if (family === 'house' && houseLay) {
          outKind = 'solid';
          const H = houseLay, hp = houseParams;
          const vc = (N - 1) / 2;
          const inRect = (wg, x, y, m = 0) => x >= wg.x0 - m && x <= wg.x1 + m && y >= wg.y0 - m && y <= wg.y1 + m;
          // perfil do telhado da ala (altura acima do topo da parede) na coluna (x, y), ou -1
          const roofProfile = (wg, x, y) => {
            if (!inRect(wg, x, y, H.ov)) return -1;
            const alongX = (wg.x1 - wg.x0) >= (wg.y1 - wg.y0);
            const hs = (alongX ? (wg.y1 - wg.y0) : (wg.x1 - wg.x0)) / 2;
            const d = alongX ? Math.abs(y - (wg.y0 + wg.y1) / 2) : Math.abs(x - (wg.x0 + wg.x1) / 2);
            const e = alongX ? Math.min(x - wg.x0, wg.x1 - x) : Math.min(y - wg.y0, wg.y1 - y);
            const k = hs + H.ov - d;
            if (k < 0) return -1;
            if (hp.roofType === 'flat') return 1;
            if (hp.roofType === 'vault') return Math.sqrt(Math.max(0, (hs + H.ov) ** 2 - d * d)) * 0.85;
            if (hp.roofType === 'hip') return H.pitch * Math.max(0, Math.min(k, e + H.ov));
            return H.pitch * k;
          };
          const hash = (a, b, c) => ((Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) >>> 0);
          // grade de "dentro da parede" para achar fachadas
          const inW = new Uint8Array(N * N);
          for (let iy = 0; iy < N; iy++) for (let ix = 0; ix < N; ix++) {
            const x = ix - vc, y = iy - vc;
            if (H.wings.some((wg) => inRect(wg, x, y))) inW[iy * N + ix] = 1;
          }
          const isIn = (ix, iy) => ix >= 0 && iy >= 0 && ix < N && iy < N && inW[iy * N + ix] === 1;
          const wallCol = (z, t, ix, iy, floorBase) => {
            const m = hp.wallMat;
            if (m === 'stone') {
              const row = Math.floor(z / 4);
              if (z % 4 === 0 || ((t + (row & 1) * 5) % 10) === 0) return SEC_D;
              return (hash(ix, iy, row) & 3) ? SEC : SEC_L;
            }
            if (m === 'plaster') return (hash(ix, iy, z) % 9) ? MAIN_L : MAIN;
            if (m === 'timber') {
              // enxaimel: frechais em cima/embaixo, esteios a cada ~1 m (16u), travessa na altura do peitoril e,
              // em um painel a cada 3, uma diagonal inteira atravessando o andar (inclinação constante, linha contínua)
              const zr = z - floorBase, P = 16;
              if (zr <= 1 || zr >= H.storyH - 2) return MAIN_D;
              const tp = t % P, panel = Math.floor(t / P);
              if (tp === 0) return MAIN_D;
              if (zr === Math.round(H.storyH * 0.3)) return MAIN_D;
              if (panel % 3 === 1) {
                const along = (panel & 2) ? P - tp : tp;
                if (Math.abs(along - (zr - 2) * P / (H.storyH - 4)) < 0.75) return MAIN_D;
              }
              return WHITE;
            }
            return ((z >> 1) & 1) ? MAIN : MAIN_D; // madeira: tábuas horizontais
          };
          const roofCol = (ix, iy, z) => {
            if (hp.roofMat === 'thatch') { const h = hash(ix, iy, z >> 1) % 5; return h === 0 ? ACC_D : (h < 3 ? ACC : ACC_L); }
            if (hp.roofMat === 'slate') return ((ix + iy + z) & 1) ? ACC_D : ACC;
            return (z % 3 === 0) ? ACC_D : ((((ix + iy) >> 1) + z) % 4 === 0 ? ACC_L : ACC); // telha
          };
          const doorW = 15, doorH = Math.min(H.storyH - 6, 34);
          const towerTop = H.main.wallTop + Math.round(H.storyH * 0.7);
          for (let iy = 0; iy < N; iy++) {
            for (let ix = 0; ix < N; ix++) {
              const x = ix - vc, y = iy - vc;
              const inside = isIn(ix, iy);
              let wallTop = 0, roofZ = -1;
              for (const wg of H.wings) {
                if (inRect(wg, x, y)) wallTop = Math.max(wallTop, wg.wallTop);
                const r = roofProfile(wg, x, y);
                if (r >= 0) roofZ = Math.max(roofZ, Math.round(wg.wallTop + r));
              }
              // fachada com FD voxels de profundidade: a parede é maciça e, vista de cima achatada, a tela
              // amostra fileiras de dentro; com 1 voxel só, janelas/porta/vigas sumiam (fachada branca lisa)
              const FD = 3;
              let nx = 0, ny = 0, frontOut = false;
              for (let k = 1; k <= FD; k++) {
                if (!isIn(ix + k, iy) || !isIn(ix - k, iy)) nx = 1;
                if (!isIn(ix, iy + k)) { ny = 1; frontOut = true; } else if (!isIn(ix, iy - k)) ny = 1;
              }
              const edge = inside && (nx || ny);
              const corner = inside && nx && ny;
              const front = inside && frontOut && inRect(H.main, x, y) && y > H.main.y1 - FD - 0.5;
              const t = ny ? ix : iy; // coordenada ao longo da parede
              const zTop = Math.min(N - 1, Math.max(inside ? roofZ : roofZ, inside ? wallTop : -1));
              for (let z = 0; z <= zTop; z++) {
                let c = 0;
                if (inside && z < H.found) c = (z === H.found - 1) ? SEC_L : SEC_D;
                else if (inside && z < wallTop) {
                  const f = Math.floor((z - H.found) / H.storyH), fb = H.found + f * H.storyH, zr = z - fb;
                  c = wallCol(z, t, ix, iy, fb);
                  if (corner && detail >= 1) c = hp.wallMat === 'stone' ? SEC_L : MAIN_D;
                  else if (edge && detail >= 1) {
                    // porta na frente da ala principal
                    if (front && f === 0 && Math.abs(x - H.doorX) <= doorW / 2) {
                      if (zr < doorH) c = (Math.abs(x - H.doorX) >= doorW / 2 - 0.6 || zr >= doorH - 1) ? ACC_D : ((Math.abs(x - H.doorX - doorW * 0.25) < 0.6 && Math.abs(zr - doorH * 0.5) < 0.6) ? ACC_L : MAIN_D);
                    } else {
                      // janelas por espaçamento, longe dos cantos
                      const ph = ((t + H.winPhase) % 26 + 26) % 26; // janela ~0,8 m (13u) a cada 26u
                      const nearCorner = !(isIn(ix + 6, iy) || !ny) || !(isIn(ix - 6, iy) || !ny) || !(isIn(ix, iy + 6) || !nx) || !(isIn(ix, iy - 6) || !nx);
                      const w0 = Math.round(H.storyH * 0.32), w1 = Math.round(H.storyH * 0.72);
                      if (!nearCorner && ph >= 7 && ph <= 19 && zr >= w0 && zr <= w1) {
                        c = (ph === 7 || ph === 19 || zr === w0 || zr === w1) ? (hp.wallMat === 'stone' ? SEC_L : MAIN_D) : (((zr - w0) === Math.round((w1 - w0) / 2) || ph === 13) ? GEM_D : GEM);
                      }
                    }
                  }
                } else if (roofZ >= 0 && z <= roofZ) {
                  if (inside) c = z > roofZ - 2 ? roofCol(ix, iy, z) : wallCol(z, t, ix, iy, H.found + (H.floors - 1) * H.storyH);
                  else if (z > roofZ - 2 && z >= H.found + H.storyH - 2) c = roofCol(ix, iy, z); // beiral
                }
                if (c) vol[z][iy * N + ix] = c;
              }
              // ameias do telhado plano
              if (hp.roofType === 'flat' && edge && roofZ >= 0 && ((t >> 2) & 1)) for (let z = roofZ + 1; z <= Math.min(N - 1, roofZ + 7); z++) vol[z][iy * N + ix] = SEC_L;
            }
          }
          // chaminé
          if (H.chimney && hp.roofType !== 'flat') {
            const [cxh, cyh] = H.chimC;
            const top = Math.min(N - 1, H.main.wallTop + Math.round(roofProfile(H.main, cxh, cyh)) + 12);
            for (let iy = Math.round(vc + cyh - 4); iy <= Math.round(vc + cyh + 4); iy++) for (let ix = Math.round(vc + cxh - 4); ix <= Math.round(vc + cxh + 4); ix++) {
              if (ix < 0 || iy < 0 || ix >= N || iy >= N) continue;
              for (let z = H.found; z <= top; z++) vol[z][iy * N + ix] = z >= top - 2 ? SEC_D : ((Math.floor(z / 3) + (ix >> 2)) % 3 ? SEC : SEC_L);
            }
          }
          // varanda na porta: deck, 2 postes e cobertura
          if (H.porch) {
            const pw = doorW / 2 + 10, pd = 14, slab = H.found + Math.round(H.storyH * 0.85);
            for (let iy = Math.round(vc + H.main.y1 + 1); iy <= Math.round(vc + H.main.y1 + pd); iy++) for (let ix = Math.round(vc + H.doorX - pw); ix <= Math.round(vc + H.doorX + pw); ix++) {
              if (ix < 0 || iy < 0 || ix >= N || iy >= N) continue;
              const dy = iy - (vc + H.main.y1), post = (Math.abs(ix - (vc + H.doorX - pw)) < 2.5 || Math.abs(ix - (vc + H.doorX + pw)) < 2.5) && dy > pd - 4;
              for (let z = 0; z < H.found; z++) vol[z][iy * N + ix] = MAIN_D;
              if (post) for (let z = H.found; z < slab; z++) vol[z][iy * N + ix] = MAIN_D;
              const sz = slab + Math.round((pd - dy) * 0.5);
              for (let z = sz; z <= Math.min(N - 1, sz + 2); z++) vol[z][iy * N + ix] = roofCol(ix, iy, z);
            }
          }
          // sacada no 2º andar
          if (H.balcony) {
            const bw = Math.round((H.main.x1 - H.main.x0) * 0.3), bz = H.found + H.storyH;
            for (let iy = Math.round(vc + H.main.y1 + 1); iy <= Math.round(vc + H.main.y1 + 9); iy++) for (let ix = Math.round(vc - bw); ix <= Math.round(vc + bw); ix++) {
              if (ix < 0 || iy < 0 || ix >= N || iy >= N) continue;
              vol[bz][iy * N + ix] = MAIN_D; vol[bz + 1][iy * N + ix] = MAIN_D; vol[bz + 2][iy * N + ix] = MAIN_D;
              const rail = iy === Math.round(vc + H.main.y1 + 9) || ix === Math.round(vc - bw) || ix === Math.round(vc + bw);
              if (rail) for (let z = bz + 3; z <= bz + 15; z++) if (z >= bz + 14 || (ix % 3) === 0 || (iy % 3) === 0) vol[z][iy * N + ix] = MAIN_D;
            }
          }
          // torre redonda no canto da frente (paredes de pedra + topo)
          if (H.tower) {
            const [tx, ty] = H.towerC;
            for (let iy = 0; iy < N; iy++) for (let ix = 0; ix < N; ix++) {
              const dx = ix - vc - tx, dy = iy - vc - ty, d = Math.hypot(dx, dy);
              if (d > H.rT + 1.5) continue;
              let top = -1;
              if (d <= H.rT) top = towerTop;
              let capTop = -1;
              if (hp.towerRoof === 'cone') capTop = towerTop + Math.round(H.rT * 1.8 * Math.max(0, 1 - d / (H.rT + 1.5)));
              else if (hp.towerRoof === 'dome') capTop = d <= H.rT + 0.5 ? towerTop + Math.round(Math.sqrt(Math.max(0, (H.rT + 0.5) ** 2 - d * d))) : -1;
              for (let z = 0; z <= Math.min(N - 1, Math.max(top, capTop)); z++) {
                let c = 0;
                if (z <= top) {
                  const slit = d > H.rT - 2.5 && (((Math.round(Math.atan2(dy, dx) * 4) & 3) === 0)) && (z % H.storyH) > H.storyH * 0.45 && (z % H.storyH) < H.storyH * 0.7;
                  c = slit ? GEM_D : (((Math.floor(z / 3) + Math.round(Math.atan2(dy, dx) * 3)) & 1) ? SEC : SEC_L);
                } else if (z <= capTop) c = hp.towerRoof === 'dome' ? (z > capTop - 2 ? ACC_L : ACC) : roofCol(ix, iy, z);
                if (c) vol[z][iy * N + ix] = c;
              }
              if (hp.towerRoof === 'battlement' && d <= H.rT && d > H.rT - 3 && ((Math.round(Math.atan2(dy, dx) * 5) & 1))) {
                for (let z = towerTop + 1; z <= Math.min(N - 1, towerTop + 7); z++) vol[z][iy * N + ix] = SEC_L;
              }
            }
          }
        } else if (family === 'house') {
          outKind = 'solid';
          const hw = Math.min(9.5, width * 0.85);
          const hd = Math.min(8.5, Math.max(4.0, depth * 0.85));
          const wallTop = Math.max(4.5, Math.min(14, height * 0.58));
          const roofTop = Math.min(22.2, height + 2);
          // Fundação de pedra
          pBox(-hw - 0.6, hw + 0.6, -hd - 0.6, hd + 0.6, 0, 1.8, SEC_D);
          if (subtype === 'tower') {
            const rad = Math.min(hw, hd);
            for (let lz = 1.8; lz <= roofTop - 2.0; lz += 0.5) {
              pEllip(0, 0, lz, rad, rad, 0.55, (lx, ly) => {
                if (detail >= 1 && ly > rad * 0.72 && Math.abs(lx) < 1.5 && lz < 7.2) return MAIN_D;
                if (detail >= 1 && ly > rad * 0.72 && Math.abs(lx) < 1.2 && lz > roofTop - 7 && lz < roofTop - 4.2) return GEM_L;
                return ((Math.round(lx + ly + lz) & 1) === 0) ? SEC : SEC_L;
              });
            }
            // Ameias no topo
            for (let a = 0; a < 8; a++) {
              const ang = (a / 8) * Math.PI * 2;
              pBox(Math.cos(ang) * rad - 0.9, Math.cos(ang) * rad + 0.9, Math.sin(ang) * rad - 0.9, Math.sin(ang) * rad + 0.9, roofTop - 2.0, roofTop, SEC_L);
            }
            if (detail >= 2) pBox(-0.4, 0.4, -0.4, 0.4, roofTop, Math.min(23.5, roofTop + 3), ACC);
          } else if (subtype === 'dome') {
            const rx = hw, ry = hd, rz = Math.max(6, roofTop - 1.8);
            pEllip(0, 0, 1.8, rx, ry, rz, (lx, ly, lz) => {
              if (detail >= 1 && ly > ry * 0.65 && Math.abs(lx) <= 1.7 && lz <= 6.5) return MAIN_D;
              if (detail >= 1 && Math.abs(lx) >= rx * 0.72 && Math.abs(ly) <= 1.4 && lz >= 4.5 && lz <= 7.5) return GEM_L;
              return lz > rz * 0.55 ? ACC : MAIN;
            });
          } else {
            // gable / steep
            pBox(-hw, hw, -hd, hd, 1.8, wallTop, (lx, ly, lz) => {
              if (detail >= 1 && Math.abs(lx) >= hw - 1.1 && Math.abs(ly) >= hd - 1.1) return MAIN_D;
              if (detail >= 1 && ly >= hd - 0.8 && Math.abs(lx) <= 1.6 && lz <= 7.2) return (Math.abs(lx) < 0.7 && lz > 3.6 && lz < 4.6) ? ACC_L : MAIN_D;
              if (detail >= 1 && ((Math.abs(lx) >= hw - 0.8 && Math.abs(ly) <= 1.4) || (ly >= hd - 0.8 && Math.abs(Math.abs(lx) - hw * 0.55) <= 1.1)) && lz >= 4.5 && lz <= 7.2) return GEM_L;
              return MAIN_L;
            });
            const roofH = Math.max(3.5, roofTop - wallTop);
            const steepFactor = subtype === 'steep' ? 1.25 : 0.95;
            for (let lz = wallTop; lz <= roofTop; lz += 0.5) {
              const frac = (lz - wallTop) / roofH;
              const span = Math.max(0.5, (hw + 1.2) * (1 - frac * steepFactor));
              pBox(-span, span, -hd - 1.0, hd + 1.0, lz, lz + 0.6, (lx, ly) => (Math.abs(lx) >= span - 1.1 || Math.abs(ly) >= hd + 0.1) ? ACC : MAIN_L);
            }
            if (detail >= 2) pBox(hw * 0.4, hw * 0.4 + 2.0, -hd * 0.6, -hd * 0.6 + 2.0, wallTop, Math.min(23.2, roofTop + 1.5), SEC);
          }
        } else if (family === 'chest') {
          outKind = 'solid';
          const hw = Math.min(9.5, width * 0.88);
          const hd = Math.min(7.5, Math.max(3.0, depth * 0.78));
          const topZ = Math.min(18.0, Math.max(6.0, height * 0.82));
          if (LATHE[subtype]) {
            const L = LATHE[subtype];
            const pick = (v, def) => (Number.isFinite(v) && v >= 0 ? v : def);
            const num = (v, def) => (Number.isFinite(Number(v)) ? Number(v) : def);
            latheParams = {
              bellyShift: Math.max(-20, Math.min(20, num(o.bellyShift, 0))),
              neckMul: Math.max(40, Math.min(180, num(o.neckMul, 100))),
              mouthMul: Math.max(40, Math.min(180, num(o.mouthMul, 100))),
              handles: Math.max(-1, Math.min(2, num(o.handles, -1))),
              lid: Math.max(-1, Math.min(1, num(o.lid, -1))),
              bands: Math.max(-1, Math.min(3, num(o.bands, -1)))
            };
            const P = latheParams;
            const handles = pick(P.handles, L.handles), lid = pick(P.lid, L.lid), bands = pick(P.bands, L.bands);
            const bellyPos = Math.max(0.15, Math.min(0.8, L.bellyPos + P.bellyShift / 100));
            const neckPos = Math.max(bellyPos + 0.12, Math.min(0.97, L.neckPos));
            const neckR = Math.min(1.3, L.neck * P.neckMul / 100);
            const mouthR = Math.min(1.35, L.mouth * P.mouthMul / 100);
            const R = Math.min(9.5, width * 0.8);
            const oval = Math.min(1, 0.55 + depth * 0.09);
            const legH = L.legs ? 2.4 : 0;
            const H = Math.min(22.5 - legH - (lid ? 1.6 : 0), Math.max(5, height * L.hMul));
            const z0 = legH;
            const pts = [[0, L.base], [bellyPos, 1], [neckPos, neckR], [1, mouthR]];
            const prof = (t) => {
              if (t <= 0) return pts[0][1];
              for (let i = 1; i < pts.length; i++) {
                if (t <= pts[i][0]) {
                  const [t0, r0] = pts[i - 1], [t1, r1] = pts[i];
                  const u = (t - t0) / Math.max(1e-6, t1 - t0);
                  return r0 + (r1 - r0) * (1 - Math.cos(u * Math.PI)) / 2;
                }
              }
              return pts[pts.length - 1][1];
            };
            const bandAt = (t) => {
              if (!bands || detail < 1) return false;
              for (let b = 1; b <= bands; b++) if (Math.abs(t - b / (bands + 1)) * H < 0.45) return true;
              return false;
            };
            const glass = L.mat === 'glass';
            const cavity = !lid ? 1.4 : 0;
            for (let iz = 0; iz < N; iz++) {
              const lz = iz / s;
              const t = (lz - z0) / H;
              if (t < 0 || t > 1) continue;
              const rr = R * prof(t);
              for (let iy = 0; iy < N; iy++) {
                const ly = (iy - cy) / s / oval;
                for (let ix = 0; ix < N; ix++) {
                  const lx = (ix - cx) / s;
                  const d = Math.hypot(lx, ly);
                  if (d > rr + 0.05) continue;
                  // boca aberta: oco no topo, fundo escuro
                  if (cavity && lz > z0 + H - cavity && d < rr - Math.max(0.9, 1.1 / s)) { if (lz > z0 + H - cavity * 0.55) continue; vol[iz][iy * N + ix] = DARK; continue; }
                  let c;
                  if (L.staves) c = (Math.floor((Math.atan2(ly, lx) + Math.PI) / (Math.PI / 8)) & 1) ? MAIN : MAIN_D;
                  else c = t > 0.96 ? MAIN_L : MAIN;
                  if (glass) c = t > 0.55 ? GEM_L : GEM;
                  if (bandAt(t)) c = (detail >= 2 && ((Math.floor((Math.atan2(ly, lx) + Math.PI) * 4) + Math.floor(lz * 2)) & 1)) ? ACC : SEC;
                  vol[iz][iy * N + ix] = c;
                }
              }
            }
            // tampa + pegador
            if (lid) {
              const topR = R * prof(1) + 0.3;
              pEllip(0, 0, z0 + H + 0.5, topR, topR * oval, 0.7, L.staves ? MAIN_D : SEC);
              pEllip(0, 0, z0 + H + 1.4, Math.max(0.7, R * 0.14), Math.max(0.7, R * 0.14), 0.8, ACC);
            }
            // alças: arcos para fora entre o ombro e o gargalo (pote/caldeirão: orelhas na borda)
            if (handles) {
              const rim = subtype === 'pot' || subtype === 'cauldron';
              const t1 = rim ? 0.78 : Math.max(bellyPos + 0.05, neckPos - 0.22), t2 = rim ? 0.97 : neckPos + 0.02;
              const bulge = rim ? 1.3 : 1.6 + R * 0.12;
              const sides = handles === 1 ? [1] : [1, -1];
              for (const sd of sides) {
                for (let k = 0; k <= 28; k++) {
                  const u = k / 28;
                  const t = t1 + (t2 - t1) * u;
                  const px = R * prof(t) + Math.sin(u * Math.PI) * bulge;
                  const hr = Math.max(0.55, 0.6 / s);
                  pEllip(sd * px, 0, z0 + t * H, hr, hr, hr, rim ? SEC : ACC);
                }
              }
            }
            // pés do caldeirão
            if (L.legs) {
              for (let k = 0; k < 3; k++) {
                const a = Math.PI / 2 + k * (2 * Math.PI / 3);
                const lr = R * L.base * 0.9;
                pBox(Math.cos(a) * lr - 0.6, Math.cos(a) * lr + 0.6, Math.sin(a) * lr * oval - 0.6, Math.sin(a) * lr * oval + 0.6, 0, z0 + 0.6, SEC_D);
              }
            }
            outKind = L.mat === 'ceramic' || L.mat === 'glass' ? 'destructible' : 'solid';
            if (outKind === 'destructible') dropKey = 'stone_chunk';
          } else if (subtype === 'basket') {
            // cesto: paredes trançadas, fundo escuro e alça em arco
            const bh = topZ * 0.62;
            const wt = Math.max(0.9, 1.2 / s); // parede com pelo menos 1 voxel em qualquer escala
            pBox(-hw, hw, -hd, hd, 0, bh, (lx, ly, lz) => {
              const wall = Math.abs(lx) >= hw - wt || Math.abs(ly) >= hd - wt || lz < wt;
              if (!wall) return lz < wt * 1.8 ? DARK : 0;
              return ((Math.round(lx + ly) + Math.round(lz * 1.5)) & 1) ? MAIN : MAIN_L;
            });
            if (detail >= 1) {
              for (let k = 0; k <= 32; k++) {
                const a = (k / 32) * Math.PI;
                const hr = Math.max(0.5, 0.6 / s);
                pEllip(-Math.cos(a) * (hw - 0.4), 0, bh + Math.sin(a) * Math.min(hw, topZ * 0.55), hr, hr, hr, MAIN_D);
              }
            }
          } else if (subtype === 'sack') {
            // saco: corpo mole + boca amarrada
            const sz = topZ * 0.42;
            pEllip(0, 0, sz, hw * 0.92, hd * 0.92, sz, (lx, ly, lz) => ((Math.round(lx * 0.7 + lz * 0.5)) % 3 === 0 ? MAIN_D : MAIN));
            pEllip(0, 0, sz * 2 + 0.6, hw * 0.35, hd * 0.35, 1.0, SEC);
            pEllip(0, 0, sz * 2 + 1.8, hw * 0.45, hd * 0.45, 1.3, MAIN_L);
          } else if (subtype === 'barrel') {
            const rad = Math.min(hw, hd);
            for (let lz = 0; lz <= topZ; lz += 0.5) {
              const bulge = 1 + Math.sin((lz / topZ) * Math.PI) * 0.22;
              const isBand = detail >= 1 && (Math.abs(lz - topZ * 0.22) < 0.8 || Math.abs(lz - topZ * 0.78) < 0.8);
              pEllip(0, 0, lz, rad * bulge, rad * bulge, 0.55, isBand ? SEC : MAIN);
            }
          } else if (subtype === 'crate') {
            pBox(-hw, hw, -hd, hd, 0, topZ, (lx, ly, lz) => {
              const rim = detail >= 1 && (Math.abs(lx) >= hw - 1.1 || Math.abs(ly) >= hd - 1.1 || lz < 1.1 || lz > topZ - 1.1 || Math.abs(lx - ly) < 0.9);
              return rim ? (detail >= 2 ? SEC : MAIN_D) : MAIN;
            });
          } else {
            // chest_round / chest_flat
            const baseH = topZ * 0.55;
            pBox(-hw, hw, -hd, hd, 0, baseH, (lx, ly, lz) => {
              const strap = detail >= 1 && (Math.abs(Math.abs(lx) - hw * 0.62) <= 0.8 || Math.abs(lx) >= hw - 0.9 || Math.abs(ly) >= hd - 0.8);
              return strap ? SEC : MAIN;
            });
            if (detail >= 2) {
              // Baú aberto com ouro & joias!
              pBox(-hw + 0.8, hw - 0.8, -hd + 0.8, hd - 0.8, baseH - 1.0, baseH + 1.5, (lx, ly) => ((Math.round(lx * 2 + ly) & 3) === 0) ? GEM_L : ACC_L);
              pBox(-hw, hw, -hd - 1.2, -hd + 1.2, baseH, Math.min(22.5, topZ + 2.0), MAIN_D);
            } else {
              for (let lz = baseH; lz <= topZ; lz += 0.5) {
                const frac = (lz - baseH) / Math.max(1, topZ - baseH);
                const ry = subtype === 'chest_round' ? hd * Math.sqrt(Math.max(0.08, 1 - frac * frac)) : hd;
                pBox(-hw, hw, -ry, ry, lz, lz + 0.6, (lx) => (detail >= 1 && (Math.abs(Math.abs(lx) - hw * 0.62) <= 0.8 || Math.abs(lx) >= hw - 0.9)) ? SEC : MAIN);
              }
            }
            if (detail >= 1) pBox(-1.4, 1.4, hd - 0.2, hd + 1.1, baseH - 1.4, baseH + 1.2, ACC_L);
          }
        } else if (family === 'rock') {
          outKind = 'destructible';
          dropKey = 'stone_chunk';
          const rx = Math.min(9.5, width * 0.92);
          const ry = Math.min(9.5, Math.max(3.5, depth * 0.95));
          const rz = Math.min(20.0, height * 0.92);
          if (subtype === 'crystal') {
            pEllip(0, 0, 2.0, rx * 0.85, ry * 0.85, 3.2, SEC_D);
            const spires = 4 + detail * 2;
            for (let k = 0; k < spires; k++) {
              const ang = (k / spires) * Math.PI * 2 + rng() * 0.4;
              const ox = k === 0 ? 0 : Math.cos(ang) * (rx * 0.48);
              const oy = k === 0 ? 0 : Math.sin(ang) * (ry * 0.48);
              const sh = k === 0 ? rz : rz * (0.55 + rng() * 0.35);
              const sr = k === 0 ? Math.max(1.8, rx * 0.36) : Math.max(1.2, rx * 0.24);
              for (let lz = 0; lz <= sh; lz += 0.5) {
                const taper = Math.max(0.25, 1 - Math.max(0, lz - sh * 0.65) / (sh * 0.36));
                pEllip(ox, oy, lz, sr * taper, sr * taper, 0.55, lz > sh * 0.75 ? GEM_L : GEM);
              }
            }
          } else if (subtype === 'pillar') {
            pBox(-rx * 0.65, rx * 0.65, -ry * 0.65, ry * 0.65, 0, 2.2, MAIN_D);
            pBox(-rx * 0.45, rx * 0.45, -ry * 0.45, ry * 0.45, 2.0, rz, (lx, ly, lz) => {
              if (detail >= 1 && lz < 5.0 && ((Math.round(lx + ly) & 1) === 0)) return ACC;
              if (detail >= 2 && Math.abs(lz - rz * 0.5) < 1.2) return GEM;
              return MAIN;
            });
            pBox(-rx * 0.62, rx * 0.62, -ry * 0.62, ry * 0.62, Math.max(3, rz - 2.0), rz, MAIN_L);
          } else if (subtype === 'arch') {
            const span = Math.max(3.5, rx * 0.55);
            for (const sx of [-1, 1]) pBox(sx * span - 1.8, sx * span + 1.8, -ry * 0.5, ry * 0.5, 0, rz * 0.65, MAIN);
            pBox(-span - 2.2, span + 2.2, -ry * 0.55, ry * 0.55, rz * 0.62, rz, (lx, ly, lz) => (detail >= 2 && Math.abs(lx) < 1.2) ? GEM : MAIN_L);
          } else {
            // boulder
            const pA = rng() * 6.28, pB = rng() * 6.28;
            for (let z = 0; z < N; z++) {
              const lz = z / s;
              for (let y = 0; y < N; y++) {
                const ly = (y - cy) / s;
                for (let x = 0; x < N; x++) {
                  const lx = (x - cx) / s;
                  const facet = Math.abs(Math.sin(lx * 0.55 + pA) * Math.cos(ly * 0.55 + pB)) * 0.22;
                  const d = (lx / rx) ** 2 + (ly / ry) ** 2 + ((lz - 1.5) / rz) ** 2 + facet;
                  if (d <= 1.0 && lz >= 0) {
                    let col = lz > rz * 0.78 ? MAIN_L : (lz > rz * 0.42 ? MAIN : MAIN_D);
                    if (detail >= 1 && lz > rz * 0.62 && Math.sin(lx + ly) > 0.4) col = ACC;
                    if (detail >= 2 && lz > rz * 0.88 && Math.hypot(lx, ly) < 2.2) col = GEM_L;
                    vol[z][y * N + x] = col;
                  }
                }
              }
            }
          }
        } else if (family === 'stall') {
          // Barracas e tendas em escala real. Célula inteira k = voxel k a partir do centro; z = camada; frente +Y.
          outKind = 'solid';
          const { H, A, B } = stallLay;
          const sp = stallParams;
          // cores extras (frutas, peixe) no fim da paleta
          const XR = pal.length; pal.push('#DC2626', '#F59E0B', '#FACC15', '#65A30D', '#94A3B8', '#7C3AED');
          const RED = XR, ORANGE = XR + 1, YELLOW = XR + 2, GREEN = XR + 3, SILVER = XR + 4, PURPLE = XR + 5;
          const half = N / 2;
          const put = (x, y, z, c) => {
            const ix = half + x, iy = half + y;
            if (ix < 0 || iy < 0 || ix >= N || iy >= N || z < 0 || z >= N || !c) return;
            vol[z][iy * N + ix] = c;
          };
          const box = (xa, xb, ya, yb, za, zb, c) => {
            for (let z = Math.max(0, za); z <= Math.min(N - 1, zb); z++) for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) put(x, y, z, typeof c === 'function' ? c(x, y, z) : c);
          };
          const hsh = (a, b, c) => ((Math.imul(a + 999, 73856093) ^ Math.imul(b + 999, 19349663) ^ Math.imul(c + 999, 83492791)) >>> 0);
          // pano: listrado (faixas de 4 ao longo de 'u'), liso, remendado
          const cloth = (u, x, y, z) => {
            if (sp.stallCloth === 'stripes') return (Math.floor((u + 400) / 4) & 1) ? WHITE : ACC;
            if (sp.stallCloth === 'patched') { const h = hsh(x >> 2, y >> 2, z >> 2) % 7; return h === 0 ? ACC_L : (h === 1 ? MAIN_L : ACC); }
            return ACC;
          };
          const pole = (x, y, z0, z1) => box(x, x + 1, y, y + 1, z0, z1, MAIN_D);
          const flapDepth = (x) => sp.stallFlap === 'straight' ? 3 : (sp.stallFlap === 'fringe' ? ((x & 1) ? 5 : 3) : (((x + 400) % 4) < 2 ? 4 : 3));
          // mercadoria em cima de uma superfície (x0..x1, y0..y1) na camada z
          const goods = (x0, x1, y0, y1, z) => {
            const kind = sp.stallGoods;
            if (kind === 'none') return;
            if (kind === 'fruit') {
              const cols = [RED, ORANGE, YELLOW, GREEN];
              for (let cx0 = x0, k = 0; cx0 + 5 <= x1; cx0 += 7, k++) {
                box(cx0, cx0 + 5, y0, y1, z, z + 1, MAIN_D); // caixote
                for (let x = cx0 + 1; x <= cx0 + 4; x++) for (let y = y0 + 1; y <= y1 - 1; y++) put(x, y, z + 2, cols[(k + ((x + y) & 1)) % cols.length]);
                for (let x = cx0 + 2; x <= cx0 + 3; x++) put(x, Math.round((y0 + y1) / 2), z + 3, cols[k % cols.length]);
              }
            } else if (kind === 'fish') {
              box(x0, x1, y0, y1, z, z, WHITE); // gelo
              for (let x = x0 + 1; x + 4 <= x1; x += 3) for (let y = y0 + 1; y <= y1 - 1; y += 2) { box(x, x + 3, y, y, z + 1, z + 1, SILVER); put(x + 3, y, z + 1, SEC_D); }
            } else if (kind === 'cloth') {
              const cols = [ACC, GEM, PURPLE, YELLOW, WHITE, GREEN];
              for (let x = x0, k = 0; x + 4 <= x1; x += 6, k++) for (let l = 0; l < 3 + (k % 2); l++) box(x, x + 4, y0 + 1, y1 - 1, z + l, z + l, cols[(k + l) % cols.length]);
            } else if (kind === 'pots') {
              for (let x = x0, k = 0; x + 2 <= x1; x += 4, k++) {
                const h = 2 + (k % 3);
                box(x, x + 2, y0 + 1, y0 + 3, z, z + h, k % 2 ? MAIN_L : SEC);
                put(x + 1, y0 + 2, z + h, SEC_D); // boca
              }
            } else if (kind === 'weapons') {
              box(x0, x1, y0, y0, z, z + 1, MAIN_D); // suporte
              for (let x = x0 + 1; x <= x1 - 1; x += 3) { box(x, x, y0 + 1, y0 + 1, z, z + 1, MAIN_D); box(x, x, y0 + 1, y0 + 1, z + 2, z + 2, ACC_D); box(x, x, y0 + 1, y0 + 1, z + 3, z + 11, SEC_L); }
            }
          };
          if (subtype === 'market_stall') {
            const x0 = -A / 2, x1 = A / 2 - 1, y0 = -B / 2, y1 = B / 2 - 1;
            const hc = 14, cy0 = y1 - 5;
            box(x0 + 1, x1 - 1, cy0, y1, 0, hc - 2, (x, y) => (y === y1 && detail >= 1 && ((x + 400) % 5) === 0) ? MAIN_D : MAIN); // balcão
            box(x0, x1, cy0, y1 + 1, hc - 1, hc - 1, MAIN_L);
            const front = H - 6, back = H;
            for (const [px, py, top] of [[x0, y1, front], [x1 - 1, y1, front], [x0, y0, back], [x1 - 1, y0, back]]) pole(px, py, 0, top);
            for (let y = y0 - 1; y <= y1 + 2; y++) { // toldo inclinado para a frente
              const z = Math.round(back + (front - back) * (y - y0) / (y1 - y0 + 1));
              for (let x = x0 - 1; x <= x1 + 1; x++) put(x, y, z + 1, cloth(x, x, y, z));
            }
            for (let x = x0 - 1; x <= x1 + 1; x++) { // aba da frente
              const zf = front + 1 - Math.round((front - back) * 3 / (y1 - y0 + 1));
              for (let d = 0; d < flapDepth(x); d++) put(x, y1 + 2, zf - d, cloth(x, x, y1 + 2, zf));
            }
            if (sp.stallSides !== 'open') for (const sx of [x0 - 1, x1 + 1]) box(sx, sx, y0, sp.stallSides === 'closed' ? y1 : y0 + 3, hc, back - 1, (x, y, z) => cloth(z, x, y, z));
            goods(x0 + 2, x1 - 2, cy0, y1, hc);
          } else if (subtype === 'a_tent') {
            const wt = A / 2, y0 = -B / 2, y1 = B / 2 - 1, Ht = H;
            const zAt = (ax) => Math.round(Ht * (1 - ax / wt));
            for (let y = y0; y <= y1; y++) for (let x = -wt; x < wt; x++) {
              const ax = Math.abs(x + 0.5);
              const z1 = zAt(ax - 0.5), z0 = Math.max(0, zAt(ax + 0.5));
              for (let z = z0; z <= z1; z++) put(x, y, z, cloth(y, x, y, z));
            }
            for (const yy of [y0, y1]) { // paredes de trás e da frente (com entrada)
              for (let z = 0; z < Ht; z++) for (let x = -wt; x < wt; x++) {
                const ax = Math.abs(x + 0.5);
                if (zAt(ax) <= z) continue;
                const door = yy === y1 && ax < wt * 0.42 * (1 - z / (Ht * 0.75)) && z < Ht * 0.75;
                if (door) { put(x, yy - 3, z, DARK); continue; } // entrada aberta: escuro dentro
                put(x, yy, z, cloth(x, x, yy, z));
              }
            }
            box(0, 0, y0 - 1, y1 + 1, Ht, Ht, MAIN_D); // cumeeira
            pole(0, y1 + 1, 0, Ht); pole(0, y0 - 2, 0, Ht);
            if (detail >= 1) for (const [yy, dy] of [[y1 + 2, 1], [y0 - 2, -1]]) { // cordas + estacas
              for (let k = 0; k <= 6; k++) put(0, yy + dy * k, Math.round(Ht * (1 - k / 6)), WHITE);
              box(0, 0, yy + dy * 6, yy + dy * 6, 0, 1, MAIN_D);
            }
            if (sp.stallGoods !== 'none' && detail >= 1) goods(-wt + 3, wt - 4, y1 + 4, y1 + 7, 0);
          } else if (subtype === 'cone_tent' || subtype === 'yurt') {
            const R = A / 2;
            const yurt = subtype === 'yurt';
            const Hw = yurt ? Math.round(H * 0.55) : 0;
            const surf = (r) => yurt
              ? (r > R ? -1 : Hw + Math.round((H - Hw) * Math.pow(Math.max(0, 1 - (r / R) * (r / R)), 0.75)))
              : (r > R ? -1 : Math.round(H * (1 - r / R)));
            for (let y = -R; y < R; y++) for (let x = -R; x < R; x++) {
              const r = Math.hypot(x + 0.5, y + 0.5);
              if (r > R) continue;
              const ang = Math.atan2(x + 0.5, y + 0.5); // 0 = frente (+Y)
              const zTop = surf(r);
              const zLow = Math.max(0, surf(Math.min(R, r + 1)) - (r + 1 > R ? 0 : 0));
              const isWall = yurt && r > R - 1.2;
              const door = Math.abs(ang) < (yurt ? 0.2 : 0.3) && (yurt ? true : r > R * 0.45);
              const doorTop = yurt ? Math.round(Hw * 0.8) : Math.round(H * 0.42);
              const col = (z) => {
                if (yurt) {
                  if (z <= Hw && isWall) return (detail >= 1 && (z === Math.round(Hw * 0.5) || z === Math.round(Hw * 0.5) + 1)) ? ACC : ((((Math.round(ang * 12) + z) & 3) === 0 && detail >= 1) ? MAIN_L : WHITE);
                  return (r < 3) ? MAIN_D : (sp.stallCloth === 'stripes' && (Math.floor((ang + 4) * 4) & 1) ? ACC : WHITE);
                }
                if (sp.stallCloth === 'stripes') return (Math.floor((ang + 4) * 3) & 1) ? WHITE : ACC;
                return cloth(z, x, y, z);
              };
              const zFrom = isWall ? 0 : Math.min(zTop, Math.max(zLow, yurt ? Hw : 0));
              for (let z = zFrom; z <= zTop; z++) {
                if (door && z < doorTop && (yurt ? isWall : true)) { if (r > R - 1.5) put(x, y - (yurt ? 0 : 0), z, yurt ? MAIN : DARK); continue; }
                put(x, y, z, col(z));
              }
            }
            if (!yurt) for (const [dx, dy] of [[-1, -1], [1, -1], [0, 1]]) for (let k = 0; k < 6; k++) put(dx * Math.ceil(k / 2), dy * Math.ceil(k / 2), H + k, MAIN_D); // mastros cruzados
            if (yurt) { box(-1, 0, -1, 0, H, H + 1, MAIN_D); box(-3, 2, R - 1, R - 1, Math.round(Hw * 0.8), Math.round(Hw * 0.8), MAIN_D); }
          } else if (subtype === 'pavilion') {
            const S = A / 2, Hw = Math.round(H * 0.5), eave = S + 2;
            for (let y = -eave; y < eave; y++) for (let x = -eave; x < eave; x++) { // telhado em pirâmide
              const m = Math.max(Math.abs(x + 0.5), Math.abs(y + 0.5));
              const z1 = Hw + Math.round((eave - m) * (H - Hw) / eave), z0 = Hw + Math.round((eave - m - 1) * (H - Hw) / eave);
              for (let z = Math.max(Hw, z0); z <= z1; z++) put(x, y, z, cloth(Math.abs(x + 0.5) > Math.abs(y + 0.5) ? y : x, x, y, z));
            }
            for (let x = -eave; x < eave; x++) for (const yy of [-eave, eave - 1]) for (let d = 0; d < flapDepth(x); d++) put(x, yy, Hw - d, cloth(x, x, yy, Hw)); // sanefa
            for (let y = -eave; y < eave; y++) for (const xx of [-eave, eave - 1]) for (let d = 0; d < flapDepth(y); d++) put(xx, y, Hw - d, cloth(y, xx, y, Hw));
            for (const px of [-S, S - 2]) for (const py of [-S, S - 2]) pole(px, py, 0, Hw);
            const sides = sp.stallSides;
            if (sides !== 'open') {
              for (let z = 0; z < Hw - 3; z++) for (let k = -S; k < S; k++) {
                const edge = Math.min(k + S, S - 1 - k);
                const tiedOk = sides === 'tied' ? edge < 4 + Math.round(3 * z / Hw) : true;
                if (!tiedOk) continue;
                put(k, -S, z, cloth(z, k, -S, z)); put(-S, k, z, cloth(z, -S, k, z)); put(S - 1, k, z, cloth(z, S - 1, k, z));
                if (!(sides === 'closed' && Math.abs(k + 0.5) < 6)) put(k, S - 1, z, cloth(z, k, S - 1, z)); // frente: porta no meio
              }
            }
            pole(-1, -1, H, H + 12); // mastro com bandeira
            if (detail >= 1) box(1, 6, -1, -1, H + 8, H + 11, GEM);
            if (sp.stallGoods !== 'none') { box(-S + 4, S - 5, -S + 3, -S + 8, 0, 9, MAIN); box(-S + 3, S - 4, -S + 3, -S + 9, 10, 10, MAIN_L); goods(-S + 5, S - 6, -S + 3, -S + 9, 11); }
          } else {
            // carroça-barraca: rodas, caixa, cobertura em arco, varal na frente (+X)
            const x0 = -A / 2, x1 = A / 2 - 1, wy = B / 2;
            const bz = 9;
            box(x0, x1, -wy + 1, wy - 2, bz, bz + 1, MAIN); // assoalho
            box(x0, x1, -wy + 1, -wy + 1, bz + 2, bz + 5, MAIN_D); box(x0, x1, wy - 2, wy - 2, bz + 2, bz + 5, MAIN_D); // laterais
            const rw = 6;
            for (const yy of [-wy, wy - 1]) for (const cxw of [x0 + 7, x1 - 7]) {
              for (let x = -rw - 1; x <= rw + 1; x++) for (let z = -rw - 1; z <= rw + 1; z++) {
                const d = Math.hypot(x, z);
                if (d > rw + 0.5) continue;
                const spoke = d < rw - 1 && (Math.abs(x) < 0.6 || Math.abs(z) < 0.6 || Math.abs(Math.abs(x) - Math.abs(z)) < 0.6);
                if (d > rw - 1 || spoke || d < 1.2) put(cxw + x, yy, rw + 1 + z, d > rw - 1 ? MAIN_D : MAIN);
              }
            }
            const rr = wy - 1, czc = bz + 2;
            for (let x = x0 + 1; x <= x1 - 4; x++) for (let y = -rr; y <= rr; y++) for (let z = czc; z <= czc + rr + 1 + (H - czc - rr - 1); z++) {
              const dz = (z - czc) * rr / Math.max(1, H - czc);
              const d = Math.hypot(y + 0.5 - 0.5, dz);
              if (Math.abs(d - rr) < 0.75) put(x, y, z, (detail >= 1 && ((x + 400) % 7) === 0) ? MAIN_D : (sp.stallCloth === 'stripes' && (Math.floor((x + 400) / 4) & 1) ? ACC : WHITE));
            }
            for (const yy of [-3, 2]) for (let k = 0; k < 12; k++) put(x1 + 1 + k, yy, bz - Math.round(k / 4), MAIN_D); // varal
            goods(x1 - 8, x1 - 1, -wy + 3, wy - 4, bz + 2);
          }
        } else if (family === 'furniture') {
          // Móveis em escala real. Coordenadas inteiras: coluna k = voxel k a partir do centro (−A/2 … A/2−1);
          // z = camada (0 = chão). Frente para +Y.
          outKind = 'solid';
          const { H, A, B } = furnLay;
          const box = (xa, xb, ya, yb, za, zb, c) => pBox(xa + 0.5, xb + 0.5, ya + 0.5, yb + 0.5, za, zb, c);
          const x0 = -A / 2, x1 = A / 2 - 1, y0 = -B / 2, y1 = B / 2 - 1;
          const wood = (lx, ly, lz) => (detail >= 1 && ((Math.floor(lx + 100) % 4) === 0)) ? MAIN_D : MAIN; // veio das tábuas
          const legs = (xa, xb, ya, yb, zTop, t = 1) => {
            for (const lx of [xa, xb - t + 1]) for (const ly of [ya, yb - t + 1]) box(lx, lx + t - 1, ly, ly + t - 1, 0, zTop, MAIN_D);
          };
          if (subtype === 'table') {
            box(x0, x1, y0, y1, H - 2, H - 1, (lx) => (detail >= 1 && (Math.abs(lx) > A / 2 - 1)) ? MAIN_D : MAIN_L);
            legs(x0 + 1, x1 - 1, y0 + 1, y1 - 1, H - 3, 2);
            if (detail >= 1) { box(x0 + 1, x1 - 1, y0 + 1, y0 + 1, H - 4, H - 3, MAIN_D); box(x0 + 1, x1 - 1, y1 - 1, y1 - 1, H - 4, H - 3, MAIN_D); }
            if (detail >= 2) { box(-1, 0, -1, 0, H, H + 1, SEC); box(2, 3, 0, 1, H, H, WHITE); } // jarro e prato
          } else if (subtype === 'round_table') {
            const r = A / 2;
            for (let x = -r; x < r; x++) for (let y = -r; y < r; y++) {
              const d = Math.hypot(x + 0.5, y + 0.5);
              if (d <= r) box(x, x, y, y, H - 2, H - 1, d > r - 1 && detail >= 1 ? MAIN_D : MAIN_L);
            }
            box(-1, 0, -1, 0, 1, H - 3, MAIN_D); // pé central
            box(-3, 2, -1, 0, 0, 0, MAIN_D); box(-1, 0, -3, 2, 0, 0, MAIN_D); // base em cruz
          } else if (subtype === 'chair') {
            const sh = 7;
            box(x0, x1, y0, y1, sh - 1, sh, MAIN);
            legs(x0, x1, y0, y1, sh - 2);
            box(x0, x0, y0, y0, sh + 1, H, MAIN_D); box(x1, x1, y0, y0, sh + 1, H, MAIN_D); // pés do encosto
            box(x0, x1, y0, y0, H - 1, H, MAIN_L); // travessa de cima
            for (let z = sh + 2; z < H - 1; z += 2) if (detail >= 1) box(x0 + 1, x1 - 1, y0, y0, z, z, MAIN); // ripas
            if (detail >= 2) box(x0 + 1, x1 - 1, y0 + 1, y1 - 1, sh + 1, sh + 1, ACC); // almofada
          } else if (subtype === 'stool') {
            const r = A / 2;
            for (let x = -r; x < r; x++) for (let y = -r; y < r; y++) if (Math.hypot(x + 0.5, y + 0.5) <= r) box(x, x, y, y, H - 1, H - 1, MAIN_L);
            for (const [lx, ly] of [[-r + 1, -r + 1], [r - 2, -r + 1], [-r + 1, r - 2], [r - 2, r - 2]]) box(lx, lx, ly, ly, 0, H - 2, MAIN_D);
            if (detail >= 1) box(-r + 1, r - 2, -r + 1, -r + 1, 2, 2, MAIN_D);
          } else if (subtype === 'bench') {
            box(x0, x1, y0, y1, H - 2, H - 1, wood);
            for (const lx of [x0 + 2, x1 - 3]) box(lx, lx + 1, y0, y1, 0, H - 3, MAIN_D); // cavaletes
            if (detail >= 1) box(x0 + 3, x1 - 3, -1, 0, 2, 2, MAIN_D);
          } else if (subtype === 'shelf') {
            box(x0, x0, y0, y1, 0, H - 1, MAIN_D); box(x1, x1, y0, y1, 0, H - 1, MAIN_D); // laterais
            box(x0, x1, y0, y0, 0, H - 1, MAIN_D); // fundo
            box(x0, x1, y0, y1, H - 1, H - 1, MAIN_L); // topo
            const shelves = Math.max(3, Math.round((H - 2) / 6));
            const step = (H - 2) / shelves;
            const BOOKS = [GEM_D, GEM, ACC_D, ACC, SEC, MAIN_L, WHITE];
            for (let k = 0; k < shelves; k++) {
              const z = Math.round(k * step);
              box(x0, x1, y0, y1, z, z, MAIN);
              if (detail < 1) continue;
              for (let x = x0 + 1; x <= x1 - 1; x++) {
                if (rng() < 0.18) continue; // vão entre livros
                const bh = Math.min(Math.floor(step) - 1, 3 + Math.floor(rng() * 3));
                box(x, x, y0 + 1, y1 - 1, z + 1, z + bh, BOOKS[Math.floor(rng() * BOOKS.length)]);
              }
            }
          } else if (subtype === 'wardrobe') {
            box(x0, x1, y0, y1, 1, H - 2, (lx, ly) => (ly > y1 && Math.abs(lx) < 0.6 && detail >= 1) ? MAIN_D : MAIN); // corpo (fresta das portas na frente)
            box(x0, x1, y0, y1, H - 1, H - 1, MAIN_L); // cornija
            legs(x0, x1, y0, y1, 0);
            box(-2, -2, y1 + 1, y1 + 1, Math.round(H * 0.5) - 1, Math.round(H * 0.5) + 1, SEC); // puxadores
            box(1, 1, y1 + 1, y1 + 1, Math.round(H * 0.5) - 1, Math.round(H * 0.5) + 1, SEC);
            if (detail >= 1) box(-1, 0, y1, y1, 2, H - 3, MAIN_D);
          } else if (subtype === 'bed') {
            // A = largura (solteiro → casal), B = comprimento; cabeceira atrás (−Y)
            const mz = 7;
            legs(x0, x1, y0, y1, 2, 2);
            box(x0, x1, y0, y1, 3, 4, MAIN); // estrado
            box(x0 + 1, x1 - 1, y0 + 2, y1 - 1, 5, mz - 1, WHITE); // colchão
            box(x0 + 1, x1 - 1, y0 + 8, y1 - 1, mz, mz, ACC); // cobertor
            if (detail >= 1) { box(x0, x0, y0 + 8, y1 - 1, 4, mz, ACC_D); box(x1, x1, y0 + 8, y1 - 1, 4, mz, ACC_D); } // dobra caindo dos lados
            const pw = A >= 20 ? 2 : 1; // casal: 2 travesseiros
            for (let i = 0; i < pw; i++) {
              const px0 = pw === 1 ? x0 + 3 : (i === 0 ? x0 + 2 : 1), px1 = pw === 1 ? x1 - 3 : (i === 0 ? -2 : x1 - 2);
              box(px0, px1, y0 + 2, y0 + 5, mz, mz + 1, WHITE);
            }
            box(x0, x1, y0, y0 + 1, 0, H, (lx, ly, lz) => lz >= H - 1 ? MAIN_L : MAIN); // cabeceira
            box(x0, x1, y1, y1, 0, mz + 1, MAIN_D); // pé da cama
          } else if (subtype === 'counter') {
            box(x0, x1, y0, y1, 0, H - 2, (lx, ly) => (ly > y1 - 0.6 && detail >= 1 && (Math.floor(lx + 100) % 5) === 0) ? MAIN_D : MAIN); // corpo com painéis
            box(x0 - 1, x1 + 1, y0, y1 + 1, H - 1, H - 1, MAIN_L); // tampo com beiral
            if (detail >= 1) box(x0, x1, y1, y1, 0, 0, MAIN_D); // rodapé
            if (detail >= 2) { box(x0 + 3, x0 + 4, -1, 0, H, H + 2, SEC); box(x1 - 6, x1 - 3, -1, 0, H, H, ACC); }
          } else {
            // altar: bloco de pedra com toalha e velas
            box(x0 + 1, x1 - 1, y0 + 1, y1 - 1, 0, 1, SEC_D); // degrau
            box(x0, x1, y0, y1, 2, H - 1, (lx, ly, lz) => ((Math.floor(lz / 3) + Math.floor((lx + 100) / 4)) & 1) ? SEC : SEC_L);
            if (detail >= 1) {
              box(-3, 2, y0, y1, H, H, ACC); // toalha
              box(-3, 2, y1 + 1, y1 + 1, H - 5, H, ACC);
            }
            if (detail >= 2) for (const cx0 of [x0 + 1, x1 - 1]) { box(cx0, cx0, 0, 0, H, H + 2, WHITE); box(cx0, cx0, 0, 0, H + 3, H + 3, ACC_L); }
          }
        } else {
          // plant: mushroom, cluster, flower, cactus
          outKind = 'foliage';
          const rw = Math.min(9.5, width * 0.9);
          const rh = Math.min(21.0, height);
          const stemH = rh * 0.58;
          if (subtype === 'flower') {
            pBox(-0.8, 0.8, -0.8, 0.8, 0, stemH, SEC);
            if (detail >= 1) {
              pEllip(-2.5, 0, stemH * 0.45, 2.0, 1.0, 0.7, SEC_L);
              pEllip(2.5, 0, stemH * 0.55, 2.0, 1.0, 0.7, SEC_L);
            }
            const petals = 5 + detail;
            for (let k = 0; k < petals; k++) {
              const ang = (k / petals) * Math.PI * 2;
              pEllip(Math.cos(ang) * rw * 0.52, Math.sin(ang) * rw * 0.52, stemH + 1.0, rw * 0.35, rw * 0.35, 1.3, MAIN_L);
            }
            pEllip(0, 0, stemH + 1.6, rw * 0.28, rw * 0.28, 1.5, ACC_L);
          } else if (subtype === 'cactus') {
            const cr = Math.max(1.8, depth * 0.42);
            pBox(-cr, cr, -cr, cr, 0, rh, (lx, ly) => (detail >= 1 && ((Math.round(lx + ly) & 1) === 1)) ? SEC_L : SEC);
            pBox(-rw * 0.85, -cr, -cr * 0.7, cr * 0.7, rh * 0.38, rh * 0.72, SEC);
            pBox(cr, rw * 0.85, -cr * 0.7, cr * 0.7, rh * 0.48, rh * 0.82, SEC);
            if (detail >= 2) pEllip(0, 0, rh + 0.6, 1.5, 1.5, 1.2, MAIN_L);
          } else {
            // mushroom / cluster
            const caps = subtype === 'cluster' ? [[0, 0, rw * 0.82, rh], [-4.2, 2.6, rw * 0.46, rh * 0.62], [4.0, -2.5, rw * 0.42, rh * 0.56]] : [[0, 0, rw, rh]];
            caps.forEach(([ox, oy, cr, ch], idx) => {
              const sh = ch * 0.55;
              pEllip(ox, oy, sh * 0.5, Math.max(1.2, cr * 0.28), Math.max(1.2, cr * 0.28), sh * 0.55, SEC_L);
              pEllip(ox, oy, sh + 1.0, cr, cr, ch * 0.36, (lx, ly, lz) => {
                if (lz < sh) return 0;
                if (detail >= 1 && Math.abs(Math.sin((lx - ox) * 0.9) * Math.cos((ly - oy) * 0.9)) > 0.55) return WHITE;
                return idx === 0 ? MAIN : MAIN_L;
              });
            });
            if (detail >= 2) pEllip(2.8, 2.5, 1.2, 1.3, 1.3, 1.0, GEM_L);
          }
        }

        // regra de construção: nada de parede/grade/pano com 1 voxel de espessura (some ao girar, vira pontilhado).
        // Ferramentas (lâmina fina é escala real) e plantas ficam de fora.
        if (family === 'house' || family === 'stall' || family === 'furniture' || family === 'chest') thickenThinWalls();

        const outName = `${subtype}_${seed}`;
        setUiKindAndName(outKind, outName, dropKey);
        lastGen = { type: 'prop', seed, opts: { family, subtype, width, height, depth, detail, colMain: cMain, colSec: cSec, colAcc: cAcc, colGem: cGem, ...(latheParams || {}), ...(houseParams || {}), ...(toolParams || {}), ...(stallParams || {}) } };
        syncLatheUi();
        syncHouseUi();
        syncToolUi();
        syncStallUi();
        voxCache = null;
        handEdited = false;
        renderPalette();
        drawEdit();
        say(`Prop "${family}/${subtype}" gerado (seed ${seed})!`);
      }

      const propFamEl = document.getElementById('mPropFamily');
      if (propFamEl) {
        syncPropSubtypes(propFamEl.value);
        const regenFam = liveRegen(() => generateModularProp({}, propSeed));
        propFamEl.addEventListener('change', () => {
          syncPropSubtypes(propFamEl.value);
          syncLatheUi();
          syncHouseUi();
          syncToolUi();
          syncStallUi();
          regenFam();
        });
      }
      syncLatheUi();
      syncHouseUi();
      syncToolUi();
      syncStallUi();
      ['mPropWidth', 'mPropHeight', 'mPropDepth', 'mPropSubtype', 'mPropDetail', 'mPropColMain', 'mPropColSec', 'mPropColAcc', 'mPropColGem',
        'mLatheBelly', 'mLatheNeck', 'mLatheMouth', 'mLatheHandles', 'mLatheLid', 'mLatheBands',
        'mHouseFloors', 'mHouseRoof', 'mHouseWall', 'mHouseRoofMat', 'mHouseTower', 'mHouseTowerRoof', 'mHouseChimney', 'mHousePorch', 'mHouseBalcony', 'mToolHead', 'mToolGuard', 'mToolGrip', 'mStallCloth', 'mStallFlap', 'mStallSides', 'mStallGoods'].forEach((id) => {
        const el = document.getElementById(id);
        if (!el) return;
        const evName = (el.type === 'range' || el.type === 'color') ? 'input' : 'change';
        el.addEventListener(evName, liveRegen(() => generateModularProp({}, propSeed)));
      });

      const btnGenProp = document.getElementById('mBtnGenProp');
      const btnVaryProp = document.getElementById('mBtnVaryProp');
      if (btnGenProp) btnGenProp.addEventListener('click', () => generateModularProp({}, propSeed));
      if (btnVaryProp) {
        btnVaryProp.addEventListener('click', () => {
          propSeed++;
          const rng = makeRng(propSeed);
          const pick = (arr) => arr[Math.floor(rng() * arr.length)];
          const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };
          setVal('mPropColMain', pick(['#8A5A2B', '#64748B', '#DC2626', '#7C3AED', '#059669', '#D97706']));
          setVal('mPropColSec', pick(['#9AA3A8', '#E2E8F0', '#3F8F3A', '#F5E6C8', '#475569']));
          setVal('mPropColAcc', pick(['#F59E0B', '#B91C1C', '#6BBF59', '#D97706', '#94A3B8']));
          setVal('mPropColGem', pick(['#38BDF8', '#A855F7', '#F43F5E', '#4ADE80', '#FACC15']));
          generateModularProp({}, propSeed);
        });
      }

      function generateProcProp(propKind, seed = ++propSeed) {
        const setPropUi = (fam, sub, c1, c2, c3, c4) => {
          const famEl = document.getElementById('mPropFamily');
          if (famEl) famEl.value = fam;
          syncPropSubtypes(fam, sub);
          const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };
          setVal('mPropColMain', c1);
          setVal('mPropColSec', c2);
          setVal('mPropColAcc', c3);
          setVal('mPropColGem', c4);
        };
        if (propKind === 'gen_tree') {
          generateModularTree({}, seed);
          return;
        } else if (propKind === 'gen_rock') {
          setPropUi('rock', (seed & 1) ? 'crystal' : 'boulder', '#6E7685', '#9AA3A8', '#3F8F3A', '#38BDF8');
        } else if (propKind === 'gen_house') {
          setPropUi('house', 'gable', '#E7D5BE', '#6E7685', '#B91C1C', '#FDE68A');
        } else if (propKind === 'gen_chest') {
          setPropUi('chest', 'chest_round', '#8A5A2B', '#9AA3A8', '#F59E0B', '#38BDF8');
        } else if (propKind === 'gen_mushroom') {
          setPropUi('plant', 'mushroom', '#D94F4F', '#F2C9A0', '#6BBF59', '#38BDF8');
        } else if (propKind === 'gen_sword') {
          setPropUi('weapon', 'sword', '#7A4E2D', '#CBD5E1', '#F59E0B', '#38BDF8');
        }
        generateModularProp({}, seed);
      }

      const procPropsBox = document.getElementById('mProcProps');
      if (procPropsBox) {
        procPropsBox.addEventListener('click', (e) => {
          const btn = e.target && e.target.closest ? e.target.closest('[data-genprop]') : null;
          const kind = btn && btn.dataset ? btn.dataset.genprop : null;
          if (!kind) return;
          propSeed++;
          generateProcProp(kind, propSeed);
        });
      }

      // ---------- 8.1 Tree & Flora Studio Modular ----------
      bindRangeLabel('mTreeThick', 'mTreeThickVal');
      bindRangeLabel('mTreeCurve', 'mTreeCurveVal');
      bindRangeLabel('mTreeFlowerPct', 'mTreeFlowerPctVal', '%');
      bindRangeLabel('mTreeFruitPct', 'mTreeFruitPctVal', '%');
      bindRangeLabel('m2dThickness', 'm2dThicknessVal');

      let modTreeSeed = 200;
      function generateModularTree(opts = {}, seed = 201) {
        const rng = makeRng(seed);
        pushUndo('gen-tree');
        editingKey = null;
        const branchCount = Math.max(1, Math.min(4, parseInt(opts.branchCount ?? document.getElementById('mTreeBranch')?.value ?? '2', 10) || 2));
        const thick = Math.max(1, Math.min(5, parseInt(opts.thick ?? document.getElementById('mTreeThick')?.value ?? '2', 10) || 2));
        const curve = Math.max(0, Math.min(3, parseInt(opts.curve ?? document.getElementById('mTreeCurve')?.value ?? '1', 10) || 0));
        const crownType = String(opts.crownType ?? document.getElementById('mTreeCrown')?.value ?? 'spheres');
        const flowerPct = Math.max(0, Math.min(40, parseInt(opts.flowerPct ?? document.getElementById('mTreeFlowerPct')?.value ?? '0', 10) || 0));
        const fruitPct = Math.max(0, Math.min(30, parseInt(opts.fruitPct ?? document.getElementById('mTreeFruitPct')?.value ?? '0', 10) || 0));
        const colTrunk = String(opts.colTrunk ?? document.getElementById('mTreeColTrunk')?.value ?? '#7C4D2B');
        const colLeaf = String(opts.colLeaf ?? document.getElementById('mTreeColLeaf')?.value ?? '#3F8F3A');
        const colFlower = String(opts.colFlower ?? document.getElementById('mTreeColFlower')?.value ?? '#F472B6');
        const colFruit = String(opts.colFruit ?? document.getElementById('mTreeColFruit')?.value ?? '#EF4444');

        pal = [
          'rgba(0,0,0,0)',
          shadeHex(colTrunk, 0.72), colTrunk, shadeHex(colTrunk, 1.22),
          shadeHex(colLeaf, 0.65), shadeHex(colLeaf, 0.85), colLeaf, shadeHex(colLeaf, 1.24),
          colFlower, shadeHex(colFlower, 1.28),
          shadeHex(colFruit, 0.78), colFruit,
          '#FDE68A', '#FFFFFF', '#6B7280', '#1B1B1B'
        ];
        if (kindSel) kindSel.value = 'foliage';
        if (destrOptsEl) destrOptsEl.style.display = 'none';
        if (document.getElementById('mName')) document.getElementById('mName').value = `arvore_mod_${seed}`;
        curColor = 6;
        const colEl = document.getElementById('mColor');
        if (colEl) colEl.value = pal[curColor];

        for (let z = 0; z < N; z++) vol[z].fill(0);
        const s = N / 24;
        const cx = (N - 1) / 2;
        const cy = (N - 1) / 2;

        const putV = (vx, vy, vz, colIdx) => {
          const ix = Math.round(vx), iy = Math.round(vy), iz = Math.round(vz);
          if (ix < 0 || ix >= N || iy < 0 || iy >= N || iz < 0 || iz >= N) return;
          vol[iz][iy * N + ix] = colIdx;
        };
        const stampSphere = (lx, ly, lz, r, colFn) => {
          const rV = r * s;
          const vx = cx + lx * s, vy = cy + ly * s, vz = lz * s;
          const x0 = Math.max(0, Math.floor(vx - rV - 0.5)), x1 = Math.min(N - 1, Math.ceil(vx + rV + 0.5));
          const y0 = Math.max(0, Math.floor(vy - rV - 0.5)), y1 = Math.min(N - 1, Math.ceil(vy + rV + 0.5));
          const z0 = Math.max(0, Math.floor(vz - rV - 0.5)), z1 = Math.min(N - 1, Math.ceil(vz + rV + 0.5));
          for (let iz = z0; iz <= z1; iz++) {
            for (let iy = y0; iy <= y1; iy++) {
              for (let ix = x0; ix <= x1; ix++) {
                const dx = ix - vx, dy = iy - vy, dz = iz - vz;
                if (dx * dx + dy * dy + dz * dz <= rV * rV + 0.05) {
                  const c = colFn(dx, dy, dz);
                  if (c > 0) vol[iz][iy * N + ix] = c;
                }
              }
            }
          }
        };
        const drawSegment = (p0, p1, r0, r1, bendX, bendY) => {
          const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y, p1.z - p0.z);
          const steps = Math.max(8, Math.ceil(dist * s * 2.4));
          for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            const b = Math.sin(t * Math.PI);
            const px = p0.x + (p1.x - p0.x) * t + bendX * b;
            const py = p0.y + (p1.y - p0.y) * t + bendY * b;
            const pz = p0.z + (p1.z - p0.z) * t;
            const r = r0 + (r1 - r0) * t;
            stampSphere(px, py, pz, r, (dx, dy) => (dx + dy < -0.2 ? 3 : dx + dy > 0.4 ? 1 : 2));
          }
        };

        const baseR = 0.65 + thick * 0.48;
        const topR = Math.max(0.55, baseR * 0.54);
        // Raizes radiais na base quando curvatura > 0 (arbusto não tem tronco nem raiz)
        if (curve > 0 && crownType !== 'bush') {
          const numRoots = 2 + curve;
          const rAng0 = rng() * Math.PI * 2;
          for (let i = 0; i < numRoots; i++) {
            const ang = rAng0 + (i * Math.PI * 2) / numRoots + (rng() - 0.5) * 0.4;
            const reach = baseR + 1.1 + curve * 0.55;
            drawSegment(
              { x: Math.cos(ang) * reach, y: Math.sin(ang) * reach, z: 0.3 },
              { x: Math.cos(ang) * baseR * 0.4, y: Math.sin(ang) * baseR * 0.4, z: 2.2 + curve * 0.6 },
              Math.max(0.55, baseR * 0.42),
              Math.max(0.45, baseR * 0.32),
              0, 0
            );
          }
        }

        const leanAng = rng() * Math.PI * 2;
        const trunkBendX = Math.cos(leanAng) * curve * 0.85;
        const trunkBendY = Math.sin(leanAng) * curve * 0.85;
        const crownAnchors = [];

        if (crownType === 'bush') {
          // Arbusto: tufo de bolotas no chão; galhos = quantidade de bolotas, espessura = largura do tufo
          const lobes = 3 + branchCount;
          const spread = 2.2 + thick * 0.7;
          for (let i = 0; i < lobes; i++) {
            const a = rng() * Math.PI * 2, r = spread * Math.sqrt(rng());
            crownAnchors.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: 2.6 + rng() * 2.2 });
          }
          // galhinhos aparecendo embaixo
          for (let i = 0; i < 3; i++) {
            const a = rng() * Math.PI * 2;
            drawSegment({ x: 0, y: 0, z: 0 }, { x: Math.cos(a) * spread * 0.6, y: Math.sin(a) * spread * 0.6, z: 2.4 }, 0.55, 0.42, 0, 0);
          }
        } else if (branchCount === 1) {
          const trunkTop = crownType === 'cones' ? 20.0 : 15.5;
          const tipX = trunkBendX * 0.55, tipY = trunkBendY * 0.55;
          drawSegment(
            { x: 0, y: 0, z: 0 },
            { x: tipX, y: tipY, z: trunkTop },
            baseR, Math.max(0.5, topR * 0.65),
            trunkBendX * 0.5, trunkBendY * 0.5
          );
          if (crownType === 'cones') {
            crownAnchors.push({ x: tipX * 0.5, y: tipY * 0.5, z: 12.5 });
          }
          crownAnchors.push({ x: tipX, y: tipY, z: trunkTop });
        } else {
          const splitZ = 6.8 + rng() * 2.2;
          const splitX = trunkBendX * 0.5;
          const splitY = trunkBendY * 0.5;
          drawSegment(
            { x: 0, y: 0, z: 0 },
            { x: splitX, y: splitY, z: splitZ },
            baseR, topR,
            trunkBendX * 0.45, trunkBendY * 0.45
          );
          const baseAz = rng() * Math.PI * 2;
          for (let b = 0; b < branchCount; b++) {
            const az = baseAz + (b * Math.PI * 2) / branchCount + (rng() - 0.5) * 0.45;
            const reach = (branchCount === 4 ? 5.8 : 4.8) + rng() * 1.8;
            const endZ = (crownType === 'none' ? 16.5 : 13.8) + rng() * 3.2;
            const bx = splitX + Math.cos(az) * reach;
            const by = splitY + Math.sin(az) * reach;
            const bendAmp = (0.6 + curve * 0.55) * (b % 2 === 0 ? 1 : -1);
            const perpX = -Math.sin(az) * bendAmp;
            const perpY = Math.cos(az) * bendAmp;
            drawSegment(
              { x: splitX, y: splitY, z: splitZ - 0.5 },
              { x: bx, y: by, z: endZ },
              topR * 0.84, Math.max(0.48, topR * 0.4),
              perpX, perpY
            );
            crownAnchors.push({ x: bx, y: by, z: endZ });

            if (branchCount === 4 || crownType === 'none') {
              const subT = 0.52 + rng() * 0.2;
              const sx0 = splitX + (bx - splitX) * subT;
              const sy0 = splitY + (by - splitY) * subT;
              const sz0 = splitZ + (endZ - splitZ) * subT;
              const saz = az + (b % 2 === 0 ? 0.75 : -0.75);
              const sReach = 2.6 + rng() * 1.6;
              const sx1 = sx0 + Math.cos(saz) * sReach;
              const sy1 = sy0 + Math.sin(saz) * sReach;
              const sz1 = Math.min(21.5, sz0 + 2.6 + rng() * 2.0);
              drawSegment(
                { x: sx0, y: sy0, z: sz0 },
                { x: sx1, y: sy1, z: sz1 },
                Math.max(0.45, topR * 0.48), 0.42,
                0, 0
              );
              if (branchCount === 4) crownAnchors.push({ x: sx1, y: sy1, z: sz1 });
            }
          }
        }

        // Copa Modular
        const paintLeafLobe = (cxL, cyL, czL, rx, ry, rz, wobblePhase) => {
          const x0 = Math.max(0, Math.floor(cx + (cxL - rx) * s)), x1 = Math.min(N - 1, Math.ceil(cx + (cxL + rx) * s));
          const y0 = Math.max(0, Math.floor(cy + (cyL - ry) * s)), y1 = Math.min(N - 1, Math.ceil(cy + (cyL + ry) * s));
          const z0 = Math.max(0, Math.floor((czL - rz) * s)), z1 = Math.min(N - 1, Math.ceil((czL + rz) * s));
          for (let iz = z0; iz <= z1; iz++) {
            const lz = iz / s;
            const topness = (lz - (czL - rz)) / (2 * rz);
            for (let iy = y0; iy <= y1; iy++) {
              const ly = (iy - cy) / s;
              for (let ix = x0; ix <= x1; ix++) {
                const lx = (ix - cx) / s;
                const wobble = Math.sin(lx * 0.9 + wobblePhase) * Math.cos(ly * 0.9 - wobblePhase) * 0.14;
                const d = ((lx - cxL) / rx) ** 2 + ((ly - cyL) / ry) ** 2 + ((lz - czL) / rz) ** 2 + wobble;
                if (d <= 1.0) {
                  vol[iz][iy * N + ix] = topness > 0.76 ? 7 : (topness > 0.50 ? 6 : (topness > 0.25 ? 5 : 4));
                }
              }
            }
          }
        };

        if (crownType === 'bush') {
          crownAnchors.forEach((a, idx) => {
            paintLeafLobe(a.x, a.y, a.z, 2.6 + rng() * 1.5, 2.6 + rng() * 1.5, 2.1 + rng() * 1.1, idx);
          });
          paintLeafLobe(0, 0, 5.6 + thick * 0.35, 2.8 + thick * 0.35, 2.8 + thick * 0.35, 2.2, 42);
        } else if (crownType === 'spheres') {
          crownAnchors.forEach((a, idx) => {
            paintLeafLobe(a.x, a.y, a.z + 1.0, 3.8 + rng() * 1.3, 3.8 + rng() * 1.3, 2.9 + rng() * 1.0, idx);
            if (idx < 4) {
              paintLeafLobe(
                a.x + (rng() - 0.5) * 3.0, a.y + (rng() - 0.5) * 3.0, a.z + 2.2,
                2.8 + rng() * 1.0, 2.8 + rng() * 1.0, 2.4 + rng() * 0.8, idx + 7
              );
            }
          });
          paintLeafLobe(trunkBendX * 0.35, trunkBendY * 0.35, 18.2, 4.4, 4.4, 3.2, 99);
        } else if (crownType === 'cones') {
          const tiers = branchCount === 1 ? 4 : 3;
          const baseCz = branchCount === 1 ? 7.0 : 12.0;
          const totalH = branchCount === 1 ? 15.5 : 10.5;
          const cxC = branchCount === 1 ? trunkBendX * 0.45 : 0;
          const cyC = branchCount === 1 ? trunkBendY * 0.45 : 0;
          for (let tIdx = 0; tIdx < tiers; tIdx++) {
            const zBot = baseCz + (tIdx * totalH) / (tiers + 0.6);
            const tierH = totalH * (0.48 - tIdx * 0.05);
            const rMax = (branchCount === 1 ? 8.2 : 8.8) * (1 - tIdx * 0.2);
            const z0 = Math.max(0, Math.floor(zBot * s)), z1 = Math.min(N - 1, Math.ceil((zBot + tierH) * s));
            for (let iz = z0; iz <= z1; iz++) {
              const frac = (iz / s - zBot) / tierH;
              if (frac < 0 || frac > 1) continue;
              const rLim = rMax * (1 - frac * 0.92);
              for (let iy = 0; iy < N; iy++) {
                const ly = (iy - cy) / s - cyC;
                for (let ix = 0; ix < N; ix++) {
                  const lx = (ix - cx) / s - cxC;
                  const ang = Math.atan2(ly, lx);
                  const rad = Math.hypot(lx, ly);
                  const scallop = 1 + 0.13 * Math.cos(5 * ang + tIdx);
                  if (rad <= rLim * scallop) {
                    vol[iz][iy * N + ix] = frac > 0.72 ? 7 : (frac > 0.42 ? 6 : (frac > 0.18 ? 5 : 4));
                  }
                }
              }
            }
          }
        } else if (crownType === 'weeping') {
          const avgX = crownAnchors.reduce((acc, a) => acc + a.x, 0) / crownAnchors.length;
          const avgY = crownAnchors.reduce((acc, a) => acc + a.y, 0) / crownAnchors.length;
          paintLeafLobe(avgX, avgY, 17.2, 7.6, 7.6, 3.8, 3);
          const numStrands = 18;
          for (let k = 0; k < numStrands; k++) {
            const ang = (k / numStrands) * Math.PI * 2 + (rng() - 0.5) * 0.2;
            const rad = 5.2 + rng() * 2.4;
            const sx = avgX + Math.cos(ang) * rad;
            const sy = avgY + Math.sin(ang) * rad;
            const zTop = 16.2 + rng() * 1.5;
            const zBot = 4.2 + rng() * 4.5;
            for (let lz = zBot; lz <= zTop; lz += 0.6) {
              const frac = (lz - zBot) / (zTop - zBot);
              const swayX = sx + Math.sin(lz * 0.4 + k) * 0.35;
              const swayY = sy + Math.cos(lz * 0.4 + k) * 0.35;
              const vx = cx + swayX * s, vy = cy + swayY * s, vz = lz * s;
              const cIdx = frac > 0.7 ? 6 : (frac > 0.35 ? 5 : 4);
              putV(vx, vy, vz, cIdx);
              if (thick >= 2) putV(vx + 1, vy, vz, cIdx);
            }
          }
        } else if (crownType === 'dome') {
          const avgX = crownAnchors.reduce((acc, a) => acc + a.x, 0) / crownAnchors.length;
          const avgY = crownAnchors.reduce((acc, a) => acc + a.y, 0) / crownAnchors.length;
          const maxZ = crownAnchors.reduce((acc, a) => Math.max(acc, a.z), 14);
          paintLeafLobe(avgX, avgY, Math.min(18.5, maxZ + 1.4), 8.6, 8.6, 3.8, 5);
          crownAnchors.forEach((a, idx) => {
            paintLeafLobe(a.x * 0.75, a.y * 0.75, a.z + 0.8, 4.2, 4.2, 2.5, idx + 11);
          });
        }

        // Flores (%) e Frutas (%) na superfície externa da copa
        if (crownType !== 'none' && (flowerPct > 0 || fruitPct > 0)) {
          const surface = [];
          const dirs = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
          for (let iz = 0; iz < N; iz++) {
            for (let iy = 0; iy < N; iy++) {
              for (let ix = 0; ix < N; ix++) {
                const v = vol[iz][iy * N + ix];
                if (v < 4 || v > 7) continue;
                let exposed = false;
                for (let d = 0; d < 6; d++) {
                  const nx = ix + dirs[d][0], ny = iy + dirs[d][1], nz = iz + dirs[d][2];
                  if (nx < 0 || nx >= N || ny < 0 || ny >= N || nz < 0 || nz >= N || vol[nz][ny * N + nx] === 0) {
                    exposed = true;
                    break;
                  }
                }
                if (exposed) {
                  const topExposed = (iz === N - 1 || vol[iz + 1][iy * N + ix] === 0);
                  surface.push({ ix, iy, iz, topExposed });
                }
              }
            }
          }
          // Embaralha determinístico com rng
          for (let i = surface.length - 1; i > 0; i--) {
            const j = Math.floor(rng() * (i + 1));
            const tmp = surface[i]; surface[i] = surface[j]; surface[j] = tmp;
          }
          let cursor = 0;
          if (flowerPct > 0 && surface.length > 0) {
            const nFlowers = Math.max(1, Math.round(surface.length * (flowerPct / 100) * 0.7));
            for (let i = 0; i < surface.length && cursor < nFlowers; i++) {
              const p = surface[i];
              vol[p.iz][p.iy * N + p.ix] = p.topExposed ? 9 : 8;
              cursor++;
            }
          }
          if (fruitPct > 0 && surface.length > cursor) {
            const nFruits = Math.max(1, Math.round(surface.length * (fruitPct / 100) * 0.55));
            let placed = 0;
            for (let i = cursor; i < surface.length && placed < nFruits; i++) {
              const p = surface[i];
              if (!p.topExposed || i + (nFruits - placed) >= surface.length) {
                vol[p.iz][p.iy * N + p.ix] = rng() > 0.35 ? 11 : 10;
                placed++;
              }
            }
          }
        }

        voxCache = null;
        handEdited = false;
        lastGen = { type: 'tree', seed, opts: { branchCount, thick, curve, crownType, flowerPct, fruitPct, colTrunk, colLeaf, colFlower, colFruit } };
        renderPalette();
        drawEdit();
        say(`Árvore modular (${branchCount} galhos, copa "${crownType}") gerada (seed ${seed})!`);
      }

      // Gera modelos "fora do editor" (flora, grupos): o modelo aberto, o desfazer e a UI voltam como estavam.
      // job = { type: 'tree' | 'prop' | 'char' (padrão 'tree'), opts, seed, size }
      function bakeTrees(jobs) {
        const nameEl = document.getElementById('mName');
        const colEl = document.getElementById('mColor');
        const keep = {
          st: snapState(), undo: undoStack.slice(), redo: redoStack.slice(), tag: lastUndoTag,
          gen: lastGen, key: editingKey, z: curZ, panX: editPanX, panY: editPanY, color: curColor,
          name: nameEl ? nameEl.value : '', kind: kindSel ? kindSel.value : '',
          destr: destrOptsEl ? destrOptsEl.style.display : '', msg: msgEl.textContent, msgColor: msgEl.style.color
        };
        const out = [];
        try {
          for (const j of jobs) {
            if (N !== clampGrid(j.size, GRID_HARD_MAX)) newVolume(j.size, GRID_HARD_MAX);
            if (j.type === 'prop') generateModularProp(j.opts, j.seed);
            else if (j.type === 'char') generateCharacter(j.opts, j.seed);
            else generateModularTree(j.opts, j.seed);
            out.push({ size: N, pal: pal.slice(), slices: currentSlices() || [], gen: lastGen ? JSON.parse(JSON.stringify(lastGen)) : null });
          }
        } finally {
          if (keep.st.N !== N) newVolume(keep.st.N, GRID_HARD_MAX);
          restoreState(keep.st);
          undoStack.length = 0; undoStack.push(...keep.undo);
          redoStack.length = 0; redoStack.push(...keep.redo);
          lastUndoTag = keep.tag; lastGen = keep.gen; editingKey = keep.key;
          editPanX = keep.panX; editPanY = keep.panY; curColor = keep.color;
          if (nameEl) nameEl.value = keep.name;
          if (kindSel && keep.kind) kindSel.value = keep.kind;
          if (destrOptsEl) destrOptsEl.style.display = keep.destr;
          if (colEl && pal[curColor]) colEl.value = pal[curColor];
          msgEl.textContent = keep.msg; msgEl.style.color = keep.msgColor;
          setZ(Math.min(keep.z, N - 1));
        }
        return out;
      }

      const btnModTree = document.getElementById('mBtnGenModularTree');
      if (btnModTree) {
        btnModTree.addEventListener('click', () => {
          modTreeSeed++;
          generateModularTree({}, modTreeSeed);
        });
      }
      const btnVaryTree = document.getElementById('mBtnVaryTree');
      if (btnVaryTree) {
        btnVaryTree.addEventListener('click', () => {
          modTreeSeed++;
          generateModularTree({}, modTreeSeed);
        });
      }
      ['mTreeBranch', 'mTreeThick', 'mTreeCurve', 'mTreeCrown', 'mTreeFlowerPct', 'mTreeFruitPct', 'mTreeColTrunk', 'mTreeColLeaf', 'mTreeColFlower', 'mTreeColFruit'].forEach((id) => {
        const el = document.getElementById(id);
        if (!el) return;
        const evName = (el.type === 'range' || el.type === 'color') ? 'input' : 'change';
        el.addEventListener(evName, liveRegen(() => generateModularTree({}, modTreeSeed)));
      });

      // ---------- 8.2 Conversor Matemático 2D -> 3D (Sem IA) ----------
      const f2dCv = document.getElementById('m2dFrontCanvas');
      const s2dCv = document.getElementById('m2dSideCanvas');
      const t2dCv = document.getElementById('m2dTopCanvas');

      function draw2dCanvas(cv, buf) {
        if (!cv || typeof cv.getContext !== 'function') return;
        const ctx = cv.getContext('2d');
        if (!ctx) return;
        const W = cv.width, H = cv.height;
        const cs = W / N;
        ctx.clearRect(0, 0, W, H);
        for (let row = 0; row < N; row++) {
          const z = N - 1 - row;
          for (let col = 0; col < N; col++) {
            const v = buf[z * N + col];
            ctx.fillStyle = v > 0 ? (pal[v] || '#FFFFFF') : (((row + col) & 1) ? '#1F1B19' : '#171412');
            ctx.fillRect(col * cs, row * cs, cs + 0.3, cs + 0.3);
          }
        }
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.25)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(W / 2, 0);
        ctx.lineTo(W / 2, H);
        ctx.stroke();
      }
      function drawAll2d() {
        draw2dCanvas(f2dCv, front2D);
        draw2dCanvas(s2dCv, side2D);
        draw2dCanvas(t2dCv, top2D);
      }

      function bind2dCanvasPaint(cv, getBuf) {
        if (!cv) return;
        let active2d = false;
        let erase2d = false;
        const cell2d = (e) => {
          const r = cv.getBoundingClientRect();
          const gx = Math.floor(((e.clientX - r.left) / r.width) * N);
          const row = Math.floor(((e.clientY - r.top) / r.height) * N);
          if (gx < 0 || gx >= N || row < 0 || row >= N) return null;
          return { gx, gz: N - 1 - row };
        };
        const paint2d = (c) => {
          if (!c) return;
          const buf = getBuf();
          if (tool === 'pick' && !erase2d) {
            const v = buf[c.gz * N + c.gx];
            if (v > 0) {
              curColor = v;
              if (document.getElementById('mColor')) document.getElementById('mColor').value = pal[v];
              renderPalette();
            }
            return;
          }
          const nextV = (erase2d || tool === 'eraser') ? 0 : curColor;
          if (tool === 'fill' && !erase2d) {
            const target = buf[c.gz * N + c.gx];
            if (target !== nextV) {
              const st = [[c.gx, c.gz]];
              while (st.length) {
                const [px, pz] = st.pop();
                if (px < 0 || px >= N || pz < 0 || pz >= N) continue;
                const idx = pz * N + px;
                if (buf[idx] !== target) continue;
                buf[idx] = nextV;
                st.push([px + 1, pz], [px - 1, pz], [px, pz + 1], [px, pz - 1]);
              }
            }
            drawAll2d();
            return;
          }
          buf[c.gz * N + c.gx] = nextV;
          drawAll2d();
        };
        cv.addEventListener('contextmenu', (e) => e.preventDefault());
        cv.addEventListener('pointerdown', (e) => {
          if (tool !== 'pick') pushUndo();
          active2d = true;
          erase2d = e.button === 2 || e.buttons === 2;
          if (cv.setPointerCapture) cv.setPointerCapture(e.pointerId);
          paint2d(cell2d(e));
        });
        cv.addEventListener('pointermove', (e) => {
          if (!active2d) return;
          paint2d(cell2d(e));
        });
        cv.addEventListener('pointerup', () => { active2d = false; erase2d = false; });
      }
      bind2dCanvasPaint(f2dCv, () => front2D);
      bind2dCanvasPaint(s2dCv, () => side2D);
      bind2dCanvasPaint(t2dCv, () => top2D);

      const btn2dFromSlice = document.getElementById('m2dFromSlice');
      if (btn2dFromSlice) {
        btn2dFromSlice.addEventListener('click', () => {
          pushUndo();
          const layer = vol[curZ];
          for (let y = 0; y < N; y++) {
            const z = N - 1 - y;
            for (let x = 0; x < N; x++) front2D[z * N + x] = layer[y * N + x];
          }
          drawAll2d();
          say(`Fatia Z=${curZ} copiada para a Vista Frontal 2D!`);
        });
      }
      const btn2dCopySide = document.getElementById('m2dCopyFrontToSide');
      if (btn2dCopySide) {
        btn2dCopySide.addEventListener('click', () => {
          pushUndo();
          side2D.set(front2D);
          drawAll2d();
          say('Vista Frontal copiada para Vista Lateral!');
        });
      }
      const btn2dClear = document.getElementById('m2dClear');
      if (btn2dClear) {
        btn2dClear.addEventListener('click', () => {
          pushUndo();
          front2D.fill(0);
          side2D.fill(0);
          top2D.fill(0);
          drawAll2d();
          say('Grades 2D limpas.');
        });
      }
      const btn2dImport = document.getElementById('m2dImportImg');
      const file2dImg = document.getElementById('m2dFileImg');
      if (btn2dImport && file2dImg) {
        btn2dImport.addEventListener('click', () => file2dImg.click());
        file2dImg.addEventListener('change', (e) => {
          const file = e.target.files && e.target.files[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = () => {
            const img = new Image();
            img.onerror = () => say(`Falha ao carregar imagem "${file.name}".`, false);
            img.onload = () => {
              const tmp = document.createElement('canvas');
              tmp.width = N; tmp.height = N;
              const tCtx = tmp.getContext('2d');
              tCtx.imageSmoothingEnabled = false;
              tCtx.clearRect(0, 0, N, N);
              const sc = Math.min(N / Math.max(1, img.width), N / Math.max(1, img.height));
              const dw = Math.max(1, Math.round(img.width * sc));
              const dh = Math.max(1, Math.round(img.height * sc));
              const dx = Math.floor((N - dw) / 2);
              const dy = N - dh;
              tCtx.drawImage(img, dx, dy, dw, dh);
              const data = tCtx.getImageData(0, 0, N, N).data;
              pushUndo();
              let sideUsed = false;
              for (let i = 0; i < side2D.length; i++) if (side2D[i] > 0) { sideUsed = true; break; }
              if (!sideUsed) {
                const baseKey = palPresetEl?.value || 'default';
                pal = (PAL_PRESETS[baseKey] || DEFAULT_PAL).slice();
              }
              front2D.fill(0);
              const h2 = (v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0');
              for (let row = 0; row < N; row++) {
                const gz = N - 1 - row;
                for (let col = 0; col < N; col++) {
                  const p = (row * N + col) * 4;
                  if (data[p + 3] < 64) continue;
                  const hex = `#${h2(data[p])}${h2(data[p + 1])}${h2(data[p + 2])}`;
                  front2D[gz * N + col] = findOrAddPalColor(hex);
                }
              }
              renderPalette();
              drawAll2d();
              say(`Imagem "${file.name}" importada para Vista Frontal ${N}×${N}!`);
            };
            img.src = reader.result;
          };
          reader.readAsDataURL(file);
          e.target.value = '';
        });
      }

      function load2dPreset(presetName) {
        pushUndo();
        front2D.fill(0);
        side2D.fill(0);
        top2D.fill(0);
        const s = N / 24;
        const cx = (N - 1) / 2;
        if (presetName === 'sword') {
          applyPresetAndKind('default', 'pickable', 'espada_2d3d');
          for (let z = 0; z < N; z++) {
            const lz = z / s;
            for (let x = 0; x < N; x++) {
              const lx = (x - cx) / s;
              let c = 0;
              if (lz >= 1 && lz < 3.2 && Math.hypot(lx, lz - 2.0) <= 1.8) c = 13;
              else if (lz >= 3 && lz < 7 && Math.abs(lx) <= 1.0) c = 4;
              else if (lz >= 7 && lz < 8.8 && Math.abs(lx) <= 4.6) c = 13;
              else if (lz >= 8.8 && lz <= 22.2) {
                const tipTaper = lz > 18.5 ? Math.max(0.4, 2.2 - (lz - 18.5) * 0.52) : 2.2;
                if (Math.abs(lx) <= tipTaper) c = Math.abs(lx) <= 0.9 ? 14 : 11;
              }
              if (c > 0) front2D[z * N + x] = c;
            }
          }
        } else if (presetName === 'vase') {
          applyPresetAndKind('default', 'decor', 'vaso_2d3d');
          for (let z = 0; z < N; z++) {
            const lz = z / s;
            for (let x = 0; x < N; x++) {
              const ax = Math.abs((x - cx) / s);
              let c = 0;
              if (lz >= 1 && lz < 2.6 && ax <= 4.2) c = 10;
              else if (lz >= 2.6 && lz < 13.5) {
                const belly = 3.2 + Math.sin(((lz - 2.6) / 10.9) * Math.PI) * 4.4;
                if (ax <= belly) c = ax > belly - 1.2 ? 2 : (lz < 9.5 ? 12 : 14);
              } else if (lz >= 13.5 && lz < 17.5 && ax <= 2.4) {
                c = ax > 1.2 ? 2 : 14;
              } else if (lz >= 17.5 && lz < 19.3 && ax <= 3.6) {
                c = 13;
              } else if (lz >= 19.3 && lz <= 21.5 && ax <= 1.8) {
                c = 6;
              }
              if (c > 0) front2D[z * N + x] = c;
            }
          }
        } else {
          // creature: silhueta bichinho Frente + Lado
          applyPresetAndKind('character', 'solid', 'bichinho_2d3d');
          for (let z = 0; z < N; z++) {
            const lz = z / s;
            for (let x = 0; x < N; x++) {
              const lx = (x - cx) / s;
              let cf = 0;
              if (lz >= 1 && lz < 5 && Math.abs(Math.abs(lx) - 2.6) <= 1.3) cf = 4;
              else if (lz >= 4.5 && lz < 12.5 && (lx / 5.2) ** 2 + ((lz - 8.5) / 4.2) ** 2 <= 1) cf = Math.abs(lx) < 2.2 ? 1 : 3;
              if (lz >= 11.5 && lz <= 18.8 && (lx / 4.8) ** 2 + ((lz - 15.0) / 3.8) ** 2 <= 1) {
                cf = (lz >= 14.5 && lz <= 16.0 && Math.abs(Math.abs(lx) - 1.8) <= 0.65) ? 6 : 3;
              } else if (lz >= 17.5 && lz <= 21.5 && Math.abs(Math.abs(lx) - 3.0) <= 1.1) {
                cf = 4;
              }
              if (cf > 0) front2D[z * N + x] = cf;

              const ly = (x - cx) / s; // eixo horizontal = Y na Vista Lateral
              let cs = 0;
              if (lz >= 1 && lz < 5 && (Math.abs(ly - 2.4) <= 1.3 || Math.abs(ly + 2.4) <= 1.3)) cs = 4;
              else if (lz >= 4.5 && lz < 12.5 && (ly / 5.4) ** 2 + ((lz - 8.5) / 4.2) ** 2 <= 1) cs = 3;
              if (lz >= 6.5 && lz <= 12.0 && ly < -4.2 && ly >= -8.8 && Math.abs(lz - (8.0 + (-ly - 4.2) * 0.8)) <= 1.2) cs = 1;
              if (lz >= 11.5 && lz <= 18.8 && ((ly - 1.0) / 4.4) ** 2 + ((lz - 15.0) / 3.8) ** 2 <= 1) cs = 3;
              if (lz >= 12.5 && lz <= 15.2 && ly >= 4.2 && ly <= 7.2) cs = (ly >= 6.2 && lz >= 14.0) ? 6 : 1;
              if (lz >= 17.5 && lz <= 21.5 && Math.abs(ly - 0.2) <= 1.2) cs = 4;
              if (cs > 0) side2D[z * N + x] = cs;
            }
          }
        }
        renderPalette();
        drawAll2d();
        say(`Silhueta 2D "${presetName}" carregada!`);
      }

      const btn2dLoadPreset = document.getElementById('m2dLoadPreset');
      if (btn2dLoadPreset) {
        btn2dLoadPreset.addEventListener('click', () => {
          const p = document.getElementById('m2dPreset')?.value || 'sword';
          load2dPreset(p);
        });
      }

      // Distância euclidiana exata de cada célula cheia até a célula vazia mais próxima (fora da grade conta como vazio).
      // Felzenszwalb & Huttenlocher: duas passadas 1D de envelope inferior de parábolas, O(N²) no total.
      function computeEDT2D(buf) {
        const P = N + 2;           // borda de 1 célula vazia em volta
        const INF = 1e12;
        const g = new Float64Array(P * P);
        for (let z = 0; z < P; z++) for (let x = 0; x < P; x++) {
          const inside = x > 0 && z > 0 && x <= N && z <= N && buf[(z - 1) * N + (x - 1)] > 0;
          g[z * P + x] = inside ? INF : 0;
        }
        const f = new Float64Array(P), d1 = new Float64Array(P), v = new Int32Array(P), zz = new Float64Array(P + 1);
        const pass = (get, set) => {
          for (let q = 0; q < P; q++) f[q] = get(q);
          let k = 0; v[0] = 0; zz[0] = -Infinity; zz[1] = Infinity;
          for (let q = 1; q < P; q++) {
            let sx = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
            while (sx <= zz[k]) { k--; sx = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
            k++; v[k] = q; zz[k] = sx; zz[k + 1] = Infinity;
          }
          k = 0;
          for (let q = 0; q < P; q++) { while (zz[k + 1] < q) k++; d1[q] = (q - v[k]) * (q - v[k]) + f[v[k]]; }
          for (let q = 0; q < P; q++) set(q, d1[q]);
        };
        for (let z = 0; z < P; z++) pass((q) => g[z * P + q], (q, val) => { g[z * P + q] = val; });
        for (let x = 0; x < P; x++) pass((q) => g[q * P + x], (q, val) => { g[q * P + x] = val; });
        const dist = new Float32Array(N * N);
        let dMax = 0;
        for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
          if (buf[z * N + x] === 0) continue;
          const d = Math.sqrt(g[(z + 1) * P + (x + 1)]);
          dist[z * N + x] = d;
          if (d > dMax) dMax = d;
        }
        return { dist, dMax };
      }
      // (implementação antiga O(N²·borda), mantida só como referência de teste)
      function computeEDT2DBrute(buf) {
        const dist = new Float32Array(N * N);
        const boundaryEmpty = [];
        for (let ez = -1; ez <= N; ez++) {
          for (let ex = -1; ex <= N; ex++) {
            const inB = ex >= 0 && ex < N && ez >= 0 && ez < N;
            if (inB && buf[ez * N + ex] > 0) continue;
            let touchesFilled = false;
            for (let dz = -1; dz <= 1 && !touchesFilled; dz++) {
              for (let dx = -1; dx <= 1; dx++) {
                const nx = ex + dx, nz = ez + dz;
                if (nx >= 0 && nx < N && nz >= 0 && nz < N && buf[nz * N + nx] > 0) {
                  touchesFilled = true;
                  break;
                }
              }
            }
            if (touchesFilled) boundaryEmpty.push(ex, ez);
          }
        }
        let dMax = 0;
        for (let z = 0; z < N; z++) {
          for (let x = 0; x < N; x++) {
            const idx = z * N + x;
            if (buf[idx] === 0) continue;
            let best2 = Infinity;
            for (let k = 0; k < boundaryEmpty.length; k += 2) {
              const dx = x - boundaryEmpty[k], dz = z - boundaryEmpty[k + 1];
              const d2 = dx * dx + dz * dz;
              if (d2 < best2) best2 = d2;
            }
            const d = Math.sqrt(best2);
            dist[idx] = d;
            if (d > dMax) dMax = d;
          }
        }
        return { dist, dMax };
      }

      function convert2dTo3d(modeOpt, thickOpt) {
        const mode = String(modeOpt ?? document.getElementById('m2dMode')?.value ?? 'edt_blade');
        const thickness = Math.max(2, Math.min(N, parseInt(thickOpt ?? document.getElementById('m2dThickness')?.value ?? '10', 10) || 10));

        let hasFront = false;
        for (let i = 0; i < front2D.length; i++) if (front2D[i] > 0) { hasFront = true; break; }
        if (!hasFront) {
          say('Vista Frontal 2D vazia: desenhe ou carregue uma silhueta antes de converter.', false);
          return { ok: false, voxels: 0 };
        }
        if (mode === 'visual_hull') {
          let hasSide = false;
          for (let i = 0; i < side2D.length; i++) if (side2D[i] > 0) { hasSide = true; break; }
          if (!hasSide) {
            say('Vista Lateral 2D vazia: desenhe a lateral ou use "Frente → Lado" para Cruzamento.', false);
            return { ok: false, voxels: 0 };
          }
        }

        if (mode === 'carve3') return carve3Views(thickness);
        pushUndo();
        editingKey = null;
        for (let z = 0; z < N; z++) vol[z].fill(0);
        const yc = Math.floor((N - 1) / 2);
        const xc = (N - 1) / 2;
        const ycF = (N - 1) / 2;

        if (mode === 'edt_blade' || mode === 'edt_organic') {
          const { dist, dMax } = computeEDT2D(front2D);
          for (let z = 0; z < N; z++) {
            for (let x = 0; x < N; x++) {
              const col = front2D[z * N + x];
              if (col === 0) continue;
              const d = dist[z * N + x];
              const orgNorm = dMax > 1 ? Math.max(0, d - 1) / (dMax - 1) : 0.25;
              // largura em voxels, de 1 até exatamente "thickness" (pares também: o meio fica 1 voxel deslocado)
              const w = mode === 'edt_blade'
                ? Math.min(thickness, 2 * Math.max(0, Math.floor(d - 0.5)) + 1)
                : 1 + Math.round((thickness - 1) * Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, orgNorm)) ** 2))); // seção elíptica
              const y0 = Math.max(0, yc - Math.floor((w - 1) / 2));
              const y1 = Math.min(N - 1, y0 + w - 1);
              for (let y = y0; y <= y1; y++) vol[z][y * N + x] = col;
            }
          }
        } else if (mode === 'lathe') {
          for (let z = 0; z < N; z++) {
            for (let y = 0; y < N; y++) {
              for (let x = 0; x < N; x++) {
                const r = Math.floor(Math.hypot(x - xc, y - ycF));
                const ixR = Math.ceil(xc) + r;
                const ixL = Math.floor(xc) - r;
                const cR = (ixR >= 0 && ixR < N) ? front2D[z * N + ixR] : 0;
                const cL = (ixL >= 0 && ixL < N) ? front2D[z * N + ixL] : 0;
                const col = x >= xc ? (cR || cL) : (cL || cR);
                if (col > 0) vol[z][y * N + x] = col;
              }
            }
          }
        } else if (mode === 'visual_hull') {
          for (let z = 0; z < N; z++) {
            let xMin = N, xMax = -1, yMin = N, yMax = -1;
            for (let i = 0; i < N; i++) {
              if (front2D[z * N + i] > 0) { if (i < xMin) xMin = i; if (i > xMax) xMax = i; }
              if (side2D[z * N + i] > 0) { if (i < yMin) yMin = i; if (i > yMax) yMax = i; }
            }
            if (xMax < xMin || yMax < yMin) continue;
            const wX = xMax - xMin + 1;
            const wY = yMax - yMin + 1;
            for (let y = yMin; y <= yMax; y++) {
              const cyCol = side2D[z * N + y];
              if (cyCol === 0) continue;
              const dY = Math.min(y - yMin, yMax - y);
              for (let x = xMin; x <= xMax; x++) {
                const cxCol = front2D[z * N + x];
                if (cxCol === 0) continue;
                if (wX >= 4 && wY >= 4 && (x === xMin || x === xMax) && (y === yMin || y === yMax)) continue;
                const dX = Math.min(x - xMin, xMax - x);
                vol[z][y * N + x] = (dX < dY) ? cyCol : cxCol;
              }
            }
          }
        }

        let count = 0;
        for (let z = 0; z < N; z++) for (let i = 0; i < vol[z].length; i++) if (vol[z][i] > 0) count++;
        voxCache = null;
        handEdited = true;
        drawEdit();
        say(`Conversão "${mode}" gerou ${count} voxels 3D!`);
        return { ok: true, mode, voxels: count };
      }

      // Esculpir por 3 vistas: o bloco começa cheio e cada vista desenhada recorta o que não aparece nela
      // (frente recorta X×Z, lado recorta Y×Z, cima recorta X×Y). Vista sem desenho não recorta; sem lado,
      // a espessura vem do controle. Cor: cada voxel da casca pega a cor da vista que olha para a face
      // mais próxima dele (frente/costas → frente, lados → lado, topo → cima), então dá para pintar cada face.
      function carve3Views(thickness) {
        const any = (b) => { for (let i = 0; i < b.length; i++) if (b[i] > 0) return true; return false; };
        const hasSide = any(side2D), hasTop = any(top2D);
        pushUndo();
        editingKey = null;
        for (let z = 0; z < N; z++) vol[z].fill(0);
        const yc = (N - 1) / 2, half = thickness / 2;
        const F = (x, z) => front2D[z * N + x];
        const S = (y, z) => side2D[z * N + y];
        const T = (x, y) => top2D[(N - 1 - y) * N + x];
        const inside = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < N && y < N && z < N && F(x, z) > 0
          && (hasSide ? S(y, z) > 0 : Math.abs(y - yc) < half) && (!hasTop || T(x, y) > 0);
        const occ = new Uint8Array(N * N * N);
        for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (inside(x, y, z)) occ[(z * N + y) * N + x] = 1;
        const at = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < N && y < N && z < N && occ[(z * N + y) * N + x] === 1;
        const far = 6;
        const run = (x, y, z, dx, dy, dz) => { for (let k = 1; k <= far; k++) if (!at(x + dx * k, y + dy * k, z + dz * k)) return k; return far + 1; };
        let count = 0;
        for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          if (!occ[(z * N + y) * N + x]) continue;
          const dF = Math.min(run(x, y, z, 0, 1, 0), run(x, y, z, 0, -1, 0));
          const dS = hasSide ? Math.min(run(x, y, z, 1, 0, 0), run(x, y, z, -1, 0, 0)) : far + 2;
          const dT = hasTop ? Math.min(run(x, y, z, 0, 0, 1), run(x, y, z, 0, 0, -1)) : far + 2;
          let c = F(x, z);
          if (dT < dF && dT <= dS) c = T(x, y) || c;
          else if (dS < dF && dS < dT) c = S(y, z) || c;
          vol[z][y * N + x] = c;
          count++;
        }
        voxCache = null;
        handEdited = true;
        drawEdit();
        say(`Esculpido por ${1 + hasSide + hasTop} vista(s): ${count} voxels.`);
        return { ok: true, mode: 'carve3', voxels: count };
      }

      // ---------- 8.3 Importar modelo 3D (.obj + .mtl, .glb, .gltf) → voxels ----------
      // Lê as malhas, põe o modelo em pé (Y do arquivo = altura), ajusta à grade atual e pinta a casca
      // amostrando cada triângulo (cor do material, cor por vértice ou textura no UV). O miolo é preenchido
      // (parede maciça é o que o sprite stacking mostra). Cores reduzidas para a paleta (até 35).
      async function meshFilesToTris(files) {
        const byName = new Map();
        for (const f of files) byName.set(f.name.toLowerCase(), f);
        const baseName = (u) => decodeURIComponent(String(u).split('\\').join('/').split('/').pop()).toLowerCase();
        const textureCache = new Map();
        async function loadImageData(blob) {
          const url = URL.createObjectURL(blob);
          try {
            const img = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url; });
            const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
            const g = cv.getContext('2d'); g.drawImage(img, 0, 0);
            return g.getImageData(0, 0, img.width, img.height);
          } finally { URL.revokeObjectURL(url); }
        }
        async function textureByName(name) {
          const k = baseName(name);
          if (textureCache.has(k)) return textureCache.get(k);
          const f = byName.get(k);
          const t = f ? await loadImageData(f).catch(() => null) : null;
          textureCache.set(k, t);
          return t;
        }
        const sampleTex = (t, u, v) => {
          if (!t) return null;
          const x = Math.min(t.width - 1, Math.floor((u - Math.floor(u)) * t.width));
          const y = Math.min(t.height - 1, Math.floor((v - Math.floor(v)) * t.height));
          const i = (y * t.width + x) * 4;
          return t.data[i + 3] < 32 ? null : [t.data[i], t.data[i + 1], t.data[i + 2]];
        };
        const tris = []; // { p: [[x,y,z] x3], c: (bary) => [r,g,b] }
        const main = files.find((f) => /\.(glb|gltf)$/i.test(f.name)) || files.find((f) => /\.obj$/i.test(f.name));
        if (!main) throw new Error('escolha um .obj, .glb ou .gltf (FBX: exporte como .glb no Blender)');

        if (/\.obj$/i.test(main.name)) {
          const txt = await main.text();
          const mats = {};
          for (const m of txt.matchAll(/^mtllib\s+(.+)$/gm)) {
            const f = byName.get(baseName(m[1].trim()));
            if (!f) continue;
            let cur = null;
            for (const line of (await f.text()).split(/\r?\n/)) {
              const t = line.trim().split(/\s+/);
              if (t[0] === 'newmtl') cur = mats[t.slice(1).join(' ')] = { kd: [204, 204, 204], tex: null };
              else if (cur && t[0] === 'Kd') cur.kd = [0, 1, 2].map((i) => Math.round(Math.min(1, +t[1 + i] || 0) * 255));
              else if (cur && t[0] === 'map_Kd') cur.tex = await textureByName(t[t.length - 1]);
            }
          }
          const V = [], VT = [], VC = [];
          let mat = { kd: [204, 204, 204], tex: null };
          const fix = (n, len) => (n < 0 ? len + n : n - 1);
          for (const line of txt.split(/\r?\n/)) {
            const t = line.trim().split(/\s+/);
            if (t[0] === 'v') {
              V.push([+t[1], +t[2], +t[3]]);
              VC.push(t.length >= 7 ? [+t[4], +t[5], +t[6]].map((c) => Math.round((c > 1 ? c / 255 : c) * 255)) : null);
            } else if (t[0] === 'vt') VT.push([+t[1], +t[2]]);
            else if (t[0] === 'usemtl') mat = mats[t.slice(1).join(' ')] || mat;
            else if (t[0] === 'f') {
              const ids = t.slice(1).map((s) => s.split('/').map((n) => parseInt(n, 10)));
              for (let k = 1; k + 1 < ids.length; k++) {
                const tri = [ids[0], ids[k], ids[k + 1]];
                const p = tri.map((a) => V[fix(a[0], V.length)]);
                if (p.some((q) => !q)) continue;
                const uv = tri.map((a) => (a[1] ? VT[fix(a[1], VT.length)] : null));
                const vc = tri.map((a) => VC[fix(a[0], VC.length)]);
                const m = mat;
                tris.push({ p, c: (b) => {
                  if (m.tex && uv[0] && uv[1] && uv[2]) {
                    const u = b[0] * uv[0][0] + b[1] * uv[1][0] + b[2] * uv[2][0];
                    const v = b[0] * uv[0][1] + b[1] * uv[1][1] + b[2] * uv[2][1];
                    const s = sampleTex(m.tex, u, 1 - v);
                    if (s) return s;
                  }
                  if (vc[0] && vc[1] && vc[2]) return [0, 1, 2].map((i) => b[0] * vc[0][i] + b[1] * vc[1][i] + b[2] * vc[2][i]);
                  return m.kd;
                } });
              }
            }
          }
          return tris;
        }

        // glTF 2.0 (.glb binário ou .gltf com buffers embutidos/ao lado)
        let json = null, bin = null;
        const buf = await main.arrayBuffer();
        if (/\.glb$/i.test(main.name)) {
          const dv = new DataView(buf);
          if (dv.getUint32(0, true) !== 0x46546C67) throw new Error('.glb inválido');
          let off = 12;
          while (off + 8 <= buf.byteLength) {
            const len = dv.getUint32(off, true), type = dv.getUint32(off + 4, true);
            const chunk = buf.slice(off + 8, off + 8 + len);
            if (type === 0x4E4F534A) json = JSON.parse(new TextDecoder().decode(chunk));
            else if (type === 0x004E4942) bin = chunk;
            off += 8 + len;
          }
        } else json = JSON.parse(new TextDecoder().decode(buf));
        if (!json) throw new Error('glTF sem JSON');
        const buffers = await Promise.all((json.buffers || []).map(async (b) => {
          if (!b.uri) return bin;
          if (b.uri.startsWith('data:')) return (await fetch(b.uri)).arrayBuffer();
          const f = byName.get(baseName(b.uri));
          if (!f) throw new Error('falta o arquivo ' + b.uri + ' (selecione junto)');
          return f.arrayBuffer();
        }));
        const images = await Promise.all((json.images || []).map(async (im) => {
          try {
            if (im.bufferView != null) {
              const bv = json.bufferViews[im.bufferView];
              return await loadImageData(new Blob([new Uint8Array(buffers[bv.buffer], bv.byteOffset || 0, bv.byteLength)], { type: im.mimeType || 'image/png' }));
            }
            if (im.uri && im.uri.startsWith('data:')) return await loadImageData(await (await fetch(im.uri)).blob());
            if (im.uri) return await textureByName(im.uri);
          } catch (_) {}
          return null;
        }));
        const NCOMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
        const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
        const readAcc = (idx) => {
          const a = json.accessors[idx], nc = NCOMP[a.type], ct = a.componentType, size = SIZE[ct];
          const out = new Float32Array(a.count * nc);
          if (a.bufferView == null) return { data: out, nc };
          const bv = json.bufferViews[a.bufferView];
          const stride = bv.byteStride || nc * size;
          const dv = new DataView(buffers[bv.buffer], (bv.byteOffset || 0) + (a.byteOffset || 0));
          const norm = !!a.normalized;
          for (let i = 0; i < a.count; i++) for (let k = 0; k < nc; k++) {
            const o = i * stride + k * size;
            let v;
            if (ct === 5126) v = dv.getFloat32(o, true);
            else if (ct === 5125) v = dv.getUint32(o, true);
            else if (ct === 5123) { v = dv.getUint16(o, true); if (norm) v /= 65535; }
            else if (ct === 5121) { v = dv.getUint8(o); if (norm) v /= 255; }
            else if (ct === 5122) { v = dv.getInt16(o, true); if (norm) v = Math.max(-1, v / 32767); }
            else { v = dv.getInt8(o); if (norm) v = Math.max(-1, v / 127); }
            out[i * nc + k] = v;
          }
          return { data: out, nc };
        };
        // matrizes 4x4 coluna-maior (como no glTF)
        const mul = (a, b) => {
          const r = new Array(16).fill(0);
          for (let col = 0; col < 4; col++) for (let row = 0; row < 4; row++) for (let k = 0; k < 4; k++) r[col * 4 + row] += a[k * 4 + row] * b[col * 4 + k];
          return r;
        };
        const nodeMat = (n) => {
          if (n.matrix) return n.matrix.slice();
          const [tx, ty, tz] = n.translation || [0, 0, 0], [qx, qy, qz, qw] = n.rotation || [0, 0, 0, 1], [sx, sy, sz] = n.scale || [1, 1, 1];
          return [
            (1 - 2 * (qy * qy + qz * qz)) * sx, (2 * (qx * qy + qz * qw)) * sx, (2 * (qx * qz - qy * qw)) * sx, 0,
            (2 * (qx * qy - qz * qw)) * sy, (1 - 2 * (qx * qx + qz * qz)) * sy, (2 * (qy * qz + qx * qw)) * sy, 0,
            (2 * (qx * qz + qy * qw)) * sz, (2 * (qy * qz - qx * qw)) * sz, (1 - 2 * (qx * qx + qy * qy)) * sz, 0,
            tx, ty, tz, 1];
        };
        const xf = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
        const lin2s = (c) => 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(Math.max(0, c), 1 / 2.4) - 0.055); // fator/cor de vértice são lineares
        const addMesh = (mesh, M) => {
          for (const pr of mesh.primitives || []) {
            if (pr.mode != null && pr.mode !== 4) continue; // só triângulos
            if (pr.attributes.POSITION == null) continue;
            const P = readAcc(pr.attributes.POSITION);
            const UV = pr.attributes.TEXCOORD_0 != null ? readAcc(pr.attributes.TEXCOORD_0) : null;
            const COL = pr.attributes.COLOR_0 != null ? readAcc(pr.attributes.COLOR_0) : null;
            const mat = pr.material != null && json.materials ? json.materials[pr.material] : null;
            const pbr = (mat && mat.pbrMetallicRoughness) || {};
            const f = pbr.baseColorFactor || [1, 1, 1, 1];
            const texIdx = pbr.baseColorTexture ? pbr.baseColorTexture.index : null;
            const tex = texIdx != null && json.textures && json.textures[texIdx] ? images[json.textures[texIdx].source] : null;
            const base = mat ? [lin2s(f[0]), lin2s(f[1]), lin2s(f[2])] : [204, 204, 204];
            const nV = P.data.length / 3;
            const idx = pr.indices != null ? readAcc(pr.indices).data : Float32Array.from({ length: nV }, (_, i) => i);
            const pos = (i) => xf(M, [P.data[i * 3], P.data[i * 3 + 1], P.data[i * 3 + 2]]);
            for (let t = 0; t + 2 < idx.length; t += 3) {
              const ii = [idx[t], idx[t + 1], idx[t + 2]];
              tris.push({ p: ii.map(pos), c: (b) => {
                if (tex && UV) {
                  const u = b[0] * UV.data[ii[0] * 2] + b[1] * UV.data[ii[1] * 2] + b[2] * UV.data[ii[2] * 2];
                  const v = b[0] * UV.data[ii[0] * 2 + 1] + b[1] * UV.data[ii[1] * 2 + 1] + b[2] * UV.data[ii[2] * 2 + 1];
                  const s = sampleTex(tex, u, v);
                  if (s) return [s[0] * f[0], s[1] * f[1], s[2] * f[2]];
                }
                if (COL) {
                  const nc = COL.nc;
                  return [0, 1, 2].map((k) => lin2s(b[0] * COL.data[ii[0] * nc + k] + b[1] * COL.data[ii[1] * nc + k] + b[2] * COL.data[ii[2] * nc + k]) * f[k]);
                }
                return base;
              } });
            }
          }
        };
        const walk = (ni, parent) => {
          const n = json.nodes[ni];
          const M = mul(parent, nodeMat(n));
          if (n.mesh != null) addMesh(json.meshes[n.mesh], M);
          for (const c of n.children || []) walk(c, M);
        };
        const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
        const scene = json.scenes && json.scenes.length ? json.scenes[json.scene || 0] : null;
        if (scene) for (const ni of scene.nodes || []) walk(ni, I);
        else (json.meshes || []).forEach((m) => addMesh(m, I));
        return tris;
      }

      function voxelizeTris(tris, opts = {}) {
        if (!tris.length) throw new Error('nenhum triângulo no arquivo');
        const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
        for (const t of tris) for (const p of t.p) for (let k = 0; k < 3; k++) { if (p[k] < lo[k]) lo[k] = p[k]; if (p[k] > hi[k]) hi[k] = p[k]; }
        const ext = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1;
        const sc = (N - 1) / ext;
        const cx = (lo[0] + hi[0]) / 2, cz = (lo[2] + hi[2]) / 2, c0 = (N - 1) / 2;
        // arquivo: X direita, Y cima, +Z para a frente  →  grade: x, y (frente = maior), z (altura)
        const toV = (p) => [c0 + (p[0] - cx) * sc, c0 + (p[2] - cz) * sc, (p[1] - lo[1]) * sc];
        const NN = N * N;
        const rgb = new Uint32Array(NN * N); // 0 = vazio; senão 0x01RRGGBB
        const q = (v) => Math.max(0, Math.min(248, Math.round(v / 8) * 8)); // 32 níveis por canal
        for (const t of tris) {
          const a = toV(t.p[0]), b = toV(t.p[1]), c = toV(t.p[2]);
          const L = Math.max(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), Math.hypot(b[0] - c[0], b[1] - c[1], b[2] - c[2]), Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]));
          const n = Math.max(1, Math.ceil(L * 2));
          for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
            const w1 = i / n, w2 = j / n, w0 = 1 - w1 - w2;
            const x = Math.round(w0 * a[0] + w1 * b[0] + w2 * c[0]);
            const y = Math.round(w0 * a[1] + w1 * b[1] + w2 * c[1]);
            const z = Math.round(w0 * a[2] + w1 * b[2] + w2 * c[2]);
            if (x < 0 || y < 0 || z < 0 || x >= N || y >= N || z >= N) continue;
            const col = t.c([w0, w1, w2]);
            rgb[z * NN + y * N + x] = 0x1000000 | (q(col[0]) << 16) | (q(col[1]) << 8) | q(col[2]);
          }
        }
        if (opts.fill !== false) {
          // fora = vazio alcançável a partir da borda; o vazio que sobra é miolo e herda a cor da casca na coluna (frente → fundo)
          const out = new Uint8Array(NN * N), st = [];
          const push = (x, y, z) => {
            if (x < 0 || y < 0 || z < 0 || x >= N || y >= N || z >= N) return;
            const id = z * NN + y * N + x;
            if (out[id] || rgb[id]) return;
            out[id] = 1; st.push(id);
          };
          for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) { push(a, b, 0); push(a, b, N - 1); push(a, 0, b); push(a, N - 1, b); push(0, a, b); push(N - 1, a, b); }
          while (st.length) {
            const id = st.pop();
            const x = id % N, y = ((id / N) | 0) % N, z = (id / NN) | 0;
            push(x + 1, y, z); push(x - 1, y, z); push(x, y + 1, z); push(x, y - 1, z); push(x, y, z + 1); push(x, y, z - 1);
          }
          for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
            let last = 0;
            for (let y = N - 1; y >= 0; y--) {
              const id = z * NN + y * N + x;
              if (rgb[id]) last = rgb[id];
              else if (!out[id] && last) rgb[id] = last;
            }
          }
        }
        const counts = new Map();
        for (let i = 0; i < rgb.length; i++) if (rgb[i]) counts.set(rgb[i], (counts.get(rgb[i]) || 0) + 1);
        return { rgb, counts };
      }

      async function importMeshFiles(files, opts = {}) {
        const tris = await meshFilesToTris(files);
        const { rgb, counts } = voxelizeTris(tris, opts);
        pushUndo();
        editingKey = null;
        pal = [pal[0]];
        const hex = (v) => '#' + (v & 0xFFFFFF).toString(16).padStart(6, '0');
        [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 35).forEach(([v]) => findOrAddPalColor(hex(v)));
        const idxOf = new Map();
        let count = 0;
        for (let z = 0; z < N; z++) {
          vol[z].fill(0);
          for (let i = 0; i < N * N; i++) {
            const v = rgb[z * N * N + i];
            if (!v) continue;
            let k = idxOf.get(v);
            if (k == null) { k = findOrAddPalColor(hex(v)); idxOf.set(v, k); }
            vol[z][i] = k;
            count++;
          }
        }
        const main = files.find((f) => /\.(glb|gltf|obj)$/i.test(f.name));
        const nameEl = document.getElementById('mName');
        if (main && nameEl) nameEl.value = main.name.replace(/\.[^.]+$/, '').replace(/[^\w-]+/g, '_').toLowerCase();
        voxCache = null;
        handEdited = true;
        renderPalette();
        drawEdit();
        say(`Modelo 3D "${main ? main.name : ''}": ${tris.length} triângulos → ${count} voxels (${pal.length - 1} cores).`);
        return { ok: true, tris: tris.length, voxels: count, colors: pal.length - 1 };
      }
      const meshBtn = document.getElementById('mMeshFile');
      const meshInput = document.getElementById('mMeshInput');
      if (meshBtn && meshInput) {
        meshBtn.addEventListener('click', () => meshInput.click());
        meshInput.addEventListener('change', async () => {
          const files = [...(meshInput.files || [])];
          meshInput.value = '';
          if (!files.length) return;
          try { await importMeshFiles(files, { fill: document.getElementById('mMeshFill')?.checked !== false }); }
          catch (err) { say('Importar modelo 3D: ' + (err && err.message ? err.message : err), false); }
        });
      }

      const btnConvert2d = document.getElementById('mBtnConvert2d3d');
      if (btnConvert2d) {
        btnConvert2d.addEventListener('click', () => convert2dTo3d());
      }

      // Sub-abas da barra direita do Modelador
      const rightTabsBox = document.getElementById('mRightTabs');
      if (rightTabsBox) {
        const panelMap = { chars: 'mTabChars', props: 'mTabProps', trees: 'mTabTrees', conv2d: 'mTabConv2d' };
        rightTabsBox.addEventListener('click', (e) => {
          const btn = e.target && e.target.closest ? e.target.closest('[data-mtab]') : null;
          const tab = btn && btn.dataset ? btn.dataset.mtab : null;
          if (!tab || !panelMap[tab]) return;
          rightTabsBox.querySelectorAll('.m-rtab-btn').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          Object.values(panelMap).forEach((pid) => {
            const p = document.getElementById(pid);
            if (p) p.classList.remove('active');
          });
          const targetP = document.getElementById(panelMap[tab]);
          if (targetP) targetP.classList.add('active');
          if (tab === 'conv2d') drawAll2d();
        });
      }

      const btnOpenSide = document.getElementById('btnOpenModelerSide');
      if (btnOpenSide) {
        btnOpenSide.addEventListener('click', () => {
          const tm = document.getElementById('btnTabModeler');
          if (tm) tm.click();
        });
      }

      function downloadJson(filename, obj) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([JSON.stringify(obj)], { type: 'application/json' }));
        a.download = filename;
        a.click();
      }

      document.getElementById('mBtnExport').addEventListener('click', () => {
        const slices = currentSlices();
        if (!slices) { say('Modelo vazio: nada para exportar.', false); return; }
        const name = document.getElementById('mName').value.trim() || 'modelo';
        const kind = kindSel.value;
        const hp = parseInt(document.getElementById('mHp')?.value || '3', 10) || 3;
        const dropKey = document.getElementById('mDropKey')?.value || 'stone_chunk';
        // formato compatível com assets/voxels (palette + slices em base-36)
        downloadJson(`${slug(name)}.model.json`, {
          name, size: N, palette: pal, slices,
          kind, solid: kind === 'solid' || kind === 'destructible' || kind === 'fire',
          hp, dropKey
        });
        say('Modelo exportado.');
      });

      document.getElementById('mBtnExportPng')?.addEventListener('click', () => {
        const slices = currentSlices();
        if (!slices) { say('Modelo vazio: nada para exportar.', false); return; }
        const name = document.getElementById('mName').value.trim() || 'modelo';
        const cv = document.createElement('canvas');
        cv.width = N * slices.length;
        cv.height = N;
        const cx = cv.getContext('2d');
        for (let z = 0; z < slices.length; z++) {
          const offX = z * N;
          for (let y = 0; y < N; y++) {
            const row = slices[z][y];
            for (let x = 0; x < N; x++) {
              const v = parseInt(row[x], 36) || 0;
              if (v > 0 && v < pal.length) {
                cx.fillStyle = pal[v];
                cx.fillRect(offX + x, y, 1, 1);
              }
            }
          }
        }
        const a = document.createElement('a');
        a.href = cv.toDataURL('image/png');
        a.download = `${slug(name)}-sheet-${N}x${N}x${slices.length}.png`;
        a.click();
        say(`Sprite Sheet PNG exportado (${cv.width}×${cv.height}px, ${slices.length} fatias).`);
      });

      // Carrega um modelo ({slices, palette|pal, name, kind, hp, dropKey}) no editor para edição.
      function loadModelIntoEditor(d) {
        const slices = d.slices;
        if (!Array.isArray(slices) || !slices.length) throw new Error('arquivo sem "slices"');
        const firstRow = typeof decodeRLERow === 'function' ? decodeRLERow(slices[0][0]) : slices[0][0];
        const size = slices[0].length;
        if (size < GRID_MIN || size > GRID_HARD_MAX || firstRow.length !== size) throw new Error(`grade ${size}×${firstRow.length} não suportada (quadrada, de ${GRID_MIN} a ${GRID_HARD_MAX})`);
        pushUndo();
        newVolume(size, GRID_HARD_MAX);
        document.getElementById('mSize').value = String(size);
        pal = (d.palette || d.pal || DEFAULT_PAL).slice(0, 36);
        for (let z = 0; z < Math.min(N, slices.length); z++)
          for (let y = 0; y < N; y++) {
            const rawRow = (slices[z] && slices[z][y]) || '';
            const row = typeof decodeRLERow === 'function' ? decodeRLERow(rawRow) : rawRow;
            for (let x = 0; x < N; x++) vol[z][y * N + x] = parseInt(row[x], 36) || 0;
          }
        if (d.name) document.getElementById('mName').value = d.name;
        editingKey = d.key || (d.name ? 'custom_' + slug(d.name) : null);
        lastGen = d.gen || null;
        handEdited = true;
        const impKind = d.kind || d.category || (d.solid ? 'solid' : 'decor');
        kindSel.value = impKind;
        if (destrOptsEl) destrOptsEl.style.display = impKind === 'destructible' ? 'flex' : 'none';
        if (d.hp && document.getElementById('mHp')) document.getElementById('mHp').value = String(d.hp);
        if (d.dropKey && document.getElementById('mDropKey')) document.getElementById('mDropKey').value = d.dropKey;
        curColor = Math.min(curColor, pal.length - 1) || 1;
        renderPalette();
        drawEdit();
        drawAll2d();
      }

      document.getElementById('mBtnImport').addEventListener('click', () => document.getElementById('mFileImport').click());
      document.getElementById('mFileImport').addEventListener('change', (e) => {
        const f = e.target.files[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const d = JSON.parse(reader.result);
            loadModelIntoEditor(d);
            say('Modelo importado para edição.');
          } catch (err) {
            say('Falha ao importar: ' + err.message, false);
          }
        };
        reader.readAsText(f);
        e.target.value = '';
      });

      // ---------- Abas Mundo <-> Modelador ----------
      const workspace = document.querySelector('.workspace');
      const tabW = document.getElementById('btnTabWorld');
      const tabM = document.getElementById('btnTabModeler');
      tabW.addEventListener('click', () => {
        view.classList.remove('show');
        document.body.classList.remove('in-modeler');
        workspace.style.display = 'flex';
        window.dispatchEvent(new Event('resize')); // destaque das abas: 05-studio-topbars.js
      });
      tabM.addEventListener('click', () => {
        workspace.style.display = 'none';
        view.classList.add('show');
        document.body.classList.add('in-modeler');
        drawEdit();
        drawAll2d();
      });

      // ---------- API para o Studio de Mundo ----------
      window.StudioModeler = {
        exportAssets: () => customAssets.map((a) => ({ ...a })),
        loadModelIntoEditor,
        dressCharacter,
        // usados pelo importador de sprites (00b-sprite-import.js)
        resize: (n) => { newVolume(n); drawEdit(); if (typeof drawAll2d === 'function') drawAll2d(); return N; },
        setPalette: (list) => { pal = list.slice(0, 36); curColor = Math.min(Math.max(1, curColor), pal.length - 1); renderPalette(); },
        pushUndo: () => pushUndo(),
        refresh: () => { voxCache = null; handEdited = true; renderPalette(); drawEdit(); if (typeof drawAll2d === 'function') drawAll2d(); },
        setNameKind: (name, kind) => { const nEl = document.getElementById('mName'); if (nEl && name) nEl.value = name; if (kind) setUiKindAndName(kind); editingKey = null; lastGen = null; },
        say: (t, ok) => say(t, ok),
        computeEDT2D: (buf) => computeEDT2D(buf),
        computeEDT2DBrute: (buf) => computeEDT2DBrute(buf),
        GRID_MIN,
        GRID_MAX,
        GRID_HARD_MAX,
        HOUSE_ROOFS,
        HOUSE_WALLS,
        HOUSE_ROOFMATS,
        HOUSE_TOWER_ROOFS,
        isCharBase,
        isCharEquip,
        CHAR_PART_NAMES: ['body', 'hair', 'hat', 'back', 'hands'],
        currentKey: () => 'custom_' + slug((document.getElementById('mName').value || '').trim() || 'modelo'),
        clearAssets,
        importAssets: (list) => { (list || []).forEach((a) => { try { registerAsset(a); } catch (e) { console.error(e); } }); },
        registerAsset,
        generateCharacter,
        generateModularProp,
        generateProcProp,
        generateModularTree,
        bakeTrees,
        bakeGen: bakeTrees,
        registerModelMeta,
        interactPointsOf,
        PROP_SUBTYPES,
        convert2dTo3d,
        load2dPreset,
        get2dBuffers: () => ({ front2D, side2D, top2D }),
        setViewMode, buildFromViews,
        importMeshFiles,
        getPalette: () => pal,
        getSize: () => N,
        getVol: () => vol,
        getZ: () => curZ,
        setZ,
        setTool: (t) => { tool = t; },
        applyCell: (x, y) => applyTool({ x, y }),
        getPreviewZoom: () => previewZoom,
        setPreviewZoom,
        getEditZoom: () => editZoom,
        setEditZoom,
        getEditPan: () => ({ x: editPanX, y: editPanY }),
        cellAt
      };

      // modelo inicial: uma "caixa de madeira" simples para o usuário ver o fluxo funcionando
      newVolume(24);
      for (let z = 0; z < 8; z++) for (let y = 8; y < 16; y++) for (let x = 8; x < 16; x++) {
        const edge = (x === 8 || x === 15 || y === 8 || y === 15);
        vol[z][y * N + x] = edge || z === 0 || z === 7 ? 7 : 6;
      }
      renderPalette();
      drawEdit();
      drawAll2d();
    })();

