
/**
 * Author
 * Representa o autor de uma postagem ou conteúdo.
 */
export interface Author {
  id: string;
  name: string;
  username: string;
  avatar: string;
  verified?: boolean;
  deleted?: boolean;
  suspended?: boolean;
  status?: string;
  deletedReason?: string;
  university?: string;
  course?: string;
  fullName?: string;
  phoneNumber?: string;
  stats?: {
    followers: number;
    following: number;
    projects: number;
  };
}

/**
 * Post
 * Estrutura de dados de uma postagem no feed.
 * Pode conter texto, imagens, anexos, links e tags.
 */
export interface Post {
  id: string;
  author: Author;
  content: string;
  timestamp: string;
  likes: number;
  replies: number;
  images: string[];
  externalLink?: {
    url: string;
    title: string;
  };
  attachmentFile?: {
    name: string;
    size: string;
    url: string;
  };
  itemCount?: string;
  tags?: string[];
  postType?: 'general' | 'study' | 'resource' | 'event' | 'question';
  likedBy?: string[]; // Array of UIDs
  repostedBy?: { uid: string; name: string }[];
  originalPostId?: string; // If it's a repost
  originalAuthor?: Author; // Dados do autor original em caso de repost
  originalTimestamp?: string; // Timestamp do post original em caso de repost
}

/**
 * Connection
 * Representa uma conexão ou sugestão de amigo/colega na rede.
 */
export interface Connection {
  id: string;
  name: string;
  role: string;
  avatar: string;
  verified: boolean;
  followers: number;
  projects: number;
}

/**
 * Reminder
 * Representa um lembrete ou tarefa simples para o usuário.
 */
export interface Reminder {
  id: string;
  title: string;
  text: string;
  completed: boolean;
  isHighlighted: boolean;
  isStarred?: boolean;
  type?: 'study' | 'work' | 'personal' | 'exam';
  timestamp: number;
  date?: string;
  time?: string;
}

/**
 * PrintRequest
 * Estrutura para solicitação de impressão no serviço de impressoras (Thoth Print).
 */
export interface PrintRequest {
  id: string;
  fileName: string;
  fileUrl?: string; // URL do arquivo no Firebase Storage
  printerName: string;
  stationId: string; // ID amigável (ex: CAMPUS-01)
  stationOwnerEmail: string; // Email do dono para Security Rules
  pages: string;
  copies?: number;
  isColor: boolean;
  isDuplex: boolean;
  totalPrice: number;
  status: 'pending' | 'printing' | 'ready' | 'cancelled';
  timestamp: number;
  archived?: boolean;
  pickupCode?: string;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  customerId: string;
  paymentMethod: 'paid' | 'on_pickup';
  priority: 'normal' | 'urgent';
  queuePosition?: number;
  nUp?: 1 | 2 | 4;
  binding?: 'none' | 'spiral' | 'thermal' | 'hardcover';
  finishing?: ('none' | 'stapled' | 'punched' | 'laminating')[];
  additionalServices?: string[];
  serviceId?: string;
  serviceName?: string;
  paperSize?: string;
  paperType?: string;
  notes?: string;
  source?: 'thoth_app' | 'public_storefront';
}

/**
 * PrintRequestMessage
 * Mensagem de chat entre usuário e gráfica no contexto de um pedido.
 */
export interface PrintRequestMessage {
  id: string;
  orderId: string;
  senderId: string;
  senderName: string;
  senderRole: 'customer' | 'shop'; // Identifica quem enviou
  text: string;
  timestamp: number;
  read: boolean;
}

/**
 * PrinterStats
 * Estatísticas para o dashboard de impressoras (receita, trabalhos pendentes etc).
 */
export interface PrinterStats {
  dailyRevenue: number;
  monthlyRevenue: number;
  pendingJobs: number;
  completedToday: number;
}

/**
 * Badge
 * Insígnia ou conquista que pode ser exibida no perfil do usuário.
 */
export interface Badge {
  id: string;
  name: string;
  imageUrl: string;
  mediaType?: 'image' | 'gif' | 'video';
  width: number; // em tiles (1-4)
  height: number; // em tiles (1-4)
  creatorId: string;
  creatorName?: string;
  creatorAvatar?: string;
  createdAt?: any; // Firestore Timestamp
  isPublic?: boolean; // Se outros podem ver/salvar
  tags?: string[]; // Para busca
  usageCount?: number; // Quantas vezes foi salvo
  price?: number; // Legacy field, pode ser removido no futuro
}

/**
 * BadgeSlot
 * Posicionamento de um Badge no grid do perfil.
 */
export interface BadgeSlot {
  badge: Badge;
  x: number;
  y: number;
}

/**
 * SidebarConfig
 * Configuração visual ou comportamental da barra lateral.
 */
