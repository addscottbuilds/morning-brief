// One authored learning entry for every word in the existing rotation.
// No external dictionary definition can replace the teaching content.
import { readFileSync } from "node:fs";
const bank = JSON.parse(readFileSync(new URL("../data/wotd-words.json", import.meta.url))).words;
const lessons = JSON.parse(readFileSync(new URL("../data/wotd-lessons.json", import.meta.url)));
const EPOCH = Date.parse("2026-07-09");
const DAY = 86400000;
const text = x => typeof x === "string" && x.trim();

export function validateLessons(words = bank, entries = lessons) {
  if (!Array.isArray(words) || !words.length || new Set(words).size !== words.length) throw new Error("Invalid word rotation");
  if (Object.keys(entries).length !== words.length) throw new Error("Word lesson bank must match rotation");
  for (const word of words) {
    const lesson = entries[word];
    if (!lesson || !text(lesson.pos) || !text(lesson.def) || !text(lesson.example) ||
        !Array.isArray(lesson.synonyms) || !lesson.synonyms.every(text) ||
        /^(?:alternative (?:letter.case|spelling|form)|plural of|inflection of|obsolete form of)/i.test(lesson.def) ||
        !lesson.example.toLowerCase().includes(word.toLowerCase().replace(/e$/, "")))
      throw new Error("Incomplete word lesson: " + word);
  }
  return true;
}

export function wordLesson(now = new Date()) {
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Melbourne", year:"numeric",month:"2-digit",day:"2-digit" }).format(now);
  const day = Math.round((Date.parse(date) - EPOCH) / DAY);
  if (!Number.isFinite(day)) throw new Error("Invalid Melbourne date");
  const i = ((day % bank.length) + bank.length) % bank.length;
  const word = bank[i < 190 ? (i * 37) % 190 : i];
  const entry = lessons[word];
  if (!entry?.def || !entry?.example) throw new Error("Missing word lesson: " + word);
  return { word, date, ...entry, phonetic: entry.phonetic || "", audio: null };
}

// Optional pronunciation metadata only. The UI can speak using the device
// voice without a network recording. Timeouts or corrupt dictionary responses
// cannot change the word, meaning or example, or delay the rest of the build.
export async function addPronunciation(lesson, fetcher = fetch) {
  const signal = AbortSignal.timeout(6500);
  try {
    const response = await fetcher("https://api.dictionaryapi.dev/api/v2/entries/en/" + encodeURIComponent(lesson.word), { signal });
    if (!response.ok) return lesson;
    const raw = await response.json();
    const entries = Array.isArray(raw) ? raw.filter(e => e?.word?.toLowerCase() === lesson.word.toLowerCase()) : [];
    const phonetics = entries.flatMap(e => Array.isArray(e.phonetics) ? e.phonetics : []);
    const phonetic = lesson.phonetic || entries.find(e => text(e.phonetic))?.phonetic || phonetics.find(p => text(p?.text))?.text || "";
    for (const p of phonetics.slice(0, 3)) {
      const url = typeof p?.audio === "string" ? p.audio.replace(/^\/\//, "https://") : "";
      if (!url.startsWith("https://")) continue;
      try {
        const audio = await fetcher(url, { signal });
        if (audio.ok && (await audio.arrayBuffer()).byteLength > 500) return {...lesson, phonetic, audio:url};
      } catch { /* the device voice is still available */ }
    }
    return {...lesson, phonetic};
  } catch {
    return lesson;
  }
}
