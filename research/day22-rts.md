# Day 22 — Pocket Ecosystem: RTS Design Research (AoE2 + colony sims)

Research notes for the day-22 entry: a three.js browser RTS. Five ant colonies on a basement
shelf; the player commands one via RTS **macro** (train castes, assign workers to jobs, queue
research, select + command armies — light micro only). Win condition: last colony standing.
Runs are 20–60 minutes with pause / 0.5× / 1× / 2× / 4× time controls. Food sources on the
shelf are finite and **deplete as harvested**. Battles are visible real-time with caste
composition. ~10-node tech tree. The user explicitly asked for Age of Empires II (DE) design
research.

This document synthesizes what AoE2 and the colony-sim genre teach us, then ends with an
actionable spec (pacing curves, command UI, AI behavior, HUD).

---

## 0. TL;DR

- **AoE2's core loop is "villagers are everything."** One worker unit does all gathering; every
  soldier, building and tech is a conversion of villager-time into power. Idle worker time is
  the dominant snowball: ~60 s of Town Center idle time in a 20-minute game ≈ three villagers
  behind, and the deficit compounds (AoEAuthority).
- **Scarcity is the engine, not a timer.** Trees fall, herds die, gold veins empty — depletion
  *forces* expansion and map contestation. The losing-to-winning arc is "your safe food is
  gone, the rich food is contested."
- **Timing comes from temporary advantages.** A "timing push" is an attack made while an
  upgrade, unit type, production lead, or opponent vulnerability is temporarily true (ReplayDojo).
  Windows are short; missed windows create the drama.
- **Counters are soft (attack bonuses), not hard rock-paper-scissors.** AoE2 units carry
  "+X attack vs cavalry/archers" bonuses, so composition matters but mixed armies stay viable.
  Counters are communicated via tooltips, damage-type icons and community counter-charts.
- **Workers must stay out of combat.** Fragile, slow, expensive-to-replace workers are the
  harassment target; combat belongs to a separate soldier layer. This is both an AoE2 truth and
  a colony-sim truth (ants: workers forage, soldiers fight).
- **Anti-snowball design keeps 5-way FFA alive.** Population caps, defender's advantage,
  "winner must defend more territory," and subtle upkeep-style drains prevent a small early
  lead from deciding the game (McCole, *Anti-Snowball Design in RTS*).
- **AI should be fair, not superhuman.** The fun part of RTS AI is making it *play the game*
  (build orders, timing attacks, booming vs all-in), not execute perfectly. Difficulty via
  cheating is widely disliked; difficulty via better timing/scouting reads is not.
- **Colony sims teach pressure pacing.** RimWorld's storytellers (rising tension with breathing
  room), Antopolis (brood that must be fed, three-way war, seasons/disease), Microtopia
  (one system at a time, then automation), They Are Billions (turtling vs defense rhythm),
  SimAnt (indirect control of a superorganism).
- **Command UI = surface macro decisions, hide micro.** Queues, job-assignment panels, rally
  points, idle-worker hotkeys, overlays ("watch the colony think"), and pause/speed controls.

---

## 1. AoE2's economy loop: villagers are everything

### 1.1 The single-unit economy

In AoE2, **villagers are the only unit that gathers resources**. Every soldier, every building,
every technology is ultimately villager-time converted into power. This creates a single,
legible currency: *worker-seconds*. The AoE2 wiki's Villager page documents the baseline
(gather rates ~0.5 resource/sec depending on type, carry 10, weak attack, can build/repair/generate
gold in markets) — the exact numbers matter less than the structure: one unit type, one job,
many uses.
Sources: https://ageofempires.fandom.com/wiki/Villager ;
https://ageofempires.fandom.com/wiki/Black_Forest (map context).

Consequences that transfer directly to an ant game:

- **Population is the real resource.** Houses (or brood chambers / nest capacity) cap population,
  so every decision is "what is this population slot worth right now — another forager, another
  soldier, or saving for a timing push?"
- **Idle time is the hidden clock.** A villager standing still is a villager whose production
  cost was already paid but whose output is zero.

### 1.2 Idle-time snowballing

AoEAuthority's beginner guidance is blunt: *"In a 20-minute Feudal Age game, just 60 seconds of
TC idle time means you are three villagers behind — that deficit compounds into fewer resources,
slower age-ups, and a losing position."* The snowball is multiplicative: more villagers → more
income → more villagers *and* more army → more map control → more safe income.
Sources: https://aoeauthority.com/guides/age-of-empires-2-beginner-guide ;
https://aoeauthority.com/guides/12-age-of-empires-2-tips-for-beginners

Two design lessons:

1. **The game must constantly remind the player about idle capacity** (idle-worker hotkey,
   idle icon on the TC, "workers idle" alert). Snowballs are fun for the snowballing side and
   miserable for the losing side, so the *player's own* idle time should be visible and the
   *opponent's* snowball should be legible (scouting shows their army size).
2. **Some civs are designed snowballs** (Bengalis: each TC spawns 2 free villagers on age-up;
   Malay: fish traps). AoE2 accepts snowball civs but balances them with counter-civs and
   timing windows. For a 5-colony FFA, one colony can be the "snowball" archetype and the rest
   get anti-snowball tools (see §8.3).

### 1.3 Resource depletion forcing expansion and map control

