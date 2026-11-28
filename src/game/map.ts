import geometryJson from "../../data/map/geometry.json";
import mapJson from "../../data/map/map.json";
import type { CardRecord, GameDatabase } from "../domain/types";
import {
  chooseOption,
  createInitialGameState,
  getCurrentCard,
  getOptionAvailability,
  getOptionsForCard,
  type GameState,
} from "./engine";

// ---------------------------------------------------------------------------
// Data shapes
// ---------------------------------------------------------------------------

export type MarkerKind = "battle" | "siege" | "sack" | "treaty" | "army" | "revolt";

export interface MapCondition {
  all_of_tags?: string[];
  any_of_tags?: string[];
  none_of_tags?: string[];
  // Every one of these cards has been resolved.
  resolved?: string[];
  // Any one of these options has been chosen.
  chose?: string[];
  // Any one of these sub-conditions holds.
  any_of?: MapCondition[];
}

export interface MapRule {
  id: string;
  when: MapCondition;
  note: string;
  set?: Record<string, string>;
  contested?: string[];
  devastate?: Record<string, number>;
  markers?: { at: string; kind: MarkerKind; label: string }[];
}

export interface MapRoleData {
  start_label: string;
  base: Record<string, string>;
  rules: MapRule[];
}

export interface MapData {
  factions: Record<string, { name: string; color: string }>;
  roles: Record<string, MapRoleData>;
  focus_terms: [string, string][];
}

export interface MapGeometry {
  width: number;
  height: number;
  regions: { id: string; name: string; hre: boolean; d: string; label: [number, number] }[];
  hre_outline: string;
  land: string;
  lakes: string;
  rivers: { name: string; d: string }[];
  cities: { id: string; name: string; x: number; y: number }[];
}

export const mapData = mapJson as unknown as MapData;
export const mapGeometry = geometryJson as unknown as MapGeometry;

// Fail loudly at load if map data names a region, faction, or city that does
// not exist — a typo would otherwise just silently not paint.
export function validateMapData(data: MapData, geometry: MapGeometry) {
  const regions = new Set(geometry.regions.map((r) => r.id));
  const cities = new Set(geometry.cities.map((c) => c.id));
  const factions = new Set(Object.keys(data.factions));
  const problems: string[] = [];
  for (const [roleId, role] of Object.entries(data.roles)) {
    for (const [region, faction] of Object.entries(role.base)) {
      if (!regions.has(region)) problems.push(`${roleId} base: unknown region ${region}`);
      if (!factions.has(faction)) problems.push(`${roleId} base: unknown faction ${faction}`);
    }
    for (const region of regions) {
      if (!(region in role.base)) problems.push(`${roleId} base: region ${region} has no controller`);
    }
    for (const rule of role.rules) {
      for (const [region, faction] of Object.entries(rule.set ?? {})) {
        if (!regions.has(region)) problems.push(`${rule.id}: unknown region ${region}`);
        if (!factions.has(faction)) problems.push(`${rule.id}: unknown faction ${faction}`);
      }
      for (const region of [...(rule.contested ?? []), ...Object.keys(rule.devastate ?? {})]) {
        if (!regions.has(region)) problems.push(`${rule.id}: unknown region ${region}`);
      }
      for (const marker of rule.markers ?? []) {
        if (!cities.has(marker.at)) problems.push(`${rule.id}: unknown city ${marker.at}`);
      }
    }
  }
  for (const [, region] of data.focus_terms) {
    if (!regions.has(region)) problems.push(`focus term: unknown region ${region}`);
  }
  if (problems.length) {
    throw new Error(`Invalid map data:\n${problems.join("\n")}`);
  }
}

validateMapData(mapData, mapGeometry);

// ---------------------------------------------------------------------------
// Evaluating the map for a game state
// ---------------------------------------------------------------------------

interface MapContext {
  tags: Set<string>;
  chosen: Set<string>;
  resolved: Set<string>;
}

function conditionHolds(condition: MapCondition, ctx: MapContext): boolean {
  if (condition.all_of_tags && !condition.all_of_tags.every((t) => ctx.tags.has(t))) return false;
  if (condition.any_of_tags && !condition.any_of_tags.some((t) => ctx.tags.has(t))) return false;
  if (condition.none_of_tags && condition.none_of_tags.some((t) => ctx.tags.has(t))) return false;
  if (condition.resolved && !condition.resolved.every((c) => ctx.resolved.has(c))) return false;
  if (condition.chose && !condition.chose.some((o) => ctx.chosen.has(o))) return false;
  if (condition.any_of && !condition.any_of.some((sub) => conditionHolds(sub, ctx))) return false;
  return true;
}

// The context after the first `steps` choices of the log.
function contextAt(state: GameState, steps: number): MapContext {
  const entries = state.log.slice(0, steps);
  return {
    tags: new Set(entries.flatMap((entry) => entry.memory_tags_added ?? [])),
    chosen: new Set(entries.map((entry) => entry.option_id)),
    resolved: new Set(entries.map((entry) => entry.card_id)),
  };
}

