import React, { useState } from 'react';
import {
  Plus,
  Edit2,
  Trash2,
  Copy,
  Upload,
  Loader2,
  Zap,
  Clock,
  Eye,
  EyeOff,
  Save,
  X,
  Sparkles,
  Printer,
  ShoppingBag,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  PrinterService,
  PrinterStation,
  ServiceItem,
  ServiceCategory,
  createDefaultServices,
} from '../../../modules/print/printer.service';

interface ShopCatalogManagerProps {
  station: PrinterStation;
}

const CATEGORIES: { id: ServiceCategory; label: string }[] = [
  { id: 'impressao', label: 'Impressão' },
  { id: 'encadernacao', label: 'Encadernação' },
  { id: 'papelaria', label: 'Papelaria & Cartões' },
  { id: 'grande_formato', label: 'Pôsteres & Banners' },
  { id: 'fotografia', label: 'Fotografia' },
  { id: 'personalizados', label: 'Personalizados' },
];

const EMPTY_FORM: Partial<ServiceItem> = {
  name: '',
  description: '',
  basePrice: 0.25,
  pricePerPage: 0.25,
  colorPrice: 1.0,
  type: 'document',
  category: 'impressao',
  imageUrl: '',
  popular: false,
  specifications: [],
  minPages: 1,
  maxPages: 500,
  minCopies: 1,
  turnaroundTime: 1,
  isActive: true,
  supportsColor: true,
  supportsDuplex: true,
  supportsFileUpload: true,
  unitLabel: 'por página',
};

