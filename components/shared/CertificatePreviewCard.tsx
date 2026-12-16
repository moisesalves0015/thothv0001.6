import React from 'react';
import { Download } from 'lucide-react';
import {
  CertificateTemplateConfig,
  DEFAULT_CERTIFICATE_TEMPLATE,
} from '../../modules/events/event-certificate.utils';
import {
  generateCertificatePdfBlob,
  triggerPdfDownload,
} from '../../modules/events/certificate.pdf';

export interface ProfileCertificateRecord {
  id: string;
  eventId?: string;
  eventTitle: string;
  participantName: string;
  verificationCode?: string;
  workloadHours?: number;
  pdfUrl?: string;
  date?: string;
  status?: 'valid' | 'revoked';
  template?: Partial<CertificateTemplateConfig>;
}

interface CertificatePreviewCardProps {
  certificate: ProfileCertificateRecord;
}

/**
 * Renderiza exclusivamente o certificado A4 gerado em código (sem caixa ou título externo),
 * pronto para visualização limpa no perfil e download direto em PDF ao clicar.
 */
const CertificatePreviewCard: React.FC<CertificatePreviewCardProps> = ({ certificate }) => {
  const tpl: CertificateTemplateConfig = {
    ...DEFAULT_CERTIFICATE_TEMPLATE,
    ...(certificate.template || {}),
  };

  const isDarkStyle = tpl.visualStyle === 'emerald_dark';
  const accent = tpl.accentColor || '#006c55';
  const formattedDate = certificate.date
    ? new Date(`${certificate.date}T12:00:00`).toLocaleDateString('pt-BR')
    : '';
  const hours = certificate.workloadHours ?? tpl.workloadHours ?? 0;

  const handleDownload = () => {
    if (certificate.pdfUrl) {
      window.open(certificate.pdfUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    const blob = generateCertificatePdfBlob({
      participantName: certificate.participantName || 'Participante',
      eventTitle: certificate.eventTitle || 'Evento Thoth',
      eventDateFormatted: formattedDate || new Date().toLocaleDateString('pt-BR'),
      verificationCode: certificate.verificationCode || `THOTH-${certificate.id.slice(0, 6).toUpperCase()}`,
      template: tpl,
    });
    const safeSlug = (certificate.eventTitle || 'certificado')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 32);
    triggerPdfDownload(blob, `certificado-${safeSlug}.pdf`);
  };

  return (
    <button
      type="button"
      onClick={handleDownload}
      title={`Baixar certificado: ${certificate.eventTitle}`}
      className="group relative w-[285px] sm:w-[310px] shrink-0 aspect-[297/210] rounded-xl shadow-md hover:shadow-xl hover:-translate-y-0.5 transition-all p-3.5 flex flex-col justify-between text-center overflow-hidden select-none text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#006c55]"
      style={{
        backgroundColor: isDarkStyle ? '#0a1c18' : tpl.backgroundColor || '#ffffff',
        backgroundImage:
          tpl.visualStyle === 'academic_classic'
            ? 'radial-gradient(rgba(0,108,85,0.08) 1px, transparent 1px)'
            : 'radial-gradient(rgba(0,108,85,0.14) 1px, transparent 1px)',
        backgroundSize: '12px 12px',
        color: isDarkStyle ? '#f1f5f9' : tpl.textColor || '#0f172a',
        fontFamily:
          tpl.fontFamily === 'times'
            ? 'Georgia, serif'
            : tpl.fontFamily === 'courier'
              ? 'monospace'
              : 'Inter, sans-serif',
      }}
    >
      {/* Faixa lateral dupla + Orbes decorativos */}
      <div className="absolute inset-y-0 left-0 w-1.5" style={{ backgroundColor: accent }} />
      <div className="absolute inset-y-0 left-1.5 w-[2px] bg-amber-400" />
      {tpl.visualStyle !== 'academic_classic' && (
        <>
          <div className="pointer-events-none absolute -top-6 -left-5 w-16 h-16 rounded-full bg-emerald-400/20 blur-md" />
          <div className="pointer-events-none absolute -bottom-7 -right-5 w-20 h-20 rounded-full bg-amber-400/20 blur-md" />
        </>
      )}

      {/* Selo oficial THOTH */}
      <div
        className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full border border-amber-400 flex flex-col items-center justify-center text-white shadow-sm z-10"
        style={{ backgroundColor: accent }}
      >
        <span className="text-[5.5px] font-black leading-none">THOTH</span>
        <span className="text-[4px] opacity-85 uppercase">Oficial</span>
      </div>

      {/* Ação sutil de download no hover */}
      <div className="absolute bottom-2 right-2 z-20 opacity-0 group-hover:opacity-100 transition-opacity px-2 py-1 rounded-lg bg-slate-900/80 text-white text-[9.5px] font-semibold inline-flex items-center gap-1 backdrop-blur-sm">
        <Download size={10} /> PDF
      </div>

      {/* Cabeçalho institucional */}
      <div className="relative z-10 w-full text-center pl-2 pr-7 space-y-0.5">
        <p
          className="text-[6.5px] font-bold uppercase tracking-widest truncate"
          style={{ color: isDarkStyle ? '#6ee7b7' : accent }}
        >
          {tpl.institutionName}
        </p>
        <p className="text-[10.5px] font-bold tracking-tight truncate">{tpl.headerSubtitle}</p>
        <div className="w-10 h-[2px] bg-amber-400 mx-auto rounded-full" />
      </div>

      {/* Corpo do certificado */}
      <div className="relative z-10 w-full text-center pl-2 space-y-0.5 my-0.5">
        <p className="text-[7px] opacity-70 truncate">{tpl.titleText}</p>
        <p
          className="text-[12.5px] font-bold leading-tight truncate px-1"
          style={{ color: isDarkStyle ? '#34d399' : accent }}
        >
          {certificate.participantName}
        </p>
        <p className="text-[7.2px] leading-snug opacity-85 line-clamp-2 px-2">
          {tpl.bodyPrefix} &ldquo;{certificate.eventTitle}&rdquo;
          {formattedDate ? `, em ${formattedDate}` : ''}
          {hours > 0 ? ` (${hours}h)` : ''}.
        </p>
      </div>

      {/* Rodapé do certificado */}
      <div className="relative z-10 w-full pl-2 flex items-center justify-between text-[6px] opacity-70 pt-1 border-t border-current/10">
        <span className="truncate max-w-[130px] font-mono">
          {certificate.verificationCode || 'THOTH-VERIFICADO'}
        </span>
        <span className="font-bold uppercase">Emitido no Thoth</span>
      </div>
    </button>
  );
};

export default CertificatePreviewCard;
