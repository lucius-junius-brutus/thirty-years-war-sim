# Alternate history, contested courses, and the campaign map

The aim: a different choice should lead to a different war, visibly — not the same
events with different numbers.

## 1. Branch arcs

Branches are ordinary cards gated on memory tags (no engine special cases). Each
opens at a hinge where the player breaks from the record, excludes the historical
cards that no longer make sense (`excludes_memory_tags`), and runs its own arc to
its own endings. All authored in `scripts/cards/alt-history-branches.mjs`
(idempotent — edit there and re-run, don't hand-edit `cards.json`).

| Role | Hinge | Branch | Cards | New endings |
| --- | --- | --- | --- | --- |
| Frederick | Decline the crown (1619) | **The Elector's Road** — Ulm, Spinola's road, the Union's expiry, the Regensburg vote on your hat, the Edict, Gustavus as an equal | 9 | The Conscience of the Empire · Elector Under the Swedish Star · Stripped Without a War · The Rhine Burns Anyway |
| Frederick | Win or survive White Mountain (contested) | **The Kingdom That Held** — march on Vienna, Madrid's stake, the religious settlement, recognition, the 1623 counterstroke | 6 | A Protestant Kingdom of Bohemia · Two Crowns, One Peace · The Winter King Who Saw Spring |
| Ferdinand | Make the 1618 mediation hold (contested) | **The War That Never Was** — an uncontested election, the Oñate debt, the restless Palatine, re-Catholicisation at home, Mantua, whether Sweden comes | 9 | The War That Never Was · A Peace Postponed · The Compromise Emperor |
| Ferdinand | Breitenfeld (new contested card, 1631) | **The Swede Turned Back** — pursue or treat with Gustavus, Richelieu's challenge; rejoins at the Peace of Prague | 3 | The Swede Turned Back · Master of the Empire |

New generic data features:

- `requires_any_memory_tags` on cards and options (OR gate).
- `none_of_tags` in outcome-ending conditions.
- `defeat: true` on an outcome ending — a survived-but-beaten ending. G2 now counts
  it as a failure for claimant roles ("at least one extreme fails").

**Review status.** Branch cards, claims and dossiers are counterfactual
extrapolations: `review_status: "needs_review"`, `counterfactual_source_status:
"game_inference"`, research tag `alt_history_branch`. G4 lists them until a review
pass signs them off. The UI marks branch cards "Alternate history".

## 2. Contested courses

An option may carry a `contest`: a list of factors (tag/pressure conditions with
weights) and ordered outcomes by `min_score`. The result is deterministic — settled
by what the player did before — and the player sees the factors and the odds on the
card before committing, and the tally in the aftermath. Preparation becomes legible:
the Union's regiments, Bethlen's horse, a neutral Saxony and paid troops are exactly
what White Mountain lacked.

Contests in play: White Mountain (battle / winter siege), the march on Vienna,
recognition by the electors, the 1623 counterstroke, the relief of Prague, Spinola
on the Rhine, the Regensburg vote, the 1618 settlement, whether Sweden comes, and
Breitenfeld. Each historical option's contest lands on the historical result along
the recorded line (G1 still passes).

Tuning guard-rails used: a concession made from weakness fails (the 1618 settlement
needs `imperial_authority > 45` and `confessional_legitimacy > 40`), so pure
conciliation can't walk into the peace branch; the 1623 counterstroke needs money.

## 3. Campaign map

- Geometry: `data/map/geometry.json`, built from Natural Earth (public domain) by
  `scripts/map/build-map-geometry.py`. 1618 territories are approximated from modern
  admin-1 units plus a few clip polygons — a stylised campaign map, not an atlas.
- State: `data/map/map.json` — factions, a per-role `base` (who holds what at the
  start) and `rules`. A rule's `when` tests tags, cards resolved, options chosen, or
  `any_of` sub-conditions; it can `set` control, mark `contested`, `devastate`
  (0–3), and drop `markers` (battle, siege, sack, treaty, army, revolt) at cities.
  Rules apply in the order they first became true, replayed from the log, so the
  map is a pure function of the game state.
- `src/game/map.ts` validates the data at load (unknown region/faction/city throws)
  and computes the map, the changes the latest choice caused, and **history's map**
  at the same moment (by replaying the recorded line for as many choices).
- UI (`src/MapPanel.tsx`): your map vs history's toggle with the differing
  territories outlined, regions in question highlighted from the card's text
  (`focus_terms`), this turn's changes pulsing, a chronicle of the war, a legend.
  Collapsed to a one-line summary on phones.

To add a map consequence for a new card: add a rule to the role in `map.json`
keyed on the option's memory tag (or `chose`), then run `npm test` (the map test
validates ids).

