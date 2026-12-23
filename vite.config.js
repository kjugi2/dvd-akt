import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

// Include a fingerprint of all built assets so each changed release has a new worker.
function firetrackWorker() {
  const template = readFileSync(new URL('./src/pwa/service-worker.js', import.meta.url), 'utf8');
  return {
    name: 'firetrack-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const hash = createHash('sha256').update(template);
      for (const name of Object.keys(bundle).sort()) {
        const item = bundle[name];
        hash.update(name).update(item.type === 'chunk' ? item.code : item.source);
      }
      hash.update(readFileSync(new URL('./public/manifest.webmanifest', import.meta.url)));
      this.emitFile({ type:'asset', fileName:'sw.js', source:template.replace('__FT_BUILD_ID__', hash.digest('hex')) });
    }
  };
}

export default defineConfig({
  base: '/',
  plugins: [react(), firetrackWorker()],
})
