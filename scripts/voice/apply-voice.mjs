// USAGE: node scripts/voice/apply-voice.mjs [override.json]   (default chronicle-pass.json)
//
// Applies a prose pass to every player-facing string in the game data: cards,
// options, contests, endings, character portraits, dossiers, threshold alarms and
// map notes. The override file maps a field path (see voice-fields.mjs) to its new
// text. Strings are absolute targets, so re-running is a no-op.
//
// Run it LAST, after any script that writes card or role prose (the apply-cards /
// character scripts and alt-history-branches.mjs), or their older wording returns.
//
// The house voice ("light period chronicle"): plain words, short sentences, past
// tense for what history records ("Ferdinand signed at Munich in October 1619"),
// present tense for the situation in front of the player. No dashes as
// punctuation, no "not X but Y" turns, no one-line morals, no abstractions doing
// the work of people, places, money and soldiers.

import { voiceFields, loadDb, saveDb } from "./voice-fields.mjs";
import { readFileSync } from "node:fs";

const file = process.argv[2] ?? new URL("./chronicle-pass.json", import.meta.url);
const pass = JSON.parse(readFileSync(file, "utf8"));
const db = loadDb();
const fields = new Map(voiceFields(db).map(([path, get, set]) => [path, { get, set }]));

const unknown = Object.keys(pass).filter((path) => !fields.has(path));
if (unknown.length) {
  console.error(`Unknown field paths (data changed?):\n  ${unknown.join("\n  ")}`);
  process.exit(1);
}

let changed = 0;
for (const [path, text] of Object.entries(pass)) {
  const field = fields.get(path);
  if (field.get() !== text) {
    field.set(text);
    changed++;
  }
}
saveDb(db);
console.log(`voice pass: ${changed} of ${Object.keys(pass).length} strings changed`);
