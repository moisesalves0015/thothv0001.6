export type EventModality = 'presencial' | 'online' | 'hibrido';
export type EventPublishStatus = 'published' | 'draft' | 'cancelled';

export interface EventPersonEntry {
  id: string;
  uid?: string; // preenchido quando selecionado de um perfil real do THOTH
  name: string;
  role: string; // ex: Coordenador, Palestrante, Mediador, Organizador
  area?: string; // ex: Ciência da Computação, UERJ
  avatar?: string;
}

export interface CertificateSignatory {
  id: string;
  name: string;
  role: string;
  area?: string;
  signatureDataUrl?: string; // PNG transparente gerado pelo processador de assinatura
  enabled: boolean;
}

export type CertificateLogoPosition = 'top-left' | 'top-center' | 'top-right';

export interface CertificateLogoItem {
  id: string;
  label: string;
  dataUrl: string; // PNG/JPG/WEBP dataURL seguro para prévia e jsPDF sem erro CORS
  position: CertificateLogoPosition;
  scale: number; // 0.6 a 1.5
  visible: boolean;
}

export interface CertificateTemplateConfig {
  orientation: 'landscape' | 'portrait';
  backgroundColor: string;
  accentColor: string;
  textColor: string;
  fontFamily: 'helvetica' | 'times' | 'courier';
  headerSubtitle: string;
  titleText: string;
  bodyPrefix: string;
  bodySuffix: string;
  institutionName: string;
  organizerName: string;
  signerName: string;
  signerRole: string;
  signatories?: CertificateSignatory[];
  speakersList?: EventPersonEntry[];
  organizersList?: EventPersonEntry[];
  logos?: CertificateLogoItem[];
  marginMm?: number; // margem segura de impressão em mm (10..22)
  workloadHours: number;
  showDate: boolean;
  showWorkload: boolean;
  showParticipantName?: boolean;
  showParticipantPhoto?: boolean;
  showSpeakers?: boolean;
  showOrganizers?: boolean;
  showMemberPhotos?: boolean;
  showPlatformLink?: boolean;
  platformLink?: string;
  visualStyle?: 'thoth_vibrant' | 'academic_classic' | 'emerald_dark';
  showVerificationCode: boolean;
  logoUrl?: string;
  signatureUrl?: string;
  backgroundImageUrl?: string;
}

export const DEFAULT_CERTIFICATE_TEMPLATE: CertificateTemplateConfig = {
  orientation: 'landscape',
  backgroundColor: '#ffffff',
  accentColor: '#006c55',
  textColor: '#0f172a',
  fontFamily: 'helvetica',
  headerSubtitle: 'CERTIFICADO DE PARTICIPAÇÃO',
  titleText: 'Certificamos que',
  bodyPrefix: 'participou com aproveitamento do evento',
  bodySuffix: 'organizado no ecossistema acadêmico THOTH.',
  institutionName: 'THOTH · Plataforma Acadêmica',
  organizerName: 'Organização do Evento',
  signerName: 'Coordenação do Evento',
  signerRole: 'Organizador Responsável',
  logos: [],
  marginMm: 14,
  workloadHours: 4,
  showDate: true,
  showWorkload: true,
  showParticipantName: true,
  showParticipantPhoto: false,
  showVerificationCode: true,
};

export interface ParticipantProfileForCert {
  uid: string;
  certificateName?: string;
  fullName?: string;
  name?: string;
  displayName?: string;
  username?: string;
  course?: string;
  university?: string;
  photoURL?: string;
}

export interface ResolvedCertificateName {
  printedName: string;
  source: 'certificateName' | 'fullName' | 'name' | 'displayName' | 'fallback';
  needsReview: boolean;
}

/**
 * Prioriza estritamente o campo `certificateName` (definido no onboarding/perfil para certificados),
 * com fallback explícito e sinalização `needsReview` quando o campo dedicado não está preenchido.
 */
