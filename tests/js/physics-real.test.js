// Testes de física sobre o código REAL da engine (nada de fórmula recopiada aqui).
// Rodar: node tests/js/physics-real.test.js
'use strict';
const assert = require('assert');
const { loadWorld } = require('./engine-sandbox');

const results = [];
function test(name, fn) {
  try { fn(); results.push(['ok', name]); }
  catch (e) { results.push(['FAIL', name, e]); }
}

// Mundo novo por teste: arena plana de grama em h=0, sem props, sem caverna, sem ponte.
// Este script roda dentro do contexto vm (vê os let/const de topo da engine).
const ARENA_SRC = `
  hmap.fill(0); matMap.fill(MAT_GRASS); waterDepth.fill(0); standableMap.fill(1);
  cliffMask.fill(0); cliffTopMap.fill(0); caveFloor.fill(-32768); caveCeil.fill(-32768); voidMask.fill(0);
  for (const a of [props, foliageProps, propColliders, platformColliders, collectibles, npcs, toolPickups,
                   fallingBodies, debrisDrops, particles, floatingItems, bridges, verletChains, windImpulses]) a.length = 0;
  turn = 0; targetTurn = 0;
  for (const k of Object.keys(keys)) keys[k] = false;
  fluidTime = 0;
  ENGINE_TUNING.windMul = 1;
  teleportToWorld(0, 0, null, 0);
`;
// Pinta um retângulo de células (coordenadas de mundo) com altura h e material mat
const paint = (x0, y0, x1, y1, h, mat = 'MAT_GRASS') => `
  for (let wy = ${y0}; wy < ${y1}; wy += VOX) for (let wx = ${x0}; wx < ${x1}; wx += VOX) {
    const g = worldToGrid(wx, wy); const i = g.my * mw + g.mx;
    hmap[i] = ${h}; matMap[i] = ${mat}; standableMap[i] = 1;
  }`;

function arena() {
  const w = loadWorld({ grid: 128 });
  w.run(ARENA_SRC);
  return w;
}

// ---------------------------------------------------------------------------
// Pulo: apogeu igual em qualquer FPS e degrau de 2×H alcançável a 30 FPS
// ---------------------------------------------------------------------------
for (const fps of [20, 30, 60, 144]) {
  test(`apogeu do pulo ≈ 35u a ${fps} FPS`, () => {
    const w = arena();
    const dt = 1 / fps;
    w.run('player.jumpBuffer = 0.13');
    let apex = 0;
    for (let i = 0; i < fps * 2; i++) {
      w.run(`updatePhysics(${dt})`);
      apex = Math.max(apex, w.get('player.z'));
      if (i > 2 && w.get('player.onGround')) break;
    }
    assert(apex > 34.5 && apex < 35.3, `apogeu ${apex.toFixed(2)}`);
    assert(w.get('player.onGround'), 'não voltou ao chão');
  });
}

for (const fps of [20, 30, 60, 144]) {
  test(`sobe num degrau de 32u (2×H) pulando a ${fps} FPS`, () => {
    const w = arena();
    w.run(paint(14, -40, 128, 40, 32));
    w.run(`player.jumpBuffer = 0.13; keys['KeyD'] = true;`);
    for (let i = 0; i < fps * 1.5; i++) w.run(`updatePhysics(${1 / fps})`);
    w.run(`keys['KeyD'] = false; updatePhysics(${1 / fps})`);
    const z = w.get('player.z');
    assert(Math.abs(z - 32) < 0.1 && w.get('player.x') > 14, `terminou em x=${w.get('player.x').toFixed(1)} z=${z.toFixed(1)}`);
  });
}

test('degrau de 48u (3×H) continua bloqueado', () => {
  const w = arena();
  w.run(paint(14, -40, 128, 40, 48));
  w.run(`player.jumpBuffer = 0.13; keys['KeyD'] = true;`);
  for (let i = 0; i < 90; i++) w.run('updatePhysics(1/60)');
  assert(w.get('player.x') < 14, `atravessou para x=${w.get('player.x').toFixed(1)}`);
});

