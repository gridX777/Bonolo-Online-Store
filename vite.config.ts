import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

// js/config.js ships with placeholder Supabase values. At build/dev time they are
// replaced with the project's Supabase env vars (public URL + anon key only).
function buildStoreConfig(env: Record<string, string>): string {
  const source = fs.readFileSync(path.resolve(__dirname, 'js/config.js'), 'utf8');
  const url = env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey =
    env.SUPABASE_ANON_KEY ||
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !anonKey) {
    console.warn('[store-config] Supabase env vars not found; js/config.js left unchanged.');
    return source;
  }
  return source
    .replace(/SUPABASE_URL:\s*"[^"]*"/, () => `SUPABASE_URL: ${JSON.stringify(url)}`)
    .replace(/SUPABASE_ANON_KEY:\s*"[^"]*"/, () => `SUPABASE_ANON_KEY: ${JSON.stringify(anonKey)}`);
}

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, __dirname, '');
  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      // Copies js/, css/, and src/assets into dist/ so classic <script src="js/...">
      // and static assets resolve cleanly on GitHub Pages, Vercel, and preview builds.
      {
        name: 'inject-store-config',
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            if (req.url?.split('?')[0] !== '/js/config.js') {
              return next();
            }
            res.setHeader('Content-Type', 'application/javascript');
            res.end(buildStoreConfig(env));
          });
        },
      },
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
          fs.writeFileSync(path.resolve(distDir, 'js/config.js'), buildStoreConfig(env));
          // Inject the public Supabase URL + anon key from Vercel env vars so the
          // deployed site connects without committing them to js/config.js.
          const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
          const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
          const distConfig = path.resolve(distDir, 'js/config.js');
          if (supabaseUrl && supabaseAnonKey && fs.existsSync(distConfig)) {
            const source = fs.readFileSync(distConfig, 'utf8')
              .replace(/SUPABASE_URL:\s*"[^"]*"/, `SUPABASE_URL: ${JSON.stringify(supabaseUrl)}`)
              .replace(/SUPABASE_ANON_KEY:\s*"[^"]*"/, `SUPABASE_ANON_KEY: ${JSON.stringify(supabaseAnonKey)}`);
            fs.writeFileSync(distConfig, source);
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
