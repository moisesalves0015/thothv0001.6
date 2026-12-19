/**
 * Utilitário robusto de capa, carregamento binário e pré-visualização de documentos
 * (PDF, Word, Slides, Excel, Imagens):
 * - Carrega bytes de PDF via proxy seguro (/api/pdf-proxy) ou fetch CORS direto (ZERO travamento)
 * - Gera capa da 1ª página localmente no upload (renderPdfFileFirstPageBlob)
 * - Extrai capa da 1ª página em alta definição para preencher 100% do card (desktop e mobile)
 * - Fornece URLs de visualização embutida (PDF nativo / Google Docs Viewer)
 */

const coverCache = new Map<string, string | null>();
const inflightMap = new Map<string, Promise<string | null>>();

const IMAGE_EXT_REGEX = /\.(png|jpe?g|webp|gif|avif)(\?.*)?$/i;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('PDF_TIMEOUT')), ms);
    promise.then(
      (val) => {
        window.clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function isPdfMagicHeader(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x25 && // %
    bytes[1] === 0x50 && // P
    bytes[2] === 0x44 && // D
    bytes[3] === 0x46 // F
  );
}

function isFirebaseStorageProjectUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    (lower.includes('firebasestorage.googleapis.com') || lower.includes('storage.googleapis.com')) &&
    lower.includes('thothv0001-4')
  );
}

export function detectFileTypeLabel(fileName?: string, fileType?: string, url?: string): string {
  const combined = `${fileName || ''} ${url || ''} ${fileType || ''}`.toLowerCase();
  if (combined.includes('.docx') || combined.includes('.doc') || combined.includes('word')) {
    return 'WORD';
  }
  if (combined.includes('.pptx') || combined.includes('.ppt') || combined.includes('slide')) {
    return 'SLIDES';
  }
  if (combined.includes('.xlsx') || combined.includes('.xls') || combined.includes('planilha')) {
    return 'EXCEL';
  }
  if (combined.includes('.pdf') || combined.includes('pdf')) {
    return 'PDF';
  }
  if (IMAGE_EXT_REGEX.test(url || '') || IMAGE_EXT_REGEX.test(fileName || '')) {
    return 'IMAGEM';
  }
  return (fileType || 'ARQUIVO').toUpperCase();
}

export function isDirectImageUrl(url?: string): boolean {
  if (!url) return false;
  return IMAGE_EXT_REGEX.test(url.trim());
}

/**
 * URL de embed segura para exibir qualquer documento (PDF, Word, Slides, Excel) dentro do app,
 * mesmo quando CORS bloqueia leitura binária em arquivos legados.
 */
export function buildDocumentEmbedUrl(
  url: string,
  fileTypeLabel: string,
  mode: 'cover' | 'reader' = 'reader'
): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  if (fileTypeLabel === 'WORD' || fileTypeLabel === 'SLIDES' || fileTypeLabel === 'EXCEL') {
    return `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(trimmed)}`;
  }
  if (mode === 'cover') {
    return `${trimmed}#page=1&toolbar=0&navpanes=0&scrollbar=0&view=FitH`;
  }
  return `${trimmed}#toolbar=1&navpanes=0&view=FitH`;
}

/**
 * Busca os bytes reais de um PDF com fallback automático:
 * 1) Proxy serverless interno (/api/pdf-proxy) para URLs do Firebase Storage (elimina bloqueio CORS)
 * 2) Fetch CORS direto na URL original
 */
export async function fetchPdfBytesWithFallback(url: string, timeoutMs = 8000): Promise<Uint8Array | null> {
  if (typeof window === 'undefined' || !url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  const candidates: string[] = [];
  if (isFirebaseStorageProjectUrl(trimmed)) {
    candidates.push(`/api/pdf-proxy?url=${encodeURIComponent(trimmed)}`);
  }
  candidates.push(trimmed);

  for (const target of candidates) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(target, {
        mode: target.startsWith('/') ? 'same-origin' : 'cors',
        credentials: 'omit',
        signal: controller.signal,
      });
      window.clearTimeout(timer);
      if (!res.ok) continue;

      const buffer = await res.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      if (isPdfMagicHeader(bytes)) {
        return bytes;
      }
    } catch {
      window.clearTimeout(timer);
    }
  }

  return null;
}

