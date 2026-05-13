import './style.css';
import QrScanner from 'qr-scanner';
import { decompress } from './decoder';

// Set worker path (copied to public/ in build/dev)
QrScanner.WORKER_PATH = '/qr-scanner-worker.min.js';

// ── DOM refs ─────────────────────────────────────────────
const btnCamera      = document.getElementById('btn-camera')      as HTMLButtonElement;
const btnUpload      = document.getElementById('btn-upload')      as HTMLButtonElement;
const cameraView     = document.getElementById('camera-view')     as HTMLElement;
const uploadView     = document.getElementById('upload-view')     as HTMLElement;
const videoEl        = document.getElementById('camera-feed')     as HTMLVideoElement;
const placeholder    = document.getElementById('camera-placeholder') as HTMLElement;
const startBtn       = document.getElementById('start-btn')       as HTMLButtonElement;
const flipBtn        = document.getElementById('flip-btn')        as HTMLButtonElement;
const dropZone       = document.getElementById('drop-zone')       as HTMLElement;
const fileInput      = document.getElementById('file-input')      as HTMLInputElement;
const dropContent    = document.getElementById('drop-content')    as HTMLElement;
const previewImg     = document.getElementById('preview-img')     as HTMLImageElement;
const clearBtn       = document.getElementById('clear-btn')       as HTMLButtonElement;
const resultSection  = document.getElementById('result-section')  as HTMLElement;
const resultText     = document.getElementById('result-text')     as HTMLElement;
const resultStrategy = document.getElementById('result-strategy') as HTMLElement;
const resultSize     = document.getElementById('result-size')     as HTMLElement;
const copyBtn        = document.getElementById('copy-btn')        as HTMLButtonElement;
const statusEl       = document.getElementById('status')          as HTMLElement;

// ── Strategy names ───────────────────────────────────────
const STRATEGY_NAMES: Record<number, string> = {
  0x00: 'raw', 0x01: 'dict', 0x02: 'dict+huffman',
  0x03: 'bit-packed', 0x04: 'bcd',
};

// ── Format decoders (mirrors parent main.ts) ─────────────

function fromBase64(str: string): Uint8Array {
  try {
    const binary = atob(str.trim());
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch { return new Uint8Array(0); }
}

function fromBase85(str: string): Uint8Array {
  try {
    const bytes: number[] = [];
    let i = 0;
    const s = str.trim();
    while (i < s.length) {
      const count = Math.min(5, s.length - i);
      let value = 0;
      for (let j = 0; j < 5; j++) {
        const c = j < count ? s.charCodeAt(i + j) - 33 : 84;
        value = value * 85 + c;
      }
      const outCount = count - 1;
      for (let j = 3; j >= 4 - outCount; j--) {
        bytes.push((value >> (j * 8)) & 0xFF);
      }
      i += count;
    }
    return new Uint8Array(bytes);
  } catch { return new Uint8Array(0); }
}

function fromHex(str: string): Uint8Array {
  try {
    const clean = str.trim().replace(/\s/g, '');
    if (!/^[0-9A-Fa-f]+$/.test(clean) || clean.length % 2 !== 0) return new Uint8Array(0);
    const pairs = clean.match(/.{1,2}/g) || [];
    return new Uint8Array(pairs.map(p => parseInt(p, 16)));
  } catch { return new Uint8Array(0); }
}

// ── Auto-decode: try all formats including raw binary ───
function isAggressiveQRBytes(b: Uint8Array): boolean {
  return b.length > 1 && b[0] <= 0x04;
}

function stringToRawBytes(str: string): Uint8Array {
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) bytes[i] = str.charCodeAt(i) & 0xFF;
  return bytes;
}

function tryDecodeAggressiveQR(qrText: string): { bytes: Uint8Array; format: string } | null {
  // Try raw binary first — QR codes generated in byte mode store data directly
  const raw = stringToRawBytes(qrText);
  if (isAggressiveQRBytes(raw)) return { bytes: raw, format: 'binary' };

  // Try Base64
  const b64 = fromBase64(qrText);
  if (isAggressiveQRBytes(b64)) return { bytes: b64, format: 'base64' };

  // Try Base85
  const b85 = fromBase85(qrText);
  if (isAggressiveQRBytes(b85)) return { bytes: b85, format: 'base85' };

  // Try Hex
  const hex = fromHex(qrText);
  if (isAggressiveQRBytes(hex)) return { bytes: hex, format: 'hex' };

  return null;
}

// ── State ────────────────────────────────────────────────
let scanner: QrScanner | null = null;
let facingMode: 'environment' | 'user' = 'environment';
let cameraActive = false;
let lastDecodedData = '\x00INIT\x00'; // sentinel — never matches real data
let lastDecodeTime = 0;
const DECODE_COOLDOWN_MS = 2500;

// ── Tabs ─────────────────────────────────────────────────
function setMode(mode: 'camera' | 'upload') {
  btnCamera.classList.toggle('active', mode === 'camera');
  btnUpload.classList.toggle('active', mode === 'upload');
  cameraView.classList.toggle('active', mode === 'camera');
  uploadView.classList.toggle('active', mode === 'upload');
  if (mode === 'camera') startCamera();
  else stopCamera();
}

btnCamera.addEventListener('click', () => setMode('camera'));
btnUpload.addEventListener('click', () => setMode('upload'));

