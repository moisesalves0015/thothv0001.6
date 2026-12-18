import React from 'react';
import { User } from 'lucide-react';
import {
  CertificateTemplateConfig,
  DEFAULT_CERTIFICATE_TEMPLATE,
} from '../../modules/events/event-certificate.utils';

export interface CertificateDocumentViewProps {
  template?: Partial<CertificateTemplateConfig>;
  participantName: string;
  participantPhotoURL?: string;
  eventTitle: string;
  formattedDate?: string;
  verificationCode?: string;
  workloadHours?: number;
  showMarginGuides?: boolean;
  className?: string;
}

/**
 * Renderizador canônico do Certificado A4 do THOTH.
 * Usado simultaneamente na prévia do Editor de Certificados (CertificateIssuer)
 * e nos cards de Certificados da página de Perfil (CertificatePreviewCard),
 * garantindo 100% de fidelidade visual (assinaturas, logos, palestrantes,
 * organizadores, fotos, cores, fontes, orientação e código de verificação).
 */
const CertificateDocumentView: React.FC<CertificateDocumentViewProps> = ({
  template,
  participantName,
  participantPhotoURL,
  eventTitle,
  formattedDate,
  verificationCode,
  workloadHours,
  showMarginGuides = false,
  className = '',
}) => {
  const tpl: CertificateTemplateConfig = {
    ...DEFAULT_CERTIFICATE_TEMPLATE,
    ...(template || {}),
  };

  const isDarkStyle = tpl.visualStyle === 'emerald_dark';
  const accent = tpl.accentColor || '#006c55';
  const hours = typeof workloadHours === 'number' ? workloadHours : tpl.workloadHours ?? 0;
  const visibleLogos = (tpl.logos || []).filter((l) => l && l.visible !== false && l.dataUrl);
  const activeSignatories = (tpl.signatories || [])
    .filter((s) => s && s.enabled && s.name && s.name.trim())
    .slice(0, 3);
  const memberChips = [
    ...(tpl.showSpeakers !== false ? tpl.speakersList || [] : []),
    ...(tpl.showOrganizers !== false ? tpl.organizersList || [] : []),
  ].slice(0, 4);

  return (
    <div
      className={`relative rounded-xl shadow-xl p-5 flex flex-col justify-between text-center border-2 overflow-hidden transition-all shrink-0 ${className}`}
      style={{
        backgroundColor: isDarkStyle ? '#0a1c18' : tpl.backgroundColor || '#ffffff',
        backgroundImage:
          tpl.visualStyle === 'academic_classic'
            ? 'radial-gradient(rgba(0,108,85,0.08) 1px, transparent 1px)'
            : 'radial-gradient(rgba(0,108,85,0.14) 1px, transparent 1px)',
        backgroundSize: '14px 14px',
        borderColor: accent,
        color: isDarkStyle ? '#f1f5f9' : tpl.textColor || '#0f172a',
        fontFamily:
          tpl.fontFamily === 'times'
            ? 'Georgia, serif'
            : tpl.fontFamily === 'courier'
            ? 'monospace'
            : 'Inter, sans-serif',
      }}
    >
      {/* Guia visual da margem segura de impressão (apenas no editor) */}
      {showMarginGuides && (
        <div
          className="pointer-events-none absolute border border-dashed border-amber-500/45 rounded-lg z-20"
          style={{
            inset: `${Math.round(((tpl.marginMm ?? 14) / 210) * 100)}%`,
          }}
        />
      )}

      {/* Faixa lateral dupla + Orbes 3D decorativos */}
      <div className="absolute inset-y-0 left-0 w-2" style={{ backgroundColor: accent }} />
      <div className="absolute inset-y-0 left-2 w-0.5 bg-amber-400" />
      {tpl.visualStyle !== 'academic_classic' && (
        <>
          <div className="pointer-events-none absolute -top-8 -left-6 w-24 h-24 rounded-full bg-emerald-400/20 blur-md" />
          <div className="pointer-events-none absolute -bottom-10 -right-6 w-28 h-28 rounded-full bg-amber-400/20 blur-md" />
        </>
      )}

      {/* Selo 3D oficial */}
      <div
        className="absolute top-3 right-3 w-9 h-9 rounded-full border-2 border-amber-400 flex flex-col items-center justify-center text-white shadow-md z-10"
        style={{ backgroundColor: accent }}
      >
        <span className="text-[6.5px] font-black leading-none">THOTH</span>
        <span className="text-[4.5px] opacity-85 uppercase">Oficial</span>
      </div>

      {/* Logos Institucionais na zona superior (espelho exato do PDF) */}
      {visibleLogos.length > 0 && (
        <div className="relative z-10 flex items-center justify-between gap-2 px-3 pt-0.5 min-h-[22px]">
          <div className="flex items-center gap-1.5">
            {visibleLogos
              .filter((l) => l.position === 'top-left')
              .map((l) => (
                <img
                  key={l.id}
                  src={l.dataUrl}
                  alt={l.label}
                  style={{ height: `${Math.round(18 * (l.scale || 1))}px` }}
                  className="object-contain max-w-[64px]"
                />
              ))}
          </div>
          <div className="flex items-center gap-1.5">
            {visibleLogos
              .filter((l) => l.position === 'top-center')
              .map((l) => (
                <img
                  key={l.id}
                  src={l.dataUrl}
                  alt={l.label}
                  style={{ height: `${Math.round(18 * (l.scale || 1))}px` }}
                  className="object-contain max-w-[64px]"
                />
              ))}
          </div>
          <div className="flex items-center gap-1.5 pr-9">
            {visibleLogos
              .filter((l) => l.position === 'top-right')
              .map((l) => (
                <img
                  key={l.id}
                  src={l.dataUrl}
                  alt={l.label}
                  style={{ height: `${Math.round(18 * (l.scale || 1))}px` }}
                  className="object-contain max-w-[64px]"
                />
              ))}
          </div>
        </div>
      )}

      {/* Cabeçalho institucional */}
      <div className="relative z-10 space-y-0.5 pl-2">
        <p
          className="text-[8.5px] font-bold uppercase tracking-widest"
          style={{ color: isDarkStyle ? '#6ee7b7' : accent }}
        >
          {tpl.institutionName}
        </p>
        <p className="text-sm font-bold tracking-tight">{tpl.headerSubtitle}</p>
        <div className="w-16 h-0.5 bg-amber-400 mx-auto rounded-full" />
      </div>

      {/* Corpo principal */}
      <div className="relative z-10 space-y-1 my-1 pl-2">
        <p className="text-[9.5px] opacity-70">{tpl.titleText}</p>
        {tpl.showParticipantPhoto && (
          <div className="flex justify-center py-0.5">
            {participantPhotoURL ? (
              <img
                src={participantPhotoURL}
                alt="Foto do participante"
                className="w-9 h-9 rounded-full object-cover border-2 shadow-sm"
                style={{ borderColor: accent }}
              />
            ) : (
              <div
                className="w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center border-2"
                style={{ borderColor: accent }}
              >
                <User size={14} className="opacity-60" />
              </div>
            )}
          </div>
        )}
        {tpl.showParticipantName !== false && (
          <p
            className="text-base font-bold leading-tight"
            style={{ color: isDarkStyle ? '#34d399' : accent }}
          >
            {participantName}
          </p>
        )}
        <p className="text-[9.5px] leading-relaxed opacity-85 px-2">
          {tpl.bodyPrefix} &ldquo;{eventTitle}&rdquo;
          {tpl.showDate !== false && formattedDate ? `, em ${formattedDate}` : ''}
          {tpl.showWorkload !== false && hours > 0
            ? `, com carga horária declarada de ${hours}h`
            : ''}
          .
        </p>
      </div>

      {/* Bloco Palestrantes / Organização com Fotos Opcionais */}
      {memberChips.length > 0 && (
        <div
          className={`relative z-10 ml-2 px-2 py-1.5 rounded-lg border text-[8px] flex flex-wrap items-center justify-center gap-1.5 ${
            isDarkStyle
              ? 'bg-emerald-950/70 border-emerald-700/60 text-emerald-100'
              : 'bg-emerald-50/85 border-emerald-200/80 text-slate-700'
          }`}
        >
          {memberChips.map((person) => (
            <span
              key={person.id}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-white/80 dark:bg-slate-900/70 text-slate-800 dark:text-slate-100 border border-slate-200/70"
            >
              {tpl.showMemberPhotos !== false && person.avatar && (
                <img
                  src={person.avatar}
                  alt={person.name}
                  className="w-3.5 h-3.5 rounded-full object-cover"
                />
              )}
              <strong>{person.name}</strong>
              {person.role && <span className="opacity-70">({person.role})</span>}
            </span>
          ))}
        </div>
      )}

      {/* Assinaturas Reais + Código + Link de Incentivo THOTH */}
      <div className="relative z-10 space-y-1 pl-2">
        {activeSignatories.length > 0 && (
          <div className="flex items-end justify-center gap-4">
            {activeSignatories.map((sig) => (
              <div key={sig.id} className="flex flex-col items-center min-w-[72px]">
                {sig.signatureDataUrl && (
                  <img
                    src={sig.signatureDataUrl}
                    alt={sig.name}
                    className="h-7 max-w-[82px] object-contain -mb-1"
                  />
                )}
                <div className="w-20 h-px bg-slate-400/70 mb-0.5" />
                <p className="text-[8.5px] font-bold leading-tight">{sig.name}</p>
                {sig.role && <p className="text-[7px] opacity-70 leading-tight">{sig.role}</p>}
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-1 text-[7px] opacity-70">
          {tpl.showVerificationCode !== false ? (
            <span className="font-mono">{verificationCode || 'THOTH-VERIFICADO'}</span>
          ) : (
            <span />
          )}
          {tpl.showPlatformLink !== false && (
            <span
              className="font-bold"
              style={{ color: isDarkStyle ? '#34d399' : accent }}
            >
              Participe do THOTH →
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

export default CertificateDocumentView;
