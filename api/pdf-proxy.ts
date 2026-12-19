import type { IncomingMessage, ServerResponse } from 'node:http';

const ALLOWED_HOSTS = new Set([
  'firebasestorage.googleapis.com',
  'storage.googleapis.com',
]);

const ALLOWED_PROJECT_MARKERS = ['thothv0001-4'];

function isAllowedStorageUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (!ALLOWED_HOSTS.has(parsed.hostname.toLowerCase())) return false;
    const full = parsed.href.toLowerCase();
    return ALLOWED_PROJECT_MARKERS.some((marker) => full.includes(marker));
  } catch {
    return false;
  }
}

/**
 * Proxy serverless seguro (Vercel) para carregar PDFs do Firebase Storage no cliente
 * sem bloqueio de CORS no pdfjs-dist e no pdf-lib.
 * Aceita exclusivamente URLs HTTPS do bucket oficial do projeto THOTH.
 */
export default async function handler(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Range');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.end('Method Not Allowed');
    return;
  }

  try {
    const urlObj = new URL(req.url || '/', 'https://thoth.local');
    const targetUrl = urlObj.searchParams.get('url') || '';

    if (!targetUrl || !isAllowedStorageUrl(targetUrl)) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'URL de arquivo não autorizada.' }));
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

    const arrayBuffer = await upstream.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const contentType = upstream.headers.get('content-type') || 'application/pdf';
    res.statusCode = 200;
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400');
    res.end(buffer);
  } catch {
    res.statusCode = 502;
    res.end('Proxy error');
  }
}