const ShopCatalogManager: React.FC<ShopCatalogManagerProps> = ({ station }) => {
  const services: ServiceItem[] = Array.isArray(station.services) ? station.services : [];

  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<ServiceItem>>({
    ...EMPTY_FORM,
    basePrice: station.prices?.pb ?? 0.25,
    pricePerPage: station.prices?.pb ?? 0.25,
    colorPrice: station.prices?.color ?? 1.0,
  });
  const [specInput, setSpecInput] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [saving, setSaving] = useState(false);

  const persistServices = async (nextList: ServiceItem[], successMsg: string) => {
    setSaving(true);
    try {
      await PrinterService.updateStation(station.id, { services: nextList });
      toast.success(successMsg);
    } catch (err) {
      console.error('Erro ao salvar catálogo:', err);
      toast.error('Não foi possível salvar no Firestore.');
    } finally {
      setSaving(false);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      basePrice: station.prices?.pb ?? 0.25,
      pricePerPage: station.prices?.pb ?? 0.25,
      colorPrice: station.prices?.color ?? 1.0,
    });
    setSpecInput('');
  };

  const handleLoadDefaults = async () => {
    const starter = createDefaultServices(station.prices);
    await persistServices(starter, 'Catálogo modelo carregado na sua vitrine!');
  };

  const handleUploadImage = async (file: File | null) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Imagem muito grande. Máximo 10MB.');
      return;
    }
    setUploadingImage(true);
    try {
      const url = await PrinterService.uploadStationAsset(station.stationId, 'services', file);
      setForm((prev) => ({ ...prev, imageUrl: url }));
      toast.success('Imagem do produto enviada!');
    } catch {
      toast.error('Erro no upload. Você pode colar uma URL direta da imagem.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleAddSpec = () => {
    const val = specInput.trim();
    if (!val) return;
    const current = form.specifications || [];
    if (!current.includes(val)) {
      setForm((prev) => ({ ...prev, specifications: [...current, val] }));
    }
    setSpecInput('');
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name?.trim()) {
      toast.error('Informe o nome do produto ou serviço.');
      return;
    }

    const item: ServiceItem = {
      id: editingId || `svc_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      name: form.name.trim(),
      description: (form.description || '').trim(),
      basePrice: Math.max(0, Number(form.basePrice) || 0),
      pricePerPage: Math.max(0, Number(form.pricePerPage) || 0),
      colorPrice: Math.max(0, Number(form.colorPrice) || 0),
      type: (form.type as ServiceItem['type']) || 'document',
      category: (form.category as ServiceCategory) || 'impressao',
      imageUrl: (form.imageUrl || '').trim() || undefined,
      popular: Boolean(form.popular),
      specifications: form.specifications || [],
      minPages: Math.max(1, Number(form.minPages) || 1),
      maxPages: Math.max(1, Number(form.maxPages) || 500),
      minCopies: Math.max(1, Number(form.minCopies) || 1),
      turnaroundTime: Math.max(1, Number(form.turnaroundTime) || 1),
      isActive: form.isActive !== false,
      supportsColor: form.supportsColor !== false,
      supportsDuplex: form.supportsDuplex !== false,
      supportsFileUpload: form.supportsFileUpload !== false,
      unitLabel: (form.unitLabel || '').trim() || 'por página',
    };

    const nextList = editingId
      ? services.map((s) => (s.id === editingId ? item : s))
      : [item, ...services];

    await persistServices(
      nextList,
      editingId ? 'Serviço atualizado na vitrine!' : 'Novo serviço publicado na vitrine!'
    );
    resetForm();
  };

  const handleStartEdit = (svc: ServiceItem) => {
    setEditingId(svc.id);
    setForm({ ...svc });
  };

  const handleDuplicate = async (svc: ServiceItem) => {
    const clone: ServiceItem = {
      ...svc,
      id: `svc_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      name: `${svc.name} (Cópia)`,
    };
    await persistServices([clone, ...services], 'Serviço duplicado!');
  };

  const handleToggleActive = async (svc: ServiceItem) => {
    const nextList = services.map((s) =>
      s.id === svc.id ? { ...s, isActive: s.isActive === false } : s
    );
    await persistServices(nextList, svc.isActive === false ? 'Serviço ativado na vitrine.' : 'Serviço pausado.');
  };

  const handleTogglePopular = async (svc: ServiceItem) => {
    const nextList = services.map((s) =>
      s.id === svc.id ? { ...s, popular: !s.popular } : s
    );
    await persistServices(nextList, !svc.popular ? 'Marcado como Popular!' : 'Destaque removido.');
  };

  const handleDelete = async (id: string) => {
    const nextList = services.filter((s) => s.id !== id);
    await persistServices(nextList, 'Serviço removido do catálogo.');
    if (editingId === id) resetForm();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start pb-8">
      {/* FORMULÁRIO CRIAR / EDITAR SERVIÇO (5 cols) */}
      <form onSubmit={handleSaveService} className="lg:col-span-5 liquid-glass rounded-[24px] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-[16px] font-semibold text-slate-900 dark:text-white leading-none">
              {editingId ? 'Editar Produto / Serviço' : 'Novo Produto / Serviço'}
            </h3>
            <span className="text-[9.5px] uppercase tracking-[0.2em] font-medium text-[#006c55] dark:text-emerald-400 mt-1 block">
              aparece imediatamente na vitrine pública
            </span>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="w-7 h-7 rounded-full bg-slate-100 dark:bg-white/10 text-slate-500 flex items-center justify-center"
              title="Cancelar edição"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="space-y-3">
          <div className="space-y-1">
            <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Nome do Serviço *</label>
            <input
              type="text"
              required
              placeholder="Ex: Impressão Apostila A4, Encadernação TCC..."
              value={form.name || ''}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full h-10 px-3 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-xs font-semibold text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Categoria</label>
              <select
                value={form.category || 'impressao'}
                onChange={(e) => setForm({ ...form, category: e.target.value as ServiceCategory })}
                className="w-full h-10 px-2.5 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-xs font-semibold text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Unidade / Rótulo</label>
              <input
                type="text"
                placeholder="Ex: por página, por unidade"
                value={form.unitLabel || ''}
                onChange={(e) => setForm({ ...form, unitLabel: e.target.value })}
                className="w-full h-10 px-3 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-xs font-medium text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Descrição</label>
            <textarea
              rows={2}
              placeholder="Descreva papel, qualidade, formato e indicação de uso..."
              value={form.description || ''}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full p-2.5 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-xs text-slate-900 dark:text-white outline-none focus:border-[#006c55] resize-none"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="space-y-1">
              <label className="text-[9.5px] font-semibold uppercase text-slate-500">Preço Base</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.basePrice ?? 0}
                onChange={(e) => setForm({ ...form, basePrice: parseFloat(e.target.value) || 0 })}
                className="w-full h-9 px-2.5 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-xs font-bold text-slate-900 dark:text-white outline-none tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[9.5px] font-semibold uppercase text-slate-500">P&B / pg</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.pricePerPage ?? 0}
                onChange={(e) => setForm({ ...form, pricePerPage: parseFloat(e.target.value) || 0 })}
                className="w-full h-9 px-2.5 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-xs font-bold text-slate-900 dark:text-white outline-none tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[9.5px] font-semibold uppercase text-slate-500">Color / pg</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.colorPrice ?? 0}
                onChange={(e) => setForm({ ...form, colorPrice: parseFloat(e.target.value) || 0 })}
                className="w-full h-9 px-2.5 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-xs font-bold text-[#006c55] dark:text-emerald-400 outline-none tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-[9.5px] font-semibold uppercase text-slate-500">Qtd Mínima</label>
              <input
                type="number"
                min="1"
                value={form.minCopies ?? 1}
                onChange={(e) => setForm({ ...form, minCopies: parseInt(e.target.value) || 1 })}
                className="w-full h-9 px-2.5 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-xs font-bold text-slate-900 dark:text-white outline-none tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[9.5px] font-semibold uppercase text-slate-500">Prazo (horas)</label>
              <input
                type="number"
                min="1"
                value={form.turnaroundTime ?? 1}
                onChange={(e) => setForm({ ...form, turnaroundTime: parseInt(e.target.value) || 1 })}
                className="w-full h-9 px-2.5 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-xs font-bold text-slate-900 dark:text-white outline-none tabular-nums"
              />
            </div>
          </div>

          {/* Imagem do produto */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Imagem do Produto</label>
              <label className="text-[10.5px] font-semibold text-[#006c55] dark:text-emerald-400 hover:underline cursor-pointer flex items-center gap-1">
                {uploadingImage ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
                Subir foto
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleUploadImage(e.target.files?.[0] || null)}
                />
              </label>
            </div>
            <input
              type="text"
              placeholder="https://... (opcional)"
              value={form.imageUrl || ''}
              onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
              className="w-full h-9 px-3 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-[11px] text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
            />
          </div>

          {/* Especificações / Tags */}
          <div className="space-y-1.5">
            <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 block">
              Especificações (chips no card)
            </label>
            <div className="flex flex-wrap gap-1">
              {(form.specifications || []).map((spec) => (
                <span
                  key={spec}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/10 text-[10px] font-semibold text-slate-700 dark:text-slate-200"
                >
                  {spec}
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        specifications: (prev.specifications || []).filter((x) => x !== spec),
                      }))
                    }
                  >
                    <X size={10} />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-1.5">
              <input
                type="text"
                placeholder="Ex: Papel Couchê 300g"
                value={specInput}
                onChange={(e) => setSpecInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddSpec();
                  }
                }}
                className="flex-1 h-8 px-2.5 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-[11px] text-slate-900 dark:text-white outline-none"
              />
              <button
                type="button"
                onClick={handleAddSpec}
                className="h-8 px-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-semibold"
              >
                <Plus size={13} />
              </button>
            </div>
          </div>

          {/* Flags */}
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setForm({ ...form, popular: !form.popular })}
              className={`flex-1 h-9 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-all ${
                form.popular
                  ? 'bg-amber-400/20 border-amber-400 text-amber-700 dark:text-amber-300'
                  : 'bg-white/75 dark:bg-slate-900/60 border-slate-200/80 dark:border-white/10 text-slate-500'
              }`}
            >
              <Zap size={13} /> Destaque Popular
            </button>
            <button
              type="button"
              onClick={() => setForm({ ...form, isActive: form.isActive === false })}
              className={`flex-1 h-9 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-all ${
                form.isActive !== false
                  ? 'bg-[#006c55]/12 border-[#006c55] text-[#006c55] dark:text-emerald-300'
                  : 'bg-slate-100 dark:bg-white/10 border-slate-200/80 dark:border-white/10 text-slate-500'
              }`}
            >
              {form.isActive !== false ? <Eye size={13} /> : <EyeOff size={13} />}
              {form.isActive !== false ? 'Visível' : 'Oculto'}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full h-11 rounded-xl bg-[#006c55] hover:bg-[#005a46] disabled:opacity-50 text-white text-xs font-semibold shadow-lg shadow-[#006c55]/20 flex items-center justify-center gap-2 transition-all active:scale-95"
        >
          {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
          {editingId ? 'Salvar Alterações' : 'Publicar na Vitrine'}
        </button>
      </form>

      {/* LISTAGEM DO CATÁLOGO (7 cols) */}
      <div className="lg:col-span-7 liquid-glass rounded-[24px] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/60 dark:border-white/10">
          <div>
            <h3 className="text-[16px] font-semibold text-slate-900 dark:text-white leading-none">
              Produtos na Vitrine ({services.length})
            </h3>
            <span className="text-[9.5px] uppercase tracking-[0.2em] font-medium text-[#006c55] dark:text-emerald-400 mt-1 block">
              gerencie preços, fotos e visibilidade
            </span>
          </div>

          <button
            type="button"
            onClick={handleLoadDefaults}
            disabled={saving}
            className="h-8 px-3 rounded-xl bg-white/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-[#006c55] text-[11px] font-semibold flex items-center gap-1.5 transition-all"
          >
            <Sparkles size={13} className="text-[#006c55]" />
            Carregar Catálogo Modelo
          </button>
        </div>

        {services.length === 0 ? (
          <div className="py-12 text-center space-y-3">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#006c55]/10 text-[#006c55] dark:text-emerald-400 flex items-center justify-center">
              <ShoppingBag size={26} />
            </div>
            <div className="space-y-1">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                Nenhum produto customizado ainda
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                Enquanto estiver vazio, a vitrine pública exibe um catálogo padrão baseado nos seus preços P&B/Color. Carregue o catálogo modelo para editar ou crie seus serviços ao lado.
              </p>
            </div>
            <button
              type="button"
              onClick={handleLoadDefaults}
              className="h-9 px-4 rounded-xl bg-[#006c55] text-white text-xs font-semibold"
            >
              Criar Catálogo Inicial (4 serviços)
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {services.map((svc) => (
              <div
                key={svc.id}
                className={`thoth-card-surface rounded-2xl bg-white dark:bg-slate-900 border overflow-hidden flex flex-col ${
                  svc.isActive === false
                    ? 'opacity-60 border-slate-200/60 dark:border-white/5'
                    : 'border-slate-200/85 dark:border-white/10'
                }`}
              >
                <div className="relative h-28 bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  {svc.imageUrl ? (
                    <img src={svc.imageUrl} alt={svc.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[#006c55]/40">
                      <Printer size={30} />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />
                  <div className="absolute top-2 left-2 flex gap-1">
                    {svc.popular && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[9px] font-bold uppercase">
                        Popular
                      </span>
                    )}
                    <span
                      className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                        svc.isActive !== false ? 'bg-emerald-500 text-white' : 'bg-slate-600 text-white'
                      }`}
                    >
                      {svc.isActive !== false ? 'Ativo' : 'Pausado'}
                    </span>
                  </div>
                  <div className="absolute bottom-2 left-2.5 right-2.5 flex items-end justify-between text-white">
                    <span className="text-xs font-bold truncate">{svc.name}</span>
                    <span className="text-[11px] font-bold bg-[#006c55] px-1.5 py-0.5 rounded tabular-nums">
                      R$ {(svc.basePrice || svc.pricePerPage || 0).toFixed(2)}
                    </span>
                  </div>
                </div>

                <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
                  <div className="space-y-1">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                      {svc.description || 'Sem descrição'}
                    </p>
                    <div className="flex items-center gap-2 text-[10px] font-medium text-slate-500">
                      <span className="flex items-center gap-0.5"><Clock size={10} /> {svc.turnaroundTime || 1}h</span>
                      <span>·</span>
                      <span>P&B R$ {(svc.pricePerPage || 0).toFixed(2)}</span>
                      <span>·</span>
                      <span>Color R$ {(svc.colorPrice || 0).toFixed(2)}</span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 dark:border-white/10 flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleStartEdit(svc)}
                        className="p-1.5 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 hover:bg-[#006c55] hover:text-white transition-colors"
                        title="Editar"
                      >
                        <Edit2 size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicate(svc)}
                        className="p-1.5 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/20 transition-colors"
                        title="Duplicar"
                      >
                        <Copy size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTogglePopular(svc)}
                        className={`p-1.5 rounded-lg transition-colors ${
                          svc.popular
                            ? 'bg-amber-400/20 text-amber-600 dark:text-amber-300'
                            : 'bg-slate-100 dark:bg-white/10 text-slate-400 hover:text-amber-500'
                        }`}
                        title="Alternar Destaque"
                      >
                        <Zap size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleActive(svc)}
                        className="p-1.5 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 hover:text-[#006c55] transition-colors"
                        title={svc.isActive !== false ? 'Pausar serviço' : 'Ativar serviço'}
                      >
                        {svc.isActive !== false ? <Eye size={13} /> : <EyeOff size={13} />}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(svc.id)}
                      className="p-1.5 rounded-lg bg-rose-500/10 text-rose-500 hover:bg-rose-500 hover:text-white transition-colors"
                      title="Excluir"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default ShopCatalogManager;
