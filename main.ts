import './style.css'
import QRCode from 'qrcode'
import jsQR from 'jsqr'
import { ultraCompress, ultraDecompress } from './code'

// ── Base85 (Ascii85) codec ────────────────────────────────

function encodeBase85(data: Uint8Array): string {
  let result = '';
  for (let i = 0; i < data.length; i += 4) {
    let value = 0;
    const count = Math.min(4, data.length - i);
    for (let j = 0; j < 4; j++) {
      value = value * 256 + (j < count ? data[i + j] : 0);
    }
    const chars: string[] = [];
    for (let j = 0; j < 5; j++) {
      chars.unshift(String.fromCharCode(33 + (value % 85)));
      value = Math.floor(value / 85);
    }
    result += chars.slice(0, count + 1).join('');
  }
  return result;
}

function decodeBase85(str: string): Uint8Array {
  const bytes: number[] = [];
  let i = 0;
  while (i < str.length) {
    const count = Math.min(5, str.length - i);
    let value = 0;
    for (let j = 0; j < 5; j++) {
      const c = j < count ? str.charCodeAt(i + j) - 33 : 84; // pad with 'u'
      value = value * 85 + c;
    }
    const outCount = count - 1;
    for (let j = 3; j >= 4 - outCount; j--) {
      bytes.push((value >> (j * 8)) & 0xFF);
    }
    i += count;
  }
  return new Uint8Array(bytes);
}

// ── Hex codec ────────────────────────────────────────────

function encodeHex(data: Uint8Array): string {
  return Array.from(data).map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

function decodeHex(hex: string): Uint8Array {
  const clean = hex.replace(/\s/g, '');
  const pairs = clean.match(/.{1,2}/g) || [];
  return new Uint8Array(pairs.map(p => parseInt(p, 16)));
}

// ── Base64 codec ────────────────────────────────────────

function encodeBase64(data: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < data.length; i++) binary += String.fromCharCode(data[i]);
  return btoa(binary);
}

function decodeBase64(str: string): Uint8Array {
  const binary = atob(str);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

// ── Encode/decode by format ─────────────────────────────

type Format = 'hex' | 'base64' | 'base85';

function encode(data: Uint8Array, fmt: Format): string {
  switch (fmt) {
    case 'hex': return encodeHex(data);
    case 'base64': return encodeBase64(data);
    case 'base85': return encodeBase85(data);
  }
}

function decode(str: string, fmt: Format): Uint8Array {
  switch (fmt) {
    case 'hex': return decodeHex(str);
    case 'base64': return decodeBase64(str);
    case 'base85': return decodeBase85(str);
  }
}

// ── DOM Elements ────────────────────────────────────────

const inputText = document.getElementById('input-text') as HTMLTextAreaElement;
const origSize = document.getElementById('orig-size') as HTMLElement;
const compSize = document.getElementById('comp-size') as HTMLElement;
const ratioVal = document.getElementById('ratio-val') as HTMLElement;
const strategyBadge = document.getElementById('strategy-badge') as HTMLElement;
const qrCanvas = document.getElementById('qr-canvas') as HTMLCanvasElement;
const downloadBtn = document.getElementById('download-btn') as HTMLButtonElement;
const compactOutput = document.getElementById('compact-output') as HTMLElement;
const outputLen = document.getElementById('output-len') as HTMLElement;
const copyOutputBtn = document.getElementById('copy-output-btn') as HTMLButtonElement;
const decodeInput = document.getElementById('decode-input') as HTMLInputElement;
const decodeBtn = document.getElementById('decode-btn') as HTMLButtonElement;
const decodedText = document.getElementById('decoded-text') as HTMLElement;

const qrFileInput = document.getElementById('qr-file-input') as HTMLInputElement;
const dropZone = document.getElementById('drop-zone') as HTMLElement;
const browseBtn = document.getElementById('browse-btn') as HTMLButtonElement;
const previewImage = document.getElementById('preview-image') as HTMLImageElement;
const dropZoneContent = document.querySelector('.drop-zone-content') as HTMLElement;

let currentData: Uint8Array = new Uint8Array(0);
let encFormat: Format = 'base64';
let decFormat: Format = 'base64';

// ── Tabs ────────────────────────────────────────────────

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    
    btn.classList.add('active');
    const tabId = (btn as HTMLElement).dataset.tab;
    if (tabId) document.getElementById(tabId)?.classList.add('active');
  });
});

// ── Format selector setup ───────────────────────────────

