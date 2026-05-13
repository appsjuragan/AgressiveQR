// ============================================================
// STANDALONE DECOMPRESSOR (mobile-ui)
// Supports strategies: 0x00 raw, 0x01 dict, 0x02 dict+huffman,
//                      0x03 bit-packed, 0x04 BCD
// ============================================================

import { REVERSE_DICT, SORTED_REVERSE_KEYS } from './dictionary';

// -- Dictionary reverse substitution --

function dictReverse(text: string): string {
  let r = text;
  for (const code of SORTED_REVERSE_KEYS) r = r.split(code).join(REVERSE_DICT[code]);
  return r;
}

// -- Huffman tree --

class HuffNode {
  constructor(
    public ch: string | null = null,
    public freq: number = 0,
    public left: HuffNode | null = null,
    public right: HuffNode | null = null,
  ) {}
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
      for (let i = 0; i < 16; i++) v = (v << 1) | bit();
      return new HuffNode(String.fromCharCode(v));
    }
    const l = read();
    const r = read();
    return new HuffNode(null, 0, l, r);
  };
  return read();
}

// -- Byte/char helpers --

const _dec = new TextDecoder();

function bytesToStr(b: Uint8Array): string {
  return _dec.decode(b);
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

// -- Main decompressor --

export function decompress(compressed: Uint8Array): string {
  if (compressed.length === 0) return "";

  const strategy = compressed[0];

  if (strategy === 0x00) {
    return bytesToStr(compressed.slice(1));
  }

  if (strategy === 0x01) {
    return dictReverse(bytesToChars(compressed.slice(1)));
  }

  if (strategy === 0x02) {
    const treeLen = (compressed[1] << 8) | compressed[2];
    const bitLen =
      (compressed[3] << 24) |
      (compressed[4] << 16) |
      (compressed[5] << 8) |
      compressed[6];

    const treeB = compressed.slice(7, 7 + treeLen);
    const dataB = compressed.slice(7 + treeLen);
    const tree = deserializeTree(treeB);

    const rev = new Map<string, string>();
    (function walk(n: HuffNode, code: string) {
      if (!n) return;
      if (n.ch !== null) { rev.set(code || "0", n.ch); return; }
      walk(n.left!, code + "0");
      walk(n.right!, code + "1");
    })(tree, "");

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
        let val = 0;
        for (let i = 0; i < 16; i++) {
          const b = getBit();
          if (b === null) break;
          val = (val << 1) | b;
        }
        result += String.fromCharCode(val);
      } else {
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
    const body = compressed.slice(1);
    let result = "";
    let i = 0;
    const nibbleCount = body.length * 2;
    const getNibble = (n: number): number => {
      return n % 2 === 0 ? (body[n >> 1] >> 4) & 0xF : body[n >> 1] & 0xF;
    };

    while (i < nibbleCount) {
      const n = getNibble(i);
      if (n === 0xF) break;

      if (n <= 0x9) {
        result += String.fromCharCode(0x30 + n);
        i++;
      } else if (n === 0xA) {
        const hi = getNibble(i + 1);
        const lo = getNibble(i + 2);
        result += String.fromCharCode((hi << 4) | lo);
        i += 3;
      } else if (n === 0xB) {
        const hi = getNibble(i + 1);
        const lo = getNibble(i + 2);
        result += String.fromCharCode((hi << 4) | lo);
        i += 3;
      } else if (n === 0xC) {
        const n1 = getNibble(i + 1);
        const n2 = getNibble(i + 2);
        const n3 = getNibble(i + 3);
        const n4 = getNibble(i + 4);
        result += String.fromCharCode((n1 << 12) | (n2 << 8) | (n3 << 4) | n4);
        i += 5;
      } else {
        i++;
      }
    }

    return dictReverse(result);
  }

  throw new Error(`Unknown strategy: 0x${strategy.toString(16)}`);
}
