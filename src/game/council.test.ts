import { describe, expect, it } from "vitest";
import { gameDatabase as db } from "../data/gameDatabase";
import {
  changePolicy,
  chooseOption,
  councilPick,
  createInitialGameState,
  getCurrentCard,
  isTurningPoint,
  normalizeState,
  previewCouncil,
  promisesBrokenByOption,
  rulerMustDecide,
  runCouncil,
  type GameState,
} from "./engine";

const FERD = "role_ferdinand_ii";
const FRED = "role_frederick_v";

function card(id: string) {
  const found = db.cards.find((item) => item.id === id);
  if (!found) throw new Error(id);
  return found;
}

function option(cardId: string, optionId: string) {
  const found = card(cardId).options.find((item) => item.id === optionId);
  if (!found) throw new Error(optionId);
  return found;
}

// Play forward, choosing the given option on each named card and letting the
// council settle anything else, until `untilCardId` is current.
function playTo(roleId: string, picks: Record<string, string>, untilCardId: string): GameState {
  let state = createInitialGameState(db, roleId);
  for (let guard = 0; guard < 200; guard++) {
    const current = getCurrentCard(db, state);
    if (!current || current.id === untilCardId) return state;
    const pick = picks[current.id] ?? councilPick(db, state, current)?.id;
    if (!pick) throw new Error(`no pick for ${current.id}`);
    state = chooseOption(db, state, current.id, pick);
  }
  throw new Error(`never reached ${untilCardId}`);
}

describe("standing policy", () => {
  it("starts from each role's default stances", () => {
    const state = createInitialGameState(db, FERD);
    expect(state.policies).toEqual({ religion: "restore", money: "contributions", allies: "every_ally" });
    expect(state.promises).toEqual([]);
  });

  it("fills in policies and promises for an older save", () => {
    const fresh = createInitialGameState(db, FRED);
    const old = { ...fresh, policies: undefined, promises: undefined } as unknown as GameState;
    const normalized = normalizeState(db, old);
    expect(normalized.policies.religion).toBe("reformed");
    expect(normalized.promises).toEqual([]);
  });

  it("is free to set before the first decision and costs standing afterwards", () => {
    const fresh = createInitialGameState(db, FERD);
    const changedFree = changePolicy(db, fresh, "religion", "peace");
    expect(changedFree.policies.religion).toBe("peace");
    expect(changedFree.pressures).toEqual(fresh.pressures);

    const later = chooseOption(db, fresh, "card_1555_augsburg_settlement", "opt_augsburg_deferred_inheritance");
    const changed = changePolicy(db, later, "religion", "peace");
    expect(changed.pressures.estate_trust).toBeLessThan(later.pressures.estate_trust);
    expect(changePolicy(db, changed, "religion", "peace")).toBe(changed);
  });

  it("steers what the council chooses", () => {
    const state = playTo(FERD, { card_1555_augsburg_settlement: "opt_augsburg_deferred_inheritance" }, "card_1609_letter_of_majesty");
    const restore = councilPick(db, state, card("card_1609_letter_of_majesty"));
    const peace = councilPick(db, { ...state, policies: { ...state.policies, religion: "peace" } }, card("card_1609_letter_of_majesty"));
    expect(restore?.id).not.toBe(peace?.id);
    expect(peace?.id).toBe("opt_majesty_broad_charter");
  });
});

describe("turning points and the council", () => {
  it("marks the great decisions, and contests, as turning points", () => {
    expect(isTurningPoint(card("card_1555_augsburg_settlement"))).toBe(true);
    expect(isTurningPoint(card("card_1631_breitenfeld"))).toBe(true);
    expect(isTurningPoint(card("card_1608_security_blocs"))).toBe(false);
  });

  it("settles ordinary business up to the next turning point", () => {
    const start = chooseOption(db, createInitialGameState(db, FERD), "card_1555_augsburg_settlement", "opt_augsburg_deferred_inheritance");
    const preview = previewCouncil(db, start);
    expect(preview.length).toBeGreaterThan(1);
    const after = runCouncil(db, start, preview.length);
    expect(after.log.slice(1).map((entry) => entry.option_id)).toEqual(preview.map((item) => item.option.id));
    expect(after.log.slice(1).every((entry) => entry.by_council)).toBe(true);
    const next = getCurrentCard(db, after);
    expect(next && rulerMustDecide(db, after, next)).toBeTruthy();
  });
});

describe("promises", () => {
  it("records a promise, keeps it, and pays the reward", () => {
    const state = playTo(FERD, { card_1620_bavarian_army: "opt_bavarian_military_assistance" }, "card_1623_electoral_transfer");
    expect(state.promises.find((p) => p.id === "pr_bavarian_electorate")?.status).toBe("open");
    const kept = chooseOption(db, state, "card_1623_electoral_transfer", "opt_transfer_to_bavaria");
    expect(kept.promises.find((p) => p.id === "pr_bavarian_electorate")?.status).toBe("kept");
    expect(kept.log.at(-1)?.promise_notes?.[0].kind).toBe("kept");
  });

  it("breaking your word carries a penalty beyond the course itself", () => {
    const picks = { card_fred_crown_offer: "opt_fred_accept_crown" };
    const state = playTo(FRED, picks, "card_fred_two_fronts");
    const breaking = option("card_fred_two_fronts", "opt_fred_defend_palatinate");
    expect(promisesBrokenByOption(db, state, breaking).map((p) => p.id)).toEqual(["pr_bohemian_crown"]);
    const broken = chooseOption(db, state, "card_fred_two_fronts", breaking.id);
    expect(broken.promises.find((p) => p.id === "pr_bohemian_crown")?.status).toBe("broken");
    expect(broken.log.at(-1)?.promise_notes?.some((n) => n.kind === "broken")).toBe(true);
    // The penalty lands on top of the option's own effect.
    const own = breaking.effects.estate_trust ?? 0;
    expect(broken.pressures.estate_trust - state.pressures.estate_trust).toBeLessThan(own);
  });

  it("the council will not break the ruler's word if another course is open", () => {
    const state = playTo(FERD, { card_1620_saxon_question: "opt_reassure_saxony" }, "card_1627_restoration_mandates");
    expect(state.promises.find((p) => p.id === "pr_saxon_assurance")?.status).toBe("open");
    const pick = councilPick(db, state, card("card_1627_restoration_mandates"));
    expect(pick?.id).not.toBe("opt_push_restoration");
    expect(promisesBrokenByOption(db, state, pick!)).toEqual([]);
  });
});
