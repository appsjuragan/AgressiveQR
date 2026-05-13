// ============================================================
// ULTRA QR COMPRESSOR
// ============================================================
// Strategy byte:
//   0x00  raw          (UTF-8, no compression)
//   0x01  dict-only    (dictionary substitution)
//   0x02  dict+huffman (dict then Huffman entropy)
//   0x03  bit-packed   (1-flag + 7/16-bit codes)
//   0x04  BCD          (dict then 4-bit digit packing)
// ============================================================

import {
  DICT, REVERSE_DICT,
  SORTED_KEYS, SORTED_REVERSE_KEYS,
} from "./dictionary";

// ─── Types ─────────────────────────────────────────────────

export interface CompressionResult {
  data: Uint8Array;
  originalLength: number;
  compressedLength: number;
  ratio: string;
  strategy: string;
}

// ─── Dictionary substitution ──────────────────────────────

function dictSubstitute(text: string): string {
  let r = text;
  for (const key of SORTED_KEYS) r = r.split(key).join(DICT[key]);
  return r;
}

function dictReverse(text: string): string {
  let r = text;
  for (const code of SORTED_REVERSE_KEYS) r = r.split(code).join(REVERSE_DICT[code]);
  return r;
}

// ─── Huffman ──────────────────────────────────────────────

class HuffNode {
  constructor(
    public ch: string | null = null,
    public freq: number = 0,
    public left: HuffNode | null = null,
    public right: HuffNode | null = null,
  ) {}
}

function buildTree(freq: Map<string, number>): HuffNode {
  const nodes = Array.from(freq.entries()).map(([c, f]) => new HuffNode(c, f));
  while (nodes.length > 1) {
    nodes.sort((a, b) => a.freq - b.freq);
    const l = nodes.shift()!;
    const r = nodes.shift()!;
    nodes.push(new HuffNode(null, l.freq + r.freq, l, r));
  }
  return nodes[0];
}

function buildCodes(root: HuffNode): Map<string, string> {
  const codes = new Map<string, string>();
  (function walk(n: HuffNode, code: string) {
    if (!n) return;
    if (n.ch !== null) { codes.set(n.ch, code || "0"); return; }
    walk(n.left!, code + "0");
    walk(n.right!, code + "1");
  })(root, "");
  return codes;
}

// ─── Tree serialization (bit-packed) ──────────────────────

function serializeTree(root: HuffNode): Uint8Array {
  const bits: string[] = [];
  (function walk(n: HuffNode) {
    if (!n.left && !n.right) {
      bits.push("1");
      const code = n.ch!.charCodeAt(0);
      bits.push(code.toString(2).padStart(16, "0")); // 16-bit for full Unicode BMP
    } else {
      bits.push("0");
      walk(n.left!);
      walk(n.right!);
    }
  })(root);
  const bs = bits.join("");
  const out = new Uint8Array(Math.ceil(bs.length / 8));
  for (let i = 0; i < bs.length; i++) {
    if (bs[i] === "1") out[i >> 3] |= 1 << (7 - (i & 7));
  }
  return out;
}

function deserializeTree(treeBytes: Uint8Array): HuffNode {
  let idx = 0;
  const bit = (): number => {
    const b = (treeBytes[idx >> 3] >> (7 - (idx & 7))) & 1;
    idx++;
    return b;
  };
  const read = (): HuffNode => {
    if (bit() === 1) {
      let v = 0;
      for (let i = 0; i < 16; i++) v = (v << 1) | bit(); // 16-bit
      return new HuffNode(String.fromCharCode(v));
    }
    const l = read();
    const r = read();
    return new HuffNode(null, 0, l, r);
  };
  return read();
}

// ─── Bit ↔ byte helpers ──────────────────────────────────

function bitsToBytes(bs: string): Uint8Array {
  const out = new Uint8Array(Math.ceil(bs.length / 8));
  for (let i = 0; i < bs.length; i++) {
    if (bs[i] === "1") out[i >> 3] |= 1 << (7 - (i & 7));
  }
  return out;
}

const _enc = new TextEncoder();
const _dec = new TextDecoder();

/** UTF-8 encode (for raw strategy) */
function strToBytes(s: string): Uint8Array {
  return _enc.encode(s);
}
function bytesToStr(b: Uint8Array): string {
  return _dec.decode(b);
}

/** Variable-length char-code encode for dict-substituted text.
 *  0x00-0xFD: 1 byte (direct)
 *  0xFE: dict escape prefix (pass through as-is, next byte is ext code)
 *  >= 0x100: 3 bytes: 0xFF + big-endian 16-bit
 */
