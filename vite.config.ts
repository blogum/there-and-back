import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';

const BUNDLED = ['react', 'react-dom', 'scheduler', 'idb', '@fontsource/barlow', '@fontsource/barlow-condensed'];

/** The licenses of everything that ends up in the built app. They ask to be passed along. */
function licenses(): Plugin {
  return {
    name: 'licenses',
    apply: 'build',
    generateBundle() {
      const source = BUNDLED.map(
        (name) => `${name}\n${'='.repeat(name.length)}\n\n${readFileSync(`node_modules/${name}/LICENSE`, 'utf8').trim()}\n`,
      ).join('\n\n');
      this.emitFile({ type: 'asset', fileName: 'licenses.txt', source });
    },
  };
}

/** Emits sw.js with the list of built files, so the app works offline after the first visit. */
function serviceWorker(): Plugin {
  return {
    name: 'mile-marker-sw',
    apply: 'build',
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle).filter((f) => !/\.(map|woff|txt)$/.test(f) && f !== 'index.html');
      const publicFiles = ['manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];
      const template = readFileSync('src/sw.template.js', 'utf8');
      const assets = ['./', ...files, ...publicFiles];
      const hash = createHash('sha256');
      for (const item of Object.values(bundle)) {
        hash.update(item.type === 'chunk' ? item.code : item.source);
      }
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: template
          .replace('__VERSION__', hash.digest('hex').slice(0, 12))
          .replace('__ASSETS__', JSON.stringify(assets)),
      });
    },
  };
}

export default defineConfig(({ mode }) => ({
  // Relative URLs, so the build works at a domain root or in a sub-folder (GitHub Pages).
  base: './',
  // Web Bluetooth needs HTTPS. `npm run phone` serves with a self-signed certificate.
  plugins: [react(), licenses(), serviceWorker(), ...(mode === 'phone' ? [basicSsl()] : [])],
}));
