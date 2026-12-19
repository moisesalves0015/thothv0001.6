import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Target,
  GraduationCap,
  Layers,
  HelpCircle,
  UserPlus,
  Upload,
  Trash2,
  Megaphone,
  Settings,
  Save,
  Loader2,
  Paperclip,
  AlertCircle,
  CheckCircle2,
  Check,
  Search,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../../firebase';
import { useAuth } from '../../../contexts/AuthContext';
import { DisciplineService } from '../../../modules/discipline/discipline.service';
import { renderPdfFileFirstPageBlob } from '../../../modules/discipline/pdf-cover.utils';
import { SearchService } from '../../../modules/search/search.service';
import { StorageService } from '../../../modules/storage/storage.service';
import { resolveUserAvatar } from '../../../modules/user/avatar.utils';
import ThothModalShell, { ThothModalTab } from '../../../components/shared/ThothModalShell';
import {
  Author,
  Discipline,
  DisciplineEvaluation,
  DisciplineFAQ,
  DisciplineLesson,
  DisciplineMaterial,
} from '../../../types';

export type TabType =
  | 'lesson'
  | 'assignment'
  | 'evaluation'
  | 'material'
  | 'announcement'
  | 'faq'
  | 'member'
  | 'settings';

interface RoadmapManagerProps {
  disciplineId: string;
  subject?: Discipline | null;
  lessons?: DisciplineLesson[];
  assignments?: any[];
  evaluations?: DisciplineEvaluation[];
  materials?: DisciplineMaterial[];
  faqs?: DisciplineFAQ[];
  members?: Author[];
  onClose: () => void;
  onSuccess: () => void;
  initialTab?: TabType;
}

const THEME_SWATCHES = ['#006c55', '#0f766e', '#1d4ed8', '#7c3aed', '#be123c', '#b45309', '#0f172a'];

const INPUT_CLASS =
  'w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-[16px] text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-[#006c55]/25 focus:border-[#006c55] transition-all';

const TEXTAREA_CLASS =
  'w-full p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-[16px] text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-[#006c55]/25 focus:border-[#006c55] transition-all resize-none';

const LABEL_CLASS =
  'block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5';

