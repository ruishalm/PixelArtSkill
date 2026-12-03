    // =========================================================================
    // VALE FELINO: CACHOEIRA DA PEDRA (Virtual Pipe shallow water 40×26, WF_CELL=4)
    // Região fixa do mapa: fonte a montante de (278, -495), represa (isDamBoulder) e poço com dreno.
    // =========================================================================
    const WF_W = 40, WF_H = 26, WF_CELL = 4;
    const WF_X0 = 208, WF_Y0 = -545;
    const wfH = new Float32Array(WF_W * WF_H);
    const wfBedZ = new Float32Array(WF_W * WF_H);
    const wfBlockH = new Float32Array(WF_W * WF_H);
    const wfFL = new Float32Array(WF_W * WF_H);
    const wfFR = new Float32Array(WF_W * WF_H);
    const wfFT = new Float32Array(WF_W * WF_H);
    const wfFB = new Float32Array(WF_W * WF_H);

    const damBoulder = () => props.find((p) => p.isDamBoulder) || null;

    function rebuildWaterfallBlocks() {
      wfBlockH.fill(0);
      for (let iy = 0; iy < WF_H; iy++) {
        const wy = WF_Y0 + (iy + 0.5) * WF_CELL;
        for (let ix = 0; ix < WF_W; ix++) {
          const wx = WF_X0 + (ix + 0.5) * WF_CELL;
          const idx = iy * WF_W + ix;
          const h = getHeightAt(wx, wy);
          wfBedZ[idx] = h !== null ? Math.max(-2, h) : 0;
          if (wx >= 250 && Math.abs(wy + 495) > 17.5) {
            wfBlockH[idx] = 48;
          }
        }
      }
      for (let i = 0; i < props.length; i++) {
        const p = props[i];
        if (p.destroyed || (p.destr && p.destr.chopped)) continue;
        if (p.wx < WF_X0 - 16 || p.wx > WF_X0 + WF_W * WF_CELL + 16) continue;
        if (p.wy < WF_Y0 - 16 || p.wy > WF_Y0 + WF_H * WF_CELL + 16) continue;
        const meta = PROP_COLLIDER_META[p.modelKey] || { r: 6 };
        const obsR = p.isDamBoulder ? 10.8 : ((meta.r || 6) * (p.scale || 1) + 0.4);
        for (let iy = 0; iy < WF_H; iy++) {
          const wy = WF_Y0 + (iy + 0.5) * WF_CELL;
          for (let ix = 0; ix < WF_W; ix++) {
            const wx = WF_X0 + (ix + 0.5) * WF_CELL;
            if (Math.hypot(wx - p.wx, wy - p.wy) <= obsR) {
              const idx = iy * WF_W + ix;
              wfBlockH[idx] = Math.max(wfBlockH[idx], 24);
              wfH[idx] = 0;
              wfFL[idx] = wfFR[idx] = wfFT[idx] = wfFB[idx] = 0;
            }
          }
        }
      }
    }

    function stepWaterfallSim(dtSim = 1 / 30, emitEffects = true) {
      const substeps = 3;
      const dtSub = dtSim / substeps;
      const pipeAccel = 160.0 / WF_CELL;
      const damp = 0.92;

      for (let sub = 0; sub < substeps; sub++) {
        // 1. Inflow source upstream of (278, -495)
        for (let iy = 8; iy <= 16; iy++) {
          const row = iy * WF_W;
          for (let ix = 22; ix <= 28; ix++) {
            const idx = row + ix;
            if (wfBlockH[idx] === 0) {
              wfH[idx] = Math.min(7.5, wfH[idx] + 72.0 * dtSub);
            }
          }
        }

        // 2. Virtual Pipe accelerations + depth-proportional Chézy cap + mass-preserving scaling
        for (let iy = 0; iy < WF_H; iy++) {
          const row = iy * WF_W;
          for (let ix = 0; ix < WF_W; ix++) {
            const idx = row + ix;
            const hCell = wfH[idx];
            if (wfBlockH[idx] > 0 || hCell <= 1e-5) {
              wfFL[idx] = wfFR[idx] = wfFT[idx] = wfFB[idx] = 0;
              continue;
            }
            const Hc = wfBedZ[idx] + hCell;
            const cap = Math.min(32.0, hCell * 7.2);
            const wxCell = WF_X0 + (ix + 0.5) * WF_CELL;
            const steepDrop = (ix > 0 && (wfBedZ[idx] - wfBedZ[idx - 1]) >= 1.5) || (wxCell < 273);
            const latGain = steepDrop ? 0.025 : 1.0;
            const latDamp = steepDrop ? 0.45 : damp;
            let fL = 0, fR = 0, fT = 0, fB = 0;
            if (ix > 0 && wfBlockH[idx - 1] === 0) {
              fL = Math.min(cap, Math.max(0, wfFL[idx] * damp + dtSub * pipeAccel * (Hc - (wfBedZ[idx - 1] + wfH[idx - 1]))));
            }
            if (ix < WF_W - 1 && wfBlockH[idx + 1] === 0) {
              fR = Math.min(cap, Math.max(0, wfFR[idx] * damp + dtSub * pipeAccel * (Hc - (wfBedZ[idx + 1] + wfH[idx + 1]))));
            }
            if (iy > 0 && wfBlockH[idx - WF_W] === 0) {
              fT = Math.min(cap, Math.max(0, wfFT[idx] * latDamp + dtSub * pipeAccel * latGain * (Hc - (wfBedZ[idx - WF_W] + wfH[idx - WF_W]))));
            }
            if (iy < WF_H - 1 && wfBlockH[idx + WF_W] === 0) {
              fB = Math.min(cap, Math.max(0, wfFB[idx] * latDamp + dtSub * pipeAccel * latGain * (Hc - (wfBedZ[idx + WF_W] + wfH[idx + WF_W]))));
            }

            const sumOut = fL + fR + fT + fB;
            if (sumOut * dtSub > hCell && sumOut > 1e-6) {
              const K = hCell / (sumOut * dtSub);
              fL *= K; fR *= K; fT *= K; fB *= K;
            }
            wfFL[idx] = fL;
            wfFR[idx] = fR;
            wfFT[idx] = fT;
            wfFB[idx] = fB;
          }
        }

        // 3. Conservative depth update + plunge pool drain (wx < 245) & live impact foam
        for (let iy = 0; iy < WF_H; iy++) {
          const wy = WF_Y0 + (iy + 0.5) * WF_CELL;
          const row = iy * WF_W;
          for (let ix = 0; ix < WF_W; ix++) {
            const idx = row + ix;
            if (wfBlockH[idx] > 0) {
              wfH[idx] = 0;
              continue;
            }
            const inL = ix > 0 ? wfFR[idx - 1] : 0;
            const inR = ix < WF_W - 1 ? wfFL[idx + 1] : 0;
            const inT = iy > 0 ? wfFB[idx - WF_W] : 0;
            const inB = iy < WF_H - 1 ? wfFT[idx + WF_W] : 0;
            let nextH = wfH[idx] + dtSub * ((inL + inR + inT + inB) - (wfFL[idx] + wfFR[idx] + wfFT[idx] + wfFB[idx]));
            if (nextH < 1e-5) nextH = 0;

            const wx = WF_X0 + (ix + 0.5) * WF_CELL;
            if (emitEffects && sub === substeps - 1 && wx >= 240 && wx <= 250 && nextH > 0.18) {
              if (Math.hypot(camX - wx, camY - wy) < 460 && particles.length < 220 && Math.random() < 0.22) {
                spawnParticles(
                  wx + (Math.random() - 0.5) * 3,
                  wy + (Math.random() - 0.5) * 3,
                  0.4, 1, ['#E0F2FE', '#FFFFFF', '#7DD3FC'], 16,
                  { grav: 75, vz: 14 + Math.random() * 12, life: 0.48 }
                );
              }
            }
            if (wx < 245 && nextH > 0) {
              const drain = nextH * Math.min(1, 12.0 * dtSub);
              nextH -= drain;
              if (emitEffects && sub === substeps - 1 && drain > 0.015) {
                injectWaterRipple(wx, wy, Math.min(1.3, drain * 2.2), 1);
              }
            }
            wfH[idx] = nextH;
          }
        }
      }
    }

    function getWaterfallSplitStats() {
      let nSum = 0, nCnt = 0;
      let cSum = 0, cCnt = 0;
      let sSum = 0, sCnt = 0;
      let totalVolume = 0;

      for (let iy = 0; iy < WF_H; iy++) {
        const wy = WF_Y0 + (iy + 0.5) * WF_CELL;
        const row = iy * WF_W;
        for (let ix = 0; ix < WF_W; ix++) {
          const idx = row + ix;
          const d = wfH[idx];
          totalVolume += d * WF_CELL * WF_CELL;
          const wx = WF_X0 + (ix + 0.5) * WF_CELL;
          if (wx >= 252 && wx <= 268) {
            if (wy >= -515 && wy < -499) {
              nSum += d; nCnt++;
            } else if (wy >= -499 && wy <= -491) {
              cSum += d; cCnt++;
            } else if (wy > -491 && wy <= -475) {
              sSum += d; sCnt++;
            }
          }
        }
      }

      return {
        damIntact: Boolean(damBoulder() && !damBoulder().destroyed && !(damBoulder().destr && damBoulder().destr.chopped)),
        northBranchDepth: nCnt > 0 ? nSum / nCnt : 0,
        southBranchDepth: sCnt > 0 ? sSum / sCnt : 0,
        centerDownstreamDepth: cCnt > 0 ? cSum / cCnt : 0,
        totalVolume
      };
    }

    // Colunas e cortinas da cachoeira simulada, desenhadas camada a camada pela engine
    onEngine('renderSlice', (e) => {
      const { z } = e;
      if (e.maxVisWx < WF_X0 || e.minVisWx > WF_X0 + WF_W * WF_CELL || e.maxVisWy < WF_Y0 || e.minVisWy > WF_Y0 + WF_H * WF_CELL) return;
      if (z >= -2 && z <= 50) {
        lowCtx.save();
        lowCtx.translate(LOW_W / 2, LOW_H / 2 + 16 - (z - camZ));
        lowCtx.scale(1, squash);
        lowCtx.rotate(turn);
        lowCtx.scale(VOX, VOX);
        lowCtx.translate(-camX / VOX, -camY / VOX);
        const wfCellVox = WF_CELL / VOX;
        const streakTick = Math.floor(fluidTime * 10);
        for (let iy = 0; iy < WF_H; iy++) {
          const row = iy * WF_W;
          const laneOff = ((iy * 13) ^ (iy >> 1)) & 3;
          for (let ix = 0; ix < WF_W; ix++) {
            const idx = row + ix;
            const d = wfH[idx];
            if (d <= 0.12) continue;
            const bed = wfBedZ[idx];
            let minNb = bed;
            if (ix > 0 && wfBedZ[idx - 1] < minNb) minNb = wfBedZ[idx - 1];
            if (ix < WF_W - 1 && wfBedZ[idx + 1] < minNb) minNb = wfBedZ[idx + 1];
            if (iy > 0 && wfBedZ[idx - WF_W] < minNb) minNb = wfBedZ[idx - WF_W];
            if (iy < WF_H - 1 && wfBedZ[idx + WF_W] < minNb) minNb = wfBedZ[idx + WF_W];
            const zTop = Math.min(50, Math.round(bed + Math.min(2.0, Math.max(0.8, d))));
            const zBot = Math.max(Z_MIN, Math.round(Math.min(bed - 1, minNb)));
            if (z < zBot || z > zTop) continue;
            const isTop = (z === zTop);
            const isDrop = (bed - minNb) > 2;
            const alpha = Math.min(0.94, Math.max(0.28, (d - 0.10) / 0.45));
            const colOff = (ix * 5 + iy * 3) & 3;
            const foam = (d > 0.22) && (isTop
              ? ((d > 0.65 && (((ix + streakTick + laneOff) % 6) === 0)) || isDrop)
              : ((((z + streakTick + colOff) % 4) === 0) || z <= 1));
            lowCtx.fillStyle = foam
              ? `rgba(224, 242, 254, ${alpha.toFixed(2)})`
              : (isTop ? `rgba(103, 232, 249, ${alpha.toFixed(2)})` : `rgba(56, 189, 248, ${alpha.toFixed(2)})`);
            lowCtx.fillRect((WF_X0 + ix * WF_CELL) / VOX, (WF_Y0 + iy * WF_CELL) / VOX, wfCellVox, wfCellVox);
          }
        }
        lowCtx.restore();
      }
    });

    onEngine('fixedStep', (e) => stepWaterfallSim(e.dt, true));
    onEngine('propCrumbled', () => rebuildWaterfallBlocks());
