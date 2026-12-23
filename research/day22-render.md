# Day 22 — Pocket ecosystem: three.js realism & performance spec

Research for the day-22 entry (dusty basement shelf, five mason-jar ant colonies,
500–1500 instanced ants, 60 fps desktop). Target stack: **three.js r187/r188 era,
WebGLRenderer, vite 8, TypeScript**. Every r18x-specific claim below was verified
against the r187 source in `advent-of-slop-14-backseat-driver/node_modules/three`
(v0.187.0) or the official migration guide, unless marked "knowledge".

Sources are cited inline as [S#] and collected at the bottom.

---

## 0. Version facts & r18x gotchas (read first)

These change what is even possible; they are the difference between a plan that
builds and one that doesn't.

| Fact | Version | Why it matters here |
|---|---|---|
| `scene.environmentIntensity` **overrides** per-material `envMapIntensity` whenever a material has no own `envMap` and `scene.environment` is set. Verified in r187 source: `WebGLRenderer.js:2749` — `m_uniforms.envMapIntensity.value = scene.environmentIntensity;` guarded by `material.envMap === null && scene.environment !== null` [S1][S2] | r163+, confirmed r187 | With a PMREM env set, per-material `envMapIntensity` is **dead code**. Control IBL strength via `scene.environmentIntensity` only. Keep it low (~0.25) for a dark basement, or everything washes pastel (workspace day-14 lesson). |
| `GTAOPass`, `SAOPass`, `SSAOPass`, `GTAOShader`, `SAOShader`, `SSAOShader`, `DepthLimitedBlurShader`, `PoissonDenoiseShader` **removed** from WebGL addons; `SSRPass` removed too. "Use `GTAONode` or `SSAONode` with `WebGPURenderer` instead" [S1 §187→188] | **r188** | `npm i three@latest` (0.188.0 today) gives you **no screen-space AO on WebGL**. Day 22 must either pin `three@0.187.0` (GTAOPass exists — verified in local r187 `examples/jsm/postprocessing/`) or bake AO (vertex colors / aoMap). Recommendation in §7. |
| `TAARenderPass` removed → use `SSAARenderPass`; `GammaCorrectionShader` removed → use `OutputPass`; `ACESFilmicToneMappingShader`/`BasicShader`/`ExposureShader` etc. removed [S1 §187→188] | r188 | Post chain template is fixed: RenderPass → … → **OutputPass last**. |
| `AmbientLight` and `HemisphereLight` now **add specular reflections** to MeshStandard/Physical materials (#35580). "If a scene uses an environment map together with one of these lights as a fill, the fill now reflects too, so consider lowering its `intensity`." [S1 §187→188] | r188 | Our cool hemisphere fill must be kept dim (~0.2–0.35) or glass/wood get a second washed highlight. |
| MeshStandard/Physical now use **multi-bounce ambient occlusion**, which weakens AO from `aoMap` on bright/metallic surfaces (#35586). "Do not raise `aoMapIntensity` above `1`." [S1 §187→188] | r188 | Baked-AO plan (§4/§7) needs slightly darker baked maps, not higher intensity. |
| `LightProbe` deprecated / no longer contributes (#35615) [S1] | r188 | Don't plan around light probes; `scene.environment` is the IBL path. |
| PMREM now based on cube render targets, quality improved, materials look slightly different (#34585) [S1 §186→187] | r187 | Env look shifted; re-tune `environmentIntensity` after upgrade. |
| `RoomEnvironment` scene position updated (#32646) — PMREM-from-RoomEnvironment lighting looks different [S1 §182→183] | r183 | Same: don't copy old intensity numbers blindly. |
| `PCFSoftShadowMap` deprecated on WebGLRenderer; `PCFShadowMap` is soft now [S1 §181→182] | r182 | Use `renderer.shadowMap.type = THREE.PCFShadowMap`. |
| `InstancedMesh.frustumCulled` defaults to `true` and instance matrices feed `computeBoundingSphere()` (r151+). Stale sphere → wrong culling [S1 §150→151][S3] | r151+ | Ants move every frame → see §5 culling rules. |
| `EffectComposer` default render-target type is `HalfFloatType` [S1 §152→153] | r153 | HDR pipeline is the default; bloom threshold works on real HDR values. |
| Inline `renderer.toneMapping` only applies when rendering **to screen**; in post-processing use `OutputPass` (reads renderer's toneMapping setting) [S1 §154→155] | r155 | Composer chains need OutputPass as final pass. |
| `PointLight`/`SpotLight` `decay` defaults to `2` (physically correct) [S1 §146→147]; `useLegacyLights=false` is the only mode since r165-ish | r147+ | Light intensities are physical (candela); a "bulb" needs tens, not 1–2. |
| `renderer.transmissionResolutionScale` exists (r187 source `WebGLRenderer.js:298`, used by the official transmission example) [S2][S4] | r18x | Free perf knob for the 5 transmissive jars: render the transmission buffer at half res. |
| WebGL 1 gone, `stencil: false` by default [S1 §162→163] | r163 | No WebGL1 fallback needed; don't rely on stencil. |
| Node materials (`WoodNodeMaterial`, TSL) are **WebGPU-only** since the legacy WebGL node builder was removed [S1 §163→164] | r164 | The `WoodNodeMaterial` addon in the docs is not available to us; wood must be canvas-texture or `onBeforeCompile`. |

---

## 1. Glass mason jars

### 1.1 Geometry

- **Lathe profile** is the right tool [S5]: a mason jar is a surface of revolution.
  Build a `THREE.Vector2` profile array bottom→top: flat base with a slight
  punt (center dips up ~2% of radius), straight wall with a subtle barrel bulge
  (max radius at ~40% height), curved shoulder, short neck, rim bead. 1-gallon
  (3.78 L) wide-mouth jar proportions: radius ≈ 0.55 × height, neck ≈ 0.45 ×
  body radius.
- **Ridges/threads**: don't model real threads (cost, silhouette noise). Two
  cheap options, in order of preference:
  1. **Normal-map ripples**: a small procedural canvas strip (horizontal sine
     bands, 256×64) mapped to the neck band as a normalMap; reads as mold lines
     and thread shadow at diorama distance.
  2. Modulate the lathe profile radius by ±0.5% with a few sine bumps near the
     neck — real geometry, catches the key light, ~free.
- Segments: 48 radial × ~32 profile points ≈ 3k tris per jar — fine for 5 jars.
- **Keep the glass a single shell** (FrontSide). DoubleSide transmission renders
  two passes and doubles cost for almost no visible gain at this scale; the
  interior look comes from `thickness`, not from backface geometry.

### 1.2 Material — the recipe

From the official transmission example [S4] and donmccurdy's guidance [S6]
("transmission alone is an infinitely-thin surface; `thickness` + `ior` give the
refraction/volume look"):

```ts
const glass = new THREE.MeshPhysicalMaterial({
  color: 0xffffff,
  metalness: 0,
  roughness: 0.06,            // imperfect, dusty-old-jar; 0.0 for clean
  ior: 1.52,                  // soda-lime glass; example default is 1.5
  transmission: 1.0,
  thickness: 0.12 * jarRadius,// world units! refraction volume depth
  attenuationColor: new THREE.Color(0xd8e8dc), // faint green edge tint of real jar glass
  attenuationDistance: 0.9 * jarHeight,        // long = barely tinted
  specularIntensity: 1,
  clearcoat: 0.0,             // glass IS the clearcoat; don't double it
  transparent: true,          // example sets this alongside transmission
  side: THREE.FrontSide,
  envMapIntensity: 1,         // NOTE: ignored when scene.environment is set (see §0);
});
```

Key points:

- **One shared material instance for all 5 jars.** The transmission render
  target is per-renderer, so cost is "one extra scene pass", not per-jar; shared
  material also means one program compile.
- `renderer.transmissionResolutionScale = 0.5` [S2][S4] — halves the transmission
  buffer resolution. At diorama distances the refraction detail loss is invisible.
- **Opaque contents show through**: transmissive objects are drawn after opaque
  ones and sample the transmission buffer, which contains the opaque scene. So
  soil, ants, tunnels *inside* the jar render correctly through the glass with
  zero extra work — this is the whole reason the jar trick works.
- **Shadows**: glass with a shadow map casts an opaque black blob. Set
  `jar.castShadow = false`. Sell the "glass sits here" with a soft dark ellipse
  decal (or vertex-darkened soil) under each jar — a caustic-ish bright ring is
  optional polish.
- **Dust/condensation on glass (cheap)**: a 256² canvas roughnessMap — sparse
  soft blotches (dust fingerprints) raising roughness to ~0.35 in patches, plus
  a faint normal speckle. Assign per-jar with different texture offsets so the
  five jars don't repeat. Keep `roughness` base low so patches read as dust,
  not frost. Condensation = same map, denser, with slight `transmission` drop
  locally — skip unless time; dust alone sells "basement storage".

### 1.3 Lids — corroded metal

Rusted tin lid = `MeshStandardMaterial` (no need for Physical):

```ts
const rustedLid = new THREE.MeshStandardMaterial({
  color: 0xffffff,             // color comes from map
  map: rustColorTex,           // canvas: tin grey base + rust blooms
  metalness: 1.0,
  roughness: 1.0,              // modulated entirely by roughnessMap
  roughnessMap: rustRoughTex,  // bare metal ~0.35, rust ~0.9
  normalMap: rustNormalTex,    // pitting
  normalScale: new THREE.Vector2(0.6, 0.6),
  metalnessMap: rustMetalTex,  // optional: rust is NOT metal → map to ~0.2 in blooms
});
```

Procedural canvas recipe (512², generated once, shared by all lids with random
UV rotation/offset per lid so they don't clone):

1. Base: desaturated tin `#9a9da0` with broad low-freq value noise (±10% lightness).
2. Rust blooms: 2–3 octaves of noise thresholded with a soft edge; inside blooms
   mix toward `#7a4526` / `#5c3a22` / `#8f5a33` (orange-brown range), darker at
   bloom centers.
3. Height = bloom intensity + fine speckle → Sobel → normalMap [S7].
4. Roughness = `0.35 + 0.55 * bloomMask` (rust is rough, bare tin is not).
5. Metalness = `1 − 0.8 * bloomMask` if using a metalnessMap (oxidized rust is
   dielectric — this is the single biggest "real rust" cue; without it rust
   looks like orange paint).

Lid geometry: short cylinder + slight dome + a torus rim bead; the band's
knurling can be a normal-map stripe ring. Lids **do** cast shadows (they're the
opaque metal on the shelf).

---

## 2. Wood shelf — procedural aged planks

No downloads; everything canvas-generated (matches the "no runtime deps, tiny
generated textures" house rule). Reference recipe for procedural timber
(growth rings, cathedral figure, pores, medullary rays, tool marks): the Mengto
wood-material skill page [S8] — the same feature stack works in a canvas.

### 2.1 Texture set (generate once at 1024×512 or 512×512, reuse everywhere)

1. **Grain height field**: anisotropic fbm — sample `ImprovedNoise`/`SimplexNoise`
   [S9] with coordinates scaled `(x * 1, y * 8)` (stretch along grain), add
   growth-ring bands: `ring = sin(dist_from_pith * freq + noise_perturb * 4)`,
   take `abs()` and sharpen for earlywood/latewood lines. Optional cathedral
   arcs: `sin(sqrt((x-cx)^2*ax + y^2*ay))` warped by noise.
2. **Color map**: base oak/pine ramp (`#8a6a48` → `#5f4630` in grain), darken
   ring lines, add per-plank hue jitter (±5%) and a few dark nail/stain spots.
   **Edge wear**: darken + desaturate a ~4% border band (rounded-rect mask) —
   worn varnish at plank edges.
3. **Normal map**: Sobel of the grain height (grain lines slightly recessed,
   latewood raised). Keep `normalScale ~ (0.4, 0.4)` — wood normal maps
   overdo easily.
4. **Roughness map**: grain lines rougher (0.75), flat grain smoother (0.5),
   worn edges rougher still (0.85, matte from handled varnish). This contrast is
   what makes it read "aged varnish" rather than plastic.

### 2.2 Material

```ts
const wood = new THREE.MeshPhysicalMaterial({
  map: woodColorTex,            // sRGB
  normalMap: woodNormalTex,
  roughnessMap: woodRoughTex,
  roughness: 1.0,               // scaled by map
  metalness: 0,
  clearcoat: 0.55,              // the varnish layer
  clearcoatRoughness: 0.3,      // satin, not piano
  // clearcoatMap: optional — lower clearcoat on worn edges (same mask as wear)
});
```

`MeshPhysicalMaterial` clearcoat is the varnish; on a dark basement shelf the
clearcoat highlight from the warm bulb is the single most "real wood" cue.
If perf tightens, `MeshStandardMaterial` with the same maps loses only the
varnish sheen.

### 2.3 Plank layout & draw calls

- Build each plank as a `BoxGeometry` (or slightly beveled box), **transform the
  UVs per plank** (random offset + optional 90° rotation + per-plank repeat)
  before merging with `BufferGeometryUtils.mergeGeometries()` [S10] into ONE
  geometry → **one wood material, one draw call** for the whole shelf. This
  avoids the shared-texture-repeat problem (repeat lives on the texture, so
  per-plank variation must be baked into UVs, not set per material).
- Worn edges: the baked border-wear in the color/roughness maps handles plank
  faces; for plank *end* silhouettes, a tiny extra darkening via vertex colors
  on the merged geometry (compute from world position at merge time) is enough.

---

## 3. Soil — dark, moist, with visible tunnels

### 3.1 Surface material

```ts
const soil = new THREE.MeshPhysicalMaterial({
  color: 0x2b2018,              // very dark brown; vertex colors carry variation
  vertexColors: true,
  roughness: 0.9,
  roughnessMap: soilRoughTex,   // 512² noise: damp patches ~0.5, dry ~0.95
  normalMap: soilNormalTex,     // fine clod speckle, normalScale ~0.8
  metalness: 0,
  sheen: 0.25,                  // MeshPhysicalMaterial: faint damp bloom at grazing
  sheenColor: new THREE.Color(0x3a2c20),
  sheenRoughness: 0.6,
});
```

- **Vertex-color variation is mandatory**: per-vertex noise (±20% lightness,
  slight hue shift) over the soil mesh kills the "chocolate mousse" flatness.
- **Speckle**: scatter 200–400 tiny instanced clods/permitts per jar (one
  `InstancedMesh` of a 1–2 tri tetrahedron/icosahedron-0, per-instance color
  from a 6-color earth palette, random scale 0.3–1). They catch the key light
  and read as organic litter. Alternatively a `Points` cloud with vertex colors
  (cheaper, unlit-ish) — instanced mesh is better because it shades.
- Moist look = roughness contrast (damp patches) + sheen, not transparency.

### 3.2 Tunnel channels visible through the glass

Soil is opaque, so "tunnels inside" must be **carved into the visible soil
surface** — the ant-farm-diorama trick: grooves and chambers sculpted into the
soil mass facing the glass, shaded by real geometry.

Pipeline (one-time at build, CPU):

1. Define the tunnel network as 3–6 `CatmullRomCurve3`s per jar running from
   the surface down/inward, plus 2–4 chamber spheres along them. Curves live in
   jar-local coords; keep them within ~15% of the glass wall so they're visible
   from the default orbit angles, and spread across all five jars differently.
2. Soil mesh: cylinder-ish lathe (radius = jar inner radius − glass thickness,
   height = fill level) with 64 radial × 24 height segments, plus mild global
   noise displacement (±2% radius) so it's never a perfect cylinder.
3. **Carve**: for each vertex, compute distance to each tunnel curve (sample
   the curve at ~64 points, take min distance). If `d < tunnelRadius`:
   displace the vertex **inward** (toward the jar axis, or along the curve's
   normal for chambers) by `depth * smoothstep(1 − d/tunnelRadius)`, and darken
   vertex color by up to −45% in the groove. Chambers: pull slightly *outward*
   (bulge) + darken — a chamber reads as a pocket.
4. Result: real geometry grooves that catch the bulb light with self-shadowing
   from the key light; the darkening sells depth. No shader trickery, no
   transparency sorting problems.
5. Optional depth boost: a few `TubeGeometry` tunnels (radius slightly smaller
   than the groove, `MeshStandardMaterial` near-black brown `#171009`,
   `roughness 1`) embedded so their tops sit just below the carved surface —
   they appear as dark voids at the groove bottom. Only where the carve is deep
   enough to see them; they cost ~200 tris each.

**Anti-pattern to avoid**: drawing dark tubes *inside* an un-carved opaque soil
cylinder — they're hidden, and making the soil translucent to see them ruins
the "dirt" read and adds sorting pain.

---

## 4. Ant instancing (500–1500 @ 60 fps)

### 4.1 Geometry: one merged ant, per-species variants

- Build ONE ant as a merged `BufferGeometry`: head (sphere, 6×4 segs), thorax
  (sphere), abdomen (sphere scaled 1.4×), petiole (tiny cylinder), 6 legs
  (thin boxes, 1 tri strip each or 4-tri boxes), 2 antennae (2-segment thin
  boxes). Target **≤ 350 tris** (legs/antennae are ~40% of it).
- Bake per-vertex attributes for the leg-wiggle shader (§4.3): `aLegPhase`
  (float: which leg + phase offset; 0 for body) — an `InstancedBufferAttribute`
  is NOT needed; it's static per geometry vertex, so a regular attribute.
- 2–3 species variants (worker black, brown, red-ish) as separate merged
  geometries → separate `InstancedMesh`es (still only 2–3 draw calls).

### 4.2 InstancedMesh setup

```ts
const ants = new THREE.InstancedMesh(antGeo, antMat, MAX);
ants.instanceMatrix.setUsage(THREE.DynamicDrawUsage); // matrices change every frame
ants.castShadow = false;    // §4.4
ants.receiveShadow = false; // self-shadow acne at ant scale; AO fakes it
ants.frustumCulled = false; // §4.5 — diorama, always in view
ants.matrixAutoUpdate = false;

// per-instance color once at init:
const c = new THREE.Color();
for (let i = 0; i < MAX; i++) {
  c.setHSL(hueJitter..., ...);       // species + individual variation
  ants.setColorAt(i, c);
}
ants.instanceColor.needsUpdate = true; // only when actually changing colors
```

- Per-instance **scale** goes into the matrix (0.8–1.2 worker variance);
  per-instance color via `setColorAt` (works with any material; multiplies
  `diffuse`) [S3].
- Update loop: preallocate one `Matrix4`/`Quaternion`/`Vector3`/`Euler` and
  compose per ant — no `new` in the loop. 1500 compositions ≈ 0.1–0.3 ms, fine.
  Set `instanceMatrix.needsUpdate = true` once per frame.
- Sim/render separation: ants follow the tunnel graph + soil-surface paths
  (that's the game layer); the render layer only consumes positions/yaws.

### 4.3 Leg animation without skeletons

Per-leg CPU animation for 1500 ants is out. Two tricks, in order of preference:

1. **Shader leg wiggle** (recommended): `antMat.onBeforeCompile` — inject
   `uniform float uTime; attribute float aLegPhase;` and in the vertex shader
   rotate leg vertices around their hip:
   ```glsl
   // after #include <begin_vertex>, before project:
   if (aLegPhase > 0.0) {
     float w = sin(uTime * 24.0 + aLegPhase * 6.2831);
     transformed.x += w * 0.06 * transformed.y; // shear around hip, scale by leg height
   }
   ```
   (Exact formulation depends on where the hip sits in local space; a shear
   proportional to distance-below-hip reads as a gallop at this size.) One
   uniform update per frame animates ALL ants; per-ant phase from `aLegPhase`
   desynchronizes them.
2. **Body bob only** (fallback, zero shader work): in the matrix compose,
   `y += sin(phase + t*speed) * 0.15 * antScale` and a tiny roll. At diorama
   distance, bobbing legs-read-as-blur is acceptable; many real games do
   exactly this.

**Distance LOD** (optional): keep a second body-only `InstancedMesh` (no legs,
~200 tris) and split instances by camera distance each frame (or every 10
frames): near → legged mesh, far → body mesh. Worth it only if the legged mesh
misses frame budget; at ≤350 tris × 1500 = 525k tris total, desktop GPUs eat
this without LOD.

### 4.4 Shadows — the rule

- **No per-ant shadow casting.** `castShadow = false` on all ant meshes. 1500
  shadow casters would force the shadow map to re-render every ant every frame
  (and with `shadowMap.autoUpdate` on, forever).
- One shared key light casts the scene shadows (jars' lids, clutter, shelf).
- Grounding cue instead of shadows: ants walk on soil that already has carved
  AO-ish darkening; optionally a **blob shadow** layer — one `InstancedMesh` of
  2-tri circles, `MeshBasicMaterial({color:0x000000, transparent:true, opacity:0.25, depthWrite:false})`, positioned on the soil surface under each ant, scaled ~1.5× ant. 1500 × 2 tris = 3k tris, one draw call. Only enable if ants read as "floating"; test both.

### 4.5 Frustum culling & bounding spheres (the pitfall)

Since r151 `InstancedMesh.frustumCulled` is `true` by default and
`computeBoundingSphere()` accounts for instance matrices [S1 §150→151][S3].
But we rewrite all matrices every frame → the sphere goes stale → ants can
vanish when the (stale) sphere leaves the frustum, or never cull correctly.
Rules:

- **Diorama = ants always visible** → `frustumCulled = false` on ant meshes.
  One mesh, no downside, eliminates the entire class of bug.
- If you ever add off-screen ant farms, call `computeBoundingSphere()` every
  ~30 frames instead, or assign a manual generous `boundingSphere`.
- Also `mesh.matrixAutoUpdate = false` (the container never moves) and
  `instanceMatrix.setUsage(DynamicDrawUsage)` so the driver gets the hint.

---

## 5. Lighting & atmosphere — basement practical

Rig (all values are starting points; tune against screenshots):

```ts
// 1) IBL — the backbone
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.25;   // ← THE knob (r187: overrides per-material envMapIntensity)
pmrem.dispose();

// 2) Key — warm bare bulb, front-upper-right of the shelf
const bulb = new THREE.SpotLight(0xffd9a3, 40, 0, Math.PI / 3.2, 0.45, 2);
//                          warm ~2700K  ^candela (decay=2 default, r147+)
bulb.position.set(1.6, 2.6, 1.8);
bulb.target.position.set(0, 0.9, 0); // jar cluster center
bulb.castShadow = true;
bulb.shadow.mapSize.set(2048, 2048);
bulb.shadow.bias = -0.0004;
bulb.shadow.normalBias = 0.03;
bulb.shadow.camera.near = 0.5; bulb.shadow.camera.far = 8; // tight = precision
scene.add(bulb, bulb.target);
// optional visible bulb: small emissive sphere + filament → bloom picks it up (§6)

// 3) Fill — cool, from the "window"/opposite side
const fill = new THREE.HemisphereLight(0x51617e, 0x241b12, 0.3);
// r188: hemisphere now adds SPECULAR too (#35580) — keep ≤ ~0.35 or glass washes
scene.add(fill);

// 4) Fog + background
scene.background = new THREE.Color(0x0c0a08);
scene.fog = new THREE.Fog(0x0c0a08, 6, 20);   // matched to background, hides the void

// 5) Tone mapping
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;  // 0.55–0.6 ONLY with a bright env (day-11/14 playbook);
                                     // with environmentIntensity 0.25 start ~0.8–1.0 and tune
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // PCFSoftShadowMap deprecated r182
```

Rationale:

- **SpotLight over PointLight** for the bulb: a bare bulb in a basement throws
  a cone; the spot's penumbra + angle give directionality and a controllable
  shadow frustum. `decay = 2` (default) means intensity is physical — expect
  20–80, not 1–2.
- **Static shadows are a free win**: nothing that casts shadows moves (ants
  don't cast; jars don't cast). After the first frames:
  `renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;`
  once (and again only if clutter moves).
- **Dust motes**: one `Points` cloud, 300–600 particles in a box around the
  shelf. `PointsMaterial({ size: 0.015, sizeAttenuation: true, map: softRadialSprite(canvas),
  transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.NormalBlending })`
  — normal blending at low opacity reads as dust in a dark room; additive makes
  them look like fireflies. Animate: slow drift (pos.y -= 0.02*dt, wrap) + tiny
  sine sway; update a `Float32Array` and set `needsUpdate` (or do it in a tiny
  vertex shader with `uTime` — zero CPU). Motes brighten naturally when they
  cross the bulb cone because the sprite is lit by… actually PointsMaterial is
  unlit — fake the cone brightening by modulating per-particle alpha with a
  cheap distance-to-bulb-axis term in the shader if it looks flat.
- **Vignette**: if a composer exists, `ShaderPass(VignetteShader)` [S11] with
  `darkness: 0.5, offset: 1.0`; if not, a CSS `radial-gradient` overlay div is
  free and identical at this strength. Prefer CSS when post is otherwise empty.

---

## 6. Post-processing budget

**Recommended chain (pin `three@0.187.0` to keep GTAOPass):**

```
RenderPass → GTAOPass(conservative) → UnrealBloomPass(0.25, 0.4, 0.9) → SMAAPass → OutputPass
```

- **MSAA vs SMAA**: with a composer, WebGL's built-in AA is bypassed. Options:
  (a) `new EffectComposer(renderer, new THREE.WebGLRenderTarget(w, h, { samples: 4, type: THREE.HalfFloatType }))`
  — hardware MSAA, best quality on jar rims/ant legs, costs bandwidth [S12];
  (b) `SMAAPass` as final pass — cheaper, image-space, slightly softer [S12][S13].
  Pick (a) on desktop (60 fps target is desktop-only), (b) if the frame budget
  hurts. Never both.
- **HalfFloat targets** are the EffectComposer default since r153 [S1] — keep
  them; bloom threshold only behaves on true HDR values.
- **OutputPass must be last** — it applies `renderer.toneMapping` + sRGB
  conversion, because inline tone mapping doesn't apply when rendering to a
  target [S1 §154→155].
- **Bloom**: `UnrealBloomPass(res, strength 0.25, radius 0.4, threshold 0.9)`.
  Threshold ≥ 0.9 means ONLY the bulb filament, jar specular hits and dust
  sparkle bloom — exactly the "one dusty bulb" look. Lower strength than
  tutorials suggest; basement bloom should be barely-there.
- **GTAO (r187 only)**: `GTAOPass` exists in r187 (verified in local addons);
  removed in r188 [S1 §187→188]. Use conservative settings (radius ~0.1–0.25
  world units, blend mode "default", output default) — it sells the soil
  clods, shelf corners and jar-base contact. If you must stay on r188+:
  **skip SSAO entirely** and compensate with (i) darker baked vertex-color AO
  in soil grooves and shelf corners, (ii) the blob shadows under jars/ants,
  (iii) r188's multi-bounce AO means baked maps should be darkened slightly,
  not intensitied (`aoMapIntensity ≤ 1`) [S1 §187→188].
- **Skip**: SSR (removed r188 anyway; glass doesn't need mirror reflections
  here), DOF/Bokeh (diorama is small and everything should be readable — DOF
  fights "jars readable"), film grain (taste, optional).
- **No-composer fallback** (cheapest, still good): `antialias: true` on the
  renderer + ACES + fog + vignette CSS. You lose bloom and AO; the scene still
  reads. Decide by frame budget, not by ambition.

---

## 7. Camera — 3/4 diorama framing

```ts
const camera = new THREE.PerspectiveCamera(38, aspect, 0.05, 40); // tight near/far
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.85, 0);          // center of the jar cluster, not the shelf origin
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minPolarAngle = 0.65;            // ~37° from vertical — never top-down
controls.maxPolarAngle = 1.45;            // ~83° — never below shelf level
controls.minDistance = 1.6;               // close enough to read ants, not clip near plane
controls.maxDistance = 5.5;               // whole shelf + margin
controls.enablePan = false;               // keeps jars readable & target from drifting
// if the shelf has a back wall: controls.minAzimuthAngle = -1.9; maxAzimuthAngle = 1.9;
// else leave azimuth free (360°) — the shelf is a freestanding island.
```

- **FOV 35–40** compresses the diorama like a macro photo; wider (>50) makes
  jars look like toys, narrower (>45) needs more distance.
- **Polar clamp** is the diorama guardrail: below ~83° you see under the shelf
  (empty void), above ~37° you lose the 3/4 read.
- **`enablePan = false`** unless the game needs inspection of individual jars;
  if pan is required, clamp `controls.target` inside a `Box3` of the shelf on
  the `change` event.
- Keep jars readable: the key light should rake across the jar cluster from one
  side so glass edges catch highlights at all azimuths; `environmentIntensity`
  0.25 guarantees a baseline fill so no jar goes silhouette-black.
- Near plane 0.05 with far 40 gives good depth precision without logdepth
  (WebGL still uses standard depth in r187).

---

## 8. Performance — draw calls, memory, 60 fps checklist

### Draw-call budget (target < 40)

| Item | Calls | Notes |
|---|---|---|
| Shelf (all planks merged) | 1 | `mergeGeometries`, UVs baked per plank (§2.3) |
| Jar glass ×5 | 5 | shared material; transmission buffer is per-renderer, not per-jar |
| Lids ×5 | 1–5 | merge if same material (they are) → 1 |
| Soil ×5 | 5 | carved geometry, vertex colors |
| Tunnel tubes | 0–5 | merge per jar or skip |
| Clutter (books, coke bottle, plate, Rubik's cube, post-its, sugar pile) | 4–8 | merge statics by material; books as one InstancedMesh with per-instance color if >6 |
| Ants | 2–3 | one InstancedMesh per species variant (+1 blob-shadow layer optional) |
| Soil speckle clods | 1–5 | one InstancedMesh per jar or one global |
| Dust motes | 1 | Points |
| **Total** | **~20–30** | |

### Triangle budget

Ants 1500×350 ≈ 525k (dominant, fine) · jars 5×3k · soil 5×3k · clutter ~60k ·
shelf ~5k → **< 700k tris**, comfortable for desktop 60 fps.

### Texture memory

- Wood set: 1024² × (color sRGB + normal + rough) ≈ 3 × 5.3 MB with mips ≈ 16 MB.
- Rust set 512² × 3 ≈ 4 MB; soil 512² × 2 ≈ 2.7 MB; glass dust 256² ≈ 0.3 MB;
  dust sprite 64² ≈ negligible. **Total < 25 MB** — fine.
- r169+: `generateMipmaps = true` always generates mips regardless of filters
  [S1 §168→169] — don't fight it, just budget for it.
- Share every texture instance; per-object variation via UV offsets baked at
  build time (texture `.repeat/.offset` live on the texture, not the material).

### 60 fps desktop checklist

- [ ] `renderer.setPixelRatio(Math.min(devicePixelRatio, 2))`; adaptive tier
      drops to 1.5 / 1.25 on sustained >18 ms frames (workspace pattern:
      frame-time EMA → quality tier).
- [ ] `renderer.transmissionResolutionScale = 0.5`.
- [ ] One shadow-casting light, 2048 map, tight shadow camera;
      `shadowMap.autoUpdate = false` after first frames (static casters only).
- [ ] Ants: `castShadow/receiveShadow = false`, `frustumCulled = false`,
      `matrixAutoUpdate = false`, `DynamicDrawUsage`, zero allocations in the
      update loop, single `instanceMatrix.needsUpdate = true` per frame.
- [ ] Leg wiggle via one shared `uTime` uniform, not per-ant CPU.
- [ ] Composer: MSAA-4 HalfFloat target (or SMAA), bloom threshold ≥ 0.9,
      OutputPass last; GTAOPass only on pinned r187 and only if budget allows.
- [ ] Dust motes: one Points draw, shader-animated or one Float32Array update.
- [ ] No `new` in rAF; wrap rAF body in try/catch, stash stack on
      `window.lastFrameError` (workspace day-14 lesson — a throw before
      `requestAnimationFrame` kills the loop silently).
- [ ] Verify with headless screenshots at 1280×800 + a phone viewport, and a
      60-second soak checking `renderer.info.render.calls` / `.triangles` stay
      flat (no leak from per-frame geometry/material creation).

---

## 9. Actionable spec

### (a) Material recipes

```ts
// GLASS (shared by all 5 jars) — §1.2
new THREE.MeshPhysicalMaterial({
  color: 0xffffff, metalness: 0, roughness: 0.06,
  ior: 1.52, transmission: 1.0,
  thickness: 0.12 * jarRadius,                    // world units
  attenuationColor: 0xd8e8dc, attenuationDistance: 0.9 * jarHeight,
  specularIntensity: 1, transparent: true, side: THREE.FrontSide,
  roughnessMap: dustCanvasTex,                    // per-jar offset variants
});
// jar.castShadow = false;  renderer.transmissionResolutionScale = 0.5;

// RUSTED LID (shared) — §1.3
new THREE.MeshStandardMaterial({
  map: rustColor, metalnessMap: rustMetal,       // rust blooms → metalness ~0.2
  roughnessMap: rustRough,                       // 0.35 bare → 0.9 rust
  normalMap: rustNormal, normalScale: (0.6, 0.6),
  metalness: 1.0, roughness: 1.0,                // both scaled by maps
});

// WOOD (one merged shelf geometry) — §2
new THREE.MeshPhysicalMaterial({
  map: woodColor, normalMap: woodNormal (scale 0.4), roughnessMap: woodRough,
  roughness: 1.0, metalness: 0,
  clearcoat: 0.55, clearcoatRoughness: 0.3,      // varnish
});

// SOIL (per jar, vertex-colored) — §3
new THREE.MeshPhysicalMaterial({
  color: 0x2b2018, vertexColors: true,
  roughness: 0.9, roughnessMap: soilRough,       // damp patches 0.5
  normalMap: soilNormal (scale 0.8), metalness: 0,
  sheen: 0.25, sheenColor: 0x3a2c20, sheenRoughness: 0.6,
});

// ANT (shared per species) — §4
new THREE.MeshStandardMaterial({
  color: 0xffffff,        // per-instance color via setColorAt multiplies this
  roughness: 0.55, metalness: 0.05,   // chitin: slight sheen, NOT metal
  // + onBeforeCompile uTime leg wiggle (attribute aLegPhase)
});

// PLASTIC (coke bottle / Rubik's cube / post-it paper accents)
new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, metalness: 0,
  clearcoat: 0.8, clearcoatRoughness: 0.15 });   // glossy old plastic
// post-it paper: MeshStandardMaterial roughness 0.95, no clearcoat.

// COBWEB (optional jar-corner dressing)
new THREE.MeshBasicMaterial({ color: 0xcfc8bd, transparent: true, opacity: 0.18,
  side: THREE.DoubleSide, depthWrite: false });  // unlit wisps; or a plane with
// a canvas radial-streak alphaMap, alphaTest 0.05, no sorting issues.
```

### (b) Lighting rig

- `PMREMGenerator.fromScene(RoomEnvironment)` → `scene.environment`;
  **`scene.environmentIntensity = 0.25`** (r187: this overrides per-material
  `envMapIntensity` — verified `WebGLRenderer.js:2749`).
- Key: `SpotLight(0xffd99a, ~40, 0, π/3.2, 0.45, 2)` above-front-right,
  `castShadow`, 2048 map, `bias -0.0004`, `normalBias 0.03`, tight shadow cam;
  optional emissive bulb sphere for bloom.
- Fill: `HemisphereLight(0x51617e, 0x241b12, 0.3)` — keep ≤0.35 (r188 adds
  hemisphere specular).
- `ACESFilmicToneMapping`, exposure ~0.9 with this dim env (0.55–0.6 only if
  env is bright); `PCFShadowMap`; `scene.fog = Fog(0x0c0a08, 6, 20)` matching
  `scene.background`.
- Static shadows: `shadowMap.autoUpdate = false` + one `needsUpdate` after
  first frame.
- Dust: 300–600-point `Points`, soft sprite, `opacity 0.35`, `depthWrite:false`,
  NormalBlending, slow drift.

### (c) Ant instancing architecture

1. Merged ant geometry ≤350 tris + static `aLegPhase` attribute; 2–3 species
   variants → 2–3 `InstancedMesh`s (one draw call each).
2. `instanceMatrix.setUsage(DynamicDrawUsage)`, `frustumCulled = false`,
   `matrixAutoUpdate = false`, `castShadow = receiveShadow = false`.
3. Per-instance color once via `setColorAt` (+ `instanceColor.needsUpdate`
   only on change); per-instance scale baked in matrices.
4. Animation: shared `uTime` uniform leg-wiggle shader (or body-bob fallback);
   no skeletons, no per-ant CPU leg math.
5. Optional blob-shadow InstancedMesh (2-tri circles, `depthWrite:false`,
   opacity 0.25) if ants read as floating.
6. Update loop: preallocated temp math objects, zero allocations, one
   `instanceMatrix.needsUpdate = true` per frame; rAF wrapped in try/catch.
7. LOD split (near legged / far body-only) only if budget demands — at 525k
   tris it shouldn't.

### (d) Perf checklist

- [ ] Pin `three@0.187.0` (keeps GTAOPass) **or** commit to no-SSAO + baked AO.
- [ ] < 40 draw calls (table in §8); shelf/clutter merged, ants instanced.
- [ ] < 700k tris; < 25 MB textures; all textures shared, mips on.
- [ ] `transmissionResolutionScale = 0.5`; pixelRatio cap 2 with adaptive drop.
- [ ] Single 2048 shadow map, static after frame 1.
- [ ] Composer (if used): HalfFloat + MSAA-4 **or** SMAA, bloom threshold 0.9 /
      strength 0.25, OutputPass last; GTAO only on r187 + budget.
- [ ] 60 s headless soak: `renderer.info` flat, no per-frame allocations,
      `window.lastFrameError` empty.
- [ ] Screenshots at desktop + phone viewport before every push (workspace rule).

---

## Sources

- [S1] three.js Migration Guide (wiki, edited 2026-12-21; covers r162→r189):
  https://github.com/mrdoob/three.js/wiki/Migration-Guide — environmentIntensity
  (r163), EffectComposer HalfFloat default (r153), OutputPass/tone mapping
  (r155), InstancedMesh frustum culling (r151), PCFShadowMap (r182),
  RoomEnvironment change (r183), PMREM cube RTs (r187), hemisphere specular
  #35580, multi-bounce AO #35586, LightProbe deprecation #35615, SSAO/GTAO/SAO
  pass removal #36077, SSRPass removal #36044, TAARenderPass removal #36049,
  GammaCorrectionShader removal #36055.
- [S2] Verified locally: three@0.187.0 source —
  `src/renderers/WebGLRenderer.js:2749` (envMapIntensity ← scene.environmentIntensity
  when material.envMap === null), `:298` (`transmissionResolutionScale`),
  `src/objects/InstancedMesh.js` (computeBoundingSphere/boundingSphere),
  `examples/jsm/postprocessing/` (GTAOPass, SSAARenderPass, FXAAPass present in r187).
- [S3] InstancedMesh docs + per-instance culling discussions:
  https://threejs.org/docs/#api/en/objects/InstancedMesh ·
  https://discourse.threejs.org/t/instancedmesh2-easy-handling-and-frustum-culling/58622 ·
  https://github.com/agargaro/instanced-mesh
- [S4] Official transmission example (material params, `transmissionResolutionScale`,
  ACES, OrbitControls min/maxDistance):
  https://threejs.org/examples/webgl_materials_physical_transmission.html
- [S5] LatheGeometry (jar profiles): https://threejs.org/docs/#api/en/geometries/LatheGeometry
- [S6] "Definitive glass material" — donmccurdy: transmission alone is infinitely
  thin; thickness/ior for refraction volume; KHR_materials_volume reference:
  https://discourse.threejs.org/t/definitive-glass-material/22888 ·
  https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_materials_volume/README.md
- [S7] Height→normal (Sobel) procedural technique reference:
  https://www.ui-skills.com/skills/mengto/3d-wood-material (growth rings, pores,
  medullary rays recipe) · noise addons:
  https://threejs.org/docs/#api/en/math/ImprovedNoise
- [S8] (same as S7's page — procedural timber feature list)
- [S9] SimplexNoise: https://threejs.org/docs/#api/en/math/SimplexNoise
- [S10] BufferGeometryUtils.mergeGeometries:
  https://threejs.org/docs/#api/en/utils/BufferGeometryUtils
- [S11] VignetteShader: https://threejs.org/docs/#api/en/shaders/VignetteShader
- [S12] MSAA with EffectComposer / AA performance thread:
  https://discourse.threejs.org/t/performance-of-different-antialiasing-techniques/56740
- [S13] SMAA vs MSAA discussion + "add AA as final pass" tip:
  https://github.com/pmndrs/postprocessing/discussions/557 ·
  https://www.utsubo.com/blog/threejs-best-practices-100-tips
- [S14] MeshPhysicalMaterial docs (transmission/thickness/ior/sheen/clearcoat):
  https://threejs.org/docs/#api/en/materials/MeshPhysicalMaterial ·
  RoomEnvironment: https://threejs.org/docs/#api/en/environments/RoomEnvironment ·
  PMREMGenerator: https://threejs.org/docs/#api/en/extras/PMREMGenerator ·
  OrbitControls: https://threejs.org/docs/#api/en/controls/OrbitControls ·
  Fog: https://threejs.org/docs/#api/en/scenes/Fog
- [S15] Workspace internal: `AGENTS.md` "three.js look-dev playbook" (days 11/14) —
  environmentIntensity 0.25 with bright env, exposure 0.55–0.6, shadow bias/
  normalBias values, roughness-contrast rule, contact-seam lesson, rAF try/catch.
- Note: `WoodNodeMaterial` (https://threejs.org/docs/#api/en/materials/WoodNodeMaterial)
  is TSL/WebGPU-only (WebGL node builder removed r164, [S1]) — not usable with
  WebGLRenderer; canvas textures are the path.
