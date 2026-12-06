import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Compass, FilePlus2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { Research } from '../../types';
import { ResearchService } from '../../modules/research/research.service';
import CreateResearchTab from './components/CreateResearchTab';
import ExploreResearchTab from './components/ExploreResearchTab';
import AnswerResearchModal from './components/AnswerResearchModal';

type ResearchTab = 'explore' | 'create';

const Pesquisas: React.FC = () => {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab: ResearchTab = searchParams.get('tab') === 'create' ? 'create' : 'explore';
  const [activeTab, setActiveTab] = useState<ResearchTab>(initialTab);

  const [publishedResearches, setPublishedResearches] = useState<Research[]>([]);
  const [myResearches, setMyResearches] = useState<Research[]>([]);
  const [loadingPublished, setLoadingPublished] = useState(true);
  const [activeResearchToAnswer, setActiveResearchToAnswer] = useState<Research | null>(null);

  // Sincroniza aba via URL (?tab=create|explore)
  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'create' || tabParam === 'explore') {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  // Assina pesquisas públicas (Explorar Pesquisas)
  useEffect(() => {
    if (!user) {
      setPublishedResearches([]);
      setLoadingPublished(false);
      return;
    }

    setLoadingPublished(true);
    const unsub = ResearchService.subscribeToPublishedResearches((data) => {
      setPublishedResearches(data);
      setLoadingPublished(false);
    });

    return () => unsub();
  }, [user]);

  // Assina minhas pesquisas (Criar Pesquisas)
  useEffect(() => {
    if (!user) {
      setMyResearches([]);
      return;
    }

    const unsub = ResearchService.subscribeToMyResearches(user.uid, (data) => {
      setMyResearches(data);
    });

    return () => unsub();
  }, [user]);

  // Abre pesquisa específica se vier por deep-link (?researchId=...)
  useEffect(() => {
    const researchId = searchParams.get('researchId');
    if (!researchId || publishedResearches.length === 0) return;

    const found = publishedResearches.find((r) => r.id === researchId);
    if (found) {
      setActiveTab('explore');
      setActiveResearchToAnswer(found);
    }
  }, [searchParams, publishedResearches]);

  const handleTabChange = (tab: ResearchTab) => {
    setActiveTab(tab);
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    next.delete('researchId');
    setSearchParams(next, { replace: true });
  };

  const handleCloseAnswerModal = () => {
    setActiveResearchToAnswer(null);
    if (searchParams.has('researchId')) {
      const next = new URLSearchParams(searchParams);
      next.delete('researchId');
      setSearchParams(next, { replace: true });
    }
  };

  return (
    <div className="flex flex-col gap-[20px] mt-0 animate-in fade-in duration-500">
      {/* Header Editorial Padronizado com Home e Disciplinas */}
      <div className="thoth-page-header flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="hidden lg:inline-flex flex-col">
          <h1 className="text-[28px] md:text-[31px] font-semibold text-slate-900 dark:text-white tracking-[-0.025em] leading-tight drop-shadow-[0_1px_1px_rgba(255,255,255,0.75)] dark:drop-shadow-none">
            Pesquisas Acadêmicas
          </h1>
          <p className="text-slate-600 dark:text-slate-300 text-sm font-normal drop-shadow-[0_1px_1px_rgba(255,255,255,0.65)] dark:drop-shadow-none">
            Crie questionários, divulgue seus estudos e participe de pesquisas da comunidade.
          </p>
        </div>

        {/* Seletor de Abas */}
        <div className="inline-flex items-center p-1 rounded-full liquid-glass border border-white/40 dark:border-white/10 shadow-md self-start sm:self-auto">
          <button
            type="button"
            onClick={() => handleTabChange('explore')}
            className={`h-9 px-4 rounded-full text-[12.5px] font-semibold inline-flex items-center gap-2 transition-all ${
              activeTab === 'explore'
                ? 'bg-[#006c55] text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Compass size={15} />
            <span>Explorar Pesquisas</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                activeTab === 'explore'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-200/70 dark:bg-white/10 text-slate-600 dark:text-slate-300'
              }`}
            >
              {publishedResearches.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleTabChange('create')}
            className={`h-9 px-4 rounded-full text-[12.5px] font-semibold inline-flex items-center gap-2 transition-all ${
              activeTab === 'create'
                ? 'bg-[#006c55] text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <FilePlus2 size={15} />
            <span>Criar Pesquisas</span>
            {myResearches.length > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                  activeTab === 'create'
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-200/70 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                }`}
              >
                {myResearches.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Conteúdo da Aba Ativa */}
      {activeTab === 'explore' ? (
        <ExploreResearchTab
          researches={publishedResearches}
          loading={loadingPublished}
          onSelectResearch={(research) => setActiveResearchToAnswer(research)}
          onSwitchToCreate={() => handleTabChange('create')}
        />
      ) : (
        <CreateResearchTab myResearches={myResearches} />
      )}

      {/* Modal de Resposta */}
      <AnswerResearchModal
        research={activeResearchToAnswer}
        onClose={handleCloseAnswerModal}
      />
    </div>
  );
};

export default Pesquisas;