document.querySelectorAll('.format-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.format-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    encFormat = (btn as HTMLElement).dataset.format as Format;
    updateOutput();
  });
});

document.querySelectorAll('.dec-format-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.dec-format-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    decFormat = (btn as HTMLElement).dataset.format as Format;
  });
});

// ── Encoder ─────────────────────────────────────────────

function updateOutput() {
  if (currentData.length === 0) {
    compactOutput.textContent = '';
    outputLen.textContent = '0 chars';
    return;
  }
  const str = encode(currentData, encFormat);
  compactOutput.textContent = str;
  outputLen.textContent = `${str.length} chars`;
}

async function updateEncoder() {
  const text = inputText.value;
  if (!text) { clearEncoder(); return; }

  try {
    const result = ultraCompress(text);
    currentData = result.data;

    const origBytes = new TextEncoder().encode(text).length;
    origSize.textContent = `${origBytes} B`;
    compSize.textContent = `${result.compressedLength} B`;
    ratioVal.textContent = result.ratio;
    strategyBadge.textContent = result.strategy;

    updateOutput();

    await QRCode.toCanvas(qrCanvas, [
      { data: result.data, mode: 'byte' as const }
    ], {
      width: 256, margin: 2,
      color: { dark: '#000000', light: '#ffffff' },
      errorCorrectionLevel: 'M'
    });
  } catch (err) {
    console.error('Compression error:', err);
  }
}

function clearEncoder() {
  origSize.textContent = '0 B';
  compSize.textContent = '0 B';
  ratioVal.textContent = '0%';
  strategyBadge.textContent = 'Adaptive';
  compactOutput.textContent = '';
  outputLen.textContent = '0 chars';
  currentData = new Uint8Array(0);
  const ctx = qrCanvas.getContext('2d');
  if (ctx) ctx.clearRect(0, 0, qrCanvas.width, qrCanvas.height);
}

// ── Decoder ─────────────────────────────────────────────

function handleDecode() {
  const str = decodeInput.value.trim();
  if (!str) return;

  try {
    const data = decode(str, decFormat);
    performDecompression(data);
  } catch (err) {
    showError('Error: Invalid input or corrupted data.');
  }
}

function performDecompression(data: Uint8Array) {
  try {
    const result = ultraDecompress(data);
    decodedText.textContent = result;
    decodedText.classList.remove('placeholder');
  } catch (err) {
    showError('Error: Corrupted compressed data.');
  }
}

function showError(msg: string) {
  decodedText.textContent = msg;
  decodedText.classList.add('placeholder');
}

// ── Image Scanning ──────────────────────────────────────

function handleImageUpload(file: File) {
  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      // Draw to temporary canvas to get ImageData
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d')!;
      canvas.width = img.width;
      canvas.height = img.height;
      ctx.drawImage(img, 0, 0);
      
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imageData.data, imageData.width, imageData.height);
      
      if (code) {
        // jsQR returns data as string. For binary QR, we need to access the raw bytes.
        // jsQR has 'binaryData' property which is a number array of bytes.
        const bytes = new Uint8Array(code.binaryData);
        performDecompression(bytes);
        
        // Show preview
        previewImage.src = img.src;
        previewImage.hidden = false;
        dropZoneContent.hidden = true;
        dropZone.classList.add('has-image');
      } else {
        showError('Error: No QR code found in image.');
      }
    };
    img.src = e.target?.result as string;
  };
  reader.readAsDataURL(file);
}

// ── Events ──────────────────────────────────────────────

inputText.addEventListener('input', updateEncoder);

downloadBtn.addEventListener('click', () => {
  const link = document.createElement('a');
  link.download = 'aggressive-qr.png';
  link.href = qrCanvas.toDataURL();
  link.click();
});

copyOutputBtn.addEventListener('click', () => {
  const text = compactOutput.textContent || '';
  if (text) {
    navigator.clipboard.writeText(text);
    copyOutputBtn.textContent = '✅';
    setTimeout(() => copyOutputBtn.textContent = '📋', 1500);
  }
});

decodeBtn.addEventListener('click', handleDecode);

// Drop Zone Events
browseBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  qrFileInput.click();
});

dropZone.addEventListener('click', () => qrFileInput.click());

qrFileInput.addEventListener('change', (e) => {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (file) handleImageUpload(file);
});

dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('dragover');
});

dropZone.addEventListener('dragleave', () => {
  dropZone.classList.remove('dragover');
});

dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropZone.classList.remove('dragover');
  const file = e.dataTransfer?.files[0];
  if (file) handleImageUpload(file);
});

clearEncoder();
