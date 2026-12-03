    // =========================================================================
    // MODELADOR VOXEL — GERADORES: procedurais (SDF) e personagens, bichos e equipamentos
    // Os arquivos 00-modeler-*.js rodam em ordem e dividem o mesmo escopo global (como os da engine).
    // =========================================================================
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