export function resolveCertificateName(
  profile: ParticipantProfileForCert | null | undefined
): ResolvedCertificateName {
  const clean = (v?: string) => (typeof v === 'string' ? v.trim() : '');
  if (clean(profile?.certificateName)) {
    return {
      printedName: clean(profile?.certificateName),
      source: 'certificateName',
      needsReview: false,
    };
  }
  if (clean(profile?.fullName)) {
    return {
      printedName: clean(profile?.fullName),
      source: 'fullName',
      needsReview: true,
    };
  }
  if (clean(profile?.name)) {
    return {
      printedName: clean(profile?.name),
      source: 'name',
      needsReview: true,
    };
  }
  if (clean(profile?.displayName)) {
    return {
      printedName: clean(profile?.displayName),
      source: 'displayName',
      needsReview: true,
    };
  }
  return {
    printedName: 'Participante (revisar nome)',
    source: 'fallback',
    needsReview: true,
  };
}

/**
 * Gera código único e legível de verificação de autenticidade do certificado.
 */
export function buildCertificateVerificationCode(eventId: string, userId: string): string {
  const ePart = (eventId || 'EVT').replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase() || 'EVT';
  const uPart = (userId || 'USR').replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase() || 'USR';
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `THOTH-${ePart}-${uPart}-${rand}`;
}

/**
 * Sanitiza texto livre contra tags HTML/script antes de renderizar ou gerar PDF.
 */
export function sanitizeCertificateText(input: string, maxLen = 280): string {
  return String(input || '')
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/**
 * Valida imagem enviada para capa de evento ou ativo de certificado (MIME + limite 5MB).
 */
export function validateEventAssetFile(
  file: { type: string; size: number; name: string },
  maxBytes = 5 * 1024 * 1024
): string | null {
  if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
    return 'Tipo de arquivo não suportado. Use PNG, JPG ou WEBP.';
  }
  if (file.size <= 0 || file.size > maxBytes) {
    return `O arquivo deve ter no máximo ${Math.round(maxBytes / (1024 * 1024))} MB.`;
  }
  return null;
}

/**
 * Valida campos obrigatórios de criação/edição de evento.
 */
export function validateEventForm(input: {
  title: string;
  date: string;
  time: string;
  modality: EventModality;
  location: string;
  accessLink?: string;
  maxParticipants?: string;
  workloadHours?: number;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!input.title.trim() || input.title.trim().length < 3) {
    errors.title = 'Informe um título com pelo menos 3 caracteres.';
  }
  if (!input.date) {
    errors.date = 'Selecione a data do evento.';
  }
  if (!input.time) {
    errors.time = 'Selecione o horário de início.';
  }
  if (input.modality !== 'online' && !input.location.trim()) {
    errors.location = 'Informe o local presencial do evento.';
  }
  if (input.modality !== 'presencial' && input.accessLink?.trim()) {
    const link = input.accessLink.trim();
    if (!/^https?:\/\//i.test(link)) {
      errors.accessLink = 'O link online deve começar com https:// ou http://.';
    }
  }
  if (input.maxParticipants && Number(input.maxParticipants) < 1) {
    errors.maxParticipants = 'A capacidade deve ser maior que zero.';
  }
  if (typeof input.workloadHours === 'number' && input.workloadHours < 0) {
    errors.workloadHours = 'A carga horária não pode ser negativa.';
  }
  return errors;
}

/**
 * Verifica elegibilidade de inscrição em um evento (capacidade, cancelamento, duplicata).
 */
export function getEventRegistrationState(params: {
  participants: string[];
  maxParticipants?: number | null;
  status?: EventPublishStatus;
  userId?: string;
  eventDateMs?: number;
  nowMs?: number;
}): 'enrolled' | 'cancelled' | 'ended' | 'full' | 'open' {
  const { participants, maxParticipants, status, userId, eventDateMs, nowMs = Date.now() } = params;
  if (status === 'cancelled') return 'cancelled';
  if (userId && participants.includes(userId)) return 'enrolled';
  if (eventDateMs && eventDateMs < nowMs - 6 * 60 * 60 * 1000) return 'ended';
  if (typeof maxParticipants === 'number' && maxParticipants > 0 && participants.length >= maxParticipants) {
    return 'full';
  }
  return 'open';
}

/**
 * Verifica se o usuário tem permissão de gerenciar o evento (criador, colaborador ou admin).
 */
export function canManageEvent(
  event: { creatorId?: string; collaborators?: string[] } | null | undefined,
  userId: string | undefined,
  userRole?: string
): boolean {
  if (!event || !userId) return false;
  if (userRole && userRole.toLowerCase() === 'admin') return true;
  if (event.creatorId === userId) return true;
  if (Array.isArray(event.collaborators) && event.collaborators.includes(userId)) return true;
  return false;
}