export interface SidebarConfig {
  title: string;
  maxPosts?: number;
  userId?: string; // Optional: filter posts by specific user
  autoPlay?: boolean; // Optional: default true (Home); false on Profile
}

/**
 * Message
 * Representa uma mensagem em um chat (ex: chat com IA).
 */
export interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
  groundingUrls?: { uri: string; title: string }[];
}

export type ChatType = 'direct' | 'group' | 'study' | 'project';
export type MessageType = 'text' | 'image' | 'file' | 'link' | 'assignment' | 'announcement' | 'shared_item';
export type SharedItemKind = 'post' | 'event' | 'profile' | 'reminder' | 'badge';

export interface SharedChatItem {
  kind: SharedItemKind;
  id: string;
  title: string;
  subtitle?: string;
  description?: string;
  imageUrl?: string;
  route?: string;
  meta?: {
    authorName?: string;
    authorUsername?: string;
    authorAvatar?: string;
    date?: string;
    time?: string;
    location?: string;
    course?: string;
    university?: string;
    reminderType?: 'study' | 'work' | 'personal' | 'exam';
    badgeSize?: string;
    postType?: string;
    isRepost?: boolean;
    repostedByLabel?: string;
  };
}

export interface ChatUser {
  id: string;
  name: string;
  avatar: string;
  role?: 'student' | 'teacher' | 'admin';
  online?: boolean;
  email?: string;
}

export interface ChatGroup {
  id: string;
  name: string;
  description?: string;
  avatar: string;
  type: ChatType;
  members: string[];
  adminId: string;
  course?: string;
  subject?: string;
  disciplineId?: string;
  tags?: string[];
  muted?: boolean;
  pinned?: boolean;
  archived?: boolean;
  pinnedBy?: string[];
  mutedBy?: string[];
  archivedBy?: string[];
  unreadBy?: Record<string, number>;
  messageReactions?: Record<string, { emoji: string; userIds: string[] }[]>;
  pinnedMessageIds?: string[];
  peerUsername?: string;
  peerId?: string;
  peerDeleted?: boolean;
  peerSuspended?: boolean;
  peerStatus?: 'active' | 'suspended' | 'deleted';
  lastMessage?: ChatMessage;
  unreadCount?: number;
  createdAt?: any;
  updatedAt?: any;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName?: string;
  senderAvatar?: string;
  text: string;
  timestamp: number; // Unix timestamp for sorting
  time?: string; // Display time (optional, can be derived)
  date?: string; // Display date (optional, can be derived)
  status: 'sent' | 'delivered' | 'read';
  type: MessageType;
  attachments?: {
    url: string;
    name: string;
    type: string;
    size?: string;
  }[];
  sharedItem?: SharedChatItem;
  reactions?: { emoji: string; userIds: string[] }[];
  edited?: boolean;
  pinned?: boolean;
  replyToId?: string;
  replyPreview?: {
    id: string;
    text: string;
    senderName?: string;
    type?: MessageType;
  };
}

/**
 * GeneratedImage
 * Metadados de uma imagem gerada por IA.
 */
export interface GeneratedImage {
  id: string;
  url: string;
  prompt: string;
  timestamp: number;
}

/**
 * GeneratedVideo
 * Metadados de um vídeo gerado por IA.
 */
export interface GeneratedVideo {
  id: string;
  url: string;
  prompt: string;
  timestamp: number;
}

/**
 * Transcription
 * Estrutura para transcrição de áudio/voz.
 */
export interface Transcription {
  role: 'user' | 'assistant';
  text: string;
}

/**
 * Event
 * Representa um evento acadêmico ou social na plataforma.
 */
export interface DisciplineSchedule {
  day: string;
  time: string;
}

export interface DisciplineLesson {
  id: string;
  title: string;
  date: string;
  watched: boolean;
  order?: number;
}

export interface DisciplineMaterial {
  id: string;
  name: string;
  type: 'PDF' | 'Slides' | 'Video' | 'Link' | 'Other';
  date: string;
  url: string;
  coverUrl?: string;
  section?: string;
  pageCount?: number;
  mimeType?: string;
  sizeBytes?: number;
  description?: string;
}

export type StudyProgressStatus = 'not_started' | 'in_progress' | 'review' | 'completed';

export interface StudyDocumentProgress {
  id: string;
  userId: string;
  disciplineId: string;
  materialId: string;
  materialName?: string;
  disciplineName?: string;
  lastPage: number;
  lastScrollRatio?: number;
  currentAnchor?: string;
  totalPages?: number;
  progressPercent: number;
  status: StudyProgressStatus;
  totalFocusedSeconds?: number;
  manualOverride?: boolean;
  completedAt?: number;
  lastOpenedAt: number;
  updatedAt: number;
}

