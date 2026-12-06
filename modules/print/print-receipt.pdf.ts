import { jsPDF } from 'jspdf';
import { PrintRequest } from '../../types';

export interface PrintReceiptContext {
  customerName?: string;
  customerEmail?: string;
  customerUsername?: string;
  university?: string;
  course?: string;
  stationAddress?: string;
  queuePosition?: number;
  isCover?: boolean;
  isAdminFree?: boolean;
}

const COLORS = {
  brand: [0, 108, 85] as const,
  brandDark: [0, 77, 60] as const,
  brandLight: [52, 211, 153] as const,
  brandTint: [236, 253, 245] as const,
  ink: [15, 23, 42] as const,
  text: [51, 65, 85] as const,
  muted: [100, 116, 139] as const,
  border: [226, 232, 240] as const,
  surface: [248, 250, 252] as const,
  white: [255, 255, 255] as const,
  amberBg: [254, 243, 199] as const,
  amberText: [146, 64, 14] as const,
  purpleBg: [243, 232, 255] as const,
  purpleText: [107, 33, 168] as const,
  blueBg: [219, 234, 254] as const,
  blueText: [30, 64, 175] as const,
  roseBg: [255, 228, 230] as const,
  roseText: [159, 18, 57] as const,
};

function formatStatusLabel(status: PrintRequest['status']): {
  label: string;
  bg: readonly [number, number, number];
  fg: readonly [number, number, number];
} {
  switch (status) {
    case 'ready':
      return { label: 'PRONTO PARA RETIRADA', bg: COLORS.brandTint, fg: COLORS.brand };
    case 'printing':
      return { label: 'EM IMPRESSÃO', bg: COLORS.blueBg, fg: COLORS.blueText };
    case 'cancelled':
      return { label: 'CANCELADO', bg: COLORS.roseBg, fg: COLORS.roseText };
    default:
      return { label: 'AGUARDANDO NA FILA', bg: COLORS.amberBg, fg: COLORS.amberText };
  }
}

function formatBinding(binding?: PrintRequest['binding']): string {
  switch (binding) {
    case 'spiral':
      return 'Encadernação Espiral';
    case 'thermal':
      return 'Encadernação Térmica';
    case 'hardcover':
      return 'Capa Dura';
    default:
      return 'Sem encadernação';
  }
}

function formatFinishing(finishing?: PrintRequest['finishing']): string {
  if (!finishing || finishing.length === 0) return 'Acabamento padrão';
  const map: Record<string, string> = {
    stapled: 'Grampeado',
    punched: 'Perfurado',
    none: 'Padrão',
  };
  const labels = finishing.map((f) => map[f] || f).filter(Boolean);
  return labels.length > 0 ? labels.join(' · ') : 'Acabamento padrão';
}

function formatCodeSpaced(code?: string): string {
  const clean = (code || '----').toString().trim();
  return clean.split('').join(' ');
}

function sanitizePdfText(value: string): string {
  // jsPDF Helvetica uses WinAnsiEncoding; strip unsupported emoji/surrogates gracefully
  return value.replace(/[^\x20-\x7E\xA0-\xFF]/g, '').trim();
}

/**
 * Generates an executive, print-ready A4 PDF receipt / cover sheet for Thoth Print.
 * - When `ctx.isCover` is true, returns an `ArrayBuffer` to be merged as page 1 of the print job.
 * - Otherwise, triggers a clean browser PDF download.
 */
