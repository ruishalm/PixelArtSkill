    // =========================================================================
    // MODELADOR VOXEL — PEÇAS DE PROPS: recipientes de torno, armas, móveis, barracas e pontos de interação
    // Os arquivos 00-modeler-*.js rodam em ordem e dividem o mesmo escopo global (como os da engine).
    // =========================================================================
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