export type StudyAnnotationKind =
  | 'highlight'
  | 'note'
  | 'bookmark'
  | 'question'
  | 'concept'
  | 'review'
  | 'drawing';

export type StudyHighlightStyle = 'highlight' | 'underline' | 'strikethrough';

export type StudyAnnotationColor = 'yellow' | 'green' | 'blue' | 'rose';

export interface StudyFreehandStroke {
  color: string;
  width: number;
  points: Array<{ x: number; y: number }>;
}

export type StudyBookmarkTag = 'important' | 'review_later' | 'doubt' | 'mastered' | 'exam';

export type StudyReviewState = 'new' | 'review' | 'remembered' | 'mastered';

export interface StudyDocumentAnnotation {
  id: string;
  userId: string;
  disciplineId: string;
  materialId: string;
  pageNumber: number;
  kind: StudyAnnotationKind;
  style?: StudyHighlightStyle;
  color?: StudyAnnotationColor;
  bookmarkTag?: StudyBookmarkTag;
  selectedText?: string;
  strokes?: StudyFreehandStroke[];
  docVersion?: string;
  anchor?: {
    startOffset?: number;
    endOffset?: number;
    rects?: Array<{ x: number; y: number; width: number; height: number }>;
    quote?: string;
  };
  title?: string;
  content?: string;
  answer?: string;
  tags?: string[];
  reviewState?: StudyReviewState;
  isResolved?: boolean;
  archived?: boolean;
  history?: Array<{ content?: string; updatedAt: number }>;
  createdAt: number;
  updatedAt: number;
}

export interface StudyAnchoredTask {
  id: string;
  userId: string;
  disciplineId: string;
  materialId: string;
  materialName?: string;
  pageNumber: number;
  title: string;
  selectedText?: string;
  status: 'todo' | 'doing' | 'done';
  priority: 'low' | 'medium' | 'high';
  energyLevel?: 'light' | 'medium' | 'deep';
  dueDate?: string;
  recurrence?: 'none' | 'daily' | 'weekly';
  dependsOnId?: string;
  createdAt: number;
  updatedAt: number;
}

export type StudySessionOutcome = 'partial' | 'completed' | 'paused' | 'not_recorded';

export interface StudySession {
  id: string;
  userId: string;
  disciplineId: string;
  disciplineName?: string;
  materialId: string;
  materialName?: string;
  startedAt: number;
  endedAt?: number;
  focusedSeconds: number;
  startPage: number;
  endPage?: number;
  pagesVisited?: number[];
  goal?: string;
  outcome?: StudySessionOutcome;
}

export interface StudyReadingPreferences {
  uiFontScale: 'sm' | 'md' | 'lg';
  defaultFitMode: 'width' | 'page' | 'height';
  viewMode: 'single' | 'continuous';
  contrastMode: 'normal' | 'sepia' | 'high';
  reducedMotion: boolean;
  lastOpenRailTab?: string | null;
  updatedAt?: number;
}

export type StudyNoteRelationLabel =
  | 'apoia'
  | 'contrasta'
  | 'é exemplo de'
  | 'causa'
  | 'depende de';

export interface StudyNoteConnection {
  id: string;
  fromNoteId: string;
  toNoteId: string;
  label: StudyNoteRelationLabel;
  style?: 'solid' | 'dashed';
}

export interface StudyNoteSnapshot {
  id: string;
  name: string;
  title: string;
  content: string;
  savedAt: number;
}

export type StudyNoteStatus = 'to_study' | 'in_progress' | 'reviewing' | 'mastered' | 'paused';
export type StudyNoteColor = 'yellow' | 'blue' | 'green' | 'rose' | 'lilac' | 'cream';
export type StudyNoteSourceType =
  | 'lesson'
  | 'material'
  | 'announcement'
  | 'assignment'
  | 'evaluation'
  | 'faq'
  | 'reminder'
  | 'discipline';

export interface StudyNoteSource {
  itemId?: string;
  itemType?: StudyNoteSourceType;
  itemTitle?: string;
  materialId?: string;
  pageNumber?: number;
  selectedText?: string;
  anchor?: Record<string, unknown>;
}

export interface StudyNote {
  id: string;
  userId: string;
  disciplineId: string;
  disciplineName?: string;
  title: string;
  content: string;
  contentFormat?: 'plain' | 'rich_text' | 'markdown';
  source?: StudyNoteSource;
  status: StudyNoteStatus;
  color: StudyNoteColor;
  tags: string[];
  groupId?: string;
  position?: number;
  importance?: 'low' | 'normal' | 'high';
  isPinned?: boolean;
  isArchived?: boolean;
  reviewAt?: number;
  lastReviewedAt?: number;
  linkedNoteIds?: string[];
  attachments?: Array<{ label: string; url: string }>;
  createdAt: number;
  updatedAt: number;
}

