import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ExternalLink, Megaphone, X } from 'lucide-react';
import { doc, updateDoc, increment } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../contexts/AuthContext';
import { getActiveAdCampaignsCached } from '../../modules/admin/ad-campaigns.cache';
import {
  AdCampaign,
  AdPlacement,
  selectEligibleCampaigns,
  shouldDisplayCampaignNow,
  validateAdUrl,
} from '../../modules/admin/marketing.utils';
import {
  consumeAdLoadCheck,
  markAdDismissed,
  markAdShown,
} from '../../modules/admin/ad-frequency.storage';

interface BoxOverlayAdProps {
  placement: AdPlacement;
  previewCampaign?: AdCampaign | null;
  previewMode?: boolean;
  className?: string;
}

/**
 * Anúncio de sobreposição dentro de uma caixa específica (Box Takeover):
 * - Cobre a caixa escolhida com animação dinâmica de entrada/saída
 * - Exibe contagem regressiva circular SVG que se transforma no botão X ao zerar
 * - Registra impressões, cliques e dispensas reais no Firestore
 */
const REVEAL_DELAY_MS = 2000;
const DEFAULT_COUNTDOWN_SECONDS = 10;

const BoxOverlayAd: React.FC<BoxOverlayAdProps> = ({
  placement,
  previewCampaign = null,
  previewMode = false,
  className = '',
}) => {
  const navigate = useNavigate();
  const { user, userProfile } = useAuth();
  const [campaign, setCampaign] = useState<AdCampaign | null>(previewCampaign);
  const [dismissed, setDismissed] = useState(false);
  const [hasEnteredViewport, setHasEnteredViewport] = useState(previewMode);
  const [isRevealed, setIsRevealed] = useState(previewMode);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const trackedRef = useRef<string | null>(null);

  const totalSeconds = Math.max(
    DEFAULT_COUNTDOWN_SECONDS,
    Math.min(30, Number(campaign?.countdownSeconds) || DEFAULT_COUNTDOWN_SECONDS)
  );
  const [remainingMs, setRemainingMs] = useState(totalSeconds * 1000);

  // Detecta quando a caixa entra na tela via scroll (mantendo a caixa 100% visível antes da entrada)
  useEffect(() => {
    if (previewMode) {
      setHasEnteredViewport(true);
      setIsRevealed(true);
      return;
    }
    if (!campaign || dismissed) {
      setHasEnteredViewport(false);
      setIsRevealed(false);
      return;
    }
    const el = sentinelRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setHasEnteredViewport(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.3);
        setHasEnteredViewport(visible);
      },
      { threshold: [0, 0.3, 0.5] }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [campaign?.id, dismissed, previewMode]);

  // Aguarda 2 segundos com a caixa visível na tela para o usuário identificar a caixa antes do anúncio surgir do centro
  useEffect(() => {
    if (previewMode) {
      setIsRevealed(true);
      return;
    }
    if (!campaign || dismissed || isRevealed || !hasEnteredViewport) return;

    const revealTimer = window.setTimeout(() => {
      setIsRevealed(true);
    }, REVEAL_DELAY_MS);

    return () => window.clearTimeout(revealTimer);
  }, [campaign?.id, dismissed, hasEnteredViewport, isRevealed, previewMode]);

  useEffect(() => {
    if (previewMode) {
      setCampaign(previewCampaign);
      setDismissed(false);
      return;
    }

    let mounted = true;
    // Adia a busca do anúncio para o próximo tick para nunca competir com o carregamento
    // principal do conteúdo da caixa (Feed, Conexões, Impressões, Lembretes, Eventos, Disciplinas)
    const scheduleId = window.setTimeout(async () => {
      try {
        const all = await getActiveAdCampaignsCached();
        if (!mounted) return;
        const eligible = selectEligibleCampaigns(all, placement, {
          uid: user?.uid,
          username: userProfile?.username,
          role: userProfile?.role,
          university: userProfile?.university,
          course: userProfile?.course,
        });
        const visible = eligible.find((c) => {
          const rec = consumeAdLoadCheck(c.id);
          return shouldDisplayCampaignNow(c, rec);
        });
        setCampaign(visible || null);
      } catch {
        // silencioso
      }
    }, 0);

    return () => {
      mounted = false;
      window.clearTimeout(scheduleId);
    };
  }, [placement, previewMode, previewCampaign, user?.uid, userProfile?.username, userProfile?.role, userProfile?.university, userProfile?.course]);

  // Reinicia contagem de 10s apenas quando o anúncio efetivamente surge (após 2s de scroll na caixa)
  useEffect(() => {
    if (!campaign || dismissed) return;
    const durMs =
      Math.max(
        DEFAULT_COUNTDOWN_SECONDS,
        Math.min(30, Number(campaign.countdownSeconds) || DEFAULT_COUNTDOWN_SECONDS)
      ) * 1000;
    setRemainingMs(durMs);

    if (!isRevealed) return;

    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const left = Math.max(0, durMs - elapsed);
      setRemainingMs(left);
      if (left <= 0) {
        window.clearInterval(timer);
      }
    }, 100);

    return () => window.clearInterval(timer);
  }, [campaign?.id, campaign?.countdownSeconds, dismissed, isRevealed]);

  // Registra exibição real e impressão no Firestore apenas quando o anúncio surge de fato na tela
  useEffect(() => {
    if (previewMode || !campaign || dismissed || !isRevealed || trackedRef.current === campaign.id) return;
    trackedRef.current = campaign.id;
    markAdShown(campaign.id);
    updateDoc(doc(db, 'adCampaigns', campaign.id), {
      impressions: increment(1),
    }).catch(() => {});
  }, [campaign, dismissed, previewMode, isRevealed]);

  const canCloseNow = remainingMs <= 0;
  const remainingSec = Math.ceil(remainingMs / 1000);
  const progressRatio = 1 - remainingMs / (totalSeconds * 1000);
  const circumference = 2 * Math.PI * 14;
  const strokeDashoffset = circumference * (1 - Math.min(1, Math.max(0, progressRatio)));

  const handleClose = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!canCloseNow) return;
    if (!previewMode && campaign) {
      markAdDismissed(campaign.id);
      updateDoc(doc(db, 'adCampaigns', campaign.id), {
        dismissals: increment(1),
      }).catch(() => {});
    }
    setDismissed(true);
  };

  const handleCtaClick = () => {
    if (previewMode || !campaign) return;
    updateDoc(doc(db, 'adCampaigns', campaign.id), {
      clicks: increment(1),
    }).catch(() => {});
    const dest = (campaign.destinationUrl || '').trim();
    if (!dest || !validateAdUrl(dest, true)) return;
    if (/^https?:\/\//i.test(dest)) {
      window.open(dest, '_blank', 'noopener,noreferrer');
    } else {
      navigate(dest.startsWith('/') ? dest : `/${dest}`);
    }
  };

  const accent = campaign?.accentColor || '#006c55';
  const showBadge = campaign?.showBadge !== false;
  const showHeadline = campaign?.showHeadline !== false;
  const showDescription = campaign?.showDescription !== false;
  const showImage = campaign?.showImage !== false;
  const showCta = campaign?.showCta !== false;
  const hasTextOverlay =
    !campaign?.imageOnly &&
    ((showHeadline && Boolean(campaign?.headline)) ||
      (showDescription && Boolean(campaign?.description)) ||
      showCta);

  return (
    <>
      {/* Sentinela invisível para detectar quando a caixa entra na tela sem bloquear cliques */}
      {campaign && !dismissed && !isRevealed && (
        <div
          ref={sentinelRef}
          className="pointer-events-none absolute inset-0"
          aria-hidden="true"
        />
      )}
      <AnimatePresence>
        {campaign && !dismissed && isRevealed && (
          <motion.div
            key={campaign.id}
            initial={{ opacity: 0, scale: 0.06, borderRadius: '9999px' }}
            animate={{ opacity: 1, scale: 1, borderRadius: '24px' }}
            exit={{ opacity: 0, scale: 0.92 }}
            transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
            style={{ transformOrigin: '50% 50%' }}
            className={`absolute inset-0 z-40 rounded-[inherit] overflow-hidden bg-slate-950 select-none will-change-transform ${className}`}
          >
          {/* Imagem principal cobrindo toda a caixa */}
          <button
            type="button"
            onClick={handleCtaClick}
            className="relative w-full h-full block text-left focus:outline-none group"
            aria-label={campaign.headline || campaign.name}
          >
            {showImage && campaign.imageUrl ? (
              <img
                src={campaign.imageUrl}
                alt={campaign.headline || campaign.name}
                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-700"
              />
            ) : (
              <div
                className="w-full h-full"
                style={{
                  background: `linear-gradient(135deg, ${accent} 0%, #0f172a 100%)`,
                }}
              />
            )}

            {/* Gradiente inferior quando há texto/CTA */}
            {hasTextOverlay && (
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-slate-950/20 pointer-events-none" />
            )}

            {/* Conteúdo textual + CTA */}
            {hasTextOverlay && (
              <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 space-y-2">
                {campaign.advertiser && (
                  <p className="text-[10.5px] font-semibold uppercase tracking-widest text-emerald-300/90">
                    {campaign.advertiser}
                  </p>
                )}
                {showHeadline && campaign.headline && (
                  <h4 className="text-base sm:text-lg font-bold text-white leading-snug line-clamp-2">
                    {campaign.headline}
                  </h4>
                )}
                {showDescription && campaign.description && (
                  <p className="text-xs text-white/80 line-clamp-2 max-w-md">
                    {campaign.description}
                  </p>
                )}
                {showCta && (
                  <div className="pt-1">
                    <span
                      className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl text-white text-xs font-semibold shadow-lg"
                      style={{ backgroundColor: accent }}
                    >
                      <span>{campaign.ctaLabel || 'Saiba mais'}</span>
                      <ExternalLink size={12} />
                    </span>
                  </div>
                )}
              </div>
            )}
          </button>

          {/* Selo Patrocinado */}
          {showBadge && (
            <span
              className="absolute top-3 left-3 z-20 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[9.5px] font-bold uppercase tracking-wider text-white shadow-md backdrop-blur-md pointer-events-none"
              style={{ backgroundColor: accent }}
            >
              <Megaphone size={10} />
              {campaign.badgeText || 'Patrocinado'}
            </span>
          )}

          {/* Contagem Regressiva Circular Animada -> Botão X */}
          <div className="absolute top-3 right-3 z-20">
            <AnimatePresence mode="wait">
              {!canCloseNow ? (
                <motion.div
                  key="countdown"
                  initial={{ scale: 0.8, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.7, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  title={`Você poderá fechar em ${remainingSec}s`}
                  className="relative w-9 h-9 rounded-full bg-black/65 backdrop-blur-md flex items-center justify-center shadow-lg"
                >
                  <svg className="w-9 h-9 -rotate-90" viewBox="0 0 36 36">
                    <circle
                      cx="18"
                      cy="18"
                      r="14"
                      fill="none"
                      stroke="rgba(255,255,255,0.2)"
                      strokeWidth="2.5"
                    />
                    <circle
                      cx="18"
                      cy="18"
                      r="14"
                      fill="none"
                      stroke="#34d399"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      strokeDashoffset={strokeDashoffset}
                    />
                  </svg>
                  <span className="absolute text-[11px] font-bold text-white tabular-nums">
                    {remainingSec}
                  </span>
                </motion.div>
              ) : (
                <motion.button
                  key="close-btn"
                  type="button"
                  onClick={handleClose}
                  initial={{ scale: 0.65, rotate: -90, opacity: 0 }}
                  animate={{ scale: 1, rotate: 0, opacity: 1 }}
                  whileHover={{ scale: 1.08 }}
                  whileTap={{ scale: 0.92 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                  aria-label="Fechar anúncio"
                  className="w-9 h-9 rounded-full bg-black/75 hover:bg-black text-white border border-white/25 backdrop-blur-md flex items-center justify-center shadow-xl cursor-pointer"
                >
                  <X size={16} />
                </motion.button>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

export default BoxOverlayAd;