AoE2 resources are finite *per map*: trees are chopped to stumps, herds are hunted out, gold and
stone veins deplete. Callum McCole contrasts this with Rise of Nations, whose *"lack of resource
depletion and villager drops removes the complexity of placement"* — in AoE2 players must plan
base layout around resource proximity, move drop-off points as trees clear, and eventually
**expand onto new resource clusters**, which is where the enemy is.
Source: https://callummccole.wordpress.com/2020/07/02/what-makes-rts-games-fun-meaningful-base-building/

This is the single most important transfer to Pocket Ecosystem: **finite, depleting shelf food
is what creates the war.** Without depletion there is no reason to leave your nest, no reason
to contest the jar crack, no reason to fight at all. The depletion curve *is* the match script.

### 1.4 The eco-vs-military tension

Every AoE2 decision sits on one axis: **economy now vs security/power now.**

- **Rush** (22-pop Archer rush by minute 10, Dark Age militia, Fast Castle): spend population
  and resources on military *early*, accept a slower economy, win by timing before the opponent
  out-booms you. (AoE2 Coach's Archer guide describes the 22-pop archer rush putting 6–8 archers
  in the enemy base by minute 10, targeting woodlines and gold to cripple the economy.)
  Source: https://aoecoach.com/en/resources/units/archer/
- **Boom** (3–4 TCs, max villagers, turtle): spend everything on economy, accept map loss and
  early pressure, win by out-producing later. The r/aoe4 map-control thread captures the tension:
  *"Choosing to have your army sit in base and wall up your base just so you can freely boom is
  just invitations for your opponent to go out on the map."*
  Source: https://www.reddit.com/r/aoe4/comments/w7gzbl/what_tips_would_you_give_a_new_player_to_improve/
- **Settlement / hybrid**: alternate eco and army investments, trade map control for time.

The tension is dramatic because **it is a real trade-off with information risk**: you must guess
what your opponent is doing (scouting) and commit before you know.

### 1.5 Why "villagers should be kept out of combat" matters

AoE2's design keeps workers out of the fight line for four reasons:

1. **They are fragile and slow** — a handful of enemy soldiers kills a villager line; losing
   workers is often game-losing.
2. **They are expensive to replace** — each villager costs food and *time* from the TC; an army
   unit is often cheaper in opportunity cost.
3. **Their loss is a double blow** — you lose the economy *and* the map presence simultaneously.
4. **It keeps the skill layers separate** — macro (keep workers safe, keep them working) vs
   micro (fight with the army). Harassment (killing workers) is a legitimate *strategy*, not a
   bug: it's how a weaker player sets the stronger one behind.

McCole's base-building essay adds the worker-design rule: *"slow, expensive and/or fragile worker
units are much more interesting than fast and expendable ones because then sniping workers becomes
a specific type of harassment."*
Source: McCole, *Meaningful Base Building* (above).

**For Pocket Ecosystem:** foragers/workers should be non-combatants with a flee/panic behavior;
soldier castes are the only fighters. A raid that kills foragers should feel devastating and
recoverable (workers respawn from brood), never a wipe. This also solves the "ant realism"
question naturally — real colonies split labor the same way.

---

## 2. Pacing: age-ups, timing pushes, and the drama of scarcity

### 2.1 Age-up as a pacing device

AoE2's Dark → Feudal → Castle → Imperial ages are **milestones with resource costs, time costs,
and unlocks**. They pace the match into acts and create "timing" decisions:

- *When* to age up: greed (stay longer, bank resources, stay on an earlier-age timing) vs
  tempo (age up first, get unlocks, pressure). The r/aoe2 feudal-rush thread is explicit:
  *"Beating the opponent to Feudal is not a goal in itself. The longer you stay in Dark Age, the
  more resources you'll have at the beginning of Feudal."*
  Source: https://www.reddit.com/r/aoe2/comments/18cg6uh/learning_to_deal_with_feudal_rush/
- *What* the age-up unlocks (units, upgrades, more TCs) gives each act a new vocabulary.

Exact age costs/times are on the AoE2 wiki (Age page) and vary by civ; the *structure* is what
matters: **a visible, queued, multi-minute investment that changes what is possible.** A ~10-node
tech tree in Pocket Ecosystem should play the same role: each node is an "age-up-lite" with a
cost, a timer, and a unlock that rewrites the player's options.

### 2.2 Timing pushes and power spikes

ReplayDojo's AI-coach reference defines the concept cleanly: *"A timing attack depends on a
temporary advantage: an upgrade, unit type, production lead, or opponent vulnerability. The same
move is early, on-time, or late only relative to those conditions."*
Source: https://www.starcraft2.ai/en/ai-coach (ReplayDojo)

Classic AoE2 timings:

- **22-pop Archer rush** (~minute 10): archers exist, enemy has no spearmen yet.
- **Fast Castle / Castle timing**: hit Castle before the opponent expects it, then use Castle-unique
  units/upgrades while they're still Feudal.
- **Imperial timing push**: the AoEAuthority build library frames it as *"hit Imperial before
  opponent has Imperial-level [units]."* Source: https://aoeauthority.com/build-library
- **Crossbow timing push** (AoE2 Coach): a mass of archers snowballs into an unstoppable crossbow
  window.

The drama comes from **windows being temporary**: the advantage exists *now* and decays. Miss it
and you've spent your economy for nothing; hit it and you convert material into map control or
kills before the enemy can adapt.

### 2.3 Why scarcity/timing creates drama

Three mechanisms stack:

1. **Temporary advantage** (timing) — act now or lose the edge.
2. **Scarcity** (depletion) — the safe option shrinks, so you must eventually take risk.
3. **Defender's advantage** (McCole) — the defender trades better at home, so a push must be
   *overwhelming* to succeed; this makes the attacker's window feel precious and the defender's
   stand feel heroic.

