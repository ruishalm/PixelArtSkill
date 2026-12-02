    // =========================================================================
    // 3DISH — PLAYER: jogo exportado (.html / .zip). Roda depois de todos os módulos (grupos, flora, regras),
    // carrega o jogo embutido (window.__STUDIO_BOOT__) e entra direto em modo jogar, sem interface de edição.
    // =========================================================================
    (function initPlayerBoot() {
      const S = window.__STUDIO__;
      const data = window.__STUDIO_BOOT__;
      if (!S || !data || !S.game) return;
      document.body.classList.add('player', 'play-only');
      document.body.classList.remove('in-modeler', 'home-open');
      const hv = document.getElementById('homeView'); if (hv) hv.hidden = true;
      document.getElementById('modelerView')?.classList.remove('show');
      const ws = document.querySelector('.workspace');
      if (ws) ws.style.display = 'flex';
      const veil = document.createElement('div');
      veil.className = 'player-veil';
      veil.textContent = 'Carregando…';
      document.body.appendChild(veil);
      S.game.loadAny(data).then(() => {
        if (S.maps) S.maps.goStart(); // o jogo começa no mapa marcado como início
        document.getElementById('btnModeTest').click();
        window.dispatchEvent(new Event('resize'));
        S.player = { ready: true };
        if (S.gameApi) S.gameApi.start();
      }).catch((err) => {
        console.error(err);
        veil.textContent = 'Não foi possível abrir o jogo: ' + err.message;
        return Promise.reject(err);
      }).then(() => veil.remove(), () => {});
    })();
