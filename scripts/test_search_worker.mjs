#!/usr/bin/env node
// Regression test for search-worker.js. Uses only Node built-ins.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";

function levenshteinWithinLimit(a, b, maxDistance) {
  if (Math.abs(a.length - b.length) > maxDistance) return Infinity;
  let previous = new Array(b.length + 1).fill(Infinity);
  let current = new Array(b.length + 1).fill(Infinity);
  for (let j = 0; j <= Math.min(b.length, maxDistance); j++) previous[j] = j;
  for (let i = 1; i <= a.length; i++) {
    current.fill(Infinity);
    if (i <= maxDistance) current[0] = i;
    const start = Math.max(1, i - maxDistance);
    const end = Math.min(b.length, i + maxDistance);
    let rowMin = Infinity;
    for (let j = start; j <= end; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
      rowMin = Math.min(rowMin, current[j]);
    }
    if (rowMin > maxDistance) return Infinity;
    [previous, current] = [current, previous];
  }
  return previous[b.length] <= maxDistance ? previous[b.length] : Infinity;
}

function legacyFuzzyScore(query, target, maxDistance) {
  if (!query || !target) return Infinity;
  if (target.includes(query)) return 0;
  const qLen = query.length;
  let best = Infinity;
  const minWindow = Math.max(1, qLen - 2, qLen - maxDistance);
  const maxWindow = Math.min(target.length, qLen + 2, qLen + maxDistance);
  for (let win = minWindow; win <= maxWindow; win++) {
    for (let i = 0; i + win <= target.length; i++) {
      const distance = levenshteinWithinLimit(query, target.slice(i, i + win), maxDistance);
      if (distance < best) best = distance;
      if (best === 0) return 0;
    }
  }
  return best;
}

// Original fuzzy matcher, deliberately without the new lower-bound prefilter.
function legacyFuzzySubstringScore(query, target, maxDistance) {
  if (!query || !target) return Infinity;
  const limit = maxDistance + 1;
  let previous = new Uint8Array(target.length + 1);
  let current = new Uint8Array(target.length + 1);
  let best = limit;
  for (let i = 1; i <= query.length; i++) {
    current[0] = Math.min(i, limit);
    let rowBest = limit;
    for (let j = 1; j <= target.length; j++) {
      const cost = query[i - 1] === target[j - 1] ? 0 : 1;
      const score = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost, limit);
      current[j] = score;
      rowBest = Math.min(rowBest, score);
      if (i === query.length && score < best) {
        best = score;
        if (best === 0) return 0;
      }
    }
    if (rowBest > maxDistance) return Infinity;
    [previous, current] = [current, previous];
  }
  if (best > maxDistance) return Infinity;
  return maxDistance === 3 && best === 3
    ? legacyFuzzyScore(query, target, maxDistance)
    : best;
}

function allowedDistance(query) {
  return query.length <= 4 ? 1 : query.length <= 8 ? 2 : 3;
}

const source = await readFile(new URL("../search-worker.js", import.meta.url), "utf8");
const posted = [];
const self = { postMessage: (message) => posted.push(message) };
runInNewContext(source, { self, Uint8Array, Infinity, Math, Array, String, Error });

let seed = 0x51a7;
function randomInt(max) {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed % max;
}
function randomWord(length) {
  const alphabet = "agnimrtuvsh";
  let result = "";
  for (let i = 0; i < length; i++) result += alphabet[randomInt(alphabet.length)];
  return result;
}

const entries = Array.from({ length: 1200 }, (_, index) => ({
  ref: `10.${String(index % 191 + 1).padStart(3, "0")}.${String(index % 40 + 1).padStart(2, "0")}`,
  compactLatinRef: `${index % 10}${index % 191}${index % 40}`,
  compactLatinText: randomWord(12 + randomInt(90))
}));
entries[17].compactLatinText = "gananamagnim";
entries[301].compactLatinText = "agnimilepurohitam";
entries[990].compactLatinText = "indrammitramvarunam";

self.onmessage({ data: { type: "init", entries } });
assert.equal(posted.at(-1)?.type, "ready");
assert.equal(posted.at(-1)?.entryCount, entries.length);

const queries = ["gana", "ganaanam", "agnim", "agnimile", "indram", "soma", "vishnu", "rta"];
for (let i = 0; i < 120; i++) queries.push(randomWord(3 + randomInt(12)));

for (const [queryIndex, query] of queries.entries()) {
  const allowed = allowedDistance(query);
  const expected = [];
  for (let index = 0; index < entries.length; index++) {
    const entry = entries[index];
    const score = Math.min(
      legacyFuzzySubstringScore(query, entry.compactLatinRef, allowed),
      legacyFuzzySubstringScore(query, entry.compactLatinText, allowed)
    );
    if (score <= allowed) expected.push({ index, score, ref: entry.ref });
  }
  expected.sort((a, b) => a.score - b.score || a.ref.localeCompare(b.ref));

  self.onmessage({
    data: { type: "search", id: queryIndex + 1, query, allowed, maxResults: 200 }
  });
  const actual = posted.at(-1);
  assert.equal(actual.type, "result", `worker result for query ${query}`);
  assert.deepEqual(
    Array.from(actual.indexes),
    expected.slice(0, 200).map((candidate) => candidate.index),
    `result parity for query "${query}"`
  );
}

console.log(`Search worker regression passed: ${queries.length} queries, ${entries.length} synthetic entries.`);
