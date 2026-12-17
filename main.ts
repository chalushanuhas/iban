// Fastest Bulk IBAN Checksum Validator in Node
//
// One pass over the raw input bytes, line by line, with no string
// work at all: answers are written as bytes into a preallocated
// buffer. The checksum rotation (first four characters moved to the
// end) is folded into arithmetic instead of string surgery: the
// first four characters always expand to exactly six digits (two
// letters, two check digits), so with `body` the number formed by
// the rest of the line, the rotated number is body * 10^6 + first6,
// and 10^6 mod 97 = 27. Only the body is accumulated.
//
// The body is consumed two characters at a time through a pair
// table: PAIR[(b0 << 8) | b1] packs the pair's decimal multiplier
// (100, 1000 or 10000) and its digit value, or is -1 when either
// byte is not alphanumeric. The accumulator is reduced mod 97 only
// when it passes 8e11; before a pair step it is at most 8e11, so
// after multiplying by at most 10000 it stays below 2^53 and every
// step is exact in a double. For the largest accumulators (letter
// pairs) the reduction uses a reciprocal multiply instead of %:
// acc * (1/97) is within 0.02 of the true quotient at that size,
// so the floor is off by at most one and a single conditional
// correction makes the remainder exact.
//
// A line whose first four bytes are two letters and two digits
// (the compact and groups-of-four layouts) skips straight to the
// body scan; other lines collect their first four non-space
// characters in a general head scan. Any byte that settles a line
// early -- a non-letter in the first two characters (XX), a bad
// check digit, punctuation or a non-ASCII byte in the body, a 35th
// character -- ends the line on the spot and the rest is skipped
// with a native indexOf for the next LF, so dead lines (junk,
// over-long, odd characters) cost almost nothing. Non-ASCII bytes
// are never letters and never match the pattern, so byte-wise
// handling is exact for the UTF-8 letters the tests contain.
//
// Input/output: the grader mounts one file in /input and expects
// the answer in /output under the same id. MAKEFUN_INPUT_DIR and
// MAKEFUN_OUTPUT_DIR override those directories (local grading).
// With no input file at all, lines are read from stdin and the
// answers printed to stdout.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

// VAL[b]: digit value 0-9, letter value 10-35 (either case),
// -2 for space, -1 for everything else (punctuation, non-ASCII).
// MULT[b]: decimal places the character expands to (10 or 100).
const VAL = new Int8Array(256).fill(-1);
const MULT = new Uint8Array(256).fill(10);
for (let d = 0; d < 10; d++) VAL[48 + d] = d;
for (let c = 0; c < 26; c++) {
  VAL[65 + c] = 10 + c;
  VAL[97 + c] = 10 + c;
  MULT[65 + c] = 100;
  MULT[97 + c] = 100;
}
VAL[32] = -2;

// PAIR[(b0 << 8) | b1] = (multiplier << 12) | value for two
// alphanumeric bytes, else -1. The value is at most 3535 (ZZ).
const PAIR = new Int32Array(65536).fill(-1);
{
  const chars = [];
  for (let b = 0; b < 256; b++) if (VAL[b] >= 0) chars.push(b);
  for (const b0 of chars) {
    for (const b1 of chars) {
      PAIR[(b0 << 8) | b1] =
        (MULT[b0] * MULT[b1] << 12) | (VAL[b0] * MULT[b1] + VAL[b1]);
    }
  }
}
const INV97 = 1 / 97;