const RoadmapManager: React.FC<RoadmapManagerProps> = ({
  disciplineId,
  subject,
  lessons = [],
  assignments = [],
  evaluations = [],
  materials = [],
  faqs = [],
  members = [],
  onClose,
  onSuccess,
  initialTab,
}) => {
  const { user, userProfile } = useAuth();
  const [activeTab, setActiveTab] = useState<TabType>(initialTab || 'lesson');
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Form States
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [points, setPoints] = useState('');
  const [evalStatus, setEvalStatus] = useState('Agendada');
  const [materialCategory, setMaterialCategory] = useState<'PDF' | 'Slides' | 'Link'>('PDF');
  const [materialExternalUrl, setMaterialExternalUrl] = useState('');
  const [announcementPriority, setAnnouncementPriority] = useState<'normal' | 'important'>('normal');
  const [faqAnswer, setFaqAnswer] = useState('');
  const [faqPublic, setFaqPublic] = useState(true);
  const [memberInput, setMemberInput] = useState('');
  const [memberSuggestions, setMemberSuggestions] = useState<Author[]>([]);
  const [loadingMembersSearch, setLoadingMembersSearch] = useState(false);
  const [selectedNewMembers, setSelectedNewMembers] = useState<Author[]>([]);
  const [files, setFiles] = useState<
    { name: string; url: string; coverUrl?: string; type: 'mandatory' | 'complementary' | 'normal' }[]
  >([]);

  const existingMemberIds = useMemo(() => new Set(members.map((m) => m.id)), [members]);
  const [invitedMemberIds, setInvitedMemberIds] = useState<string[]>(
    () => (((subject as any)?.invitedMembers || []) as string[])
  );
  const invitedMemberSet = useMemo(() => new Set(invitedMemberIds), [invitedMemberIds]);
  const selectedMemberIds = useMemo(
    () => new Set(selectedNewMembers.map((m) => m.id)),
    [selectedNewMembers]
  );

  // Busca em tempo real de alunos ao digitar na aba Turma (com sugestões iniciais)
  useEffect(() => {
    if (activeTab !== 'member') return;
    let active = true;
    const term = memberInput.trim();

    const timer = window.setTimeout(async () => {
      setLoadingMembersSearch(true);
      try {
        const list =
          term.length >= 1
            ? await SearchService.searchUsers(term, { minLength: 1, maxResults: 25 })
            : await SearchService.getSuggestedUsers({ maxResults: 18 });
        if (active) setMemberSuggestions(list);
      } catch (err) {
        console.warn('[RoadmapManager] Erro ao buscar alunos:', err);
        if (active) setMemberSuggestions([]);
      } finally {
        if (active) setLoadingMembersSearch(false);
      }
    }, term ? 180 : 0);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [activeTab, memberInput]);

  const toggleSelectNewMember = (candidate: Author) => {
    if (existingMemberIds.has(candidate.id) || invitedMemberSet.has(candidate.id)) return;
    setSelectedNewMembers((prev) =>
      prev.some((m) => m.id === candidate.id)
        ? prev.filter((m) => m.id !== candidate.id)
        : [...prev, candidate]
    );
  };

  // Settings Tab States
  const [discName, setDiscName] = useState(subject?.name || '');
  const [discCode, setDiscCode] = useState(subject?.code || '');
  const [discSemester, setDiscSemester] = useState(subject?.semester || '');
  const [discRoom, setDiscRoom] = useState(subject?.room || '');
  const [discDescription, setDiscDescription] = useState(subject?.description || '');
  const [discThemeColor, setDiscThemeColor] = useState(subject?.themeColor || '#006c55');
  const [discStatus, setDiscStatus] = useState<'active' | 'archived'>(
    subject?.status === 'archived' ? 'archived' : 'active'
  );

  const resetItemFields = () => {
    setTitle('');
    setDescription('');
    setDate('');
    setTime('');
    setPoints('');
    setFaqAnswer('');
    setMaterialExternalUrl('');
    setMemberInput('');
    setSelectedNewMembers([]);
    setFiles([]);
  };

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    fileType: 'mandatory' | 'complementary' | 'normal'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploading(true);
      const ts = Date.now();
      const path = `disciplines/${disciplineId}/materials/${ts}_${file.name}`;
      const url = await StorageService.uploadFile(path, file);

      // Gera automaticamente a imagem da 1ª página (PDF ou imagem) para capa do livro sem depender de CORS
      let coverUrl: string | undefined;
      if (file.type.startsWith('image/')) {
        coverUrl = url;
      } else {
        const coverBlob = await renderPdfFileFirstPageBlob(file).catch(() => null);
        if (coverBlob) {
          const coverFile = new File([coverBlob], `${ts}_cover.jpg`, { type: 'image/jpeg' });
          const coverPath = `disciplines/${disciplineId}/materials/covers/${ts}_cover.jpg`;
          coverUrl = await StorageService.uploadFile(coverPath, coverFile).catch(() => undefined);
        }
      }

      setFiles((prev) => [...prev, { name: file.name, url, coverUrl, type: fileType }]);
      toast.success(`Arquivo "${file.name}" anexado!`);
    } catch (error) {
      console.error('Error uploading file:', error);
      toast.error('Erro ao fazer upload do arquivo.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleDeleteExisting = async (
    subcollection: 'lessons' | 'assignments' | 'evaluations' | 'materials' | 'faqs',
    itemId: string
  ) => {
    setDeletingId(itemId);
    try {
      await DisciplineService.deleteSubItem(disciplineId, subcollection, itemId);
      toast.success('Item removido com sucesso!');
      onSuccess();
    } catch {
      toast.error('Não foi possível remover o item.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleRemoveMember = async (memberUid: string) => {
    if (memberUid === subject?.teacherId) {
      toast.error('Não é possível remover o professor responsável.');
      return;
    }
    setDeletingId(memberUid);
    try {
      await DisciplineService.removeMember(disciplineId, memberUid);
      toast.success('Participante removido da turma.');
      onSuccess();
    } catch {
      toast.error('Erro ao remover participante.');
    } finally {
      setDeletingId(null);
    }
  };

  const resolveMemberUid = async (rawInput: string): Promise<string> => {
    const cleaned = rawInput.trim();
    if (!cleaned) return '';
    // Se começar com @ ou parecer username curto sem espaços, tenta resolver na coleção usernames
    const normalizedHandle = cleaned.replace(/^@/, '').toLowerCase();
    if (cleaned.startsWith('@') || normalizedHandle.length <= 24) {
      try {
        const snap = await getDoc(doc(db, 'usernames', normalizedHandle));
        if (snap.exists() && snap.data()?.uid) {
          return String(snap.data().uid);
        }
      } catch {
        // segue como UID direto
      }
    }
    return cleaned;
  };

  const handleSave = async () => {
    setLoading(true);
    try {
      if (activeTab === 'lesson') {
        if (!title.trim()) {
          toast.error('Informe o título da aula.');
          setLoading(false);
          return;
        }
        await DisciplineService.addLesson(disciplineId, {
          title: title.trim(),
          date: date ? date.split('-').reverse().join('/') : new Date().toLocaleDateString('pt-BR'),
          watched: false,
          order: Date.now(),
        });
        for (const file of files) {
          await DisciplineService.addMaterial(disciplineId, {
            name: `${file.name} (${file.type === 'mandatory' ? 'Obrigatório' : 'Complementar'})`,
            type: 'PDF',
            date: new Date().toLocaleDateString('pt-BR'),
            url: file.url,
            ...(file.coverUrl ? { coverUrl: file.coverUrl } : {}),
          } as any);
        }
        toast.success('Aula publicada no roteiro!');
      } else if (activeTab === 'assignment') {
        if (!title.trim()) {
          toast.error('Informe o título do trabalho.');
          setLoading(false);
          return;
        }
        await DisciplineService.addAssignment(disciplineId, {
          title: title.trim(),
          description: description.trim(),
          dueDate: date,
          dueTime: time,
          points: Number(points) || 0,
          status: 'Aberto',
          attachments: files.map((f) => ({ name: f.name, url: f.url })),
        });
        toast.success('Entrega de trabalho criada!');
      } else if (activeTab === 'evaluation') {
        if (!title.trim()) {
          toast.error('Informe o nome da avaliação.');
          setLoading(false);
          return;
        }
        await DisciplineService.addEvaluation(disciplineId, {
          title: title.trim(),
          date: date ? date.split('-').reverse().join('/') : 'A definir',
          status: evalStatus || 'Agendada',
        });
        toast.success('Avaliação agendada!');
      } else if (activeTab === 'material') {
        if (files.length === 0 && !materialExternalUrl.trim()) {
          toast.error('Envie um arquivo ou informe um link externo.');
          setLoading(false);
          return;
        }
        for (const file of files) {
          await DisciplineService.addMaterial(disciplineId, {
            name: title.trim() || file.name,
            type: materialCategory,
            date: new Date().toLocaleDateString('pt-BR'),
            url: file.url,
            ...(file.coverUrl ? { coverUrl: file.coverUrl } : {}),
          } as any);
        }
        if (materialExternalUrl.trim()) {
          await DisciplineService.addMaterial(disciplineId, {
            name: title.trim() || 'Material externo',
            type: materialCategory,
            date: new Date().toLocaleDateString('pt-BR'),
            url: materialExternalUrl.trim(),
          });
        }
        toast.success('Material publicado para a turma!');
      } else if (activeTab === 'announcement') {
        if (!description.trim()) {
          toast.error('Escreva o conteúdo do aviso.');
          setLoading(false);
          return;
        }
        if (subject && user) {
          await DisciplineService.addAnnouncement(subject, {
            authorId: user.uid,
            authorName: userProfile?.fullName || userProfile?.name || user.displayName || 'Professor',
            authorAvatar: userProfile?.photoURL || user.photoURL || '',
            authorRole: 'Professor',
            title: title.trim() || undefined,
            content: description.trim(),
            priority: announcementPriority,
          });
          toast.success('Aviso publicado para toda a turma!');
        }
      } else if (activeTab === 'faq') {
        if (!title.trim()) {
          toast.error('Informe a pergunta frequente.');
          setLoading(false);
          return;
        }
        await DisciplineService.addFAQ(disciplineId, {
          question: title.trim(),
          answer: faqAnswer.trim(),
          ...(faqPublic ? { isPublic: true, status: 'answered' } : { isPublic: false, status: 'answered' }),
        } as any);
        toast.success('Dúvida adicionada ao FAQ!');
      } else if (activeTab === 'member') {
        const targetUids: string[] = selectedNewMembers.map((m) => m.id);
        if (targetUids.length === 0 && memberInput.trim()) {
          const resolvedUid = await resolveMemberUid(memberInput);
          if (resolvedUid) targetUids.push(resolvedUid);
        }
        if (targetUids.length === 0) {
          toast.error('Selecione um ou mais alunos para enviar o convite.');
          setLoading(false);
          return;
        }
        const invitedCount = await DisciplineService.inviteMembers(disciplineId, targetUids, {
          uid: user?.uid || subject?.teacherId || '',
          name: userProfile?.fullName || userProfile?.name || user?.displayName || subject?.teacherName || 'Professor',
          avatar: userProfile?.photoURL || user?.photoURL || subject?.teacherAvatar || '',
        });
        if (invitedCount === 0) {
          toast.info('Os alunos selecionados já fazem parte da turma ou já possuem convite pendente.');
          setLoading(false);
          return;
        }
        setInvitedMemberIds((prev) => Array.from(new Set([...prev, ...targetUids])));
        toast.success(
          invitedCount === 1
            ? 'Convite enviado! O aluno precisa aceitar para entrar na disciplina.'
            : `${invitedCount} convites enviados! Os alunos precisam aceitar para entrar na disciplina.`
        );
      } else if (activeTab === 'settings') {
        if (!discName.trim()) {
          toast.error('O nome da disciplina é obrigatório.');
          setLoading(false);
          return;
        }
        await DisciplineService.updateDisciplineInfo(disciplineId, {
          name: discName.trim(),
          code: discCode.trim(),
          semester: discSemester.trim(),
          room: discRoom.trim(),
          description: discDescription.trim(),
          themeColor: discThemeColor,
          status: discStatus,
        });
        toast.success('Configurações da disciplina atualizadas!');
      }

      resetItemFields();
      onSuccess();
      onClose();
    } catch (error) {
      console.error('Error saving roadmap item:', error);
      toast.error('Não foi possível salvar. Verifique os dados e tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  const tabs: ThothModalTab[] = [
    { id: 'lesson', label: 'Aulas', icon: <BookOpen size={13} />, badge: lessons.length },
    { id: 'assignment', label: 'Trabalhos', icon: <Target size={13} />, badge: assignments.length },
    { id: 'evaluation', label: 'Avaliações', icon: <GraduationCap size={13} />, badge: evaluations.length },
    { id: 'material', label: 'Materiais', icon: <Layers size={13} />, badge: materials.length },
    { id: 'announcement', label: 'Avisos', icon: <Megaphone size={13} /> },
    { id: 'faq', label: 'Dúvidas', icon: <HelpCircle size={13} />, badge: faqs.length },
    { id: 'member', label: 'Turma', icon: <UserPlus size={13} />, badge: members.length },
    { id: 'settings', label: 'Config.', icon: <Settings size={13} /> },
  ];

  const primaryActionLabel: Record<TabType, string> = {
    lesson: 'Publicar Aula',
    assignment: 'Publicar Trabalho',
    evaluation: 'Agendar Avaliação',
    material: 'Publicar Material',
    announcement: 'Enviar Aviso',
    faq: 'Salvar Dúvida',
    member:
      selectedNewMembers.length > 1
        ? `Enviar Convites (${selectedNewMembers.length})`
        : selectedNewMembers.length === 1
        ? 'Enviar Convite (1)'
        : 'Enviar Convite',
    settings: 'Salvar Disciplina',
  };

  return (
    <ThothModalShell
      isOpen={true}
      onClose={onClose}
      eyebrow="Gerenciador da Disciplina"
      title={subject?.name || 'Gerenciar Disciplina'}
      subtitle="Publique conteúdos, gerencie a turma e personalize a experiência social dos alunos."
      tabs={tabs}
      activeTab={activeTab}
      onTabChange={(tabId) => setActiveTab(tabId as TabType)}
      maxWidthClass="max-w-3xl"
      footer={
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 w-full">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            Fechar
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={loading || uploading}
            className="h-10 px-5 rounded-xl bg-[#006c55] hover:bg-[#005a46] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 shadow-md shadow-[#006c55]/20 disabled:opacity-50 transition-all active:scale-95"
          >
            {loading ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            <span>{primaryActionLabel[activeTab]}</span>
          </button>
        </div>
      }
    >
      <div className="px-4 py-5 sm:px-6 sm:py-6 space-y-5">
        {/* ABA 1: AULAS */}
        {activeTab === 'lesson' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="sm:col-span-2">
                <label className={LABEL_CLASS}>Título da Aula</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: Aula 04 — Arquitetura de Sistemas"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Data da Aula</label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div>
              <label className={LABEL_CLASS}>Anexar Material Complementar (Opcional)</label>
              <label className="flex items-center justify-center gap-2.5 p-4 border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-2xl hover:border-[#006c55]/50 cursor-pointer transition-all bg-slate-50/60 dark:bg-slate-800/40">
                <input
                  type="file"
                  className="hidden"
                  onChange={(e) => handleFileUpload(e, 'mandatory')}
                  disabled={uploading}
                />
                {uploading ? (
                  <Loader2 size={18} className="animate-spin text-[#006c55]" />
                ) : (
                  <Upload size={18} className="text-[#006c55]" />
                )}
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {uploading ? 'Enviando arquivo...' : 'Selecionar PDF, Slides ou DOCX'}
                </span>
              </label>
              {files.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {files.map((f, i) => (
                    <span
                      key={i}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 text-xs font-medium border border-emerald-200/70 dark:border-emerald-400/25"
                    >
                      <Paperclip size={11} />
                      <span className="max-w-[180px] truncate">{f.name}</span>
                      <button
                        type="button"
                        onClick={() => setFiles((prev) => prev.filter((_, idx) => idx !== i))}
                      >
                        <X size={11} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {lessons.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <p className={LABEL_CLASS}>Aulas já cadastradas ({lessons.length})</p>
                <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                  {lessons.map((l) => (
                    <div
                      key={l.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {l.title}
                        </p>
                        <p className="text-[10.5px] text-slate-400">{l.date}</p>
                      </div>
                      <button
                        type="button"
                        disabled={deletingId === l.id}
                        onClick={() => handleDeleteExisting('lessons', l.id)}
                        className="w-8 h-8 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/15 flex items-center justify-center shrink-0"
                        title="Remover aula"
                      >
                        {deletingId === l.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={14} />}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ABA 2: TRABALHOS */}
        {activeTab === 'assignment' && (
          <div className="space-y-4">
            <div>
              <label className={LABEL_CLASS}>Título do Trabalho</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex: Projeto Prático 01 — Protótipo Interativo"
                className={INPUT_CLASS}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className={LABEL_CLASS}>Data de Entrega</label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Horário Limite</label>
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Pontuação (Opcional)</label>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={points}
                  onChange={(e) => setPoints(e.target.value)}
                  placeholder="Ex: 10"
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div>
              <label className={LABEL_CLASS}>Instruções e Critérios</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Descreva os requisitos, formato de entrega e critérios de avaliação..."
                className={TEXTAREA_CLASS}
              />
            </div>

            {assignments.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <p className={LABEL_CLASS}>Trabalhos cadastrados ({assignments.length})</p>
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {assignments.map((a) => (
                    <div
                      key={a.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {a.title}
                        </p>
                        <p className="text-[10.5px] text-slate-400">
                          Prazo: {a.dueDate ? a.dueDate.split('-').reverse().join('/') : '--/--'}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={deletingId === a.id}
                        onClick={() => handleDeleteExisting('assignments', a.id)}
                        className="w-8 h-8 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/15 flex items-center justify-center shrink-0"
                        title="Remover trabalho"
                      >
                        {deletingId === a.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={14} />}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ABA 3: AVALIAÇÕES */}
        {activeTab === 'evaluation' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className={LABEL_CLASS}>Nome da Avaliação</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: P1 — Prova Teórica"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Data</label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div>
              <label className={LABEL_CLASS}>Status</label>
              <select
                value={evalStatus}
                onChange={(e) => setEvalStatus(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="Agendada">Agendada</option>
                <option value="Confirmada">Confirmada</option>
                <option value="Em correção">Em correção</option>
                <option value="Concluída">Concluída</option>
              </select>
            </div>

            {evaluations.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <p className={LABEL_CLASS}>Avaliações cadastradas ({evaluations.length})</p>
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {evaluations.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {ev.title}
                        </p>
                        <p className="text-[10.5px] text-slate-400">
                          {ev.date} · {ev.status}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={deletingId === ev.id}
                        onClick={() => handleDeleteExisting('evaluations', ev.id)}
                        className="w-8 h-8 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/15 flex items-center justify-center shrink-0"
                        title="Remover avaliação"
                      >
                        {deletingId === ev.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={14} />}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ABA 4: MATERIAIS */}
        {activeTab === 'material' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className={LABEL_CLASS}>Nome do Material (Opcional se enviar arquivo)</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: Apostila Completa — Capítulo 2"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Tipo</label>
                <select
                  value={materialCategory}
                  onChange={(e) => setMaterialCategory(e.target.value as any)}
                  className={INPUT_CLASS}
                >
                  <option value="PDF">PDF / Texto</option>
                  <option value="Slides">Slides</option>
                  <option value="Link">Link Externo</option>
                </select>
              </div>
            </div>

            <label className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-2xl hover:border-[#006c55]/50 cursor-pointer transition-all bg-slate-50/60 dark:bg-slate-800/40 text-center">
              <input
                type="file"
                className="hidden"
                onChange={(e) => handleFileUpload(e, 'normal')}
                disabled={uploading}
              />
              {uploading ? (
                <Loader2 size={26} className="animate-spin text-[#006c55] mb-2" />
              ) : (
                <Upload size={26} className="text-[#006c55] mb-2" />
              )}
              <span className="text-xs font-bold text-slate-800 dark:text-white">
                {uploading ? 'Enviando arquivo...' : 'Toque para enviar PDF, Slides ou DOCX'}
              </span>
              <span className="text-[10.5px] text-slate-400 mt-0.5">
                Os alunos poderão baixar, curtir, comentar e criar fichamentos
              </span>
            </label>

            <div>
              <label className={LABEL_CLASS}>Ou cole um Link Externo (Drive, Artigo, Vídeo)</label>
              <input
                type="url"
                value={materialExternalUrl}
                onChange={(e) => setMaterialExternalUrl(e.target.value)}
                placeholder="https://..."
                className={INPUT_CLASS}
              />
            </div>

            {materials.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <p className={LABEL_CLASS}>Materiais publicados ({materials.length})</p>
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {materials.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {m.name}
                        </p>
                        <p className="text-[10.5px] text-slate-400">
                          {m.type} · {m.date}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={deletingId === m.id}
                        onClick={() => handleDeleteExisting('materials', m.id)}
                        className="w-8 h-8 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/15 flex items-center justify-center shrink-0"
                        title="Remover material"
                      >
                        {deletingId === m.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={14} />}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ABA 5: AVISOS */}
        {activeTab === 'announcement' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className={LABEL_CLASS}>Título do Aviso (Opcional)</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: Mudança de sala na próxima aula"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Prioridade</label>
                <select
                  value={announcementPriority}
                  onChange={(e) => setAnnouncementPriority(e.target.value as any)}
                  className={INPUT_CLASS}
                >
                  <option value="normal">Normal</option>
                  <option value="important">Importante</option>
                </select>
              </div>
            </div>
            <div>
              <label className={LABEL_CLASS}>Mensagem para a Turma</label>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Escreva o comunicado para os alunos reagirem e comentarem..."
                className={TEXTAREA_CLASS}
              />
            </div>
          </div>
        )}

        {/* ABA 6: DÚVIDAS (FAQ) */}
        {activeTab === 'faq' && (
          <div className="space-y-4">
            <div>
              <label className={LABEL_CLASS}>Pergunta Frequente</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex: Como funciona a reposição de provas?"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Resposta Oficial</label>
              <textarea
                rows={3}
                value={faqAnswer}
                onChange={(e) => setFaqAnswer(e.target.value)}
                placeholder="Escreva a resposta clara para os estudantes..."
                className={TEXTAREA_CLASS}
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={faqPublic}
                onChange={(e) => setFaqPublic(e.target.checked)}
                className="rounded accent-[#006c55]"
              />
              <span>Visível para toda a turma na caixa de Dúvidas</span>
            </label>

            {faqs.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <p className={LABEL_CLASS}>Dúvidas cadastradas ({faqs.length})</p>
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {faqs.map((f) => (
                    <div
                      key={f.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70"
                    >
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {f.question}
                      </p>
                      <button
                        type="button"
                        disabled={deletingId === f.id}
                        onClick={() => handleDeleteExisting('faqs', f.id)}
                        className="w-8 h-8 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/15 flex items-center justify-center shrink-0"
                        title="Remover dúvida"
                      >
                        {deletingId === f.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={14} />}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ABA 7: TURMA / MATRICULAR (BUSCA EM TEMPO REAL + SELEÇÃO MÚLTIPLA PERSISTENTE) */}
        {activeTab === 'member' && (
          <div className="space-y-4">
            {/* Campo de busca instantânea */}
            <div>
              <label className={LABEL_CLASS}>Buscar alunos para convidar</label>
              <div className="relative">
                <Search
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                />
                <input
                  type="text"
                  value={memberInput}
                  onChange={(e) => setMemberInput(e.target.value)}
                  placeholder="Digite o nome, @username ou curso do aluno..."
                  className={`${INPUT_CLASS} pl-10 pr-9`}
                />
                {memberInput && (
                  <button
                    type="button"
                    onClick={() => setMemberInput('')}
                    aria-label="Limpar busca de alunos"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white flex items-center justify-center"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            </div>

            {/* Alunos já selecionados (nunca somem ao mudar a busca) */}
            {selectedNewMembers.length > 0 && (
              <div className="p-3 rounded-2xl bg-[#006c55]/[0.06] dark:bg-emerald-500/10 border border-[#006c55]/20 dark:border-emerald-400/25 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#006c55] dark:text-emerald-300">
                    Selecionados para convidar ({selectedNewMembers.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedNewMembers([])}
                    className="text-[11px] font-semibold text-slate-500 hover:text-rose-500 transition-colors"
                  >
                    Limpar seleção
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selectedNewMembers.map((sel) => (
                    <span
                      key={sel.id}
                      className="inline-flex items-center gap-1.5 pl-1 pr-2 py-1 rounded-full bg-white dark:bg-slate-800 border border-[#006c55]/25 dark:border-emerald-400/30 shadow-sm text-[11.5px] font-semibold text-slate-800 dark:text-slate-100"
                    >
                      <img
                        src={resolveUserAvatar(sel.avatar, sel.name)}
                        alt={sel.name}
                        className="w-5 h-5 rounded-full object-cover shrink-0"
                      />
                      <span className="max-w-[140px] truncate">{sel.name}</span>
                      <button
                        type="button"
                        onClick={() => toggleSelectNewMember(sel)}
                        aria-label={`Remover ${sel.name} da seleção`}
                        className="w-4 h-4 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-500 hover:text-rose-500 flex items-center justify-center transition-colors"
                      >
                        <X size={10} />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Sugestões ao digitar (estilo Novo Grupo) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className={LABEL_CLASS + ' mb-0'}>
                  {memberInput.trim()
                    ? `Sugestões para "${memberInput.trim()}"`
                    : 'Sugestões de alunos na rede'}
                </p>
                {loadingMembersSearch && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#006c55] dark:text-emerald-400">
                    <Loader2 size={12} className="animate-spin" />
                    Buscando...
                  </span>
                )}
              </div>

              <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                {!loadingMembersSearch && memberSuggestions.length === 0 ? (
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70 text-center">
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Nenhum aluno encontrado para "{memberInput.trim()}"
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Tente digitar parte do nome ou o @username sem espaços.
                    </p>
                  </div>
                ) : (
                  memberSuggestions.map((candidate) => {
                    const alreadyIn = existingMemberIds.has(candidate.id);
                    const alreadyInvited = invitedMemberSet.has(candidate.id);
                    const isDisabled = alreadyIn || alreadyInvited;
                    const isSelected = selectedMemberIds.has(candidate.id);

                    return (
                      <button
                        key={candidate.id}
                        type="button"
                        disabled={isDisabled}
                        onClick={() => toggleSelectNewMember(candidate)}
                        className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl border text-left transition-all ${
                          isDisabled
                            ? 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200/60 dark:border-slate-700/50 opacity-70 cursor-default'
                            : isSelected
                            ? 'bg-[#006c55]/10 dark:bg-emerald-500/15 border-[#006c55]/40 dark:border-emerald-400/40'
                            : 'bg-white/90 dark:bg-slate-800/70 border-slate-200/75 dark:border-slate-700/70 hover:border-[#006c55]/40 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <img
                            src={resolveUserAvatar(candidate.avatar, candidate.name)}
                            alt={candidate.name}
                            className="w-8 h-8 rounded-full object-cover border border-white dark:border-slate-700 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                              {candidate.name}
                            </p>
                            <p className="text-[10.5px] text-slate-400 truncate">
                              @{String(candidate.username || 'usuario').replace(/^@/, '')}
                              {candidate.university ? ` · ${candidate.university}` : ''}
                            </p>
                          </div>
                        </div>

                        {alreadyIn ? (
                          <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                            Já na turma
                          </span>
                        ) : alreadyInvited ? (
                          <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 shrink-0">
                            Convite enviado
                          </span>
                        ) : (
                          <span
                            className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 transition-all ${
                              isSelected
                                ? 'bg-[#006c55] border-[#006c55] text-white'
                                : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600 text-transparent'
                            }`}
                          >
                            <Check size={13} strokeWidth={2.5} />
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {members.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <p className={LABEL_CLASS}>Participantes atuais ({members.length})</p>
                <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                  {members.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={resolveUserAvatar(m.avatar, m.name)}
                          alt={m.name}
                          className="w-8 h-8 rounded-full object-cover border border-white dark:border-slate-700 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                            {m.name}
                          </p>
                          <p className="text-[10.5px] text-slate-400 truncate">
                            {m.username ? `@${m.username.replace(/^@/, '')}` : m.id}
                          </p>
                        </div>
                      </div>
                      {m.id === subject?.teacherId ? (
                        <span className="px-2 py-0.5 rounded-full bg-[#006c55]/10 text-[#006c55] dark:text-emerald-300 text-[10px] font-bold">
                          Professor
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={deletingId === m.id}
                          onClick={() => handleRemoveMember(m.id)}
                          className="w-8 h-8 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/15 flex items-center justify-center shrink-0"
                          title="Remover da turma"
                        >
                          {deletingId === m.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={14} />}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ABA 8: CONFIGURAÇÕES DA DISCIPLINA */}
        {activeTab === 'settings' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className={LABEL_CLASS}>Nome da Disciplina</label>
                <input
                  type="text"
                  value={discName}
                  onChange={(e) => setDiscName(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Código</label>
                <input
                  type="text"
                  value={discCode}
                  onChange={(e) => setDiscCode(e.target.value)}
                  placeholder="Ex: COMP101"
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className={LABEL_CLASS}>Semestre</label>
                <input
                  type="text"
                  value={discSemester}
                  onChange={(e) => setDiscSemester(e.target.value)}
                  placeholder="Ex: 2026.2"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Sala / Local</label>
                <input
                  type="text"
                  value={discRoom}
                  onChange={(e) => setDiscRoom(e.target.value)}
                  placeholder="Ex: Bloco F · Sala 402"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Status</label>
                <select
                  value={discStatus}
                  onChange={(e) => setDiscStatus(e.target.value as any)}
                  className={INPUT_CLASS}
                >
                  <option value="active">Em andamento</option>
                  <option value="archived">Arquivada</option>
                </select>
              </div>
            </div>

            <div>
              <label className={LABEL_CLASS}>Descrição / Ementa Resumida</label>
              <textarea
                rows={3}
                value={discDescription}
                onChange={(e) => setDiscDescription(e.target.value)}
                placeholder="Apresente a proposta da disciplina aos alunos..."
                className={TEXTAREA_CLASS}
              />
            </div>

            <div>
              <label className={LABEL_CLASS}>Cor Tema da Disciplina</label>
              <div className="flex items-center gap-2.5 flex-wrap">
                {THEME_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setDiscThemeColor(hex)}
                    style={{ backgroundColor: hex }}
                    className={`w-8 h-8 rounded-full flex items-center justify-center transition-transform ${
                      discThemeColor === hex ? 'ring-2 ring-offset-2 ring-[#006c55] scale-110' : 'opacity-80 hover:opacity-100'
                    }`}
                  >
                    {discThemeColor === hex && <CheckCircle2 size={14} className="text-white" />}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </ThothModalShell>
  );
};

export default RoadmapManager;
