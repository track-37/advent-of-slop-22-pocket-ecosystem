# Day 22 — Pocket ecosystem: UI/UX + sound design research

Research sub-agent deliverable, 2026-12-22. Scope: RTS HUD, diplomacy UI, tutorial/help,
autosave trust, diegetic story scraps, WebAudio sound design for ants + massed battle,
mobile warning overlay, desktop input conventions. Ends with an actionable spec (§8).

Method note: the workspace SearXNG instance was up but its upstream engines were suspended
during this session, so most findings come from direct fetches of primary sources. Every URL
in §9 was either fetched in full or confirmed live (HTTP 200); two academic pages return 403
to bots but are real papers indexed by search — marked as such. Claims about specific games'
UIs that could not be re-verified this session are phrased as design patterns, not citations.

---

## 1. RTS HUD patterns

### 1.1 The unified information pane is the genre's core lesson

Josh Bycer's strategy-UI teardown ("UI Strategy Game Design Dos and Don'ts", Game Developer,
2015) is the clearest statement of the RTS HUD contract:

- A good strategy UI must show **both the micro layer and the macro layer at once** — you must
  be able to manage troops *while* telling what is happening at your bases, producing units,
  checking resources. "The less time you need to flip between bases and the battlefield is key."
- This is why the **bottom information pane became the RTS standard**: contextual info (unit
  stats, building details, commands) lives in one centralized location. Planetary Annihilation's
  failure was scattering commands across three areas (bottom = buildings, top = resources,
  right = unit orders), forcing attention splits.
- **Every command should exist twice**: as a hotkey *and* as a visible button. Hotkeys are for
  mastery; visible icons are for learning and for the moments players forget the keys.
- **Hotkey convention beats hotkey memorability**: e.g. "all buildings use the second letter of
  their name, unit commands the first" — a secondary association scheme makes a large key map
  learnable.
- **Must-have hotkeys** (Bycer's list): attack-move, select specific building, select all
  copies of a building, select all military, control groups, change AI stance (defend/hold/
  aggressive).
- **Educational UI**: show the hotkey on the button; offer degrees of information transparency
  (Rise of Nations shows everything immediately; AoE3 reveals progressively). "The more
  information you show the player, the more it will help their understanding, but good UI design
  is also about not overloading the player."
- **Important events should never just happen off-screen** — idle workers, under-attack,
  building completion all need a UI mention (an alert icon, a minimap ping).

Source: https://www.gamedeveloper.com/design/ui-strategy-game-design-dos-and-don-ts (fetched in full)

### 1.2 Resource displays

Genre conventions worth keeping (StarCraft/AoE/Rise of Nations):

- Resources live in a **top bar**, always visible, with **delta indicators** (income rate or
  trend arrows) — the player should see *direction*, not just stock. For a colony sim: food
  stock + net per-minute trend, brood count, population/capacity.
- Resources that are **depleting** (our food sources are finite and dwindling!) benefit from a
  second signal: a source's remaining amount shown on the source itself (a shrinking crumb
  sprite) and in the food-source list, so the player plans expansion before starvation.
- Population/capacity should flash when blocked ("brood chambers full") — a blocked production
  queue is the single most common RTS confusion point.

### 1.3 Selection feedback and control groups

