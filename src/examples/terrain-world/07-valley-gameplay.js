    // =========================================================================
    // VALE FELINO: REGRAS DO JOGO SOBRE OS EVENTOS DA ENGINE
    // Falas do gato, HUD, biomas descobertos, peixes, correnteza do rio e pétalas.
    // =========================================================================

    // ---- Correnteza: rio por segmentos, poço da cachoeira e dreno no mar sul ----
    setWaterFlowFallback((wx, wy, c, shallowScale) => {
      let drainFactor = 1.0;
      if (wy >= 740) {
        const t = Math.max(0, Math.min(1, (wy - 740) / 220));
        drainFactor = 1 - t * t * (3 - 2 * t);
        if (drainFactor <= 0.001) return null;
      }

      if (wx >= 130 && wx <= 280 && wy >= -540 && wy <= -450) {
        const vx = -34 * drainFactor * shallowScale;
        const vy = 4 * drainFactor * shallowScale;
        return { vx, vy, speed: Math.hypot(vx, vy) };
      }

      let bestD2 = Infinity;
      let bestTx = 0, bestTy = 1;
      for (let i = 0; i < RIVER_SEGMENTS.length; i++) {
        const seg = RIVER_SEGMENTS[i];
        const t = seg.len2 > 0
          ? Math.max(0, Math.min(1, ((wx - seg.ax) * seg.dx + (wy - seg.ay) * seg.dy) / seg.len2))
          : 0;
        const px = seg.ax + seg.dx * t;
        const py = seg.ay + seg.dy * t;
        const d2 = (wx - px) * (wx - px) + (wy - py) * (wy - py);
        if (d2 < bestD2) {
          bestD2 = d2;
          bestTx = seg.tx;
          bestTy = seg.ty;
        }
      }
      if (bestD2 > 64 * 64) return null;
      const speed = 26 * drainFactor * shallowScale;
      return { vx: bestTx * speed, vy: bestTy * speed, speed };
    });

    // ---- Falas e tutorial ----
    onEngine('keydown', (e) => { if (e.code === 'KeyM') triggerMeow(); });
    onEngine('blocked', (e) => {
      if (e.reason === 'water') playerSay('Miau! Água não! 💦', 95);
      else if (e.reason === 'high') playerSay('Muito alto! (>2×H) 😿', 95);
    });
    onEngine('fellOut', (e) => {
      if (e.overVoid) playerSay('Caí no abismo! 🌀', 110);
      else if (e.inWater) playerSay('Splash! De volta à margem! 💦', 110);
    });
    onEngine('wade', () => guideSpeak('shallow_wade', 'Partindo a correnteza! 🌊', 125));
    onEngine('pickedUp', () => playerSay('Peguei!', 70));
    onEngine('toolEquipped', (e) => {
      const label = TOOLS_META[e.toolId].label;
      const btnTool = document.getElementById('btnTool');
      if (btnTool) btnTool.textContent = label;
      if (!e.quiet) playerSay('Equipado: ' + label, 95);
    });
    onEngine('debrisSplash', (e) => {
      if (Math.hypot(e.drop.x - player.x, e.drop.y - player.y) < 140) {
        guideSpeak('archimedes', 'Eureka! A água desloca! 🛁', 135);
      }
    });
    onEngine('propCrumbled', (e) => {
      if (e.prop.isDamBoulder) guideSpeak('dam_broken', 'Fluxo liberado! 💧', 120);
    });
    onEngine('granular', (e) => {
      guideSpeak('granular', e.mat === MAT_SAND ? 'Areia fofa! Ângulo de repouso! ⏳' : 'Neve fofa no pico! ❄️', 130);
    });
    onEngine('fireBurn', () => playerSay('Ai! Quente! 🔥', 110));
    let warmthSpeakCd = 0;
    onEngine('fireNear', (e) => {
      if (e.dist >= 10.5 && e.dist < 26) {
        if (!guideSpeak('warm_near', 'Quentinho! 🔥', 100) && warmthSpeakCd <= 0 && !player.speech) {
          warmthSpeakCd = 14;
          playerSay('Quentinho! 🔥', 90);
        }
      } else if (e.dist >= 26) {
        guideSpeak('warm_far', 'Já sinto calor daqui! 🌡️', 110);
      }
    });

    // ---- Peixes dourados ----
    onEngine('collect', (e) => {
      const f = e.item;
      playerSay(`Peixinho! (${e.collected}/${e.total}) 🐟✨`, 135);
      spawnParticles(f.wx, f.wy, f.baseZ + 6, 16, ['#FBBF24', '#FEF08A', '#F97316', '#FFFFFF'], 44);
    });

    // ---- HUD: biomas, contadores e sensor de obstáculo ----
    const visitedBiomes = new Set(['vila']);
    let toastTimer = null;
    function showBiomeToast(name) {
      const el = document.getElementById('biomeToast');
      if (!el) return;
      el.textContent = `🗺️ Descoberto: ${name}!`;
      el.classList.add('show');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
    }

    function obstacleLabel(kind, dz) {
      switch (kind) {
        case 'limit': return '⛔ Limite do Vale';
        case 'railing': return '🪵 Corrimão da Ponte';
        case 'water': return '💧 Água Intransponível';
        case 'lowCave': return '⛔ Caverna Muito Baixa';
        case 'wall': return '🏠 Parede / Estrutura';
        case 'solid': return '🌲 Obstáculo Sólido';
        case 'shallow': return '💧 Água Rasa (Molhando as Patas!)';
        case 'ramp': return '✅ Rampa Suave (≤0.35H)';
        case 'step': return `🦘 Degrau ${Math.round(dz)}u — Espaço p/ Pular!`;
        case 'cliff': return `⛔ Paredão ${Math.round(dz)}u (> 2×H)`;
        default: return '✅ Caminho Livre';
      }
    }

    const hud = {
      fish: document.getElementById('fishCounter'),
      biomes: document.getElementById('biomeCounter'),
      biome: document.getElementById('biomeLabel'),
      elev: document.getElementById('statElev'),
      obstacle: document.getElementById('statObstacle')
    };

    let floatingSpawnAccum = 0;
    onEngine('update', (e) => {
      const { dt, cell } = e;
      if (warmthSpeakCd > 0) warmthSpeakCd = Math.max(0, warmthSpeakCd - dt);

      if (cell && cell.biomeKey && !visitedBiomes.has(cell.biomeKey)) {
        visitedBiomes.add(cell.biomeKey);
        sfxDiscover();
        showBiomeToast(cell.biome);
      }

      const fishTotal = collectibles.length;
      const fishGot = collectibles.reduce((n, f) => n + (f.collected ? 1 : 0), 0);
      if (hud.fish) hud.fish.textContent = `🐟 ${fishGot} / ${fishTotal}`;
      if (hud.biomes) hud.biomes.textContent = `🗺️ ${visitedBiomes.size} / ${BIOME_KEYS.length}`;
      if (hud.biome) hud.biome.textContent = cell && cell.biome ? cell.biome : 'Vale Felino';
      if (hud.elev) hud.elev.textContent = `Chão: Z=${Math.round(player.groundZ)} | Gato: Z=${Math.round(player.z)}`;
      if (hud.obstacle) {
        hud.obstacle.textContent = obstacleLabel(player.obstacleKind, player.obstacleDz);
        hud.obstacle.className = 'obstacle-chip obs-' + player.obstacleHint;
      }

      // Pétalas flutuando do poço da cachoeira e pela correnteza do rio até o dreno no mar sul
      floatingSpawnAccum += dt;
      const nearWaterfall = Math.hypot(camX - 232, camY + 495) < 480;
      const spawnInterval = nearWaterfall ? 0.28 : 0.55;
      if (floatingSpawnAccum >= spawnInterval) {
        floatingSpawnAccum = 0;
        if (floatingItems.length < 64) {
          spawnFloatingPetal(232 + (Math.random() - 0.5) * 14, -495 + (Math.random() - 0.5) * 14, null, -2);
          if (Math.hypot(camX - 118, camY - 220) < 420) {
            spawnFloatingPetal(134 + (Math.random() - 0.5) * 32, 165 + (Math.random() - 0.5) * 14, null, -2);
          }
          if (Math.hypot(camX - 132, camY + 80) < 420) {
            spawnFloatingPetal(126 + (Math.random() - 0.5) * 32, -130 + (Math.random() - 0.5) * 14, null, -2);
          }
        }
      }
      // o dreno sul engole pétalas e troncos que descem o rio
      for (const f of floatingItems) if (f.y > 820) f.life -= dt * 1.2;
      for (const dr of debrisDrops) if (dr.inWater && dr.y > 860) dr.life = Math.min(dr.life, 0.5);
    });

    // ---- Ganchos de debug/teste específicos do vale ----
    Object.assign(window.__TERRAIN_DEBUG__, {
      getFishes: () => collectibles,
      getVisitedBiomes: () => Array.from(visitedBiomes),
      getWaterfallSplitStats: () => getWaterfallSplitStats(),
      getRuinsCoords: () => ({
        approachSouth: { wx: -285, wy: 562, z: getHeightAt(-285, 562) },
        monoliths: [
          { name: 'A', wx: -420, wy: 495, halfW: 30, halfD: 26, targetZ: 6,  topZ: getHeightAt(-420, 495), southApproach: { wx: -420, wy: 562, z: getHeightAt(-420, 562) } },
          { name: 'B', wx: -285, wy: 495, halfW: 30, halfD: 26, targetZ: 16, topZ: getHeightAt(-285, 495), southApproach: { wx: -285, wy: 562, z: getHeightAt(-285, 562) } },
          { name: 'C', wx: -150, wy: 495, halfW: 30, halfD: 26, targetZ: 32, topZ: getHeightAt(-150, 495), southApproach: { wx: -150, wy: 562, z: getHeightAt(-150, 562) } },
          { name: 'D', wx: -15,  wy: 495, halfW: 30, halfD: 26, targetZ: 48, topZ: getHeightAt(-15,  495), southApproach: { wx: -15,  wy: 562, z: getHeightAt(-15,  562) } }
        ]
      })
    });