A 20–60 minute match should therefore have **2–4 clear "acts"** separated by scarcity events and
timing windows, not a flat ramp.

### 2.4 Pacing a 20–60 minute match

AoE2's standard 1v1 runs ~30–45 min and naturally divides into: early (eco setup, scouts, first
blood), mid (map control, first age-ups, skirmishes), late (big battles, expansions), endgame
(decisive push). Compressed to 20–60 min, the same shape holds with faster beats (see §10a for
the concrete curve). The key is that **the first 2–3 minutes are always safe and tutorial-ish**,
because the player is still learning the controls; pressure should not arrive before the player
has a working economy.

---

## 3. Army composition and counters

### 3.1 Soft counters, not hard rock-paper-scissors

AoE2 uses **attack bonuses** rather than hard counters: Pikemen deal bonus damage vs cavalry,
Knights vs archers, Camels vs cavalry, Halberdiers vs cavalry, Monks convert any unit (with
requirements). The r/aoe2 "42 civs are only 8 civs" thread discusses counter-civ design (Incas'
Eagle as archer-counter, Slinger as infantry-counter) — counters are *built into civ identity*
but remain soft.
Source: https://www.reddit.com/r/aoe2/comments/x56pw6/42_civs_are_only_8_civs_but_its_a_comprehensive/

Why soft counters work:

- **Mixed armies stay viable.** No army is "wrong," but a one-trick army is punished.
- **Composition reading is a skill.** Scouting tells you what the enemy has; you counter-build.
- **Counters are legible.** "+8 attack vs cavalry" in a tooltip is clearer than "this unit beats
  that unit."

For ants, a natural soft-counter web: **soldiers (melee) > foragers/workers**, **ranged/sprayer
castes > clustered melee**, **armored/heavy castes > ranged but slow**, **fast raiders > economy,
lose to soldiers**. Keep it to ~3–4 soldier types so composition reads at a glance.

### 3.2 Communicating counters to the player

AoE2 communicates counters through:

