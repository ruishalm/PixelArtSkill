    // =========================================================================
    // MODELADOR VOXEL — ÁRVORES & FLORA (8.1)
    // Os arquivos 00-modeler-*.js rodam em ordem e dividem o mesmo escopo global (como os da engine).
    // =========================================================================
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
