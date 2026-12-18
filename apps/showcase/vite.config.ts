import { defineConfig } from 'vite'
import { dependencies } from './package.json'
export default defineConfig({
 base:'./',
 cacheDir: `node_modules/.vite/mina-ui-${dependencies["@eacsu/mina-ui"]}`,
 server:{ port:5176, strictPort:true },
 preview:{ port:4176, strictPort:true },
 worker:{format:'es'},
 optimizeDeps:{ exclude:['@eacsu/mina-charts'] }
})
