import React, { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ExternalLink, X, Megaphone } from 'lucide-react';
import { doc, updateDoc, increment } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../contexts/AuthContext';
import { getActiveAdCampaignsCached } from '../../modules/admin/ad-campaigns.cache';
import {
  AdCampaign,
  AdPlacement,
  resolveAdFormat,
  selectEligibleCampaigns,
  shouldDisplayCampaignNow,
  validateAdUrl,
} from '../../modules/admin/marketing.utils';
import {
  consumeAdLoadCheck,
  markAdDismissed,
  markAdShown,
} from '../../modules/admin/ad-frequency.storage';
import FeedNativeAdCard from './FeedNativeAdCard';

interface PlatformAdSlotProps {
  placement: AdPlacement;
  className?: string;
}

/**
 * Renderizador ao vivo de anúncios gerenciados pelo Thoth Ads Studio.
 * Diferencia automaticamente o layout pelo placement e formato (nativo, hero, compacto, sidebar, vídeo),
 * respeita limite de frequência por sessão e contabiliza impressões, cliques e dispensas reais.
 */
const PlatformAdSlot: React.FC<PlatformAdSlotProps> = ({ placement, className = '' }) => {
  const navigate = useNavigate();
  const { user, userProfile } = useAuth();
  const [campaign, setCampaign] = useState<AdCampaign | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : false
  );
  const trackedRef = useRef<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = (e: MediaQueryListEvent) => setIsMobileViewport(e.matches);
    setIsMobileViewport(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    let mounted = true;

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
        // Aplica algoritmo configurável de frequência/recorrência
        const visible = eligible.find((c) => {
          const rec = consumeAdLoadCheck(c.id);
          return shouldDisplayCampaignNow(c, rec);
        });
        setCampaign(visible || null);
      } catch {
        // Silencioso caso não haja campanhas ou índice
      }
    }, 0);

    return () => {
      mounted = false;
      window.clearTimeout(scheduleId);
    };
  }, [placement, user?.uid, userProfile?.username, userProfile?.role, userProfile?.university, userProfile?.course]);

  // Registra exibição real e impressão no Firestore
  useEffect(() => {
    if (!campaign || dismissed || trackedRef.current === campaign.id) return;
    trackedRef.current = campaign.id;
    markAdShown(campaign.id);
    updateDoc(doc(db, 'adCampaigns', campaign.id), {
      impressions: increment(1),
    }).catch(() => {});
  }, [campaign, dismissed]);

  if (!campaign || dismissed) return null;

  const handleDismiss = () => {
    markAdDismissed(campaign.id);
    setDismissed(true);
    updateDoc(doc(db, 'adCampaigns', campaign.id), {
      dismissals: increment(1),
    }).catch(() => {});
  };

  const handleCtaClick = () => {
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

  const resolvedFormat = resolveAdFormat(campaign);
  const accent = campaign.accentColor || '#006c55';
  const canDismiss = campaign.dismissible !== false;
  const showBadge = campaign.showBadge !== false;
  const showHeadline = campaign.showHeadline !== false;
  const showDescription = campaign.showDescription !== false;
  const showImage = campaign.showImage !== false;
  const showCta = campaign.showCta !== false;
  const deviceCfg = isMobileViewport ? campaign.mobileStyle : campaign.desktopStyle;
  const effFullBleed = deviceCfg?.fullBleed ?? campaign.fullBleed ?? false;
  const effBorderRadius = deviceCfg?.borderRadius ?? campaign.borderRadius ?? 'xl';
  const effMarginY = deviceCfg?.marginY ?? campaign.marginY ?? 'none';
  const effImageHeight = deviceCfg?.imageHeight ?? campaign.imageHeight ?? 'medium';
  const effImageOnly = deviceCfg?.imageOnly ?? campaign.imageOnly ?? false;

  const radiusClass =
    effBorderRadius === 'none'
      ? 'rounded-none'
      : effBorderRadius === 'md'
      ? 'rounded-xl'
      : 'rounded-[20px]';
  const marginYClass =
    effMarginY === 'md' ? 'my-4' : effMarginY === 'sm' ? 'my-2' : 'my-0';
  const fullBleedClass = effFullBleed
    ? 'w-screen left-1/2 -translate-x-1/2 border-x-0'
    : '';
  const heightClass =
    effImageHeight === 'compact'
      ? 'h-[120px] sm:h-[150px] object-cover'
      : effImageHeight === 'tall'
      ? 'h-[260px] sm:h-[340px] object-cover'
      : effImageHeight === 'auto'
      ? 'h-auto object-contain'
      : 'max-h-[240px] object-cover';

  // Modo Banner de Imagem Pura (em card OU full-bleed de canto a canto sem bordas laterais)
  if (effImageOnly && showImage && campaign.imageUrl) {
    const wrapperClass = effFullBleed
      ? `relative w-screen left-1/2 -translate-x-1/2 ${radiusClass} ${marginYClass} overflow-hidden group ${className}`
      : `relative ${radiusClass} ${marginYClass} overflow-hidden border border-white/60 dark:border-white/10 shadow-sm hover:shadow-md transition-all group ${className}`;

    return (
      <div className={wrapperClass}>
        <button
          type="button"
          onClick={handleCtaClick}
          className="block w-full text-left focus:outline-none"
          aria-label={campaign.headline || campaign.name}
        >
          <img
            src={campaign.imageUrl}
            alt={campaign.headline || campaign.name}
            loading="lazy"
            className={`w-full ${heightClass} group-hover:scale-[1.008] transition-transform duration-300`}
          />
        </button>
        {showBadge && (
          <span
            className="absolute top-2.5 left-3 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider text-white shadow-sm backdrop-blur-md"
            style={{ backgroundColor: accent }}
          >
            {campaign.badgeText || 'Patrocinado'}
          </span>
        )}
        {canDismiss && (
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Ocultar anúncio"
            className="absolute top-2.5 right-3 w-7 h-7 rounded-full bg-black/50 backdrop-blur-md text-white hover:bg-black/75 flex items-center justify-center transition-colors"
          >
            <X size={13} />
          </button>
        )}
      </div>
    );
  }

  // Formato nativo de feed ou vídeo em feed -> usa FeedNativeAdCard
  if (
    resolvedFormat === 'native_feed' ||
    placement === 'feed_sponsored' ||
    (resolvedFormat === 'video_card' && campaign.videoUrl)
  ) {
    return (
      <FeedNativeAdCard
        campaign={campaign}
        onCtaClick={handleCtaClick}
        onDismiss={canDismiss ? handleDismiss : undefined}
        className={className}
      />
    );
  }

  // Formato Sidebar Card (vertical compacto)
  if (resolvedFormat === 'sidebar_card' || placement === 'sidebar_card') {
    return (
      <div
        className={`relative liquid-glass rounded-[20px] overflow-hidden border border-white/60 dark:border-white/10 shadow-sm ${className}`}
      >
        {showImage && campaign.imageUrl && (
          <div className="h-32 w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
            <img
              src={campaign.imageUrl}
              alt={campaign.headline || campaign.name}
              loading="lazy"
              className="w-full h-full object-cover"
            />
          </div>
        )}
        <div className="p-3.5 space-y-2">
          {(showBadge || canDismiss) && (
            <div className="flex items-center justify-between gap-2">
              {showBadge ? (
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider text-white"
                  style={{ backgroundColor: accent }}
                >
                  <Megaphone size={9} />
                  {campaign.badgeText || 'Patrocinado'}
                </span>
              ) : (
                <span />
              )}
              {canDismiss && (
                <button
                  type="button"
                  onClick={handleDismiss}
                  aria-label="Ocultar anúncio"
                  className="w-6 h-6 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white flex items-center justify-center"
                >
                  <X size={12} />
                </button>
              )}
            </div>
          )}
          {showHeadline && campaign.headline && (
            <h4 className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
              {campaign.headline}
            </h4>
          )}
          {showDescription && campaign.description && (
            <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2">
              {campaign.description}
            </p>
          )}
          {showCta && (
            <button
              type="button"
              onClick={handleCtaClick}
              className="w-full h-8 rounded-xl text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm hover:opacity-95 transition-opacity"
              style={{ backgroundColor: accent }}
            >
              <span>{campaign.ctaLabel || 'Saiba mais'}</span>
              <ExternalLink size={11} />
            </button>
          )}
        </div>
      </div>
    );
  }

  // Padrão Hero / Compact / Service / Institutional Banner
  return (
    <div
      className={`relative liquid-glass ${radiusClass} ${marginYClass} ${fullBleedClass} overflow-hidden border border-white/60 dark:border-white/10 shadow-sm hover:shadow-md transition-all duration-300 ${className}`}
    >
      <div className="flex flex-col sm:flex-row items-stretch">
        {showImage && campaign.imageUrl && (
          <div className="sm:w-44 h-28 sm:h-auto shrink-0 overflow-hidden bg-slate-100 dark:bg-slate-800">
            <img
              src={campaign.imageUrl}
              alt={campaign.headline || campaign.name}
              loading="lazy"
              className="w-full h-full object-cover"
            />
          </div>
        )}

        <div className="flex-1 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            {(showBadge || campaign.advertiser) && (
              <div className="flex items-center gap-2">
                {showBadge && (
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider text-white"
                    style={{ backgroundColor: accent }}
                  >
                    <Megaphone size={9} />
                    {campaign.badgeText || 'Patrocinado'}
                  </span>
                )}
                {campaign.advertiser && (
                  <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    {campaign.advertiser}
                  </span>
                )}
              </div>
            )}
            {showHeadline && campaign.headline && (
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                {campaign.headline}
              </h4>
            )}
            {showDescription && campaign.description && (
              <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                {campaign.description}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {showCta && (
              <button
                type="button"
                onClick={handleCtaClick}
                className="h-9 px-4 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm hover:opacity-95 transition-opacity"
                style={{ backgroundColor: accent }}
              >
                <span>{campaign.ctaLabel || 'Saiba mais'}</span>
                <ExternalLink size={12} />
              </button>
            )}
            {canDismiss && (
              <button
                type="button"
                onClick={handleDismiss}
                aria-label="Ocultar anúncio"
                className="w-8 h-8 rounded-xl bg-slate-100/80 dark:bg-white/10 text-slate-400 hover:text-slate-700 dark:hover:text-white flex items-center justify-center transition-colors"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default PlatformAdSlot;
