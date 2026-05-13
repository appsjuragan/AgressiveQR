import { defineConfig, type Plugin } from 'vite';

/**
 * Patch qr-scanner-worker so that when UTF-8 decoding of byte-mode QR data
 * fails (binary / compressed payloads), it falls back to Latin-1 (1:1 byte
 * mapping) instead of returning an empty string.
 */
function patchQrScannerBinary(): Plugin {
  return {
    name: 'patch-qr-scanner-binary',
    enforce: 'pre',
    transform(code, id) {
      if (!id.includes('qr-scanner')) return;
      // The worker code is inlined inside a Blob – patch the ca() function's
      // empty catch block to add a Latin-1 fallback:
      //   before: catch(e){}
      //   after:  catch(e){d=String.fromCharCode.apply(null,c)}
      const needle = 'catch(e){}return{bytes:c,text:d}}';
      if (!code.includes(needle)) return;
      return code.replace(
        needle,
        'catch(e){d=String.fromCharCode.apply(null,c)}return{bytes:c,text:d}}',
      );
    },
  };
}

export default defineConfig({
  plugins: [patchQrScannerBinary()],
  server: {
    port: 9099,
    strictPort: true,
    allowedHosts: true,
  },
  // Ensure qr-scanner WASM worker is served correctly
  optimizeDeps: {
    exclude: ['qr-scanner'],
  },
});
