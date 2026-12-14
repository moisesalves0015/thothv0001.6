import type { AdFrequencyRecord } from './marketing.utils';

const STORAGE_PREFIX = 'thoth_ad_freq_v2_';
const SESSION_DISMISS_PREFIX = 'thoth_ad_sess_dismiss_v2_';

function getTodayKey(nowMs = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

/**
 * Lê o estado de frequência de uma campanha para o usuário atual (localStorage + sessionStorage).
 */
export function readAdFrequencyRecord(campaignId: string): AdFrequencyRecord {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${campaignId}`);
    const parsed: AdFrequencyRecord = raw ? JSON.parse(raw) : {};
    const sessionDismissed =
      window.sessionStorage.getItem(`${SESSION_DISMISS_PREFIX}${campaignId}`) === '1';
    return {
      ...parsed,
      sessionDismissed,
    };
  } catch {
    return {};
  }
}

function writeAdFrequencyRecord(campaignId: string, record: AdFrequencyRecord): void {
  if (typeof window === 'undefined') return;
  try {
    const { sessionDismissed: _s, ...persisted } = record;
    window.localStorage.setItem(`${STORAGE_PREFIX}${campaignId}`, JSON.stringify(persisted));
  } catch {
    // ignora quota cheia / modo privado
  }
}

/**
 * Incrementa o contador de carregamentos da página para campanhas no modo `every_n_loads`
 * e retorna o estado ANTERIOR ao incremento (para que o 1º carregamento seja índice 0 -> exibe).
 */
export function consumeAdLoadCheck(campaignId: string): AdFrequencyRecord {
  const current = readAdFrequencyRecord(campaignId);
  const nextLoadCount = (Number(current.loadCount) || 0) + 1;
  writeAdFrequencyRecord(campaignId, {
    ...current,
    loadCount: nextLoadCount,
  });
  return current;
}

/**
 * Registra uma exibição real da campanha (usado em `once_per_day` e `max_per_day`).
 */
export function markAdShown(campaignId: string, nowMs = Date.now()): void {
  const current = readAdFrequencyRecord(campaignId);
  const today = getTodayKey(nowMs);
  const prevViews = current.todayDateKey === today ? Number(current.viewsToday) || 0 : 0;
  writeAdFrequencyRecord(campaignId, {
    ...current,
    lastShownAt: nowMs,
    todayDateKey: today,
    viewsToday: prevViews + 1,
  });
}

/**
 * Registra o fechamento pelo usuário (usado em `cooldown_minutes` e `once_per_session`).
 */
export function markAdDismissed(campaignId: string, nowMs = Date.now()): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(`${SESSION_DISMISS_PREFIX}${campaignId}`, '1');
  } catch {
    // silencioso
  }
  const current = readAdFrequencyRecord(campaignId);
  writeAdFrequencyRecord(campaignId, {
    ...current,
    lastDismissedAt: nowMs,
  });
}