function charsToBytes(s: string): Uint8Array {
  const buf: number[] = [];
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if (code <= 0xFE) {
      buf.push(code);
    } else {
      buf.push(0xFF, (code >> 8) & 0xFF, code & 0xFF);
    }
  }
  return new Uint8Array(buf);
}
function bytesToChars(b: Uint8Array): string {
  let s = "";
  let i = 0;
  while (i < b.length) {
    if (b[i] === 0xFF && i + 2 < b.length) {
      s += String.fromCharCode((b[i + 1] << 8) | b[i + 2]);
      i += 3;
    } else {
      s += String.fromCharCode(b[i]);
      i++;
    }
  }
  return s;
}

// ─── Strategy builders ───────────────────────────────────

/** Strategy 0x00 – raw UTF-8 bytes */
function packRaw(text: string): Uint8Array {
  const body = _enc.encode(text);
  const out = new Uint8Array(1 + body.length);
  out[0] = 0x00;
  out.set(body, 1);
  return out;
}

/** Strategy 0x01 – dictionary substitution only */
function packDict(substituted: string): Uint8Array {
  const body = charsToBytes(substituted);
  const out = new Uint8Array(1 + body.length);
  out[0] = 0x01;
  out.set(body, 1);
  return out;
}

/** Strategy 0x02 – dictionary + Huffman */
function packDictHuff(substituted: string): Uint8Array {
  const freq = new Map<string, number>();
  for (const c of substituted) freq.set(c, (freq.get(c) || 0) + 1);

  // Single unique char edge case
  if (freq.size === 1) {
    return packDict(substituted); // Huffman can't help
  }

  const tree = buildTree(freq);
  const codes = buildCodes(tree);

  let bitStr = "";
  for (const c of substituted) bitStr += codes.get(c)!;

  const treeB = serializeTree(tree);
  const dataB = bitsToBytes(bitStr);

  // Header: [strategy:1][treeLen:2][bitLen:4] + tree + data
  const out = new Uint8Array(7 + treeB.length + dataB.length);
  out[0] = 0x02;
  out[1] = treeB.length >> 8;
  out[2] = treeB.length & 0xFF;
  out[3] = (bitStr.length >> 24) & 0xFF;
  out[4] = (bitStr.length >> 16) & 0xFF;
  out[5] = (bitStr.length >> 8) & 0xFF;
  out[6] = bitStr.length & 0xFF;
  out.set(treeB, 7);
  out.set(dataB, 7 + treeB.length);
  return out;
}

/** Strategy 0x03 – bit-packed (1 flag bit + 16-bit char code) */
function packBitPacked(substituted: string): Uint8Array {
  let bitStr = "";
  for (let i = 0; i < substituted.length; i++) {
    const code = substituted.charCodeAt(i);
    if (code >= 0x80) {
      // Dictionary or high-range char
      bitStr += "0" + code.toString(2).padStart(16, "0");
    } else {
      // ASCII
      bitStr += "1" + code.toString(2).padStart(7, "0");
    }
  }

  const dataB = bitsToBytes(bitStr);
  const out = new Uint8Array(5 + dataB.length);
  out[0] = 0x03;
  out[1] = (bitStr.length >> 24) & 0xFF;
  out[2] = (bitStr.length >> 16) & 0xFF;
  out[3] = (bitStr.length >> 8) & 0xFF;
  out[4] = bitStr.length & 0xFF;
  out.set(dataB, 5);
  return out;
}

/** Strategy 0x04 – BCD nibble packing.
 *  Digits: 1 nibble (4 bits) each.
 *  Dict tokens (0x80+): escape 0xA + 2 nibbles (8-bit code).
 *  Raw ASCII: escape 0xB + 2 nibbles (8-bit code).
 *  Sentinel: nibble 0xF = end of stream.
 *
 *  This halves the space for digit-heavy content like phone numbers.
 *  Simplified encoding (uses 8-bit escape for non-digits to keep decoder simple):
 *    nibble 0x0-0x9 → digit '0'+nibble
 *    nibble 0xA     → next 2 nibbles = 8-bit high-range char code (dict token)
 *    nibble 0xB     → next 2 nibbles = 8-bit raw char
 *    nibble 0xF     → end of data
 */
