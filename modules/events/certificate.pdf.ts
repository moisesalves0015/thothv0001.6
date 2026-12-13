import { jsPDF } from 'jspdf';
import {
  CertificateSignatory,
  CertificateTemplateConfig,
  DEFAULT_CERTIFICATE_TEMPLATE,
  sanitizeCertificateText,
} from './event-certificate.utils';

export interface CertificateRenderData {
  participantName: string;
  eventTitle: string;
  eventDateFormatted: string;
  verificationCode: string;
  template?: Partial<CertificateTemplateConfig>;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = (hex || '#006c55').replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [0, 108, 85];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

/**
 * Gera um PDF vibrante e institucional de certificado A4 (paisagem ou retrato) usando jsPDF:
 * - Tema visual configurável (THOTH Vibrante 3D, Acadêmico Clássico, Esmeralda Escuro)
 * - Textura geométrica sutil + orbes 3D concêntricos + medalha/selo oficial no topo direito
 * - Palestrantes / Mesa Redonda e Organizadores com cargo/papel
 * - Múltiplos assinantes com imagem PNG transparente da assinatura manuscrita
 * - Link clicável de validação e incentivo à plataforma THOTH
 */
export function generateCertificatePdfBlob(data: CertificateRenderData): Blob {
  const cfg: CertificateTemplateConfig = {
    ...DEFAULT_CERTIFICATE_TEMPLATE,
    visualStyle: 'thoth_vibrant',
    showPlatformLink: true,
    showMemberPhotos: true,
    platformLink:
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://thothv0001-6.vercel.app',
    ...(data.template || {}),
  };

  const doc = new jsPDF({
    orientation: cfg.orientation,
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const centerX = pageWidth / 2;

  const isDarkTheme = cfg.visualStyle === 'emerald_dark';
  const [bgR, bgG, bgB] = isDarkTheme ? [10, 28, 24] : hexToRgb(cfg.backgroundColor);
  const [acR, acG, acB] = hexToRgb(cfg.accentColor);
  const [txR, txG, txB] = isDarkTheme ? [241, 245, 249] : hexToRgb(cfg.textColor);

  // 1. Fundo base
  doc.setFillColor(bgR, bgG, bgB);
  doc.rect(0, 0, pageWidth, pageHeight, 'F');

  // 2. Textura geométrica (malha de pontos sutis estilo THOTH)
  if (isDarkTheme) {
    doc.setFillColor(20, 58, 48);
  } else {
    doc.setFillColor(228, 241, 236);
  }
  for (let gx = 16; gx < pageWidth - 10; gx += 12) {
    for (let gy = 14; gy < pageHeight - 10; gy += 12) {
      doc.circle(gx, gy, 0.35, 'F');
    }
  }

  // 3. Elementos 3D / Orbes concêntricos e ondas nos cantos (identidade vibrante THOTH)
  if (cfg.visualStyle === 'thoth_vibrant' || isDarkTheme) {
    // Orbe 3D superior esquerdo
    doc.setFillColor(isDarkTheme ? 14 : 209, isDarkTheme ? 74 : 242, isDarkTheme ? 58 : 229);
    doc.circle(16, 18, 28, 'F');
    doc.setFillColor(isDarkTheme ? 18 : 167, isDarkTheme ? 105 : 231, isDarkTheme ? 82 : 208);
    doc.circle(12, 14, 17, 'F');

    // Orbe 3D inferior direito (toque dourado + esmeralda)
    doc.setFillColor(isDarkTheme ? 24 : 254, isDarkTheme ? 78 : 243, isDarkTheme ? 62 : 199);
    doc.circle(pageWidth - 14, pageHeight - 14, 30, 'F');
    doc.setFillColor(isDarkTheme ? 16 : 209, isDarkTheme ? 108 : 250, isDarkTheme ? 85 : 229);
    doc.circle(pageWidth - 8, pageHeight - 8, 16, 'F');
  }

  // 4. Faixa lateral dupla THOTH + moldura institucional
  doc.setFillColor(acR, acG, acB);
  doc.rect(0, 0, 8, pageHeight, 'F');
  doc.setFillColor(245, 158, 11); // acento dourado vibrante
  doc.rect(8, 0, 1.8, pageHeight, 'F');

  doc.setDrawColor(acR, acG, acB);
  doc.setLineWidth(1.2);
  doc.roundedRect(14, 10, pageWidth - 24, pageHeight - 20, 4, 4);
  doc.setLineWidth(0.3);
  doc.roundedRect(17, 13, pageWidth - 30, pageHeight - 26, 3, 3);

  // 5. Medalha / Selo 3D oficial no canto superior direito
  const sealX = pageWidth - 28;
  const sealY = 26;
  doc.setFillColor(245, 158, 11);
  doc.circle(sealX, sealY, 10.5, 'F');
  doc.setFillColor(acR, acG, acB);
  doc.circle(sealX, sealY, 8.2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(255, 255, 255);
  doc.text('THOTH', sealX, sealY + 1, { align: 'center' });
  doc.setFontSize(4.8);
  doc.text('OFICIAL', sealX, sealY + 4, { align: 'center' });

  const font = cfg.fontFamily || 'helvetica';
  let cursorY = cfg.orientation === 'landscape' ? 27 : 35;

  // 6. Instituição / Realização
  doc.setFont(font, 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(isDarkTheme ? 110 : acR, isDarkTheme ? 231 : acG, isDarkTheme ? 183 : acB);
  doc.text(sanitizeCertificateText(cfg.institutionName, 110).toUpperCase(), centerX, cursorY, {
    align: 'center',
  });

  cursorY += 11.5;

  // 7. Título do Certificado
  doc.setFont(font, 'bold');
  doc.setFontSize(23);
  doc.setTextColor(txR, txG, txB);
  doc.text(sanitizeCertificateText(cfg.headerSubtitle, 80), centerX, cursorY, {
    align: 'center',
  });

  cursorY += 5;
  doc.setDrawColor(245, 158, 11);
  doc.setLineWidth(1.1);
  doc.line(centerX - 32, cursorY, centerX + 32, cursorY);

  // 8. "Certificamos que" + Nome do Participante em destaque
  cursorY += 10.5;
  doc.setFont(font, 'normal');
  doc.setFontSize(11.5);
  doc.setTextColor(isDarkTheme ? 148 : 100, isDarkTheme ? 163 : 116, isDarkTheme ? 184 : 139);
  doc.text(sanitizeCertificateText(cfg.titleText, 80), centerX, cursorY, {
    align: 'center',
  });

  cursorY += 12.5;
  doc.setFont(font, 'bold');
  doc.setFontSize(26);
  doc.setTextColor(isDarkTheme ? 52 : acR, isDarkTheme ? 211 : acG, isDarkTheme ? 153 : acB);
  doc.text(sanitizeCertificateText(data.participantName, 120), centerX, cursorY, {
    align: 'center',
    maxWidth: pageWidth - 56,
  });

  // 9. Texto descritivo com evento, data e carga horária declarada
  cursorY += 11;
  doc.setFont(font, 'normal');
  doc.setFontSize(11.2);
  doc.setTextColor(txR, txG, txB);

  const workloadClause =
    cfg.showWorkload && cfg.workloadHours > 0
      ? ` com carga horária declarada de ${cfg.workloadHours}h pelo organizador,`
      : '';
  const dateClause =
    cfg.showDate && data.eventDateFormatted
      ? ` realizado em ${sanitizeCertificateText(data.eventDateFormatted, 60)},`
      : '';

  const bodyText = `${sanitizeCertificateText(cfg.bodyPrefix, 140)} "${sanitizeCertificateText(
    data.eventTitle,
    140
  )}",${dateClause}${workloadClause} ${sanitizeCertificateText(cfg.bodySuffix, 160)}`;

  const wrappedBody = doc.splitTextToSize(bodyText, pageWidth - 60);
  doc.text(wrappedBody, centerX, cursorY, { align: 'center' });
  cursorY += wrappedBody.length * 5.4 + 5;

  // 10. Bloco de Palestrantes / Mesa Redonda e Organização (com cargo e papel)
  const speakers = (cfg.speakersList || []).filter((s) => s.name?.trim());
  const organizers = (cfg.organizersList || []).filter((o) => o.name?.trim());

  if (
    (cfg.showSpeakers !== false && speakers.length > 0) ||
    (cfg.showOrganizers !== false && organizers.length > 0)
  ) {
    const infoLines: string[] = [];
    if (cfg.showSpeakers !== false && speakers.length > 0) {
      const formatted = speakers
        .slice(0, 6)
        .map(
          (s) =>
            `${sanitizeCertificateText(s.name, 45)}${
              s.role ? ` — ${sanitizeCertificateText(s.role, 30)}` : ''
            }`
        )
        .join('  •  ');
      infoLines.push(`Mesa / Palestrantes: ${formatted}`);
    }
    if (cfg.showOrganizers !== false && organizers.length > 0) {
      const formatted = organizers
        .slice(0, 6)
        .map(
          (o) =>
            `${sanitizeCertificateText(o.name, 45)}${
              o.role ? ` — ${sanitizeCertificateText(o.role, 30)}` : ''
            }`
        )
        .join('  •  ');
      infoLines.push(`Organização: ${formatted}`);
    }

    doc.setFillColor(isDarkTheme ? 15 : 240, isDarkTheme ? 46 : 253, isDarkTheme ? 38 : 249);
    doc.setDrawColor(isDarkTheme ? 32 : 167, isDarkTheme ? 84 : 243, isDarkTheme ? 69 : 208);
    doc.setLineWidth(0.35);
    const boxHeight = infoLines.length * 6.2 + 6.5;
    doc.roundedRect(24, cursorY, pageWidth - 48, boxHeight, 3, 3, 'FD');

    doc.setFont(font, 'normal');
    doc.setFontSize(8.6);
    doc.setTextColor(isDarkTheme ? 226 : 30, isDarkTheme ? 232 : 41, isDarkTheme ? 240 : 59);
    infoLines.forEach((line, i) => {
      doc.text(line, centerX, cursorY + 5.8 + i * 6, {
        align: 'center',
        maxWidth: pageWidth - 58,
      });
    });
  }

  // 11. Assinaturas Reais (até 3 lado a lado com imagem PNG transparente)
  const activeSignatories: CertificateSignatory[] = (cfg.signatories || [])
    .filter((s) => s.enabled && s.name?.trim())
    .slice(0, 3);

  const fallbackSignatories: CertificateSignatory[] =
    activeSignatories.length > 0
      ? activeSignatories
      : cfg.signerName?.trim()
      ? [
          {
            id: 'default',
            name: cfg.signerName,
            role: cfg.signerRole || cfg.organizerName || '',
            signatureDataUrl: cfg.signatureUrl,
            enabled: true,
          },
        ]
      : [];

  const sigLineY = pageHeight - 38;
  const sigCount = fallbackSignatories.length;

  if (sigCount > 0) {
    const usableW = pageWidth - 48;
    const colW = usableW / sigCount;

    fallbackSignatories.forEach((sig, idx) => {
      const cx = 24 + colW * idx + colW / 2;

      if (sig.signatureDataUrl && sig.signatureDataUrl.startsWith('data:image/')) {
        try {
          const imgW = Math.min(44, colW - 14);
          const imgH = 15;
          doc.addImage(
            sig.signatureDataUrl,
            'PNG',
            cx - imgW / 2,
            sigLineY - imgH - 1.5,
            imgW,
            imgH,
            undefined,
            'FAST'
          );
        } catch {
          // Ignora erro de imagem
        }
      }

      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.4);
      const halfLine = Math.min(34, colW * 0.38);
      doc.line(cx - halfLine, sigLineY, cx + halfLine, sigLineY);

      doc.setFont(font, 'bold');
      doc.setFontSize(10);
      doc.setTextColor(txR, txG, txB);
      doc.text(sanitizeCertificateText(sig.name, 65), cx, sigLineY + 5, {
        align: 'center',
        maxWidth: colW - 6,
      });

      const subLine = [sig.role, sig.area].filter(Boolean).join(' · ');
      if (subLine) {
        doc.setFont(font, 'normal');
        doc.setFontSize(8.4);
        doc.setTextColor(isDarkTheme ? 148 : 100, isDarkTheme ? 163 : 116, isDarkTheme ? 184 : 139);
        doc.text(sanitizeCertificateText(subLine, 65), cx, sigLineY + 9.2, {
          align: 'center',
          maxWidth: colW - 6,
        });
      }
    });
  }

  // 12. Rodapé com Código de Verificação + Link Clicável de Incentivo ao THOTH
  const footerY = pageHeight - 16.5;
  if (cfg.showVerificationCode) {
    doc.setFont(font, 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(isDarkTheme ? 148 : 100, isDarkTheme ? 163 : 116, isDarkTheme ? 184 : 139);
    doc.text(
      `Autenticidade: ${sanitizeCertificateText(data.verificationCode, 40)} · Carga horária declarada pelo organizador`,
      22,
      footerY
    );
  }

  if (cfg.showPlatformLink !== false) {
    const linkUrl = sanitizeCertificateText(
      cfg.platformLink || 'https://thothv0001-6.vercel.app',
      120
    );
    const ctaText = `Participe do THOTH: ${linkUrl.replace(/^https?:\/\//, '')}`;
    doc.setFont(font, 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(isDarkTheme ? 52 : acR, isDarkTheme ? 211 : acG, isDarkTheme ? 153 : acB);
    doc.textWithLink(ctaText, pageWidth - 22, footerY, {
      align: 'right',
      url: linkUrl,
    });
  }

  return doc.output('blob');
}

export function triggerPdfDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
