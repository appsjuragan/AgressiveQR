# AggressiveQR

Ultra-compact QR code generation with adaptive hybrid compression.

AggressiveQR is a browser-based tool that compresses arbitrary text payloads
before encoding them into QR codes. It combines dictionary substitution,
Huffman coding, bit-packing, and BCD nibble encoding to automatically select
the smallest possible binary representation for any input.

## Features

- **Adaptive multi-strategy compression** -- five encoding strategies are
  evaluated on every input; the smallest output is selected automatically.
- **254-entry substitution dictionary** -- covers URL prefixes, TLDs, email
  domains, vCard/vEvent/WiFi fields, CJK phrases, emoji, and more.
- **BCD digit packing** -- phone numbers and numeric-heavy content are encoded
  at 4 bits per digit (half the cost of ASCII).
- **Huffman entropy coding** -- optional second-pass compression for
  high-entropy payloads.
- **Compact output formats** -- Base64, Base85 (Ascii85), and hexadecimal
  representations with live character count.
- **QR image scanner** -- upload or drag-and-drop a QR code PNG to decode
  the compressed payload back to plaintext.
- **Full Unicode support** -- handles BMP characters including CJK, emoji
  (via surrogate pairs), and mixed-script content.

## Compression Strategies

| Byte | Strategy       | Description                                       |
|-----:|:---------------|:--------------------------------------------------|
| 0x00 | raw            | UTF-8 passthrough, no compression                 |
| 0x01 | dict           | Dictionary substitution only                      |
| 0x02 | dict+huffman   | Dictionary substitution followed by Huffman coding|
| 0x03 | bit-packed     | 1-bit flag + 7/16-bit character codes             |
| 0x04 | bcd            | 4-bit nibble packing for digit-heavy content      |

The compressor runs all five strategies in parallel and returns the one that
produces the fewest bytes.

## Benchmark Results

Measured against a standard test suite of 18 payloads (vCards, URLs, WiFi
configs, CJK text, emoji):

| Payload Type        | Input (UTF-8) | Compressed | Ratio  |
|:--------------------|---------------:|-----------:|-------:|
| vCard (basic)       |          189 B |      104 B |  45.0% |
| vCard (complex)     |          914 B |      625 B |  31.6% |
| YouTube URL         |           43 B |       13 B |  69.8% |
| GitHub URL          |           28 B |       11 B |  60.7% |
| WiFi config         |           49 B |       27 B |  44.9% |
| Phone number        |           14 B |        9 B |  35.7% |
| Japanese vCard      |          150 B |       66 B |  56.0% |
| Emoji sequence      |           79 B |       33 B |  58.2% |

Aggregate compression across the full suite: **~49% reduction**.

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) 18+ (or [Bun](https://bun.sh/) 1.0+)

### Install

```bash
git clone <repository-url>
cd aggressiveQR
npm install
```

### Development Server

```bash
npm run dev
```

Open `http://localhost:5173` in your browser.

### Production Build

```bash
npm run build
```

Output is written to `dist/`.

### Run Benchmarks

```bash
# Requires Bun
bun benchmark.ts
```

## Project Structure

```
aggressiveQR/
  code.ts          # Compression engine (5 strategies, compress/decompress)
  dictionary.ts    # 254-entry substitution dictionary
  main.ts          # UI logic (encoder, decoder, QR scan, format selector)
  index.html       # Application shell
  style.css        # Design system (dark mode, glassmorphism)
  benchmark.ts     # Compression benchmark suite
  test_vcard.ts    # vCard-specific regression test
  tsconfig.json    # TypeScript configuration
  package.json     # Dependencies and scripts
```

## Dictionary Layout

The dictionary uses the byte range `0x80`--`0xFD` for single-byte tokens and
the escape prefix `0xFE` followed by `0x00`--`0x7F` for two-byte extended
tokens.

- **Primary entries (126 slots):** URL schemes, TLDs, vCard fields, WiFi
  config, country codes, vCard type parameters.
- **Extended entries (128 slots):** Emoji, Japanese/Chinese/Korean phrases,
  common English phrases, hostnames, file extensions.

## API

```typescript
import { ultraCompress, ultraDecompress } from './code';

const result = ultraCompress('https://github.com/user/repo');
// result.data          - Uint8Array (compressed binary)
// result.strategy      - 'dict' | 'dict+huffman' | 'bit-packed' | 'bcd' | 'raw'
// result.ratio         - '60.7%'
// result.compressedLength - 11

const original = ultraDecompress(result.data);
// 'https://github.com/user/repo'
```

## Technology Stack

- **Runtime:** Vite + TypeScript
- **QR Generation:** [qrcode](https://www.npmjs.com/package/qrcode) (byte-mode)
- **QR Scanning:** [jsQR](https://www.npmjs.com/package/jsqr)
- **Styling:** Vanilla CSS with custom properties

## License

This project is licensed under the MIT License. See [LICENSE](LICENSE) for
details.
