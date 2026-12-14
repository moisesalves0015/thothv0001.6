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
  AlertTriangle,
  Layers,
  Clock,
  History,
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
import { invalidateActiveAdCampaignsCache } from '../../modules/admin/ad-campaigns.cache';
import { downloadCsv } from '../../modules/admin/admin.utils';
import {
  AdCampaign,
  AdPlacement,
  AdFormat,
  AdObjective,
  AdStatus,
  AdSurfaceId,
  AdDeliveryFrequency,
  DeviceAdStyle,
  AD_PLACEMENTS_CONFIG,
  AD_FORMATS_CONFIG,
  AD_SURFACES,
  AD_FREQUENCY_META,
  calculateCtr,
  computeMarketingSummary,
  describeDeliveryAlgorithm,
  getCampaignQualityWarnings,
  getDefaultFormatForPlacement,
  resolveAdFormat,
  resolvePlacementFromSurface,
  resolveSurfaceFromPlacement,
  validateCampaignPayload,
} from '../../modules/admin/marketing.utils';
import FeedNativeAdCard from '../../components/shared/FeedNativeAdCard';
import BoxOverlayAd from '../../components/shared/BoxOverlayAd';
import ThothModalShell from '../../components/shared/ThothModalShell';
import ChangeHistoryPanel from '../../components/shared/ChangeHistoryPanel';
import {
  ChangeHistoryEntry,
  appendChangeHistory,
  computeFieldDiffs,
  createChangeHistoryEntry,
} from '../../modules/audit/change-history.utils';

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
  showHeadline: boolean;
  showDescription: boolean;
  showImage: boolean;
  showCta: boolean;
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
  deliveryFrequency: AdDeliveryFrequency;
  cooldownMinutes: number;
  everyNLoads: number;
  maxViewsPerDay: number;
  targetRoles: Array<'all' | 'Estudante' | 'Professor' | 'Admin'>;
  universitiesText: string;
  coursesText: string;
  specificUsersText: string;
  excludedUsersText: string;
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
  showHeadline: true,
  showDescription: true,
  showImage: true,
  showCta: true,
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
  deliveryFrequency: 'always',
  cooldownMinutes: 15,
  everyNLoads: 2,
  maxViewsPerDay: 3,
  targetRoles: ['all'],
  universitiesText: '',
  coursesText: '',
  specificUsersText: '',
  excludedUsersText: '',
  startDate: '',
  endDate: '',
  totalBRL: 0,
  maxImpressions: '',
};

