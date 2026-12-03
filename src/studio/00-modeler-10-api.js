    // =========================================================================
    // MODELADOR VOXEL — ABAS Mundo <-> Modelador, API window.StudioModeler e modelo inicial
    // Os arquivos 00-modeler-*.js rodam em ordem e dividem o mesmo escopo global (como os da engine).
    // =========================================================================
    // ---------- Abas Mundo <-> Modelador ----------
    const workspace = document.querySelector('.workspace');
    const tabW = document.getElementById('btnTabWorld');
    const tabM = document.getElementById('btnTabModeler');
    tabW.addEventListener('click', () => {
      view.classList.remove('show');
      document.body.classList.remove('in-modeler');
      workspace.style.display = 'flex';
      window.dispatchEvent(new Event('resize')); // destaque das abas: 05-studio-topbars.js
    });
    tabM.addEventListener('click', () => {
      workspace.style.display = 'none';
      view.classList.add('show');
      document.body.classList.add('in-modeler');
      drawEdit();
      drawAll2d();
    });

    // ---------- API para o Studio de Mundo ----------
    window.StudioModeler = {
      exportAssets: () => customAssets.map((a) => ({ ...a })),
      loadModelIntoEditor,
      dressCharacter,
      // usados pelo importador de sprites (00b-sprite-import.js)
      resize: (n) => { newVolume(n); drawEdit(); if (typeof drawAll2d === 'function') drawAll2d(); return N; },
      setPalette: (list) => { pal = list.slice(0, 36); curColor = Math.min(Math.max(1, curColor), pal.length - 1); renderPalette(); },
      pushUndo: () => pushUndo(),
      refresh: () => { voxCache = null; handEdited = true; renderPalette(); drawEdit(); if (typeof drawAll2d === 'function') drawAll2d(); },
      setNameKind: (name, kind) => { const nEl = document.getElementById('mName'); if (nEl && name) nEl.value = name; if (kind) setUiKindAndName(kind); editingKey = null; lastGen = null; },
      say: (t, ok) => say(t, ok),
      computeEDT2D: (buf) => computeEDT2D(buf),
      computeEDT2DBrute: (buf) => computeEDT2DBrute(buf),
      GRID_MIN,
      GRID_MAX,
      GRID_HARD_MAX,
      HOUSE_ROOFS,
      HOUSE_WALLS,
      HOUSE_ROOFMATS,
      HOUSE_TOWER_ROOFS,
      isCharBase,
      isCharEquip,
      CHAR_PART_NAMES: ['body', 'hair', 'hat', 'back', 'hands'],
      currentKey: () => 'custom_' + slug((document.getElementById('mName').value || '').trim() || 'modelo'),
      clearAssets,
      importAssets: (list) => { (list || []).forEach((a) => { try { registerAsset(a); } catch (e) { console.error(e); } }); },
      registerAsset,
      generateCharacter,
      generateModularProp,
      generateProcProp,
      generateModularTree,
      bakeTrees,
      bakeGen: bakeTrees,
      registerModelMeta,
      interactPointsOf,
      PROP_SUBTYPES,
      convert2dTo3d,
      load2dPreset,
      get2dBuffers: () => ({ front2D, side2D, top2D }),
      setViewMode, buildFromViews,
      importMeshFiles,
      getPalette: () => pal,
      getSize: () => N,
      getVol: () => vol,
      getZ: () => curZ,
      setZ,
      setTool: (t) => { tool = t; },
      applyCell: (x, y) => applyTool({ x, y }),
      getPreviewZoom: () => previewZoom,
      setPreviewZoom,
      getEditZoom: () => editZoom,
      setEditZoom,
      getEditPan: () => ({ x: editPanX, y: editPanY }),
      cellAt
    };

    // modelo inicial: uma "caixa de madeira" simples para o usuário ver o fluxo funcionando
    newVolume(24);
    for (let z = 0; z < 8; z++) for (let y = 8; y < 16; y++) for (let x = 8; x < 16; x++) {
      const edge = (x === 8 || x === 15 || y === 8 || y === 15);
      vol[z][y * N + x] = edge || z === 0 || z === 7 ? 7 : 6;
    }
    renderPalette();
    drawEdit();
    drawAll2d();
