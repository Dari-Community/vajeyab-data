// Imports Persian words that English Wiktionary marks as Dari, as draft entries.
// Source: kaikki.org wiktextract extraction (CC BY-SA 4.0 / GFDL).
// Usage: node scripts/import-wiktionary.mjs [path/to/kaikki-Persian.jsonl]
// Only creates new files; never overwrites an entry that already exists.
import { createReadStream, existsSync, writeFileSync, mkdirSync } from "node:fs";
import { createInterface } from "node:readline";
import { join } from "node:path";
import { idKey, normalize } from "./normalize.mjs";

const root = new URL("..", import.meta.url).pathname;
const URL_KAIKKI = "https://kaikki.org/dictionary/Persian/kaikki.org-dictionary-Persian.jsonl";
const input = process.argv[2] ?? join(root, ".cache/kaikki-Persian.jsonl");

if (!existsSync(input)) {
  console.error(`Missing ${input}\nDownload it first:\n  mkdir -p .cache && curl -L -o .cache/kaikki-Persian.jsonl ${URL_KAIKKI}`);
  process.exit(1);
}

const POS = {
  noun: "noun", name: "proper-noun", adj: "adjective", adv: "adverb", verb: "verb", intj: "interjection",
  prep: "preposition", postp: "postposition", pron: "pronoun", num: "numeral", conj: "conjunction",
  det: "determiner", particle: "particle", phrase: "phrase", proverb: "proverb", prefix: "affix", suffix: "affix",
};

const isDari = (s) =>
  (s.tags ?? []).includes("Dari") ||
  (s.raw_tags ?? []).includes("Dari") ||
  (s.categories ?? []).some((c) => /\bDari\b/.test(typeof c === "string" ? c : c.name ?? ""));

const groups = new Map(); // idKey -> [{word, pos, entry}]
const rl = createInterface({ input: createReadStream(input), crlfDelay: Infinity });
for await (const line of rl) {
  if (!line.trim()) continue;
  const o = JSON.parse(line);
  const senses = (o.senses ?? []).filter(isDari).filter((s) => s.glosses?.length);
  if (!senses.length || !POS[o.pos]) continue;

  const headword = normalize(o.word);
  const roman = (o.forms ?? []).find((f) => f.tags?.includes("romanization"))?.form;
  const ipa = (o.sounds ?? []).find((s) => s.ipa && (s.tags ?? []).includes("Dari"))?.ipa;
  const variants = (o.forms ?? [])
    .filter((f) => f.tags?.includes("alternative") && /[\u0600-\u06FF]/.test(f.form))
    .map((f) => normalize(f.form));

  const entry = {
    id: "",
    headword,
    ...(variants.length && { variants: [...new Set(variants)] }),
    partOfSpeech: POS[o.pos],
    ...((roman || ipa) && { pronunciation: { ...(roman && { dari: roman }), ...(ipa && { ipa }) } }),
    senses: senses.map((s) => {
      const examples = (s.examples ?? [])
        .filter((e) => e.text && /[\u0600-\u06FF]/.test(e.text) && !(e.raw_tags ?? []).some((t) => /Iran/.test(t)))
        .map((e) => ({ text: normalize(e.text), source: "enwiktionary" }));
      return { translations: { en: s.glosses }, ...(examples.length && { examples }) };
    }),
    ...(o.etymology_text && { etymology: o.etymology_text }),
    status: "draft",
    sources: [{ id: "enwiktionary", ref: `https://en.wiktionary.org/wiki/${encodeURIComponent(o.word)}#Persian`, license: "CC BY-SA 4.0" }],
    notes: "Imported from English Wiktionary (senses tagged Dari). Needs a Dari definition and review.",
  };
  const key = idKey(o.word);
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(entry);
}

mkdirSync(join(root, "entries"), { recursive: true });
let created = 0, skipped = 0;
for (const [key, entries] of groups) {
  entries.forEach((entry, i) => {
    entry.id = i === 0 ? key : `${key}-${i + 1}`;
    if (entries.length > 1) entry.homograph = i + 1;
    const file = join(root, "entries", `${entry.id}.json`);
    if (existsSync(file)) { skipped++; return; }
    writeFileSync(file, JSON.stringify(entry, null, 2) + "\n");
    created++;
  });
}
console.log(`Created ${created} draft entries, skipped ${skipped} that already exist.`);
