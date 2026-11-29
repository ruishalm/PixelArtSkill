    // =========================================================================
    // VOXEL 3D STUDIO — COBERTURA DO SOLO (paleta das flores no painel do Pintar)
    // =========================================================================
    // 6 paletas prontas (motor: FLOWER_PALETTES 0..5) e 3 livres (slots 6..8) com cores escolhidas.
    // A paleta ativa vale para o que for pintado com "Flores" a partir de agora (cada célula guarda a sua).
    (function initStudioCover() {
      const S = window.__STUDIO__;
      if (!S || typeof document.createElement !== 'function' || typeof setFlowerPalette !== 'function') return;

      const PRESETS = ['Campo', 'Rosa', 'Fogo', 'Azul', 'Claro', 'Outono'];
      const FREE = [6, 7, 8];
      const DEFAULT_FREE = { 6: ['#FDE047', '#F472B6', '#60A5FA'], 7: ['#FFFFFF', '#FCA5A5', '#FDBA74'], 8: ['#A78BFA', '#F0ABFC', '#FFFFFF'] };
      let free = JSON.parse(JSON.stringify(DEFAULT_FREE));
      S.flowerSlot = 0;
      const applyFree = () => { for (const k of FREE) setFlowerPalette(k, free[k]); };
      applyFree();

      function renderPanel(box) {
        box.innerHTML = '';
        const t = document.createElement('div');
        t.className = 'sec-title';
        t.textContent = 'Paleta das flores';
        box.appendChild(t);
        const grid = document.createElement('div');
        grid.className = 'fl-grid';
        const slots = PRESETS.map((n, i) => [i, n]).concat(FREE.map((k, j) => [k, `Livre ${j + 1}`]));
        for (const [slot, name] of slots) {
          const b = document.createElement('button');
          b.className = 'fl-pal' + (S.flowerSlot === slot ? ' active' : '');
          b.title = name;
          const cols = slot >= 6 ? free[slot] : (FLOWER_PALETTES[slot] || []);
          b.innerHTML = cols.map((c) => `<i style="background:${c}"></i>`).join('') + `<span>${name}</span>`;
          b.addEventListener('click', () => { S.flowerSlot = slot; renderPanel(box); });
          grid.appendChild(b);
        }
        box.appendChild(grid);
        if (FREE.includes(S.flowerSlot)) {
          const row = document.createElement('div');
          row.className = 'fl-edit';
          free[S.flowerSlot].forEach((c, i) => {
            const inp = document.createElement('input');
            inp.type = 'color';
            inp.value = c;
            inp.addEventListener('input', () => {
              free[S.flowerSlot][i] = inp.value;
              setFlowerPalette(S.flowerSlot, free[S.flowerSlot]);
            });
            // re-assa quando terminar de escolher (as flores já pintadas com esta paleta mudam junto)
            inp.addEventListener('change', () => { bakeTerrainSlices(); renderPanel(box); });
            row.appendChild(inp);
          });
          box.appendChild(row);
        }
        const note = document.createElement('small');
        note.className = 'grp-note';
        note.textContent = 'Vale para o que você pintar com "Flores". Paletas livres: mudar a cor atualiza as flores já pintadas com ela.';
        box.appendChild(note);
      }

      S.toolPanels = S.toolPanels || {};
      S.toolPanels.paint = renderPanel;
      S.cover = {
        save: () => ({ free: JSON.parse(JSON.stringify(free)), slot: S.flowerSlot }),
        load(d) {
          free = JSON.parse(JSON.stringify(DEFAULT_FREE));
          if (d && d.free) for (const k of FREE) if (Array.isArray(d.free[k]) && d.free[k].length) free[k] = d.free[k].slice(0, 6);
          S.flowerSlot = d && Number.isFinite(d.slot) ? d.slot : 0;
          applyFree();
        },
        reset() { this.load(null); }
      };
    })();