export interface StudyNoteGroup {
  id: string;
  userId: string;
  disciplineId: string;
  title: string;
  color?: string;
  position: number;
  collapsed?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface DisciplineFAQ {
  id: string;
  question: string;
  answer: string;
}

export interface DisciplineEvaluation {
  id: string;
  title: string;
  date: string;
  status: 'Agendada' | 'Pendente' | 'Concluída';
}

export interface DisciplineAssignment {
  id: string;
  title: string;
  description: string;
  dueDate: string;
  dueTime: string;
  points?: number;
  status: 'Aberto' | 'Encerrado' | 'Pendente';
  attachments?: { name: string; url: string }[];
}

export interface DisciplineAutoReminder {
  id: string;
  disciplineId: string;
  disciplineName: string;
  disciplineCode?: string;
  category: 'lesson' | 'material' | 'assignment' | 'evaluation' | 'faq' | 'update';
  title: string;
  message: string;
  createdAt: number;
}

export interface DisciplineAnnouncement {
  id: string;
  disciplineId: string;
  disciplineName: string;
  disciplineCode?: string;
  authorId: string;
  authorName: string;
  authorRole?: string;
  authorAvatar?: string;
  title?: string;
  content: string;
  priority?: 'normal' | 'important';
  createdAt: number;
}

export interface Discipline {
  id: string;
  name: string;
  code: string;
  description: string;
  semester: string;
  teacherId: string;
  teacherName: string;
  teacherAvatar: string;
  schedule: DisciplineSchedule[];
  room?: string;
  syllabusUrl?: string;
  themeColor: string;
  bannerImage?: string;
  members: string[]; // UIDs dos alunos inscritos
  status: 'active' | 'archived';
  type: 'public' | 'private';
  joinCode?: string | null; // Código de 6 dígitos para entrar em disciplinas privadas
  chatId?: string; // ID do grupo de chat da disciplina
  createdAt: any;
  updatedAt: any;
}

export interface ThothEvent {
  id: string;
  title: string;
  description: string;
  type: 'workshop' | 'palestra' | 'social' | 'estudo' | 'outro';
  date: any; // Timestamp do Firebase
  location: string;
  creatorId: string;
  participants: string[]; // UIDs confirmados
  interested: string[]; // UIDs interessados
  invited: string[]; // UIDs convidados
  maxParticipants?: number;
  coverImage?: string;
  createdAt: any;
}

/**
 * Pesquisas Acadêmicas (Questionários e Coleta Colaborativa)
 */
export type ResearchQuestionType =
  | 'short_text'
  | 'long_text'
  | 'single_choice'
  | 'multiple_choice'
  | 'scale'
  | 'yes_no';

export type ResearchStatus = 'draft' | 'published' | 'closed';

export interface ResearchQuestion {
  id: string;
  type: ResearchQuestionType;
  title: string;
  description?: string;
  required: boolean;
  options?: string[];
  scaleMin?: number;
  scaleMax?: number;
  scaleMinLabel?: string;
  scaleMaxLabel?: string;
}

export interface ResearchSettings {
  anonymous: boolean;
  oneResponsePerUser: boolean;
  targetResponses?: number;
  estimatedMinutes: number;
  deadline?: string;
  consentText?: string;
  targetAudience?: string;
}

export interface Research {
  id: string;
  title: string;
  description: string;
  area: string;
  tags: string[];
  status: ResearchStatus;
  authorId: string;
  authorName: string;
  authorUsername?: string;
  authorAvatar?: string;
  authorUniversity?: string;
  authorCourse?: string;
  questions: ResearchQuestion[];
  settings: ResearchSettings;
  responseCount: number;
  respondentIds: string[];
  createdAt: any;
  updatedAt: any;
  publishedAt?: any;
}

export interface ResearchResponse {
  id: string;
  researchId: string;
  respondentId?: string | null;
  respondentName?: string | null;
  respondentUniversity?: string | null;
  respondentCourse?: string | null;
  answers: Record<string, string | string[] | number>;
  submittedAt: any;
}

/**
 * Cópia pessoal de um material acadêmico na Minha Biblioteca do estudante.
 * Permite grifar, anotar e manter o arquivo mesmo se o professor remover o original da disciplina.
 */
export interface PersonalLibraryItem extends DisciplineMaterial {
  id: string;
  userId: string;
  sourceDisciplineId: string;
  sourceDisciplineName: string;
  sourceMaterialId: string;
  duplicatedAt: number;
  updatedAt: number;
  folder?: string;
  tags?: string[];
  isPersonalCopy: true;
}
