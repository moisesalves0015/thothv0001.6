/**
 * Processador de assinatura manuscrita via Canvas (client-side, zero dependências externas).
 * Recebe uma foto de assinatura em papel (caneta ou lápis), remove o fundo por luminância adaptativa,
 * recorta margens vazias (auto-trim) e padroniza a cor do traço em PNG transparente para o certificado.
 */

export interface ProcessedSignatureResult {
  dataUrl: string;
  width: number;
  height: number;
}

function parseHexColor(hex: string): [number, number, number] {
  const clean = (hex || '#0f172a').replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [15, 23, 42];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Calcula limiar adaptativo de luminância para separar fundo claro (papel) do traço da caneta/lápis.
 */
export function computeAdaptiveThreshold(luminances: Uint8Array): number {
  if (luminances.length === 0) return 180;
  let sum = 0;
  let min = 255;
  let max = 0;
  for (let i = 0; i < luminances.length; i++) {
    const v = luminances[i];
    sum += v;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const mean = sum / luminances.length;
  // Papel geralmente domina a foto; o traço fica bem abaixo da média
  const range = Math.max(1, max - min);
  const threshold = Math.min(225, Math.max(95, Math.round(mean - range * 0.16)));
  return threshold;
}

/**
 * Processa um arquivo de imagem de assinatura, removendo o fundo e padronizando a cor da tinta.
 */
export async function processSignatureImageFile(
  file: File,
  inkColorHex = '#0f172a',
  maxOutputWidth = 640
): Promise<ProcessedSignatureResult> {
  const imageBitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Não foi possível ler a imagem da assinatura.'));
      el.src = imageBitmapUrl;
    });

    const scale = img.width > maxOutputWidth ? maxOutputWidth / img.width : 1;
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D indisponível.');

    ctx.drawImage(img, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    // 1. Calcula luminância de todos os pixels
    const luminances = new Uint8Array(w * h);
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      luminances[p] = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    }

    const threshold = computeAdaptiveThreshold(luminances);
    const [inkR, inkG, inkB] = parseHexColor(inkColorHex);

    // 2. Remove fundo e aplica cor padronizada com anti-aliasing suave + detecta bounding box
    let minX = w;
    let minY = h;
    let maxX = 0;
    let maxY = 0;
    let foundInk = false;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        const idx = p * 4;
        const lum = luminances[p];
        const origAlpha = data[idx + 3];

        if (origAlpha < 20 || lum >= threshold) {
          data[idx + 3] = 0; // fundo transparente
        } else {
          // Intensidade proporcional ao quão escuro é o traço (preserva suavidade das bordas)
          const darkness = Math.min(1, (threshold - lum) / Math.max(30, threshold * 0.55));
          const boosted = Math.min(1, Math.pow(darkness, 0.72));
          data[idx] = inkR;
          data[idx + 1] = inkG;
          data[idx + 2] = inkB;
          data[idx + 3] = Math.round(boosted * 255);

          if (data[idx + 3] > 35) {
            foundInk = true;
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
          }
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);

    // 3. Auto-trim das bordas vazias com pequena margem de respiro
    if (!foundInk) {
      return { dataUrl: canvas.toDataURL('image/png'), width: w, height: h };
    }

    const pad = 10;
    const cropX = Math.max(0, minX - pad);
    const cropY = Math.max(0, minY - pad);
    const cropW = Math.min(w - cropX, maxX - minX + 1 + pad * 2);
    const cropH = Math.min(h - cropY, maxY - minY + 1 + pad * 2);

    const outCanvas = document.createElement('canvas');
    outCanvas.width = cropW;
    outCanvas.height = cropH;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) return { dataUrl: canvas.toDataURL('image/png'), width: w, height: h };

    outCtx.drawImage(canvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
    return {
      dataUrl: outCanvas.toDataURL('image/png'),
      width: cropW,
      height: cropH,
    };
  } finally {
    URL.revokeObjectURL(imageBitmapUrl);
  }
}
