    // =========================================================================
    // MODELADOR VOXEL — ESTADO, DESFAZER, PALETA e OKLab (base compartilhada pelos outros arquivos do modelador)
    // Os arquivos 00-modeler-*.js rodam em ordem e dividem o mesmo escopo global (como os da engine).
    // Expõe window.StudioModeler (00-modeler-10-api.js) para o Studio de Mundo (props personalizados).
    // =========================================================================
    const view = document.getElementById('modelerView');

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
