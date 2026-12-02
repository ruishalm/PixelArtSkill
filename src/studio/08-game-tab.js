    // =========================================================================
    // 3DISH STUDIO — ABA JOGO: regras sem código (itens, coleta, receitas, mochila inicial) + módulos JS
    // Tudo vai no arquivo de jogo (project.gameDef) e roda igual no Testar e no jogo exportado (07-game.js).
    // =========================================================================
    (function initGameTab() {
      const S = window.__STUDIO__;
      const box = document.getElementById('gameDefBox');
      if (!S || !S.gameDef || !box || window.__STUDIO_BOOT__) return;
      const G = S.gameDef;
      const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
      const TEXT_ON = [['any', 'qualquer ação'], ['read', 'Ler'], ['door', 'Porta'], ['enter', 'Entrar'], ['use', 'Usar / orar'], ['open', 'Abrir'], ['shop', 'Comprar']];
      const EQUIP = [['', '—'], ['tool_axe', 'Machado'], ['tool_pickaxe', 'Picareta'], ['tool_hoe', 'Enxada']];
      const SLOTS = [['', '— não veste'], ['outfit', '👕 Armadura/Roupa'], ['headgear', '🪖 Cabeça/Elmo'], ['back', '🧥 Costas/Capa'], ['rhand', '🗡️ Mão Dir'], ['lhand', '🛡️ Mão Esq']];
      const COLORS = ['#8B5A2B', '#9CA3AF', '#D97706', '#16A34A', '#2563EB', '#DC2626', '#A855F7', '#F59E0B'];
      let d = G.get();
      let openModule = -1;

      const EXAMPLE = {
        items: [
          { id: 'madeira', name: 'Madeira', color: '#8B5A2B', stack: 99 },
          { id: 'pedra', name: 'Pedra', color: '#9CA3AF', stack: 99 },
          { id: 'machado', name: 'Machado', color: '#D97706', stack: 1, equip: 'tool_axe' }
        ],
        gathers: [
          { how: 'pick', from: 'wood_log', item: 'madeira', n: 2 },
          { how: 'pick', from: 'stone_chunk', item: 'pedra', n: 1 }
        ],
        recipes: [{ id: 'machado', in: { madeira: 3, pedra: 2 }, out: 'machado', n: 1, near: '' }],
        start: [],
        modules: [{ name: 'Boas-vindas e machado', on: true, code:
`// Módulo de exemplo: recebe a API do jogo (game). Roda ao Testar e no jogo exportado.
export default function (game) {
  game.on('start', () => {
    game.ui.toast('F quebra • G pega • I abre a mochila', 4000);
  });
  game.on('craft', (id) => {
    if (id === 'machado') {
      game.player.equip('tool_axe');
      game.player.say('Machado pronto!');
    }
  });
}
` }]
      };

      const commit = () => { G.put(d); d = G.get(); };
      const itemOpts = (sel) => d.items.map((it) => `<option value="${esc(it.id)}" ${it.id === sel ? 'selected' : ''}>${esc(it.name)}</option>`).join('')
        || '<option value="">(crie um item)</option>';
      const srcOpts = (how, sel, blank) => {
        const list = G.sources(how);
        if (sel && !list.some((s) => s.key === sel)) list.unshift({ key: sel, name: G.sourceName(sel) });
        return (blank ? `<option value="">${blank}</option>` : '') + list.map((s) => `<option value="${esc(s.key)}" ${s.key === sel ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
      };
      const nearOpts = (sel) => {
        const keys = [['', 'qualquer lugar'], ['campfire', 'Fogueira'], ['cozy_cabin', 'Cabana']];
        if (window.StudioModeler) for (const a of window.StudioModeler.exportAssets()) keys.push([a.key, a.name]);
        if (sel && !keys.some(([k]) => k === sel)) keys.push([sel, G.sourceName(sel)]);
        return keys.map(([k, n]) => `<option value="${esc(k)}" ${k === sel ? 'selected' : ''}>${esc(n)}</option>`).join('');
      };

      const assetOpts = (sel) => {
        const list = window.StudioModeler ? window.StudioModeler.exportAssets().filter((a) => (a.kind || a.category) !== 'avatar') : [];
        const opts = [['', '(escolha o asset)']].concat(list.map((a) => [a.key, a.name]));
        if (sel && !opts.some(([k]) => k === sel)) opts.push([sel, G.sourceName(sel)]);
        return opts.map(([k, n]) => `<option value="${esc(k)}" ${k === sel ? 'selected' : ''}>${esc(n)}</option>`).join('');
      };

      function render() {
        d = G.get();
        const errs = S.gameApi && S.gameApi.api.errors.length ? S.gameApi.api.errors.slice(-3) : [];
        box.innerHTML = `
          <div class="gd-intro">Regras do jogo. Valem no <b>Testar</b> e no jogo exportado. No jogo: <b>F</b> quebra ou interage (sentar, porta, loja…), <b>G</b> pega, <b>I</b> abre a mochila.</div>
          <div class="sec-title gd-head">Itens <button class="gd-add" data-add="item">+ item</button></div>
          ${d.items.map((it, i) => `<div class="gd-recipe" data-i="${i}"><div class="gd-row">
              <input type="color" data-f="item.color" value="${esc(it.color)}" title="Cor do item">
              <input class="mtxt gd-grow" data-f="item.name" value="${esc(it.name)}" maxlength="40" title="Nome">
              <input class="seed-input gd-num" type="number" min="1" data-f="item.stack" value="${it.stack}" title="Máximo na mochila">
              <select class="seed-input gd-eq" data-f="item.equip" title="Usar = equipar ferramenta">${EQUIP.map(([k, n]) => `<option value="${k}" ${k === it.equip ? 'selected' : ''}>${n}</option>`).join('')}</select>
              <button class="gd-del" data-del="item" title="Remover">✕</button></div>
              <div class="gd-row"><small>vestir</small>
              <select class="seed-input gd-sel" data-f="item.slot" title="Slot no personagem">${SLOTS.map(([k, n]) => `<option value="${k}" ${k === (it.slot || '') ? 'selected' : ''}>${n}</option>`).join('')}</select>
              <select class="seed-input gd-grow" data-f="item.asset" title="Asset da Biblioteca que aparece no boneco" ${it.slot ? '' : 'hidden'}>${assetOpts(it.asset || '')}</select></div></div>`).join('') || '<div class="gd-empty">Nenhum item.</div>'}
          <div class="sec-title gd-head">Coleta <button class="gd-add" data-add="gather" ${d.items.length ? '' : 'disabled'}>+ regra</button></div>
          ${d.gathers.map((g, i) => `<div class="gd-recipe" data-i="${i}"><div class="gd-row">
              <select class="seed-input gd-sel" data-f="gather.how"><option value="break" ${g.how === 'break' ? 'selected' : ''}>Quebrar (F)</option><option value="pick" ${g.how === 'pick' ? 'selected' : ''}>Pegar (G)</option></select>
              <select class="seed-input gd-grow" data-f="gather.from">${srcOpts(g.how, g.from)}</select></div>
              <div class="gd-row"><span class="gd-arrow">dá</span>
              <input class="seed-input gd-num" type="number" min="1" data-f="gather.n" value="${g.n}">
              <select class="seed-input gd-grow" data-f="gather.item">${itemOpts(g.item)}</select>
              <button class="gd-del" data-del="gather">✕</button></div></div>`).join('') || '<div class="gd-empty">Quebrar ou pegar um objeto dá itens.</div>'}
          <div class="sec-title gd-head">Receitas <button class="gd-add" data-add="recipe" ${d.items.length ? '' : 'disabled'}>+ receita</button></div>
          ${d.recipes.map((r, i) => `<div class="gd-recipe" data-i="${i}">
              ${Object.entries(r.in).map(([id, n]) => `<div class="gd-row"><input class="seed-input gd-num" type="number" min="1" data-f="in.n" data-k="${esc(id)}" value="${n}">
                <select class="seed-input gd-grow" data-f="in.item" data-k="${esc(id)}">${itemOpts(id)}</select>
                <button class="gd-del" data-del="in" data-k="${esc(id)}" title="Tirar ingrediente">✕</button></div>`).join('')}
              <button class="gd-add gd-small" data-add="in">+ ingrediente</button>
              <div class="gd-row"><span class="gd-arrow">=</span><input class="seed-input gd-num" type="number" min="1" data-f="recipe.n" value="${r.n}">
                <select class="seed-input gd-grow" data-f="recipe.out">${itemOpts(r.out)}</select></div>
              <div class="gd-row"><small>perto de</small><select class="seed-input gd-grow" data-f="recipe.near">${nearOpts(r.near)}</select>
                <button class="gd-del" data-del="recipe" title="Remover receita">✕</button></div></div>`).join('') || '<div class="gd-empty">Ingredientes → item, opcionalmente perto de um objeto.</div>'}
          <div class="sec-title gd-head">Mochila inicial <button class="gd-add" data-add="start" ${d.items.length ? '' : 'disabled'}>+ item</button></div>
          ${d.start.map((s, i) => `<div class="gd-row" data-i="${i}"><input class="seed-input gd-num" type="number" min="1" data-f="start.n" value="${s.n}">
              <select class="seed-input gd-grow" data-f="start.item">${itemOpts(s.item)}</select><button class="gd-del" data-del="start">✕</button></div>`).join('') || '<div class="gd-empty">Começa vazia.</div>'}
          <div class="sec-title gd-head">Lojas <button class="gd-add" data-add="shop" ${d.items.length ? '' : 'disabled'}>+ loja</button></div>
          ${d.shops.map((sh, i) => `<div class="gd-recipe" data-i="${i}">
              <div class="gd-row"><input class="mtxt gd-grow" data-f="shop.name" value="${esc(sh.name)}" maxlength="40" title="Nome da loja">
                <button class="gd-del" data-del="shop" title="Remover loja">✕</button></div>
              <div class="gd-row"><small>em</small><select class="seed-input gd-grow" data-f="shop.at">${srcOpts('shop', sh.at)}</select></div>
              <div class="gd-row"><small>moeda</small><select class="seed-input gd-grow" data-f="shop.coin">${itemOpts(sh.coin)}</select></div>
              ${sh.sells.map((x, j) => `<div class="gd-row"><small>vende</small><select class="seed-input gd-grow" data-f="sell.item" data-j="${j}">${itemOpts(x.item)}</select>
                <input class="seed-input gd-num" type="number" min="0" data-f="sell.price" data-j="${j}" value="${x.price}" title="Preço"><button class="gd-del" data-del="sell" data-j="${j}">✕</button></div>`).join('')}
              ${sh.buys.map((x, j) => `<div class="gd-row"><small>compra</small><select class="seed-input gd-grow" data-f="buy.item" data-j="${j}">${itemOpts(x.item)}</select>
                <input class="seed-input gd-num" type="number" min="0" data-f="buy.price" data-j="${j}" value="${x.price}" title="Paga"><button class="gd-del" data-del="buy" data-j="${j}">✕</button></div>`).join('')}
              <div class="gd-row"><button class="gd-add gd-small" data-add="sell">+ vende</button><button class="gd-add gd-small" data-add="buy">+ compra</button></div></div>`).join('') || '<div class="gd-empty">F numa banca ou balcão abre a loja: compra e venda por uma moeda (um item).</div>'}
          <div class="sec-title gd-head">Baús <button class="gd-add" data-add="chest" ${d.items.length ? '' : 'disabled'}>+ baú</button></div>
          ${d.chests.map((c, i) => `<div class="gd-recipe" data-i="${i}">
              <div class="gd-row"><small>em</small><select class="seed-input gd-grow" data-f="chest.at">${srcOpts('open', c.at)}</select><button class="gd-del" data-del="chest" title="Remover">✕</button></div>
              ${c.loot.map((l, j) => `<div class="gd-row"><span class="gd-arrow">dá</span><input class="seed-input gd-num" type="number" min="1" data-f="loot.n" data-j="${j}" value="${l.n}">
                <select class="seed-input gd-grow" data-f="loot.item" data-j="${j}">${itemOpts(l.item)}</select><button class="gd-del" data-del="loot" data-j="${j}">✕</button></div>`).join('')}
              <button class="gd-add gd-small" data-add="loot">+ item</button></div>`).join('') || '<div class="gd-empty">F num baú, armário ou caixote dá itens (uma vez por objeto no mapa).</div>'}
          <div class="sec-title gd-head">Textos <button class="gd-add" data-add="text">+ texto</button></div>
          ${d.texts.map((t, i) => `<div class="gd-recipe" data-i="${i}">
              <div class="gd-row"><small>em</small><select class="seed-input gd-grow" data-f="text.at">${srcOpts('text', t.at)}</select><button class="gd-del" data-del="text" title="Remover">✕</button></div>
              <div class="gd-row"><small>quando</small><select class="seed-input gd-grow" data-f="text.on">${TEXT_ON.map(([k, n]) => `<option value="${k}" ${k === t.on ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
              <input class="mtxt" data-f="text.title" value="${esc(t.title)}" maxlength="60" placeholder="Título">
              <textarea class="mtxt gd-text" data-f="text.text" rows="3" placeholder="Texto (uma linha por parágrafo)">${esc(t.text)}</textarea></div>`).join('') || '<div class="gd-empty">Livro da estante, placa, porta, tenda: F mostra um texto.</div>'}
          <div class="sec-title gd-head">Módulos JS <span><button class="gd-add" data-add="module">+ novo</button><button class="gd-add" data-act="loadjs" title="Carregar arquivo .js">.js</button></span></div>
          ${d.modules.map((m, i) => `<div class="gd-mod" data-i="${i}"><div class="gd-row">
              <input type="checkbox" data-f="module.on" ${m.on ? 'checked' : ''} title="Ligado">
              <input class="mtxt gd-grow" data-f="module.name" value="${esc(m.name)}" maxlength="60">
              <button class="gd-add" data-act="edit">${openModule === i ? 'fechar' : 'editar'}</button>
              <button class="gd-del" data-del="module">✕</button></div>
              ${openModule === i ? `<textarea class="mtxt gd-code" data-f="module.code" spellcheck="false" rows="14">${esc(m.code)}</textarea>` : ''}</div>`).join('') || '<div class="gd-empty">Código seu, com a API <code>game</code>.</div>'}
          ${errs.length ? `<div class="gd-errors">${errs.map(esc).join('<br>')}</div>` : ''}
          <div class="gd-row gd-foot"><button class="btn" data-act="example">Exemplo: coleta + machado</button><button class="btn" data-act="apihelp">API</button></div>
          <input type="file" accept=".js,.txt" hidden data-f="file">`;
      }

      function pick(e) {
        const row = e.target.closest('[data-i]');
        return row ? +row.dataset.i : -1;
      }
      box.addEventListener('change', (e) => {
        const f = e.target.dataset.f;
        if (!f) return;
        const i = pick(e), v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
        const [kind, field] = f.split('.');
        if (f === 'file') {
          const file = e.target.files[0];
          e.target.value = '';
          if (!file) return;
          file.text().then((code) => { d.modules.push({ name: file.name.replace(/\.(js|txt)$/i, ''), code, on: true }); openModule = d.modules.length - 1; commit(); render(); });
          return;
        }
        if (kind === 'item') d.items[i][field] = field === 'stack' ? +v : v;
        else if (kind === 'gather') { d.gathers[i][field] = field === 'n' ? +v : v; if (field === 'how') d.gathers[i].from = (G.sources(v)[0] || {}).key || ''; }
        else if (kind === 'recipe') d.recipes[i][field] = field === 'n' ? +v : v;
        else if (kind === 'in') {
          const r = d.recipes[i], k = e.target.dataset.k;
          if (field === 'n') r.in[k] = +v;
          else if (v && v !== k) { const n = r.in[k]; delete r.in[k]; r.in[v] = (r.in[v] || 0) + n; }
        } else if (kind === 'start') d.start[i][field] = field === 'n' ? +v : v;
        else if (kind === 'module') d.modules[i][field] = v;
        else if (kind === 'shop') d.shops[i][field] = v;
        else if (kind === 'sell' || kind === 'buy') { const j = +e.target.dataset.j; d.shops[i][kind === 'sell' ? 'sells' : 'buys'][j][field] = field === 'price' ? +v : v; }
        else if (kind === 'chest') d.chests[i][field] = v;
        else if (kind === 'loot') { const j = +e.target.dataset.j; d.chests[i].loot[j][field] = field === 'n' ? +v : v; }
        else if (kind === 'text') d.texts[i][field] = v;
        commit();
        if (f === 'gather.how' || f === 'in.item' || f === 'item.name' || f === 'item.slot') render();
      });
      // código do módulo: salva enquanto digita (sem redesenhar)
      box.addEventListener('input', (e) => {
        const f = e.target.dataset.f;
        if (f === 'module.code') d.modules[pick(e)].code = e.target.value;
        else if (f === 'text.text' || f === 'text.title') d.texts[pick(e)][f.slice(5)] = e.target.value;
        else return;
        commit();
      });
      box.addEventListener('keydown', (e) => {
        if (e.target.dataset.f === 'module.code' && e.key === 'Tab') {
          e.preventDefault();
          const t = e.target, a = t.selectionStart;
          t.value = t.value.slice(0, a) + '  ' + t.value.slice(t.selectionEnd);
          t.selectionStart = t.selectionEnd = a + 2;
          t.dispatchEvent(new Event('input', { bubbles: true }));
        }
        e.stopPropagation(); // atalhos do editor (1–9, Ctrl+Z…) não disparam enquanto digita aqui
      });
      box.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        const i = pick(e);
        const first = d.items[0] ? d.items[0].id : '';
        if (b.dataset.add === 'item') {
          let n = d.items.length + 1, id;
          do { id = 'item_' + n++; } while (d.items.some((x) => x.id === id));
          d.items.push({ id, name: 'Item ' + (n - 1), color: COLORS[d.items.length % COLORS.length], stack: 99, equip: '' });
        } else if (b.dataset.add === 'gather') d.gathers.push({ how: 'break', from: (G.sources('break')[0] || {}).key || 'flora_*', item: first, n: 1 });
        else if (b.dataset.add === 'recipe') d.recipes.push({ id: 'receita_' + (d.recipes.length + 1), in: { [first]: 1 }, out: d.items[1] ? d.items[1].id : first, n: 1, near: '' });
        else if (b.dataset.add === 'in') {
          const r = d.recipes[i];
          const free = d.items.find((it) => !(it.id in r.in));
          if (free) r.in[free.id] = 1;
        } else if (b.dataset.add === 'start') d.start.push({ item: first, n: 1 });
        else if (b.dataset.add === 'shop') {
          const coin = (d.items.find((it) => /moeda|ouro|coin/.test(it.id)) || d.items[0]).id;
          d.shops.push({ name: 'Loja ' + (d.shops.length + 1), at: (G.sources('shop')[1] || G.sources('shop')[0]).key, coin, sells: [], buys: [] });
        } else if (b.dataset.add === 'sell' || b.dataset.add === 'buy') d.shops[i][b.dataset.add === 'sell' ? 'sells' : 'buys'].push({ item: first, price: 1 });
        else if (b.dataset.add === 'chest') d.chests.push({ at: (G.sources('open')[1] || G.sources('open')[0]).key, loot: [{ item: first, n: 1 }] });
        else if (b.dataset.add === 'loot') d.chests[i].loot.push({ item: first, n: 1 });
        else if (b.dataset.add === 'text') d.texts.push({ at: (G.sources('text')[1] || G.sources('text')[0]).key, on: 'any', title: '', text: '' });
        else if (b.dataset.add === 'module') {
          d.modules.push({ name: 'Módulo ' + (d.modules.length + 1), on: true, code: 'export default function (game) {\n  game.on(\'start\', () => {\n    game.ui.toast(\'Olá!\');\n  });\n}\n' });
          openModule = d.modules.length - 1;
        } else if (b.dataset.del) {
          const kind = b.dataset.del;
          if (kind === 'item') {
            const id = d.items[i].id;
            if (!confirm(`Remover o item "${d.items[i].name}" e as regras que usam ele?`)) return;
            d.items.splice(i, 1);
            d.gathers = d.gathers.filter((g) => g.item !== id);
            d.recipes = d.recipes.filter((r) => r.out !== id && !(id in r.in));
            d.start = d.start.filter((s) => s.item !== id);
            for (const sh of d.shops) { sh.sells = sh.sells.filter((x) => x.item !== id); sh.buys = sh.buys.filter((x) => x.item !== id); }
            d.shops = d.shops.filter((sh) => sh.coin !== id);
            for (const c of d.chests) c.loot = c.loot.filter((l) => l.item !== id);
          } else if (kind === 'gather') d.gathers.splice(i, 1);
          else if (kind === 'recipe') d.recipes.splice(i, 1);
          else if (kind === 'in') { const r = d.recipes[i]; if (Object.keys(r.in).length > 1) delete r.in[b.dataset.k]; }
          else if (kind === 'start') d.start.splice(i, 1);
          else if (kind === 'shop') d.shops.splice(i, 1);
          else if (kind === 'sell' || kind === 'buy') d.shops[i][kind === 'sell' ? 'sells' : 'buys'].splice(+b.dataset.j, 1);
          else if (kind === 'chest') d.chests.splice(i, 1);
          else if (kind === 'loot') d.chests[i].loot.splice(+b.dataset.j, 1);
          else if (kind === 'text') d.texts.splice(i, 1);
          else if (kind === 'module') { if (!confirm(`Remover o módulo "${d.modules[i].name}"?`)) return; d.modules.splice(i, 1); openModule = -1; }
        } else if (b.dataset.act === 'edit') openModule = openModule === i ? -1 : i;
        else if (b.dataset.act === 'loadjs') { box.querySelector('[data-f="file"]').click(); return; }
        else if (b.dataset.act === 'example') {
          if ((d.items.length || d.modules.length) && !confirm('Substituir as regras atuais pelo exemplo?')) return;
          d = JSON.parse(JSON.stringify(EXAMPLE));
          openModule = -1;
        } else if (b.dataset.act === 'apihelp') { showApiHelp(); return; }
        else return;
        commit();
        render();
      });

      function showApiHelp() {
        const txt = `API do jogo (game.version = ${G.API_VERSION})

export default function (game) { ... }   // um módulo

Eventos — game.on(nome, fn), devolve a função para desligar
  start, stop, tick(dt), key(code), break({key,x,y}), pick({key}),
  pickup(item, n), inventory(item, total), craft(item, receita), use(item),
  interact({type,label,key,prop,x,y,z,preventDefault()}), stand({type,key}),
  buy(item, preço, loja), sell(item, preço, loja), loot(chave, itens)
  tipos de interação: sit, lie, door, shop, open, read, enter, use

game.player   x, y, z, angle, tool, equips, pose ('sit'|'lie'|null), stand(), say(msg),
              teleport(x, y), equip('tool_axe'),
              equipSlot('headgear'|'outfit'|'back'|'rhand'|'lhand', assetKey), unequipSlot(slot)
game.interact near(), doNear(), points(chave),
              set(chave, [{type,label,x,y,z,face}])   // pontos próprios num asset
game.world    ground(x,y), material(x,y), propsNear(x,y,r,'padrão*'),
              spawn(chave,x,y,{angle,scale}), remove(obj), near('campfire', r)
game.items    define(id,{name,color,stack,equip}), get(id), list()
game.inventory add(id,n), remove(id,n), count(id), has(id,n), list()
game.crafting recipe({in:{madeira:3}, out:'tabua', n:1, near:''}), can(id), craft(id), list()
game.gather({how:'break'|'pick', from:'flora_*', item:'madeira', n:1})
game.ui       toast(msg), open(título, html|[linhas], [{label,onClick}]), close()
game.fx       particles(x,y,z,n,cores), sound(f1,f2,dur)
game.save     get(k), set(k,v), clear()   // persiste no jogo exportado
game.key(code)  // tecla pressionada agora`;
        const w = document.createElement('div');
        w.className = 'studio-modal-bg gd-help';
        w.style.display = 'flex';
        w.innerHTML = `<div class="studio-modal-card" style="max-width:640px"><div class="mrow" style="justify-content:space-between;margin-bottom:8px"><b>API do jogo</b><button class="btn">✖ Fechar</button></div><pre>${esc(txt)}</pre></div>`;
        w.addEventListener('click', (e) => { if (e.target === w || e.target.closest('button')) w.remove(); });
        document.body.appendChild(w);
      }

      // erros dos módulos aparecem na aba ao voltar do Testar
      document.getElementById('btnModeEdit')?.addEventListener('click', () => setTimeout(render, 0));
      S.gameTab = { render };
      render();
    })();