## 4. Replay

- Aftermath now says when you departed from history ("History went another way —").
- An endings codex (localStorage) tracks endings found per role, shown on the
  verdict and the character select.

## Ideas not yet built

- Frederick's historical line still ends at 16 cards (collapse in 1622), so his exile
  cards are rarely seen; consider softening the 1621–22 slide so the exile years play.
- Rival-perspective events: show what the other playable character did at the same
  moment in history ("Meanwhile in Vienna…").
- A third character whose natural arc runs through the late war (Maximilian of
  Bavaria, John George, or Gustavus Adolphus) to use the map's northern half.
- Light randomness on contests (e.g. ±1 "fortune of war") behind a setting, for
  players who want uncertainty; deterministic remains the default.

## 5. House voice (prose pass)

All player-facing text was rewritten in one light period-chronicle voice:
`scripts/voice/chronicle-pass.json`, applied by `scripts/voice/apply-voice.mjs`
(field paths defined in `voice-fields.mjs`). Rules: plain words and short
sentences; past tense for what history records ("Ferdinand signed at Munich in
October 1619"), present tense for the situation in front of the player; no dashes
as punctuation, no "not X but Y" turns, no closing morals, no abstractions doing
the work of people, places, money and soldiers.

**Order matters:** the older card scripts (`apply-cards.mjs`, the character
scripts, `alt-history-branches.mjs`) write their own prose. Run `apply-voice.mjs`
after any of them, or the old wording comes back. The script fails loudly if a
field path no longer exists.

## Turning points, the council, and promises

Players were checking out: too many choices, each with low stakes. Two mechanics answer it.

**Turning points and the council.** Only the great decisions of the reign come to the player in person: cards marked `turning_point`, and any card with a contested course (`isTurningPoint`). Everything else is council business, settled by three standing orders per role (religion, the treasury, allies; `role.policies`). The council scores each course with a little general prudence (much more for pressures already in crisis), plus the stance weights, and it avoids breaking the ruler's word or running the reign over the edge (`councilScore`). The council panel previews the run of business up to the next turning point (`previewCouncil`, at most 6), and the player can let it proceed (`runCouncil`) or take the first item in hand. Changing an order is free before the first decision and costs `policy_change_cost` afterwards.

A matter comes to the ruler anyway (`rulerMustDecide`) when a course could collapse the reign (`peril`), or when every course breaks a promise (`oath`).

Historical line with default orders: Ferdinand decides about 11 matters in a 40-card reign, and Frederick about 8 of 16.

**Promises.** `role.promises` lists pledges that options make (`makes_promises`). Each promise is kept by tags (with a reward) or broken by tags or options. A broken promise adds its penalty effects and penalty tags on top of the choice. Promises show as chips on options ("Gives your word to…", "Breaks your word to…"), in a "Your word" panel, and as notes in the aftermath. The penalties were tuned so that G1–G3 stay green: on the historical line Ferdinand breaks the Letter of Majesty and the Saxon assurance, and keeps Bavaria's electorate.

Data: `scripts/cards/turning-points-and-promises.mjs`. It is idempotent and only touches structural fields, so it can run before or after the voice pass.
