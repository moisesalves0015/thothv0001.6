import React, { useState, useEffect } from 'react';
import {
    User,
    Calendar,
    Briefcase,
    FileText,
    Search as SearchIcon,
    BookOpen,
    Hash,
    Lock,
    Globe,
    Users,
    CheckCircle2,
    ArrowRight,
    Loader2,
} from 'lucide-react';
import { toast } from 'sonner';
import { SearchService } from '../../modules/search/search.service';
import { DisciplineService } from '../../modules/discipline/discipline.service';
import PostCard from '../../components/shared/PostCard';
import ConnectionCard from '../../components/shared/ConnectionCard';
import { Author, Discipline, Post } from '../../types';
import { auth, db } from '../../firebase';
import { doc, getDoc } from 'firebase/firestore';
import { useNavigate, useSearchParams } from 'react-router-dom';

type SearchTab = 'people' | 'disciplines' | 'posts' | 'events' | 'jobs' | 'projects';

const SearchPage: React.FC = () => {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const query = searchParams.get('q') || '';

    // Tabs
    const [activeTab, setActiveTab] = useState<SearchTab>('people');

    // Data
    const [results, setResults] = useState<Author[]>([]);
    const [disciplineResults, setDisciplineResults] = useState<Discipline[]>([]);
    const [postResults, setPostResults] = useState<Post[]>([]);
    const [loading, setLoading] = useState(false);
    const [currentUserData, setCurrentUserData] = useState<Author | undefined>(undefined);

    // Join discipline inline state
    const [joiningDisciplineId, setJoiningDisciplineId] = useState<string | null>(null);
    const [privateCodeTargetId, setPrivateCodeTargetId] = useState<string | null>(null);
    const [privateCodeInput, setPrivateCodeInput] = useState('');

    // Fetch current user data for "Follow" logic
    useEffect(() => {
        const fetchMe = async () => {
            if (auth.currentUser) {
                const userDoc = await getDoc(doc(db, 'users', auth.currentUser.uid));
                if (userDoc.exists()) {
                    const data = userDoc.data();
                    setCurrentUserData({
                        id: auth.currentUser.uid,
                        name: data.fullName || data.name,
                        username: data.username,
                        avatar: data.photoURL,
                        university: data.university,
                        stats: data.stats,
                    });
                }
            }
        };
        fetchMe();
    }, []);

    // Search Effect (Triggered by URL change or active tab)
    useEffect(() => {
        const performSearch = async () => {
            if (query.trim().length >= 2) {
                setLoading(true);
                try {
                    if (activeTab === 'people') {
                        const [users, discs] = await Promise.all([
                            SearchService.searchUsers(query),
                            DisciplineService.searchDisciplines(query),
                        ]);
                        setResults(users);
                        setDisciplineResults(discs);
                        setPostResults([]);
                    } else if (activeTab === 'disciplines') {
                        const discs = await DisciplineService.searchDisciplines(query);
                        setDisciplineResults(discs);
                        setResults([]);
                        setPostResults([]);
                    } else if (activeTab === 'posts') {
                        const posts = await SearchService.searchPosts(query);
                        setPostResults(posts);
                        setResults([]);
                    }
                } catch (error) {
                    console.error(error);
                } finally {
                    setLoading(false);
                }
            } else {
                setResults([]);
                setDisciplineResults([]);
                setPostResults([]);
            }
        };

        performSearch();
    }, [query, activeTab]);

    const handleJoinOrOpenDiscipline = async (disc: Discipline) => {
        const uid = auth.currentUser?.uid;
        if (!uid) return;

        if (disc.members?.includes(uid)) {
            navigate(`/disciplinas/${disc.id}`);
            return;
        }

        const queryMatchesJoinCode =
            Boolean(disc.joinCode) &&
            query.trim().toUpperCase() === disc.joinCode?.toUpperCase();

        if (disc.type === 'private' && privateCodeTargetId !== disc.id && !queryMatchesJoinCode) {
            setPrivateCodeTargetId(disc.id);
            setPrivateCodeInput('');
            return;
        }

        if (disc.type === 'private' && !queryMatchesJoinCode) {
            if ((disc.joinCode || '').toUpperCase() !== privateCodeInput.trim().toUpperCase()) {
                toast.error('Código de acesso inválido.');
                return;
            }
        }

        setJoiningDisciplineId(disc.id);
        try {
            await DisciplineService.enrollInDiscipline(disc.id, uid);
            toast.success(`Você entrou em ${disc.name}!`);
            setDisciplineResults((prev) =>
                prev.map((item) =>
                    item.id === disc.id
                        ? { ...item, members: Array.from(new Set([...(item.members || []), uid])) }
                        : item
                )
            );
            setPrivateCodeTargetId(null);
            navigate(`/disciplinas/${disc.id}`);
        } catch (err) {
            console.error('Erro ao entrar na disciplina:', err);
            toast.error('Não foi possível entrar na disciplina.');
        } finally {
            setJoiningDisciplineId(null);
        }
    };

    const renderDisciplineCard = (disc: Discipline) => {
        const uid = auth.currentUser?.uid || '';
        const isEnrolled = Boolean(uid && disc.members?.includes(uid));
        const isPrivate = disc.type === 'private';
        const isJoining = joiningDisciplineId === disc.id;
        const showingCode = privateCodeTargetId === disc.id;

        return (
            <div
                key={disc.id}
                className="liquid-glass rounded-[22px] p-4 border border-white/50 dark:border-white/10 flex flex-col gap-3 transition-all hover:shadow-lg"
            >
                <div className="flex items-start gap-3">
                    <div
                        className="w-11 h-11 rounded-2xl flex items-center justify-center text-white shadow-sm shrink-0"
                        style={{ backgroundColor: disc.themeColor || '#006c55' }}
                    >
                        <BookOpen size={20} />
                    </div>
                    <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                            <h3 className="text-[14.5px] font-semibold text-slate-900 dark:text-white truncate">
                                {disc.name}
                            </h3>
                            {isPrivate ? (
                                <Lock size={12.5} className="text-amber-500 shrink-0" />
                            ) : (
                                <Globe size={12.5} className="text-[#006c55] dark:text-emerald-400 shrink-0" />
                            )}
                        </div>
                        <div className="flex items-center flex-wrap gap-x-2.5 gap-y-0.5 mt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            <span className="inline-flex items-center gap-1 font-semibold text-[#006c55] dark:text-emerald-400">
                                <Hash size={11} />
                                {disc.code || 'Sem código'}
                            </span>
                            <span>·</span>
                            <span className="truncate">{disc.teacherName || 'Professor'}</span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1 tabular-nums">
                                <Users size={11} />
                                {disc.members?.length || 0}
                            </span>
                        </div>
                    </div>
                </div>

                {showingCode ? (
                    <div className="flex items-center gap-2 pt-1">
                        <input
                            type="text"
                            value={privateCodeInput}
                            onChange={(e) => setPrivateCodeInput(e.target.value.toUpperCase())}
                            placeholder="Código de acesso"
                            maxLength={8}
                            className="flex-1 h-10 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[16px] font-bold tracking-widest uppercase text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
                        />
                        <button
                            type="button"
                            disabled={isJoining || !privateCodeInput.trim()}
                            onClick={() => handleJoinOrOpenDiscipline(disc)}
                            className="h-10 px-4 rounded-xl bg-[#006c55] hover:bg-[#005a46] text-white text-xs font-semibold disabled:opacity-50"
                        >
                            {isJoining ? <Loader2 size={14} className="animate-spin" /> : 'Entrar'}
                        </button>
                    </div>
                ) : (
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100/80 dark:border-white/[0.06]">
                        <span className="text-[10.5px] font-medium text-slate-400">
                            {isPrivate ? 'Turma privada' : 'Turma aberta'}
                        </span>
                        <button
                            type="button"
                            disabled={isJoining}
                            onClick={() => handleJoinOrOpenDiscipline(disc)}
                            className={`h-8 px-3.5 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1.5 transition-all active:scale-95 ${
                                isEnrolled
                                    ? 'bg-[#006c55]/10 text-[#006c55] dark:bg-emerald-500/15 dark:text-emerald-300'
                                    : 'bg-[#006c55] hover:bg-[#005a46] text-white shadow-sm'
                            }`}
                        >
                            {isJoining ? (
                                <Loader2 size={13} className="animate-spin" />
                            ) : isEnrolled ? (
                                <>
                                    <CheckCircle2 size={13} />
                                    <span>Acessar</span>
                                </>
                            ) : (
                                <>
                                    <span>{isPrivate ? 'Entrar com código' : 'Entrar na turma'}</span>
                                    <ArrowRight size={13} />
                                </>
                            )}
                        </button>
                    </div>
                )}
            </div>
        );
    };

    return (
        <div className="flex flex-col gap-6 animate-in fade-in duration-500">
            {/* Header / Context */}
            <div className="glass-panel p-6 rounded-2xl flex flex-col gap-4">
                <div className="hidden lg:flex items-center gap-3 mb-2">
                    <div className="w-10 h-10 rounded-full bg-[#006c55]/10 flex items-center justify-center text-[#006c55]">
                        <SearchIcon size={20} />
                    </div>
                    <div>
                        <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight leading-none">Resultados</h1>
                        <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">
                            Exibindo resultados para <span className="text-slate-900 dark:text-slate-200 font-bold">"{query}"</span>
                        </p>
                    </div>
                </div>

                {/* Tags / Filters */}
                <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                    <button
                        onClick={() => setActiveTab('people')}
                        className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${activeTab === 'people' ? 'bg-[#006c55] text-white shadow-lg shadow-[#006c55]/20' : 'bg-white/50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-300 hover:bg-white border border-transparent hover:border-slate-200'}`}
                    >
                        <User size={16} /> Pessoas
                    </button>
                    <button
                        onClick={() => setActiveTab('disciplines')}
                        className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${activeTab === 'disciplines' ? 'bg-[#006c55] text-white shadow-lg shadow-[#006c55]/20' : 'bg-white/50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-300 hover:bg-white border border-transparent hover:border-slate-200'}`}
                    >
                        <BookOpen size={16} /> Disciplinas
                        {disciplineResults.length > 0 && (
                            <span
                                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                                    activeTab === 'disciplines'
                                        ? 'bg-white/20 text-white'
                                        : 'bg-[#006c55]/10 text-[#006c55] dark:text-emerald-300'
                                }`}
                            >
                                {disciplineResults.length}
                            </span>
                        )}
                    </button>
                    <button
                        onClick={() => setActiveTab('posts')}
                        className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${activeTab === 'posts' ? 'bg-[#006c55] text-white shadow-lg shadow-[#006c55]/20' : 'bg-white/50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-300 hover:bg-white border border-transparent hover:border-slate-200'}`}
                    >
                        <FileText size={16} /> Publicações
                    </button>
                    <button
                        onClick={() => setActiveTab('events')}
                        className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${activeTab === 'events' ? 'bg-[#006c55] text-white shadow-lg shadow-[#006c55]/20' : 'bg-white/50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-300 hover:bg-white border border-transparent hover:border-slate-200'}`}
                    >
                        <Calendar size={16} /> Eventos
                    </button>
                    <button
                        onClick={() => setActiveTab('jobs')}
                        className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${activeTab === 'jobs' ? 'bg-[#006c55] text-white shadow-lg shadow-[#006c55]/20' : 'bg-white/50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-300 hover:bg-white border border-transparent hover:border-slate-200'}`}
                    >
                        <Briefcase size={16} /> Vagas
                    </button>
                    <button
                        onClick={() => setActiveTab('projects')}
                        className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${activeTab === 'projects' ? 'bg-[#006c55] text-white shadow-lg shadow-[#006c55]/20' : 'bg-white/50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-300 hover:bg-white border border-transparent hover:border-slate-200'}`}
                    >
                        <FileText size={16} /> Projetos
                    </button>
                </div>
            </div>

            {/* Results Area */}
            <div className="flex flex-col gap-4">
                {!query ? (
                    <div className="col-span-full py-12 text-center text-slate-400">
                        Use a barra de busca acima para encontrar pessoas, disciplinas (por nome ou código) e conteúdos.
                    </div>
                ) : activeTab === 'people' ? (
                    <div className="flex flex-col gap-6">
                        {loading ? (
                            <div className="py-12 text-center text-slate-400">
                                <div className="animate-spin w-6 h-6 border-2 border-[#006c55] border-t-transparent rounded-full mx-auto mb-2"></div>
                                Buscando...
                            </div>
                        ) : (
                            <>
                                {results.length > 0 ? (
                                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                                        {results.map((u) => (
                                            <div key={u.id} className="flex justify-center">
                                                <ConnectionCard
                                                    author={u}
                                                    currentUid={auth.currentUser?.uid}
                                                    currentUserData={currentUserData}
                                                />
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="py-8 text-center text-slate-400 font-medium">
                                        Nenhum usuário encontrado com "{query}".
                                    </div>
                                )}

                                {/* Se houver disciplinas compatíveis com o nome/código buscado, destaca logo abaixo! */}
                                {disciplineResults.length > 0 && (
                                    <div className="space-y-3">
                                        <div className="flex items-center justify-between">
                                            <h2 className="text-sm font-bold text-slate-800 dark:text-white flex items-center gap-2">
                                                <BookOpen size={15} className="text-[#006c55] dark:text-emerald-400" />
                                                Disciplinas encontradas ({disciplineResults.length})
                                            </h2>
                                            <button
                                                type="button"
                                                onClick={() => setActiveTab('disciplines')}
                                                className="text-xs font-semibold text-[#006c55] dark:text-emerald-400 hover:underline"
                                            >
                                                Ver todas
                                            </button>
                                        </div>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                            {disciplineResults.slice(0, 4).map(renderDisciplineCard)}
                                        </div>
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                ) : activeTab === 'disciplines' ? (
                    loading ? (
                        <div className="py-12 text-center text-slate-400">
                            <div className="animate-spin w-6 h-6 border-2 border-[#006c55] border-t-transparent rounded-full mx-auto mb-2"></div>
                            Buscando disciplinas...
                        </div>
                    ) : disciplineResults.length > 0 ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {disciplineResults.map(renderDisciplineCard)}
                        </div>
                    ) : (
                        <div className="py-12 text-center text-slate-400 font-medium">
                            Nenhuma disciplina encontrada para "{query}". Tente buscar pelo nome ou código (ex: HBR-254).
                        </div>
                    )
                ) : activeTab === 'posts' ? (
                    <div className="flex flex-col gap-4">
                        {loading ? (
                            <div className="col-span-full py-12 text-center text-slate-400">
                                <div className="animate-spin w-6 h-6 border-2 border-[#006c55] border-t-transparent rounded-full mx-auto mb-2"></div>
                                Buscando...
                            </div>
                        ) : postResults.length > 0 ? (
                            <div className="flex flex-wrap gap-4 justify-center md:justify-start">
                                {postResults.map((post) => (
                                    <PostCard key={post.id} post={post} />
                                ))}
                            </div>
                        ) : (
                            <div className="col-span-full py-12 text-center text-slate-400 font-medium">
                                Nenhuma publicação encontrada com "{query}".
                            </div>
                        )}
                    </div>
                ) : activeTab === 'events' || activeTab === 'jobs' || activeTab === 'projects' ? (
                    <div className="glass-panel p-12 rounded-2xl text-center flex flex-col items-center">
                        <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mb-4 text-slate-400">
                            {activeTab === 'events' && <Calendar size={32} />}
                            {activeTab === 'jobs' && <Briefcase size={32} />}
                            {activeTab === 'projects' && <FileText size={32} />}
                        </div>
                        <h3 className="text-lg font-bold text-slate-700">Em Breve</h3>
                        <p className="text-sm text-slate-500 max-w-xs mt-2">
                            A busca por {activeTab === 'events' ? 'eventos' : activeTab === 'jobs' ? 'vagas' : 'projetos'} estará disponível nas próximas atualizações.
                        </p>
                    </div>
                ) : null}
            </div>
        </div>
    );
};

export default SearchPage;