function packBCD(substituted: string): Uint8Array {
  const nibbles: number[] = [];

  for (let i = 0; i < substituted.length; i++) {
    const code = substituted.charCodeAt(i);
    if (code >= 0x30 && code <= 0x39) {
      // Digit: 1 nibble
      nibbles.push(code - 0x30);
    } else if (code > 0xFF) {
      // Wide char (kanji, emoji etc.): escape 0xC + 4 nibbles (16-bit)
      nibbles.push(0xC);
      nibbles.push((code >> 12) & 0xF);
      nibbles.push((code >> 8) & 0xF);
      nibbles.push((code >> 4) & 0xF);
      nibbles.push(code & 0xF);
    } else if (code >= 0x80) {
      // Dict token (0x80-0xFF): escape 0xA + 2 nibbles (8-bit code)
      nibbles.push(0xA);
      nibbles.push((code >> 4) & 0xF);
      nibbles.push(code & 0xF);
    } else {
      // Raw ASCII (0x00-0x7F): escape 0xB + 2 nibbles (8-bit value)
      nibbles.push(0xB);
      nibbles.push((code >> 4) & 0xF);
      nibbles.push(code & 0xF);
    }
  }

  nibbles.push(0xF); // sentinel

  // Pack nibbles into bytes (2 nibbles per byte)
  const byteLen = Math.ceil(nibbles.length / 2);
  const body = new Uint8Array(byteLen);
  for (let i = 0; i < nibbles.length; i++) {
    if (i % 2 === 0) body[i >> 1] = nibbles[i] << 4;
    else body[i >> 1] |= nibbles[i];
  }

  const out = new Uint8Array(1 + body.length);
  out[0] = 0x04;
  out.set(body, 1);
  return out;
}

// ─── Public API ──────────────────────────────────────────

export function ultraCompress(text: string): CompressionResult {
  if (!text) return { data: new Uint8Array(0), originalLength: 0, compressedLength: 0, ratio: "0%", strategy: "empty" };

  const substituted = dictSubstitute(text);

  // Try all strategies, pick smallest
  const raw = packRaw(text);
  const dict = packDict(substituted);
  const dictHuff = packDictHuff(substituted);
  const bitPacked = packBitPacked(substituted);
  const bcd = packBCD(substituted);

  const candidates: [Uint8Array, string][] = [
    [raw, "raw"],
    [dict, "dict"],
    [dictHuff, "dict+huffman"],
    [bitPacked, "bit-packed"],
    [bcd, "bcd"],
  ];

  candidates.sort((a, b) => a[0].length - b[0].length);
  const [best, stratName] = candidates[0];

  const origUtf8 = new TextEncoder().encode(text).length;
  const ratio = ((origUtf8 - best.length) / origUtf8 * 100).toFixed(1);

  return {
    data: best,
    originalLength: origUtf8,
    compressedLength: best.length,
    ratio: `${ratio}%`,
    strategy: stratName,
  };
}

