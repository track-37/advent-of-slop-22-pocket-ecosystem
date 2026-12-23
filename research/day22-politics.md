# Day 22 — Pocket Ecosystem: Political Theory & Game Theory Research

Research file for the five-ant-colony strategy game (treaties, tribute, hostages, spies,
reputation, coalitions, last-colony-standing win). Scope: political theory (alliance
formation, commitment, tribute, scarcity/conflict, coalitions) and game theory (repeated
games, reputation, information, asymmetric balance), plus how strategy games model
diplomatic AI. Every claim is grounded in a cited source; the **Actionable spec** at the
end turns the research into implementable numbers.

Design north star: *the shelf is an anarchy*. No world government, no enforcer — exactly
the condition under which political theory says diplomacy is hardest and most interesting.
Every mechanic below should answer one of three questions: (1) how do weaker powers survive
the strongest? (2) how can a promise be believed? (3) how does a shrinking pie change who
fights whom?

---

## 1. Alliance formation: balance of power, balance of threat, neutrality

### 1.1 The core empirical claim

States (colonies) do not balance against power per se — they balance against **threat**,
and threat is a function of aggregate capability, **geographic proximity**, **offensive
capability**, and **aggressive intentions**. Stephen Walt's balance-of-threat theory
("Alliance Formation and the Balance of World Power," *International Security* 9:4, 1985;
overview: https://en.wikipedia.org/wiki/Balance_of_threat) predicts alliances better than
raw balance-of-power accounts (tested in
https://scholarworks.calstate.edu/downloads/7d2792252).

**Threat score for colony j from the perspective of i:**

```
threat(j→i) ∝ power(j) × proximity(j,i) × offensive_bias(j) × aggression_signal(j)
```

- *proximity*: on a shelf, adjacency is the whole map. A colony two tiles away with twice
  the army is more threatening than one across the shelf with the same army.
- *offensive bias*: species whose units are raiders (bullet ants, fire ants) score higher
  per unit of population than defensive species (carpenters).
- *aggression signal*: recent attacks, mobilization, **spy reports**, and public rhetoric.
  This is the term that makes intelligence matter (§5).

### 1.2 Balancing vs. bandwagoning vs. neutrality

When a power rises, others have three responses (Walt; Schweller's revision):

1. **Balance** — join the weaker side against the rising power. The default when the
   rising power is seen as a *threat* (defensive realists: Mearsheimer argues balancing is
   the near-universal great-power behavior, "Balancing in Neorealism," *International
   Security* 40:2, 2015, https://direct.mit.edu/isec/article/40/2/51/12273/Balancing-in-Neorealism).
2. **Bandwagon** — join the rising power. Randall Schweller, "Bandwagoning for Profit:
   Bringing the Revisionist State Back In," *International Security* 19:1, 1994: states
   bandwagon when they are weak, dissatisfied, or hope to share the spoils. In game terms:
   bandwagoning is rational for a colony that expects to be *inside* the winner's
   distribution (tribute, trade, spoils) — this is exactly the tribute mechanic (§4).
3. **Neutrality / buck-passing** — sit out and let someone else contain the leader.
   Buck-passing is common when alliance commitments are not credible
   (https://www.sas.upenn.edu/penncip/Reports/BOPVBAL.htm; alliance formation literature at
   CIAO, https://ciaotest.cc.columbia.edu/wps/pic01/). In a last-colony-standing game,
   neutrality is *suicidal by construction* — the winner will eventually eat the neutral.
   That is a feature: it means the player can exploit neutral colonies' fear ("you will be
   next") to drag them into coalitions, and neutrals must eventually choose sides or die.

**Game translation:** every AI colony continuously computes `threat(leader→me)` and
compares it to `cost_of_balancing`. When threat exceeds a threshold, the colony's "coalition
urge" rises and it becomes recruitable to anti-leader coalitions. Colonies that are weak but
*far* from the leader, or that receive tribute from the leader, bandwagon instead.

### 1.3 The security dilemma (why arms races happen by accident)

Robert Jervis, "Cooperation under the Security Dilemma," *World Politics* 30:2, 1978
(overview: https://en.wikipedia.org/wiki/Security_dilemma): one colony's defensive buildup
is read by neighbors as offensive preparation, triggering their buildups, a spiral no one
wanted. In the game this emerges naturally if AI reads *observed military* rather than
*stated intent* — and spies/counter-intelligence (§5) let a colony signal "these are
defensive" (or fake "these are offensive").

### 1.4 Why the leader gets attacked: the concentration problem

Balance-of-power theory's game-theoretic core: in an n-player game, the strongest player's
*potential* payoff from winning is highest, so the others' best-response is coordination
against him even at personal cost. This is the logic behind "coalitions of the weak" in
parliamentary politics (Riker, §7) and behind every historical anti-hegemonic coalition.
The game must make coalition-against-the-leader *possible* (proposal channel, side payments)
or the game devolves into "who can kill the leader fastest," which is boring and
rubber-bandy.

---

## 2. Betrayal and reputation: why promises need teeth

### 2.1 Repeated games are the right frame

The shelf game is an indefinitely repeated game: the same colonies interact every day, and
tomorrow's interaction depends on today's. The **folk theorem** (Aumann, Rubinstein,
Wolinsky; overview: https://en.wikipedia.org/wiki/Folk_theorem) says: if players discount
the future enough slowly (high shadow of the future), *almost any* outcome — including
cooperation — can be sustained as an equilibrium by threat of punishment. Two consequences
for design:

- **Cooperation is possible without a referee** — but only if the game is long enough and
  memory is good enough.
- **The endgame destroys cooperation.** With a known end (or a rapidly approaching win
  condition), backward induction unravels treaties. Every repeated-game experiment shows
  defection spiking in the last rounds. In a last-colony-standing game, the endgame is
  *always near* — so betrayal should rationally spike late. Design with this, don't fight it.

### 2.2 Tit-for-tat and its family

Axelrod's tournaments (Robert Axelrod, *The Evolution of Cooperation*, 1984; Axelrod &
Hamilton, *Science* 1981, https://doi.org/10.1126/science.7466396; strategy table:
https://plato.stanford.edu/entries/prisoner-dilemma/strategy-table.html) established the
properties of a good recurrent strategy:

1. **Nice** — never defect first.
2. **Provocable** — punish defection immediately.
3. **Forgiving** — return to cooperation after the opponent does (this is what
   *Generous TFT* and *Tit-for-Tat with a probability of forgiveness* add; pure grim trigger
   is brittle against noise).
4. **Clear** — the opponent can learn your pattern.

- **Tit-for-tat (TFT):** copy the opponent's last move. Nice, retaliatory, forgiving — but
  vulnerable to exploitation chains in noisy settings.
- **Grim trigger:** cooperate until the first defection, then defect forever
  (https://slantchev.ucsd.edu/courses/ps203b/03%20Repeated%20Games%20and%20Bargaining.pdf).
  Maximum deterrence, zero forgiveness: one misreaded action (a forged message! §5) dooms
  the relationship forever. Grim trigger is the *player's* nightmare and the *betrayer's*
  lesson.
- **Generous TFT / soft variations:** forgive with probability; absorb occasional noise.
  Recent work shows implementation errors (misfires, misreads) matter enormously —
  "Repeated strategies and negative implementation errors shape the evolution of
  cooperation," *Scientific Reports* (2026), https://www.nature.com/articles/s41598-026-72270-y:
  with noise, strategies that tolerate errors outperform pure TFT.
- **Win-stay/lose-shift and "prober" strategies** also do well in noisy tournaments; the
  practical lesson: *AI colonies should be forgiving enough to recover from a single
  poisoned well, but punish hard enough that betrayal is never free.*

Caveat from the literature: TFT's tournament win was partly luck of the draw; the durable
lesson is the *property set* above, not the specific strategy
(https://www.reddit.com/r/slatestarcodex/comments/1gs4c4u/science_has_moved_on_from_the_titfortatgenerous/
summarizes the current state; unconditional cooperators get exploited,
https://www.oxjournal.org/the-evolution-of-cooperation/).

### 2.3 Reputation as the enforcement mechanism

In one-shot games, defection is rational. In repeated games with *many* counterparties,
**reputation** does the work: you defect against A, and B watches and adjusts. This is
**indirect reciprocity** — "Evolution of Indirect Reciprocity," Nowak & Sigmund, *Nature*
437, 2005, https://www.nature.com/articles/nature03334: cooperating with people who have a
good reputation toward others is stable when reputations are public and memory is decent.

Design implications:

- **Reputation must be public (or spy-visible).** A betrayal nobody saw enforces nothing.
  On a shelf, trails are visible — that is diegetic justification for public reputation.
- **Reputation is colony-level, not pairwise-only.** Betraying *anyone* marks you; the mark
  decays but persists. Pairwise grievances (who betrayed whom, when) sit on top of the
  global mark.
- **Betting on reputation:** other colonies' *beliefs* about your reputation matter more
  than your actual history (they can be wrong, and spies can forge). This is the hook for
  the forge-pheromone-message spy mission (§5, spec b).

### 2.4 Why betrayal must have a price — and how to price it

The shadow-of-the-future arithmetic (Axelrod; also the cartel/oligopoly framing,
https://econ.academy/play/cartel-game): cooperating yields surplus every period; defecting
yields a one-time gain G plus the *loss of all future cooperation surplus*. Defection is
rational iff:

```
G  >  δ/(1−δ) × L
```

where δ = effective discount factor (how much the colony values next week vs. now) and
L = per-period loss from losing the relationship (trade, deterrence, alliance value).

- High δ (long game, high interdependence) → betrayal is irrational → treaties hold.
- Low δ (endgame, starving colony, weak victim) → betrayal is rational → wars start.

The game controls δ diegetically: **starvation lowers δ** (a hungry colony discounts the
future — this is the scarcity→war link, §6), **the endgame lowers δ** (win condition nears),
**isolation lowers δ** (a colony with no trade partners has less to lose). This gives a
clean, theory-grounded rule for *when* AI betrays, without scripting it.

Betrayal pricing itself is in the Actionable spec (d). Key ingredients: immediate gain,
reputation mark (multiplies all future dealing costs), pairwise grievance (blocks treaties,
fuels war scores), and **betrayal debt** that must be *paid back* (gifts, tribute, restored
hostages) before normal relations resume — the "contrite" response from the forgiveness
literature.

---

## 3. Deterrence and commitment problems: why treaties fail without an enforcer

### 3.1 Anarchy and the commitment problem

The foundational insight of liberal IR theory (Kant → Keohane): in **anarchy** — no
world government — agreements are only as good as the parties' ability and willingness to
keep them. Robert Powell, "War as a Commitment Problem," *International Organization*
60:1, 2006 (PDF: https://citeseerx.ist.psu.edu/document?repid=rep1&type=pdf&doi=7a95987b2af3e0059b1fc917ab02ca1a0a4ebde1):
even when war is inefficient for both sides, wars happen because states cannot *credibly
commit* to not exploiting the other side after power shifts. If colony A grows stronger
tomorrow, its promise "I won't attack you when I'm strong" is not believable — and B knows
it won't be believable, so B preempts. **Power shifts + no enforcer = war**, even when both
prefer peace.

Also: "covenants, without the sword, are but words" (Hobbes, *Leviathan*, ch. 14–15;
overview: https://en.wikipedia.org/wiki/Leviathan). A treaty without enforcement is a
coordination hope, not a commitment.

### 3.2 What makes a commitment credible (Schelling)

Thomas Schelling, *Arms and Influence* (1966) and *The Strategy of Conflict* (1980)
(overview: https://en.wikipedia.org/wiki/Arms_and_Influence): credibility comes from
**tying your own hands** — options you would regret using become believable. Mechanisms
relevant to the game:

- **Hostages / collateral:** give the other side something it values more than the
  agreement is worth to you. If you renege, they keep the hostage. This is the
  *theoretical justification for hostage larvae* — not flavor, but the classic commitment
  device. Hostage value must exceed the gain from betrayal (§4.3, spec d).
- **Burned bridges / mobilization:** moving troops to the border is a commitment to fight;
  conversely, *demobilizing* is a commitment to peace. Observable actions > signed papers.
- **Reputation as commitment:** a colony that has never betrayed is *more likely believed*
  next time (link to §2.3).
- **Third-party guarantees:** a neutral colony co-signs the treaty and puts its own
  reputation (or a small hostage) behind it. Guarantees are weaker than direct ties but
  let the player build blocs.
- **Interdependence:** trade agreements make war costlier than peace (you burn your own
  supply chain). This is the liberal-commercial argument (one drop of commerce; Keohane's
  institutions reduce transaction costs and provide information — profile of Keohane's
  work: https://amoravcs.scholar.princeton.edu/document/821).

### 3.3 Why treaties still fail: the spiral and the signal problem

Jervis's spiral model: even sincere peace-seekers escalate because defensive moves look
offensive under fog. In the game, this justifies:

- **Treaty terms that are observable and verifiable** (troop counts near borders, tribute
  deliveries) rather than abstract promises.
- **Graduated escalation**: incidents → protest → sanction → break treaty → war. A single
  misread incident shouldn't be an automatic war; but a *pattern* should.
- **Treaty breakdown has a cost even for the breaker** (reputation, §2.4) — otherwise the
  dominant strategy is to sign everything and break everything.

### 3.4 Deterrence

Deterrence = "if you attack, you lose more than you gain." It works when: (a) the
aggressor *believes* the threat (information — spies cut both ways), (b) the defender *can*
punish (capability), (c) the aggressor fears the post-war balance (a punished aggressor is
weaker → others may pile on). In a five-player shelf, deterring one colony requires the
*other four* to be able to punish too — collective deterrence, which is why alliances
matter more than armies.

---

## 4. Tribute and bribery economics: when paying is rational

### 4.1 The protection-racket frame

A protection racket is extortion priced *below* the cost of the alternative. The victim
pays because (a) not paying means destruction, and (b) the racketeer has an incentive to
keep the victim **productive** — a dead victim pays nothing forever. This is the
protection-as-commodity analysis of organized crime (Diego Gambetta's work on the Sicilian
Mafia; concept overview: https://en.wikipedia.org/wiki/Protection_racket). Key economic
properties to steal for the game:

- Tribute is a **subscription**, not a one-time payment: it buys *continued non-aggression*
  plus often a small positive (market access, intel sharing).
- The racketeer's profit maximization creates **stability**: over-extracting kills the
  payer; under-extracting invites rivals. There is an optimal tribute rate.
- **Competition among protectors** (two colonies extorting the same neighbor) drives rates
  down or into war over the "client" — great emergent dynamic for the shelf.

### 4.2 Tribute vs. conquest vs. bandwagoning

For the *payer*, tribute is rational when:

```
tribute_cost < expected_loss_from_war + occupation_cost − payer_will_to_fight
```

For the *receiver*, extracting tribute is rational when:

```
tribute_income > cost_of_conquest − post_war_value_of_target
```

Conquest destroys the tax base (you cannot eat a burned colony's farms); tribute preserves
it. This is the historical logic of tribute empires and the reason "vassal" is better than
"ruin" for a growing power. **Design rule: a colony that conquers should end up poorer than
one that extracts tribute from the same target**, unless the conquest was cheap. This makes
tribute the *equilibrium* between endless war and total conquest — and makes tribute-seeking
colonies the natural "hegemons" that coalitions then balance against (§1, §7).

### 4.3 Bribery as coalition maintenance

Side payments are the grease of every coalition (Riker, §7; legislative bargaining
literature: https://www.jstor.org/stable/2110691). In the game:

- **Bribery to keep a colony neutral** in a war you're starting: pay it less than the cost
  of it joining your enemy. Rational for both if the bribe < its war cost and > its
  expected spoils from your enemy.
- **Bribery inside a coalition** (the leader buys off the second-strongest): the leader
  should pay each coalition member roughly its *outside option* (what it gets if the
  coalition fails) plus a premium — this is the Shapley-value logic of coalition formation
  (https://en.wikipedia.org/wiki/Shapley_value; Montero, *A Game-Theoretic Perspective on
  Coalition Formation*, https://library.oapen.org/bitstream/handle/20.500.12657/49736/9780199207954.pdf).
- **Corruption of officials** — skip; no officials in an ant colony. But *sowing discord*
  via spies (§5) is the ant equivalent of bribery: you don't buy the colony, you buy a
  faction's opinion.

### 4.4 When tribute is rational for both sides (the design target)

Both sides gain iff: payer's war-avoidance value > tribute > receiver's conquest-margin.
The game should make this interval **non-empty but narrow** in the mid-game (tribute is a
real option), **empty at the extremes** (too weak to be worth extorting; too strong to be
worth paying), and **widened by scarcity** (hungry colonies accept less tribute; rich
colonies demand more). Tribute should also carry a **reputation ratchet**: paying tribute
once marks you as a payer; others demand more over time (the ratchet effect of extortion —
once you've paid, the price never goes back down without a fight). This gives the player a
real dilemma: tribute buys peace today and debt tomorrow.

---

## 5. Information asymmetry: why spies matter

### 5.1 The value of intelligence

War and diplomacy are played under **incomplete information** (Bayesian games;
https://en.wikipedia.org/wiki/Bayesian_game). Colonies don't know each other's true
strength, food, intentions — they have *priors* updated by observation. Intelligence
converts priors into posteriors. The military-political literature is blunt: most wars and
crises are caused by *misperception*, not malice (e.g., "Prediction and Judgment: Why
Artificial Intelligence Increases the Risk of War," *International Security* 46:3, 2022,
https://direct.mit.edu/isec/article/46/3/7/109668/Prediction-and-Judgment-Why-Artificial;
inadvertent escalation via intelligence machines:
https://www.cambridge.org/core/journals/european-journal-of-international-security/article/inadvertent-escalation-in-the-age-of-intelligence-machines-a-new-model-for-nuclear-risk-in-the-digital-age/D1F1FC47D12FA4DCB12D1648412B696B).

**Design translation:** the AI colonies should *not* have god-view. They act on estimates
with error bars, updated by (a) public observation (trails, troop movements near borders),
(b) their own spies, (c) rumors from third parties (forged or true). The player with better
information can out-bargain the AI even with a weaker army — information is a force
multiplier, which is the whole point of spy mechanics.

### 5.2 Fog of war as a design principle

Fog isn't just "hide the enemy" — it's **hide the state variables that drive decisions**.
Food stores, queen health, larval counts, troop readiness: these are the diplomacy-relevant
privates. A colony that knows your food is low will (a) demand tribute, (b) prepare to
attack, (c) refuse your alliance offer. Fog of war + spies = the player can *shape* AI
perceptions: let spies see a fake "abundance" to avoid predation, or hide a buildup to
avoid triggering a balancing coalition.

### 5.3 Deception: costly signals vs. cheap talk

- **Cheap talk** (messages with no material cost) is only credible if reputation backs it
  (Axelrod's coordination games; Crawford & Sobel's cheap-talk literature; overview:
  https://en.wikipedia.org/wiki/Cheap_talk). Forged pheromone messages are cheap talk —
  they work only against colonies that (a) trust the channel, (b) lack verification.
- **Costly signals** (hostages, tribute delivery, mobilization) are credible *because they
  hurt* (Zahavi's handicap principle; https://en.wikipedia.org/wiki/Costly_signaling).
  This is why hostages (§3.2) and public troop movements are the *only* believable
  diplomatic currency — and why the game should make forged messages *verifiable* if the
  target has counter-intelligence or its own spies.
- **Deception doctrine**: the classic military studies of deception (e.g., Naval
  Postgraduate School, "Deception: Theory and Practice,"
  https://calhoun.nps.edu/server/api/core/bitstreams/ab4971f8-cb5f-436d-a158-913697c82e46/content;
  Sun Tzu's "all warfare is based on deception,"
  https://warroom.armywarcollege.edu/articles/non-war/) agree on the essentials: deception
  works by making the enemy's *model* wrong in a direction that induces the wrong action;
  the best deceptions are consistent with everything else the enemy knows. Design rule:
  forged messages must be *plausible in context* (a forged "we are weak" during a peace is
  believable; during a war it is not).

### 5.4 Why spies matter in *repeated* games specifically

Repeated-game cooperation requires **monitoring** — this is one of Elinor Ostrom's design
principles for governing common-pool resources (monitoring + graduated sanctions;
*Governing the Commons*, 1990; https://en.wikipedia.org/wiki/Elinor_Ostrom; commons
literature: https://www.cambridge.org/core/journals/experimental-economics/article/an-anatomical-review-of-the-common-pool-resource-game/2BA22816765D4F2CE260EA2ACECA6D22).
Spies are the monitoring technology of the shelf: they let colonies detect cheating before
the punishment phase. Without spies, TFT degrades into "trust and hope"; with spies,
defectors are caught and punished, and cooperation becomes the equilibrium. Spies also
enable **preventive diplomacy**: knowing a neighbor is mobilizing lets you ally or strike
first — the classic security-dilemma lever.

---

## 6. Scarcity and conflict: the shrinking pie

### 6.1 Scarcity → conflict: what the evidence says

- **Greed vs. grievance**: Collier & Hoeffler, "Greed and Grievance in Civil War,"
  *Oxford Economic Papers* 56, 2004 (World Bank PDF:
  https://documents1.worldbank.org/curated/en/359271468739530199/pdf/multi-page.pdf):
  economic *opportunity* (lootable resources, low opportunity cost of fighting) predicts
  rebellion better than grievance. Translation: colonies fight when fighting is *affordable*
  and *profitable*, not when they are angry.
- **Feasibility**: Collier, Hoeffler & Rohmer, "Beyond Greed and Grievance: Feasibility and
  Civil War," *OEP* 61, 2009 (PDF: http://carecon.org.uk/peace_Readings/2009%20Collier%20Hoeffler%20OEF%20CW.pdf):
  rebellion requires *insurgency feasibility* — geography, terrain, the ability to hide and
  strike. Translation: a colony attacks when the target is *reachable and weak*, not merely
  when it is rich.
- **Environmental scarcity and violence**: Thomas Homer-Dixon, *Environment, Scarcity, and
  Violence* (1999) and the 1990s "scarcity and conflict" literature: scarcity causes
  conflict mainly through *institutional breakdown* — when resources shrink faster than
  institutions can adapt, violence fills the gap. Translation: the shelf's food supply
  shrinking is the engine; the *institutions* (treaties, trade, tribute) are what can
  either adapt or fail. The game is literally "can these five polities build institutions
  before the pie runs out?"
- **The conflict trap**: Collier, Hoeffler & Sambhannis, *Breaking the Conflict Trap*
  (World Bank, 2003): conflict begets conflict — war destroys institutions, destroyed
  institutions make future war more likely, and economies never recover. Translation: a
  colony that has been attacked once should be *more* unstable after (grievance +
  destruction + lower δ), not less. First-strike history matters.

### 6.2 Tragedy of the commons, properly framed

Hardin's "Tragedy of the Commons" (*Science* 162, 1968, https://doi.org/10.1126/science.162.3859.1243)
says: each herder gains from adding one more animal, the commons loses, everyone loses.
The shelf food supply is a common-pool resource. But Hardin's prescription (privatize or
privatize-by-authority) is only half the story — **Elinor Ostrom's Nobel-winning work**
showed communities *do* self-govern commons successfully with: (1) defined boundaries,
(2) rules matched to local conditions, (3) **collective-choice arrangements**, (4)
**monitoring**, (5) **graduated sanctions**, (6) cheap conflict-resolution mechanisms,
(7) entrepreneurship to override *a* rule when needed, (8) nested enterprises for larger
commons (Ostrom, *Governing the Commons*; her design principles summarized in
https://sustainingthecommons.org/wp-content/uploads/2019/06/Sustaining-the-Commons-v101.pdf;
assessment of her framework: https://thecommonsjournal.org/articles/10.18352/ijc.409).

**This is the single most important citation for the game.** The player's win condition
(last colony standing) is the *tragedy* outcome; the interesting play is Ostrom: building
treaties (rules), spies (monitoring), tribute/sanctions (graduated), and shelf councils
(conflict resolution) to *avoid* the tragedy — while the dwindling food makes the commons
harder to govern every day. The game's dramatic arc is "can institutions beat Malthus?"
The AI should be designed to *sometimes* achieve Ostrom-style governance (making the
player's job harder and the world feel alive) and sometimes fail (making the player's
diplomacy necessary).

### 6.3 Prisoner's dilemma dynamics of dwindling resources

With a fixed shrinking pie, the two-player subgame is a PD: {conserve, raid} × {conserve,
raid} — raiding is individually rational, mutual raiding is collectively worse. The
tragedy emerges when *all* pairs defect. Design levers:

- **Raid gain vs. raid cost**: raiding should yield food *now* but degrade the raider's
  own future (damaged fungus gardens, exposed trails, reputation). Make the PD real but
  not dominant: conservation must be achievable via institutions (§6.2).
- **Externalities**: raids damage the *shared* shelf (trails, food caches), so even
  "rational" raiders hurt themselves — the commons dimension.
- **Timing**: as food per colony falls, δ falls (§2.4), defection becomes rational, and
  the tragedy accelerates. The last third of the game should feel like a PD unraveling —
  unless the player has built enforcement.

### 6.4 Food as the strategic resource

Food is not just HP — it is (a) the currency of tribute and bribes, (b) the cost of spies
and armies, (c) the indicator of vulnerability (low food = attackable), (d) the win
condition's clock. A colony with low food is *both* desperate (may raid) *and* weak (may be
raided). This double edge is the drama engine: every colony must decide when to hoard
(invite attack) and when to spend (survive today).

---

## 7. Coalition design: stopping the runaway leader

### 7.1 Minimum winning coalitions and side payments

William Riker, *The Theory of Political Coalitions* (1962): in n-person zero-sum games with
side payments, rational coalitions are **minimum winning coalitions** — the smallest set
that wins, no more (overview: https://en.wikipedia.org/wiki/The_Theory_of_Political_Coalitions;
modern game-theoretic treatment: Montero,
https://library.oapen.org/bitstream/handle/20.500.12657/49736/9780199207954.pdf; empirical
legislative work: https://www.journals.uchicago.edu/doi/pdfplus/10.2307/2960230;
https://www.jstor.org/stable/2110691). Why minimal? Because surplus is split among members,
and every extra member dilutes your share — so coalitions form at the *edge* of
sufficiency.

**Game translation:** anti-leader coalitions should be *smallest possible* — 2 or 3
colonies, not all 4. The leader tries to buy off the *cheapest* defector (the one with the
lowest outside option); the challenger tries to assemble the *most efficient* set. Side
payments (food, territory promises, hostages) are the bargaining chips. This produces
emergent politics: the leader's problem is "who can I afford to leave out," and the
challenger's problem is "who is most worth recruiting."

### 7.2 The Shapley logic of who gets what

In a coalition game, a member's fair share is its **Shapley value** — its average marginal
contribution (https://en.wikipedia.org/wiki/Shapley_value). A colony that contributes more
to defeating the leader (closer, stronger, more hated by the leader) should expect more
spoils. If the leader overpays the weak and underpays the strong, the strong defect — the
classic coalition-collapse failure mode. AI should roughly track this: offer side payments
proportional to marginal contribution, with noise.

### 7.3 Stopping a runaway leader without rubber-banding

Rubber-banding (secretly nerfing the leader) is resented and breaks immersion. Organic
alternatives, all grounded in §1 and §7.1–7.2:

1. **Threat-based coalition urge** (§1.2): the leader's *visible* power and aggression
   raise everyone's balancing incentive. No hidden nerf — just visible incentives.
2. **Loot visibility**: the leader's spoils are *public* (trails, expanded territory), so
   others see exactly what they're missing and what the leader is gaining. Information
   as the balancing trigger.
3. **Side-payment channels**: let the challenger *formally propose* coalitions with side
   payments (food transfers, treaty guarantees, hostages). The leader can counter-propose.
   This is the Total War: Three Kingdoms "schemes/diplomacy" model and CK's negotiation
   table (§8).
4. **Diminishing returns to conquest**: occupying/annihilating a colony yields less than
   extracting tribute (§4.2), so the leader's expansion saturates and its *relative*
   position stops improving — coalitions form at the saturation point, naturally.
5. **Endogenous enemies**: the leader's species (slave-maker) generates +fear passively
   (§9), making it a natural coalition target without any scripted targeting.

The design target: the leader *can* win, but only by either (a) conquering fast before
coalitions form, or (b) buying off enough colonies that the coalition never forms. Both are
political play, not stat penalties.

---

## 8. AI design for diplomacy: how strategy games model it

### 8.1 Crusader Kings III: the opinion model

CK3 (and CK2) model diplomacy as a **scored relationship graph**: every character holds an
**opinion** of every other (−100..+100), modified by events (marriages, betrayals, insults,
shared wars, religion, traits). AI decisions (ally, declare war, accept demand) are
threshold checks on opinion + power + personality. Paradox wiki:
https://ck3.paradoxwikis.com/Opinion, https://ck3.paradoxwikis.com/Diplomacy. Strengths:
transparent, tunable, produces believable grudges and friendships. Weakness: opinion can be
gamed (gift-spam) and doesn't capture *fear* or *uncertainty* well.

**Steal for the game:** pairwise opinion with event modifiers + decay; personality traits
that weight modifiers differently (a "honorable" AI weighs betrayal more; a "paranoid" AI
weights threat more).

### 8.2 Total War: Three Kingdoms: intrigue and betrayal

GDC talk, "AI Summit: Intrigue and Betrayal: Diplomacy AI in *Total War: Three Kingdoms*,"
https://gdcvault.com/play/1027242/AI-Summit-Intrigue-and-Betrayal. The developers describe
diplomacy as a **utility-driven negotiation**: AI evaluates offers against its goals,
relationships, and personality, and runs *schemes* (sabotage, espionage, bribery) as
separate action tracks. Key lessons: (a) AI should *propose* and *counter-propose*, not
just accept/reject; (b) schemes give AI agency beyond battles; (c) betrayal is scripted as
a *choice with costs*, not a random event.

### 8.3 Songs of Syx: faction AI at scale

Songs of Syx (https://songsofsyx.com/) models whole cities with individual agents; its
faction AI pursues expansion, trade, and war via goal-based evaluation. The lesson for a
5-colony game: even a tiny number of factions needs a *consistent goal stack* (survive →
feed → expand → dominate) so AI behavior reads as coherent policy rather than random
acts.

### 8.4 Dwarf Fortress: needs and values

Dwarf Fortress (https://dwarffortresswiki.net/) models individuals with **needs,
beliefs, and personality traits** that drive actions; civilizations emerge from thousands of
such agents. The lesson: *individual-level motivation scales to political behavior*. For
5 colonies, give each colony a "leadership personality" (aggression, honor, paranoia,
greed) that filters every decision — the colony *is* its leader's psychology.

### 8.5 Utility AI and the general pattern

Modern game AI uses **utility scoring**: each candidate action gets a score from weighted
features (needs, relationships, threats, personality); the highest-scoring action wins
(https://en.wikipedia.org/wiki/Utility_AI; Game AI Pro, http://www.gameaipro.com/). Soren
Johnson's critique of Civ's bargaining table (it was "a big mistake" because the AI's
valuation model was opaque and exploitable —
https://www.pcgamer.com/soren-johnson-says-civ-3s-bargaining-table-was-a-big-mistake/;
his design notes: http://www.designer-notes.com/) is the cautionary tale: *the AI's
valuation function must be legible to the player* — if the player can't predict why the AI
said no, diplomacy feels broken, not deep.

### 8.6 Making AI feel political, not scripted

Synthesis of the above:

1. **Goals, not scripts**: AI pursues standing goals (survive, feed, expand, dominate) via
   scored actions. No "colony X declares war on turn 12."
2. **Memory**: AI remembers grievances, promises, betrayals — and *references them* in
   dialogue ("You broke the treaty at the salt cache last winter").
3. **Public posturing**: AI announces demands, proposals, and accusations — politics is
   performance. The player reads these as "the AI is being political."
4. **Limited information**: AI acts on estimates, can be wrong, can be deceived (§5). A
   betrayed AI that was *lied to* feels tragic, not stupid.
5. **Personality variance**: each colony's AI weights features differently, so the
   five colonies *feel* like five different leaders.
6. **Legible valuations**: the player can mostly predict AI decisions from visible state
   (power, opinion, food) — depth without opacity.

---

## 9. Game-theoretic balance of asymmetric factions

### 9.1 Rock-paper-scissors and mixed equilibria

A pure RPS game has **no pure-strategy Nash equilibrium** — the equilibrium is *mixed*
(play each option with probability 1/3; https://en.wikipedia.org/wiki/Rock-paper-scissors).
In evolutionary terms, populations cycle (replicator dynamics;
https://en.wikipedia.org/wiki/Evolutionary_game_theory): strategies that are currently
common become targets, and the meta rotates. **This is the stability mechanism for
asymmetric factions**: no faction should be "the best," but the *counter-web* should be
closed and cyclic, so the meta self-corrects.

### 9.2 What AoE2 and StarCraft actually do

- **AoE2**: unit counters (spearmen > cavalry > archers > spearmen) plus civilization
  bonuses that shift the *economy/tech/military* triangle per civ. Balance is maintained
  not by equalizing stats but by ensuring every civ has a *context* where it wins
  (map, era, companion-civs). The DE guide (https://sanandres.uep.edu.py/sites/TfwpIM/702255/age__of_empires_2__definitive_edition__guide.pdf)
  and community analysis (https://www.reddit.com/r/gamedesign/comments/1rwcmyg/designing_8_rts_factions_how_do_you_avoid/)
  emphasize: asymmetry is fine; *dominance* is not. The "attack/defense/economy" triangle
  (AoE4 design) gives every faction three axes to be asymmetric on, so no two factions are
  asymmetric in the same way.
- **StarCraft**: three races with fundamentally different economies, units, and mechanics;
  balance is pursued at the *top level of play* (pro match win rates), with patches that
  adjust context (map pool, unit costs) rather than homogenizing. The "rock-paper-scissors-
  pinky" critique (https://tl.net/forum/starcraft-2/564037-everything-wrong-with-sc2-and-how-to-fix-it)
  is the lesson: *too many* counter-relationships create noise, not depth. A small,
  legible counter-web beats a sprawling one.

### 9.3 Principles for the five species

1. **Three axes per species** (military / economy / diplomacy), asymmetric but never
   dominant on all three.
2. **Closed cyclic counter-web** among the military axes (no species beats all, none loses
   to all), with *contextual* strength (terrain, numbers, time) so counters are
   probabilistic, not deterministic — this keeps a mixed equilibrium alive.
3. **Diplomatic asymmetry as a balancing target**: species that passively generate fear
   (slave-maker) or trust (carpenter) become natural coalition targets/partners — the
   *diplomacy* layer is part of the balance, not separate from it.
4. **Environmental variability**: the shelf's food spawns, weather, and map change over
   time, so no single strategy (or species) is always optimal — replicator dynamics keep
   the meta cycling.
5. **Avoid dominant strategies**: if one species' optimal play is "always raid first," the
   game is broken. Test with scripted AIs and a pairwise win-rate matrix; target 35–65%
   win rates per species pair and roughly equal 5-player win shares.
6. **Catch-up without rubber-banding**: diminishing returns on snowball mechanics
   (slave-maker labor), and visible threats (§7.3) — not hidden stat nerfs.

---

## Actionable spec

### (a) Diplomacy AI model spec

**Per-colony global state**

| Variable | Range | Meaning |
|---|---|---|
| `power` | 0–100 | Military strength index (troops × species multiplier + terrain bonus) |
| `food` | 0–∞ | Stores; drives δ (§2.4) and raid temptation |
| `aggression` | 0–1 | Personality: baseline war-willingness |
| `honor` | 0–1 | Personality: weight of treaty-keeping vs. gain |
| `paranoia` | 0–1 | Personality: how much AI overweights threat vs. opportunity |
| `greed` | 0–1 | Personality: value of expansion/tribute |
| `honor_weight` | — | `honor` scales betrayal-aversion; `aggression` scales war scores |

**Per-pair state (i sees j)**

| Variable | Range | Update |
|---|---|---|
| `opinion_ij` | −100..+100 | See below |
| `trust_ij` | 0..1 | EMA of *observed* cooperation: `trust += 0.15·(cooperate − betray)`, clamp [0,1] |
| `fear_ij` | 0..1 | `fear = sigmoid( power_j/power_i × proximity × species_threat_bias − treaty_bonus )` |
| `grievance_ij` | 0..∞ | Decays 3%/week; set on betrayal/incident |
| `treaty` | {none, NAP, trade, alliance, broken} | State machine with betrayal flags |
| `belief_food_j` | estimate ± error | Updated by observation/spies; error shrinks with spy presence |

**Opinion update (weekly)**

```
Δopinion =
  + 8·(trade_surplus_shared)          # commerce builds ties
  + 6·(joint_war_fought_together)
  + 4·(gift_or_tribute_received)
  − 40·(betrayal_by_j)                # weighted by trust_ij: worse if trusted
  − 15·(border_incident_by_j)
  − 10·(spy_caught_from_j)
  − xenophobia(species_i, species_j)  # per-species table, ±10
  − 0.02·opinion_ij                   # decay toward 0
```

`opinion` is recency-weighted: `opinion = 0.7·opinion_recent + 0.3·opinion_long` so fresh
events dominate but old grudges persist.

**Threat & coalition urge**

```
threat_j = power_j × proximity_ij × species_threat_bias(j) × (1 + recent_aggression_j)
coalition_urge_i = max(0, threat_leader − threat_others) × (1 + paranoia_i)
```

When `coalition_urge_i > threshold`, colony i becomes recruitable to anti-leader coalitions
and will accept proposals that reduce its threat.

**Decision heuristics (evaluated each paused tick, scored per candidate action)**

- **War score(i→j)** = `greed_i·value(j) + fear_ji·0.5 − opinion_ij·0.3 − war_cost(i,j) − betrayal_debt_if_treaty`
  where `war_cost` rises with `power_j`, distance, and third-party intervention risk.
  Declare war if `war_score > 0` and no better action scores higher.
- **Peace offer(i→j)** when `war_score < 0` and `food_i < danger`: offer tribute or treaty
  terms scaled to `opinion_ji`.
- **Tribute**: pay tribute to j if `tribute < expected_war_loss(i,j)` and `opinion_ji > −20`;
  accept tribute if `tribute > maintenance_cost_of_ignoring` (i.e., extracting is cheaper
  than conquering — §4.2).
- **Alliance/coalition**: join anti-leader coalition if `coalition_urge_i > threshold` and
  `opinion(coalition_members) > −20`; propose coalition if `i` is the second-strongest and
  leader threat is high.
- **Spy use**: invest in spies when `information_value > spy_cost`; target the strongest
  colony; escalate to discord/poison when `opinion(target) < −30` and success probability
  is high (§b).
- **Treaty maintenance**: renew when `opinion > +20` and treaty is net-positive; break when
  balance shifts or `grievance` is high.

**Public posturing**: AI emits demands, proposals, accusations referencing memory
("you broke the salt-cache treaty"). This makes the AI feel political (§8.6) and gives the
player readable signals.

**Information filtering**: AI acts only on what *its* spies/public observation have told
it. It can be wrong, and can be deceived (§5). This is the single biggest "feels political"
lever.

### (b) Spy mechanics design

**Agent costs**: each spy costs `food_upkeep` per week + a one-time larval investment.
Spies are fragile (can be caught/killed).

**Missions**

| Mission | Effect | Cost | Detection risk |
|---|---|---|---|
| Observe | Reveals `belief_*` of target (food, troops, queen health) with error bars; error shrinks with more spies/time | Low | Low |
| Sow discord | `opinion(target, third_party) -= 15`; can trigger incidents | Medium | Medium |
| Forge pheromone message | Sends fake signal target's AI trusts with prob `trust_target × (1 − counter_intel_target)` | Medium | Medium |
| Poison queen | Target queen health −= large; possible colony collapse | High | High |

**Detection**: `p_detect = base_mission_risk + counter_intel_target + 0.05·(failed_attempts_this_month)`.
On detection: agent lost, `opinion(detector, detector's_colony) -= 25`, possible casus
belli (if poison/forge), and counter-intel rises (diminishing returns for future attempts).

**Counter-intelligence**: colonies can station counter-intel (reduces incoming mission
success and detection of their own spies). Counter-intel scales with caught spies.

**Information quality**: player sees estimates with **error bars**; true value is sampled
within. Higher spy presence → tighter error. Stale info (no recent spy) drifts toward the
prior. This makes fog of war *quantified* and spies *meaningful* without god-mode.

**Forged messages**: must be *plausible in context* (§5.3). A forged "we are weak" during
peace is believable; during war it is not. Target AI with counter-intel or its own spies
can verify and reject. For the player, forged messages *appear real* but can be cross-checked.

**Risks**: caught spy = casus belli + opinion crash; poison queen = near-certain war if
detected; sow discord can backfire (target discovers the sower). Spies are high-risk,
high-information — the price of seeing the board.

### (c) Balance principles for the five factions

**Species axes** (military / economy / diplomacy):

| Species | Military | Economy | Diplomacy |
|---|---|---|---|
| Carpenter | Defensive, tunneling, strong fortifications | Moderate; efficient resource transport | Treaty bonuses; trusted partner |
| Bullet | Fast strike, ambush, hit-and-run | Low; needs raids to feed | Feared; raiding raises fear |
| Fire | Aggressive, burns (destroys leafcutter fungus) | Destructive; short-term gains | Most feared; coalition target |
| Leafcutter | Numerous but individually weak | Farmers (fungus); trade value | Natural trade partner; pitied |
| Slave-maker | Uses captured workers as labor | Grows with conquest | +fear passively; coalition target |

**Stability rules**

1. **Closed cyclic counter-web** (military): e.g., Carpenter defends vs. Bullet strike;
   Bullet strikes vs. Fire brute force; Fire burns vs. Leafcutter farms; Leafcutter
   overwhelms via numbers vs. Carpenter tunnels; Slave-maker's labor beats all in
   attrition but is feared by all. *No species beats all; none loses to all.* Counters are
   **contextual** (terrain, numbers, time of day) → probabilistic, keeping a mixed
   equilibrium (§9.1).
2. **Three axes per species**, asymmetric but never dominant on all three (§9.3.1).
3. **Diplomatic asymmetry as balancing target**: slave-maker's passive +fear makes it a
   natural coalition target; carpenter's treaty bonuses make it a natural partner. These
   are *diplomatic* gravity, not stat nerfs.
4. **Environmental variability**: shelf food spawns, weather, and map change over time so
   no species/strategy is always optimal — replicator dynamics keep the meta cycling.
5. **Avoid dominant strategies**: test with scripted AIs; pairwise win-rate matrix target
   35–65% per pair, ~20% win share each in 5-player games. Patch via map/spawn/context,
   not unit-stat nerfs (AoE2 philosophy).
6. **Catch-up without rubber-banding**: diminishing returns on snowball mechanics
   (slave-maker labor saturates), visible threats (§7.3) trigger organic coalitions.

### (d) Betrayal / reputation pricing formula

**Reputation**

```
R_i = Σ_j w_j · belief_ij
belief_ij = 0.8·belief_ij + 0.2·action_ji     # action: cooperate=+1, betray=−1
```

`R_i` is public (or spy-visible); other colonies' *beliefs* about `R_i` matter more than
actual history (they can be wrong; spies can forge — §2.3, §5).

**Betrayal debt**

```
On betrayal: D_i += severity   # severity = value_stolen × 2
D_i decays 5%/week ONLY if betrayer keeps cooperating (paydown behavior)
D_i blocks treaty offers; raises war scores toward betrayer
```

**Pricing**: betrayal is rational iff

```
G  >  δ/(1−δ) × L
```

- `G` = immediate gain (food/territory stolen)
- `δ` = effective shadow of the future = `game_length_remaining × attention × (1 − starvation_penalty)`
- `L` = per-period loss from losing the relationship (trade + deterrence + alliance value)

**Design targets**: set δ so betrayal is rational only in the **endgame** (win condition
near) or against **weak/isolated** colonies. Starvation lowers δ (§2.4, §6). The
"endgame effect" is intentional: as the win condition approaches, δ collapses and betrayal
spikes — like the end of any repeated game (§2.1).

**Hostages as costly signals**: hostage value ≥ 2× the tribute it secures; release
conditions tied to treaty fulfillment (§3.2). Hostages are the *only* believable commitment
device in an anarchy — cheap talk (forged messages) is not.

**Quantified example**: stealing 500 food from an ally:
- Immediate: +500 food.
- Reputation: `R_i` drops → trade loss ~30 food/week × remaining weeks.
- Betrayal debt: `D += 1000`, blocks treaties, raises war scores.
- War risk premium: victim + its allies may declare war.
- Betrayal pays off only if victim is expected to be *unable to retaliate* or the game ends
  soon. Otherwise, the discounted future loss exceeds 500.

**Forgiveness**: AI colonies are forgiving enough to recover from a single poisoned well
(generous TFT, §2.2) but punish hard enough that betrayal is never free. Betrayal debt must
be *paid back* (gifts, tribute, restored hostages) before normal relations resume — the
"contrite" response.

---

## Source list

**Alliance formation / balance of power**
- Walt, Stephen. "Alliance Formation and the Balance of World Power." *International Security* 9:4 (1985). https://en.wikipedia.org/wiki/Balance_of_threat
- Mearsheimer, John. "Balancing in Neorealism." *International Security* 40:2 (2015). https://direct.mit.edu/isec/article/40/2/51/12273/Balancing-in-Neorealism
- Schweller, Randall. "Bandwagoning for Profit." *International Security* 19:1 (1994). (via https://en.wikipedia.org/wiki/Balance_of_power_(international_relations))
- Balance-of-power overview. https://en.wikipedia.org/wiki/Balance_of_power_(international_relations)
- BOP-to-BAL (Penn). https://www.sas.upenn.edu/penncip/Reports/BOPVBAL.htm
- Alliance theory (CIAO). https://ciaotest.cc.columbia.edu/wps/pic01/
- Balance-of-threat test. https://scholarworks.calstate.edu/downloads/7d2792252
- Security dilemma (Jervis). https://en.wikipedia.org/wiki/Security_dilemma

**Repeated games / reputation**
- Axelrod, Robert. *The Evolution of Cooperation*. 1984. https://en.wikipedia.org/wiki/The_Evolution_of_Cooperation
- Axelrod & Hamilton. "The Evolution of Cooperation." *Science* (1981). https://doi.org/10.1126/science.7466396
- Prisoner's dilemma (SEP). https://plato.stanford.edu/entries/prisoner-dilemma/
- Strategy table (SEP). https://plato.stanford.edu/entries/prisoner-dilemma/strategy-table.html
- Tit for tat. https://en.wikipedia.org/wiki/Tit_for_tat
- Grim trigger / repeated games (Slantchev). https://slantchev.ucsd.edu/courses/ps203b/03%20Repeated%20Games%20and%20Bargaining.pdf
- Folk theorem. https://en.wikipedia.org/wiki/Folk_theorem
- Nowak & Sigmund. "Evolution of Indirect Reciprocity." *Nature* 437 (2005). https://www.nature.com/articles/nature03334
- Implementation errors in repeated games. https://www.nature.com/articles/s41598-026-72270-y
- Exploitation of cooperators. https://www.oxjournal.org/the-evolution-of-cooperation/
- TFT update discussion. https://www.reddit.com/r/slatestarcodex/comments/1gs4c4u/science_has_moved_on_from_the_titfortatgenerous/
- Cartel game (classroom). https://econ.academy/play/cartel-game
- HBS strategy choice in repeated PD. https://www.hbs.edu/faculty/Shared%20Documents/events/115/df_strat_pdb9.pdf

**Commitment / deterrence**
- Powell, Robert. "War as a Commitment Problem." *International Organization* 60:1 (2006). PDF: https://citeseerx.ist.psu.edu/document?repid=rep1&type=pdf&doi=7a95987b2af3e0059b1fc917ab02ca1a0a4ebde1
- Schelling, Thomas. *Arms and Influence* / *The Strategy of Conflict*. https://en.wikipedia.org/wiki/Arms_and_Influence
- Hobbes, *Leviathan* (covenant without the sword). https://en.wikipedia.org/wiki/Leviathan
- Keohane (institutionalism profile). https://amoravcs.scholar.princeton.edu/document/821
- Rewarding compliance in international law. https://www.law.nyu.edu/sites/default/files/Anne%20van%20Aaken%20and%20Betul%20Simsek%20-%20Rewarding%20in%20International%20Law.pdf
- Self-help and separation of powers. https://yalelawjournal.org/article/self-help-and-the-separation-of-powers
- APSA negotiating agreement (commitment/information). https://apsanet.org/Portals/54/files/Task%20Force%20Reports/Negotiating%20Agreement%20in%20Politics.pdf

**Tribute / bribery / protection**
- Protection racket. https://en.wikipedia.org/wiki/Protection_racket
- Gambetta, Diego. Work on the Sicilian Mafia as a protection industry. (concept via https://en.wikipedia.org/wiki/Protection_racket)
- Rose-Ackerman, Susan. *Corruption: A Study in Political Exchange*. https://en.wikipedia.org/wiki/Susan_Rose-Ackerman
- Tribute. https://en.wikipedia.org/wiki/Tribute
- Bribery. https://en.wikipedia.org/wiki/Bribery

**Information / deception**
- Bayesian game. https://en.wikipedia.org/wiki/Bayesian_game
- Costly signaling. https://en.wikipedia.org/wiki/Costly_signaling
- Cheap talk. https://en.wikipedia.org/wiki/Cheap_talk
- "Prediction and Judgment: Why AI Increases the Risk of War." *International Security* 46:3 (2022). https://direct.mit.edu/isec/article/46/3/7/109668/Prediction-and-Judgment-Why-Artificial
- Inadvertent escalation via intelligence machines. https://www.cambridge.org/core/journals/european-journal-of-international-security/article/inadvertent-escalation-in-the-age-of-intelligence-machines-a-new-model-for-nuclear-risk-in-the-digital-age/D1F1FC47D12FA4DCB12D1648412B696B
- Deception: Theory and Practice (NPS). https://calhoun.nps.edu/server/api/core/bitstreams/ab4971f8-cb5f-436d-a158-913697c82e46/content
- Sun Tzu and great-power deception. https://warroom.armywarcollege.edu/articles/non-war/
- Decoys still matter (Army UP). https://www.armyupress.army.mil/Journals/Military-Review/English-Edition-Archives/July-August-2026/Sensor-Symphony/
- Age of Deception (OAPEN). https://library.oapen.org/bitstream/handle/20.500.12657/106504/9781501783227.pdf

**Scarcity / conflict / commons**
- Hardin. "The Tragedy of the Commons." *Science* 162 (1968). https://doi.org/10.1126/science.162.3859.1243
- Ostrom, Elinor. *Governing the Commons*. https://en.wikipedia.org/wiki/Elinor_Ostrom
- Sustaining the Commons (design principles). https://sustainingthecommons.org/wp-content/uploads/2019/06/Sustaining-the-Commons-v101.pdf
- CPR anatomy review. https://www.cambridge.org/core/journals/experimental-economics/article/an-anatomical-review-of-the-common-pool-resource-game/2BA22816765D4F2CE260EA2ACECA6D22
- Ostrom utility (The Commons). https://thecommonsjournal.org/articles/10.18352/ijc.409
- Property systems (Lincoln). https://www.lincolninst.edu/app/uploads/legacy-files/pubfiles/property-systems-and-rights-in-natural-resources_0.pdf
- Sustainability despite greed. https://www.nature.com/articles/s41598-017-02151-y
- Collier & Hoeffler. "Greed and Grievance in Civil War." *OEP* 56 (2004). https://documents1.worldbank.org/curated/en/359271468739530199/pdf/multi-page.pdf
- Collier, Hoeffler & Rohmer. "Beyond Greed and Grievance." *OEP* 61 (2009). http://carecon.org.uk/peace_Readings/2009%20Collier%20Hoeffler%20OEF%20CW.pdf
- Collier et al. *Breaking the Conflict Trap* (World Bank, 2003). (via https://ora.ox.ac.uk/objects/uuid:e797aa75-c8b6-4f5c-9a3a-6ac3e49a9e52/files/m38d36a6e9b8f850559db63a78fa66038)
- Homer-Dixon, Thomas. *Environment, Scarcity, and Violence* (1999). (concept via https://en.wikipedia.org/wiki/Thomas_Homer-Dixon)
- Development and Conflict (Collier/UN). https://www.un.org/esa/documents/Development.and.Conflict2.pdf

**Coalitions**
- Riker, William. *The Theory of Political Coalitions* (1962). https://en.wikipedia.org/wiki/The_Theory_of_Political_Coalitions
- Montero. *A Game-Theoretic Perspective on Coalition Formation*. https://library.oapen.org/bitstream/handle/20.500.12657/49736/9780199207954.pdf
- Minimum winning coalitions. https://www.jstor.org/stable/2110691
- Coalition formation model. https://www.journals.uchicago.edu/doi/pdfplus/10.2307/2960230
- Theories of political coalitions. https://www.ics.ulisboa.pt/sites/ics.ulisboa.pt/files/events/files/theoretical_models_of_coalition_formation_-_sparc_version.pdf
- Shapley value. https://en.wikipedia.org/wiki/Shapley_value

**Diplomacy AI in games**
- GDC: "Intrigue and Betrayal: Diplomacy AI in Total War: Three Kingdoms." https://gdcvault.com/play/1027242/AI-Summit-Intrigue-and-Betrayal
- CK3 opinion. https://ck3.paradoxwikis.com/Opinion
- CK3 diplomacy. https://ck3.paradoxwikis.com/Diplomacy
- Songs of Syx. https://songsofsyx.com/
- Dwarf Fortress wiki. https://dwarffortresswiki.net/
- Utility AI. https://en.wikipedia.org/wiki/Utility_AI
- Game AI Pro. http://www.gameaipro.com/
- Soren Johnson on Civ bargaining. https://www.pcgamer.com/soren-johnson-says-civ-3s-bargaining-table-was-a-big-mistake/
- Designer notes (Mohawk). http://www.designer-notes.com/category/mohawk/
- Diplomacy (board game). https://en.wikipedia.org/wiki/Diplomacy_(game)
- Twilight Struggle. https://en.wikipedia.org/wiki/Twilight_Struggle

**Asymmetric balance**
- Rock-paper-scissors (mixed equilibrium). https://en.wikipedia.org/wiki/Rock-paper-scissors
- Evolutionary game theory / replicator dynamics. https://en.wikipedia.org/wiki/Evolutionary_game_theory
- AoE2 DE guide. https://sanandres.uep.edu.py/sites/TfwpIM/702255/age__of_empires_2__definitive_edition__guide.pdf
- RTS faction design discussion. https://www.reddit.com/r/gamedesign/comments/1rwcmyg/designing_8_rts_factions_how_do_you_avoid/
- SC2 balance critique. https://tl.net/forum/starcraft-2/564037-everything-wrong-with-sc2-and-how-to-fix-it
- Adaptive game agents (Justesen). https://njustesen.github.io/njustesen/publications/justesen-dissertation.pdf
- Game Architecture and Design. https://gamifique.files.wordpress.com/2011/11/6-game-architecture-and-design-a-new-edition.pdf
