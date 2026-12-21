import React, { useEffect, useRef, useState } from 'react';
import {
  Archive,
  BookOpen,
  Brain,
  Check,
  CheckCircle2,
  Clock3,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Heading2,
  List,
  ListChecks,
  Loader2,
  Lock,
  Pin,
  Printer,
  Quote,
  Save,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  StudyNote,
  StudyNoteColor,
  StudyNoteGroup,
  StudyNoteStatus,
} from '../../../types';
import { exportNoteAsMarkdown } from '../../../modules/study-notes/study-notes.service';
import {
  NOTE_COLOR_META,
  NOTE_STATUS_META,
  SOURCE_TYPE_LABELS,
  STUDY_NOTE_TEMPLATES,
  SUGGESTED_TAGS,
} from './study-notes.tokens';

export type EditorSaveState = 'saved' | 'saving' | 'pending' | 'local';

interface StudyNoteEditorProps {
  note: StudyNote;
  groups: StudyNoteGroup[];
  allNotes?: StudyNote[];
  onSelectLinkedNote?: (noteId: string) => void;
  saveState: EditorSaveState;
  onChange: (patch: Partial<StudyNote>) => void;
  onManualSave: () => void;
  onDuplicate: () => void;
  onArchive: () => void;
  onDelete: () => void;
  onConvertToReviewCard: () => void;
  onOpenSource: (note: StudyNote) => void;
  onClose: () => void;
}

/**
 * Editor privado e confortável do Toffee Minhas notas:
 * - Painel amplo no desktop e tela própria no mobile
 * - Autosave com estados claros, barra de formatação, cores com significado,
 *   tags personalizadas, status, grupo, revisão programada, templates e exportação.
 */
