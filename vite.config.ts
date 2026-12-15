import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      // Copies js/, css/, and src/assets into dist/ so classic <script src="js/...">
      // and static assets resolve cleanly on GitHub Pages, Vercel, and preview builds.
      {
        name: 'copy-static-store-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          if (!fs.existsSync(distDir)) {
            return;
          }
          for (const folder of ['js', 'css']) {
            const srcFolder = path.resolve(__dirname, folder);
            const destFolder = path.resolve(distDir, folder);
            if (fs.existsSync(srcFolder)) {
              fs.cpSync(srcFolder, destFolder, {recursive: true, force: true});
            }
          }
          // Fill in the Supabase connection from environment variables (e.g. on Netlify)
          const configFile = path.resolve(distDir, 'js/config.js');
          if (fs.existsSync(configFile)) {
            let cfg = fs.readFileSync(configFile, 'utf8');
            const anonKey = process.env.SUPABASE_ANON_KEY?.trim();
            const url = process.env.SUPABASE_URL?.trim().replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '');
            if (anonKey) {
              cfg = cfg.replace(/SUPABASE_ANON_KEY:\s*"[^"]*"/, `SUPABASE_ANON_KEY: ${JSON.stringify(anonKey)}`);
            }
            if (url) {
              cfg = cfg.replace(/SUPABASE_URL:\s*"[^"]*"/, `SUPABASE_URL: ${JSON.stringify(url)}`);
            }
            fs.writeFileSync(configFile, cfg);
          }
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    build: {
      rollupOptions: {
        input: {
          main: path.resolve(__dirname, 'index.html'),
          product: path.resolve(__dirname, 'product.html'),
          cart: path.resolve(__dirname, 'cart.html'),
          login: path.resolve(__dirname, 'login.html'),
          account: path.resolve(__dirname, 'account.html'),
          vendor: path.resolve(__dirname, 'vendor.html'),
          admin: path.resolve(__dirname, 'admin.html'),
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
