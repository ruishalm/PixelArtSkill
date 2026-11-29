# Legacy / Optional Paradigms (NOT the project default)

> Reference for the `pixel-art-3d` skill. Read [`../SKILL.md`](../SKILL.md) first; the mandatory rules there take precedence.

## 3. Paradigm 2: Pixel-Art Gaussian Splatting (Three.js + Spark) *(Referência Legada / Opcional — NÃO usar por padrão neste repositório)*

Based on `cobanov/pixelart-gaussiansplat` and `siliconjungle/shapeshift-labs-ink-studio`.

### Splats as Surfels
- Each Gaussian splat is flattened into a thin disc (*surfel*) lying flat on a geometry surface.
- The splat's rotation quaternion encodes the surface normal.
- Splat spacing `h` with radius `0.66 h` provides seamless surface coverage without holes.

### The Pixel Shader Post-Process Pipeline
To turn 3D Gaussian splats into hand-crafted pixel art:

1. **Hard Disc Splats (`falloff: 0`)**:
   - Disable Gaussian exponential falloff so splats render as solid discs instead of blurry clouds.
2. **Supersampled Coverage Pass (`ss = 2`)**:
   - Render splats at `2x` the target pixel resolution (4 source samples per art pixel).
   - If at least 2 out of 4 samples are solid (`cov >= 0.5`), the art pixel is treated as solid object; otherwise, it is background.
3. **Palette Snapping by Vote (Eliminates Material Blurring)**:
   - Each solid sample snaps to its nearest palette color.
   - The final art pixel takes the **most voted color** among the 4 samples.
   - *Result*: Pixels on the border between two materials never produce an averaged muddy color.
4. **Shader Ink Silhouette Outline**:
   ```glsl
   int n = int(coverage(cell + vec2(1.0, 0.0)) >= 0.5) +
           int(coverage(cell - vec2(1.0, 0.0)) >= 0.5) +
           int(coverage(cell + vec2(0.0, 1.0)) >= 0.5) +
           int(coverage(cell - vec2(0.0, 1.0)) >= 0.5);
   bool edge = (n > 0 && n < 4); // boundary pixel
   if (edge) {
     col = ink(col); // darker shade of its own color with minimum brightness floor
   }
   ```
5. **OKLab Color Matching for Translucent Light & Haze**:
   - Volumetric sun shafts, halos, and smoke are blended in OKLab color space with a penalty against shifting hue (`hueDir`), ensuring light beams remain warm/golden rather than snapping to greenish or purplish greys.
6. **4x4 Bayer Matrix Ordered Dithering**:
   ```glsl
   float bayer(vec2 p) {
     int i = int(mod(p.x, 4.0)) + int(mod(p.y, 4.0)) * 4;
     float m[16] = float[16](
       0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0,
       3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0
     );
     return (m[i] + 0.5) / 16.0;
   }
   ```

---

## 4. Paradigm 3: Software Depth-Buffered Rasterizer (Pure JS) *(Referência Legada / Opcional — NÃO usar por padrão neste repositório)*

Based on `amirmushichge/pixel-plays`.

### Pure JavaScript Software Engine
- Render into an `ImageData(W, H)` via `Uint32Array(image.data.buffer)`.
- Maintain a separate Z-buffer: `const zb = new Float32Array(W * H)`.
- Canvas resolution: typical `360x280` or `320x240`.
- 30-degree isometric projection:
  ```javascript
  const SIN = 0.5, COS = Math.sqrt(3) / 2, R2 = Math.SQRT2;
  function project(x, y, z) {
    const u = (x - y) / R2, v = (x + y) / R2;
    return {
      sx: OX + u * S,
      sy: OY + (v * SIN - z * COS) * S,
      d: v * COS + z * SIN // depth
    };
  }
  ```

### Hue-Shifted Color Ramps
Never shade with pure black or white. Shift hue dynamically:
- **Shadows**: Drift toward cool violet (`COOL = [46, 38, 84]`).
- **Highlights**: Drift toward warm golden yellow (`WARM = [255, 232, 180]`).

### Depth-Buffer Edge Shading
Calculate pixel-art silhouettes and rim lights directly from the depth buffer without costly edge-detection post-filters:
- If a pixel borders an empty background or the ground plane, darken its own silhouette (`tint(i, 0.68, 0.66, 0.76)`).
- If a pixel is in front of another 3D object on the top/left, give it a 1px warm rim highlight (`WARM` mix).

### Stepped Animation Rate (Simulated Hand-Crafted Feel)
- Run wind sway, foliage flutter, and character bobs at **8 FPS** (`const WIND_FPS = 8`).
- Stepped discrete movement feels hand-drawn and stops mathematical floating smoothness from ruining the pixel aesthetic.

### Platform-Aware Character AI & Spatial Confinement
- **Platform Attachment**: Elevating characters to surface heights (`liftZ = 21` for desks, `liftZ = 61.5` for shelves) while tracking local coordinates (`offX, offY`) so rotating/moving furniture moves occupants seamlessly.
- **Sleep & Rest Loops**: Grounded/elevated resting states (`cat.deskSleepTimer`) ensuring characters placed on surfaces loaf and sleep for an authentic period before choosing to jump down.
- **Avian Shelf Brooding**: Larger birds (Popó) can flutter up to high book shelves to brood (`state = 'brood'`) between props, then flutter down to floor level.
- **Baby Spatial Confinement ("Sanzando sem Cair")**: Vulnerable baby characters (e.g., Pintinho Piu) are strictly clamped to platform bounds (`constrainToDesk`, `constrainToShelf`) and never jump down autonomously, wandering safely within perimeter limits.

### Headwear Anatomy & The "Walking Hat" Chick
- **Cranial Anchor Alignment**: Hats must never sit on ear tips. Anchor hats to the skull/forehead crown between ears (`headZ - 2.8`).
- **Avian Comb Offsets**: For animals with combs or crests, tilt hats slightly (~0.18 rad) beside the comb.
- **Oversized Walking Disguise**: Baby chicks wearing oversized hats become a walking hat: the hat model covers the chick with ~88% opacity (showing the warm yellow body inside), while 2 little stick feet waddle underneath and shiny eyes + orange beak peek out from under the front brim.

### Multi-Room Architectural Blueprints & Character Migration
- **Blueprint Modal ("Modalzinho")**: 2D architectural blueprint map with grid paper styling (`blueprint-container`), displaying connected room cards with live presence indicator ("📍 Você está aqui") and persistent character badges (`🐱 🐔 🐥`).
- **Seamless Character Migration**: When transitioning between rooms (either via door click or blueprint modal), characters turn towards the door with happy speech bubbles ("Nya~!", "Có có!", "Piu piu!"), little floating heart bursts, and smooth camera wipe/fade transitions, appearing naturally at the threshold of the next room.
- **Cozy Wall Harmonization**: Placing a door and window on the same wall side-by-side (e.g. Garden Door with glass panes and sunny garden window with flowerbox and animated butterfly) preserves natural lighting continuity, room depth, and architectural believability.
- **Living Room Micro-Interactions**: Sofas allow loafing/sleeping cats with custom nap timers, coffee tables provide sitting/perching surfaces, and tall multi-tier bookshelves offer high roosting spots for adult birds, while strictly confining baby chicks to the safe cushion/table surface.

---
