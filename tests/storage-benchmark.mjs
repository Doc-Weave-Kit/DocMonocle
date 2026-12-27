// Run with node --expose-gc tests/storage-benchmark.mjs. Same rows, different outer index.
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
const count = 100000,
  rows = Array.from(
    { length: count },
    (_, i) => new Map([[1, { text: String(i), style: 0 }]]),
  );
function probe(paged) {
  global.gc();
  const start = process.memoryUsage().heapUsed;
  const index = new Map();
  for (let i = 0; i < count; i++) {
    if (!paged) index.set(i, rows[i]);
    else {
      const page = i >>> 10;
      if (!index.has(page)) index.set(page, []);
      index.get(page)[i & 1023] = rows[i];
    }
  }
  global.gc();
  const bytes = process.memoryUsage().heapUsed - start;
  let hits = 0;
  const t = performance.now();
  for (let pass = 0; pass < 20; pass++)
    for (let i = 0; i < count; i++) {
      const row = paged ? index.get(i >>> 10)[i & 1023] : index.get(i);
      hits += row === rows[i];
    }
  assert.equal(hits, count * 20);
  return { paged, bytes, ms: Math.round(performance.now() - t) };
}
for (const p of [false, true, false, true]) console.log(probe(p));
