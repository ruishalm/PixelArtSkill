    // =========================================================================
    // MODELADOR VOXEL — CONVERSOR 2D → 3D (8.2)
    // Os arquivos 00-modeler-*.js rodam em ordem e dividem o mesmo escopo global (como os da engine).
    // =========================================================================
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