function solve(buf) {
  const n = buf.length;
  // A sentinel LF lets the body scan always peek one byte ahead.
  if (n > 0 && buf[n - 1] !== 10) buf = Buffer.concat([buf, Buffer.from([10])]);
  let out = Buffer.allocUnsafe(n + 16);
  let o = 0; // write position in out
  let i = 0; // read position in buf
  while (i < n) {
    if (o + 11 > out.length) {
      const bigger = Buffer.allocUnsafe(out.length * 2 + 16);
      out.copy(bigger, 0, 0, o);
      out = bigger;
    }
    let b = buf[i];
    if (b === 10) { // empty line
      out[o] = 88; out[o + 1] = 88; out[o + 2] = 32;
      out[o + 3] = 73; out[o + 4] = 78; out[o + 5] = 86; out[o + 6] = 65;
      out[o + 7] = 76; out[o + 8] = 73; out[o + 9] = 68; out[o + 10] = 10;
      o += 11; i++;
      continue;
    }
    // ---- head: first four non-space characters ----
    let v0, v1, v2, v3, cc0, cc1, headOk = false;
    if (b !== 32 && i + 3 < n) {
      // Compact head: two letters, two digits, no spaces.
      const b1 = buf[i + 1], b2 = buf[i + 2], b3 = buf[i + 3];
      v0 = VAL[b]; v1 = VAL[b1]; v2 = VAL[b2]; v3 = VAL[b3];
      if (v0 > 9 && v1 > 9 && v2 >= 0 && v2 < 10 && v3 >= 0 && v3 < 10) {
        cc0 = b & 95; cc1 = b1 & 95; headOk = true; i += 4;
      } else if (b1 !== 32 && b2 !== 32 && b3 !== 32) {
        // Settled by the first four bytes alone: XX when either of
        // the first two is not a letter, else CC INVALID (a check
        // digit is not a digit).
        if (v0 > 9 && v1 > 9) { cc0 = b & 95; cc1 = b1 & 95; }
        else { cc0 = 88; cc1 = 88; }
        out[o] = cc0; out[o + 1] = cc1; out[o + 2] = 32;
        out[o + 3] = 73; out[o + 4] = 78; out[o + 5] = 86; out[o + 6] = 65;
        out[o + 7] = 76; out[o + 8] = 73; out[o + 9] = 68; out[o + 10] = 10;
        o += 11;
        const e = buf.indexOf(10, i); i = e < 0 ? n : e + 1;
        continue;
      }
      // A space in the first four bytes: general head scan below.
    }
    if (!headOk) {
      let pos = 0, settled = -1; // 0 = XX, 1 = CC INVALID, +2 = ended at LF
      v0 = v1 = v2 = v3 = 0; cc0 = 88; cc1 = 88;
      while (i < n) {
        b = buf[i];
        if (b === 10) { i++; settled = (pos >= 2 ? 1 : 0) | 2; break; }
        if (b === 32) { i++; continue; }
        const v = VAL[b];
        if (pos < 2) {
          if (v <= 9) { settled = 0; break; }
          if (pos === 0) { v0 = v; cc0 = b & 95; }
          else { v1 = v; cc1 = b & 95; }
        } else {
          if (v < 0 || v > 9) { settled = 1; break; }
          if (pos === 2) v2 = v; else v3 = v;
        }
        pos++; i++;
        if (pos === 4) break;
      }
      if (settled < 0 && i >= n) settled = pos >= 2 ? 1 : 0; // EOF in head
      if (settled >= 0) {
        if ((settled & 1) === 0) { cc0 = 88; cc1 = 88; }
        out[o] = cc0; out[o + 1] = cc1; out[o + 2] = 32;
        out[o + 3] = 73; out[o + 4] = 78; out[o + 5] = 86; out[o + 6] = 65;
        out[o + 7] = 76; out[o + 8] = 73; out[o + 9] = 68; out[o + 10] = 10;
        o += 11;
        if (!(settled & 2) && i < n) {
          const e = buf.indexOf(10, i); i = e < 0 ? n : e + 1;
        }
        continue;
      }
    }
    // ---- body: pairs of alphanumeric bytes, spaces skipped ----
    let acc = 0, pos = 4, valid = -1;
    while (i < n) {
      b = buf[i];
      if (b <= 32) {
        if (b === 32) { i++; continue; }
        i++; // LF: end of line
        if (pos >= 15) {
          const first6 = ((v0 * 100 + v1) * 10 + v2) * 10 + v3;
          valid = ((acc % 97) * 27 + first6) % 97 === 1 ? 1 : 0;
        } else valid = 0;
        break;
      }
      const code = PAIR[(b << 8) | buf[i + 1]];
      if (code >= 0) {
        acc = acc * (code >> 12) + (code & 4095);
        pos += 2; i += 2;
        if (pos > 34) { valid = 0; break; }
        if (acc > 800000000000) {
          if (acc > 100000000000000) {
            let r = acc - Math.floor(acc * INV97) * 97;
            if (r >= 97) r -= 97; else if (r < 0) r += 97;
            acc = r;
          } else acc %= 97;
        }
        continue;
      }
      // Single character: the next byte is a space, LF or bad, or
      // this byte itself is bad.
      const v = VAL[b];
      if (v < 0) { valid = 0; break; }
      acc = acc * MULT[b] + v;
      pos++; i++;
      if (pos > 34) { valid = 0; break; }
      if (acc > 800000000000) acc %= 97;
    }
    if (valid < 0) { // EOF without LF
      if (pos >= 15) {
        const first6 = ((v0 * 100 + v1) * 10 + v2) * 10 + v3;
        valid = ((acc % 97) * 27 + first6) % 97 === 1 ? 1 : 0;
      } else valid = 0;
    } else if (i > 0 && buf[i - 1] !== 10 && i < n) {
      // Settled early: skip the rest of the line.
      const e = buf.indexOf(10, i); i = e < 0 ? n : e + 1;
    }
    out[o] = cc0; out[o + 1] = cc1; out[o + 2] = 32;
    if (valid) {
      out[o + 3] = 86; out[o + 4] = 65; out[o + 5] = 76;
      out[o + 6] = 73; out[o + 7] = 68; out[o + 8] = 10;
      o += 9;
    } else {
      out[o + 3] = 73; out[o + 4] = 78; out[o + 5] = 86; out[o + 6] = 65;
      out[o + 7] = 76; out[o + 8] = 73; out[o + 9] = 68; out[o + 10] = 10;
      o += 11;
    }
  }
  return out.subarray(0, o);
}

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
let name = null;
try {
  for (const f of readdirSync(inDir)) {
    if (f.endsWith('.in')) { name = f; break; }
  }
} catch { /* no input directory: stdin fallback */ }

if (name !== null) {
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
  const out = solve(readFileSync(inDir + '/' + name));
  try { mkdirSync(outDir, { recursive: true }); } catch { /* exists */ }
  writeFileSync(outDir + '/' + name.slice(0, -3) + '.out', out);
} else {
  process.stdout.write(solve(readFileSync(0)));
}
