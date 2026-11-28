import { describe, expect, it } from "vitest";
import { gameDatabase } from "../data/gameDatabase";
import {
  chooseOption,
  createInitialGameState,
  getCurrentCard,
  getOptionAvailability,
  getOptionsForCard,
  type GameState,
} from "./engine";
import {
  cardFocusRegions,
  computeMapState,
  historicalShadowState,
  latestMapChanges,
  mapData,
  mapGeometry,
  validateMapData,
} from "./map";

// Plays a role, taking any `prefer`red option when offered, else the recorded one.
function play(roleId: string, prefer: string[] = [], stopAt?: string) {
  let state: GameState = createInitialGameState(gameDatabase, roleId);
  let guard = 0;
  while (!state.completed && guard++ < 200) {
    const card = getCurrentCard(gameDatabase, state);
    if (!card || card.id === stopAt) break;
    const available = getOptionsForCard(card, state).filter(
      (o) => getOptionAvailability(o, state).available,
    );
    const choice =
      available.find((o) => prefer.includes(o.id)) ??
      available.find((o) => o.historical_option) ??
      available[0];
    state = chooseOption(gameDatabase, state, card.id, choice.id);
  }
  return state;
}

describe("campaign map", () => {
  it("has data that names only real regions, factions and cities", () => {
    expect(() => validateMapData(mapData, mapGeometry)).not.toThrow();
    expect(mapGeometry.regions.length).toBeGreaterThan(30);
  });

  it("redraws history's map along Ferdinand's recorded line", () => {
    const start = computeMapState(createInitialGameState(gameDatabase, "role_ferdinand_ii"));
    expect(start.control.bohemia).toBe("habsburg");
    expect(start.control.upper_palatinate).toBe("palatinate");

    const end = computeMapState(play("role_ferdinand_ii"));
    expect(end.control.bohemia).toBe("habsburg");
    expect(end.control.upper_palatinate).toBe("bavaria");
    expect(end.devastation.magdeburg).toBe(3);
    const labels = end.markers.map((m) => m.label);
    expect(labels).toContain("White Mountain");
    expect(labels).toContain("Breitenfeld");
    expect(labels).toContain("Nördlingen");
  });

  it("keeps Bohemia in the emperor's hands when the 1618 compromise holds", () => {
    const state = play("role_ferdinand_ii", [
      "opt_1617_controlled_clarification",
      "opt_offer_conference",
      "opt_keep_klesl_negotiating",
      "opt_accept_narrow_mediation",
      "opt_augsburg_compromise_inheritance",
    ]);
    expect(state.memory_tags).toContain("bohemian_compromise");
    const map = computeMapState(state);
    expect(map.control.bohemia).toBe("habsburg");
    expect(map.control.upper_palatinate).toBe("palatinate");
    expect(map.markers.map((m) => m.label)).not.toContain("White Mountain");
  });

  it("shows Frederick's Bohemia surviving White Mountain, against history's map", () => {
    const state = play("role_frederick_v", [
      "opt_fred_bind_union",
      "opt_fred_court_saxony",
      "opt_fred_conciliate_crowd",
      "opt_fred_disband_freebooters",
    ], "card_fred_alt_madrid");
    expect(state.memory_tags).toContain("white_mountain_won");
    const yours = computeMapState(state);
    const history = computeMapState(historicalShadowState(gameDatabase, state));
    expect(yours.control.bohemia).toBe("palatinate");
    expect(history.control.bohemia).toBe("habsburg");
  });

  it("reports the map changes the latest choice brought about", () => {
    const before = play("role_frederick_v", [], "card_fred_crown_offer");
    const after = chooseOption(gameDatabase, before, "card_fred_crown_offer", "opt_fred_accept_crown");
    const notes = latestMapChanges(after).map((c) => c.rule_id);
    expect(notes).toContain("p_crowned");
    expect(computeMapState(after).freshRegions.has("bohemia")).toBe(true);
  });

  it("finds the regions a card is about from its text", () => {
    const card = gameDatabase.cards.find((c) => c.id === "card_fred_white_mountain_eve")!;
    expect(cardFocusRegions(card)).toContain("bohemia");
  });
});
