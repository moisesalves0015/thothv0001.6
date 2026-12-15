import React, { useMemo, useState } from 'react';
import {
  Search,
  Clock,
  Users,
  ShieldCheck,
  CheckCircle2,
  Share2,
  ArrowRight,
  FlaskConical,
  Sparkles,
  Plus,
} from 'lucide-react';
import { toast } from 'sonner';
import { Research } from '../../../types';
import { ACADEMIC_AREAS } from '../../../modules/research/research.service';
import { useAuth } from '../../../contexts/AuthContext';
import { useProgressiveList } from '../../../hooks/useProgressiveList';
import { LoadMoreTrigger } from '../../../components/shared/LoadMoreTrigger';

interface ExploreResearchTabProps {
  researches: Research[];
  loading: boolean;
  onSelectResearch: (research: Research) => void;
  onSwitchToCreate: () => void;
}

const ExploreResearchTab: React.FC<ExploreResearchTabProps> = ({
  researches,
  loading,
  onSelectResearch,
  onSwitchToCreate,
}) => {
  const { user } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedArea, setSelectedArea] = useState<string>('Todas');
  const [sortBy, setSortBy] = useState<'recent' | 'popular' | 'needs_responses'>('recent');

  const filteredResearches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return researches
      .filter((item) => {
        if (selectedArea !== 'Todas' && item.area !== selectedArea) return false;
        if (!q) return true;
        const inTitle = item.title.toLowerCase().includes(q);
        const inDesc = item.description.toLowerCase().includes(q);
        const inArea = item.area.toLowerCase().includes(q);
        const inAuthor = item.authorName.toLowerCase().includes(q);
        const inTags = (item.tags || []).some((t) => t.toLowerCase().includes(q));
        return inTitle || inDesc || inArea || inAuthor || inTags;
      })
      .sort((a, b) => {
        if (sortBy === 'popular') return (b.responseCount || 0) - (a.responseCount || 0);
        if (sortBy === 'needs_responses') return (a.responseCount || 0) - (b.responseCount || 0);
        return 0; // já vem ordenado por data decrescente do serviço
      });
  }, [researches, searchQuery, selectedArea, sortBy]);

  const {
    visibleItems: visibleResearches,
    hasMore: hasMoreResearches,
    remainingCount: remainingResearches,
    loadMore: loadMoreResearches,
    sentinelRef: researchesSentinelRef,
  } = useProgressiveList(filteredResearches, {
    initialCount: 6,
    step: 6,
    resetKey: `${searchQuery}_${selectedArea}_${sortBy}`,
  });

  const handleShare = async (e: React.MouseEvent, item: Research) => {
    e.stopPropagation();
    const url = `${window.location.origin}/#/pesquisas?researchId=${item.id}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Link da pesquisa copiado!');
    } catch {
      toast.error('Não foi possível copiar o link.');
    }
  };

  return (
    <div className="flex flex-col gap-5 w-full">
      {/* Barra de Busca e Filtros */}
      <div className="liquid-glass rounded-[24px] p-4 border border-white/40 dark:border-white/10 shadow-xl space-y-3.5">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search
              size={15}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por tema, título, palavra-chave ou pesquisador..."
              className="w-full h-10 pl-10 pr-4 rounded-full bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 focus:border-[#006c55] dark:focus:border-emerald-400 text-[13px] text-slate-800 dark:text-white placeholder:text-slate-400 outline-none transition-all"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="h-10 px-4 rounded-full bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-[12.5px] font-semibold text-slate-700 dark:text-slate-200 outline-none"
          >
            <option value="recent" className="bg-white dark:bg-slate-900">Mais recentes</option>
            <option value="needs_responses" className="bg-white dark:bg-slate-900">Precisando de respostas</option>
            <option value="popular" className="bg-white dark:bg-slate-900">Mais participações</option>
          </select>
        </div>

        {/* Pílulas de Áreas Acadêmicas */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {['Todas', ...ACADEMIC_AREAS].map((areaName) => {
            const active = selectedArea === areaName;
            return (
              <button
                key={areaName}
                type="button"
                onClick={() => setSelectedArea(areaName)}
                className={`h-8 px-3.5 rounded-full text-[11.5px] font-semibold whitespace-nowrap border transition-all flex-shrink-0 ${
                  active
                    ? 'bg-[#006c55] text-white border-[#006c55] shadow-sm'
                    : 'bg-white/75 dark:bg-slate-800/75 border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-[#006c55]/40'
                }`}
              >
                {areaName}
              </button>
            );
          })}
        </div>
      </div>

      {/* Grid de Pesquisas */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-[230px] rounded-[24px] liquid-glass border border-white/40 dark:border-white/10 animate-pulse p-5"
            />
          ))}
        </div>
      ) : filteredResearches.length === 0 ? (
        <div className="liquid-glass rounded-[24px] p-12 border border-white/40 dark:border-white/10 text-center space-y-3 shadow-xl">
          <div className="w-14 h-14 rounded-full bg-[#006c55]/10 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-400 flex items-center justify-center mx-auto">
            <FlaskConical size={26} />
          </div>
          <h3 className="text-[17px] font-semibold text-slate-900 dark:text-white">
            {researches.length === 0
              ? 'Ainda não há pesquisas publicadas'
              : 'Nenhuma pesquisa encontrada para este filtro'}
          </h3>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {researches.length === 0
              ? 'Seja o primeiro a publicar um questionário acadêmico e convidar estudantes para participar!'
              : 'Tente buscar por outro termo ou selecionar "Todas" as áreas acadêmicas.'}
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onSwitchToCreate}
              className="h-10 px-5 rounded-full bg-[#006c55] hover:bg-[#005a46] text-white text-[12.5px] font-semibold inline-flex items-center gap-2 shadow-lg shadow-[#006c55]/25 transition-all active:scale-95"
            >
              <Plus size={15} />
              <span>Criar primeira pesquisa</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {visibleResearches.map((item) => {
            const hasAnswered = Boolean(user && item.respondentIds?.includes(user.uid));
            const isAuthor = Boolean(user && item.authorId === user.uid);
            const target = item.settings?.targetResponses || 0;
            const progress = target > 0 ? Math.min(100, Math.round((item.responseCount / target) * 100)) : 0;

            return (
              <div
                key={item.id}
                onClick={() => onSelectResearch(item)}
                className="liquid-glass rounded-[24px] p-5 border border-white/40 dark:border-white/10 shadow-xl hover:shadow-2xl hover:border-[#006c55]/35 transition-all duration-300 cursor-pointer flex flex-col justify-between gap-4 group"
              >
                <div className="space-y-3">
                  {/* Topo: Área + Badges */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-1 rounded-full bg-[#006c55]/10 dark:bg-emerald-500/15 border border-[#006c55]/15 dark:border-emerald-400/20 text-[#006c55] dark:text-emerald-300 text-[10.5px] font-semibold truncate max-w-[70%]">
                      {item.area}
                    </span>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.settings?.anonymous && (
                        <span
                          className="w-7 h-7 rounded-full bg-slate-100/90 dark:bg-white/10 text-[#006c55] dark:text-emerald-400 flex items-center justify-center"
                          title="Coleta anônima"
                        >
                          <ShieldCheck size={13} />
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => handleShare(e, item)}
                        className="w-7 h-7 rounded-full bg-slate-100/90 dark:bg-white/10 hover:bg-[#006c55] hover:text-white text-slate-600 dark:text-slate-300 flex items-center justify-center transition-all"
                        title="Copiar link da pesquisa"
                      >
                        <Share2 size={12} />
                      </button>
                    </div>
                  </div>

                  {/* Título e Descrição */}
                  <div>
                    <h3 className="text-[16px] font-semibold text-slate-900 dark:text-white tracking-[-0.015em] leading-snug group-hover:text-[#006c55] dark:group-hover:text-emerald-300 transition-colors line-clamp-2">
                      {item.title}
                    </h3>
                    <p className="text-[12.5px] text-slate-600 dark:text-slate-300 mt-1.5 line-clamp-2 leading-relaxed">
                      {item.description}
                    </p>
                  </div>

                  {/* Tags */}
                  {item.tags && item.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {item.tags.slice(0, 4).map((tag) => (
                        <span
                          key={tag}
                          className="px-2 py-0.5 rounded-full bg-slate-100/90 dark:bg-white/5 text-slate-600 dark:text-slate-300 text-[10.5px] font-medium"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Meta de Respostas */}
                  {target > 0 && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1 font-medium">
                          <Users size={11} className="text-[#006c55] dark:text-emerald-400" />
                          {item.responseCount} de {target} participantes
                        </span>
                        <span className="font-semibold tabular-nums">{progress}%</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#006c55] dark:bg-emerald-400 transition-all duration-500"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Rodapé: Autor + Botão Responder */}
                <div className="pt-3 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <img
                      src={
                        item.authorAvatar ||
                        `https://api.dicebear.com/7.x/initials/svg?seed=${item.authorName}`
                      }
                      alt={item.authorName}
                      className="w-7 h-7 rounded-full object-cover border border-white dark:border-slate-700 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-[12px] font-semibold text-slate-800 dark:text-slate-100 truncate leading-tight">
                        {item.authorName}
                      </p>
                      <p className="text-[10.5px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 truncate">
                        <Clock size={10} />
                        ~{item.settings?.estimatedMinutes || 2} min · {item.questions.length} perg.
                      </p>
                    </div>
                  </div>

                  {hasAnswered ? (
                    <span className="h-8 px-3 rounded-full bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1 shrink-0">
                      <CheckCircle2 size={13} />
                      Respondida
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectResearch(item);
                      }}
                      className="h-8 px-3.5 rounded-full bg-[#006c55] hover:bg-[#005a46] text-white text-[11.5px] font-semibold inline-flex items-center gap-1.5 shrink-0 shadow-sm transition-all active:scale-95"
                    >
                      <span>{isAuthor ? 'Visualizar' : 'Responder'}</span>
                      <ArrowRight size={13} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          </div>
          <LoadMoreTrigger
            hasMore={hasMoreResearches}
            remainingCount={remainingResearches}
            onLoadMore={loadMoreResearches}
            sentinelRef={researchesSentinelRef}
            label="Ver mais pesquisas"
          />
        </>
      )}

      {/* Rodapé Colaborativo */}
      {filteredResearches.length > 0 && (
        <div className="flex items-center justify-center gap-2 text-[11.5px] text-slate-500 dark:text-slate-400 pt-1">
          <Sparkles size={13} className="text-[#006c55] dark:text-emerald-400" />
          <span>Mostrando {filteredResearches.length} {filteredResearches.length === 1 ? 'pesquisa publicada' : 'pesquisas publicadas'} na comunidade</span>
        </div>
      )}
    </div>
  );
};

export default ExploreResearchTab;
