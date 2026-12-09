import React, { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ExternalLink, X } from 'lucide-react';
import {
  collection,
  query,
  where,
  getDocs,
  doc,
  updateDoc,
  increment,
} from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../contexts/AuthContext';
import {
  AdCampaign,
  AdPlacement,
  selectEligibleCampaigns,
} from '../../modules/admin/marketing.utils';

interface PlatformAdSlotProps {
  placement: AdPlacement;
  className?: string;
}

/**
 * Renderizador ao vivo de banners e anúncios internos gerenciados pelo Thoth Ads Studio.
 * Seleciona campanhas elegíveis por posicionamento/segmentação e contabiliza impressões e cliques reais.
 */
const PlatformAdSlot: React.FC<PlatformAdSlotProps> = ({ placement, className = '' }) => {
  const navigate = useNavigate();
  const { userProfile } = useAuth();
  const [campaign, setCampaign] = useState<AdCampaign | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const trackedRef = useRef<string | null>(null);

  useEffect(() => {
    let mounted = true;

    const loadCampaign = async () => {
      try {
        const snap = await getDocs(
          query(
            collection(db, 'adCampaigns'),
            where('status', '==', 'active'),
            where('placement', '==', placement)
          )
        );
        if (!mounted) return;
        const all = snap.docs.map((d) => ({ id: d.id, ...d.data() } as AdCampaign));
        const eligible = selectEligibleCampaigns(all, placement, {
          role: userProfile?.role,
          university: userProfile?.university,
          course: userProfile?.course,
        });
        setCampaign(eligible[0] || null);
      } catch {
        // Silencioso caso não haja campanhas ou índice
      }
    };

    loadCampaign();
    return () => {
      mounted = false;
    };
  }, [placement, userProfile?.role, userProfile?.university, userProfile?.course]);

  // Registra 1 impressão por sessão por campanha
  useEffect(() => {
    if (!campaign || dismissed || trackedRef.current === campaign.id) return;
    const sessionKey = `thoth_ad_imp_${campaign.id}`;
    if (sessionStorage.getItem(sessionKey)) {
      trackedRef.current = campaign.id;
      return;
    }
    trackedRef.current = campaign.id;
    sessionStorage.setItem(sessionKey, '1');
    updateDoc(doc(db, 'adCampaigns', campaign.id), {
      impressions: increment(1),
    }).catch(() => {});
  }, [campaign, dismissed]);

  if (!campaign || dismissed) return null;

  const handleCtaClick = () => {
    updateDoc(doc(db, 'adCampaigns', campaign.id), {
      clicks: increment(1),
    }).catch(() => {});

    const dest = (campaign.destinationUrl || '').trim();
    if (!dest) return;
    if (/^https?:\/\//i.test(dest)) {
      window.open(dest, '_blank', 'noopener,noreferrer');
    } else {
      navigate(dest.startsWith('/') ? dest : `/${dest}`);
    }
  };

  const accent = campaign.accentColor || '#006c55';

  return (
    <div
      className={`relative liquid-glass rounded-[20px] overflow-hidden border border-white/60 dark:border-white/10 shadow-sm ${className}`}
    >
      <div className="flex flex-col sm:flex-row items-stretch">
        {campaign.imageUrl && (
          <div className="sm:w-44 h-28 sm:h-auto shrink-0 overflow-hidden bg-slate-100 dark:bg-slate-800">
            <img
              src={campaign.imageUrl}
              alt={campaign.headline}
              className="w-full h-full object-cover"
            />
          </div>
        )}

        <div className="flex-1 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2">
              <span
                className="px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider text-white"
                style={{ backgroundColor: accent }}
              >
                {campaign.badgeText || 'Patrocinado'}
              </span>
              <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 truncate">
                {campaign.advertiser}
              </span>
            </div>
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
              {campaign.headline}
            </h4>
            {campaign.description && (
              <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                {campaign.description}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCtaClick}
              className="h-9 px-4 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm hover:opacity-95 transition-opacity"
              style={{ backgroundColor: accent }}
            >
              <span>{campaign.ctaLabel || 'Saiba mais'}</span>
              <ExternalLink size={12} />
            </button>
            <button
              type="button"
              onClick={() => setDismissed(true)}
              aria-label="Ocultar anúncio"
              className="w-8 h-8 rounded-xl bg-slate-100/80 dark:bg-white/10 text-slate-400 hover:text-slate-700 dark:hover:text-white flex items-center justify-center transition-colors"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PlatformAdSlot;