export function generatePrintReceiptPdf(
  req: PrintRequest,
  ctx: PrintReceiptContext = {}
): ArrayBuffer | void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = 210;
  const marginX = 14;
  const contentW = pageW - marginX * 2; // 182mm

  const isCover = !!ctx.isCover;
  const orderDate = new Date(req.timestamp || Date.now());
  const dateFormatted = orderDate.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const timeFormatted = orderDate.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const orderShortId =
    req.id && req.id !== 'PREVIEW'
      ? `#${req.id.slice(-8).toUpperCase()}`
      : `#TH-${(req.pickupCode || '0000').toUpperCase()}`;

  const customerName = sanitizePdfText(
    ctx.customerName || req.customerName || 'Estudante Thoth'
  );
  const customerContact = sanitizePdfText(
    ctx.customerEmail ||
      (ctx.customerUsername ? `@${ctx.customerUsername.replace(/^@/, '')}` : 'Conta verificada Thoth')
  );
  const academicInfo = sanitizePdfText(
    [ctx.university, ctx.course].filter(Boolean).join(' · ') || 'Comunidade Acadêmica Thoth'
  );
  const fileNameClean = sanitizePdfText(req.fileName || 'documento.pdf');
  const printerNameClean = sanitizePdfText(req.printerName || 'Gráfica Parceira Thoth');
  const stationCodeClean = sanitizePdfText(req.stationId || 'THOTH-PRINT');

  // =========================================================================
  // 1. EXECUTIVE BRAND HEADER (y: 0 -> 32mm)
  // =========================================================================
  doc.setFillColor(...COLORS.brand);
  doc.rect(0, 0, pageW, 29, 'F');

  // Subtle decorative emerald highlight bar
  doc.setFillColor(...COLORS.brandLight);
  doc.rect(0, 29, pageW, 1.4, 'F');

  // Brand wordmark
  doc.setTextColor(...COLORS.white);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(26);
  doc.text('thoth', marginX, 15.5);

  // Subtle vertical divider + service tagline
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(0.25);
  doc.line(marginX + 27, 8, marginX + 27, 21.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('THOTH PRINT', marginX + 31, 13);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(220, 252, 231);
  doc.text('Hub Universitário Inteligente · Impressões sem filas', marginX + 31, 18.2);

  // Right document type pill & timestamp
  const docTag = isCover ? 'FOLHA DE ROSTO · GRÁFICA' : 'COMPROVANTE DIGITAL';
  doc.setFillColor(...COLORS.brandDark);
  doc.roundedRect(pageW - marginX - 54, 6.8, 54, 7.5, 3.5, 3.5, 'F');
  doc.setTextColor(...COLORS.white);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.text(docTag, pageW - marginX - 27, 11.7, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(220, 252, 231);
  doc.text(`${orderShortId}  ·  ${dateFormatted} às ${timeFormatted}`, pageW - marginX, 20.5, {
    align: 'right',
  });

  // =========================================================================
  // 2. HERO STRIP: PICKUP CODE + FINANCIAL & STATUS SUMMARY (y: 35 -> 67mm)
  // =========================================================================
  const heroY = 35;
  const heroH = 31;
  const codeBoxW = 66;
  const summaryBoxX = marginX + codeBoxW + 5;
  const summaryBoxW = contentW - codeBoxW - 5;

  // Left: Pickup Code Card
  doc.setFillColor(...COLORS.brandTint);
  doc.setDrawColor(...COLORS.brand);
  doc.setLineWidth(0.55);
  doc.roundedRect(marginX, heroY, codeBoxW, heroH, 3.5, 3.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...COLORS.brand);
  doc.text('CÓDIGO DE RETIRADA', marginX + codeBoxW / 2, heroY + 7, { align: 'center' });

  doc.setFont('courier', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(...COLORS.brandDark);
  doc.text(formatCodeSpaced(req.pickupCode), marginX + codeBoxW / 2, heroY + 19, {
    align: 'center',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(...COLORS.text);
  doc.text('Apresente este código no balcão', marginX + codeBoxW / 2, heroY + 26.5, {
    align: 'center',
  });

  // Right: Financial & Status Summary Card
  doc.setFillColor(...COLORS.white);
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.35);
  doc.roundedRect(summaryBoxX, heroY, summaryBoxW, heroH, 3.5, 3.5, 'FD');

  // Price label + value
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...COLORS.muted);
  doc.text('VALOR TOTAL DO PEDIDO', summaryBoxX + 6, heroY + 7);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(19);
  doc.setTextColor(...COLORS.ink);
  const priceDisplay =
    ctx.isAdminFree || req.totalPrice === 0
      ? 'R$ 0,00 (Isento)'
      : `R$ ${req.totalPrice.toFixed(2).replace('.', ',')}`;
  doc.text(priceDisplay, summaryBoxX + 6, heroY + 16.5);

  // Payment badge (top right of summary box)
  const isPaid = req.paymentMethod === 'paid';
  const payLabel = isPaid ? 'PAGO ONLINE' : 'PAGAR NA RETIRADA';
  doc.setFillColor(...(isPaid ? COLORS.brandTint : COLORS.amberBg));
  doc.roundedRect(summaryBoxX + summaryBoxW - 39, heroY + 5, 34, 6.5, 3, 3, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(...(isPaid ? COLORS.brand : COLORS.amberText));
  doc.text(payLabel, summaryBoxX + summaryBoxW - 22, heroY + 9.4, { align: 'center' });

  // Status & Priority strip inside bottom of summary box
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.2);
  doc.line(summaryBoxX + 6, heroY + 20.5, summaryBoxX + summaryBoxW - 6, heroY + 20.5);

  const statusInfo = formatStatusLabel(req.status);
  doc.setFillColor(...statusInfo.bg);
  doc.roundedRect(summaryBoxX + 6, heroY + 22.8, 39, 5.6, 2.5, 2.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(...statusInfo.fg);
  doc.text(statusInfo.label, summaryBoxX + 25.5, heroY + 26.6, { align: 'center' });

  const isUrgent = req.priority === 'urgent';
  doc.setFillColor(...(isUrgent ? COLORS.purpleBg : COLORS.surface));
  doc.roundedRect(summaryBoxX + 48, heroY + 22.8, 32, 5.6, 2.5, 2.5, 'F');
  doc.setTextColor(...(isUrgent ? COLORS.purpleText : COLORS.muted));
  doc.text(isUrgent ? 'FILA URGENTE' : 'FILA NORMAL', summaryBoxX + 64, heroY + 26.6, {
    align: 'center',
  });

  if (ctx.queuePosition && ctx.queuePosition > 0 && req.status === 'pending') {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...COLORS.brand);
    doc.text(`Posição: ${ctx.queuePosition}º`, summaryBoxX + summaryBoxW - 6, heroY + 26.6, {
      align: 'right',
    });
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...COLORS.muted);
    doc.text(`Estação ${stationCodeClean}`, summaryBoxX + summaryBoxW - 6, heroY + 26.6, {
      align: 'right',
    });
  }

  // =========================================================================
  // 3. STUDENT & DOCUMENT IDENTIFICATION (y: 71 -> 114mm)
  // =========================================================================
  const infoY = 71;
  const infoH = 42;

  doc.setFillColor(...COLORS.surface);
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.35);
  doc.roundedRect(marginX, infoY, contentW, infoH, 3.5, 3.5, 'FD');

  // Section Eyebrow
  doc.setFillColor(...COLORS.brand);
  doc.roundedRect(marginX + 5, infoY + 4.5, 2.2, 4.5, 1, 1, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...COLORS.ink);
  doc.text('IDENTIFICAÇÃO DO ESTUDANTE E DOCUMENTO', marginX + 10, infoY + 8);

  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.2);
  doc.line(marginX + 5, infoY + 11.2, marginX + contentW - 5, infoY + 11.2);

  const col1X = marginX + 6;
  const col2X = marginX + contentW / 2 + 4;
  const colW = contentW / 2 - 10;

  const drawField = (label: string, value: string, x: number, y: number, maxW: number) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.7);
    doc.setTextColor(...COLORS.muted);
    doc.text(label.toUpperCase(), x, y);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...COLORS.ink);
    const lines = doc.splitTextToSize(value || '-', maxW);
    doc.text(lines[0] || '-', x, y + 4.5);
  };

  drawField('Estudante', customerName, col1X, infoY + 16.5, colW);
  drawField('Contato / Conta', customerContact, col2X, infoY + 16.5, colW);

  drawField('Instituição / Curso', academicInfo, col1X, infoY + 27.5, colW);
  drawField('Arquivo Enviado', fileNameClean, col2X, infoY + 27.5, colW);

  // Subtle horizontal guide between rows
  doc.setDrawColor(235, 240, 246);
  doc.line(marginX + 6, infoY + 23.2, marginX + contentW - 6, infoY + 23.2);

  // =========================================================================
  // 4. TECHNICAL PRINT SPECIFICATIONS FOR THE SHOP (y: 118 -> 170mm)
  // =========================================================================
  const specY = 118;
  const specH = 51;

  doc.setFillColor(...COLORS.white);
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.35);
  doc.roundedRect(marginX, specY, contentW, specH, 3.5, 3.5, 'FD');

  doc.setFillColor(...COLORS.brand);
  doc.roundedRect(marginX + 5, specY + 4.5, 2.2, 4.5, 1, 1, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...COLORS.ink);
  doc.text('ESPECIFICAÇÕES TÉCNICAS DE IMPRESSÃO', marginX + 10, specY + 8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...COLORS.muted);
  doc.text('Conferência rápida para produção na gráfica', marginX + contentW - 6, specY + 8, {
    align: 'right',
  });

  // 4 Spec Tiles
  const tileGap = 3.2;
  const tileW = (contentW - 12 - tileGap * 3) / 4;
  const tileY = specY + 12.5;
  const tileH = 16.5;

  const tiles = [
    {
      label: 'PÁGINAS',
      value: req.pages ? `${req.pages}` : 'Todas',
      sub: req.nUp && req.nUp > 1 ? `${req.nUp} págs por folha` : '1 pág por folha',
    },
    {
      label: 'MODO DE COR',
      value: req.isColor ? 'Colorido' : 'Preto & Branco',
      sub: req.isColor ? 'Impressão CMYK' : 'Escala de cinza',
    },
    {
      label: 'FRENTE E VERSO',
      value: req.isDuplex ? 'Sim (Duplex)' : 'Apenas Frente',
      sub: req.isDuplex ? '5% OFF aplicado' : 'Folha simples',
    },
    {
      label: 'PRIORIDADE',
      value: isUrgent ? 'Urgente' : 'Normal',
      sub: isUrgent ? 'Atendimento prioritário' : 'Ordem padrão',
    },
  ];

  tiles.forEach((tile, index) => {
    const tx = marginX + 6 + index * (tileW + tileGap);
    doc.setFillColor(...COLORS.surface);
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.25);
    doc.roundedRect(tx, tileY, tileW, tileH, 2.5, 2.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(...COLORS.muted);
    doc.text(tile.label, tx + 3.2, tileY + 4.8);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(...COLORS.brandDark);
    doc.text(tile.value, tx + 3.2, tileY + 10.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.4);
    doc.setTextColor(...COLORS.muted);
    doc.text(tile.sub, tx + 3.2, tileY + 14.3);
  });

  // Additional Print Shop Metadata Rows
  const metaStartY = specY + 34.5;
  drawField(
    'Gráfica Parceira',
    `${printerNameClean} (${stationCodeClean})`,
    col1X,
    metaStartY,
    colW
  );
  drawField(
    'Acabamento & Encadernação',
    `${formatBinding(req.binding)} · ${formatFinishing(req.finishing)}`,
    col2X,
    metaStartY,
    colW
  );

  if (ctx.stationAddress) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...COLORS.muted);
    doc.text(
      `Local de retirada: ${sanitizePdfText(ctx.stationAddress)}`,
      marginX + 6,
      specY + 47
    );
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...COLORS.muted);
    doc.text(
      'Acompanhe o status e fale direto com a gráfica pelo chat integrado no aplicativo Thoth.',
      marginX + 6,
      specY + 47
    );
  }

  // =========================================================================
  // 5. THOTH APP INCENTIVES & ECOSYSTEM SHOWCASE (y: 175 -> 266mm)
  // =========================================================================
  const promoY = 175;
  const promoH = 91;

  doc.setFillColor(...COLORS.brandTint);
  doc.setDrawColor(...COLORS.brand);
  doc.setLineWidth(0.45);
  doc.roundedRect(marginX, promoY, contentW, promoH, 4, 4, 'FD');

  // Promo Top Banner Strip
  doc.setFillColor(...COLORS.brand);
  doc.roundedRect(marginX, promoY, contentW, 13, 4, 4, 'F');
  doc.rect(marginX, promoY + 8, contentW, 5, 'F'); // square bottom corners of inner header

  doc.setTextColor(...COLORS.white);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('POTENCIALIZE SUA JORNADA ACADÊMICA COM O APP THOTH', marginX + 6, promoY + 8.3);

  doc.setFillColor(...COLORS.brandLight);
  doc.roundedRect(marginX + contentW - 44, promoY + 3.5, 38.5, 6, 3, 3, 'F');
  doc.setTextColor(...COLORS.brandDark);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.text('100% GRATUITO', marginX + contentW - 24.75, promoY + 7.5, { align: 'center' });

  // 2x2 Benefit Grid
  const benefits = [
    {
      num: '01',
      title: 'Imprima sem filas e economize',
      desc: 'Envie PDFs pelo celular, acompanhe sua posição em tempo real e ganhe 5% OFF automático em frente e verso.',
    },
    {
      num: '02',
      title: 'Disciplinas e lembretes sob controle',
      desc: 'Organize horários, provas, entregas e receba alertas inteligentes para nunca mais perder um prazo.',
    },
    {
      num: '03',
      title: 'Rede acadêmica e feed colaborativo',
      desc: 'Conecte-se com colegas do seu curso, compartilhe materiais de estudo e participe de comunidades.',
    },
    {
      num: '04',
      title: 'Eventos, pesquisas e oportunidades',
      desc: 'Descubra workshops com certificado, projetos de iniciação científica e vagas exclusivas no campus.',
    },
  ];

  const bGapX = 4;
  const bGapY = 3.5;
  const bW = (contentW - 12 - bGapX) / 2;
  const bH = 22.5;
  const bStartY = promoY + 17;

  benefits.forEach((b, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const bx = marginX + 6 + col * (bW + bGapX);
    const by = bStartY + row * (bH + bGapY);

    doc.setFillColor(...COLORS.white);
    doc.setDrawColor(199, 234, 222);
    doc.setLineWidth(0.25);
    doc.roundedRect(bx, by, bW, bH, 2.8, 2.8, 'FD');

    // Number pill
    doc.setFillColor(...COLORS.brandTint);
    doc.roundedRect(bx + 3.5, by + 3.5, 8.5, 6, 1.8, 1.8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...COLORS.brand);
    doc.text(b.num, bx + 7.75, by + 7.6, { align: 'center' });

    // Title
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.3);
    doc.setTextColor(...COLORS.ink);
    doc.text(b.title, bx + 14, by + 7.5);

    // Description
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.1);
    doc.setTextColor(...COLORS.text);
    const descLines = doc.splitTextToSize(b.desc, bW - 7);
    doc.text(descLines.slice(0, 3), bx + 3.5, by + 13);
  });

  // Bottom CTA Bar inside Promo Card (y: promoY + 67 -> promoY + 87)
  const ctaY = promoY + 67.5;
  const ctaH = 19.5;
  doc.setFillColor(...COLORS.white);
  doc.setDrawColor(...COLORS.brand);
  doc.setLineWidth(0.3);
  doc.roundedRect(marginX + 6, ctaY, contentW - 12, ctaH, 3, 3, 'FD');

  // Crisp Geometric QR Brand Emblem (Left)
  const qrX = marginX + 9.5;
  const qrY = ctaY + 2.5;
  const qrSize = 14.5;
  doc.setFillColor(...COLORS.surface);
  doc.setDrawColor(...COLORS.border);
  doc.roundedRect(qrX, qrY, qrSize, qrSize, 1.5, 1.5, 'FD');

  // Draw crisp finder patterns & deterministic module grid
  doc.setFillColor(...COLORS.ink);
  const drawFinder = (fx: number, fy: number) => {
    doc.rect(fx, fy, 4.2, 4.2, 'F');
    doc.setFillColor(...COLORS.white);
    doc.rect(fx + 0.8, fy + 0.8, 2.6, 2.6, 'F');
    doc.setFillColor(...COLORS.brand);
    doc.rect(fx + 1.4, fy + 1.4, 1.4, 1.4, 'F');
    doc.setFillColor(...COLORS.ink);
  };
  drawFinder(qrX + 1.2, qrY + 1.2);
  drawFinder(qrX + qrSize - 5.4, qrY + 1.2);
  drawFinder(qrX + 1.2, qrY + qrSize - 5.4);

  const dots = [
    [6.4, 2.0], [7.8, 3.4], [6.4, 6.2], [7.8, 6.2], [9.2, 6.2],
    [10.8, 6.8], [6.4, 8.2], [8.6, 8.6], [10.4, 9.8], [12.0, 8.4],
    [7.2, 11.2], [9.2, 11.4], [11.6, 11.6], [2.4, 6.8], [4.2, 7.6],
  ];
  dots.forEach(([dx, dy]) => {
    doc.rect(qrX + dx, qrY + dy, 1.15, 1.15, 'F');
  });

  // CTA Copy
  const ctaTextX = qrX + qrSize + 5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(...COLORS.brandDark);
  doc.text('Instale o Thoth no seu celular e convide seus colegas!', ctaTextX, ctaY + 6.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...COLORS.text);
  doc.text(
    '1. Acesse plataformathoth.com.br  ·  2. Instale no Menu de Apps  ·  3. Envie e retire sem filas',
    ctaTextX,
    ctaY + 11.4
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(...COLORS.brand);
  doc.text('www.plataformathoth.com.br  ·  @plataformathoth', ctaTextX, ctaY + 16.3);

  // =========================================================================
  // 6. SUSTAINABILITY TIP & INSTITUTIONAL FOOTER (y: 270 -> 297mm)
  // =========================================================================
  doc.setDrawColor(...COLORS.border);
  doc.setLineDashPattern([1.5, 1.5], 0);
  doc.setLineWidth(0.25);
  doc.line(marginX, 271.5, pageW - marginX, 271.5);
  doc.setLineDashPattern([], 0);

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7);
  doc.setTextColor(...COLORS.muted);
  doc.text(
    'Dica sustentável: após retirar seu material, reutilize esta folha de rosto como rascunho ou guarde como comprovante.',
    pageW / 2,
    276.5,
    { align: 'center' }
  );

  // Bottom Brand Bar
  doc.setFillColor(...COLORS.brand);
  doc.rect(0, 282, pageW, 15, 'F');

  doc.setTextColor(...COLORS.white);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('thoth', marginX, 291.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(220, 252, 231);
  doc.text('www.plataformathoth.com.br', pageW / 2, 291, { align: 'center' });

  doc.setFontSize(7.2);
  doc.text(`Protocolo ${orderShortId}`, pageW - marginX, 291, { align: 'right' });

  if (isCover) {
    return doc.output('arraybuffer');
  }

  const safeSuffix = (req.id || req.pickupCode || 'pedido').slice(-6);
  doc.save(`comprovante_thoth_${safeSuffix}.pdf`);
}
