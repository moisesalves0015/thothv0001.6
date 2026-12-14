export type AdPlacement =
  | 'home_banner'
  | 'home_between_feed_suggestions'
  | 'home_between_suggestions_events'
  | 'feed_sponsored'
  | 'sidebar_card'
  | 'printshop_banner'
  | 'global_bar'
  | 'connections_inline'
  | 'discipline_inline'
  | 'events_inline'
  | 'research_inline'
  | 'community_inline'
  | 'box_overlay_feed'
  | 'box_overlay_connections'
  | 'box_overlay_print'
  | 'box_overlay_reminders'
  | 'box_overlay_events'
  | 'box_overlay_disciplines';

export type AdFormat =
  | 'native_feed'
  | 'hero_banner'
  | 'compact_banner'
  | 'sidebar_card'
  | 'video_card'
  | 'institutional_card'
  | 'service_card'
  | 'sponsored_event'
  | 'sponsored_research'
  | 'box_takeover';

export type AdObjective =
  | 'awareness'
  | 'traffic'
  | 'engagement'
  | 'conversion'
  | 'institutional';

export type AdStatus = 'active' | 'paused' | 'scheduled' | 'ended' | 'draft';

export type AdDeliveryFrequency =
  | 'always'
  | 'cooldown_minutes'
  | 'every_n_loads'
  | 'once_per_session'
  | 'once_per_day'
  | 'max_per_day';

export const AD_FREQUENCY_META: Record<
  AdDeliveryFrequency,
  { label: string; short: string; description: string }
> = {
  always: {
    label: 'Sempre (todo carregamento)',
    short: 'Todo carregamento',
    description: 'Aparece em toda visita ou recarregamento da página, mesmo após o usuário fechar.',
  },
  cooldown_minutes: {
    label: 'A cada X minutos (intervalo)',
    short: 'A cada X min',
    description: 'Após ser fechado, volta a aparecer automaticamente depois do intervalo configurado.',
  },
  every_n_loads: {
    label: 'A cada N carregamentos',
    short: 'A cada N visitas',
    description: 'Aparece no 1º carregamento e repete a cada N acessos à página.',
  },
  once_per_session: {
    label: '1 vez por sessão',
    short: '1x por sessão',
    description: 'Se fechado, não volta até o usuário abrir uma nova sessão do navegador.',
  },
  once_per_day: {
    label: '1 vez por dia',
    short: '1x ao dia',
    description: 'Exibido uma vez por dia para cada usuário e renovado no dia seguinte.',
  },
  max_per_day: {
    label: 'Até X vezes por dia',
    short: 'Até Xx ao dia',
    description: 'Reaparece normalmente até atingir o limite diário definido para o usuário.',
  },
};

export interface PlacementDefinition {
  id: AdPlacement;
  label: string;
  short: string;
  description: string;
  allowedFormats: AdFormat[];
  defaultFormat: AdFormat;
  allowsVideo: boolean;
}

export interface FormatDefinition {
  id: AdFormat;
  label: string;
  description: string;
  recommendedAspectRatio: string;
  supportsVideo: boolean;
  maxHeadlineLength: number;
  maxDescriptionLength: number;
}

