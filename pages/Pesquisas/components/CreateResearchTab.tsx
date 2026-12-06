import React, { useState } from 'react';
import {
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Copy,
  Save,
  Send,
  Settings2,
  AlignLeft,
  Type,
  CircleDot,
  CheckSquare,
  SlidersHorizontal,
  ToggleLeft,
  FileEdit,
  BarChart3,
  Lock,
  Unlock,
  Share2,
  Sparkles,
  Loader2,
  X,
  RotateCcw,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../../contexts/AuthContext';
import {
  Research,
  ResearchQuestion,
  ResearchQuestionType,
  ResearchSettings,
  ResearchStatus,
} from '../../../types';
import { ACADEMIC_AREAS, ResearchService } from '../../../modules/research/research.service';
import ResearchResultsModal from './ResearchResultsModal';

interface CreateResearchTabProps {
  myResearches: Research[];
}

const QUESTION_TYPES: Array<{
  type: ResearchQuestionType;
  label: string;
  shortLabel: string;
  icon: React.FC<{ size?: number; className?: string }>;
}> = [
  { type: 'single_choice', label: 'Múltipla escolha', shortLabel: '1 opção', icon: CircleDot },
  { type: 'multiple_choice', label: 'Caixas de seleção', shortLabel: 'Várias', icon: CheckSquare },
  { type: 'short_text', label: 'Texto curto', shortLabel: 'Curto', icon: Type },
  { type: 'long_text', label: 'Parágrafo', shortLabel: 'Longo', icon: AlignLeft },
  { type: 'scale', label: 'Escala Likert', shortLabel: 'Escala', icon: SlidersHorizontal },
  { type: 'yes_no', label: 'Sim ou Não', shortLabel: 'Sim/Não', icon: ToggleLeft },
];

const createQuestion = (type: ResearchQuestionType = 'single_choice'): ResearchQuestion => ({
  id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
  type,
  title: '',
  description: '',
  required: true,
  options: type === 'single_choice' || type === 'multiple_choice' ? ['Opção 1', 'Opção 2'] : undefined,
  scaleMin: type === 'scale' ? 1 : undefined,
  scaleMax: type === 'scale' ? 5 : undefined,
  scaleMinLabel: type === 'scale' ? 'Discordo totalmente' : undefined,
  scaleMaxLabel: type === 'scale' ? 'Concordo totalmente' : undefined,
});

const DEFAULT_SETTINGS: ResearchSettings = {
  anonymous: true,
  oneResponsePerUser: true,
  targetResponses: 50,
  estimatedMinutes: 3,
  deadline: '',
  targetAudience: 'Estudantes universitários',
  consentText:
    'Declaro que fui informado(a) sobre o objetivo acadêmico desta pesquisa e concordo voluntariamente em participar.',
};

const CreateResearchTab: React.FC<CreateResearchTabProps> = ({ myResearches }) => {
  const { user, userProfile } = useAuth();

  // Editor state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingStatus, setEditingStatus] = useState<ResearchStatus>('draft');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [area, setArea] = useState<string>(ACADEMIC_AREAS[0]);
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [questions, setQuestions] = useState<ResearchQuestion[]>([createQuestion('single_choice')]);
  const [settings, setSettings] = useState<ResearchSettings>(DEFAULT_SETTINGS);
  const [showSettings, setShowSettings] = useState(false);
  const [submitting, setSubmitting] = useState<'draft' | 'published' | null>(null);
  const [errorQuestionId, setErrorQuestionId] = useState<string | null>(null);

  // Results modal
  const [resultsResearch, setResultsResearch] = useState<Research | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setEditingStatus('draft');
    setTitle('');
    setDescription('');
    setArea(ACADEMIC_AREAS[0]);
    setTags([]);
    setTagInput('');
    setQuestions([createQuestion('single_choice')]);
    setSettings(DEFAULT_SETTINGS);
    setShowSettings(false);
  };

  const loadResearchForEdit = (item: Research) => {
    setEditingId(item.id);
    setEditingStatus(item.status);
    setTitle(item.title);
    setDescription(item.description);
    setArea(item.area || ACADEMIC_AREAS[0]);
    setTags(item.tags || []);
    setTagInput('');
    setQuestions(item.questions?.length ? item.questions : [createQuestion('single_choice')]);
    setSettings({ ...DEFAULT_SETTINGS, ...item.settings });
    toast.info(`Editando "${item.title}"`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAddTag = () => {
    const clean = tagInput.trim().replace(/^#/, '');
    if (!clean) return;
    if (tags.includes(clean)) {
      setTagInput('');
      return;
    }
    if (tags.length >= 5) {
      toast.error('Você pode adicionar no máximo 5 temas/tags.');
      return;
    }
    setTags([...tags, clean]);
    setTagInput('');
  };

  const handleAddQuestion = (type: ResearchQuestionType = 'single_choice') => {
    setErrorQuestionId(null);
    // Se houver apenas 1 pergunta inicial ainda sem enunciado, troca o tipo dela em vez de deixar a Pergunta 1 vazia
    if (questions.length === 1 && !questions[0].title.trim()) {
      updateQuestion(0, { type });
      toast.info('Tipo da pergunta 1 atualizado.');
      return;
    }
    setQuestions((prev) => [...prev, createQuestion(type)]);
  };

  const updateQuestion = (index: number, patch: Partial<ResearchQuestion>) => {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== index) return q;
        const next = { ...q, ...patch };
        if (patch.type) {
          if (patch.type === 'single_choice' || patch.type === 'multiple_choice') {
            next.options = q.options && q.options.length > 0 ? q.options : ['Opção 1', 'Opção 2'];
          }
          if (patch.type === 'scale') {
            next.scaleMin = q.scaleMin ?? 1;
            next.scaleMax = q.scaleMax ?? 5;
            next.scaleMinLabel = q.scaleMinLabel ?? 'Discordo totalmente';
            next.scaleMaxLabel = q.scaleMaxLabel ?? 'Concordo totalmente';
          }
        }
        return next;
      })
    );
  };

  const moveQuestion = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= questions.length) return;
    const copy = [...questions];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    setQuestions(copy);
  };

  const duplicateQuestion = (index: number) => {
    const original = questions[index];
    const clone: ResearchQuestion = {
      ...original,
      id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      options: original.options ? [...original.options] : undefined,
    };
    const copy = [...questions];
    copy.splice(index + 1, 0, clone);
    setQuestions(copy);
  };

  const removeQuestion = (index: number) => {
    if (questions.length <= 1) {
      toast.error('A pesquisa precisa ter pelo menos 1 pergunta.');
      return;
    }
    setQuestions((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSave = async (targetStatus: 'draft' | 'published') => {
    if (!user) {
      toast.error('Você precisa estar logado.');
      return;
    }
    if (!title.trim()) {
      toast.error('Informe um título para a sua pesquisa.');
      return;
    }

    setErrorQuestionId(null);

    const sanitizedAll = questions.map((q) => ({
      ...q,
      title: q.title.trim(),
      description: q.description?.trim() || '',
      options:
        q.type === 'single_choice' || q.type === 'multiple_choice'
          ? (q.options || []).map((o) => o.trim()).filter(Boolean)
          : undefined,
    }));

    // Ao publicar, descarta automaticamente perguntas deixadas totalmente sem enunciado se já houver outras preenchidas
    const filledQuestions = sanitizedAll.filter((q) => Boolean(q.title));
    const sanitizedQuestions =
      targetStatus === 'published' && filledQuestions.length > 0 ? filledQuestions : sanitizedAll;

    if (targetStatus === 'published') {
      const emptyTitleIdx = sanitizedQuestions.findIndex((q) => !q.title);
      if (emptyTitleIdx !== -1) {
        const targetId = sanitizedQuestions[emptyTitleIdx].id;
        setErrorQuestionId(targetId);
        toast.error(`Preencha o enunciado da pergunta ${emptyTitleIdx + 1} antes de publicar.`);
        const inputEl = document.getElementById(`question-title-${targetId}`);
        if (inputEl) {
          inputEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          inputEl.focus();
        }
        return;
      }
      const invalidChoiceIdx = sanitizedQuestions.findIndex(
        (q) => (q.type === 'single_choice' || q.type === 'multiple_choice') && (!q.options || q.options.length < 2)
      );
      if (invalidChoiceIdx !== -1) {
        const targetId = sanitizedQuestions[invalidChoiceIdx].id;
        setErrorQuestionId(targetId);
        toast.error(`A pergunta ${invalidChoiceIdx + 1} precisa de pelo menos 2 opções.`);
        const inputEl = document.getElementById(`question-title-${targetId}`);
        if (inputEl) {
          inputEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        return;
      }
    }

    setSubmitting(targetStatus);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        area,
        tags,
        status: targetStatus,
        authorId: user.uid,
        authorName:
          userProfile?.fullName || userProfile?.name || userProfile?.displayName || user.displayName || 'Pesquisador',
        authorUsername: (userProfile?.username || user.email?.split('@')[0] || 'pesquisador').replace(/^@/, ''),
        authorAvatar:
          userProfile?.photoURL ||
          userProfile?.avatar ||
          user.photoURL ||
          `https://api.dicebear.com/7.x/initials/svg?seed=${user.uid}`,
        authorUniversity: userProfile?.university || '',
        authorCourse: userProfile?.course || '',
        questions: sanitizedQuestions,
        settings: {
          ...settings,
          estimatedMinutes: Math.max(1, Number(settings.estimatedMinutes) || 2),
          targetResponses: settings.targetResponses ? Math.max(1, Number(settings.targetResponses)) : undefined,
        },
      };

      if (editingId) {
        await ResearchService.updateResearch(editingId, payload, editingStatus === 'published');
        toast.success(
          targetStatus === 'published'
            ? 'Pesquisa publicada e atualizada com sucesso!'
            : 'Rascunho atualizado com sucesso!'
        );
      } else {
        await ResearchService.createResearch(payload);
        toast.success(
          targetStatus === 'published'
            ? 'Pesquisa publicada! Ela já está visível em Explorar Pesquisas.'
            : 'Rascunho salvo em Minhas Pesquisas.'
        );
      }
      resetForm();
    } catch (error: any) {
      console.error('[CreateResearchTab] Error saving research:', error);
      toast.error(`Não foi possível salvar (${error?.code || 'erro'}).`);
    } finally {
      setSubmitting(null);
    }
  };

  const handleShareLink = async (item: Research) => {
    const url = `${window.location.origin}/#/pesquisas?researchId=${item.id}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Link da pesquisa copiado para compartilhar!');
    } catch {
      toast.error('Não foi possível copiar o link.');
    }
  };

  const handleToggleStatus = async (item: Research) => {
    const nextStatus: ResearchStatus = item.status === 'published' ? 'closed' : 'published';
    try {
      await ResearchService.updateStatus(item.id, nextStatus);
      toast.success(nextStatus === 'published' ? 'Pesquisa publicada!' : 'Coleta de respostas encerrada.');
    } catch {
      toast.error('Erro ao alterar status da pesquisa.');
    }
  };

  const handleDelete = async (item: Research) => {
    if (!window.confirm(`Deseja excluir permanentemente a pesquisa "${item.title}"?`)) return;
    try {
      await ResearchService.deleteResearch(item.id);
      if (editingId === item.id) resetForm();
      toast.success('Pesquisa excluída.');
    } catch {
      toast.error('Erro ao excluir pesquisa.');
    }
  };

  const statusBadge = (status: ResearchStatus) => {
    if (status === 'published') {
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 border border-[#006c55]/20 dark:border-emerald-400/20">
          Publicada
        </span>
      );
    }
    if (status === 'closed') {
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-200/80 dark:bg-white/10 text-slate-600 dark:text-slate-300">
          Encerrada
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/20">
        Rascunho
      </span>
    );
  };

  return (
    <div className="flex flex-col lg:flex-row gap-[30px] w-full items-start">
      {/* Coluna Principal (660px) — Construtor de Questionário */}
      <div className="w-full lg:w-[660px] flex flex-col gap-5">
        <div className="liquid-glass rounded-[24px] p-5 border border-white/40 dark:border-white/10 shadow-xl space-y-5">
          {/* Topo do Construtor */}
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400">
                {editingId ? 'Editando Questionário' : 'Novo Questionário Acadêmico'}
              </span>
              <h2 className="text-[19px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-tight mt-0.5">
                {editingId ? 'Ajustar Pesquisa' : 'Estruture sua Pesquisa'}
              </h2>
            </div>

            <div className="flex items-center gap-2">
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="h-8 px-3 rounded-full bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 text-slate-600 dark:text-slate-200 text-[11px] font-semibold flex items-center gap-1.5 transition-all"
                >
                  <RotateCcw size={12} />
                  <span>Nova</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowSettings((prev) => !prev)}
                className={`h-8 px-3 rounded-full border text-[11px] font-semibold flex items-center gap-1.5 transition-all ${
                  showSettings
                    ? 'bg-[#006c55] text-white border-[#006c55]'
                    : 'bg-white/80 dark:bg-slate-800/80 border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-[#006c55]/40'
                }`}
              >
                <Settings2 size={13} />
                <span>Participação</span>
              </button>
            </div>
          </div>

          {/* Informações Gerais */}
          <div className="space-y-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Título da pesquisa (ex.: Hábitos de estudo e uso de IA no ensino superior)"
              maxLength={140}
              className="w-full h-11 px-4 rounded-2xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 focus:border-[#006c55] dark:focus:border-emerald-400 text-[15px] font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 outline-none transition-all"
            />

            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Descreva o objetivo da pesquisa, quem pode participar e como os dados serão utilizados..."
              rows={3}
              maxLength={600}
              className="w-full p-3.5 rounded-2xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 focus:border-[#006c55] dark:focus:border-emerald-400 text-[13px] text-slate-700 dark:text-slate-200 placeholder:text-slate-400 outline-none resize-none leading-relaxed transition-all"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                  Área Acadêmica
                </label>
                <select
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 focus:border-[#006c55] dark:focus:border-emerald-400 text-[12.5px] font-medium text-slate-800 dark:text-slate-100 outline-none"
                >
                  {ACADEMIC_AREAS.map((item) => (
                    <option key={item} value={item} className="bg-white dark:bg-slate-900">
                      {item}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                  Temas / Palavras-chave ({tags.length}/5)
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddTag();
                      }
                    }}
                    placeholder="Ex.: TCC, saúde mental..."
                    maxLength={24}
                    className="flex-1 h-10 px-3 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 focus:border-[#006c55] dark:focus:border-emerald-400 text-[12.5px] text-slate-800 dark:text-slate-100 placeholder:text-slate-400 outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddTag}
                    className="h-10 px-3 rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-[#006c55] hover:text-white text-slate-700 dark:text-slate-200 text-[11px] font-semibold transition-all"
                  >
                    <Plus size={14} />
                  </button>
                </div>
              </div>
            </div>

            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#006c55]/10 dark:bg-emerald-500/15 border border-[#006c55]/20 dark:border-emerald-400/20 text-[11px] font-semibold text-[#006c55] dark:text-emerald-300"
                  >
                    #{tag}
                    <button
                      type="button"
                      onClick={() => setTags(tags.filter((t) => t !== tag))}
                      className="hover:text-rose-500"
                    >
                      <X size={11} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Configurações de Participação (colapsável) */}
          {showSettings && (
            <div className="p-4 rounded-2xl bg-slate-50/90 dark:bg-slate-900/60 border border-slate-200/80 dark:border-white/10 space-y-3.5 animate-in fade-in duration-200">
              <div className="flex items-center gap-2">
                <Settings2 size={14} className="text-[#006c55] dark:text-emerald-400" />
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  Opções de Participação
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white dark:bg-slate-800/70 border border-slate-200/70 dark:border-white/10 cursor-pointer">
                  <div>
                    <p className="text-[12.5px] font-semibold text-slate-800 dark:text-white">Coleta anônima</p>
                    <p className="text-[10.5px] text-slate-500 dark:text-slate-400">Não exibe o nome do participante</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.anonymous}
                    onChange={(e) => setSettings({ ...settings, anonymous: e.target.checked })}
                    className="w-4 h-4 accent-[#006c55]"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white dark:bg-slate-800/70 border border-slate-200/70 dark:border-white/10 cursor-pointer">
                  <div>
                    <p className="text-[12.5px] font-semibold text-slate-800 dark:text-white">1 resposta por pessoa</p>
                    <p className="text-[10.5px] text-slate-500 dark:text-slate-400">Evita respostas duplicadas</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.oneResponsePerUser}
                    onChange={(e) => setSettings({ ...settings, oneResponsePerUser: e.target.checked })}
                    className="w-4 h-4 accent-[#006c55]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    Tempo estimado (min)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={settings.estimatedMinutes}
                    onChange={(e) => setSettings({ ...settings, estimatedMinutes: Number(e.target.value) })}
                    className="w-full h-9 px-3 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 text-[12.5px] text-slate-800 dark:text-white outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    Meta de respostas
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={10000}
                    value={settings.targetResponses || ''}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        targetResponses: e.target.value ? Number(e.target.value) : undefined,
                      })
                    }
                    placeholder="Ex.: 50"
                    className="w-full h-9 px-3 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 text-[12.5px] text-slate-800 dark:text-white outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    Data limite (opcional)
                  </label>
                  <input
                    type="date"
                    value={settings.deadline || ''}
                    onChange={(e) => setSettings({ ...settings, deadline: e.target.value })}
                    className="w-full h-9 px-3 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 text-[12.5px] text-slate-800 dark:text-white outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  Público-alvo
                </label>
                <input
                  type="text"
                  value={settings.targetAudience || ''}
                  onChange={(e) => setSettings({ ...settings, targetAudience: e.target.value })}
                  placeholder="Ex.: Alunos de graduação em Engenharia ou áreas afins"
                  className="w-full h-9 px-3 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 text-[12.5px] text-slate-800 dark:text-white outline-none"
                />
              </div>

              <div>
                <label className="block text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  Termo de Consentimento (TCLE resumido)
                </label>
                <textarea
                  rows={2}
                  value={settings.consentText || ''}
                  onChange={(e) => setSettings({ ...settings, consentText: e.target.value })}
                  placeholder="Opcional: texto exibido antes de o participante iniciar o questionário..."
                  className="w-full p-2.5 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 text-[12px] text-slate-700 dark:text-slate-200 outline-none resize-none"
                />
              </div>
            </div>
          )}

          {/* Lista de Perguntas */}
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-600 dark:text-slate-300">
                Perguntas do Questionário ({questions.length})
              </span>
            </div>

            {questions.map((q, idx) => (
              <div
                key={q.id}
                className="p-4 rounded-2xl bg-white/80 dark:bg-slate-900/60 border border-slate-200/80 dark:border-white/10 space-y-3 transition-all hover:border-[#006c55]/35"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-[#006c55]/10 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 text-[11px] font-bold flex items-center justify-center tabular-nums">
                      {idx + 1}
                    </span>
                    <select
                      value={q.type}
                      onChange={(e) => updateQuestion(idx, { type: e.target.value as ResearchQuestionType })}
                      className="h-8 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200/80 dark:border-white/10 text-[11.5px] font-semibold text-slate-700 dark:text-slate-200 outline-none"
                    >
                      {QUESTION_TYPES.map((qt) => (
                        <option key={qt.type} value={qt.type} className="bg-white dark:bg-slate-900">
                          {qt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-1">
                    <label className="inline-flex items-center gap-1.5 mr-2 text-[11px] font-medium text-slate-500 dark:text-slate-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={q.required}
                        onChange={(e) => updateQuestion(idx, { required: e.target.checked })}
                        className="w-3.5 h-3.5 accent-[#006c55]"
                      />
                      Obrigatória
                    </label>
                    <button
                      type="button"
                      onClick={() => moveQuestion(idx, -1)}
                      disabled={idx === 0}
                      className="w-7 h-7 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-30 text-slate-500 flex items-center justify-center"
                      title="Mover para cima"
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveQuestion(idx, 1)}
                      disabled={idx === questions.length - 1}
                      className="w-7 h-7 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-30 text-slate-500 flex items-center justify-center"
                      title="Mover para baixo"
                    >
                      <ArrowDown size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => duplicateQuestion(idx)}
                      className="w-7 h-7 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 flex items-center justify-center"
                      title="Duplicar pergunta"
                    >
                      <Copy size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeQuestion(idx)}
                      className="w-7 h-7 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-500/15 text-slate-400 hover:text-rose-500 flex items-center justify-center"
                      title="Remover pergunta"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                <input
                  id={`question-title-${q.id}`}
                  type="text"
                  value={q.title}
                  onChange={(e) => {
                    if (errorQuestionId === q.id) setErrorQuestionId(null);
                    updateQuestion(idx, { title: e.target.value });
                  }}
                  placeholder={`Enunciado da pergunta ${idx + 1} (obrigatório para publicar)...`}
                  className={`w-full h-10 px-3.5 rounded-xl bg-slate-50/90 dark:bg-slate-800/70 border text-[13.5px] font-medium text-slate-900 dark:text-white placeholder:text-slate-400 outline-none transition-all ${
                    errorQuestionId === q.id
                      ? 'border-rose-500 ring-2 ring-rose-500/20'
                      : 'border-slate-200/80 dark:border-white/10 focus:border-[#006c55] dark:focus:border-emerald-400'
                  }`}
                />

                {/* Opções para múltipla escolha / checkboxes */}
                {(q.type === 'single_choice' || q.type === 'multiple_choice') && (
                  <div className="space-y-2 pl-2">
                    {(q.options || []).map((opt, optIdx) => (
                      <div key={optIdx} className="flex items-center gap-2">
                        <span className="w-3.5 h-3.5 rounded-full border border-slate-300 dark:border-slate-600 shrink-0" />
                        <input
                          type="text"
                          value={opt}
                          onChange={(e) => {
                            const updated = [...(q.options || [])];
                            updated[optIdx] = e.target.value;
                            updateQuestion(idx, { options: updated });
                          }}
                          placeholder={`Opção ${optIdx + 1}`}
                          className="flex-1 h-8 px-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-white/10 text-[12.5px] text-slate-800 dark:text-slate-100 outline-none focus:border-[#006c55]"
                        />
                        {(q.options?.length || 0) > 2 && (
                          <button
                            type="button"
                            onClick={() =>
                              updateQuestion(idx, {
                                options: (q.options || []).filter((_, i) => i !== optIdx),
                              })
                            }
                            className="text-slate-400 hover:text-rose-500 p-1"
                          >
                            <X size={13} />
                          </button>
                        )}
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        updateQuestion(idx, {
                          options: [...(q.options || []), `Opção ${(q.options?.length || 0) + 1}`],
                        })
                      }
                      className="text-[11.5px] font-semibold text-[#006c55] dark:text-emerald-400 hover:underline inline-flex items-center gap-1 pt-0.5"
                    >
                      <Plus size={12} />
                      Adicionar opção
                    </button>
                  </div>
                )}

                {/* Configuração da Escala Likert */}
                {q.type === 'scale' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pl-2">
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        Escala máxima
                      </label>
                      <select
                        value={q.scaleMax ?? 5}
                        onChange={(e) => updateQuestion(idx, { scaleMin: 1, scaleMax: Number(e.target.value) })}
                        className="w-full h-8 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200/70 dark:border-white/10 text-[12px] text-slate-800 dark:text-white outline-none"
                      >
                        <option value={5} className="bg-white dark:bg-slate-900">1 a 5</option>
                        <option value={7} className="bg-white dark:bg-slate-900">1 a 7</option>
                        <option value={10} className="bg-white dark:bg-slate-900">1 a 10</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        Rótulo do mínimo (1)
                      </label>
                      <input
                        type="text"
                        value={q.scaleMinLabel || ''}
                        onChange={(e) => updateQuestion(idx, { scaleMinLabel: e.target.value })}
                        placeholder="Discordo totalmente"
                        className="w-full h-8 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200/70 dark:border-white/10 text-[12px] text-slate-800 dark:text-white outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        Rótulo do máximo ({q.scaleMax ?? 5})
                      </label>
                      <input
                        type="text"
                        value={q.scaleMaxLabel || ''}
                        onChange={(e) => updateQuestion(idx, { scaleMaxLabel: e.target.value })}
                        placeholder="Concordo totalmente"
                        className="w-full h-8 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200/70 dark:border-white/10 text-[12px] text-slate-800 dark:text-white outline-none"
                      />
                    </div>
                  </div>
                )}

                {q.type === 'yes_no' && (
                  <div className="flex items-center gap-2 pl-2">
                    <span className="px-3 py-1 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300">
                      Sim
                    </span>
                    <span className="px-3 py-1 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300">
                      Não
                    </span>
                  </div>
                )}
              </div>
            ))}

            {/* Barra Rápida para Adicionar Pergunta */}
            <div className="p-3 rounded-2xl border border-dashed border-slate-300/90 dark:border-white/15 bg-white/40 dark:bg-white/[0.02] flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-1 flex items-center gap-1">
                <Plus size={13} className="text-[#006c55] dark:text-emerald-400" />
                Adicionar:
              </span>
              {QUESTION_TYPES.map((qt) => {
                const Icon = qt.icon;
                return (
                  <button
                    key={qt.type}
                    type="button"
                    onClick={() => handleAddQuestion(qt.type)}
                    className="h-8 px-2.5 rounded-full bg-white/85 dark:bg-slate-800/80 hover:bg-[#006c55] hover:text-white border border-slate-200/80 dark:border-white/10 text-[11px] font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5 transition-all active:scale-95"
                  >
                    <Icon size={12} />
                    <span>{qt.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Rodapé de Ações */}
          <div className="pt-3 border-t border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Sparkles size={13} className="text-[#006c55] dark:text-emerald-400" />
              {settings.anonymous ? 'Anônima' : 'Identificada'} · ~{settings.estimatedMinutes || 2} min
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={submitting !== null}
                onClick={() => handleSave('draft')}
                className="h-10 px-4 rounded-full bg-white/90 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 text-[12.5px] font-semibold flex items-center gap-2 transition-all active:scale-95 disabled:opacity-50"
              >
                {submitting === 'draft' ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                <span>Salvar Rascunho</span>
              </button>

              <button
                type="button"
                disabled={submitting !== null}
                onClick={() => handleSave('published')}
                className="h-10 px-5 rounded-full bg-[#006c55] hover:bg-[#005a46] text-white text-[12.5px] font-semibold flex items-center gap-2 shadow-lg shadow-[#006c55]/25 transition-all active:scale-95 disabled:opacity-50"
              >
                {submitting === 'published' ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                <span>Publicar Pesquisa</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Coluna Lateral (315px) — Minhas Pesquisas */}
      <aside className="w-full lg:w-[315px] flex flex-col gap-4">
        <div className="liquid-glass rounded-[24px] p-4 border border-white/40 dark:border-white/10 shadow-xl space-y-3.5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-[16px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none">
                Minhas Pesquisas
              </h3>
              <span className="text-[9.5px] uppercase tracking-[0.2em] font-medium text-[#006c55] dark:text-emerald-400 mt-1 block">
                {myResearches.length} {myResearches.length === 1 ? 'criada' : 'criadas'}
              </span>
            </div>
          </div>

          {myResearches.length === 0 ? (
            <div className="py-8 px-3 text-center rounded-2xl border border-dashed border-slate-200 dark:border-white/10 bg-white/40 dark:bg-white/[0.02]">
              <FileEdit size={22} className="mx-auto text-slate-400 mb-2" />
              <p className="text-[12.5px] font-semibold text-slate-700 dark:text-slate-200">Nenhum questionário ainda</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Seus rascunhos e pesquisas publicadas aparecerão aqui.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[620px] overflow-y-auto no-scrollbar pr-0.5">
              {myResearches.map((item) => {
                const isEditing = editingId === item.id;
                return (
                  <div
                    key={item.id}
                    className={`p-3.5 rounded-2xl border transition-all space-y-2.5 ${
                      isEditing
                        ? 'bg-[#006c55]/10 dark:bg-emerald-500/15 border-[#006c55]/40'
                        : 'bg-white/75 dark:bg-slate-900/60 border-slate-200/70 dark:border-white/10'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-[13px] font-semibold text-slate-900 dark:text-white leading-snug line-clamp-2">
                        {item.title}
                      </h4>
                      {statusBadge(item.status)}
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="truncate">{item.area}</span>
                      <span className="font-semibold text-slate-700 dark:text-slate-200 shrink-0 tabular-nums">
                        {item.responseCount} resp.
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-white/10">
                      <button
                        type="button"
                        onClick={() => loadResearchForEdit(item)}
                        className="h-7 px-2.5 rounded-full bg-slate-100 dark:bg-white/10 hover:bg-[#006c55] hover:text-white text-slate-700 dark:text-slate-200 text-[10.5px] font-semibold inline-flex items-center gap-1 transition-all"
                      >
                        <FileEdit size={11} />
                        Editar
                      </button>

                      <button
                        type="button"
                        onClick={() => setResultsResearch(item)}
                        className="h-7 px-2.5 rounded-full bg-[#006c55]/10 dark:bg-emerald-500/15 hover:bg-[#006c55] hover:text-white text-[#006c55] dark:text-emerald-300 text-[10.5px] font-semibold inline-flex items-center gap-1 transition-all"
                      >
                        <BarChart3 size={11} />
                        Respostas
                      </button>

                      {item.status === 'published' && (
                        <button
                          type="button"
                          onClick={() => handleShareLink(item)}
                          className="w-7 h-7 rounded-full bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 text-slate-600 dark:text-slate-200 flex items-center justify-center transition-all"
                          title="Copiar link"
                        >
                          <Share2 size={11} />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleToggleStatus(item)}
                        className="w-7 h-7 rounded-full bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 text-slate-600 dark:text-slate-200 flex items-center justify-center transition-all"
                        title={item.status === 'published' ? 'Encerrar coleta' : 'Publicar pesquisa'}
                      >
                        {item.status === 'published' ? <Lock size={11} /> : <Unlock size={11} />}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDelete(item)}
                        className="w-7 h-7 rounded-full bg-slate-100 dark:bg-white/10 hover:bg-rose-500 hover:text-white text-slate-500 dark:text-slate-300 flex items-center justify-center transition-all ml-auto"
                        title="Excluir"
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>

      {/* Modal de Resultados */}
      <ResearchResultsModal
        research={resultsResearch}
        onClose={() => setResultsResearch(null)}
      />
    </div>
  );
};

export default CreateResearchTab;
