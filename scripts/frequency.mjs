// Builds a Dari word-frequency list from plain-text corpora.
// Usage: node scripts/frequency.mjs <corpus.txt> [more.txt ...]
// Each line is a sentence; a leading "id<TAB>" (Leipzig format) is ignored.
// Writes frequency/dari-frequency.tsv (all forms seen 3+ times)
// and frequency/top-5000.tsv (with an in_dictionary column), and sets frequencyRank on entries.
import { createReadStream, readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createInterface } from "node:readline";
import { join } from "node:path";
import { idKey } from "./normalize.mjs";

const root = new URL("..", import.meta.url).pathname;
const files = process.argv.slice(2);
if (!files.length) {
  console.error("Usage: node scripts/frequency.mjs <corpus.txt> [more.txt ...]");
  process.exit(1);
}

// Letters that exist in Pashto but not in Dari, and very common Pashto-only words.
const PASHTO_LETTERS = /[ټډړږښګځڅڼېۍ]/;
const PASHTO_WORDS = new Set(["د", "په", "چې", "کې", "ته", "دی", "دې", "شو", "یې", "سره", "لپاره", "وو", "دا", "نو", "هغه", "کړي", "کړ", "ولې", "پر", "څخه", "شوی", "ده"]);
const WORD = /[\u0621-\u063A\u0641-\u064A\u067E\u0686\u0698\u06A9\u06AF\u06CC\u0622\u200C]+/g;

const counts = new Map();
let kept = 0, dropped = 0, tokens = 0;

for (const file of files) {
  const rl = createInterface({ input: createReadStream(file), crlfDelay: Infinity });
  for await (let line of rl) {
    line = line.replace(/^\d+\t/, "");
    const words = (line.match(WORD) ?? []).map((w) => idKey(w).replace(/^\u200C+|\u200C+$/g, "")).filter(Boolean);
    if (!words.length) continue;
    const pashtoHits = words.filter((w) => PASHTO_WORDS.has(w)).length;
    if (PASHTO_LETTERS.test(line) || pashtoHits >= 2 || pashtoHits / words.length > 0.1) { dropped++; continue; }
    kept++;
    for (const w of words) {
      if (w.length < 1) continue;
      tokens++;
      counts.set(w, (counts.get(w) ?? 0) + 1);
    }
  }
}

const ranked = [...counts].filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fa"));
const rankOf = new Map(ranked.map(([w], i) => [w, i + 1]));

// Dictionary coverage
const dir = join(root, "entries");
const entryFiles = readdirSync(dir).filter((f) => f.endsWith(".json"));
const headwords = new Set();
let ranked_entries = 0;
for (const f of entryFiles) {
  const p = join(dir, f);
  const e = JSON.parse(readFileSync(p, "utf8"));
  const forms = [e.headword, ...(e.variants ?? [])].map(idKey);
  forms.forEach((w) => headwords.add(w));
  const rank = Math.min(...forms.map((w) => rankOf.get(w) ?? Infinity));
  const next = Number.isFinite(rank) ? rank : undefined;
  if (next !== e.frequencyRank) {
    if (next) e.frequencyRank = next; else delete e.frequencyRank;
    // keep frequencyRank before status for readability
    const { status, reviewers, sources, notes, ...rest } = e;
    const ordered = { ...rest, status, ...(reviewers && { reviewers }), sources, ...(notes && { notes }) };
    writeFileSync(p, JSON.stringify(ordered, null, 2) + "\n");
  }
  if (next) ranked_entries++;
}

mkdirSync(join(root, "frequency"), { recursive: true });
const header = "rank\tword\tcount\tper_million\n";
const pm = (n) => ((n / tokens) * 1e6).toFixed(1);
writeFileSync(join(root, "frequency/dari-frequency.tsv"), header + ranked.map(([w, n], i) => `${i + 1}\t${w}\t${n}\t${pm(n)}`).join("\n") + "\n");
const top = ranked.slice(0, 5000);
const covered = top.filter(([w]) => headwords.has(w)).length;
writeFileSync(
  join(root, "frequency/top-5000.tsv"),
  "rank\tword\tcount\tper_million\tin_dictionary\n" +
    top.map(([w, n], i) => `${i + 1}\t${w}\t${n}\t${pm(n)}\t${headwords.has(w) ? "yes" : "no"}`).join("\n") + "\n",
);

console.log(`Sentences kept ${kept}, dropped as Pashto ${dropped}. Tokens ${tokens}, distinct forms (3+) ${ranked.length}.`);
console.log(`Top 5000: ${covered} already in the dictionary. Entries with a frequency rank: ${ranked_entries}/${entryFiles.length}.`);