const StudyNoteEditor: React.FC<StudyNoteEditorProps> = ({
  note,
  groups,
  allNotes = [],
  onSelectLinkedNote,
  saveState,
  onChange,
  onManualSave,
  onDuplicate,
  onArchive,
  onDelete,
  onConvertToReviewCard,
  onOpenSource,
  onClose,
}) => {
  const [newTag, setNewTag] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [snapshots, setSnapshots] = useState<Array<{ id: string; name: string; title: string; content: string; savedAt: number }>>(() => {
    try {
      const raw = localStorage.getItem(`thoth_note_snapshots_${note.id}`);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setConfirmDelete(false);
    try {
      const raw = localStorage.getItem(`thoth_note_snapshots_${note.id}`);
      setSnapshots(raw ? JSON.parse(raw) : []);
    } catch {
      setSnapshots([]);
    }
  }, [note.id]);

  // Backlinks clicáveis: encontra outras notas que citam [[Título]] desta nota
  const backlinks = React.useMemo(() => {
    const myTitle = (note.title || '').trim().toLowerCase();
    if (!myTitle || myTitle.length < 2) return [];
    return allNotes.filter(
      (other) =>
        other.id !== note.id &&
        !other.isArchived &&
        ((other.content || '').toLowerCase().includes(`[[${myTitle}]]`) ||
          (note.source?.materialId &&
            other.source?.materialId === note.source.materialId))
    );
  }, [allNotes, note.id, note.title, note.source?.materialId]);

  const handleSaveSnapshot = () => {
    const snap = {
      id: `snap_${Date.now()}`,
      name: `Versão ${snapshots.length + 1}`,
      title: note.title,
      content: note.content,
      savedAt: Date.now(),
    };
    const next = [snap, ...snapshots].slice(0, 8);
    setSnapshots(next);
    try {
      localStorage.setItem(`thoth_note_snapshots_${note.id}`, JSON.stringify(next));
    } catch {
      // ignore
    }
    toast.success(`${snap.name} salva! Você pode restaurar a qualquer momento.`);
  };

  const colorMeta = NOTE_COLOR_META[note.color || 'cream'];

  const insertSnippet = (snippet: string) => {
    const el = textareaRef.current;
    const current = note.content || '';
    if (!el) {
      onChange({ content: `${current}${snippet}` });
      return;
    }
    const start = el.selectionStart ?? current.length;
    const end = el.selectionEnd ?? current.length;
    const next = `${current.slice(0, start)}${snippet}${current.slice(end)}`;
    onChange({ content: next });
    window.setTimeout(() => {
      el.focus();
      const pos = start + snippet.length;
      el.setSelectionRange(pos, pos);
    }, 20);
  };

  const handleAddTag = (raw: string) => {
    const clean = raw.trim().replace(/^#/, '');
    if (!clean) return;
    if ((note.tags || []).some((t) => t.toLowerCase() === clean.toLowerCase())) {
      setNewTag('');
      return;
    }
    onChange({ tags: [...(note.tags || []), clean] });
    setNewTag('');
  };

  const handleRemoveTag = (tag: string) => {
    onChange({ tags: (note.tags || []).filter((t) => t !== tag) });
  };

  const scheduleDays = (days: number) => {
    const target = Date.now() + days * 24 * 60 * 60 * 1000;
    onChange({ reviewAt: target, status: 'reviewing' });
    toast.success(days === 0 ? 'Revisão agendada para hoje.' : `Revisão agendada para daqui a ${days} dia(s).`);
  };

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(exportNoteAsMarkdown(note));
      toast.success('Nota copiada com origem e referência!');
    } catch {
      toast.error('Não foi possível copiar.');
    }
  };

  const handleDownloadMarkdown = () => {
    const md = exportNoteAsMarkdown(note);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(note.title || 'nota').replace(/[^a-z0-9\-_]+/gi, '_')}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 3000);
  };

  const saveLabel = {
    saved: 'Salvo agora',
    saving: 'Salvando...',
    pending: 'Alterações pendentes',
    local: 'Salvo localmente',
  }[saveState];

  return (
    <section
      aria-label={`Editor de nota: ${note.title}`}
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      className={`fixed inset-0 z-[120] lg:static lg:z-auto lg:w-[460px] xl:w-[500px] lg:h-full shrink-0 flex flex-col border-l ${colorMeta.cardBorder} ${colorMeta.cardBg} shadow-2xl lg:shadow-none overflow-hidden`}
    >
      {/* Topo do Editor (respeita safe-area-inset-top no celular / iPhone) */}
      <div
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 0.65rem)' }}
        className="px-4 pb-3 lg:pt-3 bg-white dark:bg-slate-900 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2 shrink-0"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/10 text-[10.5px] font-semibold text-slate-600 dark:text-slate-300">
            <Lock size={11} />
            <span>Privado</span>
          </span>
          <span
            role="status"
            aria-live="polite"
            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400"
          >
            {saveState === 'saving' ? (
              <Loader2 size={11.5} className="animate-spin text-[#006c55]" />
            ) : saveState === 'saved' ? (
              <Check size={11.5} className="text-[#006c55] dark:text-emerald-400" />
            ) : null}
            <span>{saveLabel}</span>
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onChange({ isPinned: !note.isPinned })}
            aria-pressed={Boolean(note.isPinned)}
            aria-label={note.isPinned ? 'Desafixar nota' : 'Fixar nota'}
            title={note.isPinned ? 'Desafixar' : 'Fixar nota'}
            className={`w-8 h-8 rounded-xl flex items-center justify-center transition-colors ${
              note.isPinned
                ? 'bg-[#006c55] text-white'
                : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Pin size={14} />
          </button>

          <button
            type="button"
            onClick={onManualSave}
            title="Salvar agora (Ctrl+S)"
            aria-label="Salvar nota"
            className="h-8 px-2.5 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-[11px] font-semibold inline-flex items-center gap-1"
          >
            <Save size={13} />
            <span className="hidden sm:inline">Salvar</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar editor"
            className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      {/* Corpo Rolável do Editor */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
        {/* Origem clicável da nota */}
        {note.source?.itemTitle && (
          <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#006c55] dark:text-emerald-400">
                Origem · {SOURCE_TYPE_LABELS[note.source.itemType || 'discipline']}
              </p>
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                {note.source.itemTitle}
                {note.source.pageNumber ? ` · Página ${note.source.pageNumber}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenSource(note)}
              className="h-8 px-2.5 rounded-lg bg-[#006c55]/10 hover:bg-[#006c55] text-[#006c55] hover:text-white dark:bg-emerald-500/15 dark:text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors"
            >
              <BookOpen size={12} />
              <span>{note.source.materialId ? 'Voltar ao documento' : 'Abrir conteúdo'}</span>
            </button>
          </div>
        )}

        {/* Trecho citado do documento (quando veio do Study Preview) */}
        {note.source?.selectedText && (
          <blockquote className="px-3 py-2 rounded-xl bg-amber-50/90 dark:bg-amber-500/10 border-l-4 border-amber-400 text-xs italic text-slate-700 dark:text-slate-200">
            “{note.source.selectedText}”
          </blockquote>
        )}

        {/* Título editável */}
        <div>
          <label htmlFor="study-note-title" className="sr-only">
            Título da nota
          </label>
          <input
            id="study-note-title"
            type="text"
            value={note.title}
            onChange={(e) => onChange({ title: e.target.value })}
            placeholder="Título da sua nota..."
            className="w-full bg-transparent text-[18px] font-bold text-slate-900 dark:text-white placeholder:text-slate-400 outline-none border-b border-transparent focus:border-[#006c55]/40 pb-1"
          />
        </div>

        {/* Metadados rápidos: Status + Grupo + Cores */}
        <div className="space-y-2.5 p-3 rounded-2xl bg-white/75 dark:bg-slate-900/65 border border-slate-200/70 dark:border-white/10">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label htmlFor="note-status-select" className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                Status de estudo
              </label>
              <select
                id="note-status-select"
                value={note.status}
                onChange={(e) => onChange({ status: e.target.value as StudyNoteStatus })}
                className="w-full h-9 px-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-[16px] sm:text-xs font-semibold text-slate-800 dark:text-slate-100 outline-none focus:border-[#006c55]"
              >
                {(Object.keys(NOTE_STATUS_META) as StudyNoteStatus[]).map((st) => (
                  <option key={st} value={st}>
                    {NOTE_STATUS_META[st].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="note-group-select" className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                Grupo no canvas
              </label>
              <select
                id="note-group-select"
                value={note.groupId || ''}
                onChange={(e) => onChange({ groupId: e.target.value || '' })}
                className="w-full h-9 px-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-[16px] sm:text-xs font-semibold text-slate-800 dark:text-slate-100 outline-none focus:border-[#006c55]"
              >
                <option value="">Sem grupo</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Seletor de cor com significado */}
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
              Cor e significado ({colorMeta.label})
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {(Object.keys(NOTE_COLOR_META) as StudyNoteColor[]).map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => onChange({ color: col })}
                  aria-pressed={note.color === col}
                  title={`${NOTE_COLOR_META[col].label}: ${NOTE_COLOR_META[col].meaning}`}
                  className={`h-7 px-2 rounded-lg border text-[10.5px] font-semibold inline-flex items-center gap-1.5 transition-all ${
                    note.color === col
                      ? 'border-slate-900 dark:border-white bg-white dark:bg-slate-800 shadow-xs'
                      : 'border-slate-200/80 dark:border-white/10 bg-white/50 dark:bg-slate-900/40 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full ${NOTE_COLOR_META[col].dotBg}`} />
                  <span>{NOTE_COLOR_META[col].label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Barra de formatação + Templates */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-1 flex-wrap">
            <div className="flex items-center gap-1">
              {[
                { icon: Heading2, label: 'Título', snippet: '\n## ' },
                { icon: List, label: 'Lista', snippet: '\n- ' },
                { icon: ListChecks, label: 'Checklist', snippet: '\n- [ ] ' },
                { icon: Quote, label: 'Citação', snippet: '\n> ' },
                { icon: Code2, label: 'Código', snippet: '\n```\n\n```\n' },
              ].map((btn) => {
                const Icon = btn.icon;
                return (
                  <button
                    key={btn.label}
                    type="button"
                    onClick={() => insertSnippet(btn.snippet)}
                    title={btn.label}
                    aria-label={btn.label}
                    className="w-8 h-8 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] flex items-center justify-center"
                  >
                    <Icon size={14} />
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setShowTemplates((v) => !v)}
              className="h-8 px-2.5 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-slate-200/70 dark:border-white/10 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:text-[#006c55]"
            >
              {showTemplates ? 'Fechar templates' : 'Templates'}
            </button>
          </div>

          {showTemplates && (
            <div className="p-2 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-white/10 flex flex-wrap gap-1.5">
              {STUDY_NOTE_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    onChange({
                      color: tpl.color,
                      tags: Array.from(new Set([...(note.tags || []), ...tpl.defaultTags])),
                      content: note.content.trim() ? `${note.content}\n\n${tpl.body}` : tpl.body,
                    });
                    setShowTemplates(false);
                  }}
                  className="h-7 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-[#006c55] hover:text-white text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition-colors"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          )}

          <label htmlFor="study-note-body" className="sr-only">
            Conteúdo da nota
          </label>
          <textarea
            ref={textareaRef}
            id="study-note-body"
            rows={11}
            value={note.content}
            onChange={(e) => onChange({ content: e.target.value })}
            placeholder="Escreva livremente suas ideias, resumos, dúvidas, conexões e exemplos..."
            className="w-full p-3.5 rounded-2xl bg-white/90 dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/10 text-[16px] sm:text-[13.5px] text-slate-900 dark:text-slate-100 leading-relaxed outline-none focus:border-[#006c55] resize-y min-h-[210px]"
          />
        </div>

        {/* Tags personalizadas e sugestões */}
        <div className="space-y-2 p-3 rounded-2xl bg-white/75 dark:bg-slate-900/65 border border-slate-200/70 dark:border-white/10">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
            <Tag size={11} />
            <span>Tags</span>
          </span>
          <div className="flex flex-wrap gap-1.5">
            {(note.tags || []).map((t) => (
              <span
                key={t}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#006c55]/10 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 text-[11px] font-semibold"
              >
                #{t}
                <button
                  type="button"
                  onClick={() => handleRemoveTag(t)}
                  aria-label={`Remover tag ${t}`}
                  className="hover:text-rose-500"
                >
                  <X size={10.5} />
                </button>
              </span>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAddTag(newTag);
            }}
            className="flex items-center gap-1.5"
          >
            <input
              type="text"
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
              placeholder="Adicionar tag..."
              className="flex-1 h-8 px-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-[16px] sm:text-xs text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
            />
            <button
              type="submit"
              className="h-8 px-2.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-semibold"
            >
              + Tag
            </button>
          </form>
          <div className="flex flex-wrap gap-1">
            {SUGGESTED_TAGS.filter((s) => !(note.tags || []).includes(s)).map((sug) => (
              <button
                key={sug}
                type="button"
                onClick={() => handleAddTag(sug)}
                className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-medium text-slate-600 dark:text-slate-300 hover:bg-[#006c55]/10 hover:text-[#006c55]"
              >
                +{sug}
              </button>
            ))}
          </div>
        </div>

        {/* Revisão programada */}
        <div className="space-y-2 p-3 rounded-2xl bg-white/75 dark:bg-slate-900/65 border border-slate-200/70 dark:border-white/10">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
              <Clock3 size={11} />
              <span>Revisão programada</span>
            </span>
            {note.reviewAt && (
              <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                {new Date(note.reviewAt).toLocaleDateString('pt-BR')}
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { label: 'Hoje', days: 0 },
              { label: 'Amanhã', days: 1 },
              { label: '+3 dias', days: 3 },
              { label: '+1 semana', days: 7 },
            ].map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => scheduleDays(opt.days)}
                className="h-7 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-amber-100 dark:hover:bg-amber-500/20 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
              >
                {opt.label}
              </button>
            ))}
            {note.reviewAt && (
              <button
                type="button"
                onClick={() => onChange({ reviewAt: undefined, lastReviewedAt: Date.now() })}
                className="h-7 px-2.5 rounded-lg bg-emerald-100 dark:bg-emerald-500/20 text-[11px] font-semibold text-[#006c55] dark:text-emerald-300 inline-flex items-center gap-1"
              >
                <CheckCircle2 size={11.5} />
                <span>Concluir revisão</span>
              </button>
            )}
          </div>
        </div>

        {/* Conexões manuais explícitas + Backlinks clicáveis + Snapshots nomeados */}
        <div className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-white/10">
          <div className="space-y-1">
            <span className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
              Inserir vínculo explícito (backlink manual):
            </span>
            <div className="flex flex-wrap gap-1">
              {['apoia', 'contrasta', 'é exemplo de', 'causa', 'depende de'].map((rel) => (
                <button
                  key={rel}
                  type="button"
                  onClick={() => insertSnippet(`\n- ${rel}: [[Outra nota ou fonte]]`)}
                  className="h-6 px-2 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-[10.5px] font-medium text-slate-600 dark:text-slate-300 hover:border-[#006c55]/50 hover:text-[#006c55]"
                >
                  + {rel}
                </button>
              ))}
            </div>
          </div>

          {backlinks.length > 0 && onSelectLinkedNote && (
            <div className="space-y-1">
              <span className="text-[10.5px] font-semibold text-[#006c55] dark:text-emerald-400">
                Backlinks e notas relacionadas ({backlinks.length}):
              </span>
              <div className="flex flex-wrap gap-1">
                {backlinks.slice(0, 6).map((bl) => (
                  <button
                    key={bl.id}
                    type="button"
                    onClick={() => onSelectLinkedNote(bl.id)}
                    className="h-6 px-2 rounded-md bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/80 dark:border-emerald-500/30 text-[10.5px] font-medium text-[#006c55] dark:text-emerald-300 hover:underline truncate max-w-[180px]"
                  >
                    ↗ {bl.title || 'Nota'}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Snapshots de versão nomeados */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleSaveSnapshot}
              className="h-7 px-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-[10.5px] font-semibold text-slate-700 dark:text-slate-200 hover:border-[#006c55]/40"
            >
              Salvar snapshot ({snapshots.length})
            </button>
            {snapshots.length > 0 && (
              <select
                aria-label="Restaurar snapshot salvo"
                defaultValue=""
                onChange={(e) => {
                  const snap = snapshots.find((s) => s.id === e.target.value);
                  if (!snap) return;
                  if (window.confirm(`Restaurar "${snap.name}"?`)) {
                    onChange({ title: snap.title, content: snap.content });
                    toast.success(`${snap.name} restaurada!`);
                  }
                  e.target.value = '';
                }}
                className="h-7 px-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-[10.5px] text-slate-600 dark:text-slate-300"
              >
                <option value="">Restaurar versão...</option>
                {snapshots.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} · {new Date(s.savedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Ações secundárias e portabilidade */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200/70 dark:border-white/10">
          <button
            type="button"
            onClick={() => {
              const hasDoubtTag = (note.tags || []).some(
                (t) => t.toLowerCase() === 'dúvida' || t.toLowerCase() === 'duvida'
              );
              if (hasDoubtTag || note.color === 'rose') {
                onChange({
                  color: 'green',
                  tags: (note.tags || []).filter(
                    (t) => t.toLowerCase() !== 'dúvida' && t.toLowerCase() !== 'duvida'
                  ),
                  status: 'mastered',
                });
                toast.success('Dúvida marcada como resolvida!');
              } else {
                onChange({
                  color: 'rose',
                  tags: Array.from(new Set([...(note.tags || []), 'Dúvida'])),
                  status: 'reviewing',
                });
                toast.success('Nota convertida em dúvida para acompanhar.');
              }
            }}
            className="h-8 px-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:text-[#006c55] inline-flex items-center gap-1"
          >
            <CheckCircle2 size={12.5} />
            <span>
              {(note.tags || []).some(
                (t) => t.toLowerCase() === 'dúvida' || t.toLowerCase() === 'duvida'
              ) || note.color === 'rose'
                ? 'Resolver dúvida'
                : 'Virar dúvida'}
            </span>
          </button>
          <button
            type="button"
            onClick={onConvertToReviewCard}
            className="h-8 px-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:text-[#006c55] inline-flex items-center gap-1"
          >
            <Brain size={12.5} />
            <span>Virar revisão</span>
          </button>
          <button
            type="button"
            onClick={onDuplicate}
            className="h-8 px-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
          >
            <Copy size={12.5} />
            <span>Duplicar</span>
          </button>
          <button
            type="button"
            onClick={handleCopyMarkdown}
            className="h-8 px-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
          >
            <ExternalLink size={12.5} />
            <span>Copiar</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadMarkdown}
            className="h-8 px-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
          >
            <Download size={12.5} />
            <span>.md</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-8 px-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
          >
            <Printer size={12.5} />
            <span>Imprimir</span>
          </button>
          <button
            type="button"
            onClick={onArchive}
            className="h-8 px-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
          >
            <Archive size={12.5} />
            <span>{note.isArchived ? 'Desarquivar' : 'Arquivar'}</span>
          </button>

          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="h-8 px-2.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-[11px] font-semibold text-rose-700 dark:text-rose-300 inline-flex items-center gap-1 ml-auto"
            >
              <Trash2 size={12.5} />
              <span>Apagar</span>
            </button>
          ) : (
            <div className="flex items-center gap-1 ml-auto">
              <button
                type="button"
                onClick={onDelete}
                className="h-8 px-2.5 rounded-xl bg-rose-600 text-white text-[11px] font-semibold"
              >
                Confirmar exclusão
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="h-8 px-2 rounded-xl bg-slate-200 dark:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
              >
                Cancelar
              </button>
            </div>
          )}
        </div>

        <p className="text-[10.5px] text-slate-400">
          Última atualização: {new Date(note.updatedAt || Date.now()).toLocaleString('pt-BR')}
        </p>
      </div>
    </section>
  );
};

export default StudyNoteEditor;
