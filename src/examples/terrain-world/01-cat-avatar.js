    // =========================================================================
    // VALE FELINO: O GATO JOGÁVEL (corpo + 4 patas + chapéu), SKINS & GALINHAS
    // Tudo que é "gato" mora aqui: a engine só conhece player + registerAvatarRenderer.
    // =========================================================================
    const _vp = window.__VOXEL_PACKS__ || null;
    const CAT_BODY_DATA = (_vp && _vp.CAT_BODY_DATA) ? _vp.CAT_BODY_DATA : __CAT_SLICES__;
    const HATS_DATA = (_vp && _vp.HATS_DATA) ? _vp.HATS_DATA : __HATS_PACK__;
    const CHICKEN_DATA = (_vp && _vp.CHICKEN_DATA) ? _vp.CHICKEN_DATA : __CHICKEN_DATA__;

    const PAW_DATA = [
      ["1441", "4114", "1441", "1111"],
      ["1111", "1111", "1111", "1111"]
    ];

    const CAT_SKINS = [
      { id: 'calico',  name: 'Mochi',   pal: ['rgba(0,0,0,0)', '#FDFBF7', '#DE864A', '#3B2219', '#F2A2AB', '#FFFFFF', '#B85820', '#E5E0D8'] },
      { id: 'black',   name: 'Kuro',    pal: ['rgba(0,0,0,0)', '#1E293B', '#334155', '#F59E0B', '#F472B6', '#FEF08A', '#0F172A', '#1E293B'] },
      { id: 'tuxedo',  name: 'Felix',   pal: ['rgba(0,0,0,0)', '#FFFFFF', '#1E293B', '#1E293B', '#F472B6', '#FFFFFF', '#0F172A', '#CBD5E1'] },
      { id: 'orange',  name: 'Cheddar', pal: ['rgba(0,0,0,0)', '#FED7AA', '#EA580C', '#3B2219', '#F472B6', '#FFFFFF', '#C2410C', '#FDBA74'] },
      { id: 'siamese', name: 'Luna',    pal: ['rgba(0,0,0,0)', '#FAF5EE', '#5C4033', '#0EA5E9', '#F472B6', '#FFFFFF', '#3E2723', '#EADBCA'] },
      { id: 'gray',    name: 'Misty',   pal: ['rgba(0,0,0,0)', '#94A3B8', '#64748B', '#F59E0B', '#F472B6', '#FFFFFF', '#475569', '#CBD5E1'] }
    ];

    const HAT_PRESETS = [
      { id: 'none',   name: 'Sem Chapéu', pal: null },
      { id: 'witch',  name: 'Bruxinho',   pal: ['rgba(0,0,0,0)', '#221533', '#E5A93C', '#38244F'] },
      { id: 'crown',  name: 'Coroa',      pal: ['rgba(0,0,0,0)', '#F4B846', '#FFD166', '#E63946'] },
      { id: 'beret',  name: 'Boina',      pal: ['rgba(0,0,0,0)', '#5E1428', '#B82D52', '#3D0C1A'] },
      { id: 'flower', name: 'Florzinha',  pal: ['rgba(0,0,0,0)', '#FFB7C5', '#FFD166'] }
    ];

    const catSkinModels = CAT_SKINS.map(sk => ({
      body: buildSliceSheet(CAT_BODY_DATA, sk.pal),
      paw: buildSliceSheet(PAW_DATA, sk.pal)
    }));

    const chickenModel = buildSliceSheet(CHICKEN_DATA.slices, CHICKEN_DATA.palette);

    const hatModels = {};
    for (const h of HAT_PRESETS) {
      if (h.id !== 'none' && HATS_DATA[h.id]) {
        hatModels[h.id] = buildSliceSheet(HATS_DATA[h.id], h.pal);
      }
    }

    // Estado do gato no jogador da engine
    player.avatar = 'cat';
    player.skinIdx = 0;
    player.hatIdx = 0;
    TOOLS_META.none.label = '🐾 Patada';

    const sfxMeow = () => playTone(660, 490, 0.16, 'sine', 0.07);

    // Patas com passada alternada (swing/stance), corpo com bob e chapéu na cabeça
    registerAvatarRenderer('cat', (av) => {
      const { player, cosA, sinA, cosC, sinC, bob, t, inAir, S } = av;
      const sk = catSkinModels[player.skinIdx] || catSkinModels[0];
      const hatPreset = HAT_PRESETS[player.hatIdx] || HAT_PRESETS[0];
      const hatModel = hatPreset.id !== 'none' ? hatModels[hatPreset.id] : null;
      const pawSpecs = [
        [-4.5, -7.5, inAir ? 0.0 : (player.isWalking ? Math.max(0, Math.sin(t + Math.PI + 0.3) * 3.0) : 0), inAir ? -2.2 : (player.isWalking ? -Math.cos(t + Math.PI + 0.3) * 2.3 : 0)],
        [ 3.5, -7.5, inAir ? 0.0 : (player.isWalking ? Math.max(0, Math.sin(t + 0.3) * 3.0) : 0), inAir ? -2.2 : (player.isWalking ? -Math.cos(t + 0.3) * 2.3 : 0)],
        [-4.5,  3.5, inAir ? 0.5 : (player.isWalking ? Math.max(0, Math.sin(t) * 3.0) : 0), inAir ? 2.2 : (player.isWalking ? -Math.cos(t) * 2.3 : 0)],
        [ 3.5,  3.5, inAir ? 0.5 : (player.isWalking ? Math.max(0, Math.sin(t + Math.PI) * 3.0) : 0), inAir ? 2.2 : (player.isWalking ? -Math.cos(t + Math.PI) * 2.3 : 0)]
      ];
      for (const [lx, ly, lift, stride] of pawSpecs) {
        const px = player.x + (lx * S) * cosC - ((ly + stride) * S) * sinC;
        const py = player.y + (lx * S) * sinC + ((ly + stride) * S) * cosC;
        const pBaseZ = Math.round(player.z + lift * S);
        const pTopZ = pBaseZ + Math.ceil(sk.paw.count * S);
        const pDp = (px - camX) * sinA + (py - camY) * cosA;
        av.push({
          baseZ: pBaseZ,
          topZ: pTopZ,
          depth: pDp + 0.4,
          drawSlice: (z) => {
            const psz = Math.min(sk.paw.count - 1, Math.floor((z - pBaseZ) / S));
            stampModelSlice(entityCtx, sk.paw, psz, px, py, z, player.selfAngle, S, cosA, sinA);
          }
        });
      }

      const bodyBaseZ = Math.round(player.z + (1.5 + bob) * S);
      const bodyTopZ = bodyBaseZ + Math.ceil(sk.body.count * S);
      av.push({
        baseZ: bodyBaseZ,
        topZ: bodyTopZ,
        depth: av.depth + 0.5,
        drawSlice: (z) => {
          const bsz = Math.min(sk.body.count - 1, Math.floor((z - bodyBaseZ) / S));
          stampModelSlice(entityCtx, sk.body, bsz, player.x, player.y, z, player.selfAngle, S, cosA, sinA);
        }
      });

      if (hatModel) {
        const hx = player.x - 4.5 * S * sinC;
        const hy = player.y + 4.5 * S * cosC;
        const hatBaseZ = Math.round(player.z + (15.0 + bob - 2.8) * S);
        const hatTopZ = hatBaseZ + Math.ceil(hatModel.count * S);
        av.push({
          baseZ: hatBaseZ,
          topZ: hatTopZ,
          depth: av.depth + 0.6,
          drawSlice: (z) => {
            const hsz = Math.min(hatModel.count - 1, Math.floor((z - hatBaseZ) / S));
            stampModelSlice(entityCtx, hatModel, hsz, hx, hy, z, player.selfAngle, S, cosA, sinA);
          }
        });
      }

      av.pushToolSwing(3, 3, 10);
    });