export const AD_PLACEMENTS_CONFIG: Record<AdPlacement, PlacementDefinition> = {
  home_banner: {
    id: 'home_banner',
    label: 'Home: Entre o Topo/Menu e o Feed',
    short: 'Home Topo',
    description: 'Fora das caixas: aparece logo abaixo do cabeçalho/utility bar e acima do Feed na Home.',
    allowedFormats: ['hero_banner', 'compact_banner', 'institutional_card', 'video_card'],
    defaultFormat: 'hero_banner',
    allowsVideo: true,
  },
  home_between_feed_suggestions: {
    id: 'home_between_feed_suggestions',
    label: 'Home: Entre o Feed e Sugestões/Impressões',
    short: 'Home Meio 1',
    description: 'Fora das caixas: aparece entre o bloco do Feed e a linha de Conexões + Histórico de Impressões.',
    allowedFormats: ['hero_banner', 'compact_banner', 'service_card', 'institutional_card', 'video_card'],
    defaultFormat: 'hero_banner',
    allowsVideo: true,
  },
  home_between_suggestions_events: {
    id: 'home_between_suggestions_events',
    label: 'Home: Entre Sugestões e Eventos/Pesquisas',
    short: 'Home Meio 2',
    description: 'Fora das caixas: aparece entre Sugestões/Impressões e a seção de Eventos, Pesquisas e Lembretes.',
    allowedFormats: ['hero_banner', 'compact_banner', 'service_card', 'sponsored_event', 'sponsored_research'],
    defaultFormat: 'compact_banner',
    allowsVideo: false,
  },
  feed_sponsored: {
    id: 'feed_sponsored',
    label: 'Home: Card Patrocinado dentro do Feed',
    short: 'Feed Nativo',
    description: 'Inserido diretamente no carrossel de cards do Feed com visual nativo e selo Patrocinado.',
    allowedFormats: ['native_feed', 'video_card', 'sponsored_event', 'sponsored_research', 'service_card'],
    defaultFormat: 'native_feed',
    allowsVideo: true,
  },
  sidebar_card: {
    id: 'sidebar_card',
    label: 'Menu Lateral (Sidebar Esquerda Desktop)',
    short: 'Sidebar',
    description: 'Card vertical compacto fixado na barra lateral esquerda (visível quando a sidebar está expandida).',
    allowedFormats: ['sidebar_card', 'compact_banner', 'institutional_card'],
    defaultFormat: 'sidebar_card',
    allowsVideo: false,
  },
  printshop_banner: {
    id: 'printshop_banner',
    label: 'Página de Gráficas (/pd): Topo da Loja',
    short: 'Gráficas',
    description: 'Aparece no topo da vitrine da gráfica parceira, acima do catálogo de serviços.',
    allowedFormats: ['service_card', 'compact_banner', 'hero_banner'],
    defaultFormat: 'service_card',
    allowsVideo: false,
  },
  global_bar: {
    id: 'global_bar',
    label: 'Faixa Global: Topo de Todas as Páginas',
    short: 'Faixa Global',
    description: 'Faixa promocional fina exibida no topo do conteúdo principal em todas as páginas.',
    allowedFormats: ['compact_banner', 'institutional_card'],
    defaultFormat: 'compact_banner',
    allowsVideo: false,
  },
  connections_inline: {
    id: 'connections_inline',
    label: 'Conexões: Entre Convites e Minhas Conexões',
    short: 'Conexões',
    description: 'Fora das caixas: aparece entre os blocos de Solicitações/Convites e a caixa Conexões & Sugestões.',
    allowedFormats: ['compact_banner', 'service_card', 'institutional_card', 'hero_banner'],
    defaultFormat: 'compact_banner',
    allowsVideo: false,
  },
  discipline_inline: {
    id: 'discipline_inline',
    label: 'Disciplinas: Topo da Página de Disciplinas',
    short: 'Disciplinas',
    description: 'Fora das caixas: aparece no topo da página /disciplinas, acima dos cards de turmas.',
    allowedFormats: ['compact_banner', 'service_card', 'institutional_card', 'hero_banner'],
    defaultFormat: 'service_card',
    allowsVideo: false,
  },
  events_inline: {
    id: 'events_inline',
    label: 'Eventos: Topo da Página de Eventos',
    short: 'Eventos',
    description: 'Fora das caixas: aparece no topo da página /eventos, acima da listagem de eventos.',
    allowedFormats: ['sponsored_event', 'hero_banner', 'compact_banner'],
    defaultFormat: 'sponsored_event',
    allowsVideo: true,
  },
  research_inline: {
    id: 'research_inline',
    label: 'Pesquisas: Topo da Página de Pesquisas',
    short: 'Pesquisas',
    description: 'Fora das caixas: aparece no topo da página /pesquisas, acima das chamadas acadêmicas.',
    allowedFormats: ['sponsored_research', 'compact_banner', 'institutional_card', 'hero_banner'],
    defaultFormat: 'sponsored_research',
    allowsVideo: false,
  },
  community_inline: {
    id: 'community_inline',
    label: 'Comunidades: Topo da Página de Comunidades',
    short: 'Comunidades',
    description: 'Fora das caixas: aparece no topo da página /comunidades, acima da lista de comunidades.',
    allowedFormats: ['compact_banner', 'institutional_card', 'service_card', 'hero_banner'],
    defaultFormat: 'compact_banner',
    allowsVideo: false,
  },
  box_overlay_feed: {
    id: 'box_overlay_feed',
    label: 'Overlay na Caixa: Feed (Home)',
    short: 'Overlay Feed',
    description: 'Sobreposto DENTRO da caixa do Feed na Home: cobre o conteúdo com contagem regressiva até liberar o X.',
    allowedFormats: ['box_takeover'],
    defaultFormat: 'box_takeover',
    allowsVideo: false,
  },
  box_overlay_connections: {
    id: 'box_overlay_connections',
    label: 'Overlay na Caixa: Sugestões de Conexões (Home)',
    short: 'Overlay Conexões',
    description: 'Sobreposto DENTRO da caixa de Sugestões de Conexões na Home com contagem regressiva até liberar o X.',
    allowedFormats: ['box_takeover'],
    defaultFormat: 'box_takeover',
    allowsVideo: false,
  },
  box_overlay_print: {
    id: 'box_overlay_print',
    label: 'Overlay na Caixa: Impressões (Home)',
    short: 'Overlay Impressões',
    description: 'Sobreposto DENTRO da caixa de Histórico de Impressões na Home com contagem regressiva até liberar o X.',
    allowedFormats: ['box_takeover'],
    defaultFormat: 'box_takeover',
    allowsVideo: false,
  },
  box_overlay_reminders: {
    id: 'box_overlay_reminders',
    label: 'Overlay na Caixa: Lembretes (Home)',
    short: 'Overlay Lembretes',
    description: 'Sobreposto DENTRO da caixa de Lembretes na Home com contagem regressiva até liberar o X.',
    allowedFormats: ['box_takeover'],
    defaultFormat: 'box_takeover',
    allowsVideo: false,
  },
  box_overlay_events: {
    id: 'box_overlay_events',
    label: 'Overlay na Caixa: Agenda de Eventos (/eventos)',
    short: 'Overlay Eventos',
    description: 'Sobreposto DENTRO da caixa principal da página de Eventos com contagem regressiva até liberar o X.',
    allowedFormats: ['box_takeover'],
    defaultFormat: 'box_takeover',
    allowsVideo: false,
  },
  box_overlay_disciplines: {
    id: 'box_overlay_disciplines',
    label: 'Overlay na Caixa: Minhas Disciplinas (/disciplinas)',
    short: 'Overlay Disciplinas',
    description: 'Sobreposto DENTRO da caixa de Disciplinas com contagem regressiva até liberar o X.',
    allowedFormats: ['box_takeover'],
    defaultFormat: 'box_takeover',
    allowsVideo: false,
  },
};

