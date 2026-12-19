/**
 * Motor de gravação de marcações e edições diretamente no PDF usando `pdf-lib`:
 * - Suporta marca-texto (retângulos translúcidos), caneta (desenho livre), texto livre e pinos
 * - Todas as coordenadas são normalizadas (0..100%) para manter precisão em qualquer zoom ou tela
 */

export type AnnotationColor = 'amber' | 'emerald' | 'sky' | 'rose';

export interface HighlightRect {
  id: string;
  page: number;
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
  color: AnnotationColor;
}

export interface FreehandStroke {
  id: string;
  page: number;
  color: AnnotationColor;
  width: number;
  points: Array<{ xPct: number; yPct: number }>;
}

export interface TextOverlayNote {
  id: string;
  page: number;
  xPct: number;
  yPct: number;
  text: string;
  color: AnnotationColor;
}

export interface PdfAnnotationsBundle {
  highlights: HighlightRect[];
  strokes: FreehandStroke[];
  texts: TextOverlayNote[];
}

const RGB_MAP: Record<AnnotationColor, [number, number, number]> = {
  amber: [0.98, 0.78, 0.16],
  emerald: [0.0, 0.42, 0.33],
  sky: [0.08, 0.56, 0.92],
  rose: [0.9, 0.25, 0.42],
};

function toWinAnsiSafe(str: string): string {
  // pdf-lib StandardFonts.Helvetica usa WinAnsi; substitui caracteres fora do range por equivalentes seguros
  return (str || '').replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

/**
 * Grava marca-textos, desenhos à mão livre e textos diretamente sobre os bytes do PDF original
 * e devolve um novo Blob PDF pronto para download ou compartilhamento.
 */
export async function exportAnnotatedPdfBlob(
  originalBytes: Uint8Array,
  bundle: PdfAnnotationsBundle
): Promise<Blob> {
  const { PDFDocument, rgb, StandardFonts } = await import('pdf-lib');
  const pdfDoc = await PDFDocument.load(originalBytes, { ignoreEncryption: true });
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const pages = pdfDoc.getPages();

  // 1. Marca-textos (faixas translúcidas)
  for (const h of bundle.highlights) {
    const page = pages[h.page - 1];
    if (!page) continue;
    const { width, height } = page.getSize();
    const [r, g, b] = RGB_MAP[h.color] || RGB_MAP.amber;
    const rectW = (h.wPct / 100) * width;
    const rectH = (h.hPct / 100) * height;
    const x = (h.xPct / 100) * width;
    const y = height - ((h.yPct / 100) * height) - rectH;
    page.drawRectangle({
      x,
      y,
      width: Math.max(rectW, 2),
      height: Math.max(rectH, 2),
      color: rgb(r, g, b),
      opacity: 0.35,
    });
  }

  // 2. Desenhos à mão livre (caneta)
  for (const stroke of bundle.strokes) {
    const page = pages[stroke.page - 1];
    if (!page || stroke.points.length < 2) continue;
    const { width, height } = page.getSize();
    const [r, g, b] = RGB_MAP[stroke.color] || RGB_MAP.emerald;

    for (let i = 1; i < stroke.points.length; i++) {
      const p0 = stroke.points[i - 1];
      const p1 = stroke.points[i];
      page.drawLine({
        start: { x: (p0.xPct / 100) * width, y: height - (p0.yPct / 100) * height },
        end: { x: (p1.xPct / 100) * width, y: height - (p1.yPct / 100) * height },
        thickness: Math.max(1.2, stroke.width * 0.7),
        color: rgb(r, g, b),
        opacity: 0.9,
      });
    }
  }

  // 3. Textos livres adicionados na página
  for (const item of bundle.texts) {
    const page = pages[item.page - 1];
    if (!page || !item.text.trim()) continue;
    const { width, height } = page.getSize();
    const [r, g, b] = RGB_MAP[item.color] || RGB_MAP.emerald;
    const safeText = toWinAnsiSafe(item.text.trim());
    if (!safeText) continue;

    const x = (item.xPct / 100) * width;
    const y = height - (item.yPct / 100) * height;
    page.drawText(safeText, {
      x: Math.max(12, Math.min(width - 40, x)),
      y: Math.max(12, Math.min(height - 16, y)),
      size: 11,
      font,
      color: rgb(r, g, b),
    });
  }

  const savedBytes = await pdfDoc.save();
  return new Blob([savedBytes as unknown as BlobPart], { type: 'application/pdf' });
}
