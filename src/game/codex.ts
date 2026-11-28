import type { PlayableRoleRecord } from "../domain/types";
import type { StorageAdapter } from "./save";

// Endings reached across campaigns, kept per role so replays have a goal.
export const CODEX_KEY = "empire-in-ashes-endings-v1";

export type Codex = Record<string, string[]>;

export function endingTitlesForRole(role: PlayableRoleRecord): string[] {
  return [
    ...new Set([
      ...role.outcome_endings.map((ending) => ending.title),
      ...Object.values(role.collapse_endings).map((ending) => ending!.title),
    ]),
  ];
}

export function loadDiscoveredEndings(storage: StorageAdapter | null): Codex {
  if (!storage) return {};
  try {
    const value = storage.getItem(CODEX_KEY);
    const parsed = value ? (JSON.parse(value) as Codex) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function recordEnding(
  storage: StorageAdapter | null,
  codex: Codex,
  roleId: string,
  title: string,
): { codex: Codex; isNew: boolean } {
  const known = codex[roleId] ?? [];
  if (known.includes(title)) return { codex, isNew: false };
  const next = { ...codex, [roleId]: [...known, title] };
  try {
    storage?.setItem(CODEX_KEY, JSON.stringify(next));
  } catch {
    // The codex is a convenience; play goes on without it.
  }
  return { codex: next, isNew: true };
}
