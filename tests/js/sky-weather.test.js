// Céu (dia/noite, sol e lua) e clima (chuva, sereno, areia) sobre o código REAL da engine, sem o exemplo.
// Rodar: node tests/js/sky-weather.test.js
'use strict';
const assert = require('assert');
const { loadWorld } = require('./engine-sandbox');

const results = [];
function test(name, fn) {
  try { fn(); results.push(['ok', name]); }
  catch (e) { results.push(['FAIL', name, e]); }
}

const ARENA_SRC = `
  hmap.fill(0); matMap.fill(MAT_GRASS); waterDepth.fill(0); standableMap.fill(1);
  cliffMask.fill(0); cliffTopMap.fill(0); caveFloor.fill(-32768); caveCeil.fill(-32768); voidMask.fill(0);
  for (const a of [props, foliageProps, propColliders, platformColliders, collectibles, npcs, toolPickups,
                   fallingBodies, debrisDrops, particles, floatingItems, bridges, verletChains, windImpulses,
                   rainDrops, rainSplashes, sandGrains]) a.length = 0;
  turn = 0; targetTurn = 0; fluidTime = 0;
  teleportToWorld(0, 0, null, 0);
  SKY.day = 0; SKY.wetness = 0; setIndoor(false); setDayLength(0); setTimeOfDay(12);
  setWeather({ rain: 0, dewMist: 0, sandstorm: 0 }, 0);
`;
function arena() {
  const w = loadWorld({ grid: 128 });
  w.run(ARENA_SRC);
  return w;
}
const near = (a, b, tol) => Math.abs(a - b) <= tol;

test('padrão: meio-dia parado, sem clima, nada escurece', () => {
  const w = arena();
  assert.strictEqual(w.get('SKY.hour'), 12);
  assert.strictEqual(w.get('SKY.dayLength'), 0);
  assert.strictEqual(w.get('skyLight().darkness'), 0);
  w.run('for (let i = 0; i < 120; i++) updatePhysics(1/60)');
  assert.strictEqual(w.get('SKY.hour'), 12, 'o relógio andou sozinho');
});

test('sol nasce na borda leste (6h), passa ao sul (12h) e se põe na borda oeste (18h)', () => {
  const w = arena();
  const R = w.get('Math.max(mw, mh) * VOX * 0.5');
  const at = (h) => w.get(`skyBody(${h}, 0)`);
  const s6 = at(6), s12 = at(12), s18 = at(18), s0 = at(0);
  assert(near(s6.x, R, 1e-6) && near(s6.z, 0, 1e-6), 'nascer fora da borda leste');
  assert(near(s12.x, 0, 1e-6) && s12.y > 0 && s12.z > 0, 'meio-dia fora do zênite sul');
  assert(near(s18.x, -R, 1e-6) && near(s18.z, 0, 1e-6), 'pôr fora da borda oeste');
  assert(s0.alt < 0, 'sol acima do horizonte à meia-noite');
});

test('lua faz o mesmo arco 12h depois e ilumina conforme a fase', () => {
  const w = arena();
  const m0 = w.get('skyBody(0, 12)');
  assert(m0.alt > 0.99 && near(m0.x, 0, 1e-6), 'lua não está no alto à meia-noite');
  assert(w.get('skyBody(12, 12)').alt < 0, 'lua no céu ao meio-dia');
  w.run('setTimeOfDay(0); SKY.day = 15'); // ~cheia
  const full = w.get('skyLight()');
  w.run('SKY.day = 0'); // nova
  const fresh = w.get('skyLight()');
  assert(full.moonIllum > 0.95 && fresh.moonIllum < 0.05, `fases ${full.moonIllum} / ${fresh.moonIllum}`);
  assert(full.darkness < fresh.darkness, 'lua cheia não clareia a noite');
});

