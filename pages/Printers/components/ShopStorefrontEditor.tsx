import React, { useState, useEffect } from 'react';
import {
  Save,
  Upload,
  ExternalLink,
  Copy,
  Image as ImageIcon,
  MapPin,
  Phone,
  Mail,
  Globe,
  Instagram,
  Facebook,
  Linkedin,
  Clock,
  CreditCard,
  Truck,
  Tag,
  Sparkles,
  Plus,
  X,
  Loader2,
  CheckCircle2,
  DollarSign,
  Megaphone,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  PrinterService,
  PrinterStation,
  WorkingHoursSchedule,
  FinishingPrices,
  PaymentOptionId,
  DeliveryOptionId,
  DEFAULT_SCHEDULE,
  DEFAULT_FINISHING_PRICES,
  DEFAULT_PAYMENT_METHODS,
  DEFAULT_DELIVERY_OPTIONS,
} from '../../../modules/print/printer.service';

interface ShopStorefrontEditorProps {
  station: PrinterStation;
}

const DAY_FIELDS: { key: keyof WorkingHoursSchedule; label: string }[] = [
  { key: 'monday', label: 'Segunda-feira' },
  { key: 'tuesday', label: 'Terça-feira' },
  { key: 'wednesday', label: 'Quarta-feira' },
  { key: 'thursday', label: 'Quinta-feira' },
  { key: 'friday', label: 'Sexta-feira' },
  { key: 'saturday', label: 'Sábado' },
  { key: 'sunday', label: 'Domingo' },
];

const PAYMENT_OPTIONS: { id: PaymentOptionId; label: string }[] = [
  { id: 'pix', label: 'PIX' },
  { id: 'credit', label: 'Cartão de Crédito' },
  { id: 'debit', label: 'Cartão de Débito' },
  { id: 'cash', label: 'Dinheiro' },
  { id: 'boleto', label: 'Boleto' },
];

const DELIVERY_OPTIONS: { id: DeliveryOptionId; label: string }[] = [
  { id: 'pickup', label: 'Retirada no Balcão' },
  { id: 'delivery', label: 'Entrega no Campus' },
  { id: 'express', label: 'Produção Expressa' },
];