// ---------------------------------------------------------------------------
// Detritos: não "teleportam" para o topo de paredes
// ---------------------------------------------------------------------------
test('tora empurrada contra paredão de 40u não sobe nele', () => {
  const w = arena();
  w.run(paint(20, -40, 60, 40, 40));
  w.run(`teleportToWorld(-60, 0, null, 0);
    debrisDrops.push({ x: 15, y: 0, z: 0, vx: 80, vy: 0, vz: 0, spin: 0, selfAngle: 0, life: 30,
      bounces: 0, modelKey: 'wood_log', inWater: false });`);
  for (let i = 0; i < 120; i++) w.run('stepDebrisDrops(1/60)');
  const d = w.get('debrisDrops[0]');
  assert(d.x < 20 && d.z < 4, `tora em x=${d.x.toFixed(1)} z=${d.z.toFixed(1)}`);
});

test('tora ainda rola por um degrau baixo (2u)', () => {
  const w = arena();
  w.run(paint(20, -40, 60, 40, 2));
  w.run(`teleportToWorld(-60, 0, null, 0);
    debrisDrops.push({ x: 17, y: 0, z: 0, vx: 40, vy: 0, vz: 0, spin: 0, selfAngle: 0, life: 30,
      bounces: 0, modelKey: 'wood_log', inWater: false });`);
  for (let i = 0; i < 30; i++) w.run('stepDebrisDrops(1/60)');
  const d = w.get('debrisDrops[0]');
  assert(d.x > 20, `parou em x=${d.x.toFixed(1)}`);
});

test('tora na água flutua perto da superfície (Arquimedes)', () => {
  const w = arena();
  w.run(paint(-60, -60, 60, 60, -2, 'MAT_WATER'));
  w.run(`teleportToWorld(-100, -100, null, 0);
    debrisDrops.push({ x: 0, y: 0, z: 6, vx: 0, vy: 0, vz: 0, spin: 0, selfAngle: 0, life: 30,
      bounces: 0, modelKey: 'wood_log', inWater: false });`);
  for (let i = 0; i < 300; i++) w.run('stepDebrisDrops(1/60)');
  const d = w.get('debrisDrops[0]');
  assert(d.inWater, 'não entrou na água');
  assert(Math.abs(d.z - -2) < 1.5, `z=${d.z.toFixed(2)} longe da superfície -2`);
});

// ---------------------------------------------------------------------------
// Partículas: velocidade limitada pelo arrasto
// ---------------------------------------------------------------------------
test('pétala com vento por 7s não passa de ~3× a velocidade do vento', () => {
  const w = arena();
  w.run(`spawnParticles(0, 0, 400, 1, ['#FBCFE8'], 0, { isLeaf: true, grav: 0, vz: 0, life: 8 });`);
  let maxSp = 0, maxWind = 0;
  for (let i = 0; i < 7 * 60; i++) {
    w.run('updatePhysics(1/60)');
    const p = w.get('particles.find(q => q.isLeaf)');
    if (!p) break;
    maxSp = Math.max(maxSp, Math.hypot(p.vx, p.vy));
    maxWind = Math.max(maxWind, w.get(`sampleWind(${p.x}, ${p.y}, fluidTime).mag`));
  }
  assert(maxSp > 1, 'pétala nem se mexeu');
  assert(maxSp < maxWind * 30, `velocidade ${maxSp.toFixed(0)} u/s com vento máx ${maxWind.toFixed(2)}`);
});

// ---------------------------------------------------------------------------
// Cordas (Verlet): amortecimento igual em 60 e 144 FPS
// ---------------------------------------------------------------------------
function ropeAfter1s(fps) {
  const w = arena();
  w.run(`ENGINE_TUNING.windMul = 0;
    createVerletChain(0, 0, 60, 40, 0, 60, 8, {});
    for (const n of verletChains[0].nodes) if (!n.pinned) { n.ox = n.x - 1.5; }`);
  for (let i = 0; i < fps; i++) w.run(`stepVerletChains(${1 / fps})`);
  return w.get('verletChains[0].nodes[7]');
}
test('corda: mesma posição após 1s a 60 e a 144 FPS', () => {
  const a = ropeAfter1s(60), b = ropeAfter1s(144);
  const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  assert(d < 3.0, `diverge ${d.toFixed(2)}u (60fps: ${a.x.toFixed(1)},${a.z.toFixed(1)} | 144fps: ${b.x.toFixed(1)},${b.z.toFixed(1)})`);
});

