// ============================================================
// BENCHMARK: code.ts (dict+huffman) vs code2 (bitpacked tokens)
// ============================================================
// Compares byte-level output sizes across test inputs.
// Both algorithms output Uint8Array; code2 outputs hex string
// so we compare at the byte level (hex.length / 2).
// ============================================================

import {
  ultraCompress as compressV1,
  ultraDecompress as decompressV1,
} from "./code";

// ── code2 algorithm (extracted & fixed) ────────────────────

type DictEntry = { token: number; bits: number; text: string };

const TABLE: DictEntry[] = [
  // Protocols (3-bit)
  { token: 0b000, bits: 3, text: "https://" },
  { token: 0b001, bits: 3, text: "http://" },
  { token: 0b010, bits: 3, text: "mailto:" },
  { token: 0b011, bits: 3, text: "tel:" },
  // Domains (4-bit)
  { token: 0b1000, bits: 4, text: ".com" },
  { token: 0b1001, bits: 4, text: ".org" },
  { token: 0b1010, bits: 4, text: ".net" },
  { token: 0b1011, bits: 4, text: ".io" },
  // Hostnames (6-bit)
  { token: 0b110000, bits: 6, text: "google" },
  { token: 0b110001, bits: 6, text: "youtube" },
  { token: 0b110010, bits: 6, text: "facebook" },
  { token: 0b110011, bits: 6, text: "instagram" },
  { token: 0b110100, bits: 6, text: "twitter" },
  { token: 0b110101, bits: 6, text: "github" },
  { token: 0b110110, bits: 6, text: "openai" },
  { token: 0b110111, bits: 6, text: "chatgpt" },
  // QR/vCard (7-bit)
  { token: 0b1110000, bits: 7, text: "BEGIN:VCARD" },
  { token: 0b1110001, bits: 7, text: "END:VCARD" },
  { token: 0b1110010, bits: 7, text: "FN:" },
  { token: 0b1110011, bits: 7, text: "TEL:" },
  { token: 0b1110100, bits: 7, text: "EMAIL:" },
  { token: 0b1110101, bits: 7, text: "URL:" },
  { token: 0b1110110, bits: 7, text: "WIFI:" },
  { token: 0b1110111, bits: 7, text: "T:WPA;" },
  { token: 0b1111000, bits: 7, text: "S:" },
  { token: 0b1111001, bits: 7, text: "P:" },
];

const SORTED2 = [...TABLE].sort((a, b) => b.text.length - a.text.length);

function toBits(v: number, b: number): string {
  return v.toString(2).padStart(b, "0");
}

function encodeASCII(ch: string): string {
  return "11111111" + toBits(ch.charCodeAt(0), 8);
}

function bitsToHex(bits: string): string {
  const padded = bits.padEnd(Math.ceil(bits.length / 4) * 4, "0");
  let hex = "";
  for (let i = 0; i < padded.length; i += 4) {
    hex += parseInt(padded.slice(i, i + 4), 2).toString(16).toUpperCase();
  }
  return hex;
}

// ── code2 strategies ──────────────────────────────────────

function c2_encode(input: string): string {
  let bits = "";
  let i = 0;
  while (i < input.length) {
    let matched = false;
    for (const e of SORTED2) {
      if (input.startsWith(e.text, i)) {
        bits += toBits(e.token, e.bits);
        i += e.text.length;
        matched = true;
        break;
      }
    }
    if (!matched) {
      bits += encodeASCII(input[i]);
      i++;
    }
  }
  return bitsToHex(bits);
}

const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

function encodeBase62(text: string): string {
  let bits = "101";
  for (const ch of text) {
    const idx = BASE62.indexOf(ch);
    if (idx >= 0) bits += toBits(idx, 6);
    else bits += encodeASCII(ch);
  }
  return bits;
}

function encodeNumeric(text: string): string {
  let bits = "100";
  for (let i = 0; i < text.length; i += 3) {
    bits += toBits(parseInt(text.slice(i, i + 3), 10), 10);
  }
  return bits;
}

const PAIRS: Record<string, number> = {
  th: 0, he: 1, in: 2, er: 3, an: 4, re: 5, on: 6, at: 7,
  en: 8, nd: 9, ti: 10, es: 11, or: 12, te: 13, of: 14, ed: 15,
};

function encodePairs(text: string): string {
  let bits = "110";
  let i = 0;
  while (i < text.length) {
    const pair = text.slice(i, i + 2).toLowerCase();
    if (PAIRS[pair] !== undefined) {
      bits += toBits(PAIRS[pair], 4);
      i += 2;
    } else {
      bits += encodeASCII(text[i]);
      i++;
    }
  }
  return bits;
}

