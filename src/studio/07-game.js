    // =========================================================================
    // 3DISH — REGRAS DO JOGO + API `game` (roda no editor ao Testar e no jogo exportado)
    // Camada 1 (sem código, aba Jogo): itens, coleta, receitas, inventário inicial.
    // Camada 2 (código): módulos JS que recebem `game` — a mesma API que a camada 1 usa por baixo.
    //   export default function (game) {
    //     game.items.define('pocao', { name: 'Poção', color: '#A855F7' });
    //     game.crafting.recipe({ in: { erva: 2 }, out: 'pocao' });
    //     game.on('use', (id) => { if (id === 'pocao') game.player.say('Glup!'); });
    //   }
    // A API tem versão (game.version); o que existe nela continua existindo nas próximas.
    // =========================================================================
    (function initGameRules() {
      const S = window.__STUDIO__;
      if (!S || typeof document.createElement !== 'function') return;
      const API_VERSION = 1;
      const PLAYER = () => !!window.__STUDIO_BOOT__;

      // ---------- definição (salva no projeto / arquivo de jogo) ----------
      const emptyDef = () => ({ v: 1, items: [], gathers: [], recipes: [], start: [], shops: [], chests: [], texts: [], modules: [] });
      const TEXT_ON = ['any', 'read', 'door', 'enter', 'use', 'open', 'shop'];
      let def = emptyDef();
      const clone = (o) => JSON.parse(JSON.stringify(o));
      const slugId = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40);
      const EQUIP_SLOTS_VALID = ['', 'outfit', 'headgear', 'back', 'rhand', 'lhand'];
      function sanitize(d) {
        const out = emptyDef();
        if (!d || typeof d !== 'object') return out;
        const num = (v, lo, hi, dflt) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : dflt; };
        for (const it of d.items || []) {
          const id = slugId(it.id || it.name);
          if (!id || out.items.some((x) => x.id === id)) continue;
          const slot = EQUIP_SLOTS_VALID.includes(it.slot) ? it.slot : '';
          const asset = slot && it.asset ? String(it.asset).slice(0, 80) : '';
          out.items.push({ id, name: String(it.name || id).slice(0, 40), color: /^#[0-9a-f]{6}$/i.test(it.color || '') ? it.color : '#A8A29E', stack: num(it.stack, 1, 9999, 99), equip: it.equip || '', slot, asset });
        }
        for (const g of d.gathers || []) {
          if (!g.from || !g.item) continue;
          out.gathers.push({ how: g.how === 'pick' ? 'pick' : 'break', from: String(g.from), item: slugId(g.item), n: num(g.n, 1, 999, 1) });
        }
        for (const r of d.recipes || []) {
          const ins = {};
          for (const [k, v] of Object.entries(r.in || {})) { const id = slugId(k); if (id) ins[id] = num(v, 1, 999, 1); }
          if (!r.out || !Object.keys(ins).length) continue;
          out.recipes.push({ id: slugId(r.id || r.out) || 'receita', in: ins, out: slugId(r.out), n: num(r.n, 1, 999, 1), near: r.near ? String(r.near) : '' });
        }
        for (const s of d.start || []) { const id = slugId(s.item); if (id) out.start.push({ item: id, n: num(s.n, 1, 9999, 1) }); }
        const lines = (list, f) => (Array.isArray(list) ? list : []).map(f).filter(Boolean).slice(0, 40);
        for (const sh of d.shops || []) {
          if (!sh || !sh.at) continue;
          out.shops.push({
            name: String(sh.name || 'Loja').slice(0, 40), at: String(sh.at), coin: slugId(sh.coin) || 'moeda',
            sells: lines(sh.sells, (x) => (x && slugId(x.item) ? { item: slugId(x.item), price: num(x.price, 0, 99999, 1) } : null)),
            buys: lines(sh.buys, (x) => (x && slugId(x.item) ? { item: slugId(x.item), price: num(x.price, 0, 99999, 1) } : null))
          });
        }
        for (const c of d.chests || []) {
          if (!c || !c.at) continue;
          out.chests.push({ at: String(c.at), loot: lines(c.loot, (x) => (x && slugId(x.item) ? { item: slugId(x.item), n: num(x.n, 1, 9999, 1) } : null)) });
        }
        for (const t of d.texts || []) {
          if (!t || !t.at) continue;
          out.texts.push({ at: String(t.at), on: TEXT_ON.includes(t.on) ? t.on : 'any', title: String(t.title || '').slice(0, 60), text: String(t.text || '').slice(0, 4000) });
        }
        for (const m of d.modules || []) out.modules.push({ name: String(m.name || 'módulo').slice(0, 60), code: String(m.code || ''), on: m.on !== false });
        return out;
      }

      // ---------- sessão de jogo ----------
      let playing = false;
      let hooks = {};          // evento -> [fn]
      let items = new Map();   // id -> {id,name,color,stack,equip} (tabela + módulos)
      let recipes = [];        // tabela + módulos
      let gathers = [];
      let inv = new Map();     // id -> quantidade
      const errors = [];
      const saveKey = () => '3dish_save:' + (window.__STUDIO_BOOT__ && window.__STUDIO_BOOT__.name || 'jogo') + ':' + WORLD_SEED;
      const memSave = {};      // no Testar do editor o progresso não persiste
      function readSave() {
        if (!PLAYER()) return memSave;
        try { return JSON.parse(localStorage.getItem(saveKey()) || '{}'); } catch (_) { return {}; }
      }
      function writeSave(data) {
        if (!PLAYER()) { if (data !== memSave) { Object.keys(memSave).forEach((k) => delete memSave[k]); Object.assign(memSave, data); } return; } // mesmo objeto: limpar apagaria o progresso
        try { localStorage.setItem(saveKey(), JSON.stringify(data)); } catch (_) {}
      }
      let saveData = {};
      let saveTimer = 0;
      const persist = () => {
        saveData.inv = Object.fromEntries(inv);
        if (typeof equippedSlots !== 'undefined') saveData.equips = { ...equippedSlots };
        writeSave(saveData);
      };
      const persistSoon = () => { clearTimeout(saveTimer); saveTimer = setTimeout(persist, 400); };

      function emit(name, ...args) {
        const list = hooks[name];
        if (!list) return;
        for (const fn of list.slice()) {
          try { fn(...args); } catch (err) { reportError(err); }
        }
      }
      function reportError(err, where) {
        console.error(err);
        const msg = (where ? where + ': ' : '') + (err && err.message || err);
        errors.push(msg);
        if (errors.length > 20) errors.shift();
        toast('⚠️ ' + msg, 4000);
      }

      // ---------- HUD (inventário, mensagens, painel) ----------
      const stage = document.querySelector('.stage') || document.body;
      const hud = document.createElement('div');
      hud.className = 'game-hud';
      hud.hidden = true;
      hud.innerHTML = '<div class="game-bar"></div><div class="game-panel" hidden></div>';
      stage.appendChild(hud);
      // mensagens ficam fora do HUD: valem também no modo edição (avisos do editor)
      const toasts = document.createElement('div');
      toasts.className = 'game-toasts';
      stage.appendChild(toasts);
      const bar = hud.querySelector('.game-bar'), panel = hud.querySelector('.game-panel');

      // personagem jogável não fala sozinho: as falas automáticas da engine viram silêncio.
      // Só fala quando o criador pede (game.player.say / ThreeDish.speak).
      const speakRaw = typeof window.playerSay === 'function' ? window.playerSay : null;
      if (speakRaw) window.playerSay = function () {};
      S.playerSay = (msg, frames = 90) => { if (speakRaw) speakRaw(String(msg), frames); };
      const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
      const itemOf = (id) => items.get(id) || { id, name: id, color: '#A8A29E', stack: 99, equip: '' };
      function toast(msg, ms = 1800) {
        const el = document.createElement('div');
        el.className = 'game-toast';
        el.textContent = msg;
        toasts.appendChild(el);
        setTimeout(() => el.remove(), ms);
        while (toasts.children.length > 4) toasts.firstChild.remove();
      }
      function renderBar() {
        const list = [...inv.entries()].filter(([, n]) => n > 0);
        bar.innerHTML = list.map(([id, n]) => { const it = itemOf(id); return `<span class="game-chip" title="${esc(it.name)}"><i style="background:${it.color}"></i>${esc(it.name)} <b>${n}</b></span>`; }).join('')
          + `<button class="game-chip game-open" title="Inventário e receitas (I)">I · Mochila</button>`;
        if (!panel.hidden) renderPanel();
      }
      let panelUi = null; // painel aberto por módulo (game.ui.open)
      function renderPanel() {
        if (panelUi) {
          panel.innerHTML = `<div class="game-panel-head"><b>${esc(panelUi.title)}</b><button data-gp="close">✕</button></div><div class="game-panel-body">${panelUi.html}</div>`
            + (panelUi.buttons || []).map((b, i) => `<button class="game-btn" data-gp-btn="${i}">${esc(b.label)}</button>`).join('');
          return;
        }
        const invRows = [...inv.entries()].filter(([, n]) => n > 0).map(([id, n]) => {
          const it = itemOf(id);
          const isEqSlot = !!(it.slot && it.asset);
          const isWearing = isEqSlot && typeof equippedSlots !== 'undefined' && equippedSlots[it.slot] === it.asset;
          const canUse = it.equip || isEqSlot || (hooks.use && hooks.use.length);
          const btnLbl = isWearing ? 'Tirar' : ((it.equip || isEqSlot) ? 'Equipar' : 'Usar');
          return `<div class="game-row"><i style="background:${it.color}"></i><span>${esc(it.name)}${isWearing ? ' <small style="color:#86EFAC;">✓</small>' : ''}</span><b>${n}</b>${canUse ? `<button class="game-btn" data-use="${esc(id)}">${btnLbl}</button>` : ''}</div>`;
        }).join('') || '<div class="game-empty">Vazia.</div>';
        const recRows = recipes.map((r, i) => {
          const ok = canCraft(r);
          const ins = Object.entries(r.in).map(([id, n]) => `${n} ${esc(itemOf(id).name)}`).join(' + ');
          const near = r.near ? ` <small>perto de ${esc(sourceName(r.near))}</small>` : '';
          return `<div class="game-row"><span>${ins} → <b>${r.n > 1 ? r.n + ' ' : ''}${esc(itemOf(r.out).name)}</b>${near}</span><button class="game-btn" data-craft="${i}" ${ok ? '' : 'disabled'}>Fazer</button></div>`;
        }).join('') || '<div class="game-empty">Nenhuma receita.</div>';
        panel.innerHTML = `<div class="game-panel-head"><b>Mochila</b><button data-gp="close">✕</button></div>${invRows}<div class="game-panel-head"><b>Receitas</b></div>${recRows}`
          + (PLAYER() ? '<button class="game-btn game-reset" data-gp="reset">Recomeçar jogo</button>' : '');
      }
      function openPanel(on = panel.hidden) { panel.hidden = !on; if (on) renderPanel(); else panelUi = null; }
      hud.addEventListener('click', (e) => {
        const t = e.target.closest('button');
        if (!t) return;
        if (t.classList.contains('game-open')) return openPanel();
        if (t.dataset.gp === 'close') return openPanel(false);
        if (t.dataset.gp === 'reset') { if (confirm('Apagar o progresso e recomeçar?')) { writeSave({}); location.reload(); } return; }
        if (t.dataset.use) return useItem(t.dataset.use);
        if (t.dataset.craft) return craft(recipes[+t.dataset.craft]);
        if (t.dataset.gpBtn && panelUi) { const b = panelUi.buttons[+t.dataset.gpBtn]; try { b.onClick && b.onClick(); } catch (err) { reportError(err); } }
      });

      // ---------- inventário / itens / receitas ----------
      function addItem(id, n = 1, quiet = false) {
        id = slugId(id);
        n = Math.max(0, Math.round(n));
        if (!id || !n) return 0;
        const it = itemOf(id);
        const have = inv.get(id) || 0;
        const add = Math.min(n, Math.max(0, it.stack - have));
        if (!add) { if (!quiet) toast(`Mochila cheia de ${it.name}`); return 0; }
        inv.set(id, have + add);
        if (!quiet) toast(`+${add} ${it.name}`);
        renderBar(); persistSoon();
        emit('pickup', id, add);
        emit('inventory', id, have + add);
        return add;
      }
      function removeItem(id, n = 1) {
        id = slugId(id);
        const have = inv.get(id) || 0;
        if (have < n) return false;
        inv.set(id, have - n);
        if (!inv.get(id)) inv.delete(id);
        renderBar(); persistSoon();
        emit('inventory', id, have - n);
        return true;
      }
      const count = (id) => inv.get(slugId(id)) || 0;
      function nearSource(pattern, r = 48) {
        if (!pattern) return true;
        for (const p of props) {
          if (p.destroyed || !matchKey(pattern, p.modelKey)) continue;
          if (Math.hypot(p.wx - player.x, p.wy - player.y) <= r) return true;
        }
        return false;
      }
      function canCraft(r) {
        return !!r && Object.entries(r.in).every(([id, n]) => count(id) >= n) && nearSource(r.near);
      }
      function craft(r) {
        if (typeof r === 'string') r = recipes.find((x) => x.id === r || x.out === r);
        if (!r) return false;
        if (!canCraft(r)) { toast(r.near && !nearSource(r.near) ? `Precisa estar perto de ${sourceName(r.near)}` : 'Faltam ingredientes'); return false; }
        for (const [id, n] of Object.entries(r.in)) removeItem(id, n);
        addItem(r.out, r.n, true);
        toast(`Fez ${r.n > 1 ? r.n + ' ' : ''}${itemOf(r.out).name}!`);
        if (typeof playTone === 'function') playTone(660, 990, 0.12, 'triangle', 0.06);
        emit('craft', r.out, r);
        renderBar();
        return true;
      }
      function useItem(id) {
        const it = itemOf(id);
        if (!count(id)) return false;
        if (it.slot && it.asset && typeof equipSlot === 'function') {
          const wearing = typeof equippedSlots !== 'undefined' && equippedSlots[it.slot] === it.asset;
          equipSlot(it.slot, wearing ? '' : it.asset);
          toast(wearing ? `Desequipou ${it.name}` : `Equipou ${it.name}`);
          persistSoon();
        }
        if (it.equip && typeof equipTool === 'function') equipTool(it.equip);
        emit('use', id, it);
        renderBar();
        return true;
      }

      // ---------- objetos do mundo: nomes e padrões ("flora_carvalho_*", "*") ----------
      const BUILTIN_NAMES = {
        pine_tree: 'Pinheiro', sakura_oak: 'Cerejeira', boulder_large: 'Pedregulho', ruin_pillar: 'Pilar de ruína', stone_lantern: 'Lanterna de pedra',
        bush_berry: 'Arbusto de frutinhas', sunflower: 'Girassol', pumpkin_patch: 'Abóbora', wood_log: 'Tora solta', stone_chunk: 'Pedra solta',
        campfire: 'Fogueira', cozy_cabin: 'Cabana'
      };
      function matchKey(pattern, key) {
        if (!pattern || !key) return false;
        if (pattern === '*') return true;
        return pattern.endsWith('*') ? key.startsWith(pattern.slice(0, -1)) : key === pattern;
      }
      function sourceName(pattern) {
        if (BUILTIN_NAMES[pattern]) return BUILTIN_NAMES[pattern];
        if (pattern === 'flora_*') return 'Qualquer árvore/arbusto';
        const fl = /^flora_(.+)_\*$/.exec(pattern);
        if (fl && S.flora) { const sp = (S.flora.save().species || []).find((s) => s.id === fl[1]); if (sp) return sp.name; }
        const gr = /^grp_(.+)_\*$/.exec(pattern);
        if (gr && S.groups && S.groups.list) { const g = S.groups.list.find((x) => x.id === gr[1]); if (g) return g.name; }
        const a = window.StudioModeler && window.StudioModeler.exportAssets().find((x) => x.key === pattern);
        return a ? a.name : pattern;
      }
      // fontes que fazem sentido na tabela de coleta (quebrar: destrutíveis; pegar: soltos e pegáveis)
      function sources(how) {
        const out = [];
        const add = (key, name) => { if (!out.some((o) => o.key === key)) out.push({ key, name }); };
        if (how === 'shop' || how === 'open' || how === 'text') {
          const IM = window.INTERACT_META || {};
          const has = (key) => (IM[key] || []).some((p) => how === 'text' || p.type === how);
          add('*', how === 'shop' ? 'Qualquer banca/balcão' : (how === 'open' ? 'Qualquer baú/armário' : 'Qualquer objeto'));
          if (S.groups && S.groups.list) for (const g of S.groups.list) if (has(`grp_${g.id}_0`)) add(`grp_${g.id}_*`, g.name);
          if (window.StudioModeler) for (const a of window.StudioModeler.exportAssets()) if (has(a.key)) add(a.key, a.name);
          return out;
        }
        if (how === 'pick') { add('wood_log', BUILTIN_NAMES.wood_log); add('stone_chunk', BUILTIN_NAMES.stone_chunk); }
        if (how === 'break') {
          add('flora_*', 'Qualquer árvore/arbusto');
          if (S.flora) for (const sp of S.flora.save().species || []) add(`flora_${sp.id}_*`, sp.name);
          if (typeof DESTRUCTIBLE_META !== 'undefined') for (const k of Object.keys(DESTRUCTIBLE_META)) if (!k.startsWith('flora_') && !k.startsWith('grp_') && !k.startsWith('custom_')) add(k, BUILTIN_NAMES[k] || k);
        }
        if (S.groups && S.groups.list) for (const g of S.groups.list) add(`grp_${g.id}_*`, g.name);
        if (window.StudioModeler) for (const a of window.StudioModeler.exportAssets()) {
          const kind = a.kind || a.category;
          if ((how === 'break' && kind === 'destructible') || (how === 'pick' && kind === 'pickable')) add(a.key, a.name);
        }
        return out;
      }

      // ---------- ganchos no motor: quebrar (F/R) e pegar (G) ----------
      function hookEngine() {
        if (hookEngine.done || typeof window.triggerAction !== 'function' || typeof window.pickOrDropItem !== 'function') return;
        hookEngine.done = true;
        const origAction = window.triggerAction;
        window.triggerAction = function () {
          const before = playing ? props.filter((p) => !p.destroyed && p.destr && !p.destr.chopped && Math.hypot(p.wx - player.x, p.wy - player.y) < 90) : [];
          const r = origAction.apply(this, arguments);
          for (const p of before) {
            if (!(p.destroyed || (p.destr && p.destr.chopped))) continue;
            const info = { key: p.modelKey, x: p.wx, y: p.wy, prop: p };
            for (const g of gathers) if (g.how === 'break' && matchKey(g.from, p.modelKey)) addItem(g.item, g.n);
            emit('break', info);
          }
          return r;
        };
        const origPick = window.pickOrDropItem;
        window.pickOrDropItem = function () {
          const prev = typeof carriedDrop !== 'undefined' ? carriedDrop : null;
          const r = origPick.apply(this, arguments);
          const now = typeof carriedDrop !== 'undefined' ? carriedDrop : null;
          if (playing && now && now !== prev) {
            const rule = gathers.find((g) => g.how === 'pick' && matchKey(g.from, now.modelKey));
            emit('pick', { key: now.modelKey });
            if (rule && addItem(rule.item, rule.n)) {
              const i = debrisDrops.indexOf(now);
              if (i >= 0) debrisDrops.splice(i, 1);
              carriedDrop = null; // vai para a mochila em vez de ficar na mão
            }
          }
          return r;
        };
      }

      // ---------- API pública ----------
      const api = {
        version: API_VERSION,
        on(name, fn) { if (typeof fn !== 'function') return () => {}; (hooks[name] = hooks[name] || []).push(fn); return () => api.off(name, fn); },
        off(name, fn) { const l = hooks[name]; if (l) { const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); } },
        emit: (name, ...args) => emit(name, ...args),
        get playing() { return playing; },
        player: {
          get x() { return player.x; }, get y() { return player.y; }, get z() { return player.z; },
          get angle() { return player.selfAngle; },
          get tool() { return typeof equippedTool !== 'undefined' ? equippedTool : 'none'; },
          get equips() { return typeof equippedSlots !== 'undefined' ? { ...equippedSlots } : {}; },
          say: (msg, frames = 90) => S.playerSay(msg, frames),
          teleport: (x, y) => { if (typeof teleportToWorld === 'function') teleportToWorld(x, y); },
          equip: (tool) => { if (typeof equipTool === 'function') equipTool(tool); },
          equipSlot: (slot, assetKey = '') => (typeof equipSlot === 'function' ? equipSlot(slot, assetKey) : false),
          unequipSlot: (slot) => (typeof equipSlot === 'function' ? equipSlot(slot, '') : false)
        },
        world: {
          ground: (x, y) => { const c = getCellAt(x, y); return c ? c.h : 0; },
          material: (x, y) => { const c = getCellAt(x, y); return c ? c.mat : null; },
          propsNear: (x, y, r = 40, pattern = '*') => props.filter((p) => !p.destroyed && matchKey(pattern, p.modelKey) && Math.hypot(p.wx - x, p.wy - y) <= r)
            .map((p) => ({ key: p.modelKey, x: p.wx, y: p.wy, z: p.wz, prop: p })),
          spawn: (key, x, y, opts = {}) => {
            const before = props.length;
            addProp(key, x, y, { allowOnPath: true, angle: opts.angle, scale: opts.scale });
            return props.length > before ? props[props.length - 1] : null;
          },
          remove: (p) => { const prop = p && p.prop ? p.prop : p; if (prop && S.removePropObj) S.removePropObj(prop); },
          near: (pattern, r = 48) => nearSource(pattern, r)
        },
        items: {
          define(id, o = {}) {
            const it = sanitize({ items: [{ id, ...o }] }).items[0];
            if (it) { items.set(it.id, it); renderBar(); }
            return it ? it.id : null;
          },
          get: (id) => (items.has(slugId(id)) ? { ...items.get(slugId(id)) } : null),
          list: () => [...items.values()].map((it) => ({ ...it }))
        },
        inventory: {
          add: (id, n = 1) => addItem(id, n),
          remove: (id, n = 1) => removeItem(id, n),
          count, has: (id, n = 1) => count(id) >= n,
          list: () => [...inv.entries()].map(([id, n]) => ({ id, n }))
        },
        crafting: {
          recipe(r) { const x = sanitize({ recipes: [r] }).recipes[0]; if (x) { recipes.push(x); renderBar(); } return x ? x.id : null; },
          list: () => recipes.map((r) => clone(r)),
          can: (id) => canCraft(recipes.find((x) => x.id === id || x.out === id)),
          craft: (id) => craft(id)
        },
        gather(rule) { const g = sanitize({ gathers: [rule] }).gathers[0]; if (g) gathers.push(g); return !!g; },
        ui: {
          toast: (msg, ms) => toast(msg, ms),
          open(title, html, buttons = []) { panelUi = { title: String(title), html: typeof html === 'string' ? html : (html || []).map((l) => `<p>${esc(l)}</p>`).join(''), buttons }; panel.hidden = false; renderPanel(); },
          close: () => openPanel(false),
          escape: esc
        },
        fx: {
          particles: (x, y, z, n = 8, colors = ['#FDE68A', '#FFFFFF'], speed = 30) => { if (typeof spawnParticles === 'function') spawnParticles(x, y, z, n, colors, speed); },
          sound: (f1 = 440, f2 = 880, dur = 0.1) => { if (typeof playTone === 'function') playTone(f1, f2, dur, 'triangle', 0.06); }
        },
        save: {
          get: (k) => (saveData.vars || {})[k],
          set: (k, v) => { saveData.vars = saveData.vars || {}; saveData.vars[k] = v; persistSoon(); },
          clear: () => { saveData = {}; writeSave({}); }
        },
        key: (code) => typeof keys !== 'undefined' && !!keys[code],
        get errors() { return errors.slice(); }
      };
      window.game = api;

      // ---------- módulos JS ----------
      function runModule(m) {
        let code = String(m.code || '');
        const hasExport = /export\s+default\s+/.test(code);
        if (hasExport) code = code.replace(/export\s+default\s+/, 'return ');
        try {
          const fn = new Function('game', 'ThreeDish', code);
          const ret = fn(api, window.ThreeDish);
          if (typeof ret === 'function') ret(api);
          return true;
        } catch (err) { reportError(err, m.name); return false; }
      }

      // ---------- lojas, baús e textos (tabelas da aba Jogo) ----------
      // regra mais específica vence: chave exata > grupo/prefixo* > '*'
      function bestRule(list, key, ok = () => true) {
        let best = null, rank = -1;
        for (const r of list) {
          if (!ok(r) || !matchKey(r.at, key)) continue;
          const k = r.at === '*' ? 0 : (r.at.endsWith('*') ? 1 : 2);
          if (k > rank) { rank = k; best = r; }
        }
        return best;
      }
      function openShop(sh) {
        const coin = itemOf(sh.coin);
        const html = `<p>Você tem <b>${count(sh.coin)}</b> ${esc(coin.name)}.</p>`
          + (sh.sells.length || sh.buys.length ? '' : '<p>Nada à venda.</p>');
        const buttons = [];
        for (const x of sh.sells) {
          const it = itemOf(x.item);
          buttons.push({ label: `Comprar ${it.name} · ${x.price} ${coin.name}`, onClick: () => {
            if (count(sh.coin) < x.price) toast(`Falta ${coin.name}`);
            else if (addItem(x.item, 1, true)) { removeItem(sh.coin, x.price); toast(`Comprou ${it.name}`); emit('buy', x.item, x.price, sh.name); }
            openShop(sh);
          } });
        }
        for (const x of sh.buys) {
          const it = itemOf(x.item);
          buttons.push({ label: `Vender ${it.name} · ${x.price} ${coin.name}`, onClick: () => {
            if (!count(x.item)) toast(`Você não tem ${it.name}`);
            else { removeItem(x.item, 1); addItem(sh.coin, x.price, true); toast(`Vendeu ${it.name}`); emit('sell', x.item, x.price, sh.name); }
            openShop(sh);
          } });
        }
        api.ui.open(sh.name, html, buttons);
      }
      function openChest(ch, e) {
        const id = `${e.key}@${Math.round(e.x)},${Math.round(e.y)}`;
        saveData.looted = saveData.looted || {};
        if (saveData.looted[id] || !ch.loot.length) { toast('Vazio.'); return; }
        const got = [];
        for (const l of ch.loot) { const n = addItem(l.item, l.n, true); if (n) got.push(`${n} ${itemOf(l.item).name}`); }
        saveData.looted[id] = 1;
        persistSoon();
        toast(got.length ? 'Achou: ' + got.join(', ') : 'Mochila cheia.');
        emit('loot', e.key, ch.loot.map((l) => ({ ...l })));
      }
      function tableInteract(e) {
        if (!e || e.handled) return;
        if (e.type === 'shop') { const sh = bestRule(def.shops, e.key); if (sh) { e.preventDefault(); openShop(sh); return; } }
        if (e.type === 'open') { const ch = bestRule(def.chests, e.key); if (ch) { e.preventDefault(); openChest(ch, e); return; } }
        const tx = bestRule(def.texts, e.key, (t) => t.on === 'any' || t.on === e.type);
        if (tx) { e.preventDefault(); api.ui.open(tx.title || sourceName(e.key), tx.text.split(String.fromCharCode(10))); }
      }

      // ---------- início / fim de uma partida ----------
      function start() {
        if (playing) return;
        hookEngine();
        playing = true;
        hooks = {};
        items = new Map(def.items.map((it) => [it.id, { ...it }]));
        recipes = def.recipes.map(clone);
        gathers = def.gathers.map(clone);
        saveData = readSave();
        if (!PLAYER()) Object.keys(memSave).forEach((k) => delete memSave[k]); // editor: cada Testar começa do zero
        inv = new Map();
        if (typeof clearEquippedSlots === 'function') clearEquippedSlots();
        if (saveData.equips && typeof equipSlot === 'function') {
          for (const [sl, ak] of Object.entries(saveData.equips)) if (ak) equipSlot(sl, ak);
        }
        if (saveData.inv) for (const [id, n] of Object.entries(saveData.inv)) inv.set(id, n);
        else for (const s of def.start) inv.set(s.item, (inv.get(s.item) || 0) + s.n);
        for (const m of def.modules) if (m.on) runModule(m);
        (hooks.interact = hooks.interact || []).push(tableInteract);
        const anything = items.size || recipes.length || gathers.length || inv.size || def.modules.some((m) => m.on) || def.shops.length || def.chests.length;
        hud.hidden = !anything;
        panel.hidden = true; panelUi = null;
        renderBar();
        emit('start');
      }
      function stop() {
        if (!playing) return;
        emit('stop');
        if (PLAYER()) persist();
        if (typeof clearEquippedSlots === 'function') clearEquippedSlots();
        playing = false;
        hooks = {};
        hud.hidden = true;
      }
      document.getElementById('btnModeTest')?.addEventListener('click', () => { stop(); start(); });
      document.getElementById('btnModeEdit')?.addEventListener('click', stop);
      window.addEventListener('beforeunload', () => { if (playing && PLAYER()) persist(); });
      window.addEventListener('keydown', (e) => {
        if (!playing || window.__STUDIO_EDIT_MODE__) return;
        const tag = (e.target && e.target.tagName) || '';
        if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
        if (e.code === 'KeyI' && !e.ctrlKey && !e.metaKey) { if (hud.hidden) hud.hidden = false; openPanel(); }
        else if (e.code === 'Escape' && !panel.hidden) openPanel(false);
        emit('key', e.code, e);
      });
      let last = performance.now();
      (function loop(now) {
        const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
        last = now;
        if (playing && !window.__STUDIO_EDIT_MODE__ && hooks.tick) emit('tick', dt);
        // "perto de" muda andando: só liga/desliga os botões (redesenhar tiraria o botão debaixo do clique)
        if (playing && !panel.hidden && !panelUi && (loop.n = (loop.n || 0) + 1) % 20 === 0) {
          panel.querySelectorAll('[data-craft]').forEach((b) => { b.disabled = !canCraft(recipes[+b.dataset.craft]); });
        }
        requestAnimationFrame(loop);
      })(performance.now());

      S.gameDef = {
        get: () => clone(def),
        set(d) { def = sanitize(d); if (S.gameTab) S.gameTab.render(); },
        save: () => clone(def),
        put(d) { def = sanitize(d); }, // edição da aba Jogo (sem redesenhar o formulário)
        load(d) { def = sanitize(d); if (S.gameTab) S.gameTab.render(); },
        reset() { def = emptyDef(); if (S.gameTab) S.gameTab.render(); },
        sanitize, slugId, sources, sourceName, matchKey, API_VERSION
      };
      S.gameApi = { start, stop, api, get playing() { return playing; } };
      S.notify = (msg, ms = 2600) => toast(String(msg), ms);
    })();
