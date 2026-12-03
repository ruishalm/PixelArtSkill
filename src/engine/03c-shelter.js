    // =========================================================================
    // ABRIGO: o que cobre cada ponto do céu (telhados, copas de árvore, guarda-sóis, teto de caverna).
    // Índice espacial refeito da lista de props (O(props), a cada 0,25 s ou quando a lista muda): robusto
    // a qualquer jeito de criar/quebrar/remover prop. A chuva para no telhado e a umidade da física só
    // sobe na parte descoberta. Jogos consultam shelterAt(x, y, z) (ex.: NPC correndo para a varanda).
    //   prop.roof = { r, cover, top }  força uma cobertura (círculo) · prop.noShelter = true  não cobre
    // =========================================================================
    const SHELTER_BUCKET = 32;      // lado do balde do índice (u)
    const SHELTER_TREE_COVER = 0.7; // fração da chuva que uma copa segura
    const SHELTER_EAVE = 3;         // beiral além da parede da casa (u)
    const SHELTER_REFRESH = 0.25;   // s
    let shelterIndex = new Map();
    let shelterPropsLen = -1;
    let shelterAge = Infinity;

    // força a reconstrução na próxima consulta (prop quebrado/removido)
    function invalidateShelter() { shelterAge = Infinity; }

    function propRoofShape(p) {
      if (p.destroyed || p.noShelter) return null;
      if (p.roof) {
        return { kind: 'circle', cx: p.wx, cy: p.wy, r: p.roof.r, top: p.roof.top ?? p.topZ, cover: p.roof.cover ?? 1 };
      }
      const sc = p.solidCollider;
      if (sc && sc.shape === 'box' && !sc.disabled) {
        const hw = sc.halfW + SHELTER_EAVE, hd = sc.halfD + SHELTER_EAVE;
        return {
          kind: 'box', cx: sc.wx, cy: sc.wy, ca: Math.cos(-(sc.angle || 0)), sa: Math.sin(-(sc.angle || 0)),
          hw, hd, r: Math.hypot(hw, hd), top: sc.baseZ + sc.colH, cover: 1
        };
      }
      const meta = PROP_COLLIDER_META[p.modelKey];
      if (!meta || !meta.shadowR || meta.h * (p.scale || 1) < 24) return null;
      return {
        kind: 'circle', cx: p.wx, cy: p.wy, r: meta.shadowR * (p.scale || 1) * 0.75, top: p.topZ,
        cover: FOLIAGE_META[p.modelKey] ? SHELTER_TREE_COVER : 1
      };
    }

    const shelterKey = (bx, by) => (bx + 32768) * 65536 + (by + 32768);
    function rebuildShelterIndex() {
      shelterIndex = new Map();
      for (const p of props) {
        const s = propRoofShape(p);
        if (!s) continue;
        const bx0 = Math.floor((s.cx - s.r) / SHELTER_BUCKET), bx1 = Math.floor((s.cx + s.r) / SHELTER_BUCKET);
        const by0 = Math.floor((s.cy - s.r) / SHELTER_BUCKET), by1 = Math.floor((s.cy + s.r) / SHELTER_BUCKET);
        for (let by = by0; by <= by1; by++) {
          for (let bx = bx0; bx <= bx1; bx++) {
            const k = shelterKey(bx, by);
            let list = shelterIndex.get(k);
            if (!list) { list = []; shelterIndex.set(k, list); }
            list.push(s);
          }
        }
      }
      shelterPropsLen = props.length;
      shelterAge = 0;
    }
    function refreshShelter(dt) {
      shelterAge += dt;
      if (props.length !== shelterPropsLen || shelterAge > SHELTER_REFRESH) rebuildShelterIndex();
    }

    function roofContains(s, x, y) {
      const dx = x - s.cx, dy = y - s.cy;
      if (s.kind === 'circle') return dx * dx + dy * dy <= s.r * s.r;
      const lx = dx * s.ca - dy * s.sa, ly = dx * s.sa + dy * s.ca;
      return Math.abs(lx) <= s.hw && Math.abs(ly) <= s.hd;
    }

    // Cobertura mais forte acima da altura z no ponto (x, y): { top, cover } ou null
    function roofAt(x, y, z = -Infinity) {
      if (props.length !== shelterPropsLen || shelterAge > SHELTER_REFRESH) rebuildShelterIndex();
      const list = shelterIndex.get(shelterKey(Math.floor(x / SHELTER_BUCKET), Math.floor(y / SHELTER_BUCKET)));
      if (!list) return null;
      let best = null;
      for (const s of list) {
        if (s.top <= z || !roofContains(s, x, y)) continue;
        if (!best || s.cover > best.cover || (s.cover === best.cover && s.top > best.top)) best = s;
      }
      return best;
    }

    // 0 = céu aberto, 1 = coberto (telhado ou dentro de caverna). Sem z: chão do ponto.
    function shelterAt(x, y, z) {
      const c = getCellAt(x, y);
      const zz = z === undefined ? (c ? c.h : 0) : z;
      if (c && c.hasCave && zz < c.caveCeil) return 1;
      const r = roofAt(x, y, zz);
      return r ? r.cover : 0;
    }
