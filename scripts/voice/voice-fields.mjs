// Shared by extract-voice.mjs and apply-voice.mjs: every player-facing string in
// the game data, addressed by a stable slash path (ids, not array positions,
// wherever records have ids).

import { readFileSync, writeFileSync } from "node:fs";

export const read = (p) => JSON.parse(readFileSync(new URL(`../../data/${p}`, import.meta.url), "utf8"));
export const write = (p, v) =>
  writeFileSync(new URL(`../../data/${p}`, import.meta.url), JSON.stringify(v, null, 2) + "\n");

// Returns [path, get, set] for each player-facing string.
export function voiceFields(db) {
  const out = [];
  const field = (path, obj, key) => {
    if (obj && typeof obj[key] === "string") out.push([path, () => obj[key], (v) => (obj[key] = v)]);
  };

  for (const card of db.cards) {
    const base = `card/${card.id}`;
    for (const k of ["title", "briefing", "situation"]) field(`${base}/${k}`, card, k);
    for (const [listKey, tag] of [["memory_variants", "mv"], ["pressure_variants", "pv"]]) {
      (card[listKey] ?? []).forEach((variant, i) => {
        for (const k of ["title", "briefing", "situation"]) field(`${base}/${tag}/${i}/${k}`, variant, k);
      });
    }
    if (card.forced_course) field(`${base}/forced`, card.forced_course, "note");
    (card.context_links ?? []).forEach((link, i) => field(`${base}/link/${i}`, link, "term"));
    for (const option of card.options) {
      const ob = `${base}/opt/${option.id}`;
      for (const k of ["label", "consequence", "unavailable_text"]) field(`${ob}/${k}`, option, k);
      (option.scheduled_effects ?? []).forEach((effect, i) => field(`${ob}/later/${i}`, effect, "note"));
      const contest = option.contest;
      if (contest) {
        field(`${ob}/contest/title`, contest, "title");
        contest.factors.forEach((factor, i) => field(`${ob}/contest/factor/${i}`, factor, "label"));
        for (const outcome of contest.outcomes) {
          for (const k of ["label", "prospect", "consequence"]) {
            field(`${ob}/contest/outcome/${outcome.id}/${k}`, outcome, k);
          }
        }
      }
    }
  }

  for (const role of db.roles) {
    const base = `role/${role.id}`;
    for (const k of ["epithet", "portrait_dek"]) field(`${base}/${k}`, role, k);
    role.portrait_beats.forEach((beat, i) => {
      field(`${base}/beat/${i}/label`, beat, "label");
      field(`${base}/beat/${i}/text`, beat, "text");
    });
    const ending = (path, e) => {
      for (const k of ["legacy", "inheritance", "comparison"]) field(`${path}/${k}`, e, k);
      (e.path_signals ?? []).forEach((_, j) => field(`${path}/signal/${j}`, e.path_signals, j));
    };
    for (const e of role.outcome_endings) ending(`${base}/ending/${e.title}`, e);
    for (const [axis, e] of Object.entries(role.collapse_endings)) ending(`${base}/collapse/${axis}`, e);
    role.outcome_path_signals.forEach((s, i) => field(`${base}/pathsignal/${i}`, s, "signal"));
  }

  for (const d of db.dossiers) {
    for (const k of ["summary", "why_it_matters"]) field(`dossier/${d.id}/${k}`, d, k);
  }
  for (const t of db.thresholds) field(`threshold/${t.role_id}/${t.id}`, t, "label");
  for (const [roleId, role] of Object.entries(db.map.roles)) {
    for (const rule of role.rules) field(`map/${roleId}/${rule.id}`, rule, "note");
  }
  return out;
}

export function loadDb() {
  return {
    cards: read("cards/cards.json"),
    roles: read("playable_roles/playable_roles.json"),
    dossiers: read("dossiers/dossiers.json"),
    thresholds: read("pressure_thresholds/pressure_thresholds.json"),
    map: read("map/map.json"),
  };
}

export function saveDb(db) {
  write("cards/cards.json", db.cards);
  write("playable_roles/playable_roles.json", db.roles);
  write("dossiers/dossiers.json", db.dossiers);
  write("pressure_thresholds/pressure_thresholds.json", db.thresholds);
  write("map/map.json", db.map);
}
