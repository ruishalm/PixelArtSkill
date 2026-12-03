    // =========================================================================
    // MODELADOR VOXEL — IMPORTAR MODELO 3D: .obj + .mtl, .glb, .gltf → voxels (8.3)
    // Os arquivos 00-modeler-*.js rodam em ordem e dividem o mesmo escopo global (como os da engine).
    // =========================================================================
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