export interface MapMarker {
  at: string;
  x: number;
  y: number;
  kind: MarkerKind;
  label: string;
  step: number;
  fresh: boolean;
}

export interface MapChange {
  rule_id: string;
  note: string;
  step: number;
  date_label: string;
}

export interface MapState {
  control: Record<string, string>;
  contested: Set<string>;
  devastation: Record<string, number>;
  markers: MapMarker[];
  // Rules in force, in the order they took effect.
  changes: MapChange[];
  // Regions whose control, contest or devastation changed with the latest choice.
  freshRegions: Set<string>;
  startLabel: string;
}

const EMPTY_ROLE: MapRoleData = { start_label: "", base: {}, rules: [] };

export function computeMapState(state: GameState): MapState {
  const role = mapData.roles[state.roleId] ?? EMPTY_ROLE;
  const steps = state.log.length;
  const finalCtx = contextAt(state, steps);

  // Each rule in force takes effect at the first step it held.
  const active = role.rules
    .map((rule, order) => {
      if (!conditionHolds(rule.when, finalCtx)) return null;
      let first = steps;
      for (let k = 0; k <= steps; k++) {
        if (conditionHolds(rule.when, contextAt(state, k))) {
          first = k;
          break;
        }
      }
      return { rule, order, step: first };
    })
    .filter((item): item is { rule: MapRule; order: number; step: number } => item !== null)
    .sort((a, b) => a.step - b.step || a.order - b.order);

  const control: Record<string, string> = { ...role.base };
  const contested = new Set<string>();
  const devastation: Record<string, number> = {};
  const markers: MapMarker[] = [];
  const freshRegions = new Set<string>();
  const cityById = new Map(mapGeometry.cities.map((c) => [c.id, c]));

  for (const { rule, step } of active) {
    const fresh = step === steps && steps > 0;
    for (const [region, faction] of Object.entries(rule.set ?? {})) {
      if (control[region] !== faction && fresh) freshRegions.add(region);
      control[region] = faction;
      contested.delete(region);
    }
    for (const region of rule.contested ?? []) {
      contested.add(region);
      if (fresh) freshRegions.add(region);
    }
    for (const [region, level] of Object.entries(rule.devastate ?? {})) {
      if ((devastation[region] ?? 0) < level) {
        devastation[region] = Math.min(3, level);
        if (fresh) freshRegions.add(region);
      }
    }
    for (const marker of rule.markers ?? []) {
      const city = cityById.get(marker.at)!;
      // Several events at one city stack beside it rather than hiding each other.
      const atCity = markers.filter((m) => m.at === marker.at);
      if (atCity.some((m) => m.label === marker.label)) continue;
      const offset = atCity.length;
      markers.push({
        ...marker,
        x: city.x + (offset % 2 === 1 ? 22 : offset ? -22 : 0) * Math.ceil(offset / 2),
        y: city.y + (offset ? 6 : 0),
        step,
        fresh,
      });
    }
  }

  return {
    control,
    contested,
    devastation,
    markers,
    changes: active.map(({ rule, step }) => ({
      rule_id: rule.id,
      note: rule.note,
      step,
      date_label: step > 0 ? (state.log[step - 1]?.date_label ?? "") : role.start_label,
    })),
    freshRegions,
    startLabel: role.start_label,
  };
}

// The map changes the latest choice brought about.
export function latestMapChanges(state: GameState): MapChange[] {
  const map = computeMapState(state);
  return map.changes.filter((change) => change.step === state.log.length && change.step > 0);
}

// Replays the recorded (historical) course for as many choices as the player has
// made, so the player's map can be laid against history's at the same moment.
export function historicalShadowState(
  database: GameDatabase,
  state: GameState,
): GameState {
  let shadow = createInitialGameState(database, state.roleId);
  for (let i = 0; i < state.log.length && !shadow.completed; i++) {
    const card = getCurrentCard(database, shadow);
    if (!card) break;
    const options = getOptionsForCard(card, shadow).filter(
      (option) => getOptionAvailability(option, shadow).available,
    );
    if (options.length === 0) break;
    const choice = options.find((option) => option.historical_option) ?? options[0];
    shadow = chooseOption(database, shadow, card.id, choice.id);
  }
  return shadow;
}

// Regions a card is about, from the place names in its title and text.
export function cardFocusRegions(card: CardRecord, limit = 3): string[] {
  const text = `${card.title} ${card.briefing} ${card.situation}`;
  const hits: { index: number; region: string }[] = [];
  for (const [term, region] of mapData.focus_terms) {
    const index = text.indexOf(term);
    if (index >= 0) hits.push({ index, region });
  }
  hits.sort((a, b) => a.index - b.index);
  const regions: string[] = [];
  for (const hit of hits) {
    if (!regions.includes(hit.region)) regions.push(hit.region);
    if (regions.length >= limit) break;
  }
  return regions;
}

// Map changes that took effect after the first `fromStep` choices.
export function mapChangesSince(state: GameState, fromStep: number): MapChange[] {
  const map = computeMapState(state);
  return map.changes.filter((change) => change.step > fromStep && change.step > 0);
}