From the StarCraft wiki hotkey page (fetched in full; https://starcraft.fandom.com/wiki/Hotkeys):

- **Box drag select**; **Shift+click** adds/removes from selection; **Ctrl+click** selects all
  units of that type *on screen*; **double-click** selects all of that type *everywhere*;
  **Tab** cycles subgroups within a selection (army vs workers mixed selection).
- **Ctrl+0–9** assigns control groups, **0–9** selects them, **Alt/double-tap** selects-and-
  centers the camera on the group. This triad (assign/select/jump) is the most durable RTS
  input convention ever shipped.
- **F1** cycles idle workers one-by-one; **F2** selects all military; **Space** jumps to the
  last alert location; **Backspace** returns to base. These four keys are the "where is my
  attention" toolkit — cheap to implement, hugely valued.
- Selection must be *visible in the world*: highlight rings/outline under selected ants, plus a
  selection summary in the bottom pane (counts by caste). For 500–1500 instanced ants, render
  selection as a tint/emissive change on the instanced meshes plus a ground ring under the
  selection centroid — never per-ant DOM.

### 1.4 Command cards / panels

- Bottom-center **command card grid**: fixed slots, each with an icon, a hotkey letter, a cost,
  and a queue-count badge. SC2's card is a 5×(2–3) grid; AoE2's is similar. Our card slots:
  train caste buttons (worker/soldier/etc. with food cost + queue), job-assignment buttons
  (forage/tend/dig/guard), rally-point setter, stance buttons (hold position/aggressive),
  and context actions (enter jar, drop food).
- **Queues must be visible on the button** (number badge + progress arc) — production queues
  are a core macro decision surface; hiding them behind an extra click kills the "queue research
  while fighting" play pattern.
- Disabled states should say *why* (tooltip: "needs 40 food", "needs Royal Jelly tech") —
  Bycer's educational-UI point again.

### 1.5 Rally points

- SC convention: **R** sets a rally point; a visible flag/marker renders at the destination;
  new units walk there instead of idling. For ants, the rally point is the **jar mouth /
  tunnel entrance** — render it as a pheromone-flag sprite (a small leaf or silk marker) at the
  chosen tunnel node, and draw a faint trail line from jar to flag.
- Rally points double as a teaching tool: new units visibly following the trail teaches the
  player what trails mean without a tutorial sentence.

### 1.6 Minimap — and a diegetic alternative

- The minimap is standard because it collapses "where is everything" into one glanceable
  surface; games **ping** it on events (Saunders & Novak, *Game Development Essentials: Game
  Interface Design*, Course Technology 2007, discusses minimap pinging for off-screen events;
  SC2's Alt+G pings the minimap — verified hotkey page).
- Our diegetic alternative: the minimap is a **hand-drawn shelf map on graph paper** pinned at
  the bottom-right of the HUD — jars drawn as circles, food sources as ink dots that shrink as
  they deplete, battles as red X marks, colonies in their species colors, camera frustum as a
  little rectangle. It reads as "the professor's map of the shelf," keeps the diegesis, and
  keeps every functional affordance (click to move camera, ping on events, terrain toggle).
- Keep it **always visible** (it is small); do not make it toggleable-off by default.

### 1.7 Keeping macro visible without clutter

- **Alert feed**: a short stack of toasts (bottom-left above the command card or top-center),
  each clickable to jump the camera (SC's Space behavior). Categories: under attack, food
  critical, brood ready, treaty offer, spy outcome, colony eliminated.
- **Idle-worker indicator** on the colony chip (F1 cycles them) — the classic "your economy is
  leaking" signal.
- **Colony status strip** (top-right): five chips, one per colony — crest, species color,
  war/peace/truce icon, opinion bar toward the player, and a "spied?" eye icon when you have
  observation. This keeps *diplomatic macro* glanceable without opening a panel — the same
  "micro + macro at once" rule applied to politics.
- Clutter rule of thumb: anything that needs a decision gets a persistent surface; anything
  informational gets an alert that expires; anything historical goes to a log (toggleable).

### 1.8 Pause / speed controls

- SC ships pause (Pause/Break) and speed ± (numpad +/−, SC1 used +/− in single player) —
  verified hotkey page. Speed control exists in single-player RTS precisely because long
  simulations need pacing; our 0.5×–4× range is the same need.
- Placement: a **compact cluster in the top bar** (pause button + 0.5/1/2/4 segments, current
  one highlighted), always showing the *current* speed. Never hide the current state inside a
  menu.
- Pause should **dim/desaturate the world slightly and show a "PAUSED" watermark** so state is
  legible at a glance (and so screenshots/streams read correctly). Pause must not block camera
  movement or the diplomacy/tech panels — those are decisions *about* the paused world.

---

## 2. Diplomacy UI

### 2.1 What the reference games do

- **Crusader Kings III** (Paradox): every character has a numeric **opinion** of every other
  character (roughly −100…+100), shown as a score with a colored relationship badge; the
  diplomacy screen lists characters with opinion, relations (rival/friend/ally), and an action
  menu whose entries show **requirements and expected outcomes** before you commit. Hooks,
  boons and faction dynamics make AI behavior legible through *stated grievances*. (Wiki:
  https://ck3.paradoxwikis.com/Crusader_Kings_III_Wiki — deep pages bot-walled this session;
  mechanics described from the game, wiki cited for follow-up.)
- **Songs of Syx** (v66 dev blog, Steam news, 2024): "UI of opinion enhanced. Reworked
  emissaries. Now a diplomatic point system. Points allocated will stick to the court when
  someone dies…" — i.e. they invested in (a) making opinion a first-class visible object,
  (b) an emissary/diplomat as the *unit* of diplomacy, (c) diplomacy as a **budgeted resource**
  (points) rather than free actions. https://store.steampowered.com/news/app/1162750/view/7377534039862149085
- Pattern summary: opinion is a *number you can read and argue with*, actions have *costs and
  risks*, and relationships are *events you can list*.

### 2.2 Treaty offers

- An offer arrives as a **card**: proposer crest, terms (what they give / what they want),
  duration, and an AI-flavor line ("The Fire ants grow bold…"). Buttons: Accept / Reject /
  Counter (counter only for trade/tribute tiers).
- Offers should **expire** (visible countdown) — urgency without punishment.
- AI responses to *your* proposals: show the proposal in a "sent" state with a delay and a
  probability hint derived from opinion ("Likely: opinion +20"), then a response card. Never
  resolve silently.

### 2.3 Reputation / opinion legibility

- Per-colony **opinion bar** (−100…+100) with a **drift arrow** (rising/falling) and a
  **recent-events list with deltas** ("You stole brood: −15", "Trade agreement: +5",
  "Forged trail exposed: −40"). The deltas teach the player the opinion model by example —
  this is the single most effective way to make an abstract AI model legible.
- **Reputation is global and visible**: betraying a pact applies a marked "oathbreaker"
  penalty to *all* colonies' opinion of you, shown as a persistent badge with tooltip. The
  player should never learn about betrayal costs by dying to a coalition.

### 2.4 War and peace

- **Declare war**: confirmation dialog that lists consequences (current pacts broken, opinion
  hit with third parties, coalition risk estimate from the balance-of-power model). CK3's
  lesson: *show the requirements and the fallout before the button, not after*.
- **Peace offer**: available during war; terms scale with military situation (the AI values
  territory/brood/tribute differently); white peace possible at great opinion cost.
- War/peace state is shown on the **colony chips** (top strip) and on the minimap (colony ring
  color), so the diplomatic state of the world is readable without opening anything.

### 2.5 Spy actions

Design each spy action as a card with: **cost** (spy-ant population + food), **travel time**,
**success %**, **detection risk %**, **cooldown**, **outcome range**, and **requirements**.
CK3's intrigue lifestyle is the reference for "actions with visible risk rolls and delayed
reveals"; Songs of Syx's point system for "diplomacy as a budget".

- **Observe**: send a spy ant to a jar; while embedded, the colony panel shows live population/
  brood/army estimates (with a "estimate ±" uncertainty until deep coverage).
- **Sow discord**: lowers colony A's opinion of colony B; visible as an opinion-delta event in
  B's log *only if discovered* — otherwise the player sees the drift arrow and has to infer.
- **Poison queen**: slow-acting assassination; detection risk rises with target's guard
  coverage; success = colony destabilizes (brood output drop) before queen death; failure =
  casus belli + opinion crash with the target *and* exposure of the spy.
- **Forge trails**: write a fake pheromone message (fake border incident, fake troop movement)
  that AI colonies may act on; if the trail is traced, the forger eats the reputation hit.
- Spies are **ants with faces in the log**: every spy operation produces a line in the event
  log with a small ant icon — diegetic continuity.

### 2.6 Making AI intentions legible (the core problem)

Abstract AI intentions become legible through **three surfaces**, in order of importance:

1. **Behavior on the map** — troops massing, trails being forged, spies seen near a jar. The
   player's eyes are the best intent detector; never hide the evidence.
2. **The intel panel** — per-colony "last known" state: observed army composition (with
   staleness timestamp), observed research, opinion trend sparkline, coalition notices
   ("Fire ants and Bullet ants are consolidating against the leader"). Stale intel is labeled
   with its age — uncertainty is a feature, not a bug.
3. **Stated grievances** — AI colonies *say* why they are upset (event log lines in the
   colony's voice). CK3's hooks/boons work because the AI's model is externalized as text the
   player can read and manipulate.

---

## 3. Tutorial / help patterns

- **Optional, skippable, re-runnable.** The door task says tutorial lives in a Help menu as
  single sentences. Pattern: first run offers a tour (dismissible in one key), tour state is
  persisted, Help → "Replay tour" always available.
- **One sentence per callout, anchored to the element.** Spotlight the HUD zone (dim the rest),
  one sentence, "Next/Skip". 8–10 callouts max: resources bar, command card, minimap, colony
  chips, time controls, rally, espionage, autosave note.
- **Teach by doing where possible.** SC2's campaign teaches through mission design; our
  equivalent: the first food source is always near your jar mouth, the first spy opportunity
  arrives as an in-game event card, not a tooltip.
- **Contextual tooltips everywhere**: hover any button → name + one line + hotkey. SC2's
  convention of **holding Shift to reveal all hotkeys at once** is verified (hotkey page) and
  is a great "show me everything" affordance.
- **Help menu as reference**: tabs — Basics (one sentence per zone), Controls (full hotkey
  table), Diplomacy, Espionage, Story (collected scraps), Options. The hotkey table doubles as
  the Bycer-style "educational UI": players learn keys *from* the UI, not from a manual.
- **Implicit teaching via alerts**: "idle worker" ping, "food critical" ping, and the first
  treaty offer arriving as a card each teach a system with zero prose.
- Research anchor: interactive tutoring in StarCraft II is an active research area (ExInCOACH,
  *Information Fusion* — https://www.sciencedirect.com/science/article/abs/pii/S1566253526000308,
  403 to bots but indexed); Celia Hodent's Game UX Summit 2016 summary
  (https://celiahodent.com/game-ux-summit-2016-ux/) covers navigation-UI iteration sessions —
  both support "teach through the interface, iterate on real confusion".

---

## 4. Autosave / UX trust

- **Clear indicator, manual fallback.** A UX-evaluator study (ACM, "A Multi-Session Study of UX
  Evaluators Collaborating with…", https://dl.acm.org/doi/10.1145/3772318.3790536 — 403 to
  bots, indexed) recommends exactly: "Introduce an auto-save feature with a clear indicator and
  offer a manual save." Implement: autosave every 60 s + on major events (colony eliminated,
  treaty signed, war declared, queen lost); indicator "✓ autosaved 12:34" fades after ~2 s;
  hover shows full timestamp + "stored in this browser"; a manual "Save now" in the pause menu.
- **Failure states are trust-killers.** If localStorage is unavailable (private mode, quota),
  show a persistent chip: "Autosave unavailable — progress lives only in this tab." Platform
  certification treats save state as a first-class requirement: Xbox cert requires saves to
  survive updates and users to be *notified* when a save cannot be loaded
  (https://learn.microsoft.com/en-us/gaming/gdk/docs/store/policies/console/console-certification-requirements-and-tests,
  fetched: "Save-Game Compatibility" section — saves must keep working after content updates;
  users must be notified when a save can't load). Translate to browser: **version your save
  key**, and on version mismatch offer "start fresh" rather than corrupting.
- **Show what was saved**: the indicator should imply *what* (whole simulation state) — a
  tooltip "colony, armies, treaties, spies, story progress" removes ambiguity.
- **Never autosave mid-dialog**: queue the save until a confirmation dialog closes, so a
  reload never resumes inside a modal.

---

## 5. Diegetic story delivery (Portal-style scraps)

- **Portal's grammar** (Galey, "Behind the Scenes at ApertureScience.com: Portal and Its
  Paratexts", *Games and Culture* 2023 — https://pmc.ncbi.nlm.nih.gov/articles/PMC10170568/,
  fetched in full): the franchise's story lives in *found objects* — graffiti left by previous
  occupants ("the cake is a lie" began as chamber graffiti), a hidden lair with a username and
  password scrawled on the wall, and `notes.exe` — a company history unlocked only by
  following the in-game trail. The pleasure is "sneaking backstage": the story is optional,
  physical, and *earned by exploration*, and it never interrupts the play loop.
- Rules for our scraps, derived from that grammar:
  1. **Scraps are world objects** — jar labels, the professor's notes, post-it notes on the
     shelf, a found magazine page. Rendered as 3D paper props with a subtle hover glow.
  2. **Reading is an overlay, not a cutscene.** Click a scrap → paper-styled panel opens; the
     sim soft-pauses (0.25× or full pause with a "paused — reading" watermark, per §1.8);
     close returns to the exact camera state.
  3. **Optional and collectible.** Read scraps are catalogued in Help → Story (a "scrapbook"
     list); unread scraps show as a count on the Help tab, never as a forced popup.
  4. **Diegetic voice.** The professor's notes are bureaucratic-obsessive (Portal's
     ApertureScience.com satirizes corporate positivism through *forms*); jar labels are
     deadpan scientific; found papers are older and weirder. The tone difference *is* the
     storytelling.
  5. **Trail, not dump.** A few scraps chain: a label mentions a cracked jar; a note explains
     why the jar cracked; a post-it reacts to a battle that happened on the shelf. Story
     responds to sim state where cheap (a note about "the war of the sugar pile" appears after
     a big battle).
- Diegetic-UI support: Firewatch's UI-as-world-object teardown
  (https://www.gamedeveloper.com/design/how-firewatch-s-ui-enhances-player-immersion) and the
  Theseus thesis on diegetic UI and immersion
  (https://www.theseus.fi/bitstream/72be1585-65a6-4824-a0f1-20debbbe80e3/download) both
  confirm the pattern: world-integrated interfaces raise immersion *when the function stays
  legible* — our scraps keep full legibility (large paper type) inside the diegesis.

---

## 6. WebAudio sound design for ants and RTS

### 6.1 What ants actually sound like

- Ants stridulate: a scraper (plectrum) rubbed across a ridged file (pars stridens), "like the
  dragging of a phonograph needle across a vinyl record" — Wikipedia, *Stridulation*
  (https://en.wikipedia.org/wiki/Stridulation, fetched). The page hosts **real recordings of
  ant stridulation** (*Pachycondyla apicalis*, *P. verenae*, *Pheidole pallidula* workers) and
  cites work on black imported fire ant (*Solenopsis richteri*) stridulation sounds "in
  different situations" — i.e. ant clicks vary by context (alarm, recruitment, disturbance).
- Acoustic consequence: stridulation is a **click train** — a rapid repetition of broadband
  ticks (file teeth passing the scraper), perceived as a rasp/buzz at high rates and as
  discrete clicks at low rates. That is the synthesis target: not a tone, but *pulsed noise*.
- Insect acoustic monitoring literature (Royal Society *B. R. Soc.* 2024,
  https://royalsocietypublishing.org/rstb/article/380/1928/20240046/234948 — 403 to bots,
  indexed) confirms insect sounds dominate natural soundscapes and are species-diagnostic —
  useful justification for giving each colony species a distinct sonic signature.

### 6.2 Synthesis recipes (all procedural, no samples)

- **Click train (the ant voice)**: white/pink noise → bandpass (Q ~8, center 2–8 kHz per
  species) → amplitude-gated by a click train: either (a) an `OscillatorNode` (square, 100–800
  Hz) used as an AudioParam modulator on a `GainNode`, or (b) pre-rendered into an
  `AudioBuffer` at load (cheap: one buffer per species variant) and played via
  `AudioBufferSourceNode` with `playbackRate` jitter ±5% (the web.dev game-audio article
  recommends playbackRate variation to avoid machine-gunning —
  https://web.dev/articles/webaudio-games, fetched).
- **Species registers**: follow Bernie Krause's biophony rule as quoted in the Battlefront II
  sound interview (A Sound Effect, https://www.asoundeffect.com/star-wars-battlefront-2-sound/,
  fetched): in equilibrium, each species "sits in its own unique register across the audio
  spectrum, in terms of frequency, but also with variation in duration and tempo". Map:
  workers = mid rasp (3–5 kHz, slow trains), soldiers = fast sharp clicks (6–9 kHz, rapid
  trains), queen = low pulsed hum (80–150 Hz sawtooth through lowpass + slow click overlay),
  brood = faint high ticking (10 kHz, sparse). Five colonies then occupy five distinct
  registers — the mix self-organizes.
- **Mandible/sting snaps**: 5–20 ms noise bursts through a bandpass, random pitch — the
  "individual" one-shots, but see §6.3: they are *pooled and rationed*, never per-ant.

### 6.3 Faking "many creatures": beds, pools, voice budgets

The Battlefront II interview documents the professional pattern for "a big cast making the
battle feel real": ambience **beds** plus a **"Big World" system of runtime-triggered one-shot
assets** placed around the listener "to add variety, randomness and positional enhancers" —
not per-entity continuous audio. Apply at ant scale:

- **Never one voice per ant.** 500–1500 ants → at most one *bed* voice per colony (a looping
  stridulation buffer, `PannerNode`-positioned at the jar, gain scaled by colony activity and
  camera distance) plus a rationed one-shot trickle.
- **Pre-rendered buffers, pooled sources.** Generate each sound's `AudioBuffer` once at load
  (synthesis is offline work; `OfflineAudioContext` can render them). At play time, create
  `AudioBufferSourceNode`s from a small pool; nodes are the expensive thing, buffers are not.
- **Voice caps and stealing.** FMOD's core-API docs describe the middleware standard: a
  maximum number of concurrent voices with automatic culling of the least important
  (https://www.fmod.com/docs/2.04/api/managing-resources-in-the-core-api.html — fetched:
  "System::setSoftwareChannels sets the maximum number of concurrent real voices", voice
  limiting culls by priority). Implement the same in ~40 lines: a priority queue of active
  voices; when a new sound arrives over cap, steal the lowest-priority (importance, distance,
  age) voice.
- **Master compression.** web.dev is explicit: with "large numbers of individual sounds…
  played simultaneously", insert a `DynamicsCompressorNode` before the destination to control
  peaks and avoid clipping; MDN's best-practices page covers the autoplay policy (create or
  `resume()` the `AudioContext` inside a user gesture) and `AudioParam` scheduling
  (https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Best_practices, fetched).
- **Visibility**: pause/suspend the context when the tab is hidden (web.dev's closing tip) —
  also saves CPU during long sims in background tabs.
- **Spatialization**: one `AudioListener` following the camera; `PannerNode` per bed/battle
  (MDN spatialization guide, linked from the MDN Web Audio overview). Distance model +
  `refDistance`/`maxDistance` give the "battle far away is a distant rasp" for free.

### 6.4 Battle cacophony under a voice budget

- Each **battle** (not each ant) gets one **texture voice**: a 4–6 s looped buffer mixing
  click trains at 2–3 rates + snap bursts + occasional sting; gain scales with battle size;
  `PannerNode` at the battle centroid. Cap: **3 audible battle textures**; beyond that, cull
  by (size × proximity to camera) and fold smaller battles into the nearest texture's gain.
- One-shots (death snaps, queen alarm) are rationed per battle: **≤ 8 per 2 s**, priority
  player-relevant → near camera → recent. This is the FMOD voice-stealing rule applied.
- **Escalation**: web.dev documents the intensity-mix technique — several same-length mixes
  crossfaded with equal-power curves as intensity rises. Use three layers (calm bed → tension
  pulse → **war-drum layer**: synthesized membrane = sine 60–100 Hz pitch-drop + noise burst
  at 60–90 BPM) crossfaded by a global threat metric (battles count, colony proximity, war
  state). A war declaration fires a stinger (low sawtooth swell + drum hit) over the fade.
- The drum layer is the "war-drum-style escalation" the brief asks for: it is *music*, so it
  gets its own gain node and can duck under UI sounds.

### 6.5 UI sounds, ambience, misc

- **UI click**: 8 ms noise burst → bandpass ~2 kHz + a short sine blip (880/1320 Hz), 3
  pitch variants pooled (web.dev cites Warcraft's unit-click variation pool as the pattern).
  Distinct sounds for: select (soft tick), command accepted (double tick), command denied
  (low buzz), button hover (very quiet tick, throttled).
- **Basement ambience**: brown noise → lowpass 200 Hz (fridge hum ~120 Hz + room rumble),
  plus randomized creak one-shots every 20–60 s; a small-room `ConvolverNode` reverb (IR
  synthesized as decaying noise — web.dev's room-effects section) sells "basement" for battle
  snaps. One bed + one creak slot; creaks are the "Big World" randomness at house scale.
- **Diplomacy sounds**: paper rustle (bandpass noise 3–8 kHz with amplitude flutter) for
  scraps/treaty cards; treaty signed = soft two-note chime; war declared = stinger (§6.4);
  spy success = near-silent click train + whoosh; poison = bubbling (LFO on lowpass); forged
  trail = *reversed* click train (pre-render reversed buffer — a nice diegetic "wrongness").
- **Research/tech complete**: two-note chime distinct from UI clicks (sine + fifth harmonic).
- **Colony alarm / queen call**: low pulse + fast click train overlay; used for under-attack,
  betrayal reveal, colony elimination (elimination = the alarm dissolving into a slow fade —
  the sound of extinction).

### 6.6 Browser audio constraints checklist

- Create/resume `AudioContext` on first user gesture (MDN best practices — fetched).
- Suspend on `visibilitychange` hidden; resume on visible (web.dev).
- Master chain: category gains → `DynamicsCompressorNode` → destination; keep peaks < 1.0
  (web.dev clipping section; `AnalyserNode` can meter if needed).
- Use `AudioParam` scheduled methods (`setValueAtTime`, `linearRampToValueAtTime`) for
  crossfades instead of per-frame `.value` writes (MDN best practices).
- No samples anywhere: every buffer is synthesized at load (§6.2) — satisfies the "all audio
  synthesized WebAudio" requirement and keeps the repo asset-free.

---

## 7. Mobile warning + desktop-first input

### 7.1 Detecting "not a desktop"

- Feature-detect, don't UA-sniff: `matchMedia('(pointer: coarse)').matches` or
  `matchMedia('(hover: none)').matches` plus a viewport check (`innerWidth < 1024`). MDN's
  `@media (hover)` page (fetched) documents exactly this: `hover: none` means "the primary
  input mechanism cannot hover… e.g., many mobile devices emulate hovering on long tap".
- Overlay content: "Pocket ecosystem needs a mouse and keyboard — please open on a desktop."
  Include a small "play anyway" escape (tablet-with-keyboard users exist); the escape downgrades
  tooltips to tap-to-show and keeps the game running. The overlay is dismissible *by choice*
  but re-arms on resize back to coarse pointer.
- Also handle the in-between: narrow desktop windows (< 1024 px) get a "window too small"
  hint bar rather than the mobile overlay.

### 7.2 Desktop input conventions

- Left-drag box select; left-click select; **right-click = context command** (move/attack/
  gather on whatever is under the cursor — the WC3/SC2 smart-command convention); right-drag
  or middle-drag or arrow keys = camera; wheel = zoom; **Esc = cancel** current command/
  placement (SC convention, verified hotkey page).
- Nothing critical may be hover-only: every tooltip has a click/tap equivalent; hotkeys are
  always shown on buttons (Bycer §1.1).
- No drag-and-drop for commands (RTS players expect click-button-or-hotkey); drag is only for
  selection and camera.

### 7.3 Hotkey standards (verified against the SC wiki + Bycer's convention rule)

Keep the StarCraft letter map for universal abilities — it is the genre's lingua franca:
M move, S stop, H hold position, P patrol, A attack-move, G gather, C return cargo, R rally
point, F1 idle workers, F2 all military, Space last alert, Backspace home base, Ctrl+1–9 /
1–9 / double-tap control groups, Tab subgroups, Shift tooltips, −/= speed, pause. Add our
panel keys (B brood, N tech, O diplomacy, K espionage, U help, L log) and job keys
(F forage, T tend, D dig, G guard) — all printed on their buttons, all listed in Help →
Controls. Bycer's rule holds: consistent letter associations (universal abilities = SC letters;
panels = first letter of the panel name where free) make the map learnable.

---

## 8. Actionable spec

### 8a. HUD layout spec

Desktop-first, 1280×720 minimum, scales to 2560×1440; all HUD in DOM over the WebGL canvas.

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ TOP BAR (44px)                                                               │
│ [crest+name+species] [food 1,240 ▲+12/m] [brood 38] [pop 412/500]           │
│                     [⏸ | 0.5× 1× 2× 4×]        [alert toasts stack here]    │
│                                                    [✓ autosaved 12:34]      │
├──────────────────────────────────────────────────────────────────────────────┤
│ COLONY STRIP (top-right, 5 chips, always visible)                           │
│ [Carpeter ⚔][Bullet ☮ +32▾][Fire ☠][Leaf ✉][Slavemaker 👁]                  │
│   chip = crest, species color, war/peace/truce icon, opinion bar, spied eye │
├──────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│                      3D SHELF / JARS (full bleed)                            │
│                                                                              │
├─────────────────────────────┬────────────────────────────────────────────────┤
│ BOTTOM PANE (~190px)        │  SEAT MAP (hand-drawn graph-paper minimap,    │
│ [selection: 412 ants]       │  220×160px, bottom-right corner of pane)      │
│ [queen hp bar]              │  - jars=circles, food=ink dots (shrink),      │
│ ── command card grid ──     │    battles=red X, camera rect, pings on event │
│ [train][jobs][rally][stance]│  - click = move camera; ping = Alt+click      │
│  each: icon+hotkey+cost+qty │                                                │
│ [alert feed: 3 toasts]      │                                                │
└─────────────────────────────┴────────────────────────────────────────────────┘
```

Zones and rules:

1. **Top bar** — resources with trend arrows; time controls cluster (pause button + 4 speed
   segments, current highlighted); autosave indicator at far right (fades after 2 s, hover =
   timestamp + scope tooltip). Pause dims world + "PAUSED" watermark; panels stay usable while
   paused.
2. **Colony strip** — 5 chips; click chip → diplomacy panel focused on that colony. This is
   the diplomatic macro-glance surface (§1.7).
3. **Bottom pane left** — selection summary (counts by caste), queen health, command card grid
   (8–12 slots: train caste ×3, jobs ×4, rally, stance, context), alert feed above it (3
   toasts, click = jump camera).
4. **Bottom pane right** — seat map minimap (diegetic: professor's graph-paper shelf map).
5. **World overlays** — selection rings, rally flag + faint trail, battle markers, scrap
   hover-glow + "read" hint, spy-ant icons when observed.
6. **Hotkeys** — full map in §7.3; every button prints its key; Shift reveals all keys
   (SC2 convention).

### 8b. Interaction map

- **Select**: left-drag box; Shift+click add/remove; Ctrl+click all-of-type-on-screen;
  double-click all-of-type-on-shelf; Tab cycles subgroups; Ctrl+1–9 assign, 1–9 select,
  double-tap select+center; F1 idle workers; F2 all military; F3 queen/home jar.
- **Command**: right-click context (ground=move, enemy=attack, food=gather, own jar=enter);
  R then click = rally point (flag at tunnel mouth); A/M/S/H/P/G/C universal abilities;
  click command-card buttons = same actions; Esc cancels current command/placement.
- **Camera**: arrow keys, middle-drag, wheel zoom, Backspace = home jar, Space = last alert
  (pause is the big HUD button; `−`/`=` cycle speed 0.5→1→2→4).
- **Diplomacy**: O opens panel; click colony chip to focus; treaty/spy cards are click-driven
  (no drag); confirmation dialogs for war/betray with consequence lists.
- **Reading scraps**: hover scrap → glow + cursor hint; click → paper overlay, sim soft-pauses
  (0.25×, watermark "reading"); Esc/click-outside closes, camera restored.
- **Help**: U opens; tabs Basics/Controls/Diplomacy/Espionage/Story/Options; "Replay tour"
  in Basics.
- **No hover-only information anywhere**; every tooltip has a click equivalent.

### 8c. Diplomacy + spy panel spec

Layout (modal-ish panel, ~720×480, game keeps running behind at current speed):

- **Left column (200px)**: list of the 4 other colonies — crest, species color, status icon
  (war/peace/truce), opinion bar (−100…+100) with drift arrow, spied-eye icon, coalition badge.
- **Center (selected colony)**:
  - Header: crest, name, species, stance, opinion number + bar.
  - **Opinion breakdown**: recent events with deltas (latest 6), each line diegetic ("You
    stole brood from their nursery — −15").
  - **Treaties**: active pacts (terms, duration, "break" button with betrayal-cost tooltip).
  - **Actions** (cards): Non-aggression / Trade / Tribute (food slider) / Joint war (req:
    opinion ≥ +20 and shared enemy) / Hostage larvae / Declare war / Offer peace. Each card:
    cost, requirement list, expected-outcome hint ("Likely to accept: opinion +20"), cooldown.
  - **Espionage** sub-tab: Observe / Sow discord (pick target) / Poison queen / Forge trail
    (pick message type). Each card: spy cost, travel time, success %, detection risk,
    cooldown, outcome range. Sent ops show as "in transit" with progress.
- **Right column (intel)**: last-known colony state — observed army composition (staleness
  timestamp), observed research, opinion sparkline, coalition notices, spy coverage %.
- **Event log** (toggle L): all diplomatic/spy/battle events with deltas, filterable by
  colony; every spy op gets a line with a small ant icon.
- **Betrayal**: breaking any pact sets an "oathbreaker" badge; tooltip: "All colonies' opinion
  of you −20 for 5 minutes"; the badge is visible on every chip.

### 8d. Help / tutorial structure

- **First run**: 9 single-sentence callouts, spotlight-anchored, each with Next/Skip;
  "Skip tour" always visible; completion/skip persisted in localStorage; re-runnable via
  Help → Basics → "Replay tour".
- Callout order: 1 resources bar, 2 command card, 3 seat map, 4 colony chips, 5 time controls,
  6 rally point, 7 espionage, 8 autosave note, 9 story scraps ("papers on the shelf hold the
  professor's notes — click to read").
- **Help menu tabs**: Basics (one sentence per zone + replay tour), Controls (full hotkey
  table), Diplomacy (opinion model in 3 sentences + betrayal rule), Espionage (4 actions,
  risk model), Story (scrapbook of read scraps, count of unread), Options (volume, speed
  defaults, tour reset, save management: Save now / export / wipe with confirm).
- **Tooltips**: hover = name + one line + hotkey; Shift = all hotkeys visible; disabled
  buttons explain their requirement.
- **Implicit teaching**: first food source near jar mouth; first treaty offer arrives as a
  card; idle-worker and food-critical alerts each teach a system without prose.

### 8e. Audio synthesis recipe list + voice budget rules

All buffers synthesized at load (no samples). Master chain:
`category gains → DynamicsCompressorNode → destination`; context created/resumed on first
gesture; suspended when tab hidden.

| # | Sound | Synthesis technique | Budget rule |
|---|-------|--------------------|-------------|
| 1 | UI click / select / deny | 8 ms noise burst → bandpass 2 kHz + sine blip (880/1320/196 Hz); 3 pitch variants | pool of 4 sources; throttle hover ticks to 1/150 ms |
| 2 | Colony stridulation bed (per species) | noise → bandpass (worker 3–5 kHz, soldier 6–9 kHz) → click-train AM (square osc 100–800 Hz as GainNode modulator) → pre-rendered 3 s loop buffer | 1 loop per colony (≤5); `PannerNode` at jar; gain ∝ activity × camera distance; cull colonies off-screen |
| 3 | Queen pulse | sawtooth 80–150 Hz → lowpass 300 Hz + slow click overlay (pre-rendered) | 1 per living queen (≤5), low gain |
| 4 | Battle texture | 4–6 s loop: 2–3 click-train rates + snap bursts + sting; `playbackRate` jitter ±5% | ≤3 concurrent; cull by size × proximity; fold smaller battles into nearest |
| 5 | Battle one-shots (snap, alarm) | 5–20 ms noise burst → bandpass, random pitch from 4 pre-rendered variants | ≤8 per battle per 2 s; priority: player-relevant → near camera → recent; steal lowest |
| 6 | War-drum escalation layer | sine 60–100 Hz pitch-drop + noise burst, 60–90 BPM; 3 intensity mixes (bed/tension/drums) equal-power crossfaded by threat metric | 1 music bus; own gain; ducks under UI |
| 7 | War-declaration / betrayal stinger | low sawtooth swell (lowpass sweep) + drum hit + reversed click train | 1 slot; 3 s cooldown |
| 8 | Basement ambience | brown noise → lowpass 200 Hz (fridge 120 Hz + rumble); creak one-shots every 20–60 s; small-room `ConvolverNode` (decaying-noise IR) | 1 bed + 1 creak slot |
| 9 | Paper rustle / treaty signed | bandpass noise 3–8 kHz with amplitude flutter; two-note chime | pooled, ≤2 |
| 10 | Spy ops | observe: near-silent click train + whoosh; poison: LFO-modulated lowpass bubbling; forge: *reversed* click-train buffer | ≤2 concurrent |
| 11 | Tech complete / brood ready | two-note chime (sine + fifth), distinct from UI | pooled, ≤2 |
| 12 | Colony elimination | colony alarm (low pulse + fast trains) dissolving into slow fade + reverb tail | 1 slot per elimination |

Hard caps (voice-stealing, FMOD-style priority queue): **≤32 active source nodes total;
≤12 one-shots; ≤8 loops; ≤1 new node per category per frame**. Steal order: lowest
importance → farthest from camera → oldest. Registers follow Krause's rule (§6.2): workers
mid, soldiers high-fast, queen low, brood faint-high — five colonies, five registers, mix
self-organizes.

---

## 9. Sources

Fetched in full this session:

1. Josh Bycer, "UI Strategy Game Design Dos and Don'ts", Game Developer (2015) — https://www.gamedeveloper.com/design/ui-strategy-game-design-dos-and-don-ts
2. StarCraft Wiki, "Hotkey" (SC1 + SC2 hotkey reference: control groups, F1/F2, rally R, Space alert, Shift tooltips, speed keys) — https://starcraft.fandom.com/wiki/Hotkeys
3. Boris Smus, "Developing Game Audio with the Web Audio API", web.dev (sound pools + playbackRate variation, equal-power intensity crossfades, clipping + DynamicsCompressorNode, positional audio, pause-on-hidden) — https://web.dev/articles/webaudio-games
4. MDN, "Web Audio API" overview (node graph, sources, effects, spatialization links) — https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API
5. MDN, "Web Audio API best practices" (autoplay policy: create/resume in gesture; AudioParam scheduling; user controls) — https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Best_practices
6. MDN, "`@media (hover)`" (hover: none = touch-primary detection) — https://developer.mozilla.org/en-US/docs/Web/CSS/@media/hover
7. A Sound Effect, "How Star Wars Battlefront II's stellar sound was made" (Big World one-shot system, ambient beds, Krause biophony registers, music/SFX timing) — https://www.asoundeffect.com/star-wars-battlefront-2-sound/
8. Alan Galey, "Behind the Scenes at ApertureScience.com: Portal and Its Paratexts", *Games and Culture* 18(4), 2023 (Portal graffiti/hidden notes/paratext storytelling) — https://pmc.ncbi.nlm.nih.gov/articles/PMC10170568/
9. Wikipedia, "Stridulation" (file-and-scraper mechanism; real ant stridulation recordings: *Pachycondyla*, *Pheidole*; fire ant *Solenopsis richteri* reference) — https://en.wikipedia.org/wiki/Stridulation
10. Xbox console certification requirements (save-game compatibility; notify user when a save can't load) — https://learn.microsoft.com/en-us/gaming/gdk/docs/store/policies/console/console-certification-requirements-and-tests

Confirmed live (HTTP 200) but not fetched in full this session:

11. Songs of Syx v66 dev blog — opinion UI, emissaries rework, diplomatic point system — https://store.steampowered.com/news/app/1162750/view/7377534039862149085
12. CK3 Wiki (diplomacy skill/lifestyle pages confirmed via disambiguation; deep pages bot-walled) — https://ck3.paradoxwikis.com/Crusader_Kings_III_Wiki
13. FMOD docs, "Managing resources in the Core API" (voice limits, software channels, culling) — https://www.fmod.com/docs/2.04/api/managing-resources-in-the-core-api.html
14. Celia Hodent, "Game UX Summit 2016 — All Sessions Summary" — https://celiahodent.com/game-ux-summit-2016-ux/
15. Game Developer, "How Firewatch's UI Enhances Player Immersion" (diegetic UI) — https://www.gamedeveloper.com/design/how-firewatch-s-ui-enhances-player-immersion
16. Theseus thesis, "Effects of Diegetic User Interface on Immersion and User Experience" — https://www.theseus.fi/bitstream/72be1585-65a6-4824-a0f1-20debbbe80e3/download

Indexed by search, 403 to bots (real papers):

17. ACM, "A Multi-Session Study of UX Evaluators Collaborating with…" (recommends clear autosave indicator + manual save option) — https://dl.acm.org/doi/10.1145/3772318.3790536
18. ExInCOACH, *Information Fusion* (interactive tutoring in StarCraft II) — https://www.sciencedirect.com/science/article/abs/pii/S1566253526000308
19. Royal Society *B. R. Soc.* 380:20240046 (2024), "Acoustic monitoring for tropical insect conservation" — https://royalsocietypublishing.org/rstb/article/380/1928/20240046/234948
20. ACM, "Inspirational Patterns for Human-Swarm Interaction Design" (2026; swarm unit-control patterns referencing SC2/Supreme Commander) — https://dl.acm.org/doi/10.1145/3829807.3829860

Books / referenced media:

21. Kevin Saunders & Jeannie Novak, *Game Development Essentials: Game Interface Design*, Course Technology, 2007 (minimap pinging for off-screen events).
22. "Smart Sound Design Using Modularity" GDC talk video, referenced by source 7 — https://www.youtube.com/watch?v=0V4ywuKqDGU (YouTube unreachable from this sandbox; cited as referenced in source 7).
23. Bernie Krause, *The Great Animal Orchestra* (biophony niche-register rule), as quoted in source 7.
