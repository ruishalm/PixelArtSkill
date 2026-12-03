// Carrega a engine real num contexto vm do Node com DOM mínimo.
// Padrão: só src/engine + o pack de props, o que prova que a engine roda sem o exemplo do Vale Felino.
// Uso: const { loadWorld } = require('./engine-sandbox'); const w = loadWorld({ grid: 64 });
//      loadWorld({ sample: true }) carrega também src/examples/terrain-world (o jogo do gato).
//      w.get('player.z')  /  w.run('updatePhysics(1/60)')
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..', '..');

function makeCtx() {
  return {
    imageSmoothingEnabled: false, globalCompositeOperation: 'source-over',
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textBaseline: 'middle', globalAlpha: 1,
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {}, setTransform() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, ellipse() {}, arc() {}, roundRect() {},
    fill() {}, stroke() {}, fillRect() {}, clearRect() {}, fillText() {}, strokeText() {},
    measureText: () => ({ width: 20 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {}, drawImage() {}
  };
}

function makeDom() {
  const elements = new Map();
  function makeEl(id, extra = {}) {
    const listeners = {};
    const el = {
      id, value: '', textContent: '', innerHTML: '', className: '', hidden: false,
      style: {}, dataset: {},
      classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); }, toggle() {} },
      addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
      _emit(ev, e = {}) { (listeners[ev] || []).forEach(fn => fn({ preventDefault() {}, target: el, ...e })); },
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
      setPointerCapture() {}, releasePointerCapture() {},
      appendChild() {}, querySelector: () => null, querySelectorAll: () => [],
      parentElement: { clientWidth: 1280, clientHeight: 720 },
      width: 1280, height: 720, clientWidth: 1280, clientHeight: 720,
      getContext: () => makeCtx(),
      ...extra
    };
    if (id) elements.set(id, el);
    return el;
  }
  return { elements, makeEl };
}

function loadWorld(opts = {}) {
  const grid = opts.grid || 64;
  const { elements, makeEl } = makeDom();
  makeEl('viewport');
  makeEl('minimapCanvas', { width: 120, height: 120 });
  const winListeners = {};
  const sb = {
    Math, Number, String, Array, Object, JSON, Date, Error, RangeError, TypeError,
    Int8Array, Int16Array, Int32Array, Uint8Array, Uint8ClampedArray, Uint16Array, Uint32Array, Float32Array, Float64Array,
    Set, Map, WeakMap, Promise, URLSearchParams, URL, console,
    performance: { now: () => 0 },
    setTimeout: () => 0, clearTimeout() {},
    requestAnimationFrame: () => 0,
    window: {
      innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1,
      location: { search: `?grid=${grid}`, href: `http://localhost/examples/terrain-world.html?grid=${grid}` },
      addEventListener(ev, fn) { (winListeners[ev] = winListeners[ev] || []).push(fn); },
      _emit(ev, e = {}) { (winListeners[ev] || []).forEach(fn => fn({ preventDefault() {}, target: { tagName: 'BODY' }, ...e })); },
      dispatchEvent() {}
    },
    document: {
      body: { classList: { _s: new Set(), add() {}, remove() {}, contains: () => false } },
      // qualquer id pedido vira um elemento falso: a engine não pode depender do HUD do exemplo
      getElementById: (id) => elements.get(id) || makeEl(id),
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: () => makeEl(null, { width: 0, height: 0 })
    }
  };
  sb.globalThis = sb;
  sb.window.document = sb.document;
  vm.createContext(sb);

  const dirs = opts.dirs || (opts.sample ? ['src/engine', 'src/examples/terrain-world'] : ['src/engine']);
  const packs = opts.sample ? 'assets/voxels/voxel-data.js' : 'assets/voxels/props-data.js';
  let code = fs.readFileSync(path.join(ROOT, packs), 'utf8') + '\n';
  for (const d of dirs) {
    const files = fs.readdirSync(path.join(ROOT, d)).filter(f => f.endsWith('.js')).sort();
    for (const f of files) code += fs.readFileSync(path.join(ROOT, d, f), 'utf8') + '\n';
  }
  vm.runInContext(code, sb, { filename: 'engine-bundle.js' });

  return {
    sb,
    elements,
    // let/const de topo dos scripts só são visíveis por código rodado no mesmo contexto
    run: (src) => vm.runInContext(src, sb),
    get: (expr) => vm.runInContext(`(${expr})`, sb),
    keydown: (code, key = '') => sb.window._emit('keydown', { code, key }),
    keyup: (code) => sb.window._emit('keyup', { code })
  };
}

module.exports = { loadWorld, ROOT };