test('noite escurece; amanhecer é quente; meio-dia é neutro', () => {
  const w = arena();
  const L = (h) => { w.run(`setTimeOfDay(${h})`); return w.get('skyLight()'); };
  assert(L(0).darkness > 0.4);
  const dawn = L(6.2);
  assert(dawn.warm > 0.5 && dawn.darkness > 0 && dawn.darkness < 0.6, `amanhecer ${JSON.stringify(dawn)}`);
  assert.strictEqual(L(12).darkness, 0);
  assert(L(12).warm === 0);
});

test('sombras: sol da manhã (leste) joga a sombra para oeste e mais comprida que ao meio-dia', () => {
  const w = arena();
  w.run('setTimeOfDay(7)');
  const morning = w.get('skyShadowParams(skyLight())');
  w.run('setTimeOfDay(12)');
  const noon = w.get('skyShadowParams(skyLight())');
  assert(morning.dx < -0.9, `sombra da manhã aponta dx=${morning.dx}`);
  assert(morning.k > noon.k * 3, `manhã k=${morning.k} meio-dia k=${noon.k}`);
  assert(noon.dy < 0, 'ao meio-dia o sol está ao sul: a sombra aponta para o norte');
});

for (const fps of [20, 60, 144]) {
  test(`relógio: dia de 24 s anda 6,1 h em 6,1 s a ${fps} FPS e emite hour/dawn`, () => {
    const w = arena();
    w.run(`setTimeOfDay(3); setDayLength(24);
      globalThis.__ev = { hour: 0, dawn: 0, dusk: 0 };
      onEngine('hour', () => __ev.hour++); onEngine('dawn', () => __ev.dawn++); onEngine('dusk', () => __ev.dusk++);`);
    w.run(`for (let i = 0; i < ${Math.round(6.1 * fps)}; i++) updatePhysics(${1 / fps})`);
    const h = w.get('SKY.hour');
    assert(near(h, 9.1, 0.01), `hora ${h}`);
    const ev = w.get('__ev');
    assert.strictEqual(ev.hour, 6);
    assert.strictEqual(ev.dawn, 1);
    assert.strictEqual(ev.dusk, 0);
  });
}

test('relógio vira o dia e emite newDay', () => {
  const w = arena();
  w.run(`setTimeOfDay(23.5); setDayLength(24); globalThis.__nd = 0; onEngine('newDay', () => __nd++);`);
  w.run('for (let i = 0; i < 60; i++) updatePhysics(1/60)');
  assert.strictEqual(w.get('SKY.day'), 1);
  assert.strictEqual(w.get('__nd'), 1);
  assert(near(w.get('SKY.hour'), 0.5, 0.01));
});

test('clima muda suave: chuva 0→1 em 2 s está na metade após 1 s', () => {
  const w = arena();
  w.run('setWeather({ rain: 1 }, 2)');
  w.run('for (let i = 0; i < 60; i++) updatePhysics(1/60)');
  assert(near(w.get('SKY.weather.rain'), 0.5, 0.02), `chuva ${w.get('SKY.weather.rain')}`);
  assert.strictEqual(w.get('SKY.weather.sandstorm'), 0, 'mexeu no que não foi pedido');
});

test('chuva molha o chão (moistGrid + wetness) e seca depois que para', () => {
  const w = arena();
  w.run('updatePhysics(1/60)'); // inicia a grade térmica em volta da câmera
  const idx = 'Math.floor(THERM_H / 2) * THERM_W + Math.floor(THERM_W / 2)';
  const base = w.get(`moistGrid[${idx}]`);
  w.run('setWeather({ rain: 1 }, 0)');
  w.run('for (let i = 0; i < 180; i++) updatePhysics(1/60)');
  const wet = w.get(`moistGrid[${idx}]`);
  assert(wet > base + 0.2, `umidade ${base} → ${wet}`);
  assert(w.get('SKY.wetness') > 0.2);
  w.run('setWeather({ rain: 0 }, 0)');
  w.run('for (let i = 0; i < 20 * 60; i++) updatePhysics(1/20)');
  assert(w.get(`moistGrid[${idx}]`) < wet - 0.2, 'não secou');
  assert(w.get(`moistGrid[${idx}]`) >= base - 1e-6, 'secou abaixo do natural');
  assert(w.get('SKY.wetness') < 0.05, `wetness ${w.get('SKY.wetness')}`);
});

