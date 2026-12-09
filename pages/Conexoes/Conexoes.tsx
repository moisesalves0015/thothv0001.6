import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  UserPlus,
  Sparkles,
  Clock,
  Ban,
  Trash2,
  Users,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import ConnectionCard from '../../components/shared/ConnectionCard';
import ConnectionCardSkeleton from '../../components/shared/ConnectionCardSkeleton';
import PlatformAdSlot from '../../components/shared/PlatformAdSlot';
import { ConnectionService } from '../../modules/connection/connection.service';
import { Author } from '../../types';
import { useAuth } from '../../contexts/AuthContext';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../firebase';

// Subcomponents
import StatsHeader from './components/StatsHeader';
import FilterBar from './components/FilterBar';
import ConfirmationModal from './components/ConfirmationModal';
import FeedbackToast, { ToastProps } from './components/FeedbackToast';

type ConnectionAuthor = Author & { connectedAt?: string };

const Conexoes: React.FC = () => {
  const { user } = useAuth();
  const [currentUserData, setCurrentUserData] = useState<Author | undefined>(undefined);

  // Dados
  const [pendingRequests, setPendingRequests] = useState<Author[]>([]);
  const [sentRequests, setSentRequests] = useState<Author[]>([]);
  const [connections, setConnections] = useState<ConnectionAuthor[]>([]);
  const [suggestions, setSuggestions] = useState<Author[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // UI States
  const [networkTab, setNetworkTab] = useState<'connections' | 'suggestions'>('connections');
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<'recent' | 'az'>('recent');
  const [toast, setToast] = useState<ToastProps | null>(null);
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    targetId: string;
    name: string;
  } | null>(null);

  const showToast = (message: string, type: 'success' | 'error') => {
    setToast({ message, type, onClose: () => setToast(null) });
  };

  const fetchData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [userDoc, reqs, sentData, conns, suggs] = await Promise.all([
        getDoc(doc(db, 'users', user.uid)),
        ConnectionService.getPendingRequests(user.uid),
        ConnectionService.getSentRequests(user.uid),
        ConnectionService.getConnections(user.uid),
        ConnectionService.getSuggestions(user.uid),
      ]);

      if (userDoc.exists()) {
        const data = userDoc.data();
        setCurrentUserData({
          id: user.uid,
          name: data.fullName || data.name,
          username: data.username,
          avatar: data.photoURL,
          university: data.university,
          stats: data.stats,
        });
      }

      setPendingRequests(reqs);
      setSentRequests(sentData);
      setConnections(conns);
      setSuggestions(suggs);
    } catch (error) {
      console.error(error);
      setErrorMsg('Não foi possível carregar suas conexões no momento.');
      showToast('Erro ao carregar dados.', 'error');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Computed Lists
  const filteredConnections = useMemo(() => {
    let result = [...connections];
    if (searchTerm.trim()) {
      const lower = searchTerm.toLowerCase();
      result = result.filter(
        (c) =>
          c.name.toLowerCase().includes(lower) ||
          (c.username && c.username.toLowerCase().includes(lower)) ||
          (c.university && c.university.toLowerCase().includes(lower))
      );
    }
    if (sortBy === 'az') {
      result.sort((a, b) => a.name.localeCompare(b.name));
    } else {
      result.sort((a, b) => {
        const da = a.connectedAt ? new Date(a.connectedAt).getTime() : 0;
        const dbTime = b.connectedAt ? new Date(b.connectedAt).getTime() : 0;
        return dbTime - da;
      });
    }
    return result;
  }, [connections, searchTerm, sortBy]);

  const filteredSuggestions = useMemo(() => {
    let result = [...suggestions];
    if (searchTerm.trim()) {
      const lower = searchTerm.toLowerCase();
      result = result.filter(
        (s) =>
          s.name.toLowerCase().includes(lower) ||
          (s.username && s.username.toLowerCase().includes(lower)) ||
          (s.university && s.university.toLowerCase().includes(lower))
      );
    }
    if (sortBy === 'az') {
      result.sort((a, b) => a.name.localeCompare(b.name));
    }
    return result;
  }, [suggestions, searchTerm, sortBy]);

  // Actions
  const handleAcceptRequest = (author: Author) => {
    setPendingRequests((prev) => prev.filter((p) => p.id !== author.id));
    setConnections((prev) => [
      { ...author, connectedAt: new Date().toISOString() } as ConnectionAuthor,
      ...prev,
    ]);
    showToast(`Você agora está conectado com ${author.name.split(' ')[0]}`, 'success');
  };

  const handleCancelSent = async (id: string) => {
    if (!user) return;
    try {
      await ConnectionService.removeConnection(user.uid, id, false);
      setSentRequests((prev) => prev.filter((p) => p.id !== id));
      showToast('Solicitação cancelada.', 'success');
    } catch {
      showToast('Erro ao cancelar solicitação.', 'error');
    }
  };

  const confirmRemoveConnection = (id: string, name: string) => {
    setConfirmModal({ isOpen: true, targetId: id, name });
  };

  const executeRemoveConnection = async () => {
    if (!confirmModal || !user) return;
    try {
      await ConnectionService.removeConnection(user.uid, confirmModal.targetId, true);
      setConnections((prev) => prev.filter((c) => c.id !== confirmModal.targetId));
      showToast('Conexão removida com sucesso.', 'success');
    } catch {
      showToast('Erro ao remover conexão.', 'error');
    } finally {
      setConfirmModal(null);
    }
  };

  return (
    <div className="flex flex-col gap-6 w-full max-w-[1400px] mx-auto animate-in fade-in duration-500 pb-24">
      {/* Cabeçalho com contadores */}
      <StatsHeader
        connectionCount={connections.length}
        pendingCount={pendingRequests.length}
        sentCount={sentRequests.length}
      />

      {errorMsg && (
        <div className="liquid-glass rounded-2xl p-4 border border-rose-200 dark:border-rose-500/30 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
            <AlertCircle size={16} />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={fetchData}
            className="h-8 px-3 rounded-xl bg-rose-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-rose-700 transition-colors"
          >
            <RefreshCw size={12} />
            Tentar novamente
          </button>
        </div>
      )}

      {/* GRADE SUPERIOR: 2 CAIXAS ORGANIZADAS (Solicitações Recebidas + Convites Enviados) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* CAIXA 1: SOLICITAÇÕES RECEBIDAS */}
        <section className="liquid-glass rounded-[24px] p-5 border border-white/60 dark:border-white/10 shadow-sm flex flex-col">
          <div className="flex items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-200/70 dark:border-white/10">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <UserPlus size={19} />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  Solicitações Recebidas
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Pessoas aguardando sua aprovação
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full text-xs font-bold tabular-nums bg-amber-500/15 text-amber-700 dark:text-amber-300">
              {pendingRequests.length}
            </span>
          </div>

          {loading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <ConnectionCardSkeleton key={i} />
              ))}
            </div>
          ) : pendingRequests.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
              <UserPlus size={26} className="text-slate-300 dark:text-slate-600 mb-2" />
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Nenhuma solicitação pendente
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Novos convites recebidos aparecerão aqui com prioridade.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {pendingRequests.map((req) => (
                <div key={req.id} className="flex justify-center">
                  <ConnectionCard
                    author={req}
                    currentUid={user?.uid}
                    currentUserData={currentUserData}
                    initialStatus="pending_received"
                    onActionComplete={() => handleAcceptRequest(req)}
                  />
                </div>
              ))}
            </div>
          )}
        </section>

        {/* CAIXA 2: CONVITES ENVIADOS */}
        <section className="liquid-glass rounded-[24px] p-5 border border-white/60 dark:border-white/10 shadow-sm flex flex-col">
          <div className="flex items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-200/70 dark:border-white/10">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                <Clock size={19} />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  Convites Enviados
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Solicitações aguardando resposta
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full text-xs font-bold tabular-nums bg-sky-500/15 text-sky-700 dark:text-sky-300">
              {sentRequests.length}
            </span>
          </div>

          {loading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <ConnectionCardSkeleton key={i} />
              ))}
            </div>
          ) : sentRequests.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
              <Clock size={26} className="text-slate-300 dark:text-slate-600 mb-2" />
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Nenhum convite enviado pendente
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Explore sugestões abaixo para expandir sua rede acadêmica.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {sentRequests.map((req) => (
                <div key={req.id} className="flex flex-col items-center gap-2 relative">
                  <ConnectionCard
                    author={req}
                    currentUid={user?.uid}
                    currentUserData={currentUserData}
                    initialStatus="pending_sent"
                  />
                  <button
                    type="button"
                    onClick={() => handleCancelSent(req.id)}
                    className="h-7 px-2.5 rounded-lg bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 hover:bg-rose-100 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                    title="Cancelar solicitação"
                  >
                    <Ban size={12} />
                    Cancelar convite
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Anúncio contextual de Conexões */}
      <PlatformAdSlot placement="connections_inline" />

      {/* CAIXA 3: CONEXÕES & SUGESTÕES */}
      <section className="liquid-glass rounded-[24px] p-5 border border-white/60 dark:border-white/10 shadow-sm space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200/70 dark:border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#006c55]/12 text-[#006c55] dark:text-emerald-400 flex items-center justify-center shrink-0">
              {networkTab === 'connections' ? <Users size={19} /> : <Sparkles size={19} />}
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Conexões & Sugestões
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Gerencie sua rede atual ou descubra colegas da sua instituição
              </p>
            </div>
          </div>

          {/* Abas da Caixa 3 */}
          <div className="inline-flex p-1 rounded-xl bg-slate-100/80 dark:bg-slate-800/80 border border-slate-200/60 dark:border-white/10 self-start md:self-auto">
            <button
              type="button"
              onClick={() => setNetworkTab('connections')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                networkTab === 'connections'
                  ? 'bg-white dark:bg-slate-900 text-[#006c55] dark:text-emerald-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Minhas Conexões ({connections.length})
            </button>
            <button
              type="button"
              onClick={() => setNetworkTab('suggestions')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                networkTab === 'suggestions'
                  ? 'bg-white dark:bg-slate-900 text-[#006c55] dark:text-emerald-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Sugestões ({suggestions.length})
            </button>
          </div>
        </div>

        {/* Barra de Busca e Ordenação */}
        <FilterBar
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          sortBy={sortBy}
          onSortChange={setSortBy}
          totalCount={
            networkTab === 'connections'
              ? filteredConnections.length
              : filteredSuggestions.length
          }
        />

        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <ConnectionCardSkeleton key={i} />
            ))}
          </div>
        ) : networkTab === 'connections' ? (
          filteredConnections.length === 0 ? (
            <div className="py-12 text-center">
              <Users size={30} className="mx-auto text-slate-300 dark:text-slate-600 mb-2" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                {searchTerm
                  ? 'Nenhuma conexão encontrada para esta busca'
                  : 'Você ainda não possui conexões'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Troque para a aba Sugestões para encontrar colegas da sua universidade.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-5">
              {filteredConnections.map((conn) => (
                <div key={conn.id} className="flex flex-col items-center gap-2">
                  <ConnectionCard
                    author={conn}
                    currentUid={user?.uid}
                    currentUserData={currentUserData}
                    initialStatus="connected"
                  />
                  <button
                    type="button"
                    onClick={() => confirmRemoveConnection(conn.id, conn.name)}
                    className="h-7 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-500/15 text-slate-500 hover:text-rose-600 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                  >
                    <Trash2 size={11} />
                    Remover
                  </button>
                </div>
              ))}
            </div>
          )
        ) : filteredSuggestions.length === 0 ? (
          <div className="py-12 text-center">
            <Sparkles size={30} className="mx-auto text-slate-300 dark:text-slate-600 mb-2" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              Nenhuma sugestão disponível no momento
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Volte mais tarde conforme novos estudantes entrarem na plataforma.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-5">
            {filteredSuggestions.map((sugg) => (
              <div key={sugg.id} className="flex flex-col items-center gap-1.5">
                <ConnectionCard
                  author={sugg}
                  currentUid={user?.uid}
                  currentUserData={currentUserData}
                  initialStatus="none"
                  onActionComplete={() => {
                    setSuggestions((prev) => prev.filter((s) => s.id !== sugg.id));
                    setSentRequests((prev) => [sugg, ...prev]);
                    showToast(`Convite enviado para ${sugg.name.split(' ')[0]}`, 'success');
                  }}
                />
                {sugg.university && (
                  <span className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate max-w-[160px]">
                    {sugg.university}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Modal de Confirmação para Remover Conexão */}
      <ConfirmationModal
        isOpen={Boolean(confirmModal?.isOpen)}
        title="Remover conexão"
        message={`Tem certeza que deseja remover ${confirmModal?.name || 'esta pessoa'} das suas conexões?`}
        confirmText="Remover"
        cancelText="Cancelar"
        onConfirm={executeRemoveConnection}
        onCancel={() => setConfirmModal(null)}
      />

      {/* Feedback Toast */}
      {toast && <FeedbackToast {...toast} />}
    </div>
  );
};

export default Conexoes;
