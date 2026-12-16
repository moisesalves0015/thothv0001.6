/**
 * Cache leve e síncrono das fotos reais das conexões/sugestões do usuário
 * para alimentar instantaneamente os cards orbitantes da tela de carregamento
 * (AppLoadingPage) sem exibir avatares de iniciais nem atrasar o boot.
 */

export interface OrbitPersonCard {
  id: string;
  name: string;
  course?: string;
  university?: string;
  avatar: string;
  verified?: boolean;
  kind?: 'connection' | 'suggestion';
}

const ORBIT_CACHE_KEY = 'thoth_orbit_people_v1';
const MAX_ORBIT_PEOPLE = 8;

export const isRealOrbitPhotoUrl = (url?: string): boolean => {
  if (!url) return false;
  const trimmed = String(url).trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (lower.includes('dicebear.com') || lower.includes('ui-avatars.com') || lower.startsWith('data:image/svg')) {
    return false;
  }
  return lower.startsWith('http://') || lower.startsWith('https://') || lower.startsWith('data:image/');
};

export function saveOrbitPeopleCache(people: OrbitPersonCard[], merge = true): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const existing = merge ? readOrbitPeopleCache() : [];
    const byId = new Map<string, OrbitPersonCard>();

    for (const item of [...people, ...existing]) {
      if (!item || !item.id || !item.name || !isRealOrbitPhotoUrl(item.avatar)) continue;
      const id = String(item.id);
      if (byId.has(id)) continue;
      byId.set(id, {
        id,
        name: String(item.name).trim(),
        course: item.course ? String(item.course).trim() : '',
        university: item.university ? String(item.university).trim() : '',
        avatar: String(item.avatar).trim(),
        verified: Boolean(item.verified),
        kind: item.kind || 'suggestion',
      });
    }

    const cleaned = Array.from(byId.values()).slice(0, MAX_ORBIT_PEOPLE);

    if (cleaned.length > 0) {
      window.localStorage.setItem(ORBIT_CACHE_KEY, JSON.stringify(cleaned));
    }
  } catch {
    // Ignora quota/privacidade do navegador
  }
}

export function readOrbitPeopleCache(): OrbitPersonCard[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(ORBIT_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((p) => p && p.id && p.name && isRealOrbitPhotoUrl(p.avatar))
      .slice(0, MAX_ORBIT_PEOPLE);
  } catch {
    return [];
  }
}
