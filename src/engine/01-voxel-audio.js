    // =========================================================================
    // ENGINE: CONSTRUTOR DE SLICE SHEETS (Base-36 / RLE) & ÁUDIO RETRO
    // =========================================================================
    function decodeRLERow(row) {
      return row.indexOf('*') !== -1
        ? row.replace(/\*([0-9a-z])(\d+);/g, (_, ch, n) => ch.repeat(+n))
        : row;
    }

    // Folha de fatias: camadas lado a lado em uma ou mais folhas (no máximo SHEET_MAX_W px de largura cada).
    // Modelo grande (casa 160 × 180 camadas) passaria do limite de canvas numa folha só.
    // Interface: { sheet, sheets, per, count, w, h }; desenhe com drawSlice (sheet = primeira folha, compat).
    const SHEET_MAX_W = 8192;
    const _palRgbaCache = new Map();
    function palRgba(hex) {
      let v = _palRgbaCache.get(hex);
      if (v !== undefined) return v;
      v = 0;
      const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex).trim());
      if (m) {
        let s = m[1];
        if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
        const n = parseInt(s, 16);
        v = ((255 << 24) | ((n & 0xff) << 16) | (n & 0xff00) | ((n >> 16) & 0xff)) >>> 0; // ABGR (little-endian)
      } else if (typeof document !== 'undefined') {
        const c = document.createElement('canvas'); c.width = c.height = 1;
        const g = c.getContext('2d'); g.fillStyle = hex; g.fillRect(0, 0, 1, 1);
        const d = g.getImageData(0, 0, 1, 1).data;
        v = ((d[3] << 24) | (d[2] << 16) | (d[1] << 8) | d[0]) >>> 0;
      }
      _palRgbaCache.set(hex, v);
      return v;
    }

    function buildSliceSheet(data, pal) {
      const cnt = data.length;
      const h = data[0].length;
      const w = decodeRLERow(data[0][0]).length;
      const per = Math.max(1, Math.min(cnt, Math.floor(SHEET_MAX_W / w)));
      const colors = new Uint32Array(pal.length);
      for (let i = 1; i < pal.length; i++) colors[i] = palRgba(pal[i]);
      const sheets = [];
      for (let z0 = 0; z0 < cnt; z0 += per) {
        const n = Math.min(per, cnt - z0);
        const W = w * n;
        const cv = document.createElement('canvas');
        cv.width = W;
        cv.height = h;
        const cx = cv.getContext('2d');
        const img = cx.createImageData(W, h);
        const px = new Uint32Array(img.data.buffer);
        for (let k = 0; k < n; k++) {
          const rows = data[z0 + k];
          const offX = k * w;
          for (let y = 0; y < h; y++) {
            const row = decodeRLERow(rows[y]);
            const base = y * W + offX;
            if (typeof row !== 'string') { // linha em array (formato antigo)
              for (let x = 0; x < w; x++) { const val = parseInt(row[x], 36); if (val > 0 && val < pal.length) px[base + x] = colors[val]; }
              continue;
            }
            for (let x = 0; x < w; x++) {
              const c = row.charCodeAt(x);
              if (c === 48) continue; // '0'
              const val = c <= 57 ? c - 48 : (c <= 90 ? c - 55 : c - 87); // 0-9, A-Z, a-z
              if (val > 0 && val < pal.length) px[base + x] = colors[val];
            }
          }
        }
        cx.putImageData(img, 0, 0);
        sheets.push(cv);
      }
      return { sheet: sheets[0], sheets, per, count: cnt, w, h };
    }

    // Desenha a fatia z do modelo com o canto em (dx, dy), tamanho w × h (funciona com folha única ou dividida).
    function drawSlice(g, model, z, dx, dy) {
      if (model.sheets && model.sheets.length > 1) {
        const k = (z / model.per) | 0;
        g.drawImage(model.sheets[k], (z - k * model.per) * model.w, 0, model.w, model.h, dx, dy, model.w, model.h);
      } else {
        g.drawImage(model.sheet, z * model.w, 0, model.w, model.h, dx, dy, model.w, model.h);
      }
    }

    let audioCtx = null;
    function playTone(freq, endFreq, dur, type = 'sine', gainVal = 0.08) {
      try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), audioCtx.currentTime + dur);
        g.gain.setValueAtTime(gainVal, audioCtx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
        osc.connect(g);
        g.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + dur);
      } catch (e) {}
    }
    const sfxJump = () => playTone(310, 620, 0.14, 'triangle', 0.08);
    const sfxLand = () => playTone(160, 85, 0.07, 'sine', 0.05);
    const sfxBlocked = () => playTone(180, 110, 0.11, 'square', 0.04);
    const sfxFish = () => {
      playTone(523.25, 783.99, 0.12, 'triangle', 0.09);
      setTimeout(() => playTone(783.99, 1046.5, 0.18, 'triangle', 0.09), 90);
    };
    const sfxBiome = () => {
      playTone(440, 659.25, 0.12, 'sine', 0.07);
      setTimeout(() => playTone(659.25, 880, 0.16, 'sine', 0.07), 85);
    };
    const sfxMeow = () => playTone(660, 490, 0.16, 'sine', 0.07);
    const sfxChop = () => {
      playTone(210, 75, 0.09, 'triangle', 0.10);
      setTimeout(() => playTone(140, 55, 0.07, 'square', 0.05), 20);
    };
    const sfxCrumble = () => {
      playTone(135, 48, 0.18, 'sawtooth', 0.09);
      setTimeout(() => playTone(95, 40, 0.22, 'triangle', 0.08), 55);
    };
    const sfxShallowStep = () => {
      playTone(420, 240, 0.055, 'sine', 0.035);
      playTone(680, 380, 0.04, 'triangle', 0.02);
    };