const ShopStorefrontEditor: React.FC<ShopStorefrontEditorProps> = ({ station }) => {
  const [name, setName] = useState(station.name || '');
  const [slogan, setSlogan] = useState(station.slogan || '');
  const [description, setDescription] = useState(station.description || '');
  const [announcement, setAnnouncement] = useState(station.announcement || '');
  const [averageResponseTime, setAverageResponseTime] = useState(station.averageResponseTime || '~10 min');

  const [logoUrl, setLogoUrl] = useState(station.logoUrl || '');
  const [coverImageUrl, setCoverImageUrl] = useState(station.coverImageUrl || '');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);

  const [address, setAddress] = useState(station.address || '');
  const [phoneNumber, setPhoneNumber] = useState(station.phoneNumber || '');
  const [whatsapp, setWhatsapp] = useState(station.whatsapp || station.phoneNumber || '');
  const [publicEmail, setPublicEmail] = useState(station.publicEmail || station.ownerEmail || '');
  const [website, setWebsite] = useState(station.website || '');
  const [instagram, setInstagram] = useState(station.socialMedia?.instagram || '');
  const [facebook, setFacebook] = useState(station.socialMedia?.facebook || '');
  const [linkedin, setLinkedin] = useState(station.socialMedia?.linkedin || '');

  const [workingHours, setWorkingHours] = useState(station.workingHours || '08:00 - 18:00');
  const [schedule, setSchedule] = useState<WorkingHoursSchedule>({
    ...DEFAULT_SCHEDULE,
    ...(station.schedule || {}),
  });

  const [pbPrice, setPbPrice] = useState<number>(station.prices?.pb ?? 0.15);
  const [colorPrice, setColorPrice] = useState<number>(station.prices?.color ?? 1.0);
  const [finishingPrices, setFinishingPrices] = useState<FinishingPrices>({
    ...DEFAULT_FINISHING_PRICES,
    ...(station.finishingPrices || {}),
  });

  const [discountActive, setDiscountActive] = useState<boolean>(station.discounts?.active || false);
  const [discountPercentage, setDiscountPercentage] = useState<number>(station.discounts?.percentage || 0);
  const [discountLabel, setDiscountLabel] = useState<string>(station.discounts?.label || 'Promoção Especial');

  const [paymentMethods, setPaymentMethods] = useState<PaymentOptionId[]>(
    station.paymentMethods?.length ? station.paymentMethods : DEFAULT_PAYMENT_METHODS
  );
  const [pixKey, setPixKey] = useState(station.pixKey || '');
  const [deliveryOptions, setDeliveryOptions] = useState<DeliveryOptionId[]>(
    station.deliveryOptions?.length ? station.deliveryOptions : DEFAULT_DELIVERY_OPTIONS
  );

  const [features, setFeatures] = useState<string[]>(
    station.features?.length
      ? station.features
      : ['Impressão Digital', 'Acabamento Profissional', 'Envio Online sem Filas']
  );
  const [newFeatureInput, setNewFeatureInput] = useState('');
  const [saving, setSaving] = useState(false);

  // Sync if station doc ID changes
  useEffect(() => {
    setName(station.name || '');
    setSlogan(station.slogan || '');
    setDescription(station.description || '');
    setAnnouncement(station.announcement || '');
    setAverageResponseTime(station.averageResponseTime || '~10 min');
    setLogoUrl(station.logoUrl || '');
    setCoverImageUrl(station.coverImageUrl || '');
    setAddress(station.address || '');
    setPhoneNumber(station.phoneNumber || '');
    setWhatsapp(station.whatsapp || station.phoneNumber || '');
    setPublicEmail(station.publicEmail || station.ownerEmail || '');
    setWebsite(station.website || '');
    setInstagram(station.socialMedia?.instagram || '');
    setFacebook(station.socialMedia?.facebook || '');
    setLinkedin(station.socialMedia?.linkedin || '');
    setWorkingHours(station.workingHours || '08:00 - 18:00');
    setSchedule({ ...DEFAULT_SCHEDULE, ...(station.schedule || {}) });
    setPbPrice(station.prices?.pb ?? 0.15);
    setColorPrice(station.prices?.color ?? 1.0);
    setFinishingPrices({ ...DEFAULT_FINISHING_PRICES, ...(station.finishingPrices || {}) });
    setDiscountActive(station.discounts?.active || false);
    setDiscountPercentage(station.discounts?.percentage || 0);
    setDiscountLabel(station.discounts?.label || 'Promoção Especial');
    setPaymentMethods(station.paymentMethods?.length ? station.paymentMethods : DEFAULT_PAYMENT_METHODS);
    setPixKey(station.pixKey || '');
    setDeliveryOptions(station.deliveryOptions?.length ? station.deliveryOptions : DEFAULT_DELIVERY_OPTIONS);
    setFeatures(
      station.features?.length
        ? station.features
        : ['Impressão Digital', 'Acabamento Profissional', 'Envio Online sem Filas']
    );
  }, [station.id]);

  const handleUploadAsset = async (kind: 'logo' | 'cover', file: File | null) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Imagem muito grande. Máximo 10MB.');
      return;
    }
    if (kind === 'logo') setUploadingLogo(true);
    else setUploadingCover(true);

    try {
      const url = await PrinterService.uploadStationAsset(station.stationId, kind, file);
      if (kind === 'logo') setLogoUrl(url);
      else setCoverImageUrl(url);
      toast.success(`${kind === 'logo' ? 'Logo' : 'Capa'} enviada! Clique em Salvar para publicar.`);
    } catch (err) {
      console.error('Erro ao subir imagem da vitrine:', err);
      toast.error('Falha ao fazer upload da imagem. Você também pode colar uma URL direta.');
    } finally {
      if (kind === 'logo') setUploadingLogo(false);
      else setUploadingCover(false);
    }
  };

  const togglePayment = (id: PaymentOptionId) => {
    setPaymentMethods((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleDelivery = (id: DeliveryOptionId) => {
    setDeliveryOptions((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const addFeature = () => {
    const clean = newFeatureInput.trim();
    if (!clean || features.includes(clean)) return;
    setFeatures([...features, clean]);
    setNewFeatureInput('');
  };

  const applyWeekdayHours = () => {
    setSchedule((prev) => ({
      ...prev,
      monday: workingHours,
      tuesday: workingHours,
      wednesday: workingHours,
      thursday: workingHours,
      friday: workingHours,
    }));
    toast.info('Horário aplicado de segunda a sexta!');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Informe o nome da gráfica.');
      return;
    }
    setSaving(true);
    try {
      await PrinterService.updateStation(station.id, {
        name: name.trim(),
        slogan: slogan.trim(),
        description: description.trim(),
        announcement: announcement.trim(),
        averageResponseTime: averageResponseTime.trim() || '~10 min',
        logoUrl: logoUrl.trim(),
        coverImageUrl: coverImageUrl.trim(),
        address: address.trim(),
        phoneNumber: phoneNumber.trim(),
        whatsapp: whatsapp.trim(),
        publicEmail: publicEmail.trim(),
        website: website.trim(),
        socialMedia: {
          instagram: instagram.trim(),
          facebook: facebook.trim(),
          linkedin: linkedin.trim(),
        },
        workingHours: workingHours.trim(),
        schedule,
        prices: {
          pb: Math.max(0, Number(pbPrice) || 0),
          color: Math.max(0, Number(colorPrice) || 0),
        },
        finishingPrices: {
          spiral: Math.max(0, Number(finishingPrices.spiral) || 0),
          thermal: Math.max(0, Number(finishingPrices.thermal) || 0),
          hardcover: Math.max(0, Number(finishingPrices.hardcover) || 0),
          stapled: Math.max(0, Number(finishingPrices.stapled) || 0),
          punched: Math.max(0, Number(finishingPrices.punched) || 0),
          laminating: Math.max(0, Number(finishingPrices.laminating) || 0),
          urgentFee: Math.max(0, Number(finishingPrices.urgentFee) || 0),
        },
        discounts: {
          active: discountActive,
          percentage: Math.min(90, Math.max(0, Number(discountPercentage) || 0)),
          label: discountLabel.trim() || 'Promoção Especial',
        },
        paymentMethods,
        pixKey: pixKey.trim(),
        deliveryOptions,
        features,
      });
      toast.success('Vitrine da gráfica atualizada em tempo real!');
    } catch (err) {
      console.error('Erro ao salvar configurações da vitrine:', err);
      toast.error('Erro ao salvar alterações. Verifique suas permissões.');
    } finally {
      setSaving(false);
    }
  };

  const publicUrl = `${window.location.origin}/#/pd/${station.stationId}`;

  return (
    <form onSubmit={handleSave} className="space-y-5 pb-8">
      {/* Barra Superior de Ações da Vitrine */}
      <div className="liquid-glass rounded-[24px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none">
            Editor da Página Pública da Gráfica
          </h2>
          <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1 block">
            todas as alterações refletem ao vivo em /pd/{station.stationId}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(publicUrl);
              toast.success('Link público copiado!');
            }}
            className="h-9 px-3 rounded-xl bg-white/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 hover:border-[#006c55] transition-all"
          >
            <Copy size={13} /> Copiar Link
          </button>
          <a
            href={publicUrl}
            target="_blank"
            rel="noreferrer"
            className="h-9 px-3 rounded-xl bg-white/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 text-[#006c55] dark:text-emerald-400 text-xs font-semibold flex items-center gap-1.5 hover:border-[#006c55] transition-all"
          >
            <ExternalLink size={13} /> Ver Vitrine
          </a>
          <button
            type="submit"
            disabled={saving}
            className="h-9 px-4 rounded-xl bg-[#006c55] hover:bg-[#005a46] disabled:opacity-50 text-white text-xs font-semibold shadow-md shadow-[#006c55]/20 flex items-center gap-1.5 transition-all active:scale-95"
          >
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            {saving ? 'Salvando...' : 'Salvar Vitrine'}
          </button>
        </div>
      </div>

      {/* Grid Principal de Caixas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* COLUNA ESQUERDA (7 cols) */}
        <div className="lg:col-span-7 space-y-5">
          {/* 1. Identidade Visual & Textos */}
          <section className="liquid-glass rounded-[24px] p-5 space-y-4">
            <div>
              <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <ImageIcon size={16} className="text-[#006c55] dark:text-emerald-400" />
                Identidade Visual & Apresentação
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Nome, logo, capa, slogan e descrição exibidos no topo da página do cliente.
              </p>
            </div>

            {/* Upload de Logo e Capa */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* Logo */}
              <div className="rounded-2xl bg-white/75 dark:bg-slate-900/60 border border-slate-200/75 dark:border-white/10 p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Logo da Gráfica</span>
                  <label className="text-[10.5px] font-semibold text-[#006c55] dark:text-emerald-400 hover:underline cursor-pointer flex items-center gap-1">
                    {uploadingLogo ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
                    Enviar foto
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleUploadAsset('logo', e.target.files?.[0] || null)}
                    />
                  </label>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-white/10 overflow-hidden flex-shrink-0 flex items-center justify-center">
                    {logoUrl ? (
                      <img src={logoUrl} alt="Logo" className="w-full h-full object-cover" />
                    ) : (
                      <ImageIcon size={20} className="text-slate-400" />
                    )}
                  </div>
                  <input
                    type="text"
                    placeholder="Ou cole a URL da logo..."
                    value={logoUrl}
                    onChange={(e) => setLogoUrl(e.target.value)}
                    className="flex-1 h-9 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 text-[11px] text-slate-800 dark:text-slate-200 outline-none focus:border-[#006c55]"
                  />
                </div>
              </div>

              {/* Capa */}
              <div className="rounded-2xl bg-white/75 dark:bg-slate-900/60 border border-slate-200/75 dark:border-white/10 p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Banner de Capa</span>
                  <label className="text-[10.5px] font-semibold text-[#006c55] dark:text-emerald-400 hover:underline cursor-pointer flex items-center gap-1">
                    {uploadingCover ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
                    Enviar capa
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleUploadAsset('cover', e.target.files?.[0] || null)}
                    />
                  </label>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-20 h-14 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-white/10 overflow-hidden flex-shrink-0 flex items-center justify-center">
                    {coverImageUrl ? (
                      <img src={coverImageUrl} alt="Capa" className="w-full h-full object-cover" />
                    ) : (
                      <ImageIcon size={20} className="text-slate-400" />
                    )}
                  </div>
                  <input
                    type="text"
                    placeholder="Ou cole a URL da capa..."
                    value={coverImageUrl}
                    onChange={(e) => setCoverImageUrl(e.target.value)}
                    className="flex-1 h-9 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 text-[11px] text-slate-800 dark:text-slate-200 outline-none focus:border-[#006c55]"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Nome da Gráfica *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-xs font-semibold text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Tempo Médio de Resposta</label>
                <input
                  type="text"
                  placeholder="Ex: ~10 min"
                  value={averageResponseTime}
                  onChange={(e) => setAverageResponseTime(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-xs font-semibold text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Slogan / Frase de Destaque</label>
              <input
                type="text"
                placeholder="Ex: Impressões rápidas e encadernação profissional no campus"
                value={slogan}
                onChange={(e) => setSlogan(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-xs font-medium text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                <Megaphone size={11} className="text-[#006c55]" /> Aviso / Banner Rápido no Topo (opcional)
              </label>
              <input
                type="text"
                placeholder="Ex: Hoje estamos com entrega expressa no Bloco B até às 17h!"
                value={announcement}
                onChange={(e) => setAnnouncement(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-xs font-medium text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Sobre a Gráfica</label>
              <textarea
                rows={3}
                placeholder="Conte sobre a estrutura, equipamentos, papéis e diferenciais da gráfica..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full p-3 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-xs text-slate-900 dark:text-white outline-none focus:border-[#006c55] resize-none"
              />
            </div>

            {/* Diferenciais (Chips) */}
            <div className="space-y-2">
              <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 block">
                Diferenciais Exibidos na Aba Sobre
              </label>
              <div className="flex flex-wrap gap-1.5">
                {features.map((feat) => (
                  <span
                    key={feat}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#006c55]/10 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-300 text-[11px] font-semibold"
                  >
                    {feat}
                    <button
                      type="button"
                      onClick={() => setFeatures(features.filter((f) => f !== feat))}
                      className="hover:text-rose-500"
                    >
                      <X size={11} />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Adicionar diferencial (ex: Impressão Laser 1200dpi)"
                  value={newFeatureInput}
                  onChange={(e) => setNewFeatureInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addFeature();
                    }
                  }}
                  className="flex-1 h-9 px-3 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-xs text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
                />
                <button
                  type="button"
                  onClick={addFeature}
                  className="h-9 px-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold flex items-center gap-1"
                >
                  <Plus size={13} /> Adicionar
                </button>
              </div>
            </div>
          </section>

          {/* 2. Contato, Endereço e Redes Sociais */}
          <section className="liquid-glass rounded-[24px] p-5 space-y-4">
            <div>
              <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <MapPin size={16} className="text-[#006c55] dark:text-emerald-400" />
                Contato, Localização & Redes Sociais
              </h3>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Endereço Completo / Bloco</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Ex: Prédio Central, Sala 104 - Campus Universitário"
                className="w-full h-10 px-3 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-xs font-medium text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                  <Phone size={11} /> WhatsApp (para link direto)
                </label>
                <input
                  type="text"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="(11) 99999-9999"
                  className="w-full h-10 px-3 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-xs font-medium text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                  <Phone size={11} /> Telefone Comercial
                </label>
                <input
                  type="text"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="(11) 3333-4444"
                  className="w-full h-10 px-3 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-xs font-medium text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                  <Mail size={11} /> E-mail Público
                </label>
                <input
                  type="email"
                  value={publicEmail}
                  onChange={(e) => setPublicEmail(e.target.value)}
                  placeholder="atendimento@suagrafica.com.br"
                  className="w-full h-10 px-3 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-xs font-medium text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                  <Globe size={11} /> Website (opcional)
                </label>
                <input
                  type="text"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="www.suagrafica.com.br"
                  className="w-full h-10 px-3 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-xs font-medium text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                  <Instagram size={11} className="text-pink-500" /> Instagram
                </label>
                <input
                  type="text"
                  value={instagram}
                  onChange={(e) => setInstagram(e.target.value)}
                  placeholder="@suagrafica"
                  className="w-full h-9 px-3 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-xs text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                  <Facebook size={11} className="text-blue-600" /> Facebook
                </label>
                <input
                  type="text"
                  value={facebook}
                  onChange={(e) => setFacebook(e.target.value)}
                  placeholder="/suagrafica"
                  className="w-full h-9 px-3 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-xs text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                  <Linkedin size={11} className="text-sky-600" /> LinkedIn
                </label>
                <input
                  type="text"
                  value={linkedin}
                  onChange={(e) => setLinkedin(e.target.value)}
                  placeholder="/company/suagrafica"
                  className="w-full h-9 px-3 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-xs text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
                />
              </div>
            </div>
          </section>
        </div>

        {/* COLUNA DIREITA (5 cols) */}
        <div className="lg:col-span-5 space-y-5">
          {/* 3. Preços Base, Acabamentos & Promoção */}
          <section className="liquid-glass rounded-[24px] p-5 space-y-4">
            <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <DollarSign size={16} className="text-[#006c55] dark:text-emerald-400" />
              Preços Base, Acabamentos & Promoções
            </h3>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 p-3">
                <span className="text-[10px] font-semibold uppercase text-slate-500 block mb-1">Página P&B (R$)</span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={pbPrice}
                  onChange={(e) => setPbPrice(parseFloat(e.target.value) || 0)}
                  className="w-full text-lg font-bold text-slate-900 dark:text-white bg-transparent outline-none tabular-nums"
                />
              </div>
              <div className="rounded-2xl bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 p-3">
                <span className="text-[10px] font-semibold uppercase text-slate-500 block mb-1">Página Color (R$)</span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={colorPrice}
                  onChange={(e) => setColorPrice(parseFloat(e.target.value) || 0)}
                  className="w-full text-lg font-bold text-[#006c55] dark:text-emerald-400 bg-transparent outline-none tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {[
                { key: 'spiral' as const, label: 'Espiral' },
                { key: 'thermal' as const, label: 'Térmica' },
                { key: 'hardcover' as const, label: 'Capa Dura' },
                { key: 'stapled' as const, label: 'Grampeado' },
                { key: 'punched' as const, label: 'Furos' },
                { key: 'laminating' as const, label: 'Laminação' },
                { key: 'urgentFee' as const, label: 'Taxa Urgente' },
              ].map((item) => (
                <div
                  key={item.key}
                  className="rounded-xl bg-white/75 dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/10 px-2.5 py-2"
                >
                  <span className="text-[9.5px] font-semibold uppercase text-slate-500 block">{item.label}</span>
                  <div className="flex items-center gap-1 mt-0.5">
                    <span className="text-[10px] text-slate-400">R$</span>
                    <input
                      type="number"
                      step="0.10"
                      min="0"
                      value={finishingPrices[item.key]}
                      onChange={(e) =>
                        setFinishingPrices((prev) => ({
                          ...prev,
                          [item.key]: parseFloat(e.target.value) || 0,
                        }))
                      }
                      className="w-full text-xs font-bold text-slate-900 dark:text-white bg-transparent outline-none tabular-nums"
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Desconto / Promoção Ativa */}
            <div className="rounded-2xl bg-[#006c55]/8 dark:bg-emerald-500/10 border border-[#006c55]/25 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Tag size={13} className="text-[#006c55] dark:text-emerald-400" />
                  Desconto Promocional na Vitrine
                </span>
                <button
                  type="button"
                  onClick={() => setDiscountActive(!discountActive)}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition-all ${
                    discountActive ? 'bg-[#006c55] text-white' : 'bg-slate-200 dark:bg-white/10 text-slate-500'
                  }`}
                >
                  {discountActive ? 'Ativo' : 'Desativado'}
                </button>
              </div>
              {discountActive && (
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    placeholder="Ex: Semana de Provas"
                    value={discountLabel}
                    onChange={(e) => setDiscountLabel(e.target.value)}
                    className="col-span-2 h-9 px-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/10 text-xs font-medium text-slate-900 dark:text-white outline-none"
                  />
                  <div className="relative">
                    <input
                      type="number"
                      min="1"
                      max="90"
                      value={discountPercentage}
                      onChange={(e) => setDiscountPercentage(parseInt(e.target.value) || 0)}
                      className="w-full h-9 pl-2.5 pr-7 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/10 text-xs font-bold text-[#006c55] dark:text-emerald-400 outline-none tabular-nums"
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">%</span>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* 4. Pagamento, Chave PIX & Entrega */}
          <section className="liquid-glass rounded-[24px] p-5 space-y-4">
            <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <CreditCard size={16} className="text-[#006c55] dark:text-emerald-400" />
              Pagamentos & Retirada
            </h3>

            <div className="space-y-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 block">Formas de Pagamento</span>
              <div className="flex flex-wrap gap-1.5">
                {PAYMENT_OPTIONS.map((pm) => {
                  const active = paymentMethods.includes(pm.id);
                  return (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => togglePayment(pm.id)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold border transition-all flex items-center gap-1 ${
                        active
                          ? 'bg-[#006c55] text-white border-[#006c55]'
                          : 'bg-white/75 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-white/10'
                      }`}
                    >
                      {active && <CheckCircle2 size={11} />}
                      {pm.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Chave PIX da Gráfica (exibida ao cliente no pedido)
              </label>
              <input
                type="text"
                placeholder="CPF, CNPJ, E-mail ou Chave Aleatória"
                value={pixKey}
                onChange={(e) => setPixKey(e.target.value)}
                className="w-full h-9 px-3 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-xs font-mono text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
              />
            </div>

            <div className="space-y-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                <Truck size={11} /> Opções de Entrega / Retirada
              </span>
              <div className="flex flex-wrap gap-1.5">
                {DELIVERY_OPTIONS.map((opt) => {
                  const active = deliveryOptions.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => toggleDelivery(opt.id)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold border transition-all flex items-center gap-1 ${
                        active
                          ? 'bg-[#006c55] text-white border-[#006c55]'
                          : 'bg-white/75 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-white/10'
                      }`}
                    >
                      {active && <CheckCircle2 size={11} />}
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* 5. Horário de Funcionamento */}
          <section className="liquid-glass rounded-[24px] p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Clock size={16} className="text-[#006c55] dark:text-emerald-400" />
                Horários de Atendimento
              </h3>
              <button
                type="button"
                onClick={applyWeekdayHours}
                className="text-[10px] font-semibold text-[#006c55] dark:text-emerald-400 hover:underline"
              >
                Replicar Seg–Sex
              </button>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Horário Padrão</label>
              <input
                type="text"
                value={workingHours}
                onChange={(e) => setWorkingHours(e.target.value)}
                placeholder="08:00 - 18:00"
                className="w-full h-9 px-3 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-xs font-semibold text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
              />
            </div>

            <div className="space-y-1.5">
              {DAY_FIELDS.map(({ key, label }) => (
                <div key={key} className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 w-28">
                    {label}
                  </span>
                  <input
                    type="text"
                    value={schedule[key]}
                    onChange={(e) => setSchedule((prev) => ({ ...prev, [key]: e.target.value }))}
                    className="flex-1 h-8 px-2.5 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-[11px] font-semibold text-slate-900 dark:text-white outline-none focus:border-[#006c55]"
                  />
                  <button
                    type="button"
                    onClick={() => setSchedule((prev) => ({ ...prev, [key]: 'Fechado' }))}
                    className="h-8 px-2 rounded-lg bg-slate-100 dark:bg-white/10 text-[10px] font-semibold text-slate-500 hover:text-rose-500"
                    title="Marcar como fechado"
                  >
                    Off
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </form>
  );
};

export default ShopStorefrontEditor;
