    // =========================================================================
    // MODELADOR VOXEL — PREVIEW 3D (sprite-stacking real) e BIBLIOTECA (import / export)
    // Os arquivos 00-modeler-*.js rodam em ordem e dividem o mesmo escopo global (como os da engine).
    // =========================================================================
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
