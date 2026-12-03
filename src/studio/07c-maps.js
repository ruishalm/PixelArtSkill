    // =========================================================================
    // 3DISH STUDIO — VÁRIOS MAPAS NO PROJETO + PORTAIS (porta da casa → interior, caverna, outro mapa)
    // Projeto = assets, grupos, flora, regras (compartilhados) + N mapas. Cada mapa tem terreno, objetos,
    // nascentes, pontes, void, seed e portais próprios; todos do mesmo tamanho de grade.
    // Em memória o mapa que sai guarda as listas vivas (props, colisores, NPCs…) e cópias dos arrays do
    // terreno; ao salvar/exportar, os mapas que não estão abertos viajam num pacote (seção mapsPack do binário).
    // Portal = ponto no mapa com destino (mapa + portal de lá). Ativa ao encostar, com F, ou pela porta
    // de uma casa que estiver perto dele.
    // =========================================================================
    (function initStudioMaps() {
      const S = window.__STUDIO__;
      if (!S || !S.io || !S.world || typeof document.createElement !== 'function') return;
      const isPlayer = !!window.__STUDIO_BOOT__;
      const has = (name) => { try { return typeof window.eval(name) !== 'undefined'; } catch (e) { return false; } };
      const glob = (name) => (has(name) ? window.eval(name) : null);

      const LISTS = ['props', 'foliageProps', 'propColliders', 'platformColliders', 'fallingBodies', 'debrisDrops', 'npcs', 'collectibles', 'toolPickups',
        'particles', 'floatingItems', 'windImpulses', 'voidWetEdges', 'waterSprings', 'bridges', 'waterfallDrops'];
      // arrays do terreno guardados por mapa (os derivados também, para não depender de regenerar pela seed)
      const ARRAYS = ['hmap', 'caveFloor', 'caveCeil', 'matMap', 'waterDepth', 'voidMask', 'coverMap', 'shadowMask', 'noGrassMask', 'biomeMap', 'cliffMask',
        'customWindVx', 'customWindVy', 'customFlowVx', 'customFlowVy'];
      const arrOf = (k) => (k === 'pinnedMask' ? S.pinnedMask : glob(k));
      const ALL_ARRAYS = [...ARRAYS, 'pinnedMask'];
      const CTORS = { Int16Array, Uint8Array, Float32Array, Int8Array, Uint16Array, Int32Array };

      const st = {
        list: [{ id: 'm1', name: 'Mapa principal' }],
        cur: 'm1', start: 'm1',
        store: new Map(),   // id → mapa guardado (vivo ou frio)
        portals: [],        // portais do mapa aberto
        seq: 1
      };
      const byId = (id) => st.list.find((m) => m.id === id) || null;
      const newId = () => { let id; do { id = 'm' + (++st.seq); } while (byId(id)); return id; };
      const newPortalId = () => 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36);
      const notify = (t) => { if (S.notify) S.notify(t); };

      // ---------- configuração própria do mapa ----------
      function cfgNow() {
        const v = S.voidTools ? S.voidTools.save() : null;
        if (v) delete v.runs;
        return {
          seed: WORLD_SEED,
          baseKind: S.baseKindSel ? S.baseKindSel.value : 'island',
          genMode: S.genModeSel ? S.genModeSel.value : 'hybrid',
          gen: S.genParams ? { relief: S.genParams.relief, sea: S.genParams.sea } : null,
          voidCfg: v,
          indoor: SKY.indoor,
          cam: { x: camX, y: camY }
        };
      }
      function applyCfg(c) {
        c = c || {};
        if (typeof setWorldSeed === 'function') setWorldSeed(Number.isFinite(c.seed) ? c.seed : DEFAULT_WORLD_SEED);
        const seedEl = document.getElementById('seedInput');
        if (seedEl) seedEl.value = WORLD_SEED;
        if (S.baseKindSel && c.baseKind) S.baseKindSel.value = c.baseKind;
        if (S.genModeSel && c.genMode) S.genModeSel.value = c.genMode;
        if (S.genParams) {
          S.genParams.relief = c.gen && Number.isFinite(c.gen.relief) ? c.gen.relief : 1;
          S.genParams.sea = c.gen && Number.isFinite(c.gen.sea) ? c.gen.sea : 6;
          if (S.syncGenUi) S.syncGenUi();
        }
        if (S.voidTools) S.voidTools.loadCfg(c.voidCfg || null);
        setIndoor(!!c.indoor); // o céu é um só para todos os mapas; só o "debaixo de teto" é do mapa
        if (S.syncSkyUi) S.syncSkyUi();
      }
      const propJson = (p) => ({
        modelKey: p.modelKey, wx: +p.wx.toFixed(1), wy: +p.wy.toFixed(1), liftZ: +(p.wz || 0).toFixed(1),
        angle: +(p.selfAngle || 0).toFixed(3), scale: +(p.scale || 1).toFixed(2), pinned: !!p.pinned,
        ...(p.mix ? { mix: p.mix, sr: +(p.scatterR || 0).toFixed(1) } : {})
      });

      // ---------- guardar / abrir o mapa da tela ----------
      function stash() {
        const carried = typeof carriedDrop !== 'undefined' ? carriedDrop : null;
        const lists = {};
        for (const n of LISTS) {
          const a = glob(n);
          if (!a) continue;
          if (carried) { const i = a.indexOf(carried); if (i >= 0) a.splice(i, 1); }
          lists[n] = a.splice(0);
        }
        const arrays = {};
        for (const k of ALL_ARRAYS) { const a = arrOf(k); if (a) arrays[k] = a.slice(); }
        return {
          live: true, cfg: cfgNow(), arrays, lists, portals: st.portals,
          zones: S.biomes && S.biomes.zones && S.biomes.zones() ? S.biomes.zones().slice() : null, carried
        };
      }
      function rebake() {
        S.syncSculptFromHmap();
        if (typeof buildStandableMap === 'function') buildStandableMap();
        if (typeof initFlowStreaks === 'function') initFlowStreaks();
        bakeTerrainSlices();
        bakeMinimapBase();
      }
      function restore(e, carried) {
        applyCfg(e.cfg);
        for (const k of ALL_ARRAYS) {
          const a = arrOf(k);
          if (!a) continue;
          const src = e.arrays[k];
          if (src && src.length === a.length) a.set(src);
          else a.fill(k === 'caveFloor' || k === 'caveCeil' ? -32768 : 0);
        }
        S.syncSculptFromHmap();
        S.clearAllProps();
        for (const n of LISTS) { const a = glob(n); if (a) a.length = 0; }
        if (e.live) {
          for (const n of LISTS) { const a = glob(n); if (a && e.lists[n]) for (const x of e.lists[n]) a.push(x); }
        } else {
          for (const sp of e.springs || []) waterSprings.push({ wx: sp.wx, wy: sp.wy, z: sp.z || 0 });
          if (typeof bridges !== 'undefined') for (const b of e.bridges || []) bridges.push(Object.assign({}, b));
          if (typeof buildStandableMap === 'function') buildStandableMap();
          for (const sp of e.props || []) {
            const before = props.length;
            addProp(sp.modelKey, sp.wx, sp.wy, { allowOnPath: true, allowInWater: true, liftZ: sp.liftZ, angle: sp.angle, scale: sp.scale });
            if (props.length > before) {
              const np = props[props.length - 1];
              np.pinned = !!sp.pinned;
              if (sp.mix) { np.mix = sp.mix; np.scatterR = sp.sr; }
            }
          }
        }
        if (carried && typeof debrisDrops !== 'undefined') debrisDrops.push(carried);
        if (S.biomes && S.biomes.setZones) S.biomes.setZones(e.zones || null);
        st.portals = Array.isArray(e.portals) ? e.portals : [];
        rebake();
        if (S.undoStack) S.undoStack.length = 0;
        if (S.redoStack) S.redoStack.length = 0;
      }

      // troca o mapa aberto (sem mexer no que é do projeto). portalId: chega nesse portal do destino.
      function go(id, portalId) {
        if (id === st.cur || !byId(id)) return false;
        const target = st.store.get(id);
        if (!target) return false;
        const out = stash();
        st.store.set(st.cur, out);
        st.store.delete(id);
        const from = st.cur;
        st.cur = id;
        restore(target, out.carried);
        const pt = portalId ? st.portals.find((p) => p.id === portalId) : null;
        const playingNow = window.__STUDIO_EDIT_MODE__ === false;
        if (playingNow) {
          const spawnAt = pt || (target.cfg && target.cfg.cam) || { x: 0, y: 0 };
          const safe = S.findSafeSpawnNear(spawnAt.x, spawnAt.y);
          teleportToWorld(safe.x, safe.y, null, safe.z);
          if (pt) armedOff = pt.id;
          if (typeof player !== 'undefined') { camX = player.x; camY = player.y; }
        } else {
          const c = pt || (target.cfg && target.cfg.cam) || { x: 0, y: 0 };
          camX = c.x; camY = c.y;
        }
        try { if (window.game && typeof window.game.emit === 'function') window.game.emit('map', { id, name: byId(id).name, from }); } catch (err) { console.error(err); }
        changed();
        return true;
      }

      // ---------- mapa novo ----------
      const ROOM_W = 96, ROOM_H = 72; // células (~3 m × 2,2 m por 10 células com VOX 2): sala de ~12 × 9 m
      function create(name, kind) {
        if (S.infinite && S.infinite.on) { alert('Mundo infinito ainda não aceita outros mapas.'); return null; }
        const id = newId();
        st.list.push({ id, name: String(name || 'Mapa').slice(0, 40) });
        const out = stash();
        st.store.set(st.cur, out);
        st.cur = id;
        st.portals = [];
        for (const n of LISTS) { const a = glob(n); if (a) a.length = 0; }
        if (S.biomes && S.biomes.setZones) S.biomes.setZones(null);
        if (out.carried && typeof debrisDrops !== 'undefined') debrisDrops.push(out.carried);
        const seed = 1000 + Math.floor(Math.random() * 90000);
        const seedEl = document.getElementById('seedInput');
        if (seedEl) seedEl.value = seed;
        if (S.genModeSel) S.genModeSel.value = 'hybrid';
        if (S.voidTools) S.voidTools.loadCfg(null);
        if (S.genParams) { S.genParams.relief = 1; S.genParams.sea = 6; if (S.syncGenUi) S.syncGenUi(); }
        const base = kind === 'gen' ? 'island' : 'flat';
        if (S.baseKindSel) S.baseKindSel.value = base;
        S.regenWorld(seed, false, base);
        if (kind === 'room') makeRoom();
        setIndoor(kind === 'room');
        if (S.syncSkyUi) S.syncSkyUi();
        camX = 0; camY = 0;
        rebake();
        if (S.undoStack) S.undoStack.length = 0;
        if (S.redoStack) S.redoStack.length = 0;
        changed();
        return id;
      }
      // interior: piso de tábuas no meio de um void escuro, parede invisível na beira
      function makeRoom() {
        const x0 = Math.round(mw / 2 - ROOM_W / 2), y0 = Math.round(mh / 2 - ROOM_H / 2);
        for (let i = 0; i < hmap.length; i++) {
          const x = i % mw, y = (i - x) / mw;
          const inside = x >= x0 && x < x0 + ROOM_W && y >= y0 && y < y0 + ROOM_H;
          caveFloor[i] = -32768; caveCeil[i] = -32768; waterDepth[i] = 0; S.pinnedMask[i] = 1;
          if (inside) { hmap[i] = 0; matMap[i] = MAT_PATH; coverMap[i] = 10; voidMask[i] = 0; }
          else { voidMask[i] = 1; hmap[i] = VOID_FLOOR_Z; matMap[i] = MAT_GRASS; coverMap[i] = 0; }
        }
        S.clearAllProps();
        if (S.voidTools) S.voidTools.loadCfg({ border: 'cut', fall: 'wall', water: 'hold', bg: 'color', bgColor: '#0C0A09' });
        st.portals.push({ id: newPortalId(), name: 'Saída', x: 0, y: (ROOM_H / 2 - 6) * VOX, r: 10, how: 'touch', to: null });
      }

      function remove(id) {
        if (st.list.length < 2 || !byId(id)) return;
        if (id === st.cur) go(st.list.find((m) => m.id !== id).id);
        st.list = st.list.filter((m) => m.id !== id);
        st.store.delete(id);
        if (st.start === id) st.start = st.list[0].id;
        const unlink = (arr) => { for (const p of arr || []) if (p.to && p.to.map === id) p.to = null; };
        unlink(st.portals);
        for (const e of st.store.values()) unlink(e.portals);
        changed();
      }

      // ---------- salvar / abrir (pacote dos mapas fechados) ----------
      function meta() {
        return { v: 1, list: st.list.map((m) => ({ ...m })), cur: st.cur, start: st.start, portals: st.portals.map((p) => ({ ...p })) };
      }
      function coldOf(e) {
        if (!e.live) return e;
        const ps = (e.lists.props || []).filter((p) => !p.destroyed).map(propJson);
        return {
          live: false, cfg: e.cfg, arrays: e.arrays, portals: e.portals, zones: e.zones, props: ps,
          springs: (e.lists.waterSprings || []).map((s) => ({ wx: +s.wx.toFixed(1), wy: +s.wy.toFixed(1), z: s.z || 0 })),
          bridges: (e.lists.bridges || []).map((b) => JSON.parse(JSON.stringify(b)))
        };
      }
      function pack() {
        const ids = st.list.map((m) => m.id).filter((id) => id !== st.cur && st.store.has(id));
        if (!ids.length) return null;
        const maps = [], blobs = [];
        for (const id of ids) {
          const e = coldOf(st.store.get(id));
          const secs = [];
          for (const [k, a] of Object.entries(e.arrays)) { secs.push({ k, t: a.constructor.name, n: a.length }); blobs.push(a); }
          if (e.zones) { secs.push({ k: '__zones', t: e.zones.constructor.name, n: e.zones.length }); blobs.push(e.zones); }
          maps.push({ id, cfg: e.cfg, portals: e.portals, props: e.props, springs: e.springs, bridges: e.bridges, secs });
        }
        const head = new TextEncoder().encode(JSON.stringify({ v: 1, maps }));
        let total = 4 + head.length;
        for (const a of blobs) total += a.byteLength;
        const out = new Uint8Array(total);
        new DataView(out.buffer).setUint32(0, head.length, true);
        out.set(head, 4);
        let o = 4 + head.length;
        for (const a of blobs) { out.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), o); o += a.byteLength; }
        return out;
      }
      function unpack(u8) {
        st.store.clear();
        if (u8 && u8.length > 4) {
          const raw = new Uint8Array(u8.buffer, u8.byteOffset, u8.byteLength);
          const hl = new DataView(raw.buffer, raw.byteOffset).getUint32(0, true);
          const head = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + hl)));
          let o = 4 + hl;
          for (const m of head.maps || []) {
            const arrays = {};
            let zones = null;
            for (const s of m.secs || []) {
              const Ctor = CTORS[s.t];
              if (!Ctor) throw new Error('Mapa com seção inválida: ' + s.t);
              const bytes = s.n * Ctor.BYTES_PER_ELEMENT;
              const a = new Ctor(raw.slice(o, o + bytes).buffer);
              o += bytes;
              if (s.k === '__zones') zones = a; else arrays[s.k] = a;
            }
            if (byId(m.id)) st.store.set(m.id, { live: false, cfg: m.cfg, arrays, zones, portals: m.portals || [], props: m.props || [], springs: m.springs || [], bridges: m.bridges || [] });
          }
        }
        // mapa listado sem dados (arquivo cortado) sai da lista
        st.list = st.list.filter((m) => m.id === st.cur || st.store.has(m.id));
        if (!byId(st.start)) st.start = st.cur;
        changed();
      }
      function loadMeta(m) {
        st.store.clear();
        if (m && Array.isArray(m.list) && m.list.length && m.list.some((x) => x.id === m.cur)) {
          st.list = m.list.map((x) => ({ id: String(x.id), name: String(x.name || 'Mapa').slice(0, 40) }));
          st.cur = m.cur;
          st.start = byId(m.start) ? m.start : m.cur;
          st.portals = Array.isArray(m.portals) ? m.portals.map((p) => ({ ...p })) : [];
        } else reset();
        st.seq = st.list.reduce((n, x) => Math.max(n, parseInt(String(x.id).slice(1), 10) || 0), 1);
        changed();
      }
      function reset() {
        st.list = [{ id: 'm1', name: 'Mapa principal' }];
        st.cur = 'm1'; st.start = 'm1'; st.portals = []; st.store.clear(); st.seq = 1;
        changed();
      }

      // ---------- portais no jogo ----------
      let armedOff = null; // portal onde acabou de chegar: só arma depois de sair de perto
      const playing = () => window.__STUDIO_EDIT_MODE__ === false;
      const C = () => (typeof player !== 'undefined' ? player : null);
      const zAt = (p) => { const h = getHeightAt(p.x, p.y); return h === null || h === undefined ? 0 : h; };
      function portalNear(c, hows) {
        let best = null, bd = Infinity;
        for (const p of st.portals) {
          if (!hows.includes(p.how || 'door')) continue;
          const d = Math.hypot(p.x - c.x, p.y - c.y);
          if (d <= (p.r || 10) + (hows.includes('touch') ? 0 : 8) && Math.abs(zAt(p) - c.z) < 30 && d < bd) { bd = d; best = p; }
        }
        return best;
      }
      let travelling = false;
      function travel(p) {
        if (travelling || !p) return false;
        if (!p.to || !byId(p.to.map)) { notify(p.name ? `${p.name}: sem destino.` : 'Não leva a lugar nenhum.'); return true; }
        if (p.to.map === st.cur) { // mesmo mapa: só teleporta
          const q = st.portals.find((x) => x.id === p.to.portal) || p;
          const safe = S.findSafeSpawnNear(q.x, q.y);
          teleportToWorld(safe.x, safe.y, null, safe.z);
          armedOff = q.id;
          return true;
        }
        travelling = true;
        const c = C();
        if (c && c.pose && typeof standUpFromPose === 'function') standUpFromPose();
        veil.classList.add('on');
        setTimeout(() => {
          try { go(p.to.map, p.to.portal); } catch (err) { console.error(err); notify('Não foi possível trocar de mapa.'); }
          setTimeout(() => { veil.classList.remove('on'); travelling = false; }, 60);
        }, 180);
        return true;
      }
      // porta/entrada de casa ou tenda com um portal por perto
      function tryDoor(ev) {
        if (!ev || (ev.type !== 'door' && ev.type !== 'enter')) return false;
        let best = null, bd = 40;
        for (const p of st.portals) { const d = Math.hypot(p.x - ev.x, p.y - ev.y); if (d < bd) { bd = d; best = p; } }
        return best ? travel(best) : false;
      }
      setInterval(() => {
        const c = C();
        if (!playing() || !c || travelling || !st.portals.length) return;
        if (armedOff) {
          const a = st.portals.find((p) => p.id === armedOff);
          if (!a || Math.hypot(a.x - c.x, a.y - c.y) > (a.r || 10) + 6) armedOff = null;
          return;
        }
        const p = portalNear(c, ['touch']);
        if (p) travel(p);
      }, 100);

      const veil = document.createElement('div');
      veil.className = 'map-veil';
      (document.querySelector('.stage') || document.body).appendChild(veil);

      // Testar no editor: ao parar, volta para o mapa que estava sendo editado
      let editMap = null;
      const bT = document.getElementById('btnModeTest'), bE = document.getElementById('btnModeEdit');
      if (bT) bT.addEventListener('click', () => { editMap = st.cur; armedOff = null; const c = C(); if (c) { const p = portalNear(c, ['touch']); if (p) armedOff = p.id; } });
      if (bE) bE.addEventListener('click', () => setTimeout(() => { if (!isPlayer && editMap && editMap !== st.cur && byId(editMap)) go(editMap); editMap = null; }, 0));

      // ---------- marcadores no editor ----------
      S.drawMapMarks = (g, project, ps) => {
        for (const p of st.portals) {
          if (Math.abs(p.x - camX) > 300 || Math.abs(p.y - camY) > 300) continue;
          const z = zAt(p) + 1.5, r = p.r || 10;
          g.beginPath();
          for (let i = 0; i <= 20; i++) {
            const a = (i / 20) * Math.PI * 2;
            const s = project(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, z);
            if (i) g.lineTo(s.x * ps, s.y * ps); else g.moveTo(s.x * ps, s.y * ps);
          }
          g.fillStyle = p.to ? 'rgba(167, 139, 250, 0.22)' : 'rgba(120, 113, 108, 0.22)';
          g.fill();
          g.strokeStyle = p.to ? '#A78BFA' : '#A8A29E';
          g.lineWidth = 2;
          g.stroke();
          const s = project(p.x, p.y, z + 6);
          const dest = p.to ? (byId(p.to.map) || {}).name : null;
          const label = (p.name || 'Portal') + (dest && p.to.map !== st.cur ? ' → ' + dest : '');
          g.font = '600 11px system-ui, sans-serif';
          g.textAlign = 'center';
          g.lineWidth = 3;
          g.strokeStyle = 'rgba(12,10,9,0.85)';
          g.strokeText(label, s.x * ps, s.y * ps);
          g.fillStyle = '#EDE9FE';
          g.fillText(label, s.x * ps, s.y * ps);
        }
      };

      // ---------- API do jogo ----------
      const api = {
        list: () => st.list.map((m) => ({ ...m })),
        get current() { return st.cur; },
        get start() { return st.start; },
        go: (id, portalName) => {
          const m = byId(id) || st.list.find((x) => x.name === id);
          if (!m) return false;
          if (m.id === st.cur) return true;
          const e = st.store.get(m.id);
          const pt = portalName && e ? (e.portals || []).find((p) => p.name === portalName || p.id === portalName) : null;
          return go(m.id, pt ? pt.id : null);
        },
        portals: () => st.portals.map((p) => ({ ...p }))
      };
      function attachApi() {
        const g = window.game;
        if (!g) return false;
        if (!g.maps) g.maps = api;
        return true;
      }
      if (!attachApi()) { const t = setInterval(() => { if (attachApi()) clearInterval(t); }, 300); }

      // ---------- interface (só no editor) ----------
      const listeners = [];
      function changed() { for (const f of listeners) { try { f(); } catch (e) { console.error(e); } } }

      S.maps = {
        st, go, create, remove, reset, meta, pack, unpack, loadMeta, tryDoor, travel, api,
        count: () => st.list.length,
        portalNear: (c) => portalNear(c, ['key', 'door']),
        goStart: () => (st.start !== st.cur ? go(st.start) : false),
        onChange: (f) => { listeners.push(f); f(); }
      };
      if (isPlayer) return;
      initMapsUi();

      function initMapsUi() {
        const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
        // botão "Mapas ▾" na barra do Mapa, depois do Gerar
        const genBtn = document.querySelector('[data-menu="genMenu"]');
        const wrap = document.createElement('div');
        wrap.className = 'menu';
        wrap.innerHTML = '<button class="btn" data-menu="mapsMenu" id="btnMaps" title="Mapas do projeto (interior de casa, caverna, outra região)"><i data-icon="globe"></i><span class="lbl">Mapa</span><i data-icon="down"></i></button><div class="menu-pop maps-pop" id="mapsMenu" hidden></div>';
        if (genBtn && genBtn.parentNode && genBtn.parentNode.parentNode) genBtn.parentNode.parentNode.insertBefore(wrap, genBtn.parentNode.nextSibling);
        if (window.studioIcon) wrap.querySelectorAll('i[data-icon]').forEach((i) => { i.outerHTML = window.studioIcon(i.dataset.icon); });
        const pop = wrap.querySelector('#mapsMenu');
        const btnLbl = wrap.querySelector('.lbl');

        function renderMenu() {
          const cur = byId(st.cur);
          if (btnLbl) btnLbl.textContent = cur ? cur.name : 'Mapa';
          const inf = S.infinite && S.infinite.on;
          pop.innerHTML = `<div class="maps-head">Mapas do projeto</div>`
            + st.list.map((m) => `<div class="maps-row${m.id === st.cur ? ' on' : ''}" data-map="${m.id}">
                <button class="menu-item" data-go="${m.id}">${esc(m.name)}${m.id === st.start ? ' <small>início</small>' : ''}</button>
                <button class="maps-act" data-ren="${m.id}" title="Renomear">✎</button>
                <button class="maps-act" data-start="${m.id}" title="O jogo começa neste mapa" ${m.id === st.start ? 'disabled' : ''}>⚑</button>
                <button class="maps-act" data-del="${m.id}" title="Excluir mapa" ${st.list.length < 2 ? 'disabled' : ''}>✕</button></div>`).join('')
            + `<div class="maps-head">Novo mapa</div>`
            + (inf ? '<div class="maps-note">Mundo infinito ainda não aceita outros mapas.</div>' : `
              <button class="menu-item" data-new="room">Interior (sala) <small>piso no escuro</small></button>
              <button class="menu-item" data-new="flat">Plano vazio</button>
              <button class="menu-item" data-new="gen">Gerado <small>ilha com relevo</small></button>`)
            + '<div class="maps-note">Ligue os mapas com portais na aba Jogo.</div>';
        }
        pop.addEventListener('click', (e) => {
          const b = e.target.closest('button');
          if (!b) return;
          if (b.dataset.go) { if (b.dataset.go !== st.cur) go(b.dataset.go); return; }
          if (b.dataset.new) {
            const def = { room: 'Interior', flat: 'Mapa plano', gen: 'Região' }[b.dataset.new];
            const name = (prompt('Nome do mapa:', `${def} ${st.list.length + 1}`) || '').trim();
            if (name) create(name, b.dataset.new);
            return;
          }
          e.stopPropagation();
          if (b.dataset.ren) {
            const m = byId(b.dataset.ren);
            const name = m && (prompt('Nome do mapa:', m.name) || '').trim();
            if (name) { m.name = name.slice(0, 40); changed(); }
          } else if (b.dataset.start) { st.start = b.dataset.start; changed(); }
          else if (b.dataset.del) {
            const m = byId(b.dataset.del);
            if (m && confirm(`Excluir o mapa "${m.name}"? Terreno e objetos dele somem.`)) remove(m.id);
          }
        });

        // ---------- portais (aba Jogo) ----------
        const gameBox = document.getElementById('gameDefBox');
        const box = document.createElement('div');
        box.id = 'mapPortalsBox';
        if (gameBox && gameBox.parentNode) gameBox.parentNode.insertBefore(box, gameBox);
        let placing = null; // id do portal a mover, ou 'new'
        const HOW = [['door', 'Porta perto / F'], ['touch', 'Encostar'], ['key', 'Tecla F']];
        function destOpts(p) {
          let h = `<option value="" ${p.to ? '' : 'selected'}>— sem destino —</option>`;
          for (const m of st.list) {
            const ports = m.id === st.cur ? st.portals : ((st.store.get(m.id) || {}).portals || []);
            h += `<optgroup label="${esc(m.name)}">`;
            h += `<option value="${m.id}|" ${p.to && p.to.map === m.id && !p.to.portal ? 'selected' : ''}>${esc(m.name)} (onde a câmera estava)</option>`;
            for (const q of ports) if (q.id !== p.id) h += `<option value="${m.id}|${q.id}" ${p.to && p.to.map === m.id && p.to.portal === q.id ? 'selected' : ''}>${esc(m.name)} · ${esc(q.name || 'Portal')}</option>`;
            h += '</optgroup>';
          }
          return h;
        }
        function renderPortals() {
          const cur = byId(st.cur);
          box.innerHTML = `<div class="sec-title gd-head">Portais · ${esc(cur ? cur.name : '')} <button class="gd-add" data-padd="1">${placing === 'new' ? 'clique no mapa…' : '+ portal'}</button></div>`
            + (st.portals.map((p) => `<div class="gd-recipe" data-pid="${p.id}">
                <div class="gd-row"><input class="mtxt gd-grow" data-pf="name" value="${esc(p.name || '')}" maxlength="40" placeholder="Nome (ex.: Porta da taverna)">
                  <button class="gd-del" data-pdel="1" title="Remover portal">✕</button></div>
                <div class="gd-row"><small>leva a</small><select class="seed-input gd-grow" data-pf="to">${destOpts(p)}</select></div>
                <div class="gd-row"><small>ativa</small><select class="seed-input gd-grow" data-pf="how">${HOW.map(([k, n]) => `<option value="${k}" ${k === (p.how || 'door') ? 'selected' : ''}>${n}</option>`).join('')}</select>
                  <button class="gd-add gd-small" data-pgo="1" title="Câmera no portal">ver</button>
                  <button class="gd-add gd-small" data-pmove="1">${placing === p.id ? 'clique…' : 'mover'}</button>
                  ${p.to ? `<button class="gd-add gd-small" data-pback="1" title="Cria no destino um portal que volta para cá">+ volta</button>` : ''}</div></div>`).join('')
              || '<div class="gd-empty">Portal = ponto que leva a outro mapa (Mapa ▾ cria interiores). Ponha perto da porta de uma casa: F na porta entra. "Encostar" serve para caverna e borda do mapa.</div>');
        }
        const pOf = (e) => { const r = e.target.closest('[data-pid]'); return r ? st.portals.find((p) => p.id === r.dataset.pid) : null; };
        box.addEventListener('click', (e) => {
          const b = e.target.closest('button');
          if (!b) return;
          const p = pOf(e);
          if (b.dataset.padd) { placing = placing === 'new' ? null : 'new'; if (placing) notify('Clique no mapa onde fica o portal.'); renderPortals(); }
          else if (b.dataset.pdel && p) { st.portals = st.portals.filter((x) => x !== p); changed(); }
          else if (b.dataset.pgo && p) { camX = p.x; camY = p.y; }
          else if (b.dataset.pmove && p) { placing = placing === p.id ? null : p.id; renderPortals(); }
          else if (b.dataset.pback && p && p.to) linkBack(p);
        });
        box.addEventListener('change', (e) => {
          const p = pOf(e), f = e.target.dataset.pf;
          if (!p || !f) return;
          if (f === 'to') { const [map, portal] = e.target.value.split('|'); p.to = map ? { map, portal: portal || null } : null; }
          else if (f === 'how') p.how = e.target.value;
          else if (f === 'name') p.name = e.target.value.slice(0, 40);
          changed();
        });
        // portal de volta no mapa de destino (sem abrir o outro mapa)
        function linkBack(p) {
          const e = p.to.map === st.cur ? { portals: st.portals } : st.store.get(p.to.map);
          if (!e) return;
          e.portals = e.portals || [];
          let q = p.to.portal ? e.portals.find((x) => x.id === p.to.portal) : null;
          if (!q) {
            const c = (e.cfg && e.cfg.cam) || { x: 0, y: 0 };
            q = { id: newPortalId(), name: 'Volta', x: c.x, y: c.y, r: 10, how: 'touch', to: null };
            e.portals.push(q);
            p.to.portal = q.id;
          }
          q.to = { map: st.cur, portal: p.id };
          notify(`"${q.name || 'Portal'}" em ${byId(p.to.map).name} volta para cá.`);
          changed();
        }
        // clique no mapa enquanto posiciona
        const cv = typeof canvas !== 'undefined' ? canvas : null;
        const onDown = (e) => {
          if (!placing || e.target !== cv || !window.__STUDIO_EDIT_MODE__ || e.button !== 0) return;
          const h = S.hoverWorld;
          if (!h) return;
          e.preventDefault(); e.stopImmediatePropagation();
          if (e.type !== 'pointerdown') return;
          if (placing === 'new') st.portals.push({ id: newPortalId(), name: 'Portal ' + (st.portals.length + 1), x: +h.wx.toFixed(1), y: +h.wy.toFixed(1), r: 10, how: 'door', to: null });
          else { const p = st.portals.find((x) => x.id === placing); if (p) { p.x = +h.wx.toFixed(1); p.y = +h.wy.toFixed(1); } }
          placing = null;
          changed();
        };
        ['pointerdown', 'mousedown'].forEach((t) => window.addEventListener(t, onDown, true));
        window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && placing) { placing = null; renderPortals(); } });

        listeners.push(renderMenu, renderPortals);
        renderMenu(); renderPortals();
      }
    })();