test('chuva impede o fogo de se espalhar no capim seco', () => {
  const burn = (rain) => {
    const w = arena();
    w.run('updatePhysics(1/60)');
    w.run(`setWeather({ rain: ${rain} }, 0);
      globalThis.__c = Math.floor(THERM_H / 2) * THERM_W + Math.floor(THERM_W / 2);
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { moistGrid[__c + dy * THERM_W + dx] = 0; fuelGrid[__c + dy * THERM_W + dx] = 0.7; }`);
    const fuel = () => w.get('(() => { let s = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) s += fuelGrid[__c + dy * THERM_W + dx]; return s; })()');
    const f0 = fuel();
    w.run('for (let i = 0; i < 90; i++) { tempGrid[__c] = 95; updatePhysics(1/60); }');
    return f0 - fuel();
  };
  const dry = burn(0), wet = burn(0.3);
  assert(dry > 0.1, `sem chuva não queimou (${dry})`);
  assert(wet < 1e-6, `com chuva queimou ${wet}`);
});

test('gotas caem inclinadas pelo vento e somem ao tocar o chão', () => {
  const w = arena();
  w.run('setWeather({ rain: 1 }, 0)');
  w.run('for (let i = 0; i < 60; i++) updatePhysics(1/60)');
  const n = w.get('rainDrops.length');
  assert(n > 100, `poucas gotas: ${n}`);
  const d = w.get('rainDrops[0]');
  const wind = w.get(`sampleWind(${d.x}, ${d.y}, fluidTime)`);
  assert(Math.sign(d.vx) === Math.sign(wind.wx) && Math.abs(d.vx) > 1, 'gota não segue o vento');
  assert(w.get('rainDrops.every(d => d.z > getHeightAt(d.x, d.y))'), 'gota abaixo do chão');
  w.run('setWeather({ rain: 0 }, 0)');
  w.run('for (let i = 0; i < 60; i++) updatePhysics(1/60)');
  assert.strictEqual(w.get('rainDrops.length'), 0);
});

test('chuva na água faz marolas no WaveBuffer', () => {
  const w = arena();
  w.run('matMap.fill(MAT_WATER); hmap.fill(-4); waterDepth.fill(4); updatePhysics(1/60);');
  w.run('setWeather({ rain: 1 }, 0)');
  w.run('for (let i = 0; i < 60; i++) updatePhysics(1/60)');
  assert(w.get('waveCurr.some(v => Math.abs(v) > 0.05)'), 'água parada sob chuva');
});

test('tempestade de areia sopra mais forte e os grãos andam com o vento', () => {
  const w = arena();
  const calm = w.get('sampleWind(10, 10, 0).mag');
  w.run('setWeather({ sandstorm: 1 }, 0)');
  w.run('for (let i = 0; i < 60; i++) updatePhysics(1/60)');
  const storm = w.get('sampleWind(10, 10, 0).mag');
  assert(near(storm / calm, 2.6, 0.01), `vento ${calm} → ${storm}`);
  assert(w.get('sandGrains.length') > 100);
  const g = w.get('sandGrains[0]');
  const wind = w.get(`sampleWind(${g.x}, ${g.y}, fluidTime)`);
  assert(g.vx * wind.wx + g.vy * wind.wy > 0, 'grão contra o vento');
  assert(w.get('sandGrains.every(g => g.z >= getHeightAt(g.x, g.y))'), 'grão dentro do chão');
});

// ---------------------------------------------------------------------------
// Abrigo: telhados, copas e cavernas
// ---------------------------------------------------------------------------
const CABIN = `addProp('cozy_cabin', 0, 0, { angle: 0 }); globalThis.__cab = props[props.length - 1].solidCollider;`;

