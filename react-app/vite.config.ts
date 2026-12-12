import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({plugins:[react(),{name:'alfalah-offline-shell',generateBundle(_options,bundle){const assets=Object.keys(bundle).filter(name=>/\.(js|css|png|svg|woff2)$/.test(name)).map(name=>'/'+name);this.emitFile({type:'asset',fileName:'offline-assets.json',source:JSON.stringify(assets)})}}]})
