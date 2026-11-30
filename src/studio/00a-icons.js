    // =========================================================================
    // VOXEL 3D STUDIO — ÍCONES (SVG de traço, 24×24, cor = currentColor)
    // =========================================================================
    // <i data-icon="nome"></i> no HTML vira o SVG. window.studioIcon(nome) devolve o markup.
    (function initStudioIcons() {
      const P = {
        hammer: '<path d="m15 12-8.5 8.5a2.1 2.1 0 0 1-3-3L12 9"/><path d="M17.6 15 22 10.6M20 8.6l-6.2-6.2a2 2 0 0 0-2.8 0L9.5 4l7.9 7.9 1.4-1.4"/>',
        gamepad: '<rect x="2" y="6" width="20" height="12" rx="4"/><path d="M6 12h4M8 10v4M15 11h.01M18 13h.01"/>',
        bag: '<path d="M6 7h12l1 13H5z"/><path d="M9 7a3 3 0 0 1 6 0"/>',
        globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18"/>',
        cube: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
        save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>',
        folder: '<path d="M3 6a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
        down: '<path d="m7 10 5 5 5-5"/>',
        arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
        undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
        redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
        sprout: '<path d="M7 20h10M12 20v-8"/><path d="M12 12c0-4-3-6-7-6 0 4 3 6 7 6zM12 10c0-3 2-5 6-5 0 3-2 5-6 5z"/>',
        dice: '<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.2"/><circle cx="15.5" cy="15.5" r="1.2"/><circle cx="12" cy="12" r="1.2"/>',
        play: '<path d="M7 4.5v15l12-7.5z"/>',
        stop: '<rect x="6" y="6" width="12" height="12" rx="1.5"/>',
        panel: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>',
        library: '<path d="M4 19V5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2 2 2 0 0 0 2 2h13"/>',
        shirt: '<path d="M8 3 3 6l2 4 3-1v12h8V9l3 1 2-4-5-3a4 4 0 0 1-8 0z"/>',
        mountain: '<path d="m3 20 6-11 4 6 3-4 5 9z"/>',
        pickaxe: '<path d="M3 21v-4l4-4 4 4-4 4z"/><path d="m9 15 7-7"/><path d="m17 3 4 4-1 1a3 3 0 0 1-4-4z"/>',
        brush: '<path d="m14 4 6 6-8 8-6-6z"/><path d="M6 12c-2 0-3 2-3 4s-1 3-1 4c3 0 6 0 8-2"/>',
        droplet: '<path d="M12 3c3 4 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 3-7 6-11z"/>',
        void: '<circle cx="12" cy="12" r="9" stroke-dasharray="3 3"/><circle cx="12" cy="12" r="3.5"/>',
        wind: '<path d="M3 8h10a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7"/>',
        lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
        biome: '<path d="M3 20h18"/><path d="m5 20 4-8 3 5 2-3 5 6"/><path d="M15 9c0-2.2 1.8-4 4-4 0 2.2-1.8 4-4 4z"/>',
        path: '<path d="M6 21c0-4 3-5 5-8s0-6 3-9"/><path d="M12 21c0-3 2-4 4-7s0-5 2-8" stroke-dasharray="2 2.5"/>',
        tree: '<path d="M12 21v-6"/><path d="M12 3c3.5 0 6 2.6 6 5.6 0 1 .3 1.6-.8 2.6 1.2 1 1.2 3.8-1.6 3.8H8.4c-2.8 0-2.8-2.8-1.6-3.8-1.1-1-.8-1.6-.8-2.6C6 5.6 8.5 3 12 3z"/>',
        scatter: '<circle cx="6" cy="7" r="2"/><circle cx="16" cy="5" r="2"/><circle cx="11" cy="13" r="2.5"/><circle cx="5" cy="18" r="1.6"/><circle cx="18" cy="16" r="2"/>',
        eraser: '<path d="m7 20-4-4 10-10 7 7-7 7z"/><path d="M20 20H7M9 10l7 7"/>'
      };
      const svg = (name) => P[name]
        ? `<svg class="ico" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name]}</svg>`
        : '';
      window.studioIcon = svg;
      const apply = (root) => {
        const r = root || document;
        if (!r || typeof r.querySelectorAll !== 'function') return;
        r.querySelectorAll('i[data-icon]').forEach((el) => {
          const name = el.getAttribute('data-icon');
          el.outerHTML = svg(name);
        });
      };
      window.studioApplyIcons = apply;
      apply(document);
    })();
