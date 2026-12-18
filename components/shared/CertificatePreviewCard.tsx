import React, { useState } from 'react';
import { Download, Expand, X } from 'lucide-react';
import {
  CertificateTemplateConfig,
  DEFAULT_CERTIFICATE_TEMPLATE,
} from '../../modules/events/event-certificate.utils';
import {
  generateCertificatePdfBlob,
  triggerPdfDownload,
} from '../../modules/events/certificate.pdf';
import CertificateDocumentView from './CertificateDocumentView';

export interface ProfileCertificateRecord {
  id: string;
  eventId?: string;
  eventTitle: string;
  participantName: string;
  participantPhotoURL?: string;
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
 * Renderiza o certificado A4 100% fiel ao modelo salvo no editor do evento
 * (assinaturas, logos, palestrantes, organizadores, cores, orientação e selo),
 * escalado proporcionalmente para o card de perfil com visualização ampliada e download PDF.
 */
const CertificatePreviewCard: React.FC<CertificatePreviewCardProps> = ({ certificate }) => {
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);

  const tpl: CertificateTemplateConfig = {
    ...DEFAULT_CERTIFICATE_TEMPLATE,
    ...(certificate.template || {}),
  };

  const isPortrait = tpl.orientation === 'portrait';
  const formattedDate = certificate.date
    ? new Date(`${certificate.date}T12:00:00`).toLocaleDateString('pt-BR')
    : '';
  const hours = certificate.workloadHours ?? tpl.workloadHours ?? 0;

  // Dimensões canônicas do editor A4 e escala exata para o card horizontal do perfil
  const canonicalWidth = isPortrait ? 330 : 520;
  const canonicalHeight = isPortrait ? Math.round((330 * 297) / 210) : Math.round((520 * 210) / 297);
  const displayWidth = isPortrait ? 196 : 310;
  const scale = displayWidth / canonicalWidth;
  const displayHeight = Math.round(canonicalHeight * scale);

  const handleDownload = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (certificate.pdfUrl) {
      window.open(certificate.pdfUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    const blob = generateCertificatePdfBlob({
      participantName: certificate.participantName || 'Participante',
      eventTitle: certificate.eventTitle || 'Evento Thoth',
      eventDateFormatted: formattedDate || new Date().toLocaleDateString('pt-BR'),
      verificationCode:
        certificate.verificationCode || `THOTH-${certificate.id.slice(0, 6).toUpperCase()}`,
      template: tpl,
    });
    const safeSlug = (certificate.eventTitle || 'certificado')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 32);
    triggerPdfDownload(blob, `certificado-${safeSlug}.pdf`);
  };

  return (
    <>
      <div
        role="button"
        tabIndex={0}
        onClick={() => setIsLightboxOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setIsLightboxOpen(true);
          }
        }}
        title={`Visualizar certificado: ${certificate.eventTitle}`}
        style={{ width: `${displayWidth}px`, height: `${displayHeight}px` }}
        className={`group relative shrink-0 rounded-xl shadow-md hover:shadow-xl hover:-translate-y-0.5 transition-all overflow-hidden select-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#006c55] ${
          isPortrait ? 'aspect-[210/297]' : 'aspect-[297/210]'
        }`}
      >
        {/* Canvas A4 canônico escalado 1:1 para manter assinaturas, logos e tipografia idênticos ao editor */}
        <div
          style={{
            width: `${canonicalWidth}px`,
            height: `${canonicalHeight}px`,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
          }}
        >
          <CertificateDocumentView
            template={tpl}
            participantName={certificate.participantName || 'Participante'}
            participantPhotoURL={certificate.participantPhotoURL}
            eventTitle={certificate.eventTitle || 'Evento Thoth'}
            formattedDate={formattedDate}
            verificationCode={certificate.verificationCode}
            workloadHours={hours}
            className="w-full h-full"
          />
        </div>

        {/* Ações sutis no hover: Ampliar e Baixar PDF */}
        <div className="absolute bottom-2 right-2 z-20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1.5">
          <span className="px-2 py-1 rounded-lg bg-slate-900/80 text-white text-[9.5px] font-semibold inline-flex items-center gap-1 backdrop-blur-sm">
            <Expand size={10} /> Ver
          </span>
          <button
            type="button"
            onClick={handleDownload}
            className="px-2 py-1 rounded-lg bg-[#006c55] hover:bg-[#005a46] text-white text-[9.5px] font-semibold inline-flex items-center gap-1 shadow-md"
          >
            <Download size={10} /> PDF
          </button>
        </div>
      </div>

      {/* Visualização ampliada 100% fiel + download oficial */}
      {isLightboxOpen && (
        <div
          className="fixed inset-0 z-[130] bg-slate-950/65 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setIsLightboxOpen(false)}
        >
          <div
            className="w-full max-w-3xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-3xl border border-white/40 dark:border-white/10 shadow-2xl p-4 sm:p-6 space-y-4 max-h-[92vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#006c55] dark:text-emerald-400">
                  Certificado Oficial Emitido no Thoth
                </p>
                <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white truncate">
                  {certificate.eventTitle}
                </h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownload}
                  className="h-9 px-3.5 rounded-full bg-[#006c55] hover:bg-[#005a46] text-white text-[12px] font-semibold inline-flex items-center gap-1.5 shadow-sm transition-all active:scale-95"
                >
                  <Download size={14} />
                  <span>Baixar PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsLightboxOpen(false)}
                  className="w-9 h-9 rounded-full bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition-colors"
                  title="Fechar"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="w-full overflow-x-auto flex justify-center py-2">
              <CertificateDocumentView
                template={tpl}
                participantName={certificate.participantName || 'Participante'}
                participantPhotoURL={certificate.participantPhotoURL}
                eventTitle={certificate.eventTitle || 'Evento Thoth'}
                formattedDate={formattedDate}
                verificationCode={certificate.verificationCode}
                workloadHours={hours}
                className={
                  isPortrait
                    ? 'w-full max-w-[380px] aspect-[210/297]'
                    : 'w-full max-w-[660px] aspect-[297/210]'
                }
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default CertificatePreviewCard;