export function ultraDecompress(compressed: Uint8Array): string {
  if (compressed.length === 0) return "";

  const strategy = compressed[0];

  if (strategy === 0x00) {
    // Raw
    return bytesToStr(compressed.slice(1));
  }

  if (strategy === 0x01) {
    // Dict only
    return dictReverse(bytesToChars(compressed.slice(1)));
  }

  if (strategy === 0x02) {
    // Dict + Huffman
    const treeLen = (compressed[1] << 8) | compressed[2];
    const bitLen =
      (compressed[3] << 24) |
      (compressed[4] << 16) |
      (compressed[5] << 8) |
      compressed[6];

    const treeB = compressed.slice(7, 7 + treeLen);
    const dataB = compressed.slice(7 + treeLen);

    const tree = deserializeTree(treeB);

    // Build reverse lookup
    const rev = new Map<string, string>();
    (function walk(n: HuffNode, code: string) {
      if (!n) return;
      if (n.ch !== null) { rev.set(code || "0", n.ch); return; }
      walk(n.left!, code + "0");
      walk(n.right!, code + "1");
    })(tree, "");

    // Decode bits
    let result = "";
    let cur = "";
    let bitsRead = 0;

    for (const byte of dataB) {
      const bits = byte.toString(2).padStart(8, "0");
      for (const b of bits) {
        if (bitsRead >= bitLen) break;
        cur += b;
        const ch = rev.get(cur);
        if (ch !== undefined) {
          result += ch;
          cur = "";
        }
        bitsRead++;
      }
      if (bitsRead >= bitLen) break;
    }

    return dictReverse(result);
  }

  if (strategy === 0x03) {
    // Bit-packed
    const bitLen =
      (compressed[1] << 24) |
      (compressed[2] << 16) |
      (compressed[3] << 8) |
      compressed[4];

    const dataB = compressed.slice(5);
    let result = "";
    let bitsRead = 0;
    let bitIdx = 0;

    const getBit = () => {
      if (bitsRead >= bitLen) return null;
      const b = (dataB[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
      bitIdx++;
      bitsRead++;
      return b;
    };

    while (bitsRead < bitLen) {
      const type = getBit();
      if (type === null) break;

      if (type === 0) {
        // High-range: 16-bit
        let val = 0;
        for (let i = 0; i < 16; i++) {
          const b = getBit();
          if (b === null) break;
          val = (val << 1) | b;
        }
        result += String.fromCharCode(val);
      } else {
        // ASCII: 7-bit
        let val = 0;
        for (let i = 0; i < 7; i++) {
          const b = getBit();
          if (b === null) break;
          val = (val << 1) | b;
        }
        result += String.fromCharCode(val);
      }
    }

    return dictReverse(result);
  }

  if (strategy === 0x04) {
    // BCD nibble-packed
    const body = compressed.slice(1);
    let result = "";
    let i = 0;
    const nibbleCount = body.length * 2;
    const getNibble = (n: number): number => {
      return n % 2 === 0 ? (body[n >> 1] >> 4) & 0xF : body[n >> 1] & 0xF;
    };

    while (i < nibbleCount) {
      const n = getNibble(i);
      if (n === 0xF) break; // sentinel

      if (n <= 0x9) {
        // Digit
        result += String.fromCharCode(0x30 + n);
        i++;
      } else if (n === 0xA) {
        // Dict token: next 2 nibbles = 8-bit code
        const hi = getNibble(i + 1);
        const lo = getNibble(i + 2);
        result += String.fromCharCode((hi << 4) | lo);
        i += 3;
      } else if (n === 0xB) {
        // Raw ASCII: next 2 nibbles = 8-bit code
        const hi = getNibble(i + 1);
        const lo = getNibble(i + 2);
        result += String.fromCharCode((hi << 4) | lo);
        i += 3;
      } else if (n === 0xC) {
        // Wide char: next 4 nibbles = 16-bit code
        const n1 = getNibble(i + 1);
        const n2 = getNibble(i + 2);
        const n3 = getNibble(i + 3);
        const n4 = getNibble(i + 4);
        result += String.fromCharCode((n1 << 12) | (n2 << 8) | (n3 << 4) | n4);
        i += 5;
      } else {
        i++; // skip unknown nibble
      }
    }

    return dictReverse(result);
  }

  throw new Error(`Unknown strategy byte: 0x${strategy.toString(16)}`);
}

// ─── Demo ────────────────────────────────────────────────

export function runDemo() {
  const tests = [
    `BEGIN:VCARD
VERSION:3.0
FN:John Doe
TEL;TYPE=CELL:+15551234567
EMAIL:john.doe@gmail.com
URL:https://github.com/johndoe
ORG:Acme Corp
NOTE:This is a super compressed vCard example!
END:VCARD`,

    `https://www.youtube.com/watch?v=dQw4w9WgXcQ`,

    `WIFI:T:WPA;S:MyNetwork;P:SuperSecret123;H:false;;`,

    `BEGIN:VEVENT
DTSTART:20260101T120000Z
DTEND:20260101T130000Z
SUMMARY:Team Meeting
LOCATION:Room 42
DESCRIPTION:Quarterly sync
END:VEVENT`,

    `https://github.com/user/repo`,

    `tel:+6281234567890`,
  ];

  console.log("=".repeat(60));
  console.log("ULTRA QR COMPRESSOR – BENCHMARK");
  console.log("=".repeat(60));

  for (const text of tests) {
    const result = ultraCompress(text);
    const decoded = ultraDecompress(result.data);
    const ok = decoded === text;

    console.log(`\n[${result.strategy}]  ${ok ? "✓" : "✗ MISMATCH"}`);
    console.log(`  Input  : ${text.length} bytes`);
    console.log(`  Output : ${result.compressedLength} bytes`);
    console.log(`  Ratio  : ${result.ratio}`);
    if (!ok) {
      console.log(`  EXPECTED: ${JSON.stringify(text)}`);
      console.log(`  GOT    : ${JSON.stringify(decoded)}`);
    }
  }

  console.log("\n" + "=".repeat(60));
}

// runDemo();