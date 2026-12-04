// Search worker: fuzzy fallback only. Exact and compact matching remain
// in app.js so existing result tiers and ranking are preserved.
let indexedEntries = [];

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

function fuzzyScore(queryCompact, targetCompact, maxDistance) {
  if (!queryCompact || !targetCompact) return Infinity;
  if (targetCompact.includes(queryCompact)) return 0;
  const qLen = queryCompact.length;
  let best = Infinity;
  const minWindow = Math.max(1, qLen - 2, qLen - maxDistance);
  const maxWindow = Math.min(targetCompact.length, qLen + 2, qLen + maxDistance);
  for (let win = minWindow; win <= maxWindow; win++) {
    for (let i = 0; i + win <= targetCompact.length; i++) {
      const dist = levenshteinWithinLimit(queryCompact, targetCompact.slice(i, i + win), maxDistance);
      if (dist < best) best = dist;
      if (best === 0) return 0;
    }
  }
  return best;
}

function fuzzySubstringScore(queryCompact, targetCompact, maxDistance) {
  if (!queryCompact || !targetCompact) return Infinity;
  if (targetCompact.length < queryCompact.length - maxDistance) return Infinity;

  const limit = maxDistance + 1;
  let previous = new Uint8Array(targetCompact.length + 1);
  let current = new Uint8Array(targetCompact.length + 1);
  let best = limit;

  for (let i = 1; i <= queryCompact.length; i++) {
    current[0] = Math.min(i, limit);
    let rowBest = limit;
    for (let j = 1; j <= targetCompact.length; j++) {
      const cost = queryCompact[i - 1] === targetCompact[j - 1] ? 0 : 1;
      const score = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost, limit);
      current[j] = score;
      rowBest = Math.min(rowBest, score);
      if (i === queryCompact.length && score < best) {
        best = score;
        if (best === 0) return 0;
      }
    }
    if (rowBest > maxDistance) return Infinity;
    [previous, current] = [current, previous];
  }

  if (best > maxDistance) return Infinity;
  return maxDistance === 3 && best === 3
    ? fuzzyScore(queryCompact, targetCompact, maxDistance)
    : best;
}

self.onmessage = (event) => {
  const message = event.data || {};
  if (message.type === "init") {
    indexedEntries = Array.isArray(message.entries) ? message.entries : [];
    self.postMessage({ type: "ready", entryCount: indexedEntries.length });
    return;
  }
  if (message.type !== "search") return;

  try {
    const { id, query, allowed, maxResults } = message;
    const candidates = [];
    for (let index = 0; index < indexedEntries.length; index++) {
      const item = indexedEntries[index];
      const refScore = fuzzySubstringScore(query, item.compactLatinRef, allowed);
      const textScore = fuzzySubstringScore(query, item.compactLatinText, allowed);
      const score = Math.min(refScore, textScore);
      if (score <= allowed) candidates.push({ index, score, ref: item.ref });
    }
    candidates.sort((a, b) => {
      if (a.score !== b.score) return a.score - b.score;
      return a.ref.localeCompare(b.ref);
    });
    self.postMessage({
      type: "result",
      id,
      indexes: candidates.slice(0, maxResults).map((candidate) => candidate.index)
    });
  } catch (error) {
    self.postMessage({ type: "error", id: message.id, error: String(error?.message || error) });
  }
};