function smartEncodeV2(input: string): string {
  const rawHex = Array.from(input)
    .map(c => c.charCodeAt(0).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();

  const candidates = [
    rawHex,
    c2_encode(input),
    bitsToHex(encodePairs(input)),
  ];

  if (/^[0-9]+$/.test(input)) candidates.push(bitsToHex(encodeNumeric(input)));
  if (/^[A-Za-z0-9\-._~:/?#\[\]@!$&'()*+,;=%]+$/.test(input))
    candidates.push(bitsToHex(encodeBase62(input)));

  candidates.sort((a, b) => a.length - b.length);
  return candidates[0];
}

// code2 output is hex string → byte size = hex.length / 2
function c2ByteSize(hex: string): number {
  return Math.ceil(hex.length / 2);
}

// ── Test inputs ───────────────────────────────────────────

const TESTS: [string, string][] = [
  ["vCard", `BEGIN:VCARD\nVERSION:3.0\nFN:John Doe\nTEL;TYPE=CELL:+15551234567\nEMAIL:john.doe@gmail.com\nURL:https://github.com/johndoe\nORG:Acme Corp\nNOTE:This is a super compressed vCard example!\nEND:VCARD`],
  ["YouTube URL", "https://www.youtube.com/watch?v=dQw4w9WgXcQ"],
  ["WiFi", "WIFI:T:WPA;S:MyNetwork;P:SuperSecret123;H:false;;"],
  ["vEvent", `BEGIN:VEVENT\nDTSTART:20260101T120000Z\nDTEND:20260101T130000Z\nSUMMARY:Team Meeting\nLOCATION:Room 42\nDESCRIPTION:Quarterly sync\nEND:VEVENT`],
  ["GitHub URL", "https://github.com/user/repo"],
  ["Tel link", "tel:+6281234567890"],
  ["Google URL", "https://google.com"],
  ["Short vCard", "BEGIN:VCARD\nFN:JOHN\nTEL:+123456\nEND:VCARD"],
  ["Email", "mailto:hello@gmail.com"],
  ["Plain text", "Hello, this is a test of the compression algorithm!"],
  ["Long URL", "https://www.instagram.com/p/ABC123?utm_source=share&utm_medium=social"],
  ["Phone number", "+6281234567890"],

  // ── NEW: Emoji / CJK / UTF tests ──
  ["Emoji URL", "https://example.com 🔥🚀✨ Follow us!"],
  ["JP vCard", `BEGIN:VCARD\nVERSION:3.0\nFN:山田太郎\nORG:株式会社テスト\nTEL;TYPE=CELL:+819012345678\nEMAIL:yamada@gmail.com\nURL:https://example.com\nEND:VCARD`],
  ["CN text", "联系我们：电话 +86-10-12345678 邮箱 info@mail.com 地址：科技有限公司"],
  ["KR text", "주식회사 테스트 전화번호 +82-10-1234-5678 이메일 test@gmail.com 홈페이지 https://example.com"],
  ["Emoji blast", "🎉🎊✨🔥💯😍🙏👍❤️🚀 Thank you! Visit our website 🌐📧"],
  ["Mixed JP", "東京都渋谷区 📍 営業時間 10:00-18:00 定休日：日曜 お問い合わせ 📞"],
];

// UTF-8 byte length (what actually goes into the QR code)
function utf8Len(s: string): number {
  return Buffer.byteLength(s, "utf8");
}

// ── Run benchmark ─────────────────────────────────────────

console.log("=".repeat(85));
console.log("BENCHMARK:  code.ts (V1: dict+huffman)  vs  code2 (V2: bitpacked tokens)");
console.log("=".repeat(85));

const pad = (s: string, n: number) => s.padEnd(n);
const rpad = (s: string, n: number) => s.padStart(n);

console.log(
  pad("Test", 16) +
  rpad("UTF8", 10) +
  rpad("V1 bytes", 10) +
  rpad("V1 %", 8) +
  rpad("V2 bytes", 10) +
  rpad("V2 %", 8) +
  "  Winner"
);
console.log("-".repeat(85));

let v1Total = 0;
let v2Total = 0;
let origTotal = 0;

for (const [name, text] of TESTS) {
  const origBytes = utf8Len(text);

  // V1 (code.ts)
  const v1 = compressV1(text);
  const v1Bytes = v1.compressedLength;
  const v1ok = decompressV1(v1.data) === text;

  // V2 (code2 algorithm)
  const v2hex = smartEncodeV2(text);
  const v2Bytes = c2ByteSize(v2hex);

  const v1pct = ((origBytes - v1Bytes) / origBytes * 100).toFixed(1);
  const v2pct = ((origBytes - v2Bytes) / origBytes * 100).toFixed(1);

  const winner = v1Bytes < v2Bytes ? "V1 ✓" : v2Bytes < v1Bytes ? "V2 ✓" : "TIE";

  console.log(
    pad(name, 16) +
    rpad(String(origBytes), 10) +
    rpad(`${v1Bytes}${v1ok ? "" : "!"}`, 10) +
    rpad(`${v1pct}%`, 8) +
    rpad(String(v2Bytes), 10) +
    rpad(`${v2pct}%`, 8) +
    `  ${winner}`
  );

  v1Total += v1Bytes;
  v2Total += v2Bytes;
  origTotal += origBytes;
}

console.log("-".repeat(85));
console.log(
  pad("TOTAL", 16) +
  rpad(String(origTotal), 10) +
  rpad(String(v1Total), 10) +
  rpad(`${((origTotal - v1Total) / origTotal * 100).toFixed(1)}%`, 8) +
  rpad(String(v2Total), 10) +
  rpad(`${((origTotal - v2Total) / origTotal * 100).toFixed(1)}%`, 8)
);
console.log("=".repeat(85));
