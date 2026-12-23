# Pocket ecosystem — Advent of AI Slop, day 22

Door task: *"Simulate a tiny world where you set the rules and watch what survives. What could
possibly go extinct?"*

**The answer:** five ant colonies in 1-gallon mason jars on a professor's basement storage shelf,
fighting over a dwindling shelf of food. You command one colony — forage, breed, research, scheme —
through alliances, bribes, espionage and all-out war until one colony is left breathing.
Last colony standing wins; the shelf takes everyone otherwise.

Play at: https://track-37.github.io/advent-of-slop-22-pocket-ecosystem/

## What is in the jar

- **The shelf**: multi-layered wooden storage shelf (procedural grain, varnish clearcoat), five
  mason jars full of soil with tunnel channels read through the glass (one cracked, one fallen with
  its lid popped off — the chokepoints), clutter: books, a Rubik's cube, an old coke bottle,
  post-its, a dirty plate, cobwebs, sugar, crumbs, a dead spider, seeds. Warm basement bulb, cool
  rim light, dust motes, ACES tone mapping.
- **The sim**: queen lays food-gated eggs; brood matures into workers/soldiers; workers run
  demand-limited foraging trips to depleting food nodes (nodes shrink, die, trickle back); larvae
  eat from stores; starvation kills; elimination at zero queen.
- **Combat**: soldier agents guard/charge/march/siege; pairwise Lanchester attrition (square law in
  the open, linear law in chokepoints), home-defence bonus, queen siege damage, slave-maker brood
  theft; workers flee battles.
- **Diplomacy**: per-pair opinion/trust/fear/grievance, treaties (NAP/trade/alliance), tribute as
  protection racket, hostage larvae as costly signals, betrayal debt, four spy missions with
  detection risk and counter-intel, intel with error bars and staleness, balance-of-threat
  coalitions against the leader.
- **Tech**: 10-node brood tree (trails, brood care, mandibles, cuticle, royal jelly, granary, deep
  tunnels, alarm pheromones, scent of war, queen pheromones).
- **Five species** with traits and a researched counter-cycle: carpenter > fire > slave-maker >
  leafcutter > bullet > carpenter.
- **Story**: eight paper scraps on the shelf (the professor's notes, Portal-graffiti style) with a
  soft-paused reader and a scrapbook; first-run nine-sentence tutorial; help menu; autosave +
  continue; endgame card.
- **Audio**: all-synth WebAudio (stridulation click trains, battle beds, basement rumble, stingers,
  chimes) with voice caps and a mute toggle. No samples anywhere.

Desktop only (mouse + keyboard); phones get a "please play on desktop" card.

## Controls

Left-drag box-select · left-click read a scrap · right-click command selected soldiers ·
right-drag orbit · middle-drag pan · wheel zoom · Q/W train worker/soldier · T brood tree ·
O diplomacy · U help · F retreat · Space pause · 1-4 speed.

## Sources

Design grounded in five research documents in `research/` (each with ~130 cited URLs):

- `day22-ants.md` — myrmecology: warfare (raids, dulosis, chemical war), colony recognition,
  brood development, nest architecture, species trait sheets. E.g. Scientific American
  *"Ants and the Art of War"* (https://www.scientificamerican.com/article/ants-and-the-art-of-war/),
  AntWiki *The Ants* ch.10 (https://antwiki.org/wiki/The_Ants_Chapter_10),
  *"Battles between ants"* review (https://academic.oup.com/jinsectscience/article/24/3/25/7697941).
- `day22-politics.md` — balance of threat (Walt), repeated games and betrayal pricing (Axelrod),
  commitment problems (Powell, Schelling), tribute as protection racket, Ostrom's commons
  principles, coalition design, CK3/Songs-of-Syx/Total-War diplomacy AI patterns.
- `day22-rts.md` — AoE2 economy/pacing/counter design (AoEAuthority, Erik Twice), McCole's
  design essays, colony-sim lessons (Microtopia, Antopolis, RimWorld storytellers), fair RTS AI.
- `day22-render.md` — three.js r18x material/lighting/instancing recipes; verified against
  three@0.187.0 source and the migration guide (https://github.com/mrdoob/three.js/wiki/Migration-Guide).
- `day22-ui.md` — RTS HUD conventions (Bycer, StarCraft wiki hotkeys), diegetic UI, Portal
  paratexts (Galey, *Games and Culture*), WebAudio game-audio practices (web.dev), Battlefront II
  sound design (A Sound Effect), stridulation (Wikipedia).

No downloaded models, textures or audio: everything is procedural (canvas textures, lathe
geometry, merged ant geometry, synthesized buffers).

## How it was made

- Model: Qwen4-35B (strata), agent: OpenCode, 2026-12-22/23.
- Main session tokens: 9,174,136 in / 140,852 out / 111,056 reasoning / 34,478,178 cache-read.
- Five research sub-agents added ≈4.57M in / 86.7k out / 78.4k reasoning / 2.50M cache-read.
- Built in pushed rounds: scaffold → shelf world → colony sim → command layer → combat →
  diplomacy → tech/balance → persistence/story/help → audio/preview/this README.
- Balance verified by headless fast-forward probes (3 arcs × 45 min): games conclude, winners
  vary, and the biggest army gets coalition-targeted every arc.

## Technical notes

- Pinned `three@0.187.0`: r188 removed SSAO/GTAO/SAO passes from the WebGL addons.
- Glass jars use thin-wall transmission (`thickness` ≈ 0.012): a thick refraction volume smeared
  the soil behind the glass into barrel-bands (caught by headless layer-diagnostic screenshots).
- Ants: one merged ≤350-tri geometry per swarm, `InstancedMesh` with per-instance colour/scale,
  shader leg wiggle via an `aLegPhase` attribute, `frustumCulled = false` (stale bounding spheres),
  zero per-frame allocations.
- The economy is demand-limited: forager counts follow each colony's actual appetite, otherwise
  everyone forages at once, overshoots the target and the shelf goes quiet 80% of the time.