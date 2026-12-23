# My Advent of AI Slop entry

One small web page, made for one day of [Advent of AI Slop](https://advent-of-slop.quesma.com) (1 to 24 December
2026). The task of each day is behind its door there. One repository per day, named
`advent-of-slop-<day>-<title>`, for example `advent-of-slop-01-living-fishtank`.

## What is here

- `index.html` and `src/main.ts`: the page.
- `src/badge.ts`: the label in the top right corner, "Advent of AI Slop", the number of the day and its title, which
  link to the calendar and to the day, and "Share", which offers this page to X, LinkedIn, Bluesky and Facebook,
  or copies its link.
- `public/preview.png`: the picture shown when the link is shared.
- `.github/workflows/pages.yml`: publishes the page on GitHub Pages after every push to `main`.

## Building it

What the page does and how it looks is free: any library, any framework, any style. Add packages with pnpm.

Keep these in `index.html`:

- `<title>`, the description and the `og:` tags, rewritten for what was built.
- `<advent-badge day="N" name="...">` with the day this is for and the title of that day, and the script that loads
  `src/badge.ts`.

Replace `public/preview.png` with a 1200 by 630 screenshot of the finished page.

The page is served from `https://<login>.github.io/<repository>/`, so:

- Links and file paths are relative (`./`), never starting with `/`.
- There is no server. Everything runs in the browser, and anything in the page, API keys included, is public.

## README

Update `README.md` for what was built, briefly:

- Sources: external data, pictures, sounds or similar that the page uses, each with a link.
- One section on how it was made: the model, the agent, and the tokens used.

## Commands

```sh
pnpm install
pnpm dev      # http://localhost:5173/
pnpm build    # typecheck and build to dist/; must pass before a push
```

## Publishing

Push to `main`. A minute later the page is at `https://<login>.github.io/<repository>/`.

Once per repository, GitHub Pages has to take its site from GitHub Actions (Settings > Pages > Source), or:

```sh
gh api -X POST "repos/{owner}/{repo}/pages" -f build_type=workflow
```

A push made before that fails in the "Publish" workflow: run it again (`gh run rerun --failed`).

To be listed on the calendar, the repository is public and belongs to the person's own account, not an
organization. They submit the address of the page and of the repository on the day's page.

---

# Day 22 — Pocket ecosystem (the plan, approved 2026-12-22)

Door task: "Simulate a tiny world where you set the rules and watch what survives. What could
possibly go extinct?" → a hard-coded 5-colony survival war; the player is one colony; extinction
is the only exit. Campaign only — the rules of how ants work are hard-coded, not sandbox sliders.

## The game in one paragraph

Five ant colonies live in 1-gallon mason jars full of soil on a dusty, multi-layered basement
storage shelf. Food is scattered, finite and dwindling. You command one colony — forage, breed,
research, scheme — through alliances, bribes, espionage and all-out war until one colony is left
breathing. Real-time RTS macro with deep politics, visible battles, and a 3/4 diorama view of the
jars you can peer into.

## The setting

- **Jars:** 1-gallon mason jars, full of soil, the colony's tunnels running throughout. Some have
  cracked sides (ants go in and out), some have rusted lids, one fell over and its lid popped off.
  Jar state = access/chokepoints.
- **Shelf:** the battleground. A storage shelf, semi-full but not packed: books, post-it notes, a
  Rubik's cube, sugar, an old coke bottle, a dirty plate, cobwebs, etc. Food sources (crumbs,
  spilled sugar, a dead spider…) sit on and around it, deplete as harvested, trickle in very slowly.
- **Camera:** 3/4 diorama, orbit/zoom. Jars read as ant farms: soil cross-section with the tunnel
  network visible through the glass (tunnel graph through the soil volume, chambers as nodes).

## The five colonies (species roster — user-picked 3, agent-picked 2)

| Species | Role |
|---|---|
| Carpenter ant | Tanky excavator, big colonies, strong soldiers |
| Bullet ant | Elite warriors, painful sting, slow to breed |
| Fire ant | Swarm aggression, sting DoT, costly |
| Leafcutter ant | Economy specialist, fungus farming, chunks up leaves |
| Slave-maker ant | Brood thief; snowballs when winning, collapses when losing |

Balance is rock-paper-scissors-ish, verified by headless probe sims (no dominant strategy).

## Core systems (user-approved)

- **Control:** RTS macro — train castes, assign workers (forage/tend/dig/guard), queue research,
  select + command armies. Light micro only.
- **Time:** pause / 0.5× / 1× / 2× / 4×.
- **Economy:** workers forage depleting sources; food → colony; brood chambers → castes.
- **Combat:** visible real-time battles on the shelf; caste composition + upgrades decide; queen
  lost = colony dissolved. **Win: last colony standing.**
- **Diplomacy (deep intrigue):** non-aggression pacts, trade, tribute/bribes, joint-war proposals,
  hostage larvae, reputation with betrayal costs. **Spies are essential:** observe (see colony
  state), sow discord (lower their opinion of a target), poison queen (slow assassination), forge
  trails (fake a pheromone message). AI colonies use a political opinion/stance model incl.
  balance-of-power coalitions against the leader.
- **Tech:** small brood tree (~10 nodes): worker efficiency, soldier caste, tunnel digging,
  pheromone trails, royal jelly, thick cuticle, …
- **Tone:** scientific political-war game. The professor barely features — he just exists in his
  basement. Scraps of paper (his notes, jar labels, found papers) fill in the story Portal-graffiti
  style: diegetic, optional to read.
- **Persistence:** long sim (20–60 min), localStorage autosave + an "autosaved" indicator note.
- **Tutorial:** optional, in a Help menu — single sentences telling you where everything is and
  what it does.
- **Platform:** desktop only, 500–1500 instanced ants; mobile gets a "please play on desktop"
  warning overlay.

## Phase 0 — research sub-agents (in flight)

Five parallel sub-agents writing `research/day22-*.md` (cited sources, ending in actionable
specs): ants (myrmecology), politics (political + game theory), rts (AoE2 design),
render (three.js realism), ui (UI/UX + sound).

## Build rounds (each: build → headless verify → commit → push → CI green)

| Round | What lands |
|---|---|
| 1 | Scaffold: index.html title/og/badge; render core — shelf, jars, wood/glass/metal/soil materials, lighting, camera; ~500 instanced ants (instancing proof) |
| 2 | Colony sim: tunnel graph, brood/food chambers, worker forage AI, depleting sources, queen laying, caste training |
| 3 | RTS control: selection, job assignment, army commands, HUD, time controls |
| 4 | Combat: real-time shelf battles, soldiers, chokepoints, elimination |
| 5 | Diplomacy + AI: treaties, reputation, tribute, spies, political AI, coalitions |
| 6 | Tech tree + species balance via headless probe sims |
| 7 | Story scraps, tutorial/help menu, autosave, mobile warning |
| 8 | Art pass: preview.png 1200×630, README (sources + tokens), polish, submit |

## Verification discipline

- Balance is probe-driven: headless sims with scripted players (turtler / warmonger / diplomat)
  before any "it's balanced" claim.
- Screenshots of every visual change; `pnpm build` before every push; push every round.
