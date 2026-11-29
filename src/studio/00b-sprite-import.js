    // =========================================================================
    // IMPORTADOR DE SPRITE / SPRITESHEET -> VOXEL (100% cálculo, sem IA)
    // 1. grade de pixels (sprites ampliados / screenshots) -> resolução nativa
    // 2. fundo (transparência ou cor dominante da borda) removido, inclusive em vãos fechados
    // 3. quadros = componentes conexos; você marca Frente / Lado / Costas
    // 4. 3D: casco visual (frente × lado) ou inflação EDT (só frente); costas pintadas pela vista de costas
    //    ou, sem ela, por um filtro de moda que apaga detalhes pequenos (olhos, boca) na metade de trás
    // =========================================================================
    (function initSpriteImport() {
      // ---------- Núcleo de imagem (puro, testável) ----------
      const SpriteMath = {
        // Perfil de bordas fortes entre vizinhos ao longo de um eixo (0 = colunas, 1 = linhas)
        edgeProfile(rgba, w, h, axis) {
          const n = axis === 0 ? w - 1 : h - 1;
          const prof = new Float64Array(n);
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const nx = axis === 0 ? x + 1 : x, ny = axis === 0 ? y : y + 1;
            if (nx >= w || ny >= h) continue;
            const a = (y * w + x) * 4, b = (ny * w + nx) * 4;
            const d = Math.abs(rgba[a] - rgba[b]) + Math.abs(rgba[a + 1] - rgba[b + 1]) + Math.abs(rgba[a + 2] - rgba[b + 2]) + Math.abs(rgba[a + 3] - rgba[b + 3]);
            if (d > 40) prof[axis === 0 ? x : y] += 1;
          }
          return prof;
        },
        // Maior período cuja grade ainda explica ~todas as bordas (múltiplos perdem cobertura; sub-períodos são menores)
        bestPeriod(prof) {
          const n = prof.length;
          let total = 0;
          for (let i = 0; i < n; i++) total += prof[i];
          if (!total) return { s: 1, off: 0 };
          const res = [];
          const hi = Math.min(64, n / 2);
          const mark = new Int32Array(n);
          let stamp = 0;
          for (let s = 1; s <= hi; s += s < 6 ? 1 : 0.05) {
            const tol = s >= 6 ? 1 : 0;   // escala fracionária (screenshots) tolera ±1 px
            let bestRec = 0, bestOff = 0;
            for (let off = 0; off < s; off += s < 6 ? 1 : 0.5) {
              let hit = 0;
              stamp++;
              for (let k = off; k < n + 1; k += s) {
                const c = Math.round(k) - 1;   // borda entre c e c+1
                for (let t = -tol; t <= tol; t++) {
                  const i = c + t;
                  if (i >= 0 && i < n && mark[i] !== stamp) { mark[i] = stamp; hit += prof[i]; }
                }
              }
              const rec = hit / total;
              if (rec > bestRec) { bestRec = rec; bestOff = off; }
            }
            res.push({ s, off: bestOff, rec: bestRec });
          }
          // o maior período que ainda explica >= 85% das bordas (período 1 explica 100% e é o fallback)
          const good = res.filter((r) => r.rec >= 0.85);
          const r = good.length ? good.reduce((a, b) => (b.s > a.s ? b : a)) : res[0];
          return { s: r.s, off: r.off };
        },
        // Amostra o centro de cada pixel da arte (mediana do miolo do bloco: robusto a borrão/compressão)
        toNative(rgba, w, h, gx, gy) {
          const cols = Math.max(1, Math.floor((w - gx.off) / gx.s + 1e-6));
          const rows = Math.max(1, Math.floor((h - gy.off) / gy.s + 1e-6));
          const out = new Uint8ClampedArray(cols * rows * 4);
          const med = (arr) => { arr.sort((p, q) => p - q); return arr[arr.length >> 1]; };
          for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
            const x0 = Math.floor(gx.off + c * gx.s + gx.s * 0.3), x1 = Math.max(x0 + 1, Math.floor(gx.off + (c + 1) * gx.s - gx.s * 0.3));
            const y0 = Math.floor(gy.off + r * gy.s + gy.s * 0.3), y1 = Math.max(y0 + 1, Math.floor(gy.off + (r + 1) * gy.s - gy.s * 0.3));
            const ch = [[], [], [], []];
            for (let y = y0; y < Math.min(h, y1); y++) for (let x = x0; x < Math.min(w, x1); x++) {
              const i = (y * w + x) * 4;
              for (let k = 0; k < 4; k++) ch[k].push(rgba[i + k]);
            }
            const o = (r * cols + c) * 4;
            for (let k = 0; k < 4; k++) out[o + k] = ch[k].length ? med(ch[k]) : 0;
          }
          return { w: cols, h: rows, rgba: out };
        },
        // Máscara de frente: alfa, ou cor dominante da borda removida (flood fill + vãos fechados)
        foreground(img) {
          const { w, h, rgba } = img;
          const fg = new Uint8Array(w * h);
          let transparent = 0;
          for (let i = 0; i < w * h; i++) if (rgba[i * 4 + 3] < 64) transparent++;
          if (transparent > w * h * 0.05) {
            for (let i = 0; i < w * h; i++) fg[i] = rgba[i * 4 + 3] >= 64 ? 1 : 0;
            return { fg, bg: null };
          }
          const counts = new Map();
          const add = (x, y) => { const i = (y * w + x) * 4; const k = (rgba[i] << 16) | (rgba[i + 1] << 8) | rgba[i + 2]; counts.set(k, (counts.get(k) || 0) + 1); };
          for (let x = 0; x < w; x++) { add(x, 0); add(x, h - 1); }
          for (let y = 0; y < h; y++) { add(0, y); add(w - 1, y); }
          let bgKey = 0, best = -1;
          counts.forEach((v, k) => { if (v > best) { best = v; bgKey = k; } });
          const bg = [(bgKey >> 16) & 255, (bgKey >> 8) & 255, bgKey & 255];
          for (let i = 0; i < w * h; i++) {
            const d = Math.abs(rgba[i * 4] - bg[0]) + Math.abs(rgba[i * 4 + 1] - bg[1]) + Math.abs(rgba[i * 4 + 2] - bg[2]);
            fg[i] = d > 60 ? 1 : 0;
          }
          // faixas de interface (barras de screenshot): linha/coluna inteira de uma cor só não é personagem
          const flat = (idxs) => {
            let mn = [255, 255, 255], mx = [0, 0, 0];
            for (const i of idxs) {
              if (!fg[i]) return false;
              for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], rgba[i * 4 + k]); mx[k] = Math.max(mx[k], rgba[i * 4 + k]); }
            }
            return mx[0] - mn[0] + mx[1] - mn[1] + mx[2] - mn[2] < 40;
          };
          for (let y = 0; y < h; y++) {
            const row = Array.from({ length: w }, (_, x) => y * w + x);
            if (w > 4 && flat(row)) row.forEach((i) => { fg[i] = 0; });
          }
          for (let x = 0; x < w; x++) {
            const col = Array.from({ length: h }, (_, y) => y * w + x);
            if (h > 4 && flat(col)) col.forEach((i) => { fg[i] = 0; });
          }
          return { fg, bg };
        },
        // Quadros: componentes 8-conexos após dilatar 1 px (chifres/pontas soltas juntam no corpo)
        frames(fg, w, h) {
          const dil = new Uint8Array(w * h);
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            if (!fg[y * w + x]) continue;
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
              const nx = x + dx, ny = y + dy;
              if (nx >= 0 && ny >= 0 && nx < w && ny < h) dil[ny * w + nx] = 1;
            }
          }
          const lab = new Int32Array(w * h).fill(-1);
          const boxes = [];
          for (let i = 0; i < w * h; i++) {
            if (!dil[i] || lab[i] >= 0) continue;
            const id = boxes.length;
            const box = { x0: w, y0: h, x1: -1, y1: -1, n: 0 };
            const st = [i];
            lab[i] = id;
            while (st.length) {
              const j = st.pop();
              const x = j % w, y = (j - x) / w;
              if (fg[j]) { box.n++; box.x0 = Math.min(box.x0, x); box.x1 = Math.max(box.x1, x); box.y0 = Math.min(box.y0, y); box.y1 = Math.max(box.y1, y); }
              for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                const nx = x + dx, ny = y + dy;
                if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
                const k = ny * w + nx;
                if (dil[k] && lab[k] < 0) { lab[k] = id; st.push(k); }
              }
            }
            boxes.push(box);
          }
          const big = boxes.filter((b) => b.n >= 6 && b.x1 >= b.x0);
          // ordem de leitura: linhas (pelo centro vertical) e depois colunas
          const rowH = Math.max(1, Math.min(...big.map((b) => b.y1 - b.y0 + 1)) * 0.6);
          big.sort((a, b) => (Math.round((a.y0 + a.y1) / 2 / rowH) - Math.round((b.y0 + b.y1) / 2 / rowH)) || (a.x0 - b.x0));
          return big;
        },
        // Paleta compartilhada: cores únicas; se passar do limite, k-means simples em RGB
        quantize(img, fg, maxColors) {
          const { w, h, rgba } = img;
          const key = (i) => (rgba[i * 4] << 16) | (rgba[i * 4 + 1] << 8) | rgba[i * 4 + 2];
          const uniq = new Map();
          for (let i = 0; i < w * h; i++) if (fg[i]) uniq.set(key(i), (uniq.get(key(i)) || 0) + 1);
          // funde tons quase iguais (ruído de borrão/compressão) mantendo os mais frequentes como base
          const byCount = [...uniq.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => [(k >> 16) & 255, (k >> 8) & 255, k & 255]);
          let cents = [];
          for (const c of byCount) {
            if (!cents.some((q) => Math.abs(q[0] - c[0]) + Math.abs(q[1] - c[1]) + Math.abs(q[2] - c[2]) <= 18)) cents.push(c);
          }
          if (cents.length > maxColors) {
            const pts = [...uniq.entries()].map(([k, n]) => ({ c: [(k >> 16) & 255, (k >> 8) & 255, k & 255], n }));
            cents = cents.slice(0, maxColors).map((c) => c.slice());
            for (let it = 0; it < 20; it++) {
              const acc = cents.map(() => [0, 0, 0, 0]);
              for (const p of pts) {
                let bi = 0, bd = Infinity;
                cents.forEach((c, i) => { const d = (c[0] - p.c[0]) ** 2 + (c[1] - p.c[1]) ** 2 + (c[2] - p.c[2]) ** 2; if (d < bd) { bd = d; bi = i; } });
                for (let k = 0; k < 3; k++) acc[bi][k] += p.c[k] * p.n;
                acc[bi][3] += p.n;
              }
              cents = cents.map((c, i) => (acc[i][3] ? [acc[i][0] / acc[i][3], acc[i][1] / acc[i][3], acc[i][2] / acc[i][3]] : c));
            }
          }
          const nearest = (r, g, b) => {
            let bi = 0, bd = Infinity;
            cents.forEach((c, i) => { const d = (c[0] - r) ** 2 + (c[1] - g) ** 2 + (c[2] - b) ** 2; if (d < bd) { bd = d; bi = i; } });
            return bi + 1;
          };
          const idx = new Uint8Array(w * h);
          for (let i = 0; i < w * h; i++) if (fg[i]) idx[i] = nearest(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]);
          const hex = (v) => Math.round(v).toString(16).padStart(2, '0');
          return { idx, pal: ['rgba(0,0,0,0)', ...cents.map((c) => `#${hex(c[0])}${hex(c[1])}${hex(c[2])}`)] };
        },
        // Pipeline completo: ImageData -> { native, idx, pal, frames }
        analyze(imageData) {
          const { width: w, height: h, data } = imageData;
          const gx = this.bestPeriod(this.edgeProfile(data, w, h, 0));
          const gy = this.bestPeriod(this.edgeProfile(data, w, h, 1));
          const native = gx.s > 1.5 || gy.s > 1.5 ? this.toNative(data, w, h, gx, gy) : { w, h, rgba: data };
          const { fg } = this.foreground(native);
          const frames = this.frames(fg, native.w, native.h);
          const q = this.quantize(native, fg, 30);
          return { scale: [+gx.s.toFixed(2), +gy.s.toFixed(2)], native, fg, idx: q.idx, pal: q.pal, frames };
        },
        // Recorta um quadro como grade [linha][coluna] de índices de paleta
        crop(an, box) {
          const w = box.x1 - box.x0 + 1, h = box.y1 - box.y0 + 1;
          const out = new Uint8Array(w * h);
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = an.idx[(box.y0 + y) * an.native.w + box.x0 + x];
          return { w, h, px: out };
        },
        // Filtro de moda 5×5: troca detalhes pequenos (olhos, boca, botões) pela cor dominante em volta
        modeFilter(fr) {
          const out = new Uint8Array(fr.px.length);
          for (let y = 0; y < fr.h; y++) for (let x = 0; x < fr.w; x++) {
            const i = y * fr.w + x;
            if (!fr.px[i]) continue;
            const cnt = new Map();
            for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
              const nx = x + dx, ny = y + dy;
              if (nx < 0 || ny < 0 || nx >= fr.w || ny >= fr.h) continue;
              const v = fr.px[ny * fr.w + nx];
              if (v) cnt.set(v, (cnt.get(v) || 0) + 1);
            }
            let best = fr.px[i], bn = -1;
            cnt.forEach((n, v) => { if (n > bn) { bn = n; best = v; } });
            out[i] = best;
          }
          return { w: fr.w, h: fr.h, px: out };
        }
      };
      window.SpriteImport = SpriteMath;

      // ---------- UI ----------
      const fileBtn = document.getElementById('mSpriteFile');
      const fileIn = document.getElementById('mSpriteInput');
      const sheetCv = document.getElementById('mSpriteSheet');
      const info = document.getElementById('mSpriteInfo');
      const buildBtn = document.getElementById('mSpriteBuild');
      if (!fileBtn || !fileIn || !sheetCv || !buildBtn) return;
      const M = () => window.StudioModeler;
      const ROLE = { front: ['F', '#22C55E', 'Frente'], side: ['L', '#38BDF8', 'Lado'], back: ['C', '#F59E0B', 'Costas'] };
      let an = null;
      let roles = {};          // índice do quadro -> 'front' | 'side' | 'back'
      let activeRole = 'front';
      let fileName = 'sprite';
      let view = { k: 1, ox: 0, oy: 0 };

      function drawSheet() {
        const ctx = sheetCv.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        ctx.fillStyle = '#171412';
        ctx.fillRect(0, 0, sheetCv.width, sheetCv.height);
        if (!an) return;
        const { w, h, rgba } = an.native;
        const k = Math.max(1, Math.floor(Math.min(sheetCv.width / w, sheetCv.height / h)));
        view = { k, ox: Math.floor((sheetCv.width - w * k) / 2), oy: Math.floor((sheetCv.height - h * k) / 2) };
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const i = y * w + x;
          if (!an.fg[i]) continue;
          ctx.fillStyle = an.pal[an.idx[i]];
          ctx.fillRect(view.ox + x * k, view.oy + y * k, k, k);
        }
        an.frames.forEach((b, i) => {
          const r = roles[i];
          ctx.strokeStyle = r ? ROLE[r][1] : 'rgba(255,255,255,0.35)';
          ctx.lineWidth = r ? 2 : 1;
          ctx.strokeRect(view.ox + b.x0 * k - 1, view.oy + b.y0 * k - 1, (b.x1 - b.x0 + 1) * k + 2, (b.y1 - b.y0 + 1) * k + 2);
          if (r) {
            ctx.fillStyle = ROLE[r][1];
            ctx.font = 'bold 11px sans-serif';
            ctx.fillText(ROLE[r][0], view.ox + b.x0 * k, view.oy + b.y0 * k - 3);
          }
        });
      }
      function describe() {
        if (!an) { info.textContent = ''; return; }
        const list = Object.entries(roles).map(([i, r]) => `${ROLE[r][2]}: quadro ${+i + 1}`).join(' · ') || 'nenhuma vista marcada';
        info.textContent = `${an.frames.length} quadro(s) · escala ${an.scale[0]}× · ${an.pal.length - 1} cores · ${list}`;
      }

      fileBtn.addEventListener('click', () => fileIn.click());
      fileIn.addEventListener('change', (e) => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        fileName = f.name.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9_]+/g, '_') || 'sprite';
        const img = new Image();
        img.onload = () => {
          const c = document.createElement('canvas');
          c.width = img.width; c.height = img.height;
          const cx = c.getContext('2d');
          cx.drawImage(img, 0, 0);
          try {
            an = SpriteMath.analyze(cx.getImageData(0, 0, img.width, img.height));
          } catch (err) { M().say('Falha ao analisar a imagem: ' + err.message, false); return; }
          // palpite inicial: 1 quadro = frente; 3+ quadros na ordem frente, lado, costas
          roles = {};
          if (an.frames.length >= 1) roles[0] = 'front';
          if (an.frames.length >= 3) { roles[1] = 'side'; roles[2] = 'back'; } else if (an.frames.length === 2) roles[1] = 'side';
          drawSheet();
          describe();
          M().say(`Sprite "${f.name}" analisado: clique nos quadros para marcar Frente / Lado / Costas e depois em ⚡ Montar 3D.`);
          URL.revokeObjectURL(img.src);
        };
        img.onerror = () => M().say('Não foi possível abrir a imagem.', false);
        img.src = URL.createObjectURL(f);
        e.target.value = '';
      });
      document.querySelectorAll('[data-sprite-role]').forEach((b) => b.addEventListener('click', () => {
        activeRole = b.dataset.spriteRole;
        document.querySelectorAll('[data-sprite-role]').forEach((o) => o.classList.toggle('active', o === b));
      }));
      sheetCv.addEventListener('click', (e) => {
        if (!an) return;
        const r = sheetCv.getBoundingClientRect();
        const px = ((e.clientX - r.left) / r.width) * sheetCv.width, py = ((e.clientY - r.top) / r.height) * sheetCv.height;
        const x = (px - view.ox) / view.k, y = (py - view.oy) / view.k;
        const hit = an.frames.findIndex((b) => x >= b.x0 - 1 && x <= b.x1 + 1 && y >= b.y0 - 1 && y <= b.y1 + 1);
        if (hit < 0) return;
        if (roles[hit] === activeRole) delete roles[hit];
        else {
          Object.keys(roles).forEach((i) => { if (roles[i] === activeRole) delete roles[i]; });
          roles[hit] = activeRole;
        }
        drawSheet();
        describe();
      });

      // ---------- Montagem 3D ----------
      function build() {
        if (!an) { M().say('Escolha uma imagem primeiro.', false); return; }
        const pick = (role) => { const i = Object.keys(roles).find((k) => roles[k] === role); return i === undefined ? null : SpriteMath.crop(an, an.frames[+i]); };
        let front = pick('front');
        if (!front) { M().say('Marque qual quadro é a Frente.', false); return; }
        let side = pick('side');
        let back = pick('back');
        const flipSide = !!document.getElementById('mSpriteSideFlip')?.checked;
        const S = M();
        const need = Math.max(front.w, front.h, side ? Math.max(side.w, side.h) : 0, back ? back.h : 0);
        // maior que 64: reduz por um fator inteiro (vizinho mais próximo) para caber na grade
        const shrink = Math.max(1, Math.ceil(need / S.GRID_MAX));
        const down = (fr) => {
          if (!fr || shrink === 1) return fr;
          const w = Math.ceil(fr.w / shrink), h = Math.ceil(fr.h / shrink);
          const px = new Uint8Array(w * h);
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px[y * w + x] = fr.px[Math.min(fr.h - 1, y * shrink + (shrink >> 1)) * fr.w + Math.min(fr.w - 1, x * shrink + (shrink >> 1))];
          return { w, h, px };
        };
        front = down(front); side = down(side); back = down(back);
        const N = Math.max(16, Math.ceil(Math.max(front.w, front.h, side ? Math.max(side.w, side.h) : 0) / 2) * 2);
        S.pushUndo();
        S.resize(N);
        S.setPalette(an.pal);
        const bufs = S.get2dBuffers();
        bufs.front2D.fill(0);
        bufs.side2D.fill(0);
        // linhas da imagem -> altura (pé no z = 0); centralizado na horizontal
        const blit = (fr, buf, mirror) => {
          const x0 = Math.floor((N - fr.w) / 2);
          for (let r = 0; r < fr.h; r++) for (let c = 0; c < fr.w; c++) {
            const v = fr.px[r * fr.w + (mirror ? fr.w - 1 - c : c)];
            if (v) buf[(fr.h - 1 - r) * N + x0 + c] = v;
          }
        };
        blit(front, bufs.front2D, false);
        let mode;
        if (side) {
          blit(side, bufs.side2D, flipSide);
          mode = 'visual_hull';
          S.convert2dTo3d('visual_hull');
        } else {
          mode = 'edt_organic';
          S.convert2dTo3d('edt_organic', Math.max(3, Math.min(N, Math.round(front.w * 0.45))));
        }
        // costas: vista de costas (espelhada: à esquerda na tela fica o lado esquerdo do personagem = +X)
        // ou, sem ela, a frente com filtro de moda (some com olhos/boca na parte de trás)
        const useClean = document.getElementById('mSpriteBackClean')?.checked !== false;
        const backSrc = back || (useClean ? SpriteMath.modeFilter(front) : null);
        const vol = S.getVol();
        let painted = 0;
        if (backSrc) {
          const x0 = Math.floor((N - backSrc.w) / 2);
          const mirrorBack = !!back;
          for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
            let yMin = N, yMax = -1;
            for (let y = 0; y < N; y++) if (vol[z][y * N + x]) { if (y < yMin) yMin = y; if (y > yMax) yMax = y; }
            if (yMax < 0) continue;
            const r = backSrc.h - 1 - z, cc = x - x0;
            if (r < 0 || r >= backSrc.h || cc < 0 || cc >= backSrc.w) continue;
            const v = backSrc.px[r * backSrc.w + (mirrorBack ? backSrc.w - 1 - cc : cc)];
            if (!v) continue;
            const yCut = Math.floor((yMin + yMax) / 2);
            for (let y = yMin; y <= yCut; y++) if (vol[z][y * N + x]) { vol[z][y * N + x] = v; painted++; }
          }
        }
        S.refresh();
        const tall = front.h > front.w * 1.15;
        S.setNameKind(fileName, tall ? 'avatar' : 'decor');
        S.say(`Sprite montado em 3D (${N}×${N}, ${mode === 'visual_hull' ? 'frente × lado' : 'inflação da frente'}${back ? ' + costas' : useClean ? ' + costas limpas' : ''}${shrink > 1 ? `, reduzido ${shrink}×` : ''}). Edite à vontade e salve na biblioteca.`);
        return { N, mode, painted, shrink };
      }
      buildBtn.addEventListener('click', () => build());
      SpriteMath.build = build;
      SpriteMath.state = () => ({ an, roles });
      drawSheet();
    })();
