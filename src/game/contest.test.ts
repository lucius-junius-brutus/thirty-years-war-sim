import { describe, expect, it } from "vitest";
import { gameDatabase } from "../data/gameDatabase";
import {
  chooseOption,
  createInitialGameState,
  getCurrentCard,
  resolveContest,
} from "./engine";

const role = gameDatabase.playable_roles[0];
const claim = gameDatabase.causal_claims[0].id;
const baseCard = {
  role_id: role.id,
  phase_id: "phase_prewar_settlement",
  date_label: "test",
  historian_note: "n",
  source_refs: ["src_wilson_europes_tragedy"],
  causal_claim_ids: [claim],
  review_status: "reviewed" as const,
  briefing: "b",
  situation: "s",
};
const opt = (id: string, extra = {}) => ({
  id,
  label: id,
  consequence: `chose ${id}`,
  effects: {},
  causal_claim_ids: [claim],
  ...extra,
});

const battle = opt("opt_battle", {
  contest: {
    title: "The field",
    factors: [
      { label: "Allies at your side", weight: 2, when: { all_of_tags: ["allied"] } },
      { label: "An empty treasury", weight: -1, when: { pressures: [{ pressure: "fiscal_capacity", max: 50 }] } },
    ],
    outcomes: [
      { id: "won", label: "Victory", prospect: "The odds favour you", min_score: 1, consequence: "The enemy breaks.", memory_tags: ["battle_won"], effects: { imperial_authority: 5 } },
      { id: "lost", label: "Defeat", prospect: "The odds run against you", consequence: "Your line breaks.", memory_tags: ["battle_lost"] },
    ],
  },
});

const database = {
  ...gameDatabase,
  cards: [
    { ...baseCard, id: "card_ally", title: "Ally", options: [opt("opt_ally", { memory_tags: ["allied"] }), opt("opt_alone")] },
    { ...baseCard, id: "card_battle", title: "Battle", options: [battle, opt("opt_avoid")] },
    { ...baseCard, id: "card_triumph", title: "Triumph", requires_any_memory_tags: ["battle_won", "pardoned"], options: [opt("opt_t1"), opt("opt_t2")] },
    { ...baseCard, id: "card_end", title: "End", options: [opt("opt_e1"), opt("opt_e2")] },
  ],
} as typeof gameDatabase;

describe("contested courses", () => {
  it("settles the result from the state the course is attempted from", () => {
    let state = createInitialGameState(database, role.id);
    state = chooseOption(database, state, "card_ally", "opt_ally");
    const card = getCurrentCard(database, state)!;
    const prospect = resolveContest(database, card.options[0], state);
    // Allies (+2) against a thin treasury (-1, Ferdinand starts at 42).
    expect(prospect.score).toBe(1);
    expect(prospect.outcome_label).toBe("Victory");
    expect(prospect.factors.map((f) => f.label)).toEqual([
      "Allies at your side",
      "An empty treasury",
    ]);

    state = chooseOption(database, state, "card_battle", "opt_battle");
    const entry = state.log.at(-1)!;
    expect(entry.contest?.outcome_id).toBe("won");
    expect(entry.consequence).toBe("The enemy breaks.");
    expect(entry.memory_tags_added).toContain("battle_won");
    expect(state.memory_tags).toContain("battle_won");
    // The winning outcome opens a branch card gated on any-of tags.
    expect(getCurrentCard(database, state)?.id).toBe("card_triumph");
  });

  it("goes the other way without the preparation, and the branch stays closed", () => {
    let state = createInitialGameState(database, role.id);
    state = chooseOption(database, state, "card_ally", "opt_alone");
    state = chooseOption(database, state, "card_battle", "opt_battle");
    expect(state.log.at(-1)?.contest?.outcome_id).toBe("lost");
    expect(state.memory_tags).toContain("battle_lost");
    expect(getCurrentCard(database, state)?.id).toBe("card_end");
  });
});