const MarketingAdmin: React.FC = () => {
  const { user, userProfile } = useAuth();
  const [campaigns, setCampaigns] = useState<AdCampaign[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [placementFilter, setPlacementFilter] = useState<'all' | AdPlacement>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | AdStatus>('all');

  // Create / Edit Studio Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingCampaign, setEditingCampaign] = useState<AdCampaign | null>(null);
  const [form, setForm] = useState<CampaignFormState>(EMPTY_FORM);
  const [initialFormSnapshot, setInitialFormSnapshot] = useState<string>('');
  const [modalTab, setModalTab] = useState<'campaign' | 'creative' | 'style' | 'audience' | 'history'>('campaign');
  const [styleDevice, setStyleDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [previewDevice, setPreviewDevice] = useState<'mobile' | 'tablet' | 'desktop'>('desktop');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [saving, setSaving] = useState(false);

  const isModalDirty = useMemo(
    () => isModalOpen && initialFormSnapshot !== '' && JSON.stringify(form) !== initialFormSnapshot,
    [isModalOpen, form, initialFormSnapshot]
  );

  const currentSurfaceInfo = useMemo(
    () => resolveSurfaceFromPlacement(form.placement),
    [form.placement]
  );

  const qualityWarnings = useMemo(
    () =>
      getCampaignQualityWarnings({
        headline: form.headline,
        description: form.description,
        imageUrl: form.imageUrl,
        videoUrl: form.videoUrl,
        ctaLabel: form.ctaLabel,
        destinationUrl: form.destinationUrl,
        showHeadline: form.showHeadline,
        showDescription: form.showDescription,
        showImage: form.showImage,
        showCta: form.showCta,
        imageOnly: form.desktopStyle.imageOnly,
      }),
    [form]
  );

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
    setEditingCampaign(null);
    setForm(EMPTY_FORM);
    setInitialFormSnapshot(JSON.stringify(EMPTY_FORM));
    setModalTab('campaign');
    setIsModalOpen(true);
  };

  const openEditModal = (c: AdCampaign) => {
    setEditingId(c.id);
    setEditingCampaign(c);
    const loadedForm: CampaignFormState = {
      name: c.name || '',
      advertiser: c.advertiser || '',
      badgeText: c.badgeText || 'Patrocinado',
      headline: c.headline || '',
      description: c.description || '',
      ctaLabel: c.ctaLabel || 'Saiba mais',
      destinationUrl: c.destinationUrl || '',
      imageUrl: c.imageUrl || '',
      imageOnly: Boolean(c.imageOnly),
      showHeadline: c.showHeadline !== false,
      showDescription: c.showDescription !== false,
      showImage: c.showImage !== false,
      showCta: c.showCta !== false,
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
      deliveryFrequency: c.deliveryFrequency || 'always',
      cooldownMinutes: typeof c.cooldownMinutes === 'number' ? c.cooldownMinutes : 15,
      everyNLoads: typeof c.everyNLoads === 'number' ? c.everyNLoads : 2,
      maxViewsPerDay: typeof c.maxViewsPerDay === 'number' ? c.maxViewsPerDay : 3,
      targetRoles: c.targeting?.roles?.length ? (c.targeting.roles as any) : ['all'],
      universitiesText: (c.targeting?.universities || []).join(', '),
      coursesText: (c.targeting?.courses || []).join(', '),
      specificUsersText: (c.targeting?.specificUsers || []).join(', '),
      excludedUsersText: (c.targeting?.excludedUsers || []).join(', '),
      startDate: c.schedule?.startAt ? new Date(c.schedule.startAt).toISOString().slice(0, 10) : '',
      endDate: c.schedule?.endAt ? new Date(c.schedule.endAt).toISOString().slice(0, 10) : '',
      totalBRL: c.budget?.totalBRL || 0,
      maxImpressions: c.budget?.maxImpressions ? String(c.budget.maxImpressions) : '',
    };
    setForm(loadedForm);
    setInitialFormSnapshot(JSON.stringify(loadedForm));
    setModalTab('campaign');
    setIsModalOpen(true);
  };

  const handleSaveCampaign = async (
    e?: React.FormEvent,
    statusOverride?: AdStatus
  ) => {
    if (e) e.preventDefault();
    const effectiveStatus = statusOverride || form.status;
    const startAt = form.startDate ? new Date(`${form.startDate}T00:00:00`).getTime() : null;
    const endAt = form.endDate ? new Date(`${form.endDate}T23:59:59`).getTime() : null;
    const resolvedFormat = AD_PLACEMENTS_CONFIG[form.placement]?.allowedFormats.includes(form.format)
      ? form.format
      : getDefaultFormatForPlacement(form.placement);

    const validationErrors = validateCampaignPayload({
      name: form.name,
      headline: form.headline,
      description: form.description,
      destinationUrl: form.destinationUrl,
      ctaLabel: form.ctaLabel,
      placement: form.placement,
      format: resolvedFormat,
      status: effectiveStatus,
      showHeadline: form.showHeadline,
      showDescription: form.showDescription,
      showImage: form.showImage,
      showCta: form.showCta,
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
        ctaLabel: form.ctaLabel.trim() || 'Saiba mais',
        destinationUrl: form.destinationUrl.trim(),
        imageUrl: form.imageUrl.trim() || '',
        imageOnly: Boolean(form.desktopStyle.imageOnly),
        showHeadline: Boolean(form.showHeadline),
        showDescription: Boolean(form.showDescription),
        showImage: Boolean(form.showImage),
        showCta: Boolean(form.showCta),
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
        status: effectiveStatus,
        priority: Math.min(10, Math.max(1, Number(form.priority) || 5)),
        displayOrder: Math.max(1, Number(form.displayOrder) || 1),
        deliveryFrequency: form.deliveryFrequency,
        cooldownMinutes: Math.max(1, Number(form.cooldownMinutes) || 15),
        everyNLoads: Math.max(1, Number(form.everyNLoads) || 2),
        maxViewsPerDay: Math.max(1, Number(form.maxViewsPerDay) || 3),
        targeting: {
          roles: form.targetRoles.length > 0 ? form.targetRoles : ['all'],
          universities: form.universitiesText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          courses: form.coursesText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          specificUsers: form.specificUsersText
            .split(',')
            .map((s) => s.trim().replace(/^@/, ''))
            .filter(Boolean),
          excludedUsers: form.excludedUsersText
            .split(',')
            .map((s) => s.trim().replace(/^@/, ''))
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
        const beforeObj = {
          name: editingCampaign?.name || '',
          advertiser: editingCampaign?.advertiser || '',
          placement: editingCampaign?.placement || '',
          format: editingCampaign?.format || '',
          status: editingCampaign?.status || '',
          headline: editingCampaign?.headline || '',
          description: editingCampaign?.description || '',
          ctaLabel: editingCampaign?.ctaLabel || '',
          destinationUrl: editingCampaign?.destinationUrl || '',
          imageUrl: editingCampaign?.imageUrl || '',
          priority: editingCampaign?.priority ?? 5,
          countdownSeconds: editingCampaign?.countdownSeconds ?? 5,
          showHeadline: editingCampaign?.showHeadline !== false,
          showDescription: editingCampaign?.showDescription !== false,
          showImage: editingCampaign?.showImage !== false,
          showCta: editingCampaign?.showCta !== false,
          showBadge: editingCampaign?.showBadge !== false,
        };
        const afterObj = {
          name: payload.name,
          advertiser: payload.advertiser,
          placement: payload.placement,
          format: payload.format,
          status: payload.status,
          headline: payload.headline,
          description: payload.description,
          ctaLabel: payload.ctaLabel,
          destinationUrl: payload.destinationUrl,
          imageUrl: payload.imageUrl,
          priority: payload.priority,
          countdownSeconds: payload.countdownSeconds,
          showHeadline: payload.showHeadline,
          showDescription: payload.showDescription,
          showImage: payload.showImage,
          showCta: payload.showCta,
          showBadge: payload.showBadge,
        };
        const diffs = computeFieldDiffs(beforeObj, afterObj, {
          name: 'Nome',
          advertiser: 'Anunciante',
          placement: 'Local (Placement)',
          format: 'Formato',
          status: 'Status',
          headline: 'Título',
          description: 'Descrição',
          ctaLabel: 'Botão CTA',
          destinationUrl: 'Link de destino',
          imageUrl: 'Imagem',
          priority: 'Prioridade',
          countdownSeconds: 'Contagem Overlay (s)',
          showHeadline: 'Exibir Título',
          showDescription: 'Exibir Descrição',
          showImage: 'Exibir Imagem',
          showCta: 'Exibir Botão CTA',
          showBadge: 'Exibir Selo',
        });
        const historyEntry = createChangeHistoryEntry({
          authUser: user,
          userProfile,
          action: 'Editou campanha',
          summary:
            diffs.length > 0
              ? `Atualizou ${diffs.length} campo(s) na campanha "${payload.name}".`
              : `Salvou alterações na campanha "${payload.name}".`,
          changes: diffs,
        });
        await updateDoc(doc(db, 'adCampaigns', editingId), {
          ...payload,
          changeHistory: appendChangeHistory((editingCampaign as any)?.changeHistory, historyEntry),
        });
        await AdminService.logAction({
          action: 'UPDATE_AD_CAMPAIGN',
          targetCollection: 'adCampaigns',
          targetId: editingId,
          summary: `Campanha "${payload.name}" atualizada (${payload.placement} · ${effectiveStatus})`,
          adminUid: user?.uid,
          adminEmail: user?.email || undefined,
        });
        toast.success(
          effectiveStatus === 'draft'
            ? 'Rascunho atualizado com sucesso!'
            : 'Campanha atualizada com sucesso!'
        );
      } else {
        const historyEntry = createChangeHistoryEntry({
          authUser: user,
          userProfile,
          action: effectiveStatus === 'draft' ? 'Criou rascunho de campanha' : 'Criou campanha',
          summary: `Campanha "${payload.name}" criada em ${PLACEMENT_META[payload.placement]?.short || payload.placement} (${effectiveStatus}).`,
        });
        const ref = await addDoc(collection(db, 'adCampaigns'), {
          ...payload,
          impressions: 0,
          clicks: 0,
          changeHistory: [historyEntry],
          createdAt: Date.now(),
          createdBy: user?.email || user?.uid || 'admin',
        });
        await AdminService.logAction({
          action: 'CREATE_AD_CAMPAIGN',
          targetCollection: 'adCampaigns',
          targetId: ref.id,
          summary: `Campanha "${payload.name}" criada (${payload.placement} · ${effectiveStatus})`,
          adminUid: user?.uid,
          adminEmail: user?.email || undefined,
        });
        toast.success(
          effectiveStatus === 'draft'
            ? 'Campanha salva como rascunho!'
            : 'Campanha publicada no gerenciador de anúncios!'
        );
      }

      invalidateActiveAdCampaignsCache();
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
      const historyEntry = createChangeHistoryEntry({
        authUser: user,
        userProfile,
        action: nextStatus === 'active' ? 'Ativou campanha' : 'Pausou campanha',
        summary: `Status alterado de "${c.status}" para "${nextStatus}".`,
        changes: [
          { field: 'status', label: 'Status', before: c.status, after: nextStatus },
        ],
      });
      await updateDoc(doc(db, 'adCampaigns', c.id), {
        status: nextStatus,
        changeHistory: appendChangeHistory((c as any).changeHistory, historyEntry),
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
      invalidateActiveAdCampaignsCache();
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
      invalidateActiveAdCampaignsCache();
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

      {/* Thoth Ads Studio Modal (Casca Unificada + Prévia ao Vivo) */}
      <ThothModalShell
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingId ? 'Editar Campanha & Banner' : 'Criar Nova Campanha & Banner'}
        subtitle="Configure onde o anúncio aparece, o modo de apresentação, elementos visíveis e estilo por dispositivo."
        icon={<Megaphone size={18} />}
        headerBadge={
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#006c55]/10 text-[#006c55] dark:text-emerald-400">
            Ads Studio
          </span>
        }
        isDirty={isModalDirty}
        maxWidthClass="max-w-5xl"
        zIndexClass="z-[130]"
        activeTab={modalTab}
        onTabChange={(id) => setModalTab(id as any)}
        tabs={[
          { id: 'campaign', label: '1. Campanha & Local', shortLabel: 'Local', icon: <MapPin size={13} /> },
          {
            id: 'creative',
            label: '2. Criativo & Mídia',
            shortLabel: 'Criativo',
            icon: <ImageIcon size={13} />,
            hasWarning: qualityWarnings.length > 0,
          },
          { id: 'style', label: '3. Estilo (PC / Celular)', shortLabel: 'Estilo', icon: <Sliders size={13} /> },
          { id: 'audience', label: '4. Público & Agenda', shortLabel: 'Agenda', icon: <Target size={13} /> },
          ...(editingId
            ? [
                {
                  id: 'history',
                  label: '5. Histórico',
                  shortLabel: 'Histórico',
                  icon: <History size={13} />,
                  badgeCount: Array.isArray((editingCampaign as any)?.changeHistory)
                    ? (editingCampaign as any).changeHistory.length || undefined
                    : undefined,
                },
              ]
            : []),
        ]}
        footer={
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {qualityWarnings.length > 0 ? (
                <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300 font-medium">
                  <AlertTriangle size={13} className="shrink-0" />
                  {qualityWarnings[0]}
                </span>
              ) : (
                <span>
                  Local: <strong className="text-slate-700 dark:text-slate-200">{PLACEMENT_META[form.placement]?.short}</strong>
                  {' · '}
                  {currentSurfaceInfo.isOverlay ? 'Apresentação em Overlay' : 'Apresentação Padrão'}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveCampaign(undefined, 'draft')}
                className="h-9 px-3.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors disabled:opacity-50"
              >
                Salvar Rascunho
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  handleSaveCampaign(
                    undefined,
                    form.status === 'draft' ? 'active' : form.status
                  )
                }
                className="h-9 px-4 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors disabled:opacity-50"
              >
                {saving && <Loader2 size={13} className="animate-spin" />}
                <span>
                  {editingId
                    ? 'Salvar Alterações'
                    : form.status === 'scheduled'
                    ? 'Agendar Campanha'
                    : 'Publicar Campanha'}
                </span>
              </button>
            </div>
          </div>
        }
      >
        <form
          onSubmit={(e) => handleSaveCampaign(e)}
          className="grid grid-cols-1 lg:grid-cols-12"
        >
          {/* Left: Configuration Form (7 cols) */}
          <div className="lg:col-span-7 p-4 sm:p-5 space-y-4 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800">
            {/* ABA 1: CAMPANHA & LOCAL */}
            {modalTab === 'campaign' && (() => {
              const surfDef = AD_SURFACES[currentSurfaceInfo.surfaceId];
              const canStandard = Boolean(surfDef?.standardPlacement);
              const canOverlay = Boolean(surfDef?.overlayPlacement);

              const applySurfaceSelection = (nextSurfaceId: AdSurfaceId, nextIsOverlay: boolean) => {
                const nextPlacement = resolvePlacementFromSurface(nextSurfaceId, nextIsOverlay);
                const allowed = AD_PLACEMENTS_CONFIG[nextPlacement].allowedFormats;
                const nextFormat = allowed.includes(form.format)
                  ? form.format
                  : getDefaultFormatForPlacement(nextPlacement);
                setForm((prev) => ({
                  ...prev,
                  placement: nextPlacement,
                  format: nextFormat,
                }));
              };

              return (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                        Nome interno da campanha <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={form.name}
                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                        placeholder="Ex: Campanha Volta às Aulas 2026"
                        className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:border-[#006c55] outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                        Anunciante / Marca <span className="text-[10px] font-normal text-slate-400">(opcional)</span>
                      </label>
                      <input
                        type="text"
                        value={form.advertiser}
                        onChange={(e) => setForm({ ...form, advertiser: e.target.value })}
                        placeholder="Ex: Livraria Campus"
                        className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:border-[#006c55] outline-none"
                      />
                    </div>
                  </div>

                  {/* Separação explícita: ONDE aparece (Área) vs COMO aparece (Padrão vs Overlay) */}
                  <div className="p-3.5 rounded-2xl bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200/90 dark:border-slate-800 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                          1. Onde aparece (Área / Superfície)
                        </label>
                        <select
                          value={currentSurfaceInfo.surfaceId}
                          onChange={(e) => {
                            const nextSurf = e.target.value as AdSurfaceId;
                            applySurfaceSelection(nextSurf, currentSurfaceInfo.isOverlay);
                          }}
                          className="w-full h-9 px-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100"
                        >
                          {(['Home', 'Páginas', 'Global'] as const).map((group) => (
                            <optgroup key={group} label={group}>
                              {Object.values(AD_SURFACES)
                                .filter((s) => s.group === group)
                                .map((s) => (
                                  <option key={s.id} value={s.id}>
                                    {s.label}
                                  </option>
                                ))}
                            </optgroup>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                          2. Como é apresentado
                        </label>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            disabled={!canStandard}
                            onClick={() => applySurfaceSelection(currentSurfaceInfo.surfaceId, false)}
                            className={`h-9 px-2.5 rounded-xl text-[11px] font-semibold border transition-all flex items-center justify-center gap-1 ${
                              !currentSurfaceInfo.isOverlay && canStandard
                                ? 'bg-[#006c55] text-white border-[#006c55] shadow-sm'
                                : canStandard
                                ? 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[#006c55]/50'
                                : 'bg-slate-100 dark:bg-slate-900/40 text-slate-400 border-slate-200/60 dark:border-slate-800 cursor-not-allowed'
                            }`}
                          >
                            <Layers size={12} />
                            Padrão
                          </button>
                          <button
                            type="button"
                            disabled={!canOverlay}
                            onClick={() => applySurfaceSelection(currentSurfaceInfo.surfaceId, true)}
                            className={`h-9 px-2.5 rounded-xl text-[11px] font-semibold border transition-all flex items-center justify-center gap-1 ${
                              currentSurfaceInfo.isOverlay && canOverlay
                                ? 'bg-[#006c55] text-white border-[#006c55] shadow-sm'
                                : canOverlay
                                ? 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[#006c55]/50'
                                : 'bg-slate-100 dark:bg-slate-900/40 text-slate-400 border-slate-200/60 dark:border-slate-800 cursor-not-allowed'
                            }`}
                          >
                            <Clock size={12} />
                            Overlay
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-start gap-2 px-3 py-2 rounded-xl bg-emerald-50/80 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20 text-[11px] text-emerald-900 dark:text-emerald-200">
                      <MapPin size={13} className="shrink-0 mt-0.5 text-[#006c55] dark:text-emerald-400" />
                      <div>
                        <strong>Local exato no app:</strong>{' '}
                        {AD_PLACEMENTS_CONFIG[form.placement]?.description}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                        Formato Compatível
                      </label>
                      <select
                        value={form.format}
                        onChange={(e) => setForm({ ...form, format: e.target.value as AdFormat })}
                        className="w-full h-9 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
                      >
                        {(AD_PLACEMENTS_CONFIG[form.placement]?.allowedFormats || []).map((fmtId) => (
                          <option key={fmtId} value={fmtId}>
                            {AD_FORMATS_CONFIG[fmtId].label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                        Status
                      </label>
                      <select
                        value={form.status}
                        onChange={(e) => setForm({ ...form, status: e.target.value as AdStatus })}
                        className="w-full h-9 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
                      >
                        {Object.entries(STATUS_META).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                        Prioridade (1-10)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={form.priority}
                        onChange={(e) => setForm({ ...form, priority: Number(e.target.value) })}
                        className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  {AD_FORMATS_CONFIG[form.format]?.supportsVideo && (
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                        URL do Vídeo MP4/WebM (opcional — inicia sem áudio e pausa fora da tela)
                      </label>
                      <input
                        type="url"
                        value={form.videoUrl}
                        onChange={(e) => setForm({ ...form, videoUrl: e.target.value })}
                        placeholder="https://.../criativo.mp4"
                        className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  )}
                </div>
              );
            })()}

            {/* ABA 2: CRIATIVO & MÍDIA (todos os elementos opcionais e alternáveis sem apagar dados) */}
            {modalTab === 'creative' && (
              <div className="space-y-4">
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/90 dark:border-slate-800 space-y-2">
                  <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 block">
                    Elementos visíveis no anúncio (desative sem apagar o texto)
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        { key: 'showImage', label: 'Imagem' },
                        { key: 'showHeadline', label: 'Título' },
                        { key: 'showDescription', label: 'Descrição' },
                        { key: 'showCta', label: 'Botão CTA' },
                        { key: 'showBadge', label: 'Selo' },
                      ] as const
                    ).map((item) => {
                      const active = form[item.key];
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => setForm((prev) => ({ ...prev, [item.key]: !prev[item.key] }))}
                          aria-pressed={active}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold border transition-all ${
                            active
                              ? 'bg-[#006c55]/10 text-[#006c55] dark:text-emerald-300 border-[#006c55]/40'
                              : 'bg-white dark:bg-slate-900 text-slate-400 border-slate-200 dark:border-slate-800 line-through'
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {form.showHeadline && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                        Título principal (opcional)
                      </label>
                      <input
                        type="text"
                        value={form.headline}
                        onChange={(e) => setForm({ ...form, headline: e.target.value })}
                        placeholder="Ex: 20% OFF na encadernação do seu TCC"
                        className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    {form.showBadge && (
                      <div>
                        <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                          Texto do Selo
                        </label>
                        <input
                          type="text"
                          value={form.badgeText}
                          onChange={(e) => setForm({ ...form, badgeText: e.target.value })}
                          placeholder="Patrocinado"
                          className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                    )}
                  </div>
                )}

                {!form.showHeadline && form.showBadge && (
                  <div>
                    <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                      Texto do Selo
                    </label>
                    <input
                      type="text"
                      value={form.badgeText}
                      onChange={(e) => setForm({ ...form, badgeText: e.target.value })}
                      placeholder="Patrocinado"
                      className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                )}

                {form.showDescription && (
                  <div>
                    <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                      Descrição curta (opcional)
                    </label>
                    <textarea
                      rows={2}
                      value={form.description}
                      onChange={(e) => setForm({ ...form, description: e.target.value })}
                      placeholder="Texto objetivo destacando o benefício para o estudante..."
                      className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {form.showCta && (
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                        Botão CTA (opcional)
                      </label>
                      <input
                        type="text"
                        value={form.ctaLabel}
                        onChange={(e) => setForm({ ...form, ctaLabel: e.target.value })}
                        placeholder="Saiba mais"
                        className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  )}
                  <div className={form.showCta ? 'sm:col-span-2' : 'sm:col-span-3'}>
                    <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                      Link de destino (URL externa ou rota /..., opcional)
                    </label>
                    <input
                      type="text"
                      value={form.destinationUrl}
                      onChange={(e) => setForm({ ...form, destinationUrl: e.target.value })}
                      placeholder="https://... ou /eventos"
                      className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                {form.showImage && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2 space-y-1.5">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block">
                        Imagem / Banner (Upload do dispositivo ou URL, opcional)
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="url"
                          value={form.imageUrl}
                          onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                          placeholder="https://... ou envie do seu dispositivo"
                          className="flex-1 h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                        />
                        <label className="h-9 px-3 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors">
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
                      {form.imageUrl && (
                        <button
                          type="button"
                          onClick={() => setForm({ ...form, imageUrl: '' })}
                          className="text-[10.5px] font-semibold text-rose-600 hover:underline"
                        >
                          Remover imagem atual
                        </button>
                      )}
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                        Cor de Destaque
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={form.accentColor}
                          onChange={(e) => setForm({ ...form, accentColor: e.target.value })}
                          className="h-9 w-10 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer"
                        />
                        <input
                          type="text"
                          value={form.accentColor}
                          onChange={(e) => setForm({ ...form, accentColor: e.target.value })}
                          className="flex-1 h-9 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {!form.showImage && (
                  <div className="max-w-xs">
                    <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                      Cor de Destaque
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={form.accentColor}
                        onChange={(e) => setForm({ ...form, accentColor: e.target.value })}
                        className="h-9 w-10 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer"
                      />
                      <input
                        type="text"
                        value={form.accentColor}
                        onChange={(e) => setForm({ ...form, accentColor: e.target.value })}
                        className="flex-1 h-9 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                )}

                {qualityWarnings.length > 0 && (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700/40 space-y-1">
                    <p className="text-[11px] font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                      <AlertTriangle size={13} /> Avisos de revisão (não bloqueiam salvamento)
                    </p>
                    <ul className="text-[11px] text-amber-700 dark:text-amber-200 list-disc pl-4 space-y-0.5">
                      {qualityWarnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}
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
                  <div className="flex items-center justify-between gap-2 flex-wrap p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <div>
                      <span className="text-xs font-bold text-slate-800 dark:text-white block">
                        Personalização por Dispositivo
                      </span>
                      <span className="text-[10.5px] text-slate-500">
                        Configure margens, largura máxima e bordas separadamente para PC e Celular
                      </span>
                    </div>
                    <div className="inline-flex rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setStyleDevice('desktop');
                          setPreviewDevice('desktop');
                        }}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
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
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                          styleDevice === 'mobile'
                            ? 'bg-[#006c55] text-white'
                            : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                      >
                        <Smartphone size={12} /> Celular (Mobile)
                      </button>
                    </div>
                  </div>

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
                        className="w-full h-9 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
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
                        className="w-full h-9 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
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
                        className="w-full h-9 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
                      >
                        <option value="compact">Compacta</option>
                        <option value="medium">Média</option>
                        <option value="tall">Alta</option>
                        <option value="auto">Proporção original</option>
                      </select>
                    </div>
                  </div>

                  {/* Comportamento na tela (separado do período de publicação) */}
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
                        {currentSurfaceInfo.isOverlay
                          ? 'Tempo de exposição na tela até liberar X (segundos)'
                          : 'Ordem de exibição (menor aparece primeiro)'}
                      </label>
                      {currentSurfaceInfo.isOverlay ? (
                        <input
                          type="number"
                          min={1}
                          max={30}
                          value={form.countdownSeconds}
                          onChange={(e) =>
                            setForm({ ...form, countdownSeconds: Number(e.target.value) })
                          }
                          className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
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
                          className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
                        />
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* ABA 4: ALGORITMO DE ENTREGA, FREQUÊNCIA, PÚBLICO & AGENDA */}
            {modalTab === 'audience' && (
              <div className="space-y-4">
                {/* 1. Algoritmo de Frequência / Recorrência */}
                <div className="p-3.5 rounded-2xl bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200/90 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                      <Clock size={12} className="text-[#006c55]" /> Algoritmo de Frequência &amp; Recorrência
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#006c55]/10 text-[#006c55] dark:text-emerald-300">
                      {AD_FREQUENCY_META[form.deliveryFrequency].short}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(Object.keys(AD_FREQUENCY_META) as AdDeliveryFrequency[]).map((modeKey) => {
                      const meta = AD_FREQUENCY_META[modeKey];
                      const active = form.deliveryFrequency === modeKey;
                      return (
                        <button
                          key={modeKey}
                          type="button"
                          onClick={() => setForm({ ...form, deliveryFrequency: modeKey })}
                          className={`text-left p-2.5 rounded-xl border transition-all ${
                            active
                              ? 'bg-[#006c55]/10 border-[#006c55] text-slate-900 dark:text-white shadow-xs'
                              : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-[#006c55]/40'
                          }`}
                        >
                          <div className="text-[11px] font-bold flex items-center justify-between gap-1">
                            <span>{meta.label}</span>
                            {active && <span className="w-2 h-2 rounded-full bg-[#006c55]" />}
                          </div>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                            {meta.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {form.deliveryFrequency === 'cooldown_minutes' && (
                    <div className="flex items-center gap-3 pt-1">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Intervalo para reaparecer após fechar (minutos):
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={1440}
                        value={form.cooldownMinutes}
                        onChange={(e) => setForm({ ...form, cooldownMinutes: Number(e.target.value) })}
                        className="w-24 h-8 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                      />
                    </div>
                  )}

                  {form.deliveryFrequency === 'every_n_loads' && (
                    <div className="flex items-center gap-3 pt-1">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Exibir a cada quantos carregamentos da página:
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={form.everyNLoads}
                        onChange={(e) => setForm({ ...form, everyNLoads: Number(e.target.value) })}
                        className="w-24 h-8 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                      />
                    </div>
                  )}

                  {form.deliveryFrequency === 'max_per_day' && (
                    <div className="flex items-center gap-3 pt-1">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Máximo de exibições por dia por usuário:
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={form.maxViewsPerDay}
                        onChange={(e) => setForm({ ...form, maxViewsPerDay: Number(e.target.value) })}
                        className="w-24 h-8 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                      />
                    </div>
                  )}

                  <div className="px-3 py-2 rounded-xl bg-emerald-50/80 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20 text-[11px] text-emerald-900 dark:text-emerald-200">
                    <strong>Regra ativa do algoritmo:</strong>{' '}
                    {describeDeliveryAlgorithm(form)}
                  </div>
                </div>

                {/* 2. Segmentação de Público (Multi-Papel + Universidades + Cursos + Usuários específicos) */}
                <div className="space-y-3">
                  <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Target size={12} /> Segmentação de Público
                  </span>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block">
                      Tipos de usuário que verão este anúncio
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'all', label: 'Todos os usuários' },
                          { id: 'Estudante', label: 'Estudantes' },
                          { id: 'Professor', label: 'Professores' },
                          { id: 'Admin', label: 'Administradores' },
                        ] as const
                      ).map((r) => {
                        const selected = form.targetRoles.includes(r.id);
                        return (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => {
                              if (r.id === 'all') {
                                setForm({ ...form, targetRoles: ['all'] });
                                return;
                              }
                              const withoutAll = form.targetRoles.filter((x) => x !== 'all');
                              const next = withoutAll.includes(r.id)
                                ? withoutAll.filter((x) => x !== r.id)
                                : [...withoutAll, r.id];
                              setForm({
                                ...form,
                                targetRoles: next.length > 0 ? next : ['all'],
                              });
                            }}
                            className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold border transition-all ${
                              selected
                                ? 'bg-[#006c55] text-white border-[#006c55]'
                                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {r.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                        Universidades (separadas por vírgula)
                      </label>
                      <input
                        type="text"
                        value={form.universitiesText}
                        onChange={(e) => setForm({ ...form, universitiesText: e.target.value })}
                        placeholder="Vazio = todas as universidades"
                        className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                        Cursos (separados por vírgula)
                      </label>
                      <input
                        type="text"
                        value={form.coursesText}
                        onChange={(e) => setForm({ ...form, coursesText: e.target.value })}
                        placeholder="Vazio = todos os cursos"
                        className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                        Apenas usuários específicos (@username ou UID)
                      </label>
                      <input
                        type="text"
                        value={form.specificUsersText}
                        onChange={(e) => setForm({ ...form, specificUsersText: e.target.value })}
                        placeholder="Vazio = todos · Ex: @moises, @teste"
                        className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                        Ocultar para usuários (@username ou UID)
                      </label>
                      <input
                        type="text"
                        value={form.excludedUsersText}
                        onChange={(e) => setForm({ ...form, excludedUsersText: e.target.value })}
                        placeholder="Opcional · Ex: @conta_teste"
                        className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                </div>

                {/* 3. Período de Publicação & Limites */}
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Calendar size={12} /> Período de Publicação &amp; Limites
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                        Data de Início
                      </label>
                      <input
                        type="date"
                        value={form.startDate}
                        onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                        className="w-full h-9 px-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                        Data de Término
                      </label>
                      <input
                        type="date"
                        value={form.endDate}
                        onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                        className="w-full h-9 px-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                        Orçamento (R$)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={form.totalBRL}
                        onChange={(e) => setForm({ ...form, totalBRL: Number(e.target.value) })}
                        className="w-full h-9 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                        Teto Impressões
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={form.maxImpressions}
                        onChange={(e) => setForm({ ...form, maxImpressions: e.target.value })}
                        placeholder="Ilimitado"
                        className="w-full h-9 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ABA 5: HISTÓRICO DE ALTERAÇÕES */}
            {modalTab === 'history' && (
              <ChangeHistoryPanel
                entries={
                  Array.isArray((editingCampaign as any)?.changeHistory)
                    ? ((editingCampaign as any).changeHistory as ChangeHistoryEntry[])
                    : []
                }
                emptyMessage="Nenhuma alteração registrada para esta campanha ainda."
              />
            )}
          </div>

          {/* Right: Live Preview (5 cols) */}
          <div className="lg:col-span-5 p-4 sm:p-5 bg-slate-50 dark:bg-slate-950 flex flex-col justify-between gap-4">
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
                {(() => {
                  const devStyle = previewDevice === 'mobile' ? form.mobileStyle : form.desktopStyle;
                  const radiusCls =
                    devStyle.borderRadius === 'none'
                      ? 'rounded-none'
                      : devStyle.borderRadius === 'md'
                      ? 'rounded-xl'
                      : 'rounded-2xl';

                  if (form.format === 'box_takeover' || form.placement.startsWith('box_overlay_')) {
                    return (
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
                            headline: form.headline,
                            description: form.description,
                            ctaLabel: form.ctaLabel || 'Saiba mais',
                            destinationUrl: form.destinationUrl,
                            imageUrl: form.imageUrl || undefined,
                            imageOnly: devStyle.imageOnly,
                            showHeadline: form.showHeadline,
                            showDescription: form.showDescription,
                            showImage: form.showImage,
                            showCta: form.showCta,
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
                    );
                  }

                  if (devStyle.imageOnly && form.showImage && form.imageUrl) {
                    return (
                      <div className={`relative overflow-hidden border border-slate-200 dark:border-slate-800 shadow-sm ${radiusCls}`}>
                        <img
                          src={form.imageUrl}
                          alt={form.headline || form.name || 'Prévia'}
                          className="w-full max-h-56 object-cover"
                        />
                        {form.showBadge && (
                          <span
                            className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider text-white"
                            style={{ backgroundColor: form.accentColor || '#006c55' }}
                          >
                            {form.badgeText || 'Patrocinado'}
                          </span>
                        )}
                      </div>
                    );
                  }

                  if (
                    form.format === 'native_feed' ||
                    form.format === 'video_card' ||
                    form.placement === 'feed_sponsored'
                  ) {
                    return (
                      <FeedNativeAdCard
                        previewMode
                        campaign={{
                          id: 'preview',
                          name: form.name || 'Prévia',
                          advertiser: form.advertiser || 'Thoth Parceiros',
                          badgeText: form.badgeText || 'Patrocinado',
                          headline: form.showHeadline ? form.headline : '',
                          description: form.showDescription ? form.description : '',
                          ctaLabel: form.showCta ? form.ctaLabel || 'Saiba mais' : '',
                          destinationUrl: form.destinationUrl,
                          imageUrl: form.showImage ? form.imageUrl || undefined : undefined,
                          videoUrl: form.videoUrl || undefined,
                          showBadge: form.showBadge,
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
                    );
                  }

                  return (
                    <div className={`${radiusCls} overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row items-stretch`}>
                      {form.showImage && form.imageUrl && (
                        <div className="sm:w-36 h-28 sm:h-auto shrink-0 overflow-hidden bg-slate-200 dark:bg-slate-800">
                          <img src={form.imageUrl} alt="Preview" className="w-full h-full object-cover" />
                        </div>
                      )}
                      <div className="flex-1 p-4 space-y-2">
                        {(form.showBadge || form.advertiser) && (
                          <div className="flex items-center justify-between gap-2">
                            {form.showBadge && (
                              <span
                                className="px-2 py-0.5 rounded-full text-[9.5px] font-bold uppercase tracking-wider text-white"
                                style={{ backgroundColor: form.accentColor || '#006c55' }}
                              >
                                {form.badgeText || 'Patrocinado'}
                              </span>
                            )}
                            {form.advertiser && (
                              <span className="text-[10.5px] font-medium text-slate-400 truncate">
                                {form.advertiser}
                              </span>
                            )}
                          </div>
                        )}
                        {form.showHeadline && (
                          <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                            {form.headline || <span className="text-slate-400 italic">Sem título</span>}
                          </h4>
                        )}
                        {form.showDescription && form.description && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">
                            {form.description}
                          </p>
                        )}
                        {form.showCta && (
                          <div className="pt-1">
                            <span
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-white text-xs font-semibold"
                              style={{ backgroundColor: form.accentColor || '#006c55' }}
                            >
                              {form.ctaLabel || 'Saiba mais'}
                              <ExternalLink size={12} />
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 text-[11px] text-slate-500 dark:text-slate-400 space-y-1">
                <div className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                  <Calendar size={12} /> Resumo da Entrega
                </div>
                <p>
                  Superfície: <strong>{AD_SURFACES[currentSurfaceInfo.surfaceId]?.label}</strong>
                </p>
                <p>
                  Público:{' '}
                  <strong>
                    {form.targetRoles.includes('all') ? 'Todos os usuários' : form.targetRoles.join(', ')}
                  </strong>
                </p>
                <p>
                  Frequência:{' '}
                  <strong>{AD_FREQUENCY_META[form.deliveryFrequency].label}</strong>
                </p>
                <p>
                  Publicação:{' '}
                  <strong>
                    {form.startDate || 'Imediato'} até {form.endDate || 'Sem término'}
                  </strong>
                </p>
                {currentSurfaceInfo.isOverlay && (
                  <p>
                    Exposição na tela: <strong>{form.countdownSeconds}s até liberar X</strong>
                  </p>
                )}
              </div>
            </div>
          </div>
        </form>
      </ThothModalShell>
    </div>
  );
};

export default MarketingAdmin;
