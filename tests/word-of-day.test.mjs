import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validateLessons, wordLesson, addPronunciation } from "../scripts/word-of-day.mjs";

test("all 190 original words have a complete learning entry", () => {
  assert.equal(validateLessons(), true);
  const words = JSON.parse(readFileSync(new URL("../data/wotd-words.json", import.meta.url))).words;
  const selected = new Set();
  for (let i = 0; i < words.length; i++) {
    const lesson = wordLesson(new Date(Date.UTC(2026, 6, 9 + i, 5)));
    selected.add(lesson.word);
    assert.ok(lesson.def && lesson.example && lesson.pos);
  }
  assert.equal(selected.size, words.length);
});

test("the actual problematic spelling-reference entry now has a meaning and an example", () => {
  const lesson = wordLesson(new Date("2026-12-30T19:15:58.794Z"));
  assert.equal(lesson.word, "brobdingnagian");
  assert.match(lesson.def, /large|gigantic/);
  assert.match(lesson.example, /Brobdingnagian/);
  assert.ok(lesson.synonyms.includes("immense"));
  assert.match(lesson.origin, /Gulliver/);
});

test("the word stays stable across the Melbourne day, including UTC midnight", () => {
  const a = wordLesson(new Date("2026-12-30T13:00:00Z"));
  const b = wordLesson(new Date("2026-12-31T12:59:59Z"));
  assert.equal(a.date, "2026-12-31");
  assert.deepEqual(a, b);
  assert.notEqual(a.word, wordLesson(new Date("2026-12-31T13:00:00Z")).word);
});

test("winter Melbourne midnight and dates before rotation work", () => {
  const a = wordLesson(new Date("2026-07-08T14:00:00Z"));
  assert.equal(a.date, "2026-07-09");
  assert.equal(a.word, "abecedarian");
  assert.ok(wordLesson(new Date("2026-07-08T13:59:59Z")).def);
});

test("dictionary outage cannot change the word, meaning or example", async () => {
  const lesson = wordLesson(new Date("2026-12-30T19:15:58.794Z"));
  assert.deepEqual(await addPronunciation(lesson, async () => { throw new Error("offline"); }), lesson);
  assert.deepEqual(await addPronunciation(lesson, async () => ({ok:false})), lesson);
});

test("pronunciation helper never adopts a bad dictionary definition", async () => {
  const lesson = wordLesson(new Date("2026-12-30T19:15:58.794Z"));
  const fake = async url => url.startsWith("https://api.dictionaryapi.dev/")
    ? {ok:true,json:async()=>[{word:lesson.word,meanings:[{definitions:[{definition:"Alternative letter-case form."}]}],phonetics:[{audio:"//audio.example/word.mp3"}]}]}
    : {ok:true,arrayBuffer:async()=>new ArrayBuffer(1024)};
  const result = await addPronunciation(lesson, fake);
  assert.equal(result.audio, "https://audio.example/word.mp3");
  assert.equal(result.def, lesson.def);
  assert.equal(result.example, lesson.example);
});

test("the actual entry page includes inline definition and example, even without expanding a disclosure", () => {
  const html = readFileSync(new URL("../edition-v34.html", import.meta.url), "utf8");
  const card = html.match(/<section class="today-word"[\s\S]*?<\/section>/)[0];
  assert.ok(card.includes('id="today-word-definition"'));
  assert.ok(card.includes('id="today-word-example"'));
  assert.ok(!card.includes("<details"));
  const shell = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
  for (const asset of ["css/edition.css", "js/edition-app.js"]) {
    const version = html.match(new RegExp(asset.replace(".", "\\.") + "\\?v=\\d+"))[0];
    assert.ok(shell.includes(version));
  }
});