test('corda preserva o comprimento dos segmentos', () => {
  const w = arena();
  w.run(`createVerletChain(0, 0, 60, 40, 0, 60, 8, {});`);
  for (let i = 0; i < 120; i++) w.run('stepVerletChains(1/60)');
  const ch = w.get('verletChains[0]');
  for (let i = 0; i < ch.nodes.length - 1; i++) {
    const a = ch.nodes[i], b = ch.nodes[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    assert(Math.abs(len - ch.segLen) < 0.5, `segmento ${i}: ${len.toFixed(2)} vs ${ch.segLen.toFixed(2)}`);
  }
});

// ---------------------------------------------------------------------------
// Queda de árvore ('chop'): chega ao chão num tempo finito
// ---------------------------------------------------------------------------
test('árvore cortada cai e some da lista em < 5s', () => {
  const w = arena();
  w.run(`fallingBodies.push({ model: { count: 40 }, zCut: 4, scale: 1, phi: 0.08, omega: 0.45,
    wx: 0, wy: 0, dx: 1, dy: 0, baseZ: 0, colors: ['#4DB848'], drops: 0, dropKey: 'wood_log' });`);
  let t = 0;
  while (w.get('fallingBodies.length') > 0 && t < 5) { w.run('stepFallingBodies(1/60)'); t += 1 / 60; }
  assert(t < 5, 'não caiu em 5s');
  assert(t > 0.5, `caiu rápido demais (${t.toFixed(2)}s): CHOP_FALL_SLOWDOWN sumiu?`);
});

// ---------------------------------------------------------------------------
// Matemática da engine (funções reais)
// ---------------------------------------------------------------------------
test('smax/smin: simétricas e suaves no empate', () => {
  const w = arena();
  assert(w.get('smax(10, 10, 4)') > 10);
  assert(w.get('smin(10, 10, 4)') < 10);
  assert(Math.abs(w.get('smax(3, 9, 5)') - w.get('smax(9, 3, 5)')) < 1e-9);
  assert(Math.abs(w.get('smin(3, 9, 5)') - w.get('smin(9, 3, 5)')) < 1e-9);
});

test('dipolo de Rankine: fluxo contorna o obstáculo e volta ao normal longe dele', () => {
  const w = arena();
  w.run(`cachedWaterObstacles = [{ wx: 0, wy: 0, r: 10 }];`);
  const a = 10 * 1.18;
  const flank = w.get(`applyRankineDipole(0, ${a * 1.05}, 20, 0)`);
  assert(flank.vx > 30, `flanco deveria acelerar (vx=${flank.vx.toFixed(1)})`);
  const up = w.get(`applyRankineDipole(${-a * 1.05}, 0, 20, 0)`);
  assert(up.vx < 5, `ponto de estagnação a montante (vx=${up.vx.toFixed(1)})`);
  const far = w.get(`applyRankineDipole(200, 0, 20, 0)`);
  assert(Math.abs(far.vx - 20) < 1e-6, 'campo distante');
});

test('WaveBuffer: impulso se dissipa até zero sem NaN', () => {
  const w = arena();
  w.run(paint(-400, -300, 400, 300, -2, 'MAT_WATER'));
  w.run(`teleportToWorld(0, 0, null, 0); cachedWaterObstacles = []; syncWaveOrigin(); injectWaterRipple(0, 0, 3, 2);`);
  for (let i = 0; i < 400; i++) w.run('stepWaveBuffer()');
  const s = w.get('(() => { let m = 0, nan = 0; for (const v of waveCurr) { if (Number.isNaN(v)) nan++; m = Math.max(m, Math.abs(v)); } return { m, nan }; })()');
  assert.strictEqual(s.nan, 0);
  // o vento gera marolas contínuas: o impulso tem que sumir, sobra só ruído limitado
  assert(s.m < 0.5, `amplitude residual ${s.m}`);
});

test('areia: avalanche conserva massa e assenta no ângulo de repouso', () => {
  const w = arena();
  w.run(paint(-40, -40, 40, 40, 0, 'MAT_SAND'));
  w.run(`{ const g = worldToGrid(0, 0); hmap[g.my * mw + g.mx] = 14; }`);
  const sum = () => w.get('(() => { let s = 0; for (let i = 0; i < hmap.length; i++) s += hmap[i]; return s; })()');
  const before = sum();
  for (let i = 0; i < 20; i++) w.run('{ const g = worldToGrid(0, 0); relaxGranularBox(g.mx - 12, g.my - 12, g.mx + 12, g.my + 12, 3); }');
  assert.strictEqual(sum(), before, 'massa de areia mudou');
  const maxStep = w.get(`(() => { const g = worldToGrid(0, 0); let m = 0;
    for (let y = g.my - 12; y <= g.my + 12; y++) for (let x = g.mx - 12; x <= g.mx + 12; x++) {
      const h = hmap[y * mw + x]; m = Math.max(m, h - hmap[y * mw + x + 1], h - hmap[(y + 1) * mw + x]); } return m; })()`);
  assert(maxStep <= w.get('ENGINE_TUNING.sandTalus'), `degrau ${maxStep} acima do talude`);
});

test('calor: sem fonte, a temperatura esfria até zero', () => {
  const w = arena();
  w.run(`stepThermodynamics(1/60);
    for (let i = 0; i < moistGrid.length; i++) { moistGrid[i] = 0; fuelGrid[i] = 0; }
    tempGrid[18 * THERM_W + 24] = 95;`);
  for (let i = 0; i < 60 * 40; i++) w.run('stepThermodynamics(1/60)');
  const maxT = w.get('Math.max(...tempGrid)');
  assert(maxT < 0.05, `temperatura residual ${maxT}`);
});

// ---------------------------------------------------------------------------
// Ritmo do jogador: padrão histórico e tuning pela metade (ex.: DewKeeper)
// ---------------------------------------------------------------------------
for (const [name, tuning, sprint, expectedSpeed, expectedCadence] of [
  ['padrão andando', '', false, 124, 12],
  ['padrão correndo', '', true, 205, 17],
  ['tuning andando', 'ENGINE_TUNING.playerWalkSpeed = 62; ENGINE_TUNING.playerWalkCadence = 6;', false, 62, 6],
  ['tuning correndo', 'ENGINE_TUNING.playerSprintSpeed = 102.5; ENGINE_TUNING.playerSprintCadence = 8.5;', true, 102.5, 8.5],
]) {
  test(`velocidade e cadência do jogador: ${name}`, () => {
    const w = arena();
    w.run(`${tuning} teleportToWorld(-100, 0, null, 0); player.walkPhase = 0; keys['KeyD'] = true; keys['ShiftLeft'] = ${sprint};`);
    for (let i = 0; i < 60; i++) w.run('updatePhysics(1/60)');
    assert(Math.abs((w.get('player.x') + 100) - expectedSpeed) < 0.1,
      `deslocamento=${(w.get('player.x') + 100).toFixed(2)}, esperado ${expectedSpeed} após 1s`);
    assert(Math.abs(w.get('player.walkPhase') - expectedCadence) < 0.1,
      `walkPhase=${w.get('player.walkPhase').toFixed(2)}, esperado ${expectedCadence} após 1s`);
  });
}

test('tuning inválido de velocidade volta ao padrão', () => {
  const w = arena();
  w.run(`ENGINE_TUNING.playerWalkSpeed = 0; ENGINE_TUNING.playerWalkCadence = NaN;
    teleportToWorld(-100, 0, null, 0); player.walkPhase = 0; keys['KeyD'] = true;`);
  for (let i = 0; i < 60; i++) w.run('updatePhysics(1/60)');
  assert(Math.abs((w.get('player.x') + 100) - 124) < 0.1, `deslocamento=${(w.get('player.x') + 100).toFixed(2)}`);
  assert(Math.abs(w.get('player.walkPhase') - 12) < 0.1, `walkPhase=${w.get('player.walkPhase').toFixed(2)}`);
});

// ---------------------------------------------------------------------------
let failed = 0;
for (const [st, name, err] of results) {
  console.log(`${st === 'ok' ? '  ok  ' : '  FAIL'}  ${name}${err ? '\n        ' + (err.message || err) : ''}`);
  if (st !== 'ok') failed++;
}
console.log(`\n${results.length - failed}/${results.length} passaram`);
if (failed) process.exit(1);
console.log('ENGINE_PHYSICS_REAL_OK');
