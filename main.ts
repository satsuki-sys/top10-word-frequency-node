// Top-10 word frequency: count lowercase a-z words in the input file and
// write the ten most frequent (count desc, then word asc) to the output file.
//
// Counting uses a custom open-addressing hash table over word byte ranges
// in the raw input buffer, so no per-word string is ever allocated. This
// measured faster than latin1 string slicing into a Map, regex split/match,
// and a plain object on the practice input and on synthetic shapes
// (many distinct words, few distinct words, mass ties, very long words).
import fs from 'node:fs';
import path from 'node:path';

const inputDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

function solve(buf) {
  // Parallel typed arrays per slot: word offset, length, count, hash.
  // A slot is empty iff its count is 0 (counts of occupied slots are >= 1),
  // so the zero-filled arrays need no sentinel pass.
  //
  // Presize from the file size: distinct words are at most about half the
  // byte count, and a low load factor keeps probe chains short. Capped so
  // a huge file with few distinct words does not allocate without bound;
  // the table still grows (rehashing by stored hash) if ever needed.
  let cap = 1024;
  const estimate = Math.min(262144, Math.max(1024, buf.length >> 1));
  while (cap < estimate) cap *= 2;
  let mask = cap - 1;
  let size = 0;
  let offs = new Int32Array(cap);
  let lens = new Int32Array(cap);
  let cnts = new Int32Array(cap);
  let hashes = new Int32Array(cap);
  let distinct = []; // occupied slot indices, for the final scan

  // DataView for comparing long words four bytes at a time, including at
  // unaligned offsets (measured ~5x faster than a byte loop at 3000 bytes).
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);

  const n = buf.length;
  let i = 0;
  while (i < n) {
    let c = buf[i];
    if (c < 97 || c > 122) { i++; continue; } // separator: space/tab/LF/CR
    const start = i;

    // Hash while scanning to the word end. The first 16 bytes use
    // multiply-xor (fastest on short words); the rest use shift-add
    // (faster on very long words, where the multiply latency chain
    // dominates). The switch point depends only on position within the
    // word, so equal words always hash equally.
    let h = 5381;
    const headEnd = Math.min(n, start + 16);
    while (i < headEnd) {
      c = buf[i];
      if (c < 97 || c > 122) break;
      h = Math.imul(h, 33) ^ c;
      i++;
    }
    if (i === headEnd) {
      while (i < n) {
        c = buf[i];
        if (c < 97 || c > 122) break;
        h = ((h << 5) + h) ^ c;
        i++;
      }
    }
    const len = i - start;

    // Finalizer: spread entropy into the low bits used for slot indexing,
    // so words sharing a suffix or a long prefix do not cluster.
    h ^= h >>> 16;
    h = Math.imul(h, 2246822519);
    h ^= h >>> 13;

    if ((size + 1) * 2 > cap) { // grow at load factor 0.5
      const oldCap = cap, oo = offs, ol = lens, oc = cnts, oh = hashes;
      cap *= 2; mask = cap - 1;
      offs = new Int32Array(cap); lens = new Int32Array(cap);
      cnts = new Int32Array(cap); hashes = new Int32Array(cap);
      distinct = [];
      for (let s = 0; s < oldCap; s++) {
        if (oc[s] === 0) continue;
        let idx = oh[s] & mask;
        while (cnts[idx] !== 0) idx = (idx + 1) & mask;
        offs[idx] = oo[s]; lens[idx] = ol[s]; cnts[idx] = oc[s]; hashes[idx] = oh[s];
        distinct.push(idx);
      }
    }

    let idx = h & mask;
    for (;;) {
      if (cnts[idx] === 0) {
        offs[idx] = start; lens[idx] = len; cnts[idx] = 1; hashes[idx] = h;
        distinct.push(idx); size++;
        break;
      }
      if (hashes[idx] === h && lens[idx] === len) {
        // Hash and length match: still compare the full word, so hash
        // collisions between different words can never merge their counts
        // (and a word like "constructor" is just bytes here).
        const o = offs[idx];
        let eq = true;
        if (len >= 16) {
          const quads = len >> 2;
          for (let j = 0; j < quads; j++) {
            if (view.getUint32(o + j * 4) !== view.getUint32(start + j * 4)) {
              eq = false; break;
            }
          }
          if (eq) {
            for (let j = quads * 4; j < len; j++) {
              if (buf[o + j] !== buf[start + j]) { eq = false; break; }
            }
          }
        } else {
          for (let j = 0; j < len; j++) {
            if (buf[o + j] !== buf[start + j]) { eq = false; break; }
          }
        }
        if (eq) { cnts[idx]++; break; }
      }
      idx = (idx + 1) & mask;
    }
  }

  // Keep the best 10 distinct words: count desc, then lexicographic asc
  // (byte order; a prefix word sorts before its extensions). The
  // lexicographic compare runs only for candidates at or above the
  // current 10th-place count, so mass ties cost one short compare each
  // and everything below the threshold is rejected on count alone.
  const lexCmp = (a, b) => {
    const oa = offs[a], ob = offs[b], la = lens[a], lb = lens[b];
    const m = la < lb ? la : lb;
    for (let j = 0; j < m; j++) {
      const d = buf[oa + j] - buf[ob + j];
      if (d !== 0) return d;
    }
    return la - lb;
  };
  const best = []; // [slot, count], kept sorted best-first
  for (let d = 0; d < distinct.length; d++) {
    const slot = distinct[d];
    const c = cnts[slot];
    if (best.length === 10) {
      const last = best[9];
      if (c < last[1] || (c === last[1] && lexCmp(slot, last[0]) >= 0)) continue;
    }
    let k = best.length < 10 ? best.length : 9;
    while (k > 0) {
      const p = best[k - 1];
      if (p[1] > c || (p[1] === c && lexCmp(p[0], slot) < 0)) break;
      best[k] = p;
      k--;
    }
    best[k] = [slot, c];
    if (best.length > 10) best.length = 10;
  }

  if (best.length === 0) return '';
  return best
    .map((e) => buf.toString('latin1', offs[e[0]], offs[e[0]] + lens[e[0]]) + ' ' + e[1])
    .join('\n') + '\n';
}

fs.mkdirSync(outputDir, { recursive: true });
for (const name of fs.readdirSync(inputDir).sort()) {
  const inPath = path.join(inputDir, name);
  if (!fs.statSync(inPath).isFile()) continue;
  const id = name.endsWith('.in') ? name.slice(0, -3) : name;
  const answer = solve(fs.readFileSync(inPath));
  fs.writeFileSync(path.join(outputDir, id + '.out'), answer);
}
