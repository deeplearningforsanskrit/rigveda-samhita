#!/usr/bin/env node
// Regression coverage for canonical and Parishishta reference parsing and ordering.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";

const source = await readFile(new URL("../app.js", import.meta.url), "utf8");

function extractFunction(name, nextName) {
  const start = source.indexOf(`function ${name}(`);
  const end = source.indexOf(`function ${nextName}(`, start);
  assert.notEqual(start, -1, `missing ${name}`);
  assert.notEqual(end, -1, `missing boundary after ${name}`);
  return source.slice(start, end);
}

const context = {};
runInNewContext(
  `${extractFunction("parseRikRef", "parseAshtakaRef")}\n${extractFunction("buildSuktaPages", "buildIndexes")}\nglobalThis.parseRikRef = parseRikRef; globalThis.buildSuktaPages = buildSuktaPages;`,
  context
);

const canonical = context.parseRikRef("01.085.01");
assert.equal(canonical.suktaId, "85");
assert.equal(canonical.pageKey, "1-85");
assert.equal(canonical.isParishishta, false);

const parishishtaFirst = context.parseRikRef("01.085-Parishisht.01");
const parishishtaSecond = context.parseRikRef("01.085-Parishisht.02");
assert.equal(parishishtaFirst.suktaId, "85-Parishisht");
assert.equal(parishishtaFirst.pageKey, "1-85-Parishisht");
assert.equal(parishishtaFirst.sukta, 85);
assert.equal(parishishtaFirst.mantra, 1);
assert.equal(parishishtaFirst.isParishishta, true);
assert.equal(parishishtaSecond.mantra, 2);

const refs = [
  "01.086.01",
  "01.085-Parishisht.02",
  "01.085.02",
  "01.085-Parishisht.01",
  "01.085.01",
];
const entries = refs.map(ref => {
  const parsed = context.parseRikRef(ref);
  return {
    ref,
    ...parsed,
    is_parishisht: parsed.isParishishta,
  };
});
const pages = context.buildSuktaPages(entries);
assert.deepEqual(
  Array.from(pages, page => page.suktaId),
  ["85", "85-Parishisht", "86"]
);
assert.deepEqual(
  Array.from(pages[1].items, item => item.mantra),
  [1, 2]
);
assert.equal(pages[1].is_parishisht, true);

console.log("Parishishta reference/order regression passed.");
