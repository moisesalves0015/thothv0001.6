import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig, loadEnv, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Fix: __dirname is not available in ESM modules. We derive it using fileURLToPath.
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const ALLOWED_PROXY_HOSTS = new Set([
  'firebasestorage.googleapis.com',
  'storage.googleapis.com',
]);

function isAllowedPdfProxyUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (!ALLOWED_PROXY_HOSTS.has(parsed.hostname.toLowerCase())) return false;
    return parsed.href.toLowerCase().includes('thothv0001-4');
  } catch {
    return false;
  }
}

/**
 * Middleware local para `/api/pdf-proxy` no `vite dev` e `vite preview`
 * (em produção na Vercel, `api/pdf-proxy.ts` assume a mesma rota).
 * Elimina bloqueio CORS do Firebase Storage para pdfjs-dist e pdf-lib.
 */
function thothPdfProxyPlugin(): Plugin {
  const middleware = async (req: any, res: any, next: () => void) => {
    const reqUrl = String(req.url || '');
    if (!reqUrl.startsWith('/api/pdf-proxy')) {
      next();
      return;
    }

    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }

    try {
      const parsed = new URL(reqUrl, 'http://localhost');
      const targetUrl = parsed.searchParams.get('url') || '';
      if (!targetUrl || !isAllowedPdfProxyUrl(targetUrl)) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'URL não autorizada.' }));
        return;
      }

      const upstream = await fetch(targetUrl, {
        method: 'GET',
        headers: { Accept: 'application/pdf,application/octet-stream,*/*' },
      });

      if (!upstream.ok) {
        res.statusCode = upstream.status;
        res.end('Upstream error');
        return;
      }

      const arr = await upstream.arrayBuffer();
      const buf = Buffer.from(arr);
      res.statusCode = 200;
      res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/pdf');
      res.setHeader('Content-Length', String(buf.length));
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.end(buf);
    } catch {
      res.statusCode = 502;
      res.end('Proxy error');
    }
  };

  return {
    name: 'thoth-pdf-proxy',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  return {
    server: {
      port: 3000,
      host: '0.0.0.0',
    },
    plugins: [
      thothPdfProxyPlugin(),
      react(),
      VitePWA({
        strategies: 'injectManifest',
        srcDir: '.',
        filename: 'sw.ts',
        registerType: 'autoUpdate',
        includeAssets: ['favicon.png', 'apple-touch-icon.png'],
        manifest: {
          name: 'Thoth - Rede Social Educacional',
          short_name: 'Thoth',
          description: 'Conecte-se, aprenda e compartilhe conhecimento.',
          theme_color: '#006c55',
          background_color: '#f1f5f9',
          display: 'standalone',
          orientation: 'portrait',
          scope: '/',
          start_url: '/',
          categories: ['education', 'social', 'productivity'],
          icons: [
            {
              src: 'pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png'
            },
            {
              src: 'pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png'
            },
            {
              src: 'pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any'
            },
            {
              src: 'pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable'
            }
          ]
        },
        injectManifest: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        },
      })
    ],
    resolve: {
      alias: {
        // Fix: Use the derived __dirname to correctly resolve the '@' alias
        '@': path.resolve(__dirname, '.'),
      }
    }
  };
});