// O exemplo Vale Felino roda por cima da engine só pelos ganchos públicos (eventos + avatar registrado).
// Rodar: node tests/js/sample-valley.test.js
'use strict';
const assert = require('assert');
const { loadWorld } = require('./engine-sandbox');

const results = [];
function test(name, fn) {
  try { fn(); results.push(['ok', name]); }
  catch (e) { results.push(['FAIL', name, e]); }
}

const engineOnly = loadWorld({ grid: 64 });
const valley = loadWorld({ grid: 64, sample: true });

test('engine sozinha: jogador é humanoide e não há avatar de gato', () => {
  assert.strictEqual(engineOnly.get('player.avatar'), 'human');
  assert.strictEqual(engineOnly.get('typeof avatarRenderers.cat'), 'undefined');
  assert.strictEqual(engineOnly.get('typeof catSkinModels'), 'undefined');
  assert.strictEqual(engineOnly.get('collectibles.length'), 0);
});

test('engine sozinha: bloqueio na água emite evento e não fala nada', () => {
  engineOnly.run(`player.speech = null; emitEngine('blocked', { reason: 'water' });`);
  assert.strictEqual(engineOnly.get('player.speech'), null);
});

test('engine sozinha: renderiza um quadro com o humanoide', () => {
  engineOnly.run('renderScene()');
});

test('vale: o gato é registrado como avatar do jogador', () => {
  assert.strictEqual(valley.get('player.avatar'), 'cat');
  assert.strictEqual(valley.get('typeof avatarRenderers.cat'), 'function');
  valley.run('renderScene()');
});

test('vale: falas do gato chegam pelos eventos da engine', () => {
  valley.run(`player.speech = null; emitEngine('blocked', { reason: 'water' });`);
  assert(/Miau/.test(valley.get('player.speech && player.speech.text')), 'sem "Miau" no bloqueio por água');
  valley.run(`emitEngine('toolEquipped', { toolId: 'tool_axe', quiet: false });`);
  assert(/Machado/.test(valley.get('player.speech.text')));
  assert(/Machado/.test(valley.elements.get('btnTool').textContent));
});

test('vale: tecla M mia (a engine só repassa a tecla)', () => {
  valley.run(`player.speech = null;`);
  valley.keydown('KeyM', 'm');
  assert(/Miau/.test(valley.get('player.speech && player.speech.text')));
});

test('vale: peixes são coletáveis da engine', () => {
  const n = valley.get('collectibles.length');
  assert(n > 0, 'nenhum peixe');
  assert.strictEqual(valley.get('collectibles[0].modelKey'), 'golden_fish');
});

let failed = 0;
for (const [st, name, err] of results) {
  console.log(`${st === 'ok' ? '  ok  ' : '  FAIL'}  ${name}${err ? '\n        ' + (err.stack || err) : ''}`);
  if (st !== 'ok') failed++;
}
console.log(`\n${results.length - failed}/${results.length} passaram`);
if (failed) process.exit(1);
console.log('SAMPLE_VALLEY_OK');
