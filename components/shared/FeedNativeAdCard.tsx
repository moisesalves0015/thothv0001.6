import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, X, Volume2, VolumeX, Play, Pause, Megaphone } from 'lucide-react';
import type { AdCampaign } from '../../modules/admin/marketing.utils';

interface FeedNativeAdCardProps {
  campaign: AdCampaign;
  onCtaClick?: () => void;
  onDismiss?: () => void;
  previewMode?: boolean;
  className?: string;
}

/**
 * Anúncio nativo integrado ao feed (PostCard-like), mantendo identificação clara de "Patrocinado",
 * suporte a imagem e vídeo silencioso com pausa automática fora da tela e respeito a prefers-reduced-motion.
 */
const FeedNativeAdCard: React.FC<FeedNativeAdCardProps> = ({
  campaign,
  onCtaClick,
  onDismiss,
  previewMode = false,
  className = '',
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [muted, setMuted] = useState(true);
  const [playing, setPlaying] = useState(false);

  const accent = campaign.accentColor || '#006c55';
  const hasVideo = Boolean(campaign.videoUrl?.trim());

  // Pausa automática quando fora da viewport e respeita prefers-reduced-motion
  useEffect(() => {
    if (!hasVideo || !videoRef.current || !containerRef.current) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      videoRef.current.pause();
      setPlaying(false);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!videoRef.current) return;
        if (entry.isIntersecting) {
          videoRef.current
            .play()
            .then(() => setPlaying(true))
            .catch(() => setPlaying(false));
        } else {
          videoRef.current.pause();
          setPlaying(false);
        }
      },
      { threshold: 0.45 }
    );

    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [hasVideo]);

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (videoRef.current.paused) {
      videoRef.current
        .play()
        .then(() => setPlaying(true))
        .catch(() => {});
    } else {
      videoRef.current.pause();
      setPlaying(false);
    }
  };

  const toggleMute = () => {
    if (!videoRef.current) return;
    videoRef.current.muted = !muted;
    setMuted(!muted);
  };

  const initials = (campaign.advertiser || 'TH')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  return (
    <article
      ref={containerRef}
      aria-label={`Anúncio patrocinado: ${campaign.headline}`}
      className={`liquid-glass rounded-[24px] border border-white/60 dark:border-white/10 shadow-sm hover:shadow-md transition-all duration-300 overflow-hidden ${className}`}
    >
      {/* Cabeçalho estilo PostCard */}
      <div className="px-4 pt-4 pb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {campaign.advertiserAvatar ? (
            <img
              src={campaign.advertiserAvatar}
              alt={campaign.advertiser}
              className="w-10 h-10 rounded-full object-cover border border-white/60 dark:border-white/10 shrink-0"
              loading="lazy"
            />
          ) : (
            <div
              className="w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0 shadow-sm"
              style={{ backgroundColor: accent }}
            >
              {initials}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[13.5px] font-semibold text-slate-900 dark:text-white truncate">
                {campaign.advertiser || 'Thoth Parceiros'}
              </span>
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-bold uppercase tracking-wider text-white"
                style={{ backgroundColor: accent }}
              >
                <Megaphone size={9} />
                {campaign.badgeText || 'Patrocinado'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Conteúdo publicitário · Thoth Ads
            </p>
          </div>
        </div>

        {onDismiss && !previewMode && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Ocultar anúncio"
            title="Ocultar anúncio"
            className="w-8 h-8 rounded-xl bg-slate-100/80 dark:bg-white/10 text-slate-400 hover:text-slate-700 dark:hover:text-white flex items-center justify-center transition-colors shrink-0"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {/* Corpo textual */}
      <div className="px-4 pb-3 space-y-1.5">
        <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white leading-snug">
          {campaign.headline || 'Título do anúncio'}
        </h3>
        {campaign.description && (
          <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
            {campaign.description}
          </p>
        )}
      </div>

      {/* Mídia: Vídeo (silencioso + controles) ou Imagem */}
      {hasVideo ? (
        <div className="relative bg-slate-950 aspect-video w-full overflow-hidden">
          <video
            ref={videoRef}
            src={campaign.videoUrl}
            poster={campaign.posterUrl || campaign.imageUrl}
            muted={muted}
            playsInline
            loop
            preload="metadata"
            className="w-full h-full object-cover"
          />
          <div className="absolute bottom-3 right-3 flex items-center gap-1.5">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? 'Pausar vídeo' : 'Reproduzir vídeo'}
              className="w-8 h-8 rounded-full bg-black/60 backdrop-blur-md text-white flex items-center justify-center hover:bg-black/80 transition-colors"
            >
              {playing ? <Pause size={13} /> : <Play size={13} />}
            </button>
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Ativar áudio' : 'Silenciar vídeo'}
              className="w-8 h-8 rounded-full bg-black/60 backdrop-blur-md text-white flex items-center justify-center hover:bg-black/80 transition-colors"
            >
              {muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
            </button>
          </div>
        </div>
      ) : campaign.imageUrl ? (
        <div className="w-full max-h-[320px] overflow-hidden bg-slate-100 dark:bg-slate-800/60">
          <img
            src={campaign.imageUrl}
            alt={campaign.headline}
            loading="lazy"
            className="w-full h-full object-cover"
          />
        </div>
      ) : null}

      {/* Rodapé CTA */}
      <div className="px-4 py-3 bg-slate-50/70 dark:bg-white/[0.03] border-t border-slate-200/60 dark:border-white/10 flex items-center justify-between gap-3">
        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
          {campaign.destinationUrl || 'thoth.edu'}
        </span>
        <button
          type="button"
          onClick={previewMode ? undefined : onCtaClick}
          className="h-9 px-4 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm hover:opacity-95 transition-opacity shrink-0"
          style={{ backgroundColor: accent }}
        >
          <span>{campaign.ctaLabel || 'Saiba mais'}</span>
          <ExternalLink size={12} />
        </button>
      </div>
    </article>
  );
};

export default FeedNativeAdCard;