export async function getPdfJs() {
  const pdfjsLib = await import('pdfjs-dist');
  if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
    const workerMod = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;
  }
  return pdfjsLib;
}

async function renderFirstPageFromBytes(bytes: Uint8Array, targetWidth = 440): Promise<HTMLCanvasElement | null> {
  const pdfjsLib = await getPdfJs();
  const pdf = await withTimeout(
    pdfjsLib.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise,
    7000
  );
  try {
    const page = await withTimeout(pdf.getPage(1), 4000);
    const baseViewport = page.getViewport({ scale: 1 });
    const scale = targetWidth / Math.max(baseViewport.width, 1);
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await withTimeout(
      page.render({ canvasContext: ctx, viewport, canvas } as any).promise,
      5000
    );
    return canvas;
  } finally {
    await pdf.destroy().catch(() => {});
  }
}

/**
 * Gera a imagem JPEG da 1ª página a partir de um File local (PDF) no momento do upload.
 * Como roda localmente antes do upload, nunca sofre bloqueio de CORS.
 */
export async function renderPdfFileFirstPageBlob(file: File): Promise<Blob | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  const isPdf =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (!isPdf) return null;

  try {
    const buffer = await file.arrayBuffer();
    const canvas = await renderFirstPageFromBytes(new Uint8Array(buffer), 460);
    if (!canvas) return null;
    return await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.9)
    );
  } catch {
    return null;
  }
}

/**
 * Extrai a 1ª página de um PDF remoto em dataURL JPEG com timeout estrito (nunca fica travado em loading).
 */
export async function extractPdfFirstPageCover(
  url?: string,
  fileType?: string
): Promise<string | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined' || !url) {
    return null;
  }

  const trimmed = url.trim();
  if (!trimmed) return null;

  if (isDirectImageUrl(trimmed)) {
    return trimmed;
  }

  const detected = detectFileTypeLabel('', fileType, trimmed);
  if (detected === 'WORD' || detected === 'EXCEL' || detected === 'SLIDES') {
    return null;
  }

  if (coverCache.has(trimmed)) {
    return coverCache.get(trimmed) ?? null;
  }

  const existing = inflightMap.get(trimmed);
  if (existing) return existing;

  const task = (async (): Promise<string | null> => {
    try {
      const bytes = await fetchPdfBytesWithFallback(trimmed, 6500);
      if (bytes) {
        const canvas = await renderFirstPageFromBytes(bytes, 440);
        if (canvas) {
          const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
          coverCache.set(trimmed, dataUrl);
          return dataUrl;
        }
      }

      // Tentativa final direta via pdfjs-dist com timeout curto
      const pdfjsLib = await getPdfJs();
      const pdf = await withTimeout(
        pdfjsLib.getDocument({
          url: trimmed,
          withCredentials: false,
          disableRange: true,
          disableStream: true,
          disableAutoFetch: true,
          isEvalSupported: false,
        }).promise,
        5000
      );
      try {
        const page = await withTimeout(pdf.getPage(1), 4000);
        const baseViewport = page.getViewport({ scale: 1 });
        const scale = 440 / Math.max(baseViewport.width, 1);
        const viewport = page.getViewport({ scale });

        const canvas = document.createElement('canvas');
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await withTimeout(
          page.render({ canvasContext: ctx, viewport, canvas } as any).promise,
          4500
        );
        const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
        coverCache.set(trimmed, dataUrl);
        return dataUrl;
      } finally {
        await pdf.destroy().catch(() => {});
      }
    } catch {
      coverCache.set(trimmed, null);
      return null;
    } finally {
      inflightMap.delete(trimmed);
    }
  })();

  inflightMap.set(trimmed, task);
  return task;
}
