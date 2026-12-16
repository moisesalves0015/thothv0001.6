/**
 * Tipos e utilitários puros para Perfil completo, Portfólio (Projetos/Atividades)
 * e Privacidade granular (Público, Somente Conexões, Privado).
 */

export type ProfileVisibility = 'public' | 'connections' | 'private';

export interface ProfilePrivacySettings {
  visibility: ProfileVisibility;
  showCourseAndUniversity: boolean;
  showLocation: boolean;
  showBadgesWall: boolean;
  showProjects: boolean;
  showActivities: boolean;
  showTimeline: boolean;
  showCertificates: boolean;
  allowMessagesFrom: 'everyone' | 'connections';
}

export type EducationDegreeLevel =
  | 'Graduação'
  | 'Especialização'
  | 'Mestrado'
  | 'Doutorado'
  | 'Pós-Doutorado'
  | 'Técnico'
  | 'Outro';

export interface ProfileEducationItem {
  id: string;
  degree: EducationDegreeLevel;
  course: string;
  institution: string;
  period: string;
  status: 'Em andamento' | 'Concluído';
}

export interface ProfileTrajectoryItem {
  id: string;
  title: string;
  company: string;
  period: string;
  description: string;
}

export interface ProfileProjectItem {
  id: string;
  title: string;
  description: string;
  category: string;
  status: 'Em andamento' | 'Concluído' | 'Pausado';
  period?: string;
  link?: string;
  coverImage?: string;
}

export type ProfileActivityType =
  | 'academica'
  | 'pesquisa'
  | 'extensao'
  | 'evento'
  | 'voluntariado'
  | 'outro';

export interface ProfileActivityItem {
  id: string;
  title: string;
  type: ProfileActivityType;
  organization: string;
  role: string;
  period: string;
  description: string;
}

export const ACTIVITY_TYPE_LABELS: Record<ProfileActivityType, string> = {
  academica: 'Acadêmica',
  pesquisa: 'Pesquisa / IC',
  extensao: 'Extensão',
  evento: 'Evento / Organização',
  voluntariado: 'Voluntariado',
  outro: 'Outro',
};

export const DEFAULT_PROFILE_PRIVACY: ProfilePrivacySettings = {
  visibility: 'public',
  showCourseAndUniversity: true,
  showLocation: true,
  showBadgesWall: true,
  showProjects: true,
  showActivities: true,
  showTimeline: true,
  showCertificates: true,
  allowMessagesFrom: 'everyone',
};

export function resolveProfilePrivacy(profileData?: any): ProfilePrivacySettings {
  const raw = profileData?.privacySettings || profileData?.privacy || {};
  const vis = raw.visibility;
  const visibility: ProfileVisibility =
    vis === 'connections' || vis === 'private' || vis === 'public' ? vis : 'public';

  return {
    visibility,
    showCourseAndUniversity: raw.showCourseAndUniversity !== false,
    showLocation: raw.showLocation !== false,
    showBadgesWall: raw.showBadgesWall !== false,
    showProjects: raw.showProjects !== false,
    showActivities: raw.showActivities !== false,
    showTimeline: raw.showTimeline !== false,
    showCertificates: raw.showCertificates !== false,
    allowMessagesFrom: raw.allowMessagesFrom === 'connections' ? 'connections' : 'everyone',
  };
}

/**
 * Verifica se o visitante pode acessar o conteúdo completo do perfil.
 */
export function canViewerAccessProfile(
  privacy: ProfilePrivacySettings,
  isOwner: boolean,
  isConnected: boolean
): boolean {
  if (isOwner) return true;
  if (privacy.visibility === 'public') return true;
  if (privacy.visibility === 'connections') return isConnected;
  return false; // 'private'
}

export type ProfileSectionKey =
  | 'courseAndUniversity'
  | 'location'
  | 'badgesWall'
  | 'projects'
  | 'activities'
  | 'timeline'
  | 'certificates';

/**
 * Verifica se uma seção específica do perfil deve ser exibida para o visitante.
 */
export function canViewerSeeProfileSection(
  privacy: ProfilePrivacySettings,
  isOwner: boolean,
  isConnected: boolean,
  section: ProfileSectionKey
): boolean {
  if (isOwner) return true;
  if (!canViewerAccessProfile(privacy, false, isConnected)) return false;

  switch (section) {
    case 'courseAndUniversity':
      return privacy.showCourseAndUniversity;
    case 'location':
      return privacy.showLocation;
    case 'badgesWall':
      return privacy.showBadgesWall;
    case 'projects':
      return privacy.showProjects;
    case 'activities':
      return privacy.showActivities;
    case 'timeline':
      return privacy.showTimeline;
    case 'certificates':
      return privacy.showCertificates;
    default:
      return true;
  }
}

export const PUBLIC_ACADEMIC_ROLES = ['Estudante', 'Professor', 'Entidade', 'Outro'] as const;

/**
 * Resolve o status acadêmico público exibido no perfil.
 * Nunca expõe papéis internos de administração ("admin" / "moderator"),
 * permitindo que administradores escolham livremente seu status público (Estudante, Professor, Entidade, Outro).
 */
export function resolvePublicProfileRole(profileData?: { displayRole?: string; role?: string } | null): string {
  const displayRole = String(profileData?.displayRole || '').trim();
  if ((PUBLIC_ACADEMIC_ROLES as readonly string[]).includes(displayRole)) {
    return displayRole;
  }
  const role = String(profileData?.role || '').trim();
  if ((PUBLIC_ACADEMIC_ROLES as readonly string[]).includes(role)) {
    return role;
  }
  return 'Estudante';
}

export function sanitizeExternalUrl(url?: string): string {
  const clean = String(url || '').trim();
  if (!clean) return '';
  if (/^(javascript|data|vbscript):/i.test(clean)) return '';
  if (/^https?:\/\//i.test(clean)) return clean;
  return `https://${clean}`;
}
