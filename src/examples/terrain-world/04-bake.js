    // =========================================================================
    // VALE FELINO: PRÉ-COZIMENTO DAS FATIAS DO TERRENO + MINIMAPA
    // =========================================================================
    bakeTerrainSlices();
    bakeMinimapBase();
    STARTUP_MS = Math.round((performance.now() - STARTUP_T0) * 10) / 10;