// ── Camera ───────────────────────────────────────────────
async function startCamera() {
  if (cameraActive) return;
  setStatus('Starting camera…');

  const hasCam = await QrScanner.hasCamera().catch(() => false);
  if (!hasCam) {
    setStatus('No camera found on this device', 'error');
    return;
  }

  try {
    scanner = new QrScanner(
      videoEl,
      onScanResult,
      {
        preferredCamera: facingMode,
        highlightScanRegion: true,
        highlightCodeOutline: true,
        returnDetailedScanResult: true,
        maxScansPerSecond: 15,
      }
    );
    await scanner.start();
    cameraActive = true;
    placeholder.classList.add('hidden');
    startBtn.textContent = 'Stop Camera';
    startBtn.classList.add('stop');
    flipBtn.hidden = false;
    setStatus('Point camera at a QR code');
  } catch (err: any) {
    scanner?.destroy();
    scanner = null;
    const msg = err?.message?.toLowerCase().includes('permission')
      ? 'Camera permission denied'
      : 'Could not access camera';
    setStatus(msg, 'error');
  }
}

function stopCamera() {
  if (!cameraActive) return;
  scanner?.stop();
  scanner?.destroy();
  scanner = null;
  cameraActive = false;
  placeholder.classList.remove('hidden');
  startBtn.textContent = 'Start Camera';
  startBtn.classList.remove('stop');
  flipBtn.hidden = true;
  setStatus('Camera stopped');
}

startBtn.addEventListener('click', () => {
  if (cameraActive) stopCamera();
  else startCamera();
});

// Fix flip bug: use setCamera() to switch without destroy/restart
flipBtn.addEventListener('click', async () => {
  if (!scanner) return;
  facingMode = facingMode === 'environment' ? 'user' : 'environment';
  setStatus('Switching camera…');
  try {
    await scanner.setCamera(facingMode);
    setStatus('Point camera at a QR code');
  } catch {
    setStatus('Could not switch camera', 'error');
    facingMode = facingMode === 'environment' ? 'user' : 'environment'; // revert
  }
});

placeholder.addEventListener('click', startCamera);

// ── Scan Result Handler ──────────────────────────────────
function onScanResult(result: QrScanner.ScanResult) {
  const text = result.data;
  const now = Date.now();

  // Debounce identical consecutive results
  if (text === lastDecodedData && now - lastDecodeTime < DECODE_COOLDOWN_MS) return;

  lastDecodedData = text;
  lastDecodeTime = now;

  if (navigator.vibrate) navigator.vibrate(80);

  processQrText(text);
}

// ── Core decode logic ────────────────────────────────────
function processQrText(text: string) {
  // Try all three formats (base64, base85, hex)
  const decoded = tryDecodeAggressiveQR(text);

  if (decoded) {
    const stratName = STRATEGY_NAMES[decoded.bytes[0]] ?? `0x${decoded.bytes[0].toString(16)}`;
    try {
      const decompressed = decompress(decoded.bytes);
      showResult(decompressed, `${decoded.format}+${stratName}`, decoded.bytes.length);
      setStatus('Decoded successfully', 'success');
    } catch {
      showResult(text, `${decoded.format} (decompress failed)`, text.length);
      setStatus('Could not decompress payload', 'warning');
    }
  } else {
    // Plain text QR
    showResult(text, 'plain', text.length);
    setStatus('Standard QR code', 'success');
  }
}

function showResult(text: string, strategy: string, bytes: number) {
  resultText.textContent = text;
  resultStrategy.textContent = strategy;
  resultSize.textContent = `${bytes} B`;
  resultSection.classList.remove('hidden');
  resultSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// ── Upload ───────────────────────────────────────────────
dropZone.addEventListener('click', () => fileInput.click());

fileInput.addEventListener('change', () => {
  const file = fileInput.files?.[0];
  if (file) handleImageFile(file);
});

dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('dragover');
});

dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));

dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropZone.classList.remove('dragover');
  const file = e.dataTransfer?.files[0];
  if (file) handleImageFile(file);
});

clearBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  previewImg.hidden = true;
  previewImg.src = '';
  clearBtn.hidden = true;
  dropContent.hidden = false;
  fileInput.value = '';
  resultSection.classList.add('hidden');
  setStatus('Ready');
});

async function handleImageFile(file: File) {
  if (!file.type.startsWith('image/')) {
    setStatus('Please select an image file', 'error');
    return;
  }

  const url = URL.createObjectURL(file);
  previewImg.src = url;
  previewImg.hidden = false;
  dropContent.hidden = true;
  clearBtn.hidden = false;

  setStatus('Scanning image…');

  try {
    const result = await QrScanner.scanImage(file, { returnDetailedScanResult: true });
    processQrText(result.data);
  } catch {
    setStatus('No QR code found in this image', 'error');
    resultSection.classList.add('hidden');
  }
}

// ── Copy ─────────────────────────────────────────────────
copyBtn.addEventListener('click', () => {
  const text = resultText.textContent || '';
  if (!text) return;
  navigator.clipboard.writeText(text).then(() => {
    const orig = copyBtn.textContent;
    copyBtn.textContent = 'Copied!';
    setTimeout(() => (copyBtn.textContent = orig), 1500);
  });
});

// ── Status ───────────────────────────────────────────────
function setStatus(msg: string, type?: 'error' | 'success' | 'warning') {
  statusEl.textContent = msg;
  statusEl.className = 'status' + (type ? ` ${type}` : '');
}

// ── Init: auto-start camera ───────────────────────────────
startCamera();
