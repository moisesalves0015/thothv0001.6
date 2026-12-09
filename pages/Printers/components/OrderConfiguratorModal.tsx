import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Upload,
  FileText,
  FileCheck,
  Trash2,
  Minus,
  Plus,
  Palette,
  Layers,
  BookOpen,
  Check,
  CheckCircle2,
  Download,
  MessageCircle,
  Copy,
  Wallet,
  Zap,
  Loader2,
  Sparkles,
  User,
  Phone,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Clock,
} from 'lucide-react';
import { PDFDocument } from 'pdf-lib';
import { toast } from 'sonner';
import {
  PrinterStation,
  ServiceItem,
  DEFAULT_FINISHING_PRICES,
} from '../../../modules/print/printer.service';
import { PrintService } from '../../../modules/print/print.service';
import { generatePrintReceiptPdf } from '../../../modules/print/print-receipt.pdf';
import { PrintRequest } from '../../../types';

interface OrderConfiguratorModalProps {
  station: PrinterStation;
  service: ServiceItem;
  user: any | null;
  userProfile: any | null;
  onClose: () => void;
  onOrderCreated: (order: PrintRequest) => void;
}

const OrderConfiguratorModal: React.FC<OrderConfiguratorModalProps> = ({
  station,
  service,
  user,
  userProfile,
  onClose,
  onOrderCreated,
}) => {
  const finishingPrices = {
    ...DEFAULT_FINISHING_PRICES,
    ...(station.finishingPrices || {}),
  };

  // File & Preview state
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [detectedPages, setDetectedPages] = useState<number>(1);
  const [isDetectingPages, setIsDetectingPages] = useState(false);
  const [showPreviewPane, setShowPreviewPane] = useState(false);

  // Print Config state
  const [copies, setCopies] = useState<number>(Math.max(1, service.minCopies || 1));
  const [pageRange, setPageRange] = useState<string>('');
  const [nUp, setNUp] = useState<1 | 2 | 4>(1);
  const [isColor, setIsColor] = useState<boolean>(
    service.type === 'photo' || service.type === 'poster' || service.type === 'banner'
  );
  const [isDuplex, setIsDuplex] = useState<boolean>(false);
  const [paperSize, setPaperSize] = useState<'A4' | 'A3' | 'A5' | 'Ofício'>('A4');
  const [paperType, setPaperType] = useState<'Sulfite 75g' | 'Sulfite 90g' | 'Couchê' | 'Fotográfico'>('Sulfite 75g');
  const [binding, setBinding] = useState<'none' | 'spiral' | 'thermal' | 'hardcover'>(
    service.category === 'encadernacao' ? 'spiral' : 'none'
  );
  const [finishing, setFinishing] = useState<('stapled' | 'punched' | 'laminating')[]>([]);
  const [priority, setPriority] = useState<'normal' | 'urgent'>('normal');
  const [paymentMethod, setPaymentMethod] = useState<'on_pickup' | 'paid'>('on_pickup');

  // Customer Details (supports guest without Thoth login!)
  const [customerName, setCustomerName] = useState<string>(
    userProfile?.fullName || userProfile?.displayName || user?.displayName || ''
  );
  const [customerPhone, setCustomerPhone] = useState<string>(
    userProfile?.phoneNumber || ''
  );
  const [notes, setNotes] = useState<string>('');

  // UI & Submission state
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [completedOrder, setCompletedOrder] = useState<PrintRequest | null>(null);
  const [showPickupCode, setShowPickupCode] = useState(false);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const calculatePagesToPrint = (rangeStr: string, totalPages: number): number => {
    if (!rangeStr.trim()) return totalPages;
    let count = 0;
    const parts = rangeStr.split(',').map((p) => p.trim());
    for (const part of parts) {
      if (part.includes('-')) {
        const [start, end] = part.split('-').map(Number);
        if (!isNaN(start) && !isNaN(end) && start <= end && start >= 1 && end <= totalPages) {
          count += end - start + 1;
        }
      } else {
        const page = Number(part);
        if (!isNaN(page) && page >= 1 && page <= totalPages) {
          count += 1;
        }
      }
    }
    return count > 0 ? count : totalPages;
  };

  const handleFileChange = async (selectedFile: File | null) => {
    if (!selectedFile) return;
    if (selectedFile.size > 25 * 1024 * 1024) {
      toast.error('Arquivo muito grande. Limite máximo de 25MB.');
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(selectedFile);
    setPreviewUrl(URL.createObjectURL(selectedFile));

    if (selectedFile.type === 'application/pdf') {
      setIsDetectingPages(true);
      try {
        const buffer = await selectedFile.arrayBuffer();
        const pdfDoc = await PDFDocument.load(buffer, { ignoreEncryption: true });
        const count = pdfDoc.getPageCount();
        setDetectedPages(Math.max(1, count));
        toast.success(`${count} ${count === 1 ? 'página detectada' : 'páginas detectadas'} no PDF.`);
      } catch (err) {
        console.warn('Não foi possível ler páginas do PDF:', err);
        setDetectedPages(1);
      } finally {
        setIsDetectingPages(false);
      }
    } else {
      setDetectedPages(1);
    }
  };

  const pricing = useMemo(() => {
    const pagesSelected = calculatePagesToPrint(pageRange, detectedPages);
    const sheets = Math.max(1, Math.ceil(pagesSelected / nUp));

    // Determine per-page vs fixed-unit pricing cleanly
    const isPerPageService =
      service.pricePerPage > 0 || service.type === 'document' || service.category === 'impressao';

    const pbUnit = service.pricePerPage > 0 ? service.pricePerPage : (station.prices?.pb ?? service.basePrice ?? 0.25);
    const colorUnit = service.colorPrice > 0 ? service.colorPrice : (station.prices?.color ?? Math.max(pbUnit * 2, 1.0));

    let baseSubtotal = 0;
    if (isPerPageService) {
      const unitPageCost = isColor ? colorUnit : pbUnit;
      const pagesCost = sheets * unitPageCost * copies;
      const fixedServiceBase = service.category === 'encadernacao' ? 0 : (service.pricePerPage > 0 && service.basePrice > service.pricePerPage ? service.basePrice * copies : 0);
      baseSubtotal = pagesCost + fixedServiceBase;
    } else {
      const colorExtra = isColor && service.colorPrice > 0 ? service.colorPrice : 0;
      baseSubtotal = (service.basePrice + colorExtra) * copies * (pagesSelected > 1 ? sheets : 1);
    }

    // Paper multipliers
    const sizeMult = paperSize === 'A3' ? 1.8 : 1;
    const paperMult =
      paperType === 'Fotográfico' ? 1.6 : paperType === 'Couchê' ? 1.35 : paperType === 'Sulfite 90g' ? 1.15 : 1;
    baseSubtotal = baseSubtotal * sizeMult * paperMult;

    // Binding cost
    const bindingUnit =
      binding === 'spiral'
        ? finishingPrices.spiral
        : binding === 'thermal'
          ? finishingPrices.thermal
          : binding === 'hardcover'
            ? finishingPrices.hardcover
            : 0;
    const bindingTotal = bindingUnit * copies;

    // Finishing cost
    let finishingTotal = 0;
    if (finishing.includes('stapled')) finishingTotal += finishingPrices.stapled * copies;
    if (finishing.includes('punched')) finishingTotal += finishingPrices.punched * copies;
    if (finishing.includes('laminating')) finishingTotal += finishingPrices.laminating * copies;

    // Duplex 5% discount on print pages
    const duplexDiscount = isDuplex && isPerPageService ? baseSubtotal * 0.05 : 0;

    // Priority fee
    const urgentFee = priority === 'urgent' ? finishingPrices.urgentFee : 0;

    const subtotal = baseSubtotal + bindingTotal + finishingTotal + urgentFee - duplexDiscount;

    // Station active promotional discount
    const promoRate = station.discounts?.active ? (station.discounts.percentage || 0) / 100 : 0;
    const promoDiscount = subtotal * promoRate;
    const total = Math.max(0, subtotal - promoDiscount);

    return {
      pagesSelected,
      sheets,
      baseSubtotal,
      bindingTotal,
      finishingTotal,
      duplexDiscount,
      urgentFee,
      promoDiscount,
      promoPercentage: station.discounts?.active ? station.discounts.percentage : 0,
      total,
    };
  }, [
    pageRange,
    detectedPages,
    nUp,
    service,
    station.prices,
    station.discounts,
    isColor,
    copies,
    paperSize,
    paperType,
    binding,
    finishing,
    finishingPrices,
    isDuplex,
    priority,
  ]);

  const toggleFinishing = (item: 'stapled' | 'punched' | 'laminating') => {
    setFinishing((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
    );
  };

  const handleSubmit = async () => {
    if (!file) {
      toast.error('Envie o arquivo que deseja imprimir ou produzir.');
      return;
    }
    if (!customerName.trim()) {
      toast.error('Informe seu nome para identificar a retirada no balcão.');
      return;
    }
    if (!station.isOpen) {
      toast.error('Esta gráfica está fechada no momento e não está aceitando pedidos.');
      return;
    }

    setIsSubmitting(true);
    try {
      const pickupCode = Math.floor(1000 + Math.random() * 9000).toString();
      const pagesLabel = pageRange.trim()
        ? `${pageRange.trim()} (${pricing.pagesSelected}p)`
        : `${detectedPages}`;

      const uploadedUrl = await PrintService.uploadFile(file);

      const orderPayload: Partial<PrintRequest> = {
        fileName: file.name,
        fileUrl: uploadedUrl,
        printerName: station.name,
        stationId: station.stationId,
        stationOwnerEmail: station.ownerEmail.trim().toLowerCase(),
        pages: pagesLabel,
        copies,
        isColor,
        isDuplex,
        totalPrice: Number(pricing.total.toFixed(2)),
        paymentMethod,
        priority,
        pickupCode,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim() || undefined,
        customerEmail: user?.email || undefined,
        customerId: user?.uid || 'guest',
        nUp,
        binding,
        finishing: finishing.length > 0 ? finishing : ['none'],
        serviceId: service.id,
        serviceName: service.name,
        paperSize,
        paperType,
        notes: notes.trim() || undefined,
        source: 'public_storefront',
      };

      const docRef = await PrintService.createRequest(orderPayload);

      const createdOrder: PrintRequest = {
        id: docRef.id,
        fileName: file.name,
        fileUrl: uploadedUrl,
        printerName: station.name,
        stationId: station.stationId,
        stationOwnerEmail: station.ownerEmail.trim().toLowerCase(),
        pages: pagesLabel,
        copies,
        isColor,
        isDuplex,
        totalPrice: Number(pricing.total.toFixed(2)),
        status: 'pending',
        timestamp: Date.now(),
        archived: false,
        pickupCode,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim() || undefined,
        customerEmail: user?.email || undefined,
        customerId: user?.uid || 'guest',
        paymentMethod,
        priority,
        nUp,
        binding,
        finishing: finishing.length > 0 ? finishing : ['none'],
        serviceId: service.id,
        serviceName: service.name,
        paperSize,
        paperType,
        notes: notes.trim() || undefined,
        source: 'public_storefront',
      };

      setCompletedOrder(createdOrder);
      onOrderCreated(createdOrder);
      toast.success('Pedido enviado para a fila da gráfica!');
    } catch (err) {
      console.error('Erro ao finalizar pedido na vitrine:', err);
      toast.error('Não foi possível enviar o pedido. Verifique sua conexão e tente novamente.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDownloadReceipt = () => {
    if (!completedOrder) return;
    generatePrintReceiptPdf(completedOrder, {
      customerName: completedOrder.customerName,
      customerEmail: completedOrder.customerEmail || completedOrder.customerPhone,
      stationAddress: station.address,
      isCover: false,
    });
    toast.success('Comprovante PDF baixado!');
  };

  const handleSendWhatsApp = () => {
    const rawPhone = (station.whatsapp || station.phoneNumber || '').replace(/\D/g, '');
    if (!rawPhone || !completedOrder) {
      toast.info('WhatsApp da gráfica não cadastrado.');
      return;
    }
    const phone = rawPhone.startsWith('55') ? rawPhone : `55${rawPhone}`;
    const text = encodeURIComponent(
      `Olá ${station.name}! Acabei de enviar o pedido #${completedOrder.id.slice(-6).toUpperCase()} (${service.name} - ${completedOrder.fileName}). Valor: R$ ${completedOrder.totalPrice.toFixed(2)}.`
    );
    window.open(`https://wa.me/${phone}?text=${text}`, '_blank');
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] bg-slate-950/55 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 16 }}
        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[92dvh] flex flex-col bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-[28px] border border-white/80 dark:border-white/10 shadow-2xl overflow-hidden"
      >
        {/* Header Padronizado estilo Thoth */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200/70 dark:border-white/10 flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#006c55]/10 dark:bg-emerald-500/15 border border-[#006c55]/20 flex items-center justify-center text-[#006c55] dark:text-emerald-400 flex-shrink-0">
              <FileText size={18} />
            </div>
            <div className="min-w-0">
              <h2 className="text-[16px] sm:text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] truncate">
                {completedOrder ? 'Pedido Confirmado' : service.name}
              </h2>
              <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 block mt-0.5 truncate">
                {completedOrder ? `protocolo #${completedOrder.id.slice(-6).toUpperCase()}` : `${station.name} · prazo ~${service.turnaroundTime || 1}h`}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100/90 dark:bg-white/10 text-slate-500 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/15 flex items-center justify-center transition-all active:scale-95 flex-shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto no-scrollbar p-5 space-y-5">
          {completedOrder ? (
            <div className="py-3 flex flex-col items-center text-center space-y-5">
              <div className="w-16 h-16 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-[#006c55] dark:text-emerald-400">
                <CheckCircle2 size={34} />
              </div>

              <div className="space-y-1">
                <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                  Arquivo enviado para a fila!
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md">
                  Apresente o código de retirada abaixo no balcão da <strong>{station.name}</strong>. Você também pode acompanhar o status na aba <strong>Meus Pedidos</strong>.
                </p>
              </div>

              <div className="w-full max-w-md rounded-2xl bg-[#006c55]/8 dark:bg-emerald-500/10 border border-[#006c55]/25 p-5 space-y-2">
                <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#006c55] dark:text-emerald-400 block">
                  Código de Retirada (Uso exclusivo do cliente)
                </span>
                <div className="text-4xl font-black font-mono tracking-[0.35em] text-slate-900 dark:text-white pl-3 select-none">
                  {showPickupCode ? completedOrder.pickupCode : '••••'}
                </div>
                <div className="flex items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowPickupCode((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/85 dark:bg-slate-900/80 border border-[#006c55]/25 text-[#006c55] dark:text-emerald-300 text-[11px] font-semibold hover:bg-[#006c55] hover:text-white transition-all"
                  >
                    {showPickupCode ? <EyeOff size={13} /> : <Eye size={13} />}
                    <span>{showPickupCode ? 'Ocultar código' : 'Ver código'}</span>
                  </button>
                  {showPickupCode && completedOrder.pickupCode && (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(completedOrder.pickupCode || '');
                        toast.success('Código copiado!');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/85 dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 text-[11px] font-semibold hover:border-[#006c55] transition-all"
                    >
                      <Copy size={13} />
                      <span>Copiar</span>
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                  {completedOrder.fileName} · {completedOrder.copies || 1}x · R$ {completedOrder.totalPrice.toFixed(2).replace('.', ',')}
                </p>
              </div>

              {completedOrder.paymentMethod === 'paid' && station.pixKey && (
                <div className="w-full max-w-md rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-white/10 p-4 text-left space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#006c55] dark:text-emerald-400">
                      Chave PIX da Gráfica
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(station.pixKey || '');
                        toast.success('Chave PIX copiada!');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#006c55] text-white text-[10px] font-semibold"
                    >
                      <Copy size={11} /> Copiar
                    </button>
                  </div>
                  <p className="text-xs font-mono font-semibold text-slate-800 dark:text-slate-200 break-all">
                    {station.pixKey}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-md">
                <button
                  type="button"
                  onClick={handleDownloadReceipt}
                  className="h-11 px-4 rounded-xl bg-[#006c55] hover:bg-[#005a46] text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-lg shadow-[#006c55]/20 transition-all active:scale-95"
                >
                  <Download size={15} />
                  Baixar Comprovante PDF
                </button>
                <button
                  type="button"
                  onClick={handleSendWhatsApp}
                  className="h-11 px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold flex items-center justify-center gap-2 transition-all active:scale-95"
                >
                  <MessageCircle size={15} />
                  Confirmar no WhatsApp
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* 1. Upload de Arquivo */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                    1. Arquivo do Pedido
                  </label>
                  {file && previewUrl && (
                    <button
                      type="button"
                      onClick={() => setShowPreviewPane((v) => !v)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#006c55] dark:text-emerald-400 hover:underline"
                    >
                      <Eye size={13} />
                      {showPreviewPane ? 'Ocultar prévia' : 'Ver prévia da folha'}
                    </button>
                  )}
                </div>

                {!file ? (
                  <label className="flex flex-col items-center justify-center p-6 rounded-2xl border-2 border-dashed border-slate-300 dark:border-white/15 bg-slate-50/70 dark:bg-slate-800/40 hover:border-[#006c55] dark:hover:border-emerald-400 hover:bg-[#006c55]/5 transition-all cursor-pointer group">
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
                      className="hidden"
                      onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
                    />
                    <div className="w-12 h-12 rounded-2xl bg-[#006c55]/10 dark:bg-emerald-500/15 text-[#006c55] dark:text-emerald-400 flex items-center justify-center mb-2.5 group-hover:scale-105 transition-transform">
                      <Upload size={20} />
                    </div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      Clique para selecionar seu arquivo
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      PDF, Word ou Imagem (JPG/PNG) · Máx. 25MB · Contagem automática de páginas
                    </p>
                  </label>
                ) : (
                  <div className="rounded-2xl bg-[#006c55]/6 dark:bg-emerald-500/10 border border-[#006c55]/25 p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-[#006c55] text-white flex items-center justify-center flex-shrink-0">
                          <FileCheck size={18} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {file.name}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {(file.size / 1024 / 1024).toFixed(2)} MB ·{' '}
                            {isDetectingPages ? 'Lendo páginas...' : `${detectedPages} ${detectedPages === 1 ? 'página' : 'páginas'}`}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setFile(null);
                          setPreviewUrl(null);
                          setDetectedPages(1);
                          setShowPreviewPane(false);
                        }}
                        className="p-2 rounded-xl text-rose-500 hover:bg-rose-500/10 transition-colors"
                        title="Trocar arquivo"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>

                    <AnimatePresence>
                      {showPreviewPane && previewUrl && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          className="overflow-hidden"
                        >
                          <div className="rounded-xl bg-slate-200/70 dark:bg-slate-950/60 p-4 flex justify-center">
                            <div className="relative bg-white shadow-md aspect-[1/1.414] w-full max-w-[230px] rounded-md overflow-hidden border border-slate-200">
                              {nUp > 1 ? (
                                <div className={`absolute inset-0 grid ${nUp === 2 ? 'grid-rows-2' : 'grid-cols-2 grid-rows-2'} divide-x divide-y divide-slate-200`}>
                                  {Array.from({ length: nUp }).map((_, idx) => (
                                    <div key={idx} className="relative overflow-hidden bg-white flex items-center justify-center">
                                      {file.type === 'application/pdf' ? (
                                        <iframe
                                          src={`${previewUrl}#page=${idx + 1}&view=FitH&toolbar=0&navpanes=0&scrollbar=0`}
                                          className="w-[200%] h-[200%] origin-top-left scale-50 absolute top-0 left-0 border-0 pointer-events-none"
                                          title={`Prévia ${idx + 1}`}
                                        />
                                      ) : (
                                        <img src={previewUrl} alt="Prévia" className="w-full h-full object-contain" />
                                      )}
                                    </div>
                                  ))}
                                </div>
                              ) : file.type === 'application/pdf' ? (
                                <iframe
                                  src={`${previewUrl}#toolbar=0&view=FitH`}
                                  className="w-full h-full border-0 absolute inset-0"
                                  title="Prévia PDF"
                                />
                              ) : (
                                <img src={previewUrl} alt="Prévia" className="w-full h-full object-contain absolute inset-0" />
                              )}
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}
              </div>

              {/* 2. Configurações de Impressão */}
              <div className="space-y-3">
                <label className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400 block">
                  2. Preferências & Acabamento
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {/* Cópias */}
                  <div className="rounded-2xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/75 dark:border-white/10 p-3 space-y-1.5">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                      Cópias / Qtd
                    </span>
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setCopies(Math.max(service.minCopies || 1, copies - 1))}
                        className="w-8 h-8 rounded-xl bg-white dark:bg-slate-700 border border-slate-200/80 dark:border-white/10 flex items-center justify-center hover:border-[#006c55] transition-colors"
                      >
                        <Minus size={14} />
                      </button>
                      <input
                        type="number"
                        min={service.minCopies || 1}
                        value={copies}
                        onChange={(e) => setCopies(Math.max(service.minCopies || 1, parseInt(e.target.value) || 1))}
                        className="w-16 text-center text-sm font-bold text-slate-900 dark:text-white bg-transparent outline-none tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => setCopies(copies + 1)}
                        className="w-8 h-8 rounded-xl bg-white dark:bg-slate-700 border border-slate-200/80 dark:border-white/10 flex items-center justify-center hover:border-[#006c55] transition-colors"
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                  </div>

                  {/* Intervalo de páginas */}
                  <div className="rounded-2xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/75 dark:border-white/10 p-3 space-y-1.5">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                      Páginas (opcional)
                    </span>
                    <input
                      type="text"
                      placeholder={`Todas (${detectedPages}p) ou 1-5`}
                      value={pageRange}
                      onChange={(e) => setPageRange(e.target.value)}
                      className="w-full h-8 px-2.5 rounded-xl bg-white dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-[#006c55]"
                    />
                  </div>

                  {/* Páginas por folha */}
                  <div className="rounded-2xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/75 dark:border-white/10 p-3 space-y-1.5">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                      Páginas / Folha
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {([1, 2, 4] as const).map((num) => (
                        <button
                          key={num}
                          type="button"
                          onClick={() => setNUp(num)}
                          className={`h-8 rounded-xl text-xs font-semibold transition-all ${
                            nUp === num
                              ? 'bg-[#006c55] text-white shadow-sm'
                              : 'bg-white dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-white/10'
                          }`}
                        >
                          {num}p
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Cor, Frente/Verso, Papel, Prioridade */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsColor(!isColor)}
                    className={`p-3 rounded-2xl border text-left transition-all active:scale-[0.98] ${
                      isColor
                        ? 'bg-sky-50/80 dark:bg-sky-500/15 border-sky-500/50 text-sky-700 dark:text-sky-300'
                        : 'bg-slate-50/90 dark:bg-slate-800/60 border-slate-200/75 dark:border-white/10 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <Palette size={15} className="mb-1.5" />
                    <div className="text-xs font-semibold">{isColor ? 'Colorido' : 'Preto & Branco'}</div>
                    <div className="text-[10px] opacity-75">Toque para alternar</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsDuplex(!isDuplex)}
                    className={`p-3 rounded-2xl border text-left transition-all active:scale-[0.98] ${
                      isDuplex
                        ? 'bg-emerald-50/80 dark:bg-emerald-500/15 border-[#006c55]/50 text-[#006c55] dark:text-emerald-300'
                        : 'bg-slate-50/90 dark:bg-slate-800/60 border-slate-200/75 dark:border-white/10 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <Layers size={15} className="mb-1.5" />
                    <div className="text-xs font-semibold">{isDuplex ? 'Frente e Verso' : 'Frente Única'}</div>
                    <div className="text-[10px] opacity-75">{isDuplex ? '5% OFF aplicado' : 'Folha simples'}</div>
                  </button>

                  <div className="p-2.5 rounded-2xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/75 dark:border-white/10 space-y-1">
                    <span className="text-[9.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                      Formato
                    </span>
                    <select
                      value={paperSize}
                      onChange={(e) => setPaperSize(e.target.value as any)}
                      className="w-full text-xs font-semibold bg-transparent text-slate-900 dark:text-white outline-none"
                    >
                      <option value="A4">A4 (Padrão)</option>
                      <option value="A3">A3 (Grande)</option>
                      <option value="A5">A5 (Meio A4)</option>
                      <option value="Ofício">Ofício</option>
                    </select>
                  </div>

                  <div className="p-2.5 rounded-2xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/75 dark:border-white/10 space-y-1">
                    <span className="text-[9.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                      Papel
                    </span>
                    <select
                      value={paperType}
                      onChange={(e) => setPaperType(e.target.value as any)}
                      className="w-full text-xs font-semibold bg-transparent text-slate-900 dark:text-white outline-none"
                    >
                      <option value="Sulfite 75g">Sulfite 75g</option>
                      <option value="Sulfite 90g">Sulfite 90g</option>
                      <option value="Couchê">Couchê</option>
                      <option value="Fotográfico">Fotográfico</option>
                    </select>
                  </div>
                </div>

                {/* Encadernação e Acabamentos */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="rounded-2xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/75 dark:border-white/10 p-3 space-y-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <BookOpen size={12} /> Encadernação
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {[
                        { id: 'none', label: 'Nenhuma', price: 0 },
                        { id: 'spiral', label: 'Espiral', price: finishingPrices.spiral },
                        { id: 'thermal', label: 'Térmica', price: finishingPrices.thermal },
                        { id: 'hardcover', label: 'Capa Dura', price: finishingPrices.hardcover },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setBinding(opt.id as any)}
                          className={`px-2.5 py-2 rounded-xl border text-left transition-all ${
                            binding === opt.id
                              ? 'bg-[#006c55]/10 dark:bg-emerald-500/20 border-[#006c55] text-[#006c55] dark:text-emerald-300'
                              : 'bg-white dark:bg-slate-900/60 border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <div className="text-[11px] font-semibold">{opt.label}</div>
                          <div className="text-[9.5px] opacity-75 tabular-nums">
                            {opt.price > 0 ? `+ R$ ${opt.price.toFixed(2)}` : 'Grátis'}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/75 dark:border-white/10 p-3 space-y-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <Sparkles size={12} /> Acabamentos & Prioridade
                    </span>
                    <div className="space-y-1.5">
                      {[
                        { id: 'stapled' as const, label: 'Grampeado', price: finishingPrices.stapled },
                        { id: 'punched' as const, label: 'Furos para pasta', price: finishingPrices.punched },
                        { id: 'laminating' as const, label: 'Plastificação / Laminação', price: finishingPrices.laminating },
                      ].map((opt) => {
                        const active = finishing.includes(opt.id);
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => toggleFinishing(opt.id)}
                            className={`w-full px-2.5 py-1.5 rounded-xl border flex items-center justify-between text-[11px] font-semibold transition-all ${
                              active
                                ? 'bg-[#006c55]/10 dark:bg-emerald-500/20 border-[#006c55] text-[#006c55] dark:text-emerald-300'
                                : 'bg-white dark:bg-slate-900/60 border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            <span>{opt.label}</span>
                            <span className="flex items-center gap-1 tabular-nums text-[10px]">
                              +R$ {opt.price.toFixed(2)}
                              {active && <Check size={12} />}
                            </span>
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => setPriority(priority === 'urgent' ? 'normal' : 'urgent')}
                        className={`w-full px-2.5 py-1.5 rounded-xl border flex items-center justify-between text-[11px] font-semibold transition-all ${
                          priority === 'urgent'
                            ? 'bg-amber-500/15 border-amber-500/60 text-amber-700 dark:text-amber-300'
                            : 'bg-white dark:bg-slate-900/60 border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <span className="flex items-center gap-1"><Zap size={12} /> Fila Urgente</span>
                        <span className="text-[10px] tabular-nums">+R$ {finishingPrices.urgentFee.toFixed(2)}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* 3. Identificação e Pagamento */}
              <div className="space-y-3">
                <label className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400 block">
                  3. Seus Dados & Pagamento {!user && '(Sem necessidade de login)'}
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="relative">
                    <User size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Seu nome completo *"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full h-10 pl-9 pr-3 rounded-xl bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200/80 dark:border-white/10 text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-[#006c55]"
                    />
                  </div>
                  <div className="relative">
                    <Phone size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="tel"
                      placeholder="WhatsApp / Telefone (opcional)"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      className="w-full h-10 pl-9 pr-3 rounded-xl bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200/80 dark:border-white/10 text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-[#006c55]"
                    />
                  </div>
                </div>

                <input
                  type="text"
                  placeholder="Observações para a gráfica (ex: capa azul, retirar às 14h...)"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200/80 dark:border-white/10 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-[#006c55]"
                />

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('on_pickup')}
                    className={`p-3 rounded-2xl border flex items-center gap-3 text-left transition-all ${
                      paymentMethod === 'on_pickup'
                        ? 'bg-[#006c55]/10 dark:bg-emerald-500/15 border-[#006c55] text-[#006c55] dark:text-emerald-300'
                        : 'bg-slate-50/80 dark:bg-slate-800/60 border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Wallet size={17} />
                    <div>
                      <div className="text-xs font-semibold">Pagar na Retirada</div>
                      <div className="text-[10px] opacity-75">Direto no balcão</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('paid')}
                    className={`p-3 rounded-2xl border flex items-center gap-3 text-left transition-all ${
                      paymentMethod === 'paid'
                        ? 'bg-[#006c55]/10 dark:bg-emerald-500/15 border-[#006c55] text-[#006c55] dark:text-emerald-300'
                        : 'bg-slate-50/80 dark:bg-slate-800/60 border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Zap size={17} />
                    <div>
                      <div className="text-xs font-semibold">Pagamento PIX</div>
                      <div className="text-[10px] opacity-75">Liberação agilizada</div>
                    </div>
                  </button>
                </div>
              </div>

              {/* Resumo Expansível */}
              <div className="rounded-2xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/75 dark:border-white/10 p-3.5">
                <button
                  type="button"
                  onClick={() => setShowBreakdown(!showBreakdown)}
                  className="w-full flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  <span>Detalhamento do orçamento ({pricing.sheets} {pricing.sheets === 1 ? 'folha' : 'folhas'} × {copies}x)</span>
                  {showBreakdown ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                </button>
                <AnimatePresence>
                  {showBreakdown && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="pt-3 mt-3 border-t border-slate-200/70 dark:border-white/10 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                        <div className="flex justify-between">
                          <span>Impressão / Produção</span>
                          <span className="tabular-nums font-semibold">R$ {pricing.baseSubtotal.toFixed(2)}</span>
                        </div>
                        {pricing.bindingTotal > 0 && (
                          <div className="flex justify-between">
                            <span>Encadernação</span>
                            <span className="tabular-nums font-semibold">R$ {pricing.bindingTotal.toFixed(2)}</span>
                          </div>
                        )}
                        {pricing.finishingTotal > 0 && (
                          <div className="flex justify-between">
                            <span>Acabamentos</span>
                            <span className="tabular-nums font-semibold">R$ {pricing.finishingTotal.toFixed(2)}</span>
                          </div>
                        )}
                        {pricing.urgentFee > 0 && (
                          <div className="flex justify-between text-amber-600 dark:text-amber-400">
                            <span>Prioridade Urgente</span>
                            <span className="tabular-nums font-semibold">+ R$ {pricing.urgentFee.toFixed(2)}</span>
                          </div>
                        )}
                        {pricing.duplexDiscount > 0 && (
                          <div className="flex justify-between text-[#006c55] dark:text-emerald-400">
                            <span>Desconto Frente e Verso (5%)</span>
                            <span className="tabular-nums font-semibold">- R$ {pricing.duplexDiscount.toFixed(2)}</span>
                          </div>
                        )}
                        {pricing.promoDiscount > 0 && (
                          <div className="flex justify-between text-[#006c55] dark:text-emerald-400">
                            <span>Promoção da Gráfica ({pricing.promoPercentage}% OFF)</span>
                            <span className="tabular-nums font-semibold">- R$ {pricing.promoDiscount.toFixed(2)}</span>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200/70 dark:border-white/10 bg-white/80 dark:bg-slate-900/80 flex items-center justify-between gap-3 flex-shrink-0">
          {completedOrder ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setCompletedOrder(null);
                  setFile(null);
                  setPreviewUrl(null);
                  setDetectedPages(1);
                }}
                className="h-10 px-4 rounded-xl bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5"
              >
                <RotateCcw size={14} /> Novo Pedido
              </button>
              <button
                type="button"
                onClick={onClose}
                className="h-10 px-5 rounded-xl bg-[#006c55] hover:bg-[#005a46] text-white text-xs font-semibold"
              >
                Concluir
              </button>
            </>
          ) : (
            <>
              <div>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                  Total estimado
                </span>
                <span className="text-xl sm:text-2xl font-bold text-[#006c55] dark:text-emerald-400 tabular-nums">
                  R$ {pricing.total.toFixed(2).replace('.', ',')}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-10 px-4 rounded-xl bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 text-xs font-semibold hover:bg-slate-200 dark:hover:bg-white/15 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={!file || isSubmitting || !station.isOpen}
                  onClick={handleSubmit}
                  className="h-10 px-5 rounded-xl bg-[#006c55] hover:bg-[#005a46] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold shadow-lg shadow-[#006c55]/25 flex items-center gap-2 transition-all active:scale-95"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 size={15} className="animate-spin" />
                      Enviando...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={15} />
                      Enviar Pedido
                    </>
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
};

export default OrderConfiguratorModal;
