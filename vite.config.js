import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { build } from 'esbuild'

// Include a fingerprint of all built assets so each changed release has a new worker.
function firetrackWorker(env) {
  const template = readFileSync(new URL('./src/pwa/service-worker.js', import.meta.url), 'utf8');
  return {
    name: 'firetrack-service-worker',
    apply: 'build',
    async generateBundle(_options, bundle) {
      const hash = createHash('sha256').update(template);
      for (const name of Object.keys(bundle).sort()) {
        const item = bundle[name];
        hash.update(name).update(item.type === 'chunk' ? item.code : item.source);
      }
      hash.update(readFileSync(new URL('./public/manifest.webmanifest', import.meta.url)));
      const config = Object.fromEntries(Object.entries({apiKey:"API_KEY",authDomain:"AUTH_DOMAIN",projectId:"PROJECT_ID",storageBucket:"STORAGE_BUCKET",messagingSenderId:"MESSAGING_SENDER_ID",appId:"APP_ID"}).map(([k,v])=>[k,env["VITE_FIREBASE_"+v]||""]));
      const compiled = await build({entryPoints:[fileURLToPath(new URL('./src/pwa/push-worker.js',import.meta.url))],bundle:true,format:'iife',platform:'browser',write:false,minify:true,define:{__FT_FIREBASE_CONFIG__:JSON.stringify(config)}});
      const push=compiled.outputFiles[0].text;
      hash.update(push);
      this.emitFile({ type:'asset', fileName:'sw.js', source:template.replace('__FT_BUILD_ID__', hash.digest('hex'))+'\n'+push });
    }
  };
}

export default defineConfig(({mode})=>({
  base: '/',
  plugins: [react(), firetrackWorker({...loadEnv(mode, process.cwd(), 'VITE_'),...process.env})],
}))