test('abrigo: casa cobre tudo, copa cobre parte, céu aberto fora e acima do telhado', () => {
  const w = arena();
  w.run(CABIN);
  w.run(`addProp('pine_tree', -90, 70, { angle: 0, scale: 1 });`);
  assert.strictEqual(w.get('shelterAt(0, 0)'), 1);
  assert.strictEqual(w.get('shelterAt(0, 0, __cab.baseZ + __cab.colH + 1)'), 0, 'acima do telhado ainda coberto');
  assert.strictEqual(w.get('shelterAt(100, 0)'), 0);
  assert(near(w.get('shelterAt(-90, 70)'), 0.7, 1e-9), `copa ${w.get('shelterAt(-90, 70)')}`);
  w.run('props[0].destroyed = true; invalidateShelter();');
  assert.strictEqual(w.get('shelterAt(0, 0)'), 0, 'casa destruída ainda abriga');
});

test('abrigo: dentro da caverna é coberto, em cima dela não', () => {
  const w = arena();
  w.run(`{ const g = worldToGrid(30, 30), i = g.my * mw + g.mx; hmap[i] = 40; caveFloor[i] = 0; caveCeil[i] = 20; }`);
  assert.strictEqual(w.get('shelterAt(30, 30, 2)'), 1);
  assert.strictEqual(w.get('shelterAt(30, 30)'), 0);
});

test('mapa interior: sem chuva, areia, névoa nem sol, tudo abrigado; a noite continua', () => {
  const w = arena();
  const calm = w.get('sampleWind(10, 10, 0).mag');
  w.run('setWeather({ rain: 1, sandstorm: 1, dewMist: 1 }, 0); for (let i = 0; i < 30; i++) updatePhysics(1/60)');
  assert(w.get('rainDrops.length') > 0 && w.get('sandGrains.length') > 0, 'clima lá fora não começou');
  w.run('setIndoor(true); for (let i = 0; i < 60; i++) updatePhysics(1/60)');
  assert.strictEqual(w.get('rainDrops.length + sandGrains.length + rainSplashes.length'), 0, 'clima dentro de casa');
  assert.strictEqual(w.get('shelterAt(40, -30)'), 1);
  assert.strictEqual(w.get('mistParams(0)'), null, 'névoa dentro de casa');
  assert(near(w.get('sampleWind(10, 10, 0).mag'), calm, 1e-9), 'tempestade venta dentro de casa');
  w.run('updateBakeSun(skyLight())');
  assert.strictEqual(w.get('BAKE_SUN'), null, 'sol assado dentro de casa');
  assert.strictEqual(w.get('skyShadowParams(skyLight()).k'), 0, 'sombra esticada pelo sol dentro de casa');
  assert.strictEqual(w.get('bucketWetGlints(-50, -50, 50, 50)'), null);
  w.run('setTimeOfDay(0)');
  assert(w.get('skyLight().darkness') > 0.4, 'a noite não escurece dentro de casa');
  w.run('setIndoor(false); for (let i = 0; i < 30; i++) updatePhysics(1/60)');
  assert(w.get('rainDrops.length') > 0, 'saiu de casa e não chove');
});

test('chuva para no telhado: nenhum respingo no chão dentro da casa', () => {
  const w = arena();
  w.run(CABIN);
  w.run(`setWeather({ rain: 1 }, 0); globalThis.__in = 0; globalThis.__roof = 0;`);
  for (let i = 0; i < 90; i++) {
    w.run(`updatePhysics(1/60);
      for (const s of rainSplashes) {
        if (s.roof) __roof++;
        else if (isPointInPropCollider(s.x, s.y, __cab, -1)) __in++;
      }`);
  }
  assert.strictEqual(w.get('__in'), 0, 'gota atravessou o telhado');
  assert(w.get('__roof') > 20, `poucos respingos no telhado: ${w.get('__roof')}`);
});

