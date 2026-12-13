// Shared text normalization for Dari headwords and search keys.
const ARABIC_TO_DARI = { "ي": "ی", "ى": "ی", "ك": "ک", "ۀ": "هٔ", "ة": "ه" };
const DIACRITICS = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g; // harakat, tanwin, small marks
const TATWEEL = /\u0640/g;

/** Normalize letters to the Dari standard (ی، ک), drop tatweel, tidy spaces and ZWNJ. */
export function normalize(text) {
  return text
    .replace(/[يىكۀة]/g, (c) => ARABIC_TO_DARI[c])
    .replace(TATWEEL, "")
    .replace(/\u200C{2,}/g, "\u200C")
    .replace(/\s*\u200C\s*/g, "\u200C")
    .replace(/\s+/g, " ")
    .trim();
}

/** Key used for ids and file names: normalized, without short-vowel marks. */
export function idKey(text) {
  return normalize(text).replace(DIACRITICS, "");
}

/** Loose key for search: also ignores ZWNJ and spaces. */
export function searchKey(text) {
  return idKey(text).replace(/[\u200C ]/g, "");
}
