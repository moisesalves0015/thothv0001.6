import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  HardDrive,
  RefreshCw,
  Image as ImageIcon,
  FileText,
  MessageSquare,
  Sparkles,
  UserCircle,
  Trash2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Eraser,
  FolderOpen,
  Film,
  Crown,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../../contexts/AuthContext';
import { useTheme } from '../../../contexts/ThemeContext';
import { AccountStorageService } from '../../../modules/storage/account-storage.service';
import {
  AccountStorageItem,
  AccountStorageSummary,
  ChatStorageGroup,
  StorageCategoryId,
  STORAGE_CATEGORY_META,
  formatBytes,
} from '../../../modules/storage/account-storage.utils';

type StorageTab = 'overview' | 'chats' | 'files' | 'cleanup';

const CATEGORY_ICONS: Record<StorageCategoryId, React.ComponentType<{ size?: number; className?: string }>> = {
  posts_media: ImageIcon,
  files_docs: FileText,
  chats: MessageSquare,
  badges_bg: Sparkles,
  profile: UserCircle,
};

function cleanDisplayFileName(rawName: string): string {
  // Remove timestamp prefix (ex: 1734312345678_foto.jpg -> foto.jpg)
  return rawName.replace(/^\d{10,14}_/, '');
}

const AccountStoragePanel: React.FC = () => {
  const { user, userProfile } = useAuth();
  const { backgroundImage } = useTheme();

  const [summary, setSummary] = useState<AccountStorageSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<StorageTab>('overview');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<StorageCategoryId | 'all'>('all');
  const [expandedChatId, setExpandedChatId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const loadStorage = useCallback(async () => {
    if (!user?.uid) return;
    setLoading(true);
    try {
      const report = await AccountStorageService.scanAccountStorage(user.uid, {
        activeAvatarUrl: userProfile?.photoURL || user.photoURL || null,
        activeBackgroundUrl: backgroundImage || null,
        userProfile: userProfile as any,
      });
      setSummary(report);
    } catch (error) {
      console.error('[AccountStoragePanel] Erro ao analisar armazenamento:', error);
      toast.error('Não foi possível analisar o armazenamento da conta.');
    } finally {
      setLoading(false);
    }
  }, [user?.uid, user?.photoURL, userProfile, backgroundImage]);

  useEffect(() => {
    loadStorage();
  }, [loadStorage]);

  const allItems = useMemo(() => {
    if (!summary) return [];
    const seen = new Set<string>();
    const combined: AccountStorageItem[] = [];
    for (const item of summary.largestItems) {
      if (!seen.has(item.fullPath)) {
        seen.add(item.fullPath);
        combined.push(item);
      }
    }
    for (const group of summary.chatGroups) {
      for (const item of group.items) {
        if (!seen.has(item.fullPath)) {
          seen.add(item.fullPath);
          combined.push(item);
        }
      }
    }
    for (const item of [...summary.unusedBackgrounds, ...summary.unusedAvatars]) {
      if (!seen.has(item.fullPath)) {
        seen.add(item.fullPath);
        combined.push(item);
      }
    }
    return combined.sort((a, b) => b.sizeBytes - a.sizeBytes);
  }, [summary]);

  const filteredFiles = useMemo(() => {
    if (selectedCategoryFilter === 'all') return allItems;
    return allItems.filter((item) => item.category === selectedCategoryFilter);
  }, [allItems, selectedCategoryFilter]);

  const largeFilesOver5MB = useMemo(
    () => allItems.filter((item) => item.sizeBytes >= 5 * 1024 * 1024 && !item.isActiveAsset),
    [allItems]
  );

  const handleOpenItem = async (item: AccountStorageItem) => {
    try {
      const url = item.downloadUrl || (await AccountStorageService.getItemDownloadUrl(item.fullPath));
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch {
      toast.error('Não foi possível abrir o arquivo.');
    }
  };

  const handleDeleteSingleItem = async (item: AccountStorageItem) => {
    const label = cleanDisplayFileName(item.name);
    const extraWarn = item.isActiveAsset
      ? '\n\nAtenção: este arquivo está ativo no seu perfil ou plano de fundo.'
      : '';
    if (!window.confirm(`Excluir "${label}" (${formatBytes(item.sizeBytes)}) permanentemente?${extraWarn}`)) {
      return;
    }

    setBusyAction(item.fullPath);
    try {
      await AccountStorageService.deleteItem(item.fullPath);
      toast.success(`Arquivo removido (${formatBytes(item.sizeBytes)} liberados).`);
      await loadStorage();
    } catch {
      toast.error('Erro ao excluir arquivo.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCleanChatGroup = async (group: ChatStorageGroup) => {
    if (group.items.length === 0) return;
    const confirmed = window.confirm(
      `Limpar ${group.itemCount} arquivo(s) de mídia enviados em "${group.chatName}" (${formatBytes(group.totalBytes)})?\n\nAs mensagens de texto continuam salvas, mas os anexos removidos deixarão de carregar.`
    );
    if (!confirmed) return;

    setBusyAction(`chat:${group.chatId}`);
    try {
      const result = await AccountStorageService.deleteItems(group.items);
      toast.success(
        `${result.deletedCount} arquivo(s) removido(s) — ${formatBytes(result.freedBytes)} liberados!`
      );
      await loadStorage();
    } catch {
      toast.error('Não foi possível limpar os arquivos desta conversa.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleBatchCleanup = async (
    actionKey: string,
    title: string,
    items: AccountStorageItem[]
  ) => {
    if (items.length === 0) return;
    const total = items.reduce((acc, i) => acc + i.sizeBytes, 0);
    if (
      !window.confirm(
        `Confirmar limpeza: ${title}?\nSerão removidos ${items.length} arquivo(s), liberando ${formatBytes(total)}.`
      )
    ) {
      return;
    }

    setBusyAction(actionKey);
    try {
      const result = await AccountStorageService.deleteItems(items);
      toast.success(
        `Limpeza concluída: ${result.deletedCount} item(ns) removido(s) (${formatBytes(result.freedBytes)} liberados).`
      );
      await loadStorage();
    } catch {
      toast.error('Erro ao executar limpeza.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleClearBrowserCache = async () => {
    setBusyAction('browser-cache');
    try {
      const result = await AccountStorageService.clearLocalBrowserCache();
      toast.success(
        `Cache temporário limpo (${result.clearedKeys} chave(s) e ${result.clearedCaches} cache(s)). Sua sessão foi mantida.`
      );
    } catch {
      toast.error('Não foi possível limpar o cache local.');
    } finally {
      setBusyAction(null);
    }
  };

  const statusBadge = useMemo(() => {
    if (!summary) return null;
    if (summary.status === 'critical') {
      return {
        label: 'Quase cheio',
        cls: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/20',
      };
    }
    if (summary.status === 'warning') {
      return {
        label: 'Uso elevado',
        cls: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/20',
      };
    }
    return {
      label: 'Saudável',
      cls: 'bg-emerald-500/15 text-[#006c55] dark:text-emerald-400 border-emerald-500/20',
    };
  }, [summary]);

  return (
    <div className="glass-panel rounded-2xl p-5 sm:p-6 bg-white/75 dark:bg-slate-900/55 border border-white/50 dark:border-white/5 shadow-xl space-y-5">
      {/* Cabeçalho estilo Armazenamento Nativo */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-[#006c55]/12 text-[#006c55] dark:text-emerald-400 flex items-center justify-center shadow-sm shrink-0">
            <HardDrive size={20} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-[14px] font-black text-slate-900 dark:text-white tracking-tight">
                Armazenamento da Conta
              </h3>
              {summary && statusBadge && (
                <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border ${statusBadge.cls}`}>
                  {statusBadge.label}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
              {summary
                ? `${summary.plan.label} • ${formatBytes(summary.totalBytes)} de ${formatBytes(summary.quotaBytes)} usados`
                : 'Analisando fotos, arquivos e mídias das suas conversas...'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadStorage}
          disabled={loading}
          className="h-9 px-3.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#006c55] hover:text-[#006c55] dark:hover:text-emerald-400 transition-all inline-flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          Atualizar
        </button>
      </div>

      {loading && !summary ? (
        <div className="py-12 flex flex-col items-center justify-center gap-2.5 text-slate-400">
          <Loader2 size={24} className="animate-spin text-[#006c55]" />
          <p className="text-xs font-semibold">Calculando uso real do seu armazenamento...</p>
        </div>
      ) : summary ? (
        <>
          {/* Barra Segmentada Multi-Cores (estilo iOS / Android) */}
          <div className="p-4 rounded-2xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/70 dark:border-white/5 space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                  {formatBytes(summary.totalBytes)}
                </span>
                <span className="text-xs font-bold text-slate-400">
                  / {formatBytes(summary.quotaBytes)}
                </span>
              </div>
              <span className="text-xs font-black text-[#006c55] dark:text-emerald-400">
                {summary.usagePercent}% ocupado • {formatBytes(summary.remainingBytes)} livres
              </span>
            </div>

            <div className="w-full h-3.5 rounded-full bg-slate-200/90 dark:bg-slate-700/80 overflow-hidden flex gap-[2px] p-[2px]">
              {summary.categories.map((cat) => {
                if (cat.totalBytes <= 0) return null;
                const widthPct = Math.max(cat.percentOfQuota, 1.5);
                return (
                  <div
                    key={cat.id}
                    className={`h-full rounded-full transition-all duration-500 ${cat.meta.colorClass}`}
                    style={{ width: `${Math.min(widthPct, 100)}%` }}
                    title={`${cat.meta.label}: ${formatBytes(cat.totalBytes)} (${cat.itemCount} arquivo(s))`}
                  />
                );
              })}
            </div>

            {/* Legenda compacta */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1">
              {summary.categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    if (cat.id === 'chats') {
                      setActiveTab('chats');
                    } else {
                      setSelectedCategoryFilter(cat.id);
                      setActiveTab('files');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 transition-colors"
                >
                  <span className={`w-2.5 h-2.5 rounded-full ${cat.meta.dotClass}`} />
                  <span>{cat.meta.shortLabel}</span>
                  <span className="text-slate-400 font-bold">{formatBytes(cat.totalBytes)}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Abas de Navegação do Armazenamento */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {[
              { id: 'overview' as StorageTab, label: 'Visão Geral' },
              { id: 'chats' as StorageTab, label: `Conversas (${summary.chatGroups.length})` },
              { id: 'files' as StorageTab, label: `Arquivos & Fotos (${summary.totalItems})` },
              { id: 'cleanup' as StorageTab, label: 'Limpeza' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider whitespace-nowrap transition-all ${
                  activeTab === tab.id
                    ? 'bg-[#006c55] text-white shadow-md shadow-[#006c55]/20'
                    : 'bg-slate-100/80 dark:bg-slate-800/70 text-slate-500 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* ABA 1: VISÃO GERAL */}
          {activeTab === 'overview' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {summary.categories.map((cat) => {
                  const Icon = CATEGORY_ICONS[cat.id];
                  return (
                    <div
                      key={cat.id}
                      onClick={() => {
                        if (cat.id === 'chats') {
                          setActiveTab('chats');
                        } else {
                          setSelectedCategoryFilter(cat.id);
                          setActiveTab('files');
                        }
                      }}
                      className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-white/80 dark:bg-slate-800/50 border border-slate-200/70 dark:border-white/5 hover:border-[#006c55]/40 cursor-pointer transition-all group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`w-9 h-9 rounded-xl ${cat.meta.colorClass} bg-opacity-15 flex items-center justify-center shrink-0`}>
                          <Icon size={16} className="text-white" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-black text-slate-800 dark:text-slate-100 truncate">
                            {cat.meta.label}
                          </p>
                          <p className="text-[10.5px] text-slate-400 truncate">
                            {cat.itemCount} {cat.itemCount === 1 ? 'arquivo' : 'arquivos'} • {cat.percentOfUsed}% do uso
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xs font-black text-slate-800 dark:text-slate-100">
                          {formatBytes(cat.totalBytes)}
                        </p>
                        <span className="text-[10px] font-bold text-[#006c55] dark:text-emerald-400 opacity-80 group-hover:opacity-100">
                          Gerenciar →
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Card SaaS-Ready de Plano de Armazenamento */}
              <div className="p-4 rounded-2xl bg-gradient-to-r from-[#006c55]/10 via-emerald-500/5 to-transparent border border-[#006c55]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#006c55] text-white flex items-center justify-center shrink-0">
                    <Crown size={16} />
                  </div>
                  <div>
                    <p className="text-xs font-black text-slate-900 dark:text-white">
                      {summary.plan.label} ({formatBytes(summary.quotaBytes)})
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {summary.plan.description}. Planos expandidos (5 GB e 25 GB) estarão disponíveis em breve.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('cleanup')}
                  className="h-8 px-3.5 rounded-xl bg-white dark:bg-slate-800 border border-[#006c55]/30 text-[11px] font-black text-[#006c55] dark:text-emerald-400 hover:bg-[#006c55] hover:text-white transition-all shrink-0"
                >
                  Otimizar espaço
                </button>
              </div>
            </div>
          )}

          {/* ABA 2: CONVERSA POR CONVERSA */}
          {activeTab === 'chats' && (
            <div className="space-y-2.5">
              {summary.chatGroups.length === 0 ? (
                <div className="py-10 text-center rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-white/10">
                  <MessageSquare size={26} className="mx-auto text-slate-300 dark:text-slate-600 mb-2" />
                  <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                    Nenhuma mídia ou arquivo salvo em conversas
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Quando você enviar fotos ou documentos no chat, o consumo por conversa aparecerá aqui.
                  </p>
                </div>
              ) : (
                summary.chatGroups.map((group) => {
                  const isExpanded = expandedChatId === group.chatId;
                  const isCleaning = busyAction === `chat:${group.chatId}`;
                  const pct = summary.totalBytes > 0 ? Math.min(100, (group.totalBytes / summary.totalBytes) * 100) : 0;

                  return (
                    <div
                      key={group.chatId}
                      className="rounded-2xl bg-white/85 dark:bg-slate-800/50 border border-slate-200/70 dark:border-white/5 overflow-hidden"
                    >
                      <div className="p-3.5 flex items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => setExpandedChatId(isExpanded ? null : group.chatId)}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left"
                        >
                          {group.chatAvatar ? (
                            <img
                              src={group.chatAvatar}
                              alt={group.chatName}
                              className="w-10 h-10 rounded-full object-cover border border-slate-200 dark:border-white/10 shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-violet-500/15 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
                              <MessageSquare size={17} />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <p className="text-xs font-black text-slate-800 dark:text-slate-100 truncate">
                                {group.chatName}
                              </p>
                              {isExpanded ? <ChevronUp size={13} className="text-slate-400 shrink-0" /> : <ChevronDown size={13} className="text-slate-400 shrink-0" />}
                            </div>
                            <p className="text-[10.5px] text-slate-400 font-medium">
                              {group.itemCount} {group.itemCount === 1 ? 'arquivo' : 'arquivos'} • {formatBytes(group.totalBytes)}
                            </p>
                            <div className="mt-1.5 w-full max-w-[180px] h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                              <div className="h-full rounded-full bg-violet-500" style={{ width: `${Math.max(pct, 4)}%` }} />
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleCleanChatGroup(group)}
                          disabled={isCleaning}
                          className="h-8 px-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/20 text-[11px] font-black inline-flex items-center gap-1.5 transition-all disabled:opacity-50 shrink-0"
                        >
                          {isCleaning ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
                          Limpar
                        </button>
                      </div>

                      {isExpanded && (
                        <div className="border-t border-slate-200/70 dark:border-white/5 bg-slate-50/70 dark:bg-slate-900/40 divide-y divide-slate-200/60 dark:divide-white/5">
                          {group.items.map((item) => (
                            <div key={item.fullPath} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                              <div className="min-w-0 flex items-center gap-2.5">
                                {item.contentType.startsWith('video/') ? (
                                  <Film size={14} className="text-violet-500 shrink-0" />
                                ) : item.contentType.startsWith('image/') ? (
                                  <ImageIcon size={14} className="text-emerald-600 shrink-0" />
                                ) : (
                                  <FileText size={14} className="text-blue-500 shrink-0" />
                                )}
                                <div className="min-w-0">
                                  <p className="text-[11.5px] font-bold text-slate-700 dark:text-slate-200 truncate">
                                    {cleanDisplayFileName(item.name)}
                                  </p>
                                  <p className="text-[10px] text-slate-400">
                                    {formatBytes(item.sizeBytes)}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleOpenItem(item)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-[#006c55] hover:bg-white dark:hover:bg-slate-800"
                                  title="Abrir arquivo"
                                >
                                  <ExternalLink size={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSingleItem(item)}
                                  disabled={busyAction === item.fullPath}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/20 disabled:opacity-50"
                                  title="Excluir arquivo"
                                >
                                  {busyAction === item.fullPath ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* ABA 3: ARQUIVOS & FOTOS (MAIORES PRIMEIRO) */}
          {activeTab === 'files' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedCategoryFilter('all')}
                  className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold transition-all ${
                    selectedCategoryFilter === 'all'
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300'
                  }`}
                >
                  Todos ({allItems.length})
                </button>
                {summary.categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategoryFilter(cat.id)}
                    className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold transition-all ${
                      selectedCategoryFilter === cat.id
                        ? 'bg-[#006c55] text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300'
                    }`}
                  >
                    {cat.meta.shortLabel} ({cat.itemCount})
                  </button>
                ))}
              </div>

              {filteredFiles.length === 0 ? (
                <div className="py-10 text-center rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-white/10">
                  <FolderOpen size={26} className="mx-auto text-slate-300 dark:text-slate-600 mb-2" />
                  <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                    Nenhum arquivo nesta categoria
                  </p>
                </div>
              ) : (
                <div className="max-h-72 overflow-y-auto rounded-2xl border border-slate-200/70 dark:border-white/5 bg-white/80 dark:bg-slate-800/40 divide-y divide-slate-200/60 dark:divide-white/5">
                  {filteredFiles.map((item) => {
                    const catMeta = STORAGE_CATEGORY_META[item.category];
                    return (
                      <div key={item.fullPath} className="px-3.5 py-2.5 flex items-center justify-between gap-2.5">
                        <div className="min-w-0 flex items-center gap-2.5">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${catMeta.dotClass}`} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                                {cleanDisplayFileName(item.name)}
                              </p>
                              {item.isActiveAsset && (
                                <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-[#006c55] dark:text-emerald-400 shrink-0">
                                  Em uso
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-slate-400">
                              {catMeta.label} • <strong className="text-slate-600 dark:text-slate-300">{formatBytes(item.sizeBytes)}</strong>
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleOpenItem(item)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-[#006c55] hover:bg-slate-100 dark:hover:bg-slate-700"
                            title="Visualizar arquivo"
                          >
                            <ExternalLink size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSingleItem(item)}
                            disabled={busyAction === item.fullPath}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/20 disabled:opacity-50"
                            title="Excluir arquivo"
                          >
                            {busyAction === item.fullPath ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ABA 4: LIMPEZA INTELIGENTE */}
          {activeTab === 'cleanup' && (
            <div className="space-y-2.5">
              {/* Planos de fundo antigos não utilizados */}
              <div className="p-3.5 rounded-2xl bg-white/85 dark:bg-slate-800/50 border border-slate-200/70 dark:border-white/5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-black text-slate-800 dark:text-slate-100">
                    Planos de fundo antigos não utilizados
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {summary.unusedBackgrounds.length > 0
                      ? `${summary.unusedBackgrounds.length} arquivo(s) antigo(s) • ${formatBytes(summary.unusedBackgrounds.reduce((a, b) => a + b.sizeBytes, 0))}`
                      : 'Nenhum plano de fundo antigo para limpar'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={summary.unusedBackgrounds.length === 0 || busyAction === 'unused-bg'}
                  onClick={() =>
                    handleBatchCleanup(
                      'unused-bg',
                      'Planos de fundo antigos não utilizados',
                      summary.unusedBackgrounds
                    )
                  }
                  className="h-8 px-3 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-[11px] font-black inline-flex items-center gap-1.5 disabled:opacity-40 shrink-0"
                >
                  {busyAction === 'unused-bg' ? <Loader2 size={12} className="animate-spin" /> : <Eraser size={12} />}
                  Limpar
                </button>
              </div>

              {/* Fotos de perfil antigas */}
              <div className="p-3.5 rounded-2xl bg-white/85 dark:bg-slate-800/50 border border-slate-200/70 dark:border-white/5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-black text-slate-800 dark:text-slate-100">
                    Fotos de perfil antigas substituídas
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {summary.unusedAvatars.length > 0
                      ? `${summary.unusedAvatars.length} avatar(es) antigo(s) • ${formatBytes(summary.unusedAvatars.reduce((a, b) => a + b.sizeBytes, 0))}`
                      : 'Nenhuma foto antiga sobrando'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={summary.unusedAvatars.length === 0 || busyAction === 'unused-avatars'}
                  onClick={() =>
                    handleBatchCleanup(
                      'unused-avatars',
                      'Fotos de perfil antigas',
                      summary.unusedAvatars
                    )
                  }
                  className="h-8 px-3 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-[11px] font-black inline-flex items-center gap-1.5 disabled:opacity-40 shrink-0"
                >
                  {busyAction === 'unused-avatars' ? <Loader2 size={12} className="animate-spin" /> : <Eraser size={12} />}
                  Limpar
                </button>
              </div>

              {/* Arquivos grandes > 5 MB */}
              <div className="p-3.5 rounded-2xl bg-white/85 dark:bg-slate-800/50 border border-slate-200/70 dark:border-white/5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-black text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                    <AlertTriangle size={13} className="text-amber-500" />
                    Arquivos grandes (maiores que 5 MB)
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {largeFilesOver5MB.length > 0
                      ? `${largeFilesOver5MB.length} arquivo(s) • ${formatBytes(largeFilesOver5MB.reduce((a, b) => a + b.sizeBytes, 0))}`
                      : 'Nenhum arquivo acima de 5 MB fora de uso'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={largeFilesOver5MB.length === 0}
                  onClick={() => {
                    setSelectedCategoryFilter('all');
                    setActiveTab('files');
                  }}
                  className="h-8 px-3 rounded-xl border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:border-[#006c55] text-[11px] font-black disabled:opacity-40 shrink-0"
                >
                  Revisar
                </button>
              </div>

              {/* Cache temporário do navegador */}
              <div className="p-3.5 rounded-2xl bg-white/85 dark:bg-slate-800/50 border border-slate-200/70 dark:border-white/5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-black text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                    <CheckCircle2 size={13} className="text-[#006c55]" />
                    Cache temporário do aplicativo (dispositivo)
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Remove dados temporários locais sem desconectar sua conta
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyAction === 'browser-cache'}
                  onClick={handleClearBrowserCache}
                  className="h-8 px-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-black inline-flex items-center gap-1.5 disabled:opacity-40 shrink-0"
                >
                  {busyAction === 'browser-cache' ? <Loader2 size={12} className="animate-spin" /> : <Eraser size={12} />}
                  Limpar cache
                </button>
              </div>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
};

export default AccountStoragePanel;
