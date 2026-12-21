import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import type {
  DisciplineMaterial,
  StudyDocumentAnnotation,
  StudyNote,
  StudyNoteConnection,
} from '../../types';

/**
 * Utilitários de exportação não-destrutiva do Toffee/Thoth:
 * - PDF anotado (pdf-lib): preserva o PDF original e adiciona destaques, sublinhados, tachados e página de notas
 * - Markdown com links de origem (página e trecho)
 * - JSON estruturado para backup/interoperabilidade
 * - JSON Canvas v1.0 (https://jsoncanvas.org) para o Canvas Espacial de Minhas Notas
 */

const COLOR_RGB: Record<string, [number, number, number]> = {
  yellow: [0.98, 0.82, 0.25],
  green: [0.18, 0.72, 0.52],
  blue: [0.28, 0.56, 0.94],
  rose: [0.92, 0.36, 0.45],
};

function sanitizePdfLatin(text: string): string {
  // Helvetica padrão suporta WinAnsi; substitui caracteres fora da faixa de forma segura
  return String(text || '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2013|\u2014/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, ' ');
}

export async function exportAnnotatedPdfBytes(
  originalBytes: Uint8Array | null,
  material: Pick<DisciplineMaterial, 'name' | 'url'>,
  annotations: StudyDocumentAnnotation[]
): Promise<Uint8Array> {
  const pdfDoc = originalBytes
    ? await PDFDocument.load(originalBytes, { ignoreEncryption: true })
    : await PDFDocument.create();

  const pages = pdfDoc.getPages();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  // 1. Aplica camadas não destrutivas (highlights, sublinhado, tachado, traços livres)
  for (const ann of annotations) {
    const pageIdx = Math.max(0, (ann.pageNumber || 1) - 1);
    const page = pages[pageIdx];
    if (!page) continue;

    const { width, height } = page.getSize();
    const [r, g, b] = COLOR_RGB[ann.color || 'yellow'] || COLOR_RGB.yellow;

    if (ann.kind === 'highlight' && ann.anchor?.rects?.length) {
      for (const rect of ann.anchor.rects) {
        const x = (rect.x / 100) * width;
        const w = (rect.width / 100) * width;
        const h = (rect.height / 100) * height;
        const y = height - ((rect.y + rect.height) / 100) * height;

        if (ann.style === 'underline') {
          page.drawLine({
            start: { x, y },
            end: { x: x + w, y },
            thickness: 1.8,
            color: rgb(r, g, b),
            opacity: 0.9,
          });
        } else if (ann.style === 'strikethrough') {
          page.drawLine({
            start: { x, y: y + h / 2 },
            end: { x: x + w, y: y + h / 2 },
            thickness: 1.5,
            color: rgb(r, g, b),
            opacity: 0.9,
          });
        } else {
          page.drawRectangle({
            x,
            y,
            width: w,
            height: h,
            color: rgb(r, g, b),
            opacity: 0.28,
          });
        }
      }
    }

    if (ann.kind === 'drawing' && ann.strokes?.length) {
      for (const stroke of ann.strokes) {
        if (!stroke.points || stroke.points.length < 2) continue;
        for (let i = 1; i < stroke.points.length; i++) {
          const p0 = stroke.points[i - 1];
          const p1 = stroke.points[i];
          page.drawLine({
            start: { x: (p0.x / 100) * width, y: height - (p0.y / 100) * height },
            end: { x: (p1.x / 100) * width, y: height - (p1.y / 100) * height },
            thickness: Math.max(1, stroke.width * 0.65),
            color: rgb(0, 0.42, 0.33),
            opacity: 0.85,
          });
        }
      }
    }
  }

  // 2. Adiciona página final com resumo das anotações do estudante (nunca altera o texto original)
  const textAnns = annotations.filter(
    (a) => a.kind === 'note' || a.kind === 'question' || a.kind === 'concept' || a.kind === 'highlight'
  );
  if (textAnns.length > 0 || pages.length === 0) {
    const summaryPage = pdfDoc.addPage([595.28, 841.89]);
    let cursorY = 795;
    summaryPage.drawText(sanitizePdfLatin(`Anotacoes de estudo - ${material.name}`), {
      x: 42,
      y: cursorY,
      size: 13,
      font: boldFont,
      color: rgb(0, 0.42, 0.33),
    });
    cursorY -= 22;

    for (const ann of textAnns.slice(0, 28)) {
      if (cursorY < 56) break;
      const line = sanitizePdfLatin(
        `[Pag. ${ann.pageNumber} - ${ann.kind}] ${(ann.title || ann.selectedText || ann.content || '').slice(0, 95)}`
      );
      summaryPage.drawText(line, {
        x: 42,
        y: cursorY,
        size: 9.5,
        font,
        color: rgb(0.15, 0.18, 0.24),
      });
      cursorY -= 16;
    }
  }

  return pdfDoc.save();
}

export function exportStudyAnnotationsMarkdown(
  material: Pick<DisciplineMaterial, 'name' | 'url'>,
  disciplineName: string,
  annotations: StudyDocumentAnnotation[]
): string {
  const lines: string[] = [
    `# ${material.name}`,
    `> Disciplina: ${disciplineName}`,
    ...(material.url ? [`> Fonte original: ${material.url}`] : []),
    `> Exportado em: ${new Date().toLocaleString('pt-BR')}`,
    '',
  ];

  const sorted = [...annotations].sort((a, b) => a.pageNumber - b.pageNumber);
  for (const a of sorted) {
    lines.push(`## Página ${a.pageNumber} · ${a.kind}`);
    if (a.selectedText) lines.push(`> "${a.selectedText}"`);
    if (a.title) lines.push(`**${a.title}**`);
    if (a.content) lines.push(a.content);
    if (a.tags && a.tags.length > 0) lines.push(`Tags: ${a.tags.map((t) => `#${t}`).join(' ')}`);
    lines.push('');
  }

  return lines.join('\n');
}

export function exportStudyAnnotationsJson(
  material: Pick<DisciplineMaterial, 'id' | 'name' | 'url' | 'type'>,
  disciplineId: string,
  annotations: StudyDocumentAnnotation[]
): string {
  return JSON.stringify(
    {
      schema: 'toffee.study-export.v1',
      exportedAt: new Date().toISOString(),
      disciplineId,
      material,
      annotations,
    },
    null,
    2
  );
}

/**
 * Exportação padrão JSON Canvas v1.0 (https://jsoncanvas.org/) preservando posições X/Y e conexões direcionadas.
 */
export function exportNotesAsJsonCanvas(
  notes: StudyNote[],
  positions: Record<string, { x: number; y: number; width?: number; height?: number }>,
  connections: StudyNoteConnection[]
): string {
  const nodes = notes.map((note, idx) => {
    const pos = positions[note.id] || {
      x: (idx % 4) * 300,
      y: Math.floor(idx / 4) * 210,
      width: 260,
      height: 160,
    };
    return {
      id: note.id,
      type: 'text',
      x: Math.round(pos.x),
      y: Math.round(pos.y),
      width: pos.width || 260,
      height: pos.height || 160,
      color: note.color || undefined,
      text: `# ${note.title || 'Nota sem título'}\n\n${note.content || ''}`,
    };
  });

  const edges = connections.map((c) => ({
    id: c.id,
    fromNode: c.fromNoteId,
    toNode: c.toNoteId,
    label: c.label,
  }));

  return JSON.stringify({ nodes, edges }, null, 2);
}

export function exportStudyAnnotationsDocHtml(
  material: Pick<DisciplineMaterial, 'name' | 'url'>,
  disciplineName: string,
  annotations: StudyDocumentAnnotation[]
): string {
  const esc = (s: string) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  const items = [...annotations]
    .sort((a, b) => a.pageNumber - b.pageNumber)
    .map(
      (a) =>
        `<h3>Página ${a.pageNumber} (${esc(a.kind)})</h3>${
          a.selectedText ? `<blockquote>“${esc(a.selectedText)}”</blockquote>` : ''
        }${a.title ? `<p><strong>${esc(a.title)}</strong></p>` : ''}${
          a.content ? `<p>${esc(a.content)}</p>` : ''
        }`
    )
    .join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(
    material.name
  )}</title></head><body style="font-family:Arial,sans-serif;line-height:1.5"><h1>${esc(
    material.name
  )}</h1><p><em>Disciplina: ${esc(disciplineName)}</em></p>${items}</body></html>`;
}

export function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 3000);
}
