import React, { useEffect, useState } from 'react';
import {
  X,
  CalendarPlus,
  MapPin,
  Image as ImageIcon,
  Users,
  Upload,
  Award,
  Globe,
  Loader2,
  Trash2,
  UserPlus,
  Mic,
  Search,
  AlertTriangle,
  History,
} from 'lucide-react';
import { addDoc, collection, doc, getDocs, limit, query, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db, auth, storage } from '../../../firebase';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { ThothEvent } from '../../../types';
import { toast } from 'sonner';
import {
  EventModality,
  EventPersonEntry,
  EventPublishStatus,
  validateEventAssetFile,
  validateEventForm,
} from '../../../modules/events/event-certificate.utils';
import ThothModalShell from '../../../components/shared/ThothModalShell';
import ChangeHistoryPanel from '../../../components/shared/ChangeHistoryPanel';
import { useAuth } from '../../../contexts/AuthContext';
import {
  ChangeHistoryEntry,
  appendChangeHistory,
  computeFieldDiffs,
  createChangeHistoryEntry,
} from '../../../modules/audit/change-history.utils';

interface CreateEventModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (eventId?: string) => void;
  initialEvent?: ThothEvent | null;
}

const CreateEventModal: React.FC<CreateEventModalProps> = ({
  isOpen,
  onClose,
  onCreated,
  initialEvent = null,
}) => {
  const isEditMode = Boolean(initialEvent?.id);
  const { user: authUser, userProfile } = useAuth();
  const [activeTab, setActiveTab] = useState<'cover' | 'modality' | 'team' | 'certificate' | 'history'>('cover');
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const eventHistory: ChangeHistoryEntry[] = Array.isArray((initialEvent as any)?.changeHistory)
    ? (initialEvent as any).changeHistory
    : [];

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    agenda: '',
    type: 'workshop' as ThothEvent['type'],
    modality: 'presencial' as EventModality,
    date: '',
    time: '',
    location: '',
    accessLink: '',
    maxParticipants: '',
    speakers: '',
    organizerName: '',
    hasCertificate: true,
    workloadHours: 4,
    status: 'published' as EventPublishStatus,
    imageUrl: '',
  });

  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [initialSnapshot, setInitialSnapshot] = useState<string>('');

  // Equipe Organizadora & Palestrantes / Mesa Redonda (perfis THOTH + cadastro manual)
  const [organizersList, setOrganizersList] = useState<EventPersonEntry[]>([]);
  const [speakersList, setSpeakersList] = useState<EventPersonEntry[]>([]);
  const [personTarget, setPersonTarget] = useState<'organizer' | 'speaker'>('speaker');
  const [manualName, setManualName] = useState('');
  const [manualRole, setManualRole] = useState('');
  const [manualArea, setManualArea] = useState('');
  const [thothUserSearch, setThothUserSearch] = useState('');
  const [thothSearchResults, setThothSearchResults] = useState<
    Array<{ uid: string; name: string; username?: string; course?: string; avatar?: string }>
  >([]);
  const [searchingUsers, setSearchingUsers] = useState(false);

  const handleSearchThothUsers = async () => {
    const term = thothUserSearch.trim().toLowerCase();
    if (!term) return;
    setSearchingUsers(true);
    try {
      const snap = await getDocs(query(collection(db, 'users'), limit(60)));
      const matches = snap.docs
        .map((d) => {
          const data = d.data() as any;
          return {
            uid: d.id,
            name: data.certificateName || data.fullName || data.name || data.displayName || '',
            username: data.username || '',
            course: data.course || data.university || '',
            avatar: data.photoURL || data.avatar || '',
          };
        })
        .filter(
          (u) =>
            u.name.toLowerCase().includes(term) ||
            (u.username && u.username.toLowerCase().includes(term))
        )
        .slice(0, 6);
      setThothSearchResults(matches);
      if (matches.length === 0) {
        toast.info('Nenhum perfil encontrado. Você pode cadastrar manualmente abaixo.');
      }
    } catch {
      toast.error('Erro ao buscar perfis do THOTH.');
    } finally {
      setSearchingUsers(false);
    }
  };

  const addPersonEntry = (entry: EventPersonEntry, target: 'organizer' | 'speaker') => {
    if (target === 'organizer') {
      setOrganizersList((prev) => [...prev, entry]);
    } else {
      setSpeakersList((prev) => [...prev, entry]);
    }
  };

  const handleAddManualPerson = () => {
    if (!manualName.trim()) {
      toast.error('Informe o nome da pessoa.');
      return;
    }
    addPersonEntry(
      {
        id: `manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: manualName.trim(),
        role: manualRole.trim() || (personTarget === 'organizer' ? 'Coordenador(a)' : 'Palestrante'),
        area: manualArea.trim() || undefined,
      },
      personTarget
    );
    setManualName('');
    setManualRole('');
    setManualArea('');
  };

  useEffect(() => {
    if (!isOpen) return;
    setErrors({});
    setActiveTab('cover');
    if (initialEvent) {
      const evDate = initialEvent.date?.toDate
        ? initialEvent.date.toDate()
        : initialEvent.date
        ? new Date(initialEvent.date as any)
        : null;
      const evAny = initialEvent as any;
      const loaded = {
        title: initialEvent.title || '',
        description: initialEvent.description || '',
        agenda: evAny.agenda || '',
        type: initialEvent.type || 'workshop',
        modality: evAny.modality || 'presencial',
        date: evDate && !isNaN(evDate.getTime()) ? evDate.toISOString().slice(0, 10) : '',
        time: evDate && !isNaN(evDate.getTime()) ? evDate.toTimeString().slice(0, 5) : '',
        location: initialEvent.location || '',
        accessLink: evAny.accessLink || '',
        maxParticipants: initialEvent.maxParticipants ? String(initialEvent.maxParticipants) : '',
        speakers: evAny.speakers || '',
        organizerName: evAny.organizerName || '',
        hasCertificate: evAny.hasCertificate !== false,
        workloadHours: typeof evAny.workloadHours === 'number' ? evAny.workloadHours : 4,
        status: evAny.status || 'published',
        imageUrl: initialEvent.imageUrl || initialEvent.coverImage || '',
      };
      const loadedOrg = Array.isArray(evAny.organizersList) ? evAny.organizersList : [];
      const loadedSpk = Array.isArray(evAny.speakersList) ? evAny.speakersList : [];
      setFormData(loaded);
      setImagePreview(initialEvent.imageUrl || initialEvent.coverImage || null);
      setImageFile(null);
      setOrganizersList(loadedOrg);
      setSpeakersList(loadedSpk);
      setInitialSnapshot(JSON.stringify({ formData: loaded, organizersList: loadedOrg, speakersList: loadedSpk }));
    } else {
      const fresh = {
        title: '',
        description: '',
        agenda: '',
        type: 'workshop' as ThothEvent['type'],
        modality: 'presencial' as EventModality,
        date: '',
        time: '',
        location: '',
        accessLink: '',
        maxParticipants: '',
        speakers: '',
        organizerName: auth.currentUser?.displayName || '',
        hasCertificate: true,
        workloadHours: 4,
        status: 'published' as EventPublishStatus,
        imageUrl: '',
      };
      setFormData(fresh);
      setImagePreview(null);
      setImageFile(null);
      setOrganizersList([]);
      setSpeakersList([]);
      setInitialSnapshot(JSON.stringify({ formData: fresh, organizersList: [], speakersList: [] }));
    }
  }, [isOpen, initialEvent]);

  const isDirty =
    isOpen &&
    initialSnapshot !== '' &&
    (Boolean(imageFile) ||
      JSON.stringify({ formData, organizersList, speakersList }) !== initialSnapshot);

  const enrolledCount = Array.isArray(initialEvent?.participants)
    ? initialEvent!.participants.length
    : 0;
  const isEditingPublishedWithEnrollees =
    isEditMode && formData.status === 'published' && enrolledCount > 1;

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fileErr = validateEventAssetFile(file);
    if (fileErr) {
      toast.error(fileErr);
      e.target.value = '';
      return;
    }
    setImageFile(file);
    const reader = new FileReader();
    reader.onloadend = () => setImagePreview(reader.result as string);
    reader.readAsDataURL(file);
  };

  if (!isOpen) return null;

  const handleSubmit = async (
    e?: React.FormEvent,
    statusOverride?: EventPublishStatus
  ) => {
    if (e) e.preventDefault();
    if (!auth.currentUser) {
      toast.error('Você precisa estar autenticado.');
      return;
    }

    const effectiveStatus = statusOverride || formData.status;

    const validationErrors = validateEventForm({
      title: formData.title,
      date: formData.date,
      time: formData.time,
      modality: formData.modality,
      location: formData.location,
      accessLink: formData.accessLink,
      maxParticipants: formData.maxParticipants,
      workloadHours: Number(formData.workloadHours) || 0,
    });

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      if (validationErrors.title) setActiveTab('cover');
      else if (validationErrors.date || validationErrors.time || validationErrors.location || validationErrors.accessLink || validationErrors.maxParticipants) {
        setActiveTab('modality');
      } else if (validationErrors.workloadHours) {
        setActiveTab('certificate');
      }
      toast.error(Object.values(validationErrors)[0]);
      return;
    }
    setErrors({});

    setLoading(true);
    try {
      const eventDate = new Date(`${formData.date}T${formData.time}`);
      if (isNaN(eventDate.getTime())) {
        throw new Error('Data inválida');
      }

      let finalImageUrl = formData.imageUrl.trim();
      if (imageFile) {
        const safeName = imageFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const storageRef = ref(storage, `events/${Date.now()}_${safeName}`);
        const snapshot = await uploadBytes(storageRef, imageFile, {
          contentType: imageFile.type,
        });
        finalImageUrl = await getDownloadURL(snapshot.ref);
      }

      const payload = {
        title: formData.title.trim(),
        description: formData.description.trim(),
        agenda: formData.agenda.trim(),
        imageUrl: finalImageUrl,
        coverImage: finalImageUrl,
        type: formData.type,
        modality: formData.modality,
        date: eventDate,
        location: formData.modality === 'online' ? formData.location.trim() || 'Online' : formData.location.trim(),
        accessLink: formData.accessLink.trim(),
        speakers:
          formData.speakers.trim() ||
          speakersList.map((s) => s.name).join(', '),
        speakersList,
        organizersList,
        collaborators: Array.from(
          new Set(organizersList.map((o) => o.uid).filter(Boolean) as string[])
        ),
        organizerName: formData.organizerName.trim() || auth.currentUser.displayName || 'Organizador',
        hasCertificate: Boolean(formData.hasCertificate),
        workloadHours: formData.hasCertificate ? Math.max(0, Number(formData.workloadHours) || 0) : 0,
        status: effectiveStatus,
        maxParticipants: formData.maxParticipants ? parseInt(formData.maxParticipants, 10) : null,
        updatedAt: serverTimestamp(),
      };

      if (isEditMode && initialEvent?.id) {
        const prevEv = initialEvent as any;
        const prevDateObj = initialEvent.date?.toDate
          ? initialEvent.date.toDate()
          : initialEvent.date
          ? new Date(initialEvent.date as any)
          : null;
        const beforeSnapshot = {
          title: initialEvent.title || '',
          description: initialEvent.description || '',
          type: initialEvent.type || '',
          modality: prevEv.modality || 'presencial',
          date: prevDateObj && !isNaN(prevDateObj.getTime()) ? prevDateObj.toISOString().slice(0, 10) : '',
          time: prevDateObj && !isNaN(prevDateObj.getTime()) ? prevDateObj.toTimeString().slice(0, 5) : '',
          location: initialEvent.location || '',
          accessLink: prevEv.accessLink || '',
          maxParticipants: initialEvent.maxParticipants ? String(initialEvent.maxParticipants) : '',
          organizerName: prevEv.organizerName || '',
          hasCertificate: prevEv.hasCertificate !== false,
          workloadHours: typeof prevEv.workloadHours === 'number' ? prevEv.workloadHours : 4,
          status: prevEv.status || 'published',
        };
        const afterSnapshot = {
          title: payload.title,
          description: payload.description,
          type: payload.type,
          modality: payload.modality,
          date: formData.date,
          time: formData.time,
          location: payload.location,
          accessLink: payload.accessLink,
          maxParticipants: formData.maxParticipants || '',
          organizerName: payload.organizerName,
          hasCertificate: payload.hasCertificate,
          workloadHours: payload.workloadHours,
          status: payload.status,
        };
        const diffs = computeFieldDiffs(beforeSnapshot, afterSnapshot, {
          title: 'Título',
          description: 'Descrição',
          type: 'Tipo',
          modality: 'Modalidade',
          date: 'Data',
          time: 'Horário',
          location: 'Local',
          accessLink: 'Link de acesso',
          maxParticipants: 'Capacidade',
          organizerName: 'Organizador',
          hasCertificate: 'Emite certificado',
          workloadHours: 'Carga horária (h)',
          status: 'Status',
        });
        const historyEntry = createChangeHistoryEntry({
          authUser: authUser || auth.currentUser,
          userProfile,
          action: 'Editou evento',
          summary:
            diffs.length > 0
              ? `Atualizou ${diffs.length} campo(s) do evento "${payload.title}".`
              : `Salvou alterações no evento "${payload.title}".`,
          changes: diffs,
        });
        await updateDoc(doc(db, 'events', initialEvent.id), {
          ...payload,
          changeHistory: appendChangeHistory(prevEv.changeHistory, historyEntry),
        });
        toast.success(
          effectiveStatus === 'draft'
            ? 'Evento salvo como rascunho!'
            : 'Evento atualizado com sucesso!'
        );
        onCreated(initialEvent.id);
      } else {
        const historyEntry = createChangeHistoryEntry({
          authUser: authUser || auth.currentUser,
          userProfile,
          action: effectiveStatus === 'draft' ? 'Criou rascunho de evento' : 'Criou evento',
          summary: `Evento "${payload.title}" criado (${payload.modality}, status: ${effectiveStatus}).`,
        });
        const docRef = await addDoc(collection(db, 'events'), {
          ...payload,
          creatorId: auth.currentUser.uid,
          collaborators: Array.from(
            new Set(organizersList.map((o) => o.uid).filter(Boolean) as string[])
          ),
          participants: [auth.currentUser.uid],
          interested: [],
          invited: [],
          changeHistory: [historyEntry],
          createdAt: serverTimestamp(),
        });
        toast.success(
          effectiveStatus === 'draft'
            ? 'Evento salvo como rascunho!'
            : 'Evento publicado com sucesso!'
        );
        onCreated(docRef.id);
      }

      onClose();
    } catch (error) {
      console.error('[CreateEventModal] Error:', error);
      toast.error('Não foi possível salvar o evento. Seus dados foram mantidos.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ThothModalShell
      isOpen={isOpen}
      onClose={onClose}
      title={isEditMode ? 'Editar Evento' : 'Criar Novo Evento'}
      subtitle="Configure capa, modalidade, programação, equipe organizadora e certificado."
      icon={<CalendarPlus size={20} />}
      headerBadge={
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#006c55]/10 text-[#006c55] dark:text-emerald-400">
          {formData.status === 'draft'
            ? 'Rascunho'
            : formData.status === 'cancelled'
            ? 'Cancelado'
            : 'Publicado'}
        </span>
      }
      isDirty={isDirty}
      maxWidthClass="max-w-3xl"
      zIndexClass="z-[110]"
      activeTab={activeTab}
      onTabChange={(id) => setActiveTab(id as any)}
      tabs={[
        {
          id: 'cover',
          label: '1. Capa & Identidade',
          shortLabel: 'Capa',
          icon: <ImageIcon size={13} />,
          hasWarning: Boolean(errors.title),
        },
        {
          id: 'modality',
          label: '2. Modalidade & Local',
          shortLabel: 'Local',
          icon: <MapPin size={13} />,
          hasWarning: Boolean(errors.date || errors.time || errors.location || errors.accessLink || errors.maxParticipants),
        },
        {
          id: 'team',
          label: '3. Programação & Equipe',
          shortLabel: 'Equipe',
          icon: <Mic size={13} />,
          badgeCount: speakersList.length + organizersList.length || undefined,
        },
        {
          id: 'certificate',
          label: '4. Certificado',
          shortLabel: 'Certificado',
          icon: <Award size={13} />,
          hasWarning: Boolean(errors.workloadHours),
        },
        ...(isEditMode
          ? [
              {
                id: 'history',
                label: '5. Histórico',
                shortLabel: 'Histórico',
                icon: <History size={13} />,
                badgeCount: eventHistory.length || undefined,
              },
            ]
          : []),
      ]}
      footer={
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <span>Status:</span>
            <select
              value={formData.status}
              onChange={(e) =>
                setFormData({ ...formData, status: e.target.value as EventPublishStatus })
              }
              aria-label="Status de publicação do evento"
              className="h-8 px-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100"
            >
              <option value="published">Publicado</option>
              <option value="draft">Rascunho</option>
              {isEditMode && <option value="cancelled">Cancelado</option>}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => handleSubmit(undefined, 'draft')}
              className="h-9 px-3.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 disabled:opacity-50"
            >
              Salvar Rascunho
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() =>
                handleSubmit(
                  undefined,
                  formData.status === 'draft' ? 'published' : formData.status
                )
              }
              className="h-9 px-4 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-xs font-bold inline-flex items-center gap-2 shadow-sm disabled:opacity-50"
            >
              {loading && <Loader2 size={14} className="animate-spin" />}
              <span>{isEditMode ? 'Salvar Alterações' : 'Publicar Evento'}</span>
            </button>
          </div>
        </div>
      }
    >
      {/* Form */}
      <form onSubmit={(e) => handleSubmit(e)} className="p-4 sm:p-6 space-y-5">
        {isEditingPublishedWithEnrollees && (
          <div
            role="status"
            className="flex items-start gap-2.5 p-3 rounded-2xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700/40 text-xs text-amber-900 dark:text-amber-200"
          >
            <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <div>
              <strong>Evento publicado com {enrolledCount} inscritos:</strong> alterações de data, horário ou local afetam os participantes já inscritos.
            </div>
          </div>
        )}
          {/* ABA 1: CAPA & IDENTIDADE */}
          {activeTab === 'cover' && (
          <div className="space-y-5">
          {/* Capa por Upload + Pré-visualização */}
          <div className="space-y-2.5">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <ImageIcon size={13} /> Capa do Evento (PNG, JPG ou WEBP · máx. 5 MB)
            </span>
            <div className="grid grid-cols-1 md:grid-cols-[1fr,220px] gap-4 items-start">
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <label className="h-9 px-3.5 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0">
                    <Upload size={13} />
                    <span>Enviar do dispositivo</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleImageChange}
                      className="hidden"
                    />
                  </label>
                  {imagePreview && (
                    <button
                      type="button"
                      onClick={() => {
                        setImageFile(null);
                        setImagePreview(null);
                        setFormData((p) => ({ ...p, imageUrl: '' }));
                      }}
                      className="h-9 px-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Trash2 size={13} /> Remover
                    </button>
                  )}
                </div>
                <input
                  type="url"
                  value={formData.imageUrl}
                  onChange={(e) => {
                    setFormData({ ...formData, imageUrl: e.target.value });
                    setImagePreview(e.target.value || null);
                  }}
                  placeholder="Ou cole uma URL de imagem https://..."
                  className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white outline-none"
                />
              </div>

              <div className="h-28 rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-white/10 flex items-center justify-center relative">
                {imagePreview ? (
                  <img
                    src={imagePreview}
                    alt="Prévia da capa"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-[11px] text-slate-400">Prévia da capa</span>
                )}
              </div>
            </div>
          </div>

          {/* Informações Principais */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                Título do evento *
              </label>
              <input
                type="text"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                placeholder="Ex: Simpósio de Inteligência Artificial Aplicada"
                className="w-full h-10 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
              />
              {errors.title && <p className="text-[11px] text-rose-500 mt-1">{errors.title}</p>}
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                Categoria
              </label>
              <select
                value={formData.type}
                onChange={(e) => setFormData({ ...formData, type: e.target.value as any })}
                className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                <option value="workshop">Workshop</option>
                <option value="palestra">Palestra</option>
                <option value="estudo">Grupo de Estudo</option>
                <option value="social">Social / Networking</option>
              </select>
            </div>
          </div>
          </div>
          )}

          {/* ABA 2: MODALIDADE & LOCAL */}
          {activeTab === 'modality' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                Modalidade
              </label>
              <select
                value={formData.modality}
                onChange={(e) => setFormData({ ...formData, modality: e.target.value as EventModality })}
                className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                <option value="presencial">Presencial</option>
                <option value="online">Online</option>
                <option value="hibrido">Híbrido</option>
              </select>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                Data *
              </label>
              <input
                type="date"
                value={formData.date}
                onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
              />
              {errors.date && <p className="text-[11px] text-rose-500 mt-1">{errors.date}</p>}
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                Horário de início *
              </label>
              <input
                type="time"
                value={formData.time}
                onChange={(e) => setFormData({ ...formData, time: e.target.value })}
                className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
              />
              {errors.time && <p className="text-[11px] text-rose-500 mt-1">{errors.time}</p>}
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                <MapPin size={11} className="inline mr-1" />
                Local {formData.modality !== 'online' ? '*' : '(opcional)'}
              </label>
              <input
                type="text"
                value={formData.location}
                onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                placeholder="Ex: Auditório 11 · Pavilhão Reitor João Lyra"
                className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
              />
              {errors.location && <p className="text-[11px] text-rose-500 mt-1">{errors.location}</p>}
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                <Globe size={11} className="inline mr-1" />
                Link de acesso online (Meet / Zoom / YouTube)
              </label>
              <input
                type="url"
                value={formData.accessLink}
                onChange={(e) => setFormData({ ...formData, accessLink: e.target.value })}
                placeholder="https://meet.google.com/..."
                className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
              />
              {errors.accessLink && <p className="text-[11px] text-rose-500 mt-1">{errors.accessLink}</p>}
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                <Users size={11} className="inline mr-1" />
                Capacidade máxima (vazio = ilimitado)
              </label>
              <input
                type="number"
                min={1}
                value={formData.maxParticipants}
                onChange={(e) => setFormData({ ...formData, maxParticipants: e.target.value })}
                placeholder="Ex: 120"
                className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
              />
            </div>
          </div>
          )}

          {/* ABA 3: PROGRAMAÇÃO & EQUIPE */}
          {activeTab === 'team' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-4">
            <div>
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                Resumo de Palestrantes / Convidados (texto livre opcional)
              </label>
              <input
                type="text"
                value={formData.speakers}
                onChange={(e) => setFormData({ ...formData, speakers: e.target.value })}
                placeholder="Ex: Profa. Dra. Ana Silva, Prof. Carlos Souza"
                className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="md:col-span-2">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                Descrição e Programação
              </label>
              <textarea
                rows={3}
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Apresente o objetivo do evento, pré-requisitos e programação..."
                className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white resize-none"
              />
            </div>
          </div>

          {/* Organizadores, Coordenadores e Palestrantes / Mesa Redonda */}
          <div className="p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/75 dark:border-slate-800 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <Mic size={13} className="text-[#006c55]" />
                  Organizadores &amp; Palestrantes / Mesa Redonda
                </span>
                <p className="text-[10.5px] text-slate-500">
                  Selecione perfis já cadastrados no THOTH ou adicione convidados externos (aparecem no certificado)
                </p>
              </div>
              <div className="inline-flex rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-0.5 self-start">
                <button
                  type="button"
                  onClick={() => setPersonTarget('speaker')}
                  className={`px-2.5 py-1 rounded-lg text-[10.5px] font-semibold transition-all ${
                    personTarget === 'speaker'
                      ? 'bg-[#006c55] text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Palestrante / Mesa
                </button>
                <button
                  type="button"
                  onClick={() => setPersonTarget('organizer')}
                  className={`px-2.5 py-1 rounded-lg text-[10.5px] font-semibold transition-all ${
                    personTarget === 'organizer'
                      ? 'bg-[#006c55] text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Organizador / Coord.
                </button>
              </div>
            </div>

            {/* Busca em perfis reais do THOTH */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={thothUserSearch}
                  onChange={(e) => setThothUserSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSearchThothUsers();
                    }
                  }}
                  placeholder="Buscar perfil no THOTH por nome ou @usuário..."
                  className="w-full h-9 pl-8 pr-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <button
                type="button"
                onClick={handleSearchThothUsers}
                disabled={searchingUsers}
                className="h-9 px-3 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
              >
                {searchingUsers ? <Loader2 size={12} className="animate-spin" /> : <Search size={12} />}
                Buscar
              </button>
            </div>

            {thothSearchResults.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {thothSearchResults.map((u) => (
                  <button
                    key={u.uid}
                    type="button"
                    onClick={() => {
                      addPersonEntry(
                        {
                          id: `thoth_${u.uid}_${Date.now()}`,
                          uid: u.uid,
                          name: u.name,
                          role: personTarget === 'organizer' ? 'Coordenador(a)' : 'Palestrante',
                          area: u.course || undefined,
                          avatar: u.avatar || undefined,
                        },
                        personTarget
                      );
                      setThothSearchResults([]);
                      setThothUserSearch('');
                      toast.success(`${u.name} adicionado!`);
                    }}
                    className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-[#006c55] text-left transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{u.name}</p>
                      <p className="text-[10px] text-slate-500 truncate">
                        {u.username ? `@${u.username}` : ''} {u.course ? `· ${u.course}` : ''}
                      </p>
                    </div>
                    <UserPlus size={13} className="text-[#006c55] shrink-0" />
                  </button>
                ))}
              </div>
            )}

            {/* Cadastro manual (quem não tem conta no THOTH) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="Nome completo (externo)"
                className="h-9 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={manualRole}
                onChange={(e) => setManualRole(e.target.value)}
                placeholder={personTarget === 'organizer' ? 'Cargo (ex: Coordenador)' : 'Papel (ex: Palestrante)'}
                className="h-9 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
              />
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={manualArea}
                  onChange={(e) => setManualArea(e.target.value)}
                  placeholder="Área / Instituição"
                  className="flex-1 min-w-0 h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={handleAddManualPerson}
                  className="h-9 px-3 rounded-lg bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold shrink-0"
                >
                  Adicionar
                </button>
              </div>
            </div>

            {/* Listas adicionadas */}
            {(speakersList.length > 0 || organizersList.length > 0) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {speakersList.length > 0 && (
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold uppercase text-slate-500">
                      Palestrantes / Mesa ({speakersList.length})
                    </span>
                    {speakersList.map((s) => (
                      <div
                        key={s.id}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-800 dark:text-white truncate">{s.name}</p>
                          <p className="text-[10px] text-slate-500 truncate">
                            {s.role}
                            {s.area ? ` · ${s.area}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSpeakersList((prev) => prev.filter((x) => x.id !== s.id))}
                          className="text-slate-400 hover:text-rose-500 shrink-0"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {organizersList.length > 0 && (
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold uppercase text-slate-500">
                      Organizadores / Coord. ({organizersList.length})
                    </span>
                    {organizersList.map((o) => (
                      <div
                        key={o.id}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-800 dark:text-white truncate">{o.name}</p>
                          <p className="text-[10px] text-slate-500 truncate">
                            {o.role}
                            {o.area ? ` · ${o.area}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setOrganizersList((prev) => prev.filter((x) => x.id !== o.id))}
                          className="text-slate-400 hover:text-rose-500 shrink-0"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
          </div>
          )}

          {/* ABA 4: CERTIFICADO */}
          {activeTab === 'certificate' && (
          <div className="p-4 rounded-2xl bg-emerald-50/60 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.hasCertificate}
                  onChange={(e) => setFormData({ ...formData, hasCertificate: e.target.checked })}
                  className="rounded accent-[#006c55]"
                />
                <Award size={15} className="text-[#006c55] dark:text-emerald-400" />
                Emitir certificado digital em PDF para participantes
              </label>
            </div>

            {formData.hasCertificate && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                    Carga horária declarada pelo organizador (horas)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    value={formData.workloadHours}
                    onChange={(e) =>
                      setFormData({ ...formData, workloadHours: Number(e.target.value) })
                    }
                    className="w-full h-9 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                    Organizador / Entidade emissora
                  </label>
                  <input
                    type="text"
                    value={formData.organizerName}
                    onChange={(e) => setFormData({ ...formData, organizerName: e.target.value })}
                    placeholder="Ex: Liga Acadêmica de Computação"
                    className="w-full h-9 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            )}
          </div>
          )}

          {/* ABA 5: HISTÓRICO DE ALTERAÇÕES */}
          {activeTab === 'history' && (
            <ChangeHistoryPanel
              entries={eventHistory}
              emptyMessage="Nenhuma alteração registrada para este evento ainda."
            />
          )}
      </form>
    </ThothModalShell>
  );
};

export default CreateEventModal;