test('tempestade de areia não entra na casa', () => {
  const w = arena();
  w.run(CABIN);
  w.run(`setWeather({ sandstorm: 1 }, 0); globalThis.__in = 0; globalThis.__n = 0;`);
  for (let i = 0; i < 90; i++) {
    w.run(`updatePhysics(1/60); __n += sandGrains.length;
      for (const g of sandGrains) if (g.z < __cab.baseZ + __cab.colH && isPointInPropCollider(g.x, g.y, __cab, -1)) __in++;`);
  }
  assert(w.get('__n') > 1000, 'pouca areia');
  assert.strictEqual(w.get('__in'), 0, 'grão de areia dentro da casa');
});

test('chuva não molha o chão debaixo da casa', () => {
  const w = arena();
  w.run(CABIN);
  w.run('updatePhysics(1/60)');
  const under = 'Math.floor((0 - thermOriginY) / THERM_CELL) * THERM_W + Math.floor((0 - thermOriginX) / THERM_CELL)';
  const open = 'Math.floor((0 - thermOriginY) / THERM_CELL) * THERM_W + Math.floor((100 - thermOriginX) / THERM_CELL)';
  const u0 = w.get(`moistGrid[${under}]`), o0 = w.get(`moistGrid[${open}]`);
  w.run('setWeather({ rain: 1 }, 0); for (let i = 0; i < 180; i++) updatePhysics(1/60);');
  assert(near(w.get(`moistGrid[${under}]`), u0, 1e-6), `debaixo da casa ${u0} → ${w.get(`moistGrid[${under}]`)}`);
  assert(w.get(`moistGrid[${open}]`) > o0 + 0.2, 'fora da casa não molhou');
});

// ---------------------------------------------------------------------------
// Sombra de quem se mexe: discos ao longo do raio de sol, acompanhando o chão
// ---------------------------------------------------------------------------
const paint = (x0, y0, x1, y1, h) => `
  for (let wy = ${y0}; wy < ${y1}; wy += VOX) for (let wx = ${x0}; wx < ${x1}; wx += VOX) {
    const g = worldToGrid(wx, wy); hmap[g.my * mw + g.mx] = ${h};
  }`;
const SUN_WEST = '{ dx: -1, dy: 0, k: 2, strength: 1 }'; // sol a leste, 26,6° de altura: sombra 2× a altura, para oeste
const stamps = (w, bottom = 0) => {
  const a = w.get(`castShadowStamps(0, 0, 0, ${bottom}, 16, 6, ${SUN_WEST})`);
  const out = [];
  for (let i = 0; i < a.length; i += 4) out.push({ x: a[i], y: a[i + 1], z: a[i + 2], r: a[i + 3] });
  return out;
};

test('sombra no plano: do pé até 2× a altura, afinando', () => {
  const w = arena();
  const st = stamps(w);
  assert(st[0].x === 0 && st[0].z === 0, 'sem sombra de contato');
  const far = Math.min(...st.map((s) => s.x));
  assert(far <= -28 && far >= -33, `ponta da sombra em x=${far}`);
  assert(st[st.length - 1].r < st[0].r, 'não afina para o topo');
});

test('sombra para no muro (não atravessa)', () => {
  const w = arena();
  w.run(paint(-24, -20, -12, 20, 30));
  const st = stamps(w);
  assert(st.every((s) => s.x > -12), `disco dentro/atrás do muro: ${JSON.stringify(st.map((s) => s.x))}`);
  assert(st.length >= 3, 'sumiu a sombra antes do muro');
});

test('sombra desce o degrau e cai mais longe, na altura de baixo', () => {
  const w = arena();
  w.run(paint(-120, -20, -10, 20, -8));
  const st = stamps(w);
  const low = st.filter((s) => s.z === -8);
  assert(low.length > 0, 'nenhum disco no degrau de baixo');
  assert(Math.min(...low.map((s) => s.x)) < -34, 'não caiu mais longe que no plano');
});

test('no pulo a sombra se descola do pé', () => {
  const w = arena();
  const st = stamps(w, 10);
  assert(st.every((s) => s.x <= -4), `ainda há sombra no pé: ${st[0].x}`);
});