- **Unit tooltips** showing attack bonuses and damage types.
- **The in-game status panel** (selected unit's attack vs type).
- **Community counter-charts** (wiki, AoE2 Coach unit pages) — the game itself is deliberately
  *not* a chart; players learn by playing.
- **Combat feedback** — you see bonus damage land.

For a browser RTS with limited screen space: put the counter hint **on the train-caste button**
("Soldier — strong vs raiders, weak to spitters"), show **damage-type icons** on health bars, and
log notable matchups in the alert feed. Don't build a full counter-chart UI; teach through
tooltips + feedback.

### 3.3 Army vs base defense

AoE2's base defense is walls, Towers, and the Town Center (which villagers garrison into). The
defender's advantage (McCole) means:

- **Attacking a base is hard** — the defender trades better, has repair, has walls.
- **So attacks target the economy** (villagers, resource lines) rather than the base head-on.
- **Population caps force the attacker to commit** before their advantage decays.

For Pocket Ecosystem: nest entrances/chokepoints are the "walls." A colony that turtles behind a
narrow crack should be *hard* to crack, which is why raids target foragers on the open shelf.
This keeps both playstyles (turtler and raider) viable and makes the shelf geography matter.

---

## 4. Map control and contested geography

### 4.1 Chokepoints and blocking

McCole's blocking essay: base placement can *"block access — walling off, creating choke points
and limiting surface area to reduce the efficiency of melee units,"* but this only matters if the
game is designed so clumping limits DPS. AoE2 maps like **Black Forest** (narrow, forested,
chokepoint-heavy) are the extreme case.
Sources: McCole, *Meaningful Base Building*; https://ageofempires.fandom.com/wiki/Black_Forest

For the shelf: **jar cracks = tunnels/chokepoints**, **rusted lids = defensible plates**,
**fallen jars = bridges/ramps**. A crack that only one colony can defend is a natural flashpoint.

### 4.2 Forward bases

A forward base (a TC or barracks near an enemy resource) extends reach and denies the enemy, but
is vulnerable and costs economy. McCole notes Company of Heroes' anti-snowball twist: when one
player gains most map control, the opponent's *reinforcement distance shortens* — losing map
control isn't purely bad.
Source: McCole, *Anti-Snowball Design in RTS* (below).

For ants: a **satellite nest** or a forward food cache near a rich node is the forward base. It
should be buildable, defensible, and loss-able.

### 4.3 Scouting and information

AoEAuthority's scouting checklist: *"Scouting is information gathering, not random exploration"*
— find your starting sheep (min 0–3), locate gold, watch the opponent's boom.
Source: https://aoeauthority.com/guides/age-of-empires-2-beginner-guide

ReplayDojo: *"The value of a scout is the decision it changes, not the act of seeing the
opponent."* McCole adds that buildings are the best scouting targets and that scouting must be
*fair* — structures at a given timing should be readable.

For Pocket Ecosystem: scouts (a fast, fragile caste) reveal enemy colony state — brood count,
army near the border, which nodes they're harvesting, what they're researching (if visible).
Fog of war / "scent memory" can hide unscouted areas. **Information should change a decision**:
if you can't see whether the enemy is booming or all-in, you can't choose your response.

### 4.4 The shelf as a map

The basement shelf is a natural RTS map: it has **regions** (near the wall = safe/slow, center =
contested, edge = dangerous drop-offs), **chokepoints** (cracks, lid rims), **resource clusters**
(sugar spill, crumbs, dead insect), and **verticality** (fallen jars as ramps/bridges). Design
each colony's start with *asymmetric* access to rich nodes so that expansion is always a choice
with risk.

---

## 5. RTS AI: bots that are fun and fair

### 5.1 How RTS AI plays

Real RTS AI (StarCraft bots, AoE2 community bots) is built from:

- **Build orders** — scripted openings (e.g., "8 workers → pool → army") matched against
  archetypes. ReplayDojo's build matcher compares openings to a catalog and, when confidence is
  low, describes the *shape*: expansion timing, production count, tech branch, first pressure
  window.
- **Timing attacks** — attack when army-value advantage peaks (see §2.2).
- **Booming vs all-in archetypes** — the two fundamental strategies; AI picks one based on map
  and scouting.
- **Hierarchical decision-making** — recent SC2 AI research (arXiv 2508.06042) frames RTS AI as
  strategic (what to build/attack) over tactical (unit control). Justesen's dissertation surveys
  RTS AI and the StarCraft AI competition.
  Sources: https://arxiv.org/html/2508.06042v1 ;
  https://njustesen.github.io/njustesen/publications/justesen-dissertation.pdf

### 5.2 What makes AI fun and fair

The r/truegaming thread on RTS AI difficulty is the key insight: *"the biggest difficulty the
designers make is making something fun to play against. Not something playing [perfectly]."*
Source: https://www.reddit.com/r/truegaming/comments/1it5pk9/

And the AlphaStar story (Ars Technica): an AI beat two pros, *"but it wasn't a fair fight"* —
superhuman APM and precision, not better strategy.
Source: https://arstechnica.com/gaming/2019/01/ai-crushed-two-human-pros-at-starcraft-but-it-wasnt-a-fair-fight/

Design rules for fun AI:

1. **AI plays by the same rules** (no resource cheats by default). Difficulty = better timing,
   less waste, faster decisions, not more resources.
2. **AI has human-like limits** — reaction delay, imperfect scouting, occasional wasted workers.
   This makes it beatable and readable.
3. **AI has visible archetypes** — the player can *read* whether the bot is booming, rushing, or
   turtling (from its buildings, army, and harvest behavior). Predictability is fun.
4. **AI adapts at the strategic level** — if the player turtles, the AI raids; if the player
   all-ins, the AI turtles and out-booms. This is the "fun" part: the bot feels alive.
5. **Difficulty via aggression profile + timing quality**, not stats.

### 5.3 Implications for 5-colony FFA

With 4 AI opponents, the AI must also handle **multi-front logic**: pick a primary target, avoid
fighting everyone at once, and (importantly) **gang up on the leader** — the "tall poppy"
dynamic. This is both realistic (real colonies/mobiles form temporary alliances against the
strongest) and a built-in anti-snowball mechanic (§8.3).

---

## 6. Colony-sim pacing lessons

### 6.1 Microtopia — pheromone logistics and progressive complexity

Microtopia (2025) is a robot-ant colony automation game where you lay **pheromone trails to
create, automate and optimize supply chains**. Reviews note it *"gets complex quickly"* and is
*"intriguing"* — the joy is watching the colony self-organize, but the ramp is steep.
Sources: https://store.steampowered.com/app/2750000/Microtopia/ ;
https://roundtablecoop.com/reviews/microtopia-review-intriguing-gets-complex-quickly/

Lesson: **introduce one system at a time, then let automation remove the micromanagement.** The
fantasy is "I built a system that runs itself." For Pocket Ecosystem: job assignment should feel
like *designing a logistics network*, not clicking individual ants.

### 6.2 Antopolis — castes, needs, and three-way war

Antopolis (Early Access, Dec 2026) is the closest analog to our brief. Its design (from the
Steam page):

- **Brood that must be fed**: *"Every larva has to be fed, so a colony that grows faster than its
  larder will starve."* Growth is gated by food — a built-in scarcity engine.
- **Caste balance**: *"balance nimble minor workers against armoured major soldiers to fit the
  moment."*
- **Emergent pheromone foraging**: *"routes that pay off get reinforced until the colony organises
  itself around the richest food. Toggle the pheromone overlay to watch the colony think."*
- **Three-way war**: colony vs wildlife vs rival ant colonies.
- **Environmental pressure**: seasons, weather, disease, disasters; *"when the alarm sounds for a
  storm, flood, plague or raid, your workers scramble for the entrance."*
- **Satellite nests** founded by new queens (expansion).
- **Possess a single ant** for a ground-level view (scale wonder).

Source: https://store.steampowered.com/app/4910350/Antopolis_The_Ant_Colony_Simulator/

Lessons: (1) **needs-pressure** (larvae eat) is a gentle, constant driver; (2) **the pheromone
overlay** is a perfect "watch the colony think" UI; (3) **multiple pressure sources** (food,
disease, rivals, weather) give rhythm without one artificial timer; (4) **castes as a balance
lever** maps directly to our train-castes mechanic.

### 6.3 RimWorld — storyteller pacing and needs-pressure

RimWorld's **AI storytellers** are the genre's best pacing engine: Cassandra Classic produces a
*rising tension curve with pauses between hard hits*, Phoebe Chillax is slower/calm, Randy Random
is chaotic. The wiki frames RimWorld as a "story generator," not a competitive strategy game.
Sources: https://rimworldwiki.com/wiki/AI_Storytellers ;
https://medium.com/@coyega1328/algorithmic-authors-rimworlds-ai-storytellers-as-agents-of-literary-genre-eff70ea4560c

Also: RimWorld raids **scale with colony wealth/value** (r/dwarffortress thread), so pressure
grows *because the player grew* — organic escalation.

Lesson: **pace incidents on a curve with breathing room, and scale pressure to player success.**
For Pocket Ecosystem: rival aggression and scarcity should ramp with the player's colony strength,
with calm windows between beats so the player can invest.

### 6.4 They Are Billions — the rhythm of pressure

They Are Billions (2018) is "part tower defense, part city builder" whose *"flow swings between
cautious turtling as you [expand] and frantic defense"* (GameSpot). Fixed wave timers create
dread; needs (food, wood) create constant low pressure.
Source: https://www.gamespot.com/reviews/they-are-billions-review-everyones-invited/1900-6417196/

Lesson: **periodic, telegraphed pressure events give rhythm** — but in our game, prefer events
*tied to player actions* (scent/noise from harvesting, colony growth) over pure timers, so the
pressure feels earned rather than arbitrary.

### 6.5 SimAnt — indirect control of a superorganism

SimAnt (1991, Will Wright/Maxis) let players control a colony **via pie charts and selective
control of individual ants**, modeled on entomologist E.O. Wilson's insights. The fantasy: you are
the *hive mind*, not the ant.
Sources: https://en.wikipedia.org/wiki/SimAnt ;
https://www.discovermagazine.com/discover-interview-will-wright-15892 ;
Will Wright interview: http://pensivepuffin.com/dwmcphd/syllabi/info360_au13/supplements/Wright.Interview.pdf

Lesson: **indirect control is the appeal.** Give the player leverage points (job ratios, cast
ratios, rally points, research), not per-ant commands. The colony should *feel* alive and
semi-autonomous.

### 6.6 Synthesis: engagement without overwhelming

- Start with **one job, one caste, one threat**; add systems as the player masters each
  (Microtopia's ramp, but gentler).
- Use **needs-pressure** (brood food) as the constant gentle driver.
- Use **telegraphed but action-tied events** (raids when scent is strong, rival expansion) for
  rhythm (TAB + RimWorld).
- Use **overlays** (pheromone/trail, depletion, threat) so the player can *read* the colony
  instead of micromanaging it (Antopolis).
- Keep **control indirect** (SimAnt): ratios, queues, rally points.

---

## 7. Command UI without overwhelm

### 7.1 How RTS games surface macro decisions

AoE2/SC2/WC3 surface macro through:

- **Production queues** — click a unit/building, see a queue with cost + time; cancel/reorder.
- **Job assignment** — WC3's "back to work" hotkey, SC2's worker rally, AoE2's villager
  redistribute; the player sets *ratios and targets*, not individual paths.
- **Rally points** — set where new units go; reduces per-unit commanding.
- **Selection shortcuts** — control groups, idle-worker hotkey, double-click to select all of a
  type.
- **Alerts** — "workers idle," "under attack," "TC ready."

The pattern: **the player issues intentions; the simulation executes them.** Macro UI is about
making intentions cheap to issue and easy to see.

### 7.2 Pause and speed control

Single-player strategy games (Frostpunk, RimWorld, Anno) use **pause + speed steps**; AoE2 DE
added game-speed controls; SC2 has speed but no pause (multiplayer). For a single-player browser
RTS, **pause is a feature, not a cheat**: it lets the player plan during chaos. The brief's
pause / 0.5× / 1× / 2× / 4× is exactly right. Design note: **pause should show a "planning"
overlay** (job ratios, queues, tech) so pausing feels productive, not just frozen.

### 7.3 Simulation UI philosophy (Will Wright)

Will Wright's 1996 Stanford UI lecture (summarized by Don Hopkins) argues that simulation UIs
should **expose the model, not hide it** — the interface should let the player see and steer the
underlying systems.
Source: https://donhopkins.medium.com/designing-user-interfaces-to-simulation-games-bd7a9d81e62d

For a colony sim this means: **show the colony's state directly** (job assignment as direct
manipulation, pheromone/depletion overlays, brood-food pressure visible), rather than burying it
in menus. The HUD is a *window into the simulation*, not a control panel bolted on top.

### 7.4 HUD principles

- **Glanceable ambient info** (top bar): food + net rate, population/cap, brood queue, research
  progress, colony status strip.
- **Action panel** (bottom): selection info, job assignment, production queue, tech button.
- **Alerts feed**: last 5 events with timestamps (under attack, node depleted, research done,
  colony eliminated).
- **Minimap**: shelf overview, node depletion color, colony borders, army blips (only where
  scouted).
- **Overlays** (toggle): pheromone/trail, depletion, threat.

---

## 8. Scarcity pacing design

### 8.1 Organic depletion as the engine

The brief already has the right instinct: **finite food that depletes as harvested.** This is
AoE2's depletion loop (§1.3) and it should be the *primary* scarcity engine — the player's own
harvesting causes the pressure, so it feels earned, not imposed.

Design: each food node has a **stock** that decreases with harvest rate and (optionally) slowly
regrows or not at all. Nodes are clustered; starter nodes are safe but modest; rich nodes are
distant/contested. **Visible depletion** (shrinking node, color shift, "depleted" marker) makes
the pressure legible.

### 8.2 Rising pressure without artificial timers

Ways to escalate without a countdown:

1. **Depletion** — starter food drops below comfortable levels (~mid-game), forcing expansion.
2. **Diminishing returns** — the nearest nodes yield less per worker as they deplete, pushing
   workers to riskier ground.
3. **Action-tied events** — heavy harvesting near a rival's border raises "scent," triggering
   raids; colony growth attracts predators (RimWorld wealth-scaling, TAB).
4. **Seasonal/environmental cycles** (Antopolis) — a "cold snap" that slows foraging, giving a
   predictable-but-organic rhythm.
5. **Rival expansion** — AI colonies expand into nodes too, so the shelf gradually fills up;
   contestation rises naturally.

### 8.3 Anti-snowball in a 5-colony FFA

McCole's anti-snowball toolkit (source: https://callummccole.wordpress.com/2020/07/03/anti-snowball-design-in-rts/) maps directly:

- **Population cap** — hard cap forces the leader to commit before advantage decays.
- **Defender's advantage** — nest/chokepoint defense trades better; early leads aren't game-ending.
- **Winner must defend more** — as a colony takes more territory, it has more borders to guard
  (harassment vulnerability).
- **Subtle upkeep-style drain** — a large army consumes food faster, passively helping smaller
  colonies (keep it subtle so the leader doesn't feel punished).
- **Tall-poppy / diplomacy** — AI targets the leader when 2+ others remain; temporary
  non-aggression pacts against the strongest.
- **Comeback via contested geography** — the last rich nodes are near the leader, so the loser
  has a path back.

The goal: **a small early error shouldn't doom the player, but a clear win should still be
convertible.**

---

## 9. Mapping to Pocket Ecosystem (shelf features)

| Shelf feature | RTS role | Design use |
|---|---|---|
| Jar crack | Tunnel / chokepoint | Defensible passage; one-colony-control flashpoint |
| Rusted lid | Defensible plate | Forward base / observation post; controls a region |
| Fallen jar | Bridge / ramp | Vertical movement; contested crossing |
| Sugar spill | Rich food cluster | High-value, high-traffic node; early contest |
| Crumbs / dead insect | Scattered food | Safe early food; depletes first |
| Water droplet | Risk zone | Slow/dangerous crossing; flanking route |
| Shelf edge | Drop-off | Hazard; retreat path |
| Wall side | Safe / slow region | Turtler's home; low contestation |

Each colony starts with **asymmetric access**: safe-but-poor near its nest, rich-but-contested
in the center. This guarantees expansion is always a risk/reward choice.

---

## 10. Actionable spec

### (a) Economy / combat pacing curves for a 20–60 min run

Target run: **~35 min at 1×** (stretchable to 60 via 0.5× planning and 2×/4× acceleration;
compressible to ~20 by aggressive AI). All times below are at 1×.

**Act 0 — Setup (0:00–2:30).** Safe, tutorial-ish. Player learns: train a caste, assign foragers,
set a rally point. No pressure. AI colonies do the same. First scouts leave nests ~1:30.

**Act 1 — First contact (2:30–8:00).** Scouts meet ~3:00 (information, not war). First
*skirmish* over a mid-shelf crumb cluster ~5:00–7:00 (small, lossy, teaches combat). First
research unlock available ~6:00 (player chooses a branch). Starter nodes begin visible depletion
~6:00.

**Act 2 — Scarcity bites (8:00–15:00).** Starter food drops to ~50% by ~10:00, ~30% by ~13:00.
**First real war ~10:00–13:00** — driven by an AI timing push (aggression profile decides which
colony pushes first; guarantee *some* combat by 13:00). Tech mid-tier nodes unlock ~12:00.
Players must expand to contested nodes (sugar spill / jar crack) or starve.

**Act 3 — Mid-game contest (15:00–30:00).** The jar-crack chokepoint and rusted-lid forward
bases become the main flashpoints. 1–2 colonies eliminated or crippled ~20:00–25:00 (timing
pushes + scarcity). Elite caste research ~22:00. Food scarcity forces the eco-vs-military
decision hard: boom or fight.

**Act 4 — Late game (30:00–45:00).** 2–3 colonies remain. Big visible battles with caste
composition. Remaining food is distant/contested; every harvest is a risk. Tech top-tier ~35:00.

**Act 5 — Endgame (45:00–60:00).** Last colony standing. If the player is losing, the tall-poppy
/ diplomacy mechanic gives a path back (AI gangs the leader). Sudden, decisive.

**Depletion curve (design target):** total shelf food starts at 100%; ~50% remaining at 15 min;
~25% at 30 min; ~10% at 45 min. Starter zone depletes *faster* than center (so the player is
pushed out); center depletes faster than edge (so the edge isn't a safe haven forever).

**Tech timing:** ~10 nodes, each 2–4 min at 1×. Key unlocks: Tier-1 ~6–8 min, Tier-2 ~12–16 min,
Tier-3 ~22–28 min, elite ~35 min. Research should be a *queued investment* the player can delay
or rush (age-up-like tension).

**Guaranteed beats:** first contact ≤ 4 min; first combat ≤ 8 min; first war ≤ 13 min; first
elimination ≤ 25 min; game ends ≤ 60 min (or sudden-death if stalemate: remaining food hits a
threshold and colonies must fight).

### (b) Command UI spec

**Selection**
- Left-click: select one ant / one caste group.
- Drag box: select multiple.
- Double-click a caste icon: select all of that caste.
- Hotkeys: `H` = idle workers (cycle), `1–5` = control groups (optional), `Esc` = deselect.
- Selection shows: caste, count, HP bar, current job, counter hint.

**Job assignment (the macro core)**
- Select workers → click a **job button** (Forage / Tend brood / Build / Defend / Research assist)
  or **drag onto a food node** to assign harvesting.
- A **job panel** shows assigned/unassigned counts per job, with a target-ratio slider per job
  (e.g., "Foragers: 60%"). This is the SimAnt/Microtopia leverage point — set ratios, not paths.
- Workers auto-flee when attacked (non-combatant rule, §1.5).

**Production (train castes)**
- Brood-chamber panel: train Worker / Soldier / Special casts with **food cost + time**, queue up
  to N, cancel/reorder. Hotkeys `Q/W/E` for the three castes.
- Queue shows total food reserved and ETA.

**Research (tech tree)**
- ~10-node tree panel; click to queue; shows effect, cost, time; queue next research.
- Hotkey `T` opens tech.

**Army commands (light micro)**
- Right-click: move / attack (attack-move on ground).
- `F` = retreat/flee (army returns to nest).
- Formation toggle (loose blob for chokepoints) — optional.
- Rally point for newly trained units (click after training).

**Time controls**
- `Space` = pause/resume. `+`/`-` or buttons = 0.5× / 1× / 2× / 4×.
- Pause shows a **planning overlay** (job ratios, queues, tech) so pausing feels productive.

**Overlays (toggle)**
- `V` = pheromone/trail overlay ("watch the colony think," Antopolis).
- `B` = depletion overlay (node stocks).
- `N` = threat map (recent combat / enemy proximity, only where scouted).

**Alerts feed**
- Under attack (screen-edge flash + audio), workers idle, research complete, node depleted,
  colony eliminated, rival expanding. Last 5 with timestamps.

### (c) AI player behavior spec

Each AI colony runs the same ruleset as the player (no resource cheats by default). Difficulty
comes from **timing quality, scouting, and decision speed**, not stats.

**Core loop (every AI colony)**
1. **Economy target** — keep foragers at a target ratio (e.g., 55–70% of population) based on
   food stock; shift to soldiers when threatened or when executing a push.
2. **Brood ratio** — maintain a brood-to-food balance so growth doesn't outstrip the larder
   (Antopolis lesson).
3. **Expansion logic** — expand when (nearest node stock < threshold) AND (danger at new node <
   threat level). Prefer nodes near own nest early, contested nodes later.
4. **Attack decision** — attack when `own army value > enemy army value × 1.2` AND a timing
   spike is active (upgrade/tech/production lead) AND the target is reachable. Otherwise turtle
   and boom.
5. **Retreat rule** — disengage when army value drops below ~60% of enemy's; workers flee.

**Aggression profiles (assigned per colony, visible via scouting)**
- **Turtle/Boom** — max economy, wall/turtle, attack late (25 min+) with superior tech. Reads as
  "safe, greedy."
- **Balanced** — even eco/military, attacks on timing spikes, expands steadily.
- **Rusher/All-in** — early army, pushes hard in a window (~8–14 min), fails → collapses. Reads
  as "aggressive, readable."
- **Opportununist** — raids weak neighbors, avoids strong ones, expands into gaps. Reads as
  "circling."

**Build orders** — scripted openings (e.g., "8 foragers → brood chamber → 4 soldiers → expand"),
then reactive rules. The player can *scout and read* the opening (buildings, harvest behavior).

**Diplomacy / tall-poppy**
- When 2+ colonies remain besides the leader, AI colonies **prefer targeting the leader** over
  each other.
- Temporary non-aggression: an AI colony won't attack a colony that is currently attacking a
  third party.
- This is the built-in anti-snowball mechanic (§8.3) and makes FFA feel alive.

**Difficulty scaling**
- Easy: slower decisions, wastes workers, attacks late, poor scouting.
- Normal: good timing, decent scouting, balanced profiles.
- Hard: optimal timing spikes, good scouting, exploits weaknesses — but **still no resource
  cheats** (fair, per §5.2). Optional: a visible "handicap" toggle that gives the AI a small
  resource bonus, off by default, clearly labeled.

**Visible AI state** — the player can scout: brood count (nest activity), army near border,
nodes being harvested, research progress (if a "scent of innovation" cue exists). Information
should change the player's decisions (ReplayDojo: "the value of a scout is the decision it
changes").

### (d) HUD content list

**Top bar (ambient, glanceable)**
- Colony name + color.
- **Food stock + net rate** (+X/min, red when negative).
- **Population / cap** (brood chamber capacity).
- **Brood queue** icons (what's training, ETA).
- **Research progress** (current node, % or timer).
- **Time + speed controls** (pause / 0.5× / 1× / 2× / 4×).
- **Colony status strip** — 5 colonies: alive/eliminated, relative army size bar, relationship
  indicator (ally/neutral/at-war) if diplomacy exists.

**Bottom panel (action)**
- Selection info: caste, count, HP, current job, counter hint.
- **Job assignment panel**: per-job assigned/unassigned + target-ratio slider.
- **Production queue**: caste buttons with cost/time, queue slots.
- **Tech button** (opens tree), **ability buttons** (if any).
- Rally-point indicator.

**Alerts feed** — last 5 events with timestamps (under attack, idle workers, research done, node
depleted, colony eliminated, rival expanding).

**Minimap** — shelf overview: node depletion color (green→red), colony borders, army blips
(only where scouted), chokepoints highlighted.

**Tooltips** — counter hints on caste buttons; node stock/depletion on hover; tech effects on
hover.

**Overlays** — pheromone/trail (`V`), depletion (`B`), threat (`N`).

---

## Sources

**AoE2 economy / pacing / timing**
- AoEAuthority — AoE2 Beginner Guide (idle TC/villager snowball, scouting checklist):
  https://aoeauthority.com/guides/age-of-empires-2-beginner-guide
- AoEAuthority — 12 Age of Empires 2 Tips for Beginners:
  https://aoeauthority.com/guides/12-age-of-empires-2-tips-for-beginners
- AoEAuthority — Build Orders / Complete Library (timing pushes, Fast Castle, Imperial timing):
  https://aoeauthority.com/build-library
- AoE2 Coach — Archer unit guide (22-pop archer rush, spearman counter):
  https://aoecoach.com/en/resources/units/archer/
- AoE2 Coach — Bengalis civ guide (TC free-villager snowball):
  https://aoecoach.com/en/resources/civilizations/bengalis/
- r/aoe2 — "Learning to deal with feudal rush" (Dark Age greed vs tempo):
  https://www.reddit.com/r/aoe2/comments/18cg6uh/learning_to_deal_with_feudal_rush/
- r/aoe2 — "42 Civs are only 8 Civs" (counter-civ / RPS design):
  https://www.reddit.com/r/aoe2/comments/x56pw6/42_civs_are_only_8_civs_but_its_a_comprehensive/
- Age of Empires Wiki — Villager: https://ageofempires.fandom.com/wiki/Villager
- Age of Empires Wiki — Black Forest (chokepoint map):
  https://ageofempires.fandom.com/wiki/Black_Forest
- Age of Empires II: Definitive Edition (Steam):
  https://store.steampowered.com/app/813780/Age_of_Empires_II_Definitive_Edition/
- Erik Twice — AoE2 DE review (walling, base defense):
  https://eriktwice.com/en/2023/11/14/age-of-empires-ii-definitive-edition-review/

**RTS design essays**
- Callum McCole — *What Makes RTS Games Fun: Meaningful Base Building* (depletion, blocking,
  worker design, scouting):
  https://callummccole.wordpress.com/2020/07/02/what-makes-rts-games-fun-meaningful-base-building/
- Callum McCole — *What Makes RTS Games Fun: Anti-Snowball Design in RTS* (population caps,
  defender's advantage, upkeep, comeback mechanics):
  https://callummccole.wordpress.com/2020/07/03/anti-snowball-design-in-rts/
- ReplayDojo / starcraft2.ai — *How the AI coach works* (timing attack definition, scouting value,
  macromanagement): https://www.starcraft2.ai/en/ai-coach
- r/aoe4 — map control tips (boom vs map presence):
  https://www.reddit.com/r/aoe4/comments/w7gzbl/what_tips_would_you_give_a_new_player_to_improve/

**RTS AI**
- r/truegaming — "Will strategy/RTS AI ever improve so it doesn't need bonuses?" (fun vs perfect):
  https://www.reddit.com/r/truegaming/comments/1it5pk9/
- Ars Technica — "An AI crushed two human pros at StarCraft—but it wasn't a fair fight"
  (AlphaStar, superhuman vs fair):
  https://arstechnica.com/gaming/2019/01/ai-crushed-two-human-pros-at-starcraft-but-it-wasnt-a-fair-fight/
- arXiv 2508.06042 — *A Hierarchical Multi-Agent Framework for Strategic Reasoning* (SC2 AI):
  https://arxiv.org/html/2508.06042v1
- N. Justesen — *Algorithms for Adaptive Game-playing Agents* (RTS AI survey, dissertation):
  https://njustesen.github.io/njustesen/publications/justesen-dissertation.pdf

**Colony sims**
- Antopolis: The Ant Colony Simulator (Steam — pheromone trails, castes, brood food, three-way
  war, seasons/disease, satellite nests):
  https://store.steampowered.com/app/4910350/Antopolis_The_Ant_Colony_Simulator/
- Microtopia (Steam — pheromone automation): https://store.steampowered.com/app/2750000/Microtopia/
- Roundtable Coop — Microtopia review ("gets complex quickly"):
  https://roundtablecoop.com/reviews/microtopia-review-intriguing-gets-complex-quickly/
- RimWorld Wiki — AI Storytellers (Cassandra/Phoebe/Randy pacing):
  https://rimworldwiki.com/wiki/AI_Storytellers
- Medium — *Algorithmic Authors: RimWorld's AI Storytellers*:
  https://medium.com/@coyega1328/algorithmic-authors-rimworlds-ai-storytellers-as-agents-of-literary-genre-eff70ea4560c
- GameSpot — They Are Billions review (turtling vs defense rhythm):
  https://www.gamespot.com/reviews/they-are-billions-review-everyones-invited/1900-6417196/
- SimAnt (Wikipedia): https://en.wikipedia.org/wiki/SimAnt
- Discover Magazine — Will Wright interview (SimAnt, E.O. Wilson):
  https://www.discovermagazine.com/discover-interview-will-wright-15892
- Will Wright interview PDF (complex systems):
  http://pensivepuffin.com/dwmcphd/syllabi/info360_au13/supplements/Wright.Interview.pdf
- Don Hopkins — *Will Wright on Designing User Interfaces to Simulation Games* (expose the model):
  https://donhopkins.medium.com/designing-user-interfaces-to-simulation-games-bd7a9d81e62d
- Filbre — *The Life and Times of Maxis, Part 1* (SimAnt context):
  https://www.filfre.net/2026/07/the-life-and-times-of-maxis-part-1-simeverything/
- Northgard — The Viking's Almanac (winter food strain scales with population):
  https://steamcommunity.com/sharedfiles/filedetails/?id=971470053
