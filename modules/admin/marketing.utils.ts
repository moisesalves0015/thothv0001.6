export type AdPlacement =
  | 'home_banner'
  | 'feed_sponsored'
  | 'sidebar_card'
  | 'printshop_banner'
  | 'global_bar';

export type AdStatus = 'active' | 'paused' | 'scheduled' | 'ended' | 'draft';

export interface AdCampaign {
  id: string;
  name: string;
  advertiser: string;
  badgeText: string;
  headline: string;
  description: string;
  ctaLabel: string;
  destinationUrl: string;
  imageUrl?: string;
  accentColor?: string;
  placement: AdPlacement;
  status: AdStatus;
  priority: number; // 1..10
  targeting: {
    roles: Array<'all' | 'Estudante' | 'Professor'>;
    universities: string[]; // vazio = todas
    courses: string[]; // vazio = todos
  };
  schedule: {
    startAt?: number | null;
    endAt?: number | null;
  };
  budget: {
    totalBRL: number;
    maxImpressions?: number | null;
  };
  impressions: number;
  clicks: number;
  createdAt: number;
  updatedAt?: number;
  createdBy?: string;
}

export interface AdViewerContext {
  role?: string;
  university?: string;
  course?: string;
}

export interface MarketingSummary {
  totalCampaigns: number;
  activeCampaigns: number;
  pausedCampaigns: number;
  totalImpressions: number;
  totalClicks: number;
  averageCtr: number;
  totalBudgetBRL: number;
}

/**
 * Calcula CTR (%) com proteção contra divisão por zero.
 */
export function calculateCtr(impressions: number, clicks: number): number {
  const imp = Math.max(0, Number(impressions) || 0);
  const clk = Math.max(0, Number(clicks) || 0);
  if (imp === 0) return 0;
  return Number(((clk / imp) * 100).toFixed(2));
}

/**
 * Verifica se uma campanha está elegível para exibição para um determinado posicionamento,
 * horário atual e perfil do usuário (targeting estilo Meta Ads).
 */
export function isCampaignEligible(
  campaign: AdCampaign,
  placement: AdPlacement,
  viewer: AdViewerContext = {},
  nowMs = Date.now()
): boolean {
  if (campaign.status !== 'active') return false;
  if (campaign.placement !== placement) return false;

  // Janela de agendamento
  if (campaign.schedule?.startAt && nowMs < campaign.schedule.startAt) return false;
  if (campaign.schedule?.endAt && nowMs > campaign.schedule.endAt) return false;

  // Limite de impressões (cap)
  const maxImp = campaign.budget?.maxImpressions;
  if (typeof maxImp === 'number' && maxImp > 0 && (campaign.impressions || 0) >= maxImp) {
    return false;
  }

  // Segmentação por papel
  const targetRoles = campaign.targeting?.roles || ['all'];
  if (!targetRoles.includes('all')) {
    const viewerRole = (viewer.role || 'Estudante').trim().toLowerCase();
    const roleMatch = targetRoles.some((r) => r.toLowerCase() === viewerRole);
    if (!roleMatch) return false;
  }

  // Segmentação por universidade
  const targetUnis = (campaign.targeting?.universities || [])
    .map((u) => u.trim().toLowerCase())
    .filter(Boolean);
  if (targetUnis.length > 0) {
    const viewerUni = (viewer.university || '').trim().toLowerCase();
    if (!viewerUni || !targetUnis.some((u) => viewerUni.includes(u))) {
      return false;
    }
  }

  // Segmentação por curso
  const targetCourses = (campaign.targeting?.courses || [])
    .map((c) => c.trim().toLowerCase())
    .filter(Boolean);
  if (targetCourses.length > 0) {
    const viewerCourse = (viewer.course || '').trim().toLowerCase();
    if (!viewerCourse || !targetCourses.some((c) => viewerCourse.includes(c))) {
      return false;
    }
  }

  return true;
}

/**
 * Seleciona campanhas elegíveis ordenadas por prioridade decrescente e recência.
 */
export function selectEligibleCampaigns(
  campaigns: AdCampaign[],
  placement: AdPlacement,
  viewer: AdViewerContext = {},
  nowMs = Date.now()
): AdCampaign[] {
  return campaigns
    .filter((c) => isCampaignEligible(c, placement, viewer, nowMs))
    .sort((a, b) => {
      const prioDiff = (b.priority || 1) - (a.priority || 1);
      if (prioDiff !== 0) return prioDiff;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
}

/**
 * Calcula métricas consolidadas do gerenciador de anúncios.
 */
export function computeMarketingSummary(campaigns: AdCampaign[]): MarketingSummary {
  let activeCampaigns = 0;
  let pausedCampaigns = 0;
  let totalImpressions = 0;
  let totalClicks = 0;
  let totalBudgetBRL = 0;

  for (const c of campaigns) {
    if (c.status === 'active') activeCampaigns++;
    else if (c.status === 'paused') pausedCampaigns++;
    totalImpressions += Math.max(0, Number(c.impressions) || 0);
    totalClicks += Math.max(0, Number(c.clicks) || 0);
    totalBudgetBRL += Math.max(0, Number(c.budget?.totalBRL) || 0);
  }

  return {
    totalCampaigns: campaigns.length,
    activeCampaigns,
    pausedCampaigns,
    totalImpressions,
    totalClicks,
    averageCtr: calculateCtr(totalImpressions, totalClicks),
    totalBudgetBRL: Number(totalBudgetBRL.toFixed(2)),
  };
}
