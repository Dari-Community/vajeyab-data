// Validates every file in entries/ against the schema and project rules.
// Usage: node scripts/validate.mjs
import { readFileSync, readdirSync } from "node:fs";
import { join, basename } from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import { idKey } from "./normalize.mjs";

const root = new URL("..", import.meta.url).pathname;
const schema = JSON.parse(readFileSync(join(root, "schema/entry.schema.json"), "utf8"));
const validate = new Ajv2020({ allErrors: true, strict: false }).compile(schema);

const dir = join(root, "entries");
const files = readdirSync(dir).filter((f) => f.endsWith(".json"));
const errors = [];
const ids = new Set();
const counts = { draft: 0, "in-review": 0, reviewed: 0 };

for (const file of files) {
  const name = basename(file, ".json");
  let entry;
  try {
    entry = JSON.parse(readFileSync(join(dir, file), "utf8"));
  } catch (e) {
    errors.push(`${file}: invalid JSON (${e.message})`);
    continue;
  }
  if (!validate(entry)) {
    for (const err of validate.errors) errors.push(`${file}: ${err.instancePath || "/"} ${err.message}`);
    continue;
  }
  if (entry.id !== name) errors.push(`${file}: id "${entry.id}" must match the file name`);
  const base = entry.id.replace(/-\d+$/, "");
  if (base !== idKey(entry.headword)) errors.push(`${file}: id must be the normalized headword ("${idKey(entry.headword)}")`);
  if (ids.has(entry.id)) errors.push(`${file}: duplicate id`);
  ids.add(entry.id);
  const sourceIds = new Set(entry.sources.map((s) => s.id));
  for (const sense of entry.senses)
    for (const ex of sense.examples ?? [])
      if (ex.source && ex.source !== "editor" && !sourceIds.has(ex.source))
        errors.push(`${file}: example source "${ex.source}" is not listed in sources`);
  for (const r of entry.related ?? [])
    if (!files.includes(`${r.target}.json`)) errors.push(`${file}: related target "${r.target}" has no entry`);
  counts[entry.status]++;
}

console.log(`${files.length} entries: ${counts.reviewed} reviewed, ${counts["in-review"]} in review, ${counts.draft} draft`);
if (errors.length) {
  console.error(`\n${errors.length} problem(s):\n` + errors.map((e) => "  - " + e).join("\n"));
  process.exit(1);
}
console.log("All entries valid.");
