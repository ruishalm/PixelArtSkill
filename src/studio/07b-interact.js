    // =========================================================================
    // VOXEL 3D STUDIO — PONTOS DE INTERAÇÃO DO PERSONAGEM (sentar, deitar, porta, balcão, abrir, ler…)
    // =========================================================================
    // Os pontos vêm da receita do gerador (INTERACT_META, ver 00-modeler-05-prop-parts.js interactPointsOf) e ficam no prop
    // girado/escalado no mundo. Perto de um ponto aparece "F · Sentar"; F faz a ação no lugar de golpear.
    // Itens pegáveis mostram "G · Pegar". Módulos: game.on('interact', (e) => { e.preventDefault(); … }).
    (function initStudioInteract() {
      const S = window.__STUDIO__;
      if (!S || !document.body || typeof document.createElement !== 'function') return;
      const IM = () => window.INTERACT_META || {};
      const C = () => (typeof player !== 'undefined' ? player : null);
      const RANGE = 15, RANGE_LIE = 24;
      const DEFAULT_TEXT = {
        door: 'A porta está trancada.', shop: 'Nada à venda por enquanto.', open: 'Vazio.',
        read: 'Um livro empoeirado…', enter: 'Não tem ninguém aqui.', use: 'Silêncio…'
      };

      const stage = document.querySelector('.stage') || document.body;
      const prompt = document.createElement('div');
      prompt.className = 'game-prompt';
      prompt.hidden = true;
      stage.appendChild(prompt);

      const playing = () => !!(S.gameApi && S.gameApi.playing);
      function toWorld(p, pt) {
        const a = p.selfAngle || 0, sc = p.scale || 1, ca = Math.cos(a), sa = Math.sin(a);
        let ly = pt.y;
        if (ly === null || ly === undefined) { // frente automática pela pegada
          const m = (typeof PROP_COLLIDER_META !== 'undefined' && PROP_COLLIDER_META[p.modelKey]) || {};
          ly = (m.mode === 'box' ? (m.halfD || 4) + (m.offY || 0) : (m.r || 4)) + 5;
        }
        const lx = pt.x * sc, lys = ly * sc;
        return { wx: p.wx + lx * ca - lys * sa, wy: p.wy + lx * sa + lys * ca, wz: (p.wz || 0) + (pt.z || 0) * sc, angle: pt.face === null || pt.face === undefined ? null : a + pt.face };
      }

      // ponto mais perto na frente do personagem
      let cur = null;
      function scan() {
        const c = C();
        if (!c || typeof props === 'undefined') return null;
        if (c.pose) return { kind: 'pose' };
        const fx = -Math.sin(c.selfAngle), fy = Math.cos(c.selfAngle);
        const meta = IM();
        let best = null, bestD = Infinity;
        for (const p of props) {
          if (p.destroyed || (p.destr && p.destr.chopped)) continue;
          const pts = meta[p.modelKey];
          if (!pts) continue;
          if (Math.abs(p.wx - c.x) > 90 || Math.abs(p.wy - c.y) > 90) continue;
          for (const pt of pts) {
            const w = toWorld(p, pt);
            const dx = w.wx - c.x, dy = w.wy - c.y, d = Math.hypot(dx, dy);
            const lim = pt.type === 'lie' ? RANGE_LIE : RANGE;
            if (d > lim || Math.abs(w.wz - c.z) > 30) continue;
            // de frente: assentos valem de qualquer lado (perto); o resto pede estar olhando para o ponto/prop
            if (pt.type !== 'sit' && pt.type !== 'lie') {
              const tx = p.wx - c.x, ty = p.wy - c.y, tl = Math.hypot(tx, ty) || 1;
              if ((fx * tx + fy * ty) / tl < 0.2) continue;
            }
            if (d < bestD) { bestD = d; best = { kind: 'interact', prop: p, point: pt, world: w, d }; }
          }
        }
        if (best) return best;
        // portal com F (ou de porta) no chão, sem objeto na frente
        const pt = S.maps && S.maps.portalNear ? S.maps.portalNear(c) : null;
        if (pt) return { kind: 'portal', portal: pt };
        // item pegável (G) na frente
        const near = nearestPickable(c);
        return near ? { kind: 'pick', name: near } : null;
      }
      function nearestPickable(c) {
        let bestD = 22, name = null;
        if (typeof debrisDrops !== 'undefined') for (const d of debrisDrops) {
          const dd = Math.hypot(d.x - c.x, d.y - c.y);
          if (dd < bestD && Math.abs((d.z || 0) - c.z) < 20) { bestD = dd; name = d.modelKey; }
        }
        if (typeof props !== 'undefined') for (const p of props) {
          if (p.destroyed) continue;
          const pm = typeof PROP_COLLIDER_META !== 'undefined' ? PROP_COLLIDER_META[p.modelKey] : null;
          if (p.modelKey !== 'wood_log' && !(pm && pm.pickable)) continue;
          const dd = Math.hypot(p.wx - c.x, p.wy - c.y);
          if (dd < bestD && Math.abs(p.wz - c.z) < 20) { bestD = dd; name = p.modelKey; }
        }
        return name;
      }
      const itemName = (key) => {
        const a = (window.StudioModeler && window.StudioModeler.exportAssets ? window.StudioModeler.exportAssets() : []).find((x) => x.key === key);
        return a && a.name ? a.name : key.replace(/^custom_/, '').replace(/_/g, ' ');
      };

      function render() {
        const carrying = typeof carriedDrop !== 'undefined' && !!carriedDrop;
        let txt = '';
        if (cur && cur.kind === 'pose') txt = 'WASD · Levantar';
        else if (cur && cur.kind === 'interact') txt = `F · ${cur.point.label || cur.point.type}`;
        else if (cur && cur.kind === 'portal') txt = `F · ${cur.portal.name || 'Entrar'}`;
        else if (cur && cur.kind === 'pick' && !carrying) txt = `G · Pegar ${itemName(cur.name)}`;
        prompt.hidden = !txt;
        if (txt && prompt.textContent !== txt) prompt.textContent = txt;
      }

      // ---------- ações ----------
      function emit(ev) {
        try { if (window.game && typeof window.game.emit === 'function') window.game.emit('interact', ev); } catch (e) { console.error(e); }
      }
      function enterPose(c, it) {
        const w = it.world;
        const angle = w.angle === null ? c.selfAngle : w.angle;
        c.pose = { type: it.point.type, x: w.wx, y: w.wy, z: w.wz, angle, exitX: c.x, exitY: c.y, exitZ: c.z, key: it.prop.modelKey, prop: it.prop };
        c.x = w.wx; c.y = w.wy; c.z = w.wz; c.selfAngle = angle; c.isWalking = false;
      }
      function interact(it) {
        const c = C();
        if (!c) return;
        const ev = {
          type: it.point.type, label: it.point.label, key: it.prop.modelKey, prop: it.prop,
          x: it.world.wx, y: it.world.wy, z: it.world.wz, handled: false,
          preventDefault() { this.handled = true; }
        };
        emit(ev);
        if (ev.handled) return;
        if (it.point.type === 'sit' || it.point.type === 'lie') { enterPose(c, it); return; }
        if (S.maps && S.maps.tryDoor(ev)) return; // porta/entrada com portal perto: troca de mapa
        if (S.notify) S.notify(DEFAULT_TEXT[it.point.type] || it.point.label || '…');
      }
      window.__onPoseEnd = (p) => {
        try { if (window.game && typeof window.game.emit === 'function') window.game.emit('stand', { type: p.type, key: p.key }); } catch (e) { console.error(e); }
      };

      // F: interação na frente vence o golpe
      let hooked = false;
      function hook() {
        if (hooked || typeof window.triggerAction !== 'function') return;
        hooked = true;
        const orig = window.triggerAction;
        window.triggerAction = function () {
          if (playing()) {
            const it = scan();
            if (it && it.kind === 'interact') { interact(it); return; }
            if (it && it.kind === 'portal') { S.maps.travel(it.portal); return; }
            if (it && it.kind === 'pose') return;
          }
          return orig.apply(this, arguments);
        };
      }

      // laço leve só enquanto joga
      let raf = 0;
      function loop() {
        raf = 0;
        if (!playing()) { cur = null; render(); return; }
        cur = scan();
        render();
        raf = requestAnimationFrame(loop);
      }
      function start() { hook(); if (!raf) raf = requestAnimationFrame(loop); }
      function stop() {
        const c = C();
        if (c && c.pose && typeof standUpFromPose === 'function') standUpFromPose();
        cur = null; render();
      }
      const bP = document.getElementById('btnPlay'), bT = document.getElementById('btnModeTest'), bE = document.getElementById('btnModeEdit');
      [bP, bT].forEach((b) => b && b.addEventListener('click', () => setTimeout(() => (playing() ? start() : stop()), 0)));
      if (bE) bE.addEventListener('click', () => setTimeout(stop, 0));
      // o jogo pode começar sem clique (jogo exportado): confere de tempos em tempos
      setInterval(() => { if (playing() && !raf) start(); }, 500);

      // ---------- API ----------
      const api = {
        near: () => (cur && cur.kind === 'interact' ? { type: cur.point.type, label: cur.point.label, key: cur.prop.modelKey, prop: cur.prop } : null),
        points: (key) => (IM()[key] || []).map((p) => ({ ...p })),
        // pontos próprios para qualquer asset: [{ type, label, x, y, z, face }] (coords locais do modelo)
        set: (key, points) => { if (Array.isArray(points) && points.length) IM()[key] = points.map((p) => ({ ...p })); else delete IM()[key]; },
        doNear: () => { const it = scan(); if (it && it.kind === 'interact') { interact(it); return true; } return false; }
      };
      function attachApi() {
        const g = window.game;
        if (!g || g.interact) return !!g;
        g.interact = api;
        if (g.player && !Object.getOwnPropertyDescriptor(g.player, 'pose')) {
          Object.defineProperty(g.player, 'pose', { get: () => { const c = C(); return c && c.pose ? c.pose.type : null; } });
          g.player.stand = () => { const c = C(); if (c && c.pose && typeof standUpFromPose === 'function') standUpFromPose(); };
        }
        return true;
      }
      if (!attachApi()) { const t = setInterval(() => { if (attachApi()) clearInterval(t); }, 300); }
      S.interact = { scan: () => scan(), interact: (it) => interact(it), api };
    })();