test('sol a pino ou noite sem lua: um disco só, na base', () => {
  const w = arena();
  const a = w.get('castShadowStamps(5, 7, 0, 0, 16, 6, { dx: 0, dy: 0, k: 0, strength: 0 })');
  assert.deepStrictEqual(Array.from(a), [5, 7, 0, 6]);
});

// ---------------------------------------------------------------------------
// Sol no terreno: sombra projetada assada nos blocos
// ---------------------------------------------------------------------------
const SUN_EAST_LOW = "{ x: 4000, y: 0, z: 800, strength: 1, key: 'leste' }"; // ~11° de altura, vindo do leste
const castAt = (w, wx, wy, sun = SUN_EAST_LOW) =>
  w.get(`(() => { const g = worldToGrid(${wx}, ${wy}); return computeSunCast(g.mx, g.my, g.mx, g.my, ${sun})[0]; })()`);

test('sol baixo: muro faz sombra do lado oposto ao sol, não do lado dele', () => {
  const w = arena();
  w.run(paint(10, -30, 20, 30, 30));
  assert.strictEqual(castAt(w, 0, 0), 100, 'oeste do muro devia estar na sombra');
  assert.strictEqual(castAt(w, -60, 0), 100, 'sombra curta demais (30u a ~11° ≈ 150u)');
  assert.strictEqual(castAt(w, 40, 0), 0, 'leste do muro (lado do sol) na sombra');
  assert.strictEqual(castAt(w, 0, 60), 0, 'fora da faixa do muro na sombra');
});

test('sol alto no plano: nenhuma sombra', () => {
  const w = arena();
  const n = w.get(`computeSunCast(10, 10, 60, 60, { x: 0, y: 300, z: 3000, strength: 1, key: 'a' }).reduce((a, b) => a + b, 0)`);
  assert.strictEqual(n, 0);
});

test('props barram o sol: casa por inteiro, copa de árvore só em parte; quebrar tira a sombra', () => {
  const w = arena();
  w.run(`addProp('cozy_cabin', 0, 0, { angle: 0 }); addProp('pine_tree', 0, 100, { angle: 0, scale: 1 }); refreshShelter(0); refreshSunOccluders();`);
  const house = castAt(w, -60, 0), tree = castAt(w, -40, 100);
  assert.strictEqual(house, 100, `casa ${house}`);
  assert(tree > 40 && tree < 100, `copa ${tree}`);
  w.run(`props[0].destroyed = true; invalidateShelter(); refreshShelter(0);`);
  assert.strictEqual(castAt(w, -60, 0), 0, 'casa quebrada ainda faz sombra');
});

test('bloco assado com sol: chão na sombra é mais escuro que no sol', () => {
  const w = arena();
  w.run(paint(10, -30, 20, 30, 30));
  const lum = (wx, wy) => w.get(`(() => {
    const g = worldToGrid(${wx}, ${wy});
    const R = bakeRegion(g.mx - 2, g.my - 2, g.mx + 2, g.my + 2, ${SUN_EAST_LOW});
    const i = 0 - Z_MIN, c = R.terrainBufs[i][(g.my - R.tMinY[i]) * R.tW[i] + (g.mx - R.tMinX[i])];
    return (c & 255) + ((c >>> 8) & 255) + ((c >>> 16) & 255);
  })()`);
  const shade = lum(0, 0), sun = lum(60, 0);
  assert(shade < sun * 0.7, `sombra ${shade} vs sol ${sun}`);
});

test('mudou a hora: os blocos visíveis são refeitos com o sol novo', () => {
  const w = arena();
  w.run('setTimeOfDay(9); renderScene();');
  const k1 = w.get('BAKE_SUN.key');
  assert(w.get('_visTiles.length') > 0 && w.get(`_visTiles.every(t => t.sunKey === '${k1}')`));
  // sem Worker: 1 bloco desatualizado a cada 12 quadros
  w.run('setTimeOfDay(15); for (let i = 0; i < 12 * _visTiles.length + 1; i++) renderScene();');
  const k2 = w.get('BAKE_SUN.key');
  assert.notStrictEqual(k1, k2);
  assert(w.get(`_visTiles.every(t => t.sunKey === '${k2}')`), 'bloco ficou com o sol velho');
  w.run('setTimeOfDay(0); SKY.day = 0; renderScene();'); // noite sem lua: luz fixa
  assert.strictEqual(w.get('BAKE_SUN'), null);
});