export const AD_FORMATS_CONFIG: Record<AdFormat, FormatDefinition> = {
  native_feed: {
    id: 'native_feed',
    label: 'Card Nativo do Feed',
    description: 'Visual integrado ao PostCard com selo Patrocinado claro.',
    recommendedAspectRatio: '16:9 ou 4:3',
    supportsVideo: true,
    maxHeadlineLength: 90,
    maxDescriptionLength: 220,
  },
  hero_banner: {
    id: 'hero_banner',
    label: 'Banner de Destaque (Hero)',
    description: 'Banner horizontal amplo com mídia e CTA em evidência.',
    recommendedAspectRatio: '16:5',
    supportsVideo: true,
    maxHeadlineLength: 80,
    maxDescriptionLength: 180,
  },
  compact_banner: {
    id: 'compact_banner',
    label: 'Banner Compacto',
    description: 'Faixa discreta e limpa para espaços enxutos.',
    recommendedAspectRatio: '4:1',
    supportsVideo: false,
    maxHeadlineLength: 70,
    maxDescriptionLength: 140,
  },
  sidebar_card: {
    id: 'sidebar_card',
    label: 'Card Lateral',
    description: 'Formato vertical compacto para barra lateral.',
    recommendedAspectRatio: '4:3',
    supportsVideo: false,
    maxHeadlineLength: 60,
    maxDescriptionLength: 120,
  },
  video_card: {
    id: 'video_card',
    label: 'Card com Vídeo',
    description: 'Vídeo silencioso com controles acessíveis e poster fallback.',
    recommendedAspectRatio: '16:9',
    supportsVideo: true,
    maxHeadlineLength: 85,
    maxDescriptionLength: 180,
  },
  institutional_card: {
    id: 'institutional_card',
    label: 'Comunicado Institucional Thoth',
    description: 'Card oficial do ecossistema Thoth para avisos e novidades.',
    recommendedAspectRatio: '16:9',
    supportsVideo: false,
    maxHeadlineLength: 80,
    maxDescriptionLength: 200,
  },
  service_card: {
    id: 'service_card',
    label: 'Serviço / Gráfica Parceira',
    description: 'Card focado em ofertas de gráficas, cursos ou serviços.',
    recommendedAspectRatio: '16:9',
    supportsVideo: false,
    maxHeadlineLength: 80,
    maxDescriptionLength: 180,
  },
  sponsored_event: {
    id: 'sponsored_event',
    label: 'Evento Patrocinado',
    description: 'Destaque para congressos, workshops e eventos acadêmicos.',
    recommendedAspectRatio: '16:9',
    supportsVideo: true,
    maxHeadlineLength: 85,
    maxDescriptionLength: 180,
  },
  sponsored_research: {
    id: 'sponsored_research',
    label: 'Pesquisa Patrocinada',
    description: 'Chamada para participação em pesquisas acadêmicas.',
    recommendedAspectRatio: '16:9',
    supportsVideo: false,
    maxHeadlineLength: 85,
    maxDescriptionLength: 200,
  },
  box_takeover: {
    id: 'box_takeover',
    label: 'Overlay de Caixa com Contagem (Takeover)',
    description: 'Cobre a caixa escolhida com imagem em destaque e contagem regressiva que vira botão X.',
    recommendedAspectRatio: '16:9 ou 4:3',
    supportsVideo: false,
    maxHeadlineLength: 90,
    maxDescriptionLength: 180,
  },
};

