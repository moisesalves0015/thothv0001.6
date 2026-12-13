import React, { useState, useEffect, useMemo } from 'react';
import {
  Megaphone,
  Plus,
  Search,
  Download,
  Play,
  Pause,
  Copy,
  Edit2,
  Trash2,
  X,
  ExternalLink,
  Eye,
  MousePointerClick,
  TrendingUp,
  DollarSign,
  Target,
  Calendar,
  Image as ImageIcon,
  Loader2,
  Upload,
  MapPin,
  Monitor,
  Smartphone,
  Sliders,
} from 'lucide-react';
import { ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';
import {
  collection,
  query,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  orderBy,
  limit,
} from 'firebase/firestore';
import { toast } from 'sonner';
import { db, storage } from '../../firebase';
import { useAuth } from '../../contexts/AuthContext';
import { AdminService } from '../../modules/admin/admin.service';
import { downloadCsv } from '../../modules/admin/admin.utils';
import {
  AdCampaign,
  AdPlacement,
  AdFormat,
  AdObjective,
  AdStatus,
  DeviceAdStyle,
  AD_PLACEMENTS_CONFIG,
  AD_FORMATS_CONFIG,
  calculateCtr,
  computeMarketingSummary,
  getDefaultFormatForPlacement,
  resolveAdFormat,
  validateCampaignPayload,
} from '../../modules/admin/marketing.utils';
import FeedNativeAdCard from '../../components/shared/FeedNativeAdCard';
import BoxOverlayAd from '../../components/shared/BoxOverlayAd';

const PLACEMENT_META = AD_PLACEMENTS_CONFIG;

const STATUS_META: Record<AdStatus, { label: string; badge: string }> = {
  active: {
    label: 'Ativa',
    badge: 'bg-emerald-500/12 text-[#006c55] dark:text-emerald-300 border-emerald-500/25',
  },
  paused: {
    label: 'Pausada',
    badge: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25',
  },
  scheduled: {
    label: 'Agendada',
    badge: 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25',
  },
  draft: {
    label: 'Rascunho',
    badge: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',
  },
  ended: {
    label: 'Encerrada',
    badge: 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25',
  },
};

interface CampaignFormState {
  name: string;
  advertiser: string;
  badgeText: string;
  headline: string;
  description: string;
  ctaLabel: string;
  destinationUrl: string;
  imageUrl: string;
  imageOnly: boolean;
  fullBleed: boolean;
  borderRadius: 'none' | 'md' | 'xl';
  marginY: 'none' | 'sm' | 'md';
  desktopStyle: Required<DeviceAdStyle>;
  mobileStyle: Required<DeviceAdStyle>;
  countdownSeconds: number;
  dismissible: boolean;
  showBadge: boolean;
  imageHeight: 'compact' | 'medium' | 'tall' | 'auto';
  videoUrl: string;
  accentColor: string;
  placement: AdPlacement;
  format: AdFormat;
  objective: AdObjective;
  status: AdStatus;
  priority: number;
  displayOrder: number;
  targetRole: 'all' | 'Estudante' | 'Professor';
  universitiesText: string;
  coursesText: string;
  startDate: string;
  endDate: string;
  totalBRL: number;
  maxImpressions: string;
}

const EMPTY_FORM: CampaignFormState = {
  name: '',
  advertiser: 'Thoth Parceiros',
  badgeText: 'Patrocinado',
  headline: '',
  description: '',
  ctaLabel: 'Saiba mais',
  destinationUrl: '',
  imageUrl: '',
  imageOnly: false,
  fullBleed: false,
  borderRadius: 'xl',
  marginY: 'none',
  desktopStyle: {
    fullBleed: false,
    borderRadius: 'xl',
    marginY: 'none',
    imageHeight: 'medium',
    imageOnly: false,
  },
  mobileStyle: {
    fullBleed: false,
    borderRadius: 'xl',
    marginY: 'none',
    imageHeight: 'medium',
    imageOnly: false,
  },
  countdownSeconds: 5,
  dismissible: false,
  showBadge: true,
  imageHeight: 'medium',
  videoUrl: '',
  accentColor: '#006c55',
  placement: 'home_banner',
  format: 'hero_banner',
  objective: 'awareness',
  status: 'active',
  priority: 5,
  displayOrder: 1,
  targetRole: 'all',
  universitiesText: '',
  coursesText: '',
  startDate: '',
  endDate: '',
  totalBRL: 0,
  maxImpressions: '',
};

const MarketingAdmin: React.FC = () => {
  const { user } = useAuth();
  const [campaigns, setCampaigns] = useState<AdCampaign[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [placementFilter, setPlacementFilter] = useState<'all' | AdPlacement>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | AdStatus>('all');

  // Create / Edit Studio Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<CampaignFormState>(EMPTY_FORM);
  const [modalTab, setModalTab] = useState<'campaign' | 'creative' | 'style' | 'audience'>('campaign');
  const [styleDevice, setStyleDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [previewDevice, setPreviewDevice] = useState<'mobile' | 'tablet' | 'desktop'>('desktop');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type)) {
      toast.error('Formato inválido. Envie PNG, JPG, WEBP ou GIF.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('A imagem deve ter no máximo 5 MB.');
      return;
    }
    setUploadingImage(true);
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const fileRef = storageRef(storage, `ads/${Date.now()}_${safeName}`);
      await uploadBytes(fileRef, file, { contentType: file.type });
      const url = await getDownloadURL(fileRef);
      setForm((prev) => ({ ...prev, imageUrl: url }));
      toast.success('Imagem enviada com sucesso!');
    } catch (err) {
      console.error('Erro no upload da imagem do anúncio:', err);
      toast.error('Não foi possível enviar a imagem. Verifique as regras do Storage.');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'adCampaigns'), orderBy('createdAt', 'desc'), limit(200)),
      (snap) => {
        setCampaigns(snap.docs.map((d) => ({ id: d.id, ...d.data() } as AdCampaign)));
        setLoading(false);
      },
      () => setLoading(false)
    );
    return () => unsub();
  }, []);

  const summary = useMemo(() => computeMarketingSummary(campaigns), [campaigns]);

  const filteredCampaigns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return campaigns.filter((c) => {
      if (placementFilter !== 'all' && c.placement !== placementFilter) return false;
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (!q) return true;
      return [c.name, c.advertiser, c.headline, c.description, c.id]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [campaigns, search, placementFilter, statusFilter]);

  const openCreateModal = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalTab('campaign');
    setIsModalOpen(true);
  };

  const openEditModal = (c: AdCampaign) => {
    setEditingId(c.id);
    setForm({
      name: c.name || '',
      advertiser: c.advertiser || '',
      badgeText: c.badgeText || 'Patrocinado',
      headline: c.headline || '',
      description: c.description || '',
      ctaLabel: c.ctaLabel || 'Saiba mais',
      destinationUrl: c.destinationUrl || '',
      imageUrl: c.imageUrl || '',
      imageOnly: Boolean(c.imageOnly),
      fullBleed: Boolean(c.fullBleed),
      borderRadius: c.borderRadius || 'xl',
      marginY: c.marginY || 'none',
      desktopStyle: {
        fullBleed: c.desktopStyle?.fullBleed ?? Boolean(c.fullBleed),
        borderRadius: c.desktopStyle?.borderRadius || c.borderRadius || 'xl',
        marginY: c.desktopStyle?.marginY || c.marginY || 'none',
        imageHeight: c.desktopStyle?.imageHeight || c.imageHeight || 'medium',
        imageOnly: c.desktopStyle?.imageOnly ?? Boolean(c.imageOnly),
      },
      mobileStyle: {
        fullBleed: c.mobileStyle?.fullBleed ?? Boolean(c.fullBleed),
        borderRadius: c.mobileStyle?.borderRadius || c.borderRadius || 'xl',
        marginY: c.mobileStyle?.marginY || c.marginY || 'none',
        imageHeight: c.mobileStyle?.imageHeight || c.imageHeight || 'medium',
        imageOnly: c.mobileStyle?.imageOnly ?? Boolean(c.imageOnly),
      },
      countdownSeconds: typeof c.countdownSeconds === 'number' ? c.countdownSeconds : 5,
      dismissible: c.dismissible === true,
      showBadge: c.showBadge !== false,
      imageHeight: c.imageHeight || 'medium',
      videoUrl: c.videoUrl || '',
      accentColor: c.accentColor || '#006c55',
      placement: c.placement || 'home_banner',
      format: resolveAdFormat(c),
      objective: c.objective || 'awareness',
      status: c.status || 'active',
      priority: c.priority || 5,
      displayOrder: typeof c.displayOrder === 'number' ? c.displayOrder : 1,
      targetRole: c.targeting?.roles?.[0] || 'all',
      universitiesText: (c.targeting?.universities || []).join(', '),
      coursesText: (c.targeting?.courses || []).join(', '),
      startDate: c.schedule?.startAt ? new Date(c.schedule.startAt).toISOString().slice(0, 10) : '',
      endDate: c.schedule?.endAt ? new Date(c.schedule.endAt).toISOString().slice(0, 10) : '',
      totalBRL: c.budget?.totalBRL || 0,
      maxImpressions: c.budget?.maxImpressions ? String(c.budget.maxImpressions) : '',
    });
    setModalTab('campaign');
    setIsModalOpen(true);
  };

  const handleSaveCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    const startAt = form.startDate ? new Date(`${form.startDate}T00:00:00`).getTime() : null;
    const endAt = form.endDate ? new Date(`${form.endDate}T23:59:59`).getTime() : null;
    const resolvedFormat = AD_PLACEMENTS_CONFIG[form.placement]?.allowedFormats.includes(form.format)
      ? form.format
      : getDefaultFormatForPlacement(form.placement);

    const validationErrors = validateCampaignPayload({
      name: form.name,
      headline: form.headline,
      description: form.description,
      destinationUrl: form.destinationUrl || '/home',
      ctaLabel: form.ctaLabel,
      placement: form.placement,
      format: resolvedFormat,
      imageUrl: form.imageUrl,
      videoUrl: form.videoUrl,
      startAt,
      endAt,
    });

    if (validationErrors.length > 0) {
      toast.error(validationErrors[0]);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        advertiser: form.advertiser.trim() || 'Thoth',
        objective: form.objective,
        badgeText: form.badgeText.trim() || 'Patrocinado',
        headline: form.headline.trim(),
        description: form.description.trim(),
        ctaLabel: form.ctaLabel.trim() || 'Acessar',
        destinationUrl: form.destinationUrl.trim() || '/home',
        imageUrl: form.imageUrl.trim() || '',
        imageOnly: Boolean(form.desktopStyle.imageOnly),
        fullBleed: Boolean(form.desktopStyle.fullBleed),
        borderRadius: form.desktopStyle.borderRadius || 'xl',
        marginY: form.desktopStyle.marginY || 'none',
        desktopStyle: form.desktopStyle,
        mobileStyle: form.mobileStyle,
        countdownSeconds: Math.max(1, Math.min(30, Number(form.countdownSeconds) || 5)),
        dismissible: Boolean(form.dismissible),
        showBadge: Boolean(form.showBadge),
        imageHeight: form.desktopStyle.imageHeight || 'medium',
        videoUrl: form.videoUrl.trim() || '',
        accentColor: form.accentColor || '#006c55',
        placement: form.placement,
        format: resolvedFormat,
        status: form.status,
        priority: Math.min(10, Math.max(1, Number(form.priority) || 5)),
        displayOrder: Math.max(1, Number(form.displayOrder) || 1),
        targeting: {
          roles: [form.targetRole],
          universities: form.universitiesText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          courses: form.coursesText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        },
        schedule: {
          startAt: form.startDate ? new Date(`${form.startDate}T00:00:00`).getTime() : null,
          endAt: form.endDate ? new Date(`${form.endDate}T23:59:59`).getTime() : null,
        },
        budget: {
          totalBRL: Math.max(0, Number(form.totalBRL) || 0),
          maxImpressions: form.maxImpressions.trim()
            ? Math.max(1, Number(form.maxImpressions) || 0)
            : null,
        },
        updatedAt: Date.now(),
      };

      if (editingId) {
        await updateDoc(doc(db, 'adCampaigns', editingId), payload);
        await AdminService.logAction({
          action: 'UPDATE_AD_CAMPAIGN',
          targetCollection: 'adCampaigns',
          targetId: editingId,
          summary: `Campanha "${payload.name}" atualizada (${payload.placement})`,
          adminUid: user?.uid,
          adminEmail: user?.email || undefined,
        });
        toast.success('Campanha atualizada com sucesso!');
      } else {
        const ref = await addDoc(collection(db, 'adCampaigns'), {
          ...payload,
          impressions: 0,
          clicks: 0,
          createdAt: Date.now(),
          createdBy: user?.email || user?.uid || 'admin',
        });
        await AdminService.logAction({
          action: 'CREATE_AD_CAMPAIGN',
          targetCollection: 'adCampaigns',
          targetId: ref.id,
          summary: `Campanha "${payload.name}" criada (${payload.placement})`,
          adminUid: user?.uid,
          adminEmail: user?.email || undefined,
        });
        toast.success('Campanha publicada no gerenciador de anúncios!');
      }

      setIsModalOpen(false);
    } catch (error) {
      console.error('Erro ao salvar campanha:', error);
      toast.error('Erro ao salvar campanha. Verifique as regras do Firestore.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePlayPause = async (c: AdCampaign) => {
    const nextStatus: AdStatus = c.status === 'active' ? 'paused' : 'active';
    try {
      await updateDoc(doc(db, 'adCampaigns', c.id), {
        status: nextStatus,
        updatedAt: Date.now(),
      });
      await AdminService.logAction({
        action: nextStatus === 'active' ? 'RESUME_AD_CAMPAIGN' : 'PAUSE_AD_CAMPAIGN',
        targetCollection: 'adCampaigns',
        targetId: c.id,
        summary: `Campanha "${c.name}" alterada para ${nextStatus}`,
        adminUid: user?.uid,
        adminEmail: user?.email || undefined,
      });
      toast.success(nextStatus === 'active' ? 'Campanha ativada!' : 'Campanha pausada.');
    } catch {
      toast.error('Não foi possível alterar o status da campanha.');
    }
  };

  const handleDuplicate = async (c: AdCampaign) => {
    try {
      const { id: _id, impressions: _i, clicks: _c, ...rest } = c;
      await addDoc(collection(db, 'adCampaigns'), {
        ...rest,
        name: `${c.name} (Cópia)`,
        status: 'draft',
        impressions: 0,
        clicks: 0,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
      toast.success('Campanha duplicada como rascunho.');
    } catch {
      toast.error('Erro ao duplicar campanha.');
    }
  };

  const handleDelete = async (c: AdCampaign) => {
    if (!window.confirm(`Excluir permanentemente a campanha "${c.name}"?`)) return;
    try {
      await deleteDoc(doc(db, 'adCampaigns', c.id));
      await AdminService.logAction({
        action: 'DELETE_AD_CAMPAIGN',
        targetCollection: 'adCampaigns',
        targetId: c.id,
        summary: `Campanha "${c.name}" removida`,
        adminUid: user?.uid,
        adminEmail: user?.email || undefined,
      });
      toast.success('Campanha removida.');
    } catch {
      toast.error('Erro ao excluir campanha.');
    }
  };

  const handleExportCsv = () => {
    downloadCsv(
      `thoth_marketing_campanhas_${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'ID',
        'Campanha',
        'Anunciante',
        'Posicionamento',
        'Status',
        'Prioridade',
        'Impressões',
        'Cliques',
        'CTR (%)',
        'Orçamento (R$)',
      ],
      filteredCampaigns.map((c) => [
        c.id,
        c.name,
        c.advertiser,
        PLACEMENT_META[c.placement]?.label || c.placement,
        STATUS_META[c.status]?.label || c.status,
        c.priority,
        c.impressions || 0,
        c.clicks || 0,
        calculateCtr(c.impressions, c.clicks),
        (c.budget?.totalBRL || 0).toFixed(2),
      ])
    );
    toast.success(`${filteredCampaigns.length} campanhas exportadas.`);
  };

  if (loading) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 flex items-center justify-center text-slate-400">
        <Loader2 size={24} className="animate-spin text-[#006c55]" />
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-10">
      {/* Meta Ads Style KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-500 mb-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em]">Campanhas</span>
            <Megaphone size={14} className="text-[#006c55] dark:text-emerald-400" />
          </div>
          <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {summary.activeCampaigns}
            <span className="text-xs text-slate-400 font-medium ml-1">/ {summary.totalCampaigns}</span>
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-500 mb-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em]">Impressões</span>
            <Eye size={14} />
          </div>
          <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {summary.totalImpressions.toLocaleString('pt-BR')}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-500 mb-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em]">Cliques</span>
            <MousePointerClick size={14} />
          </div>
          <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {summary.totalClicks.toLocaleString('pt-BR')}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-500 mb-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em]">CTR Médio</span>
            <TrendingUp size={14} className="text-[#006c55] dark:text-emerald-400" />
          </div>
          <p className="text-2xl font-bold tabular-nums text-[#006c55] dark:text-emerald-400">
            {summary.averageCtr.toFixed(2)}%
          </p>
        </div>

        <div className="col-span-2 lg:col-span-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-slate-500 mb-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em]">Orçamento</span>
            <DollarSign size={14} />
          </div>
          <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            R$ {summary.totalBudgetBRL.toFixed(0)}
          </p>
        </div>
      </div>

      {/* Action & Filter Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-col lg:flex-row gap-2.5 items-stretch lg:items-center justify-between">
        <div className="relative flex-1 min-w-0">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar campanha, anunciante ou título..."
            className="w-full h-9 pl-9 pr-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={placementFilter}
            onChange={(e) => setPlacementFilter(e.target.value as any)}
            className="h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            <option value="all">Todos os Posicionamentos</option>
            {Object.entries(PLACEMENT_META).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            <option value="all">Todos os Status</option>
            {Object.entries(STATUS_META).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleExportCsv}
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#006c55] text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
          >
            <Download size={13} /> CSV
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="h-9 px-4 rounded-lg bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <Plus size={14} /> Nova Campanha
          </button>
        </div>
      </div>

      {/* Campaigns List */}
      {filteredCampaigns.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center space-y-3">
          <Megaphone size={28} className="mx-auto text-slate-300 dark:text-slate-600" />
          <div>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Nenhuma campanha cadastrada ainda
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Crie banners para a Home, cards patrocinados no Feed ou anúncios nas Gráficas com segmentação e métricas de CTR.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="h-9 px-4 rounded-lg bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus size={14} /> Criar Primeira Campanha
          </button>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
                  <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
                    Campanha / Criativo
                  </th>
                  <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
                    Posicionamento
                  </th>
                  <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500 hidden md:table-cell">
                    Segmentação
                  </th>
                  <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
                    Performance
                  </th>
                  <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
                    Status
                  </th>
                  <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500 text-right">
                    Ações
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredCampaigns.map((c) => {
                  const ctr = calculateCtr(c.impressions, c.clicks);
                  const stMeta = STATUS_META[c.status] || STATUS_META.draft;
                  return (
                    <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 max-w-[280px]">
                        <div className="flex items-center gap-3">
                          {c.imageUrl ? (
                            <img
                              src={c.imageUrl}
                              alt=""
                              className="w-11 h-11 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                            />
                          ) : (
                            <div
                              className="w-11 h-11 rounded-lg flex items-center justify-center text-white shrink-0"
                              style={{ backgroundColor: c.accentColor || '#006c55' }}
                            >
                              <Megaphone size={16} />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {c.name}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {c.advertiser} · {c.headline}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10.5px] font-semibold text-slate-700 dark:text-slate-300">
                          {PLACEMENT_META[c.placement]?.short || c.placement}
                        </span>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          Prioridade {c.priority}/10
                        </div>
                      </td>
                      <td className="px-4 py-3 hidden md:table-cell text-[11px] text-slate-500 dark:text-slate-400 max-w-[180px]">
                        <div className="truncate">
                          Papel: {(c.targeting?.roles || ['all']).join(', ')}
                        </div>
                        <div className="truncate">
                          Univ: {c.targeting?.universities?.length ? c.targeting.universities.join(', ') : 'Todas'}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                          {(c.impressions || 0).toLocaleString('pt-BR')} imp · {(c.clicks || 0).toLocaleString('pt-BR')} cliques
                        </div>
                        <div className="text-[10.5px] font-semibold text-[#006c55] dark:text-emerald-400 tabular-nums">
                          CTR {ctr.toFixed(2)}% · R$ {(c.budget?.totalBRL || 0).toFixed(2)}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-md border text-[10.5px] font-semibold ${stMeta.badge}`}>
                          {stMeta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleTogglePlayPause(c)}
                            className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#006c55] hover:text-[#006c55] inline-flex items-center justify-center"
                            title={c.status === 'active' ? 'Pausar' : 'Ativar'}
                          >
                            {c.status === 'active' ? <Pause size={13} /> : <Play size={13} />}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(c)}
                            className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#006c55] hover:text-[#006c55] inline-flex items-center justify-center"
                            title="Editar campanha"
                          >
                            <Edit2 size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicate(c)}
                            className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#006c55] hover:text-[#006c55] inline-flex items-center justify-center"
                            title="Duplicar campanha"
                          >
                            <Copy size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(c)}
                            className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:border-rose-400 hover:text-rose-600 inline-flex items-center justify-center"
                            title="Excluir campanha"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Meta Ads Studio Modal (Create / Edit + Live Banner Preview) */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-[130] bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden my-auto"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#006c55] dark:text-emerald-400">
                  Thoth Ads Studio
                </span>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {editingId ? 'Editar Campanha & Banner' : 'Criar Nova Campanha & Banner'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500"
              >
                <X size={16} />
              </button>
            </div>

            <div className="px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto no-scrollbar bg-slate-50/70 dark:bg-slate-950/40">
              {(
                [
                  { id: 'campaign', label: '1. Campanha & Local', icon: MapPin },
                  { id: 'creative', label: '2. Criativo & Mídia', icon: ImageIcon },
                  { id: 'style', label: '3. Estilo (PC / Celular)', icon: Sliders },
                  { id: 'audience', label: '4. Público & Agenda', icon: Target },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setModalTab(t.id)}
                  className={`h-8 px-3 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-all ${
                    modalTab === t.id
                      ? 'bg-[#006c55] text-white shadow-sm'
                      : 'bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <t.icon size={12} />
                  <span>{t.label}</span>
                </button>
              ))}
            </div>

            <form onSubmit={handleSaveCampaign} className="grid grid-cols-1 lg:grid-cols-12 max-h-[75vh] overflow-y-auto">
              {/* Left: Configuration Form (7 cols) */}
              <div className="lg:col-span-7 p-5 space-y-4 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800">
                {/* ABA 1: CAMPANHA & LOCAL */}
                {modalTab === 'campaign' && (
                <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                      Nome interno da campanha *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="Ex: Campanha Volta às Aulas 2026"
                      className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                      Anunciante / Marca
                    </label>
                    <input
                      type="text"
                      value={form.advertiser}
                      onChange={(e) => setForm({ ...form, advertiser: e.target.value })}
                      placeholder="Ex: Livraria Campus"
                      className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                      Posicionamento (Placement)
                    </label>
                    <select
                      value={form.placement}
                      onChange={(e) => {
                        const nextPlacement = e.target.value as AdPlacement;
                        const allowed = AD_PLACEMENTS_CONFIG[nextPlacement].allowedFormats;
                        const nextFormat = allowed.includes(form.format)
                          ? form.format
                          : getDefaultFormatForPlacement(nextPlacement);
                        setForm({ ...form, placement: nextPlacement, format: nextFormat });
                      }}
                      className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      {Object.entries(PLACEMENT_META).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                      Formato Compatível
                    </label>
                    <select
                      value={form.format}
                      onChange={(e) => setForm({ ...form, format: e.target.value as AdFormat })}
                      className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      {(AD_PLACEMENTS_CONFIG[form.placement]?.allowedFormats || []).map((fmtId) => (
                        <option key={fmtId} value={fmtId}>
                          {AD_FORMATS_CONFIG[fmtId].label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                      Status
                    </label>
                    <select
                      value={form.status}
                      onChange={(e) => setForm({ ...form, status: e.target.value as AdStatus })}
                      className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      {Object.entries(STATUS_META).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                      Prioridade (1-10)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={form.priority}
                      onChange={(e) => setForm({ ...form, priority: Number(e.target.value) })}
                      className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                {/* Descrição exata de onde o anúncio será exibido no front-end */}
                <div className="flex items-start gap-2 px-3 py-2 rounded-xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20 text-[11px] text-emerald-900 dark:text-emerald-200">
                  <MapPin size={13} className="shrink-0 mt-0.5 text-[#006c55] dark:text-emerald-400" />
                  <div>
                    <strong>Local exato no app:</strong>{' '}
                    {AD_PLACEMENTS_CONFIG[form.placement]?.description}
                  </div>
                </div>

                {AD_FORMATS_CONFIG[form.format]?.supportsVideo && (
                  <div>
                    <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                      URL do Vídeo MP4/WebM (opcional — inicia sem áudio e pausa fora da tela)
                    </label>
                    <input
                      type="url"
                      value={form.videoUrl}
                      onChange={(e) => setForm({ ...form, videoUrl: e.target.value })}
                      placeholder="https://.../criativo.mp4"
                      className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                )}

                </div>
                )}

                {/* ABA 2: CRIATIVO & MÍDIA */}
                {modalTab === 'creative' && (
                <div className="space-y-3">
                  <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400 flex items-center gap-1.5">
                    <ImageIcon size={12} /> Criativo &amp; Mídia do Anúncio
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                        Título principal (Headline) *
                      </label>
                      <input
                        type="text"
                        required
                        value={form.headline}
                        onChange={(e) => setForm({ ...form, headline: e.target.value })}
                        placeholder="Ex: 20% OFF na encadernação do seu TCC"
                        className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                        Selo / Badge
                      </label>
                      <input
                        type="text"
                        value={form.badgeText}
                        onChange={(e) => setForm({ ...form, badgeText: e.target.value })}
                        placeholder="Patrocinado"
                        className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                      Descrição curta
                    </label>
                    <textarea
                      rows={2}
                      value={form.description}
                      onChange={(e) => setForm({ ...form, description: e.target.value })}
                      placeholder="Texto objetivo destacando o benefício para o estudante..."
                      className="w-full p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                        Botão CTA
                      </label>
                      <input
                        type="text"
                        value={form.ctaLabel}
                        onChange={(e) => setForm({ ...form, ctaLabel: e.target.value })}
                        className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                        Link de destino (URL externa ou rota /...)
                      </label>
                      <input
                        type="text"
                        value={form.destinationUrl}
                        onChange={(e) => setForm({ ...form, destinationUrl: e.target.value })}
                        placeholder="https://... ou /eventos"
                        className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2 space-y-1.5">
                      <label className="text-[10.5px] font-semibold text-slate-500 block">
                        Imagem / Banner (Upload do dispositivo ou URL)
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="url"
                          value={form.imageUrl}
                          onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                          placeholder="https://... ou envie do seu dispositivo"
                          className="flex-1 h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                        />
                        <label className="h-9 px-3 rounded-lg bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors">
                          {uploadingImage ? (
                            <Loader2 size={13} className="animate-spin" />
                          ) : (
                            <Upload size={13} />
                          )}
                          <span>{uploadingImage ? 'Enviando...' : 'Upload'}</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            onChange={handleImageUpload}
                            disabled={uploadingImage}
                            className="hidden"
                          />
                        </label>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1.5">
                        <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={form.imageOnly}
                            onChange={(e) => setForm({ ...form, imageOnly: e.target.checked })}
                            className="rounded accent-[#006c55]"
                          />
                          Só imagem (sem card de texto)
                        </label>
                        <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={form.fullBleed}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                fullBleed: e.target.checked,
                                imageOnly: e.target.checked ? true : form.imageOnly,
                              })
                            }
                            className="rounded accent-[#006c55]"
                          />
                          De canto a canto (sem bordas laterais)
                        </label>
                        <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={form.dismissible}
                            onChange={(e) => setForm({ ...form, dismissible: e.target.checked })}
                            className="rounded accent-[#006c55]"
                          />
                          Permitir cliente fechar (X)
                        </label>
                        <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={form.showBadge}
                            onChange={(e) => setForm({ ...form, showBadge: e.target.checked })}
                            className="rounded accent-[#006c55]"
                          />
                          Mostrar selo "Patrocinado"
                        </label>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1.5">
                        <div>
                          <span className="text-[10px] font-semibold text-slate-500 block mb-0.5">Altura:</span>
                          <select
                            value={form.imageHeight}
                            onChange={(e) =>
                              setForm({ ...form, imageHeight: e.target.value as any })
                            }
                            className="w-full h-7 px-2 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                          >
                            <option value="compact">Compacta</option>
                            <option value="medium">Média</option>
                            <option value="tall">Alta</option>
                            <option value="auto">Original</option>
                          </select>
                        </div>
                        <div>
                          <span className="text-[10px] font-semibold text-slate-500 block mb-0.5">Bordas:</span>
                          <select
                            value={form.borderRadius}
                            onChange={(e) =>
                              setForm({ ...form, borderRadius: e.target.value as any })
                            }
                            className="w-full h-7 px-2 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                          >
                            <option value="none">Retas (0px)</option>
                            <option value="md">Suaves (12px)</option>
                            <option value="xl">Arredondadas</option>
                          </select>
                        </div>
                        <div>
                          <span className="text-[10px] font-semibold text-slate-500 block mb-0.5">Margem Vert.:</span>
                          <select
                            value={form.marginY}
                            onChange={(e) =>
                              setForm({ ...form, marginY: e.target.value as any })
                            }
                            className="w-full h-7 px-2 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                          >
                            <option value="none">Sem margem</option>
                            <option value="sm">Pequena</option>
                            <option value="md">Média</option>
                          </select>
                        </div>
                        <div>
                          <span className="text-[10px] font-semibold text-slate-500 block mb-0.5">
                            {form.format === 'box_takeover' ? 'Contagem (s):' : 'Ordem:'}
                          </span>
                          {form.format === 'box_takeover' ? (
                            <input
                              type="number"
                              min={1}
                              max={30}
                              value={form.countdownSeconds}
                              onChange={(e) =>
                                setForm({ ...form, countdownSeconds: Number(e.target.value) })
                              }
                              className="w-full h-7 px-2 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
                            />
                          ) : (
                            <input
                              type="number"
                              min={1}
                              max={999}
                              value={form.displayOrder}
                              onChange={(e) =>
                                setForm({ ...form, displayOrder: Number(e.target.value) })
                              }
                              className="w-full h-7 px-2 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
                            />
                          )}
                        </div>
                      </div>
                    </div>
                    <div>
                      <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                        Cor de Destaque
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={form.accentColor}
                          onChange={(e) => setForm({ ...form, accentColor: e.target.value })}
                          className="h-9 w-10 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer"
                        />
                        <input
                          type="text"
                          value={form.accentColor}
                          onChange={(e) => setForm({ ...form, accentColor: e.target.value })}
                          className="flex-1 h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>
                </div>
                )}

                {/* ABA 3: ESTILO INDEPENDENTE PARA PC E CELULAR */}
                {modalTab === 'style' && (() => {
                  const key = styleDevice === 'mobile' ? 'mobileStyle' : 'desktopStyle';
                  const cur = form[key];
                  const updateDeviceStyle = (patch: Partial<Required<DeviceAdStyle>>) =>
                    setForm((prev) => ({
                      ...prev,
                      [key]: { ...prev[key], ...patch },
                      ...(styleDevice === 'desktop' ? patch : {}),
                    }));

                  return (
                    <div className="space-y-4">
                      {/* Seletor PC vs Celular (sincronizado com a Prévia ao Vivo) */}
                      <div className="flex items-center justify-between gap-2 flex-wrap p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                        <div>
                          <span className="text-xs font-bold text-slate-800 dark:text-white block">
                            Personalização por Dispositivo
                          </span>
                          <span className="text-[10.5px] text-slate-500">
                            Configure margens, largura máxima e bordas separadamente para PC e Celular
                          </span>
                        </div>
                        <div className="inline-flex rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              setStyleDevice('desktop');
                              setPreviewDevice('desktop');
                            }}
                            className={`px-3 py-1.5 rounded-md text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                              styleDevice === 'desktop'
                                ? 'bg-[#006c55] text-white'
                                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                            }`}
                          >
                            <Monitor size={12} /> PC (Desktop)
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setStyleDevice('mobile');
                              setPreviewDevice('mobile');
                            }}
                            className={`px-3 py-1.5 rounded-md text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                              styleDevice === 'mobile'
                                ? 'bg-[#006c55] text-white'
                                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                            }`}
                          >
                            <Smartphone size={12} /> Celular (Mobile)
                          </button>
                        </div>
                      </div>

                      {/* Opções específicas do dispositivo selecionado */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <label className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={cur.imageOnly}
                            onChange={(e) => updateDeviceStyle({ imageOnly: e.target.checked })}
                            className="rounded accent-[#006c55]"
                          />
                          Só imagem (sem card de texto)
                        </label>
                        <label className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={cur.fullBleed}
                            onChange={(e) => updateDeviceStyle({ fullBleed: e.target.checked })}
                            className="rounded accent-[#006c55]"
                          />
                          Largura máxima (sem margens laterais)
                        </label>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                            Bordas ({styleDevice === 'mobile' ? 'Celular' : 'PC'})
                          </label>
                          <select
                            value={cur.borderRadius}
                            onChange={(e) =>
                              updateDeviceStyle({ borderRadius: e.target.value as any })
                            }
                            className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
                          >
                            <option value="none">Retas (sem arredondamento)</option>
                            <option value="md">Suaves (12px)</option>
                            <option value="xl">Arredondadas (20px)</option>
                          </select>
                        </div>
                        <div>
                          <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                            Margem Vertical ({styleDevice === 'mobile' ? 'Celular' : 'PC'})
                          </label>
                          <select
                            value={cur.marginY}
                            onChange={(e) => updateDeviceStyle({ marginY: e.target.value as any })}
                            className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
                          >
                            <option value="none">Sem margem (0px)</option>
                            <option value="sm">Pequena (8px)</option>
                            <option value="md">Média (16px)</option>
                          </select>
                        </div>
                        <div>
                          <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                            Altura Imagem ({styleDevice === 'mobile' ? 'Celular' : 'PC'})
                          </label>
                          <select
                            value={cur.imageHeight}
                            onChange={(e) =>
                              updateDeviceStyle({ imageHeight: e.target.value as any })
                            }
                            className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
                          >
                            <option value="compact">Compacta</option>
                            <option value="medium">Média</option>
                            <option value="tall">Alta</option>
                            <option value="auto">Proporção original</option>
                          </select>
                        </div>
                      </div>

                      {/* Comportamento geral do anúncio */}
                      <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={form.dismissible}
                            onChange={(e) => setForm({ ...form, dismissible: e.target.checked })}
                            className="rounded accent-[#006c55]"
                          />
                          Permitir cliente fechar (X)
                        </label>
                        <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={form.showBadge}
                            onChange={(e) => setForm({ ...form, showBadge: e.target.checked })}
                            className="rounded accent-[#006c55]"
                          />
                          Mostrar selo "Patrocinado"
                        </label>
                        <div>
                          <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                            {form.format === 'box_takeover'
                              ? 'Contagem regressiva até liberar X (segundos)'
                              : 'Ordem de exibição (menor primeiro)'}
                          </label>
                          {form.format === 'box_takeover' ? (
                            <input
                              type="number"
                              min={1}
                              max={30}
                              value={form.countdownSeconds}
                              onChange={(e) =>
                                setForm({ ...form, countdownSeconds: Number(e.target.value) })
                              }
                              className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
                            />
                          ) : (
                            <input
                              type="number"
                              min={1}
                              max={999}
                              value={form.displayOrder}
                              onChange={(e) =>
                                setForm({ ...form, displayOrder: Number(e.target.value) })
                              }
                              className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* ABA 4: PÚBLICO & AGENDA */}
                {modalTab === 'audience' && (
                <div className="space-y-3">
                  <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400 flex items-center gap-1.5">
                    <Target size={12} /> Segmentação de Público &amp; Orçamento
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                        Público-alvo
                      </label>
                      <select
                        value={form.targetRole}
                        onChange={(e) => setForm({ ...form, targetRole: e.target.value as any })}
                        className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
                      >
                        <option value="all">Todos os usuários</option>
                        <option value="Estudante">Apenas Estudantes</option>
                        <option value="Professor">Apenas Professores</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                        Universidades (vírgula)
                      </label>
                      <input
                        type="text"
                        value={form.universitiesText}
                        onChange={(e) => setForm({ ...form, universitiesText: e.target.value })}
                        placeholder="Vazio = todas"
                        className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                        Cursos (vírgula)
                      </label>
                      <input
                        type="text"
                        value={form.coursesText}
                        onChange={(e) => setForm({ ...form, coursesText: e.target.value })}
                        placeholder="Vazio = todos"
                        className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                        Início
                      </label>
                      <input
                        type="date"
                        value={form.startDate}
                        onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                        className="w-full h-9 px-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                        Término
                      </label>
                      <input
                        type="date"
                        value={form.endDate}
                        onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                        className="w-full h-9 px-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                        Orçamento (R$)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={form.totalBRL}
                        onChange={(e) => setForm({ ...form, totalBRL: Number(e.target.value) })}
                        className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                        Teto Impressões
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={form.maxImpressions}
                        onChange={(e) => setForm({ ...form, maxImpressions: e.target.value })}
                        placeholder="Ilimitado"
                        className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                </div>
                )}
              </div>

              {/* Right: Live Preview (5 cols) */}
              <div className="lg:col-span-5 p-5 bg-slate-50 dark:bg-slate-950 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500 flex items-center gap-1.5">
                      <Eye size={12} className="text-[#006c55]" /> Prévia ao Vivo
                    </span>
                    <div className="flex items-center gap-1.5">
                      <div className="inline-flex rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-0.5">
                        {(['mobile', 'tablet', 'desktop'] as const).map((dev) => (
                          <button
                            key={dev}
                            type="button"
                            onClick={() => setPreviewDevice(dev)}
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold transition-colors ${
                              previewDevice === dev
                                ? 'bg-[#006c55] text-white'
                                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                            }`}
                          >
                            {dev === 'mobile' ? 'Celular' : dev === 'tablet' ? 'Tablet' : 'Desktop'}
                          </button>
                        ))}
                      </div>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                        {AD_FORMATS_CONFIG[form.format]?.label || PLACEMENT_META[form.placement].short}
                      </span>
                    </div>
                  </div>

                  {/* Preview Container responsivo por dispositivo e formato */}
                  <div
                    className={`mx-auto transition-all duration-200 ${
                      previewDevice === 'mobile'
                        ? 'max-w-[300px]'
                        : previewDevice === 'tablet'
                        ? 'max-w-[420px]'
                        : 'w-full'
                    }`}
                  >
                    {form.format === 'box_takeover' || form.placement.startsWith('box_overlay_') ? (
                      <div className="relative h-64 w-full rounded-[22px] overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900">
                        <div className="p-4 opacity-35 text-xs text-slate-500">
                          Conteúdo interno da caixa ({PLACEMENT_META[form.placement].short}) coberto pelo anúncio...
                        </div>
                        <BoxOverlayAd
                          placement={form.placement}
                          previewMode
                          previewCampaign={{
                            id: `preview_${form.countdownSeconds}`,
                            name: form.name || 'Prévia Overlay',
                            advertiser: form.advertiser || 'Thoth Parceiros',
                            badgeText: form.badgeText || 'Patrocinado',
                            headline: form.headline || 'Anúncio sobreposto na caixa',
                            description: form.description || 'Cobre a caixa com contagem regressiva até liberar o X.',
                            ctaLabel: form.ctaLabel || 'Saiba mais',
                            destinationUrl: form.destinationUrl || '/home',
                            imageUrl: form.imageUrl || undefined,
                            imageOnly: form.imageOnly,
                            showBadge: form.showBadge,
                            countdownSeconds: form.countdownSeconds,
                            accentColor: form.accentColor || '#006c55',
                            placement: form.placement,
                            format: 'box_takeover',
                            status: form.status,
                            priority: form.priority,
                            targeting: { roles: ['all'], universities: [], courses: [] },
                            schedule: {},
                            budget: { totalBRL: 0 },
                            impressions: 0,
                            clicks: 0,
                            createdAt: Date.now(),
                          }}
                        />
                      </div>
                    ) : form.format === 'native_feed' ||
                    form.format === 'video_card' ||
                    form.placement === 'feed_sponsored' ? (
                      <FeedNativeAdCard
                        previewMode
                        campaign={{
                          id: 'preview',
                          name: form.name || 'Prévia',
                          advertiser: form.advertiser || 'Thoth Parceiros',
                          badgeText: form.badgeText || 'Patrocinado',
                          headline: form.headline || 'Título do seu anúncio aparecerá aqui',
                          description:
                            form.description ||
                            'Descrição curta do anúncio nativo integrado ao feed dos estudantes.',
                          ctaLabel: form.ctaLabel || 'Saiba mais',
                          destinationUrl: form.destinationUrl || '/home',
                          imageUrl: form.imageUrl || undefined,
                          videoUrl: form.videoUrl || undefined,
                          accentColor: form.accentColor || '#006c55',
                          placement: form.placement,
                          format: form.format,
                          status: form.status,
                          priority: form.priority,
                          targeting: { roles: ['all'], universities: [], courses: [] },
                          schedule: {},
                          budget: { totalBRL: 0 },
                          impressions: 0,
                          clicks: 0,
                          createdAt: Date.now(),
                        }}
                      />
                    ) : form.format === 'sidebar_card' || form.placement === 'sidebar_card' ? (
                      <div className="max-w-[250px] mx-auto rounded-2xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                        {form.imageUrl && (
                          <div className="h-28 w-full overflow-hidden bg-slate-200 dark:bg-slate-800">
                            <img src={form.imageUrl} alt="Preview" className="w-full h-full object-cover" />
                          </div>
                        )}
                        <div className="p-3.5 space-y-2">
                          <span
                            className="inline-block px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider text-white"
                            style={{ backgroundColor: form.accentColor || '#006c55' }}
                          >
                            {form.badgeText || 'Patrocinado'}
                          </span>
                          <h4 className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                            {form.headline || 'Destaque lateral compacto'}
                          </h4>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                            {form.description || 'Texto curto otimizado para coluna lateral.'}
                          </p>
                          <div
                            className="w-full h-8 rounded-xl text-white text-[11px] font-semibold flex items-center justify-center gap-1.5"
                            style={{ backgroundColor: form.accentColor || '#006c55' }}
                          >
                            {form.ctaLabel || 'Saiba mais'}
                            <ExternalLink size={11} />
                          </div>
                        </div>
                      </div>
                    ) : form.format === 'compact_banner' || form.placement === 'global_bar' ? (
                      <div className="rounded-xl px-3.5 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between gap-3">
                        <div className="min-w-0 flex items-center gap-2">
                          <span
                            className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider text-white shrink-0"
                            style={{ backgroundColor: form.accentColor || '#006c55' }}
                          >
                            {form.badgeText || 'Aviso'}
                          </span>
                          <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {form.headline || 'Faixa compacta no topo da tela'}
                          </span>
                        </div>
                        <span
                          className="px-2.5 py-1 rounded-lg text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
                          style={{ backgroundColor: form.accentColor || '#006c55' }}
                        >
                          {form.ctaLabel || 'Ver'}
                          <ExternalLink size={10} />
                        </span>
                      </div>
                    ) : (
                      /* Hero / Service / Institutional / Event / Research Banner */
                      <div className="rounded-2xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row items-stretch">
                        {form.imageUrl && (
                          <div className="sm:w-36 h-28 sm:h-auto shrink-0 overflow-hidden bg-slate-200 dark:bg-slate-800">
                            <img src={form.imageUrl} alt="Preview" className="w-full h-full object-cover" />
                          </div>
                        )}
                        <div className="flex-1 p-4 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className="px-2 py-0.5 rounded-full text-[9.5px] font-bold uppercase tracking-wider text-white"
                              style={{ backgroundColor: form.accentColor || '#006c55' }}
                            >
                              {form.badgeText || 'Patrocinado'}
                            </span>
                            <span className="text-[10.5px] font-medium text-slate-400 truncate">
                              {form.advertiser || 'Anunciante'}
                            </span>
                          </div>
                          <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                            {form.headline || 'Título do seu anúncio aparecerá aqui'}
                          </h4>
                          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">
                            {form.description || 'Descrição curta do banner ou oferta para os estudantes.'}
                          </p>
                          <div className="pt-1">
                            <span
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-white text-xs font-semibold"
                              style={{ backgroundColor: form.accentColor || '#006c55' }}
                            >
                              {form.ctaLabel || 'Saiba mais'}
                              <ExternalLink size={12} />
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 text-[11px] text-slate-500 dark:text-slate-400 space-y-1">
                    <div className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                      <Calendar size={12} /> Entrega Configurada
                    </div>
                    <p>
                      Público: <strong>{form.targetRole === 'all' ? 'Todos' : form.targetRole}</strong>
                    </p>
                    <p>
                      Período:{' '}
                      <strong>
                        {form.startDate || 'Imediato'} até {form.endDate || 'Sem término'}
                      </strong>
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="h-9 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="h-9 px-4 rounded-lg bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    {saving && <Loader2 size={13} className="animate-spin" />}
                    <span>{editingId ? 'Salvar Campanha' : 'Publicar Campanha'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default MarketingAdmin;