// ---------------------------------------------------------------------------
// Tinta por objeto: props/personagens na sombra escurecem; névoa pela altura de cada um
// ---------------------------------------------------------------------------
test('objeto na sombra da casa escurece; a casa não faz sombra em si mesma', () => {
  const w = arena();
  w.run(`addProp('cozy_cabin', 0, 0, { angle: 0 }); refreshShelter(0); refreshSunOccluders(); BAKE_SUN = ${SUN_EAST_LOW};`);
  const shaded = w.get('objectSunShade({ x: -70, y: 0, z: 0, r: 6, h: 16 })');
  const lit = w.get('objectSunShade({ x: 70, y: 0, z: 0, r: 6, h: 16 })');
  const house = w.get('objectSunShade({ x: 0, y: 0, z: 0, r: 40, h: 80, prop: props[0] })');
  assert(shaded > 0.3, `na sombra ${shaded}`);
  assert.strictEqual(lit, 0);
  assert.strictEqual(house, 0, `casa sombreando a si mesma: ${house}`);
});

test('sombra guardada no prop é refeita quando o terreno muda (mesmo sol)', () => {
  const w = arena();
  w.run(`addProp('pine_tree', -70, 0, { angle: 0, scale: 1 }); refreshShelter(0); refreshSunOccluders(); BAKE_SUN = ${SUN_EAST_LOW};`);
  const anchor = '{ x: -70, y: 0, z: 0, r: 8, h: 30, prop: props[0] }';
  assert.strictEqual(w.get(`objectSunShade(${anchor})`), 0, 'pinheiro no aberto já sombreado');
  // morro entre o pinheiro e o sol, gravado pelo caminho real do pincel
  w.run(paint(-40, -30, -20, 30, 40));
  w.run('{ const a = worldToGrid(-40, -30), b = worldToGrid(-20, 30); rebakeTerrainDirtyRect(a.mx, a.my, b.mx, b.my); }');
  const after = w.get(`objectSunShade(${anchor})`);
  assert(after > 0.3, `sombra velha guardada no prop: ${after}`);
});

test('névoa: objeto no vale recebe mais véu que no alto do morro', () => {
  const w = arena();
  w.run(paint(40, -20, 80, 20, 30));
  w.run('setWeather({ dewMist: 1 }, 0); recomputeTerrainRange();');
  const m = 'mistParams(-6)';
  const low = w.get(`${m}.at(0)`), high = w.get(`${m}.at(30)`);
  assert(low > 0.2 && high < low * 0.5, `vale ${low} morro ${high}`);
});

test('renderiza dia, noite, amanhecer com névoa, chuva e areia (com props e fogueira)', () => {
  const w = arena();
  w.run(`addProp('campfire', 20, 0); addProp('stone_lantern', -20, 10);`);
  for (const [h, wx] of [[12, '{}'], [0, '{ rain: 1 }'], [6.3, '{ dewMist: 1 }'], [17.8, '{ sandstorm: 1 }'], [3, '{ rain: 0.5, dewMist: 0.5 }']]) {
    w.run(`setTimeOfDay(${h}); setWeather(${wx}, 0); for (let i = 0; i < 20; i++) updatePhysics(1/60); renderScene();`);
  }
  assert(w.get('getEnvironment().weather.rain') === 0.5);
});

let failed = 0;
for (const [st, name, err] of results) {
  console.log(`${st === 'ok' ? '  ok  ' : '  FAIL'}  ${name}${err ? '\n        ' + (err.stack || err) : ''}`);
  if (st !== 'ok') failed++;
}
console.log(`\n${results.length - failed}/${results.length} passaram`);
if (failed) process.exit(1);
console.log('SKY_WEATHER_OK');