export interface DeviceAdStyle {
  fullBleed?: boolean;
  borderRadius?: 'none' | 'md' | 'xl';
  marginY?: 'none' | 'sm' | 'md';
  imageHeight?: 'compact' | 'medium' | 'tall' | 'auto';
  imageOnly?: boolean;
}

export interface AdCampaign {
  id: string;
  name: string;
  advertiser: string;
  advertiserAvatar?: string;
  objective?: AdObjective;
  badgeText: string;
  headline: string;
  description: string;
  ctaLabel: string;
  destinationUrl: string;
  imageUrl?: string;
  imageOnly?: boolean;
  showHeadline?: boolean; // exibe ou oculta o título sem apagar o texto salvo
  showDescription?: boolean; // exibe ou oculta a descrição sem apagar o texto salvo
  showImage?: boolean; // exibe ou oculta a imagem sem apagar a URL salva
  showCta?: boolean; // exibe ou oculta o botão CTA sem apagar o rótulo salvo
  fullBleed?: boolean; // largura máxima da tela sem margens laterais
  borderRadius?: 'none' | 'md' | 'xl'; // controle de bordas arredondadas (none = sem arredondamento)
  marginY?: 'none' | 'sm' | 'md'; // controle de espaçamento vertical
  desktopStyle?: DeviceAdStyle;
  mobileStyle?: DeviceAdStyle;
  countdownSeconds?: number; // segundos de contagem regressiva antes de virar X (box_takeover)
  dismissible?: boolean; // permite ou bloqueia o botão de fechar (X) pelo cliente
  showBadge?: boolean; // exibe ou oculta o selo Patrocinado na imagem pura
  imageHeight?: 'compact' | 'medium' | 'tall' | 'auto';
  videoUrl?: string;
  posterUrl?: string;
  accentColor?: string;
  placement: AdPlacement;
  format?: AdFormat;
  status: AdStatus;
  priority: number; // 1..10
  displayOrder?: number; // ordem explícita (menor aparece primeiro)
  frequencyCapPerSession?: number;
  deliveryFrequency?: AdDeliveryFrequency;
  cooldownMinutes?: number; // usado em cooldown_minutes (ex: 5, 15, 30, 60)
  everyNLoads?: number; // usado em every_n_loads (ex: 2, 3)
  maxViewsPerDay?: number; // usado em max_per_day (ex: 3)
  targeting: {
    roles: Array<'all' | 'Estudante' | 'Professor' | 'Admin'>;
    universities: string[]; // vazio = todas
    courses: string[]; // vazio = todos
    specificUsers?: string[]; // @username ou UID (vazio = todos)
    excludedUsers?: string[]; // @username ou UID excluídos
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
  dismissals?: number;
  videoViews?: number;
  createdAt: number;
  updatedAt?: number;
  createdBy?: string;
}

export interface AdViewerContext {
  uid?: string;
  username?: string;
  role?: string;
  university?: string;
  course?: string;
}

export interface AdFrequencyRecord {
  lastShownAt?: number;
  lastDismissedAt?: number;
  todayDateKey?: string;
  viewsToday?: number;
  loadCount?: number;
  sessionDismissed?: boolean;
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

export type AdSurfaceId =
  | 'home_top'
  | 'home_feed'
  | 'home_between_feed_suggestions'
  | 'home_between_suggestions_events'
  | 'home_connections_box'
  | 'home_print_box'
  | 'home_reminders_box'
  | 'sidebar'
  | 'global_top'
  | 'events_page'
  | 'disciplines_page'
  | 'connections_page'
  | 'printshop_page'
  | 'research_page'
  | 'community_page';

export interface AdSurfaceDefinition {
  id: AdSurfaceId;
  label: string;
  group: 'Home' | 'Páginas' | 'Global';
  standardPlacement?: AdPlacement;
  overlayPlacement?: AdPlacement;
  description: string;
}

/**
 * Separa claramente ONDE o anúncio aparece (superfície/área) de COMO ele é apresentado (padrão vs overlay),
 * mantendo 100% de compatibilidade com os placements persistidos no Firestore.
 */
export const AD_SURFACES: Record<AdSurfaceId, AdSurfaceDefinition> = {
  home_top: {
    id: 'home_top',
    label: 'Home — Topo (entre menu e feed)',
    group: 'Home',
    standardPlacement: 'home_banner',
    description: 'Banner exibido fora das caixas, logo abaixo do cabeçalho na Home.',
  },
  home_feed: {
    id: 'home_feed',
    label: 'Home — Caixa do Feed',
    group: 'Home',
    standardPlacement: 'feed_sponsored',
    overlayPlacement: 'box_overlay_feed',
    description: 'Pode aparecer como card nativo no carrossel do Feed ou como overlay cobrindo a caixa.',
  },
  home_between_feed_suggestions: {
    id: 'home_between_feed_suggestions',
    label: 'Home — Entre Feed e Sugestões',
    group: 'Home',
    standardPlacement: 'home_between_feed_suggestions',
    description: 'Banner posicionado fora das caixas, entre o Feed e a seção de Conexões/Impressões.',
  },
  home_between_suggestions_events: {
    id: 'home_between_suggestions_events',
    label: 'Home — Entre Sugestões e Eventos',
    group: 'Home',
    standardPlacement: 'home_between_suggestions_events',
    description: 'Banner posicionado entre Sugestões/Impressões e Eventos/Pesquisas na Home.',
  },
  home_connections_box: {
    id: 'home_connections_box',
    label: 'Home — Caixa de Conexões',
    group: 'Home',
    overlayPlacement: 'box_overlay_connections',
    description: 'Sobreposição com contagem regressiva dentro da caixa de Sugestões de Conexões na Home.',
  },
  home_print_box: {
    id: 'home_print_box',
    label: 'Home — Caixa de Impressões',
    group: 'Home',
    overlayPlacement: 'box_overlay_print',
    description: 'Sobreposição com contagem regressiva dentro da caixa de Histórico de Impressões na Home.',
  },
  home_reminders_box: {
    id: 'home_reminders_box',
    label: 'Home — Caixa de Lembretes',
    group: 'Home',
    overlayPlacement: 'box_overlay_reminders',
    description: 'Sobreposição com contagem regressiva dentro da caixa de Lembretes na Home.',
  },
  events_page: {
    id: 'events_page',
    label: 'Página de Eventos (/eventos)',
    group: 'Páginas',
    standardPlacement: 'events_inline',
    overlayPlacement: 'box_overlay_events',
    description: 'Pode aparecer no topo da página de Eventos ou como overlay dentro da agenda.',
  },
  disciplines_page: {
    id: 'disciplines_page',
    label: 'Página de Disciplinas (/disciplinas)',
    group: 'Páginas',
    standardPlacement: 'discipline_inline',
    overlayPlacement: 'box_overlay_disciplines',
    description: 'Pode aparecer no topo da página de Disciplinas ou como overlay na lista de turmas.',
  },
  connections_page: {
    id: 'connections_page',
    label: 'Página de Conexões (/conexoes)',
    group: 'Páginas',
    standardPlacement: 'connections_inline',
    description: 'Banner entre Convites e Minhas Conexões.',
  },
  printshop_page: {
    id: 'printshop_page',
    label: 'Página de Gráficas (/pd)',
    group: 'Páginas',
    standardPlacement: 'printshop_banner',
    description: 'Banner exibido no topo da vitrine da gráfica parceira.',
  },
  research_page: {
    id: 'research_page',
    label: 'Página de Pesquisas (/pesquisas)',
    group: 'Páginas',
    standardPlacement: 'research_inline',
    description: 'Banner no topo da página de Pesquisas.',
  },
  community_page: {
    id: 'community_page',
    label: 'Página de Comunidades (/comunidades)',
    group: 'Páginas',
    standardPlacement: 'community_inline',
    description: 'Banner no topo da página de Comunidades.',
  },
  sidebar: {
    id: 'sidebar',
    label: 'Menu Lateral (Sidebar Desktop)',
    group: 'Global',
    standardPlacement: 'sidebar_card',
    description: 'Card vertical compacto fixado na barra lateral esquerda.',
  },
  global_top: {
    id: 'global_top',
    label: 'Faixa Global (Todas as Páginas)',
    group: 'Global',
    standardPlacement: 'global_bar',
    description: 'Faixa promocional fina no topo de todas as páginas.',
  },
};

export function resolveSurfaceFromPlacement(placement: AdPlacement): {
  surfaceId: AdSurfaceId;
  isOverlay: boolean;
} {
  for (const def of Object.values(AD_SURFACES)) {
    if (def.overlayPlacement === placement) {
      return { surfaceId: def.id, isOverlay: true };
    }
    if (def.standardPlacement === placement) {
      return { surfaceId: def.id, isOverlay: false };
    }
  }
  return { surfaceId: 'home_top', isOverlay: false };
}

export function resolvePlacementFromSurface(
  surfaceId: AdSurfaceId,
  isOverlay: boolean
): AdPlacement {
  const def = AD_SURFACES[surfaceId];
  if (!def) return 'home_banner';
  if (isOverlay && def.overlayPlacement) return def.overlayPlacement;
  if (!isOverlay && def.standardPlacement) return def.standardPlacement;
  return def.standardPlacement || def.overlayPlacement || 'home_banner';
}

export function isValidPlacement(placement: string): placement is AdPlacement {
  return Object.prototype.hasOwnProperty.call(AD_PLACEMENTS_CONFIG, placement);
}

export function getDefaultFormatForPlacement(placement: AdPlacement): AdFormat {
  return AD_PLACEMENTS_CONFIG[placement]?.defaultFormat || 'compact_banner';
}

export function isFormatCompatibleWithPlacement(
  placement: AdPlacement,
  format: AdFormat
): boolean {
  const cfg = AD_PLACEMENTS_CONFIG[placement];
  if (!cfg) return false;
  return cfg.allowedFormats.includes(format);
}

/**
 * Resolve o formato visual com fallback seguro para campanhas antigas sem o campo `format`.
 */
export function resolveAdFormat(campaign: Pick<AdCampaign, 'placement' | 'format' | 'videoUrl'>): AdFormat {
  const placement: AdPlacement = isValidPlacement(campaign.placement)
    ? campaign.placement
    : 'home_banner';

  if (campaign.format && isFormatCompatibleWithPlacement(placement, campaign.format)) {
    return campaign.format;
  }
  if (campaign.videoUrl && isFormatCompatibleWithPlacement(placement, 'video_card')) {
    return 'video_card';
  }
  return getDefaultFormatForPlacement(placement);
}

/**
 * Valida URL de destino ou mídia contra protocolos inseguros (javascript:, data:, vbscript:).
 */
export function validateAdUrl(url: string, allowRelative = true): boolean {
  const trimmed = (url || '').trim();
  if (!trimmed) return false;
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return false;
  if (allowRelative && trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function validateCampaignPayload(input: {
  name: string;
  headline?: string;
  description?: string;
  destinationUrl?: string;
  ctaLabel?: string;
  placement: AdPlacement;
  format: AdFormat;
  status?: AdStatus;
  showHeadline?: boolean;
  showDescription?: boolean;
  showImage?: boolean;
  showCta?: boolean;
  videoUrl?: string;
  imageUrl?: string;
  startAt?: number | null;
  endAt?: number | null;
}): string[] {
  const errors: string[] = [];
  if (!input.name?.trim()) errors.push('Informe o nome interno da campanha.');

  if (!isValidPlacement(input.placement)) {
    errors.push('Posicionamento (placement) inválido.');
  } else if (!isFormatCompatibleWithPlacement(input.placement, input.format)) {
    errors.push('O formato visual selecionado não é compatível com este posicionamento.');
  }

  const fmt = AD_FORMATS_CONFIG[input.format];
  if (fmt) {
    if (
      input.showHeadline !== false &&
      input.headline &&
      input.headline.trim().length > fmt.maxHeadlineLength
    ) {
      errors.push(`Título excede o limite recomendado de ${fmt.maxHeadlineLength} caracteres.`);
    }
    if (
      input.showDescription !== false &&
      input.description &&
      input.description.trim().length > fmt.maxDescriptionLength
    ) {
      errors.push(`Descrição excede o limite recomendado de ${fmt.maxDescriptionLength} caracteres.`);
    }
    if (input.videoUrl?.trim() && !fmt.supportsVideo) {
      errors.push('O formato escolhido não suporta vídeo.');
    }
  }

  if (input.destinationUrl?.trim() && !validateAdUrl(input.destinationUrl, true)) {
    errors.push('Link de destino inválido ou protocolo não permitido.');
  }
  if (input.imageUrl?.trim() && !validateAdUrl(input.imageUrl, false)) {
    errors.push('URL da imagem deve usar https:// ou http://.');
  }
  if (input.videoUrl?.trim() && !validateAdUrl(input.videoUrl, false)) {
    errors.push('URL do vídeo deve usar https:// ou http://.');
  }
  if (input.startAt && input.endAt && input.endAt <= input.startAt) {
    errors.push('A data de término deve ser posterior à data de início.');
  }

  return errors;
}

/**
 * Avisos não bloqueantes de qualidade criativa (permite salvar rascunhos ou anúncios minimalistas
 * como só-imagem, só-texto, sem botão CTA ou sem selo).
 */
export function getCampaignQualityWarnings(input: {
  headline?: string;
  description?: string;
  imageUrl?: string;
  videoUrl?: string;
  ctaLabel?: string;
  destinationUrl?: string;
  showHeadline?: boolean;
  showDescription?: boolean;
  showImage?: boolean;
  showCta?: boolean;
  imageOnly?: boolean;
}): string[] {
  const warnings: string[] = [];
  const hasVisibleHeadline = !input.imageOnly && input.showHeadline !== false && Boolean(input.headline?.trim());
  const hasVisibleDesc = !input.imageOnly && input.showDescription !== false && Boolean(input.description?.trim());
  const hasVisibleImage = input.showImage !== false && Boolean(input.imageUrl?.trim() || input.videoUrl?.trim());

  if (!hasVisibleHeadline && !hasVisibleDesc && !hasVisibleImage) {
    warnings.push('Nenhum elemento visual visível (título, descrição ou imagem) está preenchido ainda.');
  }
  if (input.imageOnly && !hasVisibleImage) {
    warnings.push('O modo "Só imagem" está ativo, mas nenhuma imagem foi enviada ou vinculada.');
  }
  if (input.showCta !== false && !input.imageOnly && !input.destinationUrl?.trim()) {
    warnings.push('Link de destino vazio: o botão de ação não redirecionará o usuário.');
  }
  return warnings;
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

  // Segmentação por papel (aceita múltiplos papéis ou 'all')
  const targetRoles = campaign.targeting?.roles?.length ? campaign.targeting.roles : ['all'];
  if (!targetRoles.includes('all')) {
    const viewerRole = (viewer.role || 'Estudante').trim().toLowerCase();
    const roleMatch = targetRoles.some((r) => r.toLowerCase() === viewerRole);
    if (!roleMatch) return false;
  }

  // Segmentação por usuários específicos (@username ou UID)
  const normalizeUserRef = (v: string) => v.trim().replace(/^@/, '').toLowerCase();
  const viewerRefs = [viewer.uid, viewer.username]
    .filter((v): v is string => Boolean(v && v.trim()))
    .map(normalizeUserRef);

  const specificUsers = (campaign.targeting?.specificUsers || [])
    .map(normalizeUserRef)
    .filter(Boolean);
  if (specificUsers.length > 0) {
    if (viewerRefs.length === 0 || !viewerRefs.some((r) => specificUsers.includes(r))) {
      return false;
    }
  }

  const excludedUsers = (campaign.targeting?.excludedUsers || [])
    .map(normalizeUserRef)
    .filter(Boolean);
  if (excludedUsers.length > 0 && viewerRefs.some((r) => excludedUsers.includes(r))) {
    return false;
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
      const orderA = typeof a.displayOrder === 'number' ? a.displayOrder : 999;
      const orderB = typeof b.displayOrder === 'number' ? b.displayOrder : 999;
      if (orderA !== orderB) return orderA - orderB;
      const prioDiff = (b.priority || 1) - (a.priority || 1);
      if (prioDiff !== 0) return prioDiff;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
}

/**
 * Algoritmo determinístico de frequência de exibição de anúncios:
 * Decide se a campanha deve ser exibida agora com base no modo configurado pelo admin.
 */
export function shouldDisplayCampaignNow(
  campaign: Pick<
    AdCampaign,
    'deliveryFrequency' | 'cooldownMinutes' | 'everyNLoads' | 'maxViewsPerDay'
  >,
  record: AdFrequencyRecord = {},
  nowMs = Date.now()
): boolean {
  const mode: AdDeliveryFrequency = campaign.deliveryFrequency || 'always';
  const todayKey = new Date(nowMs).toISOString().slice(0, 10);
  const viewsToday = record.todayDateKey === todayKey ? Number(record.viewsToday) || 0 : 0;

  switch (mode) {
    case 'always':
      return true;

    case 'once_per_session':
      return !record.sessionDismissed;

    case 'cooldown_minutes': {
      const cooldownMs = Math.max(1, Number(campaign.cooldownMinutes) || 15) * 60 * 1000;
      if (!record.lastDismissedAt) return true;
      return nowMs - record.lastDismissedAt >= cooldownMs;
    }

    case 'every_n_loads': {
      const n = Math.max(1, Number(campaign.everyNLoads) || 2);
      const loadCount = Math.max(0, Number(record.loadCount) || 0);
      return loadCount % n === 0;
    }

    case 'once_per_day':
      return viewsToday < 1;

    case 'max_per_day': {
      const cap = Math.max(1, Number(campaign.maxViewsPerDay) || 3);
      return viewsToday < cap;
    }

    default:
      return true;
  }
}

/**
 * Gera resumo legível em português da regra do algoritmo de entrega configurada.
 */
export function describeDeliveryAlgorithm(
  campaign: Pick<
    AdCampaign,
    'deliveryFrequency' | 'cooldownMinutes' | 'everyNLoads' | 'maxViewsPerDay' | 'priority' | 'displayOrder'
  >
): string {
  const mode: AdDeliveryFrequency = campaign.deliveryFrequency || 'always';
  const order = typeof campaign.displayOrder === 'number' ? campaign.displayOrder : 1;
  const prio = campaign.priority || 5;

  let freqText = AD_FREQUENCY_META[mode].description;
  if (mode === 'cooldown_minutes') {
    const mins = Math.max(1, Number(campaign.cooldownMinutes) || 15);
    freqText = `Reaparece automaticamente ${mins} minuto(s) após o usuário fechar o anúncio.`;
  } else if (mode === 'every_n_loads') {
    const n = Math.max(1, Number(campaign.everyNLoads) || 2);
    freqText = `Exibido a cada ${n} carregamento(s) da página para cada usuário.`;
  } else if (mode === 'max_per_day') {
    const cap = Math.max(1, Number(campaign.maxViewsPerDay) || 3);
    freqText = `Exibido até ${cap} vez(es) por dia para cada usuário (renovado às 00h).`;
  }

  return `${freqText} Ordem #${order} · Prioridade ${prio}/10.`;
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
