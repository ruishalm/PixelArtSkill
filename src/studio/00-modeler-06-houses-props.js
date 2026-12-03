    // =========================================================================
    // MODELADOR VOXEL — CASAS MODULARES (alas, telhado, anexos) e o gerador de props (generateModularProp, generateProcProp)
    // Os arquivos 00-modeler-*.js rodam em ordem e dividem o mesmo escopo global (como os da engine).
    // =========================================================================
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
