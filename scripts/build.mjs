// Builds dist/: one combined JSON for apps (website, API) plus a search index.
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { searchKey } from "./normalize.mjs";

const root = new URL("..", import.meta.url).pathname;
const dir = join(root, "entries");
const entries = readdirSync(dir)
  .filter((f) => f.endsWith(".json"))
  .map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")))
  .map(({ notes, ...e }) => e) // internal notes are not published
  .sort((a, b) => a.id.localeCompare(b.id, "fa"));

const index = entries.map((e) => ({
  id: e.id,
  headword: e.headword,
  keys: [...new Set([e.headword, ...(e.variants ?? [])].map(searchKey))],
  status: e.status,
}));

mkdirSync(join(root, "dist"), { recursive: true });
const meta = { name: "Vajeyab", license: "CC BY-SA 4.0", generated: new Date().toISOString(), count: entries.length };
writeFileSync(join(root, "dist/vajeyab.json"), JSON.stringify({ ...meta, entries }));
writeFileSync(join(root, "dist/index.json"), JSON.stringify({ ...meta, index }));
console.log(`Built dist/vajeyab.json and dist/index.json with ${entries.length} entries.`);
