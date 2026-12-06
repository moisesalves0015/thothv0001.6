import React, { useState, useMemo, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import { useAuth } from '../../../contexts/AuthContext';
import { PrintService } from '../../../modules/print/print.service';
import { PrintChatService } from '../../../modules/print/print-chat.service';
import { PrintRequest, PrintRequestMessage } from '../../../types';
import {
  Printer,
  Clock,
  CheckCircle2,
  XCircle,
  Loader2,
  FileText,
  MoreHorizontal,
  Plus,
  X,
  QrCode,
  Download,
  RotateCcw,
  Settings2,
  AlertCircle,
  Archive,
  Inbox,
  Calculator,
  Info,
  MapPin,
  Upload,
  MessageCircle,
  Send,
  Copy
} from 'lucide-react';
import { PrinterService, PrinterStation } from '../../../modules/print/printer.service';
import { generatePrintReceiptPdf } from '../../../modules/print/print-receipt.pdf';
import KineticCard from '../../../components/shared/KineticCard';
import SwipeableCard from '../../../components/shared/SwipeableCard';
import { useMobileExpandFocus } from '../../../hooks/useMobileExpandFocus';
import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument } from 'pdf-lib';

// Configurando o worker do PDF.js
const PDF_WORKER_URL = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;
pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER_URL;

// Retiraremos o PRINTERS_CONFIG hardcoded para usar dados do Firestore

interface PrintHistoryBoxProps {
  className?: string;
}

const PrintHistoryBox: React.FC<PrintHistoryBoxProps> = ({ className }) => {
  const { user, userProfile } = useAuth();
  const isAdmin = userProfile?.role === 'admin';
  const [requests, setRequests] = useState<PrintRequest[]>([]);

  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [newModalStep, setNewModalStep] = useState<'config' | 'payment'>('config');
  const [selectedRequest, setSelectedRequest] = useState<PrintRequest | null>(null);
  const [swipedId, setSwipedId] = useState<string | null>(null);
  const [viewTab, setViewTab] = useState<'active' | 'archived'>('active');

  const [stations, setStations] = useState<PrinterStation[]>([]);
  const [selectedStationId, setSelectedStationId] = useState<string>('');
  const [paymentSubMethod, setPaymentSubMethod] = useState<'pix' | 'card'>('pix');
  const [isDetectingPages, setIsDetectingPages] = useState(false);

  const handleDownloadReceipt = async (req: PrintRequest, isCover = false) => {
    const matchedStation = stations.find(s => s.stationId === req.stationId);
    const result = generatePrintReceiptPdf(req, {
      customerName: userProfile?.fullName || userProfile?.displayName || user?.displayName || req.customerName || 'Estudante',
      customerEmail: user?.email || undefined,
      customerUsername: userProfile?.username || undefined,
      university: userProfile?.university || undefined,
      course: userProfile?.course || undefined,
      stationAddress: matchedStation?.address || undefined,
      queuePosition: req.status === 'pending' ? getQueuePosition(req) : undefined,
      isCover,
      isAdminFree: isAdmin && req.totalPrice === 0,
    });

    if (!isCover) {
      toast.success('Comprovante PDF baixado!');
    }
    return result;
  };

  // Form states for new print
  const [newFile, setNewFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [newPages, setNewPages] = useState('Todas');
  const [totalDetectedPages, setTotalDetectedPages] = useState<number>(0);
  const [newIsColor, setNewIsColor] = useState(false);
  const [newIsDuplex, setNewIsDuplex] = useState(false);
  const [newPaymentMethod, setNewPaymentMethod] = useState<'paid' | 'on_pickup'>('paid');
  const [newPriority, setNewPriority] = useState<'normal' | 'urgent'>('normal');

  // Chat states
  const [chatRequest, setChatRequest] = useState<PrintRequest | null>(null);
  const [chatMessages, setChatMessages] = useState<PrintRequestMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const [stationQueues, setStationQueues] = useState<Record<string, PrintRequest[]>>({});
  const chatMessagesEndRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user) return;
    const unsubOrders = PrintService.subscribeToUserRequests(user.uid, setRequests);
    const unsubStations = PrinterService.subscribeToStations(setStations);
    return () => {
      unsubOrders();
      unsubStations();
    };
  }, [user]);

  // Subscribe to chat messages when chat is open
  useEffect(() => {
    if (!chatRequest) return;
    const unsubMessages = PrintChatService.subscribeToMessages(chatRequest.id, setChatMessages);
    return () => unsubMessages();
  }, [chatRequest]);

  // Subscribe to unread counts for all requests
  useEffect(() => {
    if (!user || requests.length === 0) return;
    const unsubscribers = requests.map(req =>
      PrintChatService.subscribeToUnreadCount(req.id, user.uid, (count) => {
        setUnreadCounts(prev => ({ ...prev, [req.id]: count }));
      })
    );
    return () => unsubscribers.forEach(unsub => unsub());
  }, [user, requests]);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    chatMessagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  // Subscribe to all pending requests for each station (to calculate queue positions)
  useEffect(() => {
    if (requests.length === 0) return;

    // Get unique station IDs from user's requests
    const stationIds = [...new Set(requests.map(r => r.stationId).filter((id): id is string => !!id))];
    console.log('[PrintHistoryBox] Subscribing to station queues:', stationIds);

    const unsubscribers = stationIds.map((stationId: string) =>
      PrintService.subscribeToStationPendingRequests(stationId, (stationRequests) => {
        console.log(`[PrintHistoryBox] Station ${stationId} queue updated:`, stationRequests.length, 'requests');
        console.log(`[PrintHistoryBox] Queue details:`, stationRequests.map(r => ({
          id: r.id,
          customerId: r.customerId,
          customerName: r.customerName,
          fileName: r.fileName,
          status: r.status,
          archived: r.archived,
          timestamp: r.timestamp,
          date: new Date(r.timestamp).toLocaleString('pt-BR')
        })));
        setStationQueues(prev => ({ ...prev, [stationId]: stationRequests }));
      })
    );

    return () => unsubscribers.forEach(unsub => unsub());
  }, [requests]);

  const selectedStation = useMemo(() =>
    stations.find(s => s.stationId === selectedStationId) || null
    , [stations, selectedStationId]);

  const getQueuePosition = (req: PrintRequest): number => {
    if (req.status !== 'pending') return 0;

    // Use the global station queue if available
    const queueData = stationQueues[req.stationId];

    console.log(`[PrintHistoryBox] getQueuePosition called for ${req.id}:`, {
      stationId: req.stationId,
      hasQueueData: !!queueData,
      queueDataLength: queueData?.length,
      stationQueuesKeys: Object.keys(stationQueues)
    });

    if (!queueData) {
      console.warn(`[PrintHistoryBox] No queue data for station ${req.stationId}, using fallback`);
      // Fallback: calculate based on user's own requests
      const fallbackPosition = PrintService.calculateQueuePosition(requests, req);
      console.log(`[PrintHistoryBox] Fallback position for ${req.id}:`, fallbackPosition);
      return fallbackPosition;
    }

    const position = PrintService.calculateQueuePosition(queueData, req);
    console.log(`[PrintHistoryBox] Queue position for ${req.id}:`, position, 'out of', queueData.length);
    return position;
  };

  const handleSendMessage = async () => {
    if (!chatInput.trim() || !chatRequest) return;
    try {
      await PrintChatService.sendMessage(chatRequest.id, chatInput, 'customer');
      setChatInput('');
    } catch (error) {
      console.error('Erro ao enviar mensagem:', error);
    }
  };

  const parsePageCount = (pageStr: string): number => {
    if (pageStr.toLowerCase().trim() === 'todas') return totalDetectedPages;
    try {
      const parts = pageStr.split(',').map(p => p.trim());
      let count = 0;
      parts.forEach(part => {
        if (part.includes('-')) {
          const [start, end] = part.split('-').map(Number);
          if (!isNaN(start) && !isNaN(end)) count += (end - start + 1);
        } else {
          if (!isNaN(Number(part)) && part !== '') count += 1;
        }
      });
      return count || 1;
    } catch {
      return totalDetectedPages || 1;
    }
  };

  // Efeito para detectar páginas do PDF
  useEffect(() => {
    if (!newFile) {
      setTotalDetectedPages(0);
      return;
    }

    const detectPages = async () => {
      setIsDetectingPages(true);
      if (newFile.type === 'application/pdf') {
        try {
          console.log("[PrintBox] Detectando páginas...");
          const arrayBuffer = await newFile.arrayBuffer();
          const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
          const pdf = await loadingTask.promise;
          setTotalDetectedPages(pdf.numPages);
          console.log("[PrintBox] Sucesso:", pdf.numPages, "páginas.");
        } catch (error) {
          console.error("Erro ao ler PDF:", error);
          setTotalDetectedPages(1);
        }
      } else {
        setTotalDetectedPages(1);
      }
      setIsDetectingPages(false);
    };

    detectPages();
  }, [newFile]);

  const currentPricing = useMemo(() => {
    if (!selectedStation) return { total: 0, unitPrice: 0, pageCount: 0, subtotal: 0, discount: 0, surcharge: 0 };

    const pageCount = parsePageCount(newPages);

    if (isAdmin) {
      return { total: 0, unitPrice: 0, pageCount, subtotal: 0, discount: 0, surcharge: 0 };
    }

    const unitPrice = newIsColor
      ? (selectedStation.prices?.color ?? 1.00)
      : (selectedStation.prices?.pb ?? 0.15);
    const subtotal = unitPrice * pageCount;
    let discount = 0;
    if (newIsDuplex) discount = subtotal * 0.05;
    let surcharge = 0;
    if (newPriority === 'urgent') surcharge = 2.00;
    const total = subtotal - discount + surcharge;
    return { total, unitPrice, pageCount, subtotal, discount, surcharge };
  }, [selectedStation, newIsColor, newPages, newIsDuplex, newPriority, isAdmin, totalDetectedPages]);

  const handleAddRequest = async () => {
    if (!newFile || !user || !selectedStation) return;
    setIsUploading(true);
    try {
      let finalFile: File | Blob = newFile;
      const generatedPickupCode = Math.floor(1000 + Math.random() * 9000).toString();

      // Se for PDF, anexamos a folha de rosto/comprovante como 1ª página
      if (newFile.type === 'application/pdf') {
        try {
          console.log("[PrintBox] Mesclando capa ao PDF...");
          const coverArrayBuffer = await handleDownloadReceipt({
            id: 'PREVIEW',
            fileName: newFile.name,
            printerName: selectedStation.name,
            timestamp: Date.now(),
            pages: newPages === 'Todas' ? `${totalDetectedPages}` : newPages,
            totalPrice: currentPricing.total,
            paymentMethod: newPaymentMethod,
            priority: newPriority,
            isColor: newIsColor,
            isDuplex: newIsDuplex,
            status: 'pending',
            archived: false,
            pickupCode: generatedPickupCode,
            stationId: selectedStation.stationId,
            stationOwnerEmail: selectedStation.ownerEmail,
            customerId: user.uid
          }, true);

          if (coverArrayBuffer instanceof ArrayBuffer) {
            const pdfDoc = await PDFDocument.create();
            const coverDoc = await PDFDocument.load(coverArrayBuffer);
            const userDoc = await PDFDocument.load(await newFile.arrayBuffer(), { ignoreEncryption: true });

            const [coverPage] = await pdfDoc.copyPages(coverDoc, [0]);
            pdfDoc.addPage(coverPage);

            const userPages = await pdfDoc.copyPages(userDoc, userDoc.getPageIndices());
            userPages.forEach(p => pdfDoc.addPage(p));

            const mergedPdfBytes = await pdfDoc.save();
            finalFile = new File([mergedPdfBytes.slice(0)], newFile.name, { type: 'application/pdf' });
            console.log("[PrintBox] PDF mesclado com sucesso como arquivo:", (finalFile as File).name);
          }
        } catch (mergeError) {
          console.error("Erro ao mesclar PDF, enviando original:", mergeError);
        }
      }

      const fileUrl = await PrintService.uploadFile(finalFile as File);
      const orderData = {
        fileName: newFile.name,
        fileUrl,
        printerName: selectedStation.name,
        stationId: selectedStation.stationId,
        stationOwnerEmail: selectedStation.ownerEmail.trim().toLowerCase(),
        pages: newPages === 'Todas' ? `${totalDetectedPages}` : newPages,
        isColor: newIsColor,
        isDuplex: newIsDuplex,
        paymentMethod: newPaymentMethod,
        priority: newPriority,
        totalPrice: currentPricing.total,
        pickupCode: generatedPickupCode
      };

      await PrintService.createRequest(orderData);
      setIsNewModalOpen(false);
      setNewModalStep('config');
      setNewFile(null);
    } catch (error) {
      console.error("Erro ao criar pedido de impressão:", error);
      alert("Erro ao enviar pedido.");
    } finally {
      setIsUploading(false);
    }
  };

  const toggleArchive = async (id: string, currentArchived: boolean) => {
    try {
      await PrintService.toggleArchive(id, !currentArchived);
      setSwipedId(null);
    } catch (error) {
      console.error("Erro ao arquivar/restaurar pedido:", error);
    }
  };

  const getStatusConfig = (status: PrintRequest['status']) => {
    switch (status) {
      case 'ready':
        return { icon: <CheckCircle2 size={12} />, text: 'Pronto', class: 'bg-emerald-500/10 text-emerald-600 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-400 dark:border-emerald-500/30' };
      case 'printing':
        return { icon: <Loader2 size={12} className="animate-spin" />, text: 'Imprimindo', class: 'bg-blue-500/10 text-blue-600 border-blue-200 dark:bg-blue-500/20 dark:text-blue-400 dark:border-blue-500/30' };
      case 'cancelled':
        return { icon: <XCircle size={12} />, text: 'Cancelado', class: 'bg-red-500/10 text-red-600 border-red-200 dark:bg-red-500/20 dark:text-red-400 dark:border-red-500/30' };
      default:
        return { icon: <Clock size={12} />, text: 'Fila', class: 'bg-amber-500/10 text-amber-600 border-amber-200 dark:bg-amber-500/20 dark:text-amber-400 dark:border-amber-500/30' };
    }
  };

  const filteredRequests = requests
    .filter(r => viewTab === 'active' ? !r.archived : r.archived)
    .sort((a, b) => {
      // Sort pending orders by priority first, then timestamp
      if (a.status === 'pending' && b.status === 'pending') {
        // Urgent orders come first
        if (a.priority === 'urgent' && b.priority !== 'urgent') return -1;
        if (a.priority !== 'urgent' && b.priority === 'urgent') return 1;
        // Within same priority, oldest first (1st in queue)
        return a.timestamp - b.timestamp;
      }
      // Keep other statuses in original order (newest first)
      return b.timestamp - a.timestamp;
    });

  const isOverlayOpen = isNewModalOpen || !!selectedRequest || !!chatRequest;
  const { containerRef, mobileExpandedStyle } = useMobileExpandFocus<HTMLDivElement>(isOverlayOpen, {
    expandedHeight: 'min(78dvh, 610px)',
  });

  return (
    <div
      ref={containerRef}
      style={mobileExpandedStyle}
      className={`w-full lg:w-[315px] liquid-glass rounded-[24px] flex flex-col shadow-lg relative overflow-hidden border border-white/40 dark:border-white/10 group transition-[height] duration-300 ease-out ${className || 'h-auto lg:h-[345px]'}`}
    >
      {/* Header Padronizado */}
      <div className="flex flex-col px-3 pt-3 pb-1.5 flex-shrink-0 z-10">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col">
            <h3 className="text-[17px] font-semibold text-slate-900 dark:text-white tracking-[-0.02em] leading-none">Impressões</h3>
            <span className="text-[9.5px] uppercase tracking-[0.22em] font-medium text-[#006c55] dark:text-emerald-400 mt-1">
              gestão de arquivos
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setIsNewModalOpen(true)}
              className="w-8 h-8 rounded-full bg-white/75 dark:bg-slate-800/75 text-slate-600 dark:text-slate-300 hover:text-[#006c55] dark:hover:text-emerald-400 hover:bg-white dark:hover:bg-slate-700 transition-all border border-slate-200/70 dark:border-white/10 shadow-sm active:scale-95 flex items-center justify-center"
              title="Nova Impressão"
            >
              <Plus size={16} strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Tabs Control - Atualizado para Ícones */}
        <div className="flex items-center gap-4 mt-1.5 pb-0.5 border-b border-slate-200/60 dark:border-white/10">
          <button
            onClick={() => setViewTab('active')}
            className={`flex items-center gap-1 pb-1 transition-all ${viewTab === 'active' ? 'text-[#006c55] dark:text-emerald-400 border-b border-[#006c55] dark:border-emerald-400' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'}`}
          >
            <Inbox size={13} strokeWidth={1.75} />
            <span className="text-[11px] font-medium tracking-wider tabular-nums">({requests.filter(r => !r.archived).length})</span>
          </button>
          <button
            onClick={() => setViewTab('archived')}
            className={`flex items-center gap-1 pb-1 transition-all ${viewTab === 'archived' ? 'text-[#006c55] dark:text-emerald-400 border-b border-[#006c55] dark:border-emerald-400' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'}`}
          >
            <Archive size={13} strokeWidth={1.75} />
            <span className="text-[11px] font-medium tracking-wider tabular-nums">({requests.filter(r => r.archived).length})</span>
          </button>
        </div>
      </div>

      {/* Lista de Pedidos */}
      <div
        ref={listRef}
        className="relative flex-1 overflow-y-auto no-scrollbar px-3 pb-3 pt-1 space-y-1.5"
      >
        {filteredRequests.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center opacity-50 py-4 text-slate-600 dark:text-slate-400">
            {viewTab === 'active' ? <Inbox size={28} /> : <Archive size={28} />}
            <span className="text-[10px] font-bold uppercase tracking-widest mt-1.5">Nenhum registro</span>
          </div>
        ) : (
          filteredRequests.map((req, idx) => {
            const config = getStatusConfig(req.status);
            const isSwiped = swipedId === req.id;
            const statusDot =
              req.status === 'ready'
                ? 'bg-emerald-500'
                : req.status === 'printing'
                  ? 'bg-blue-500 animate-pulse'
                  : req.status === 'cancelled'
                    ? 'bg-rose-500'
                    : 'bg-amber-400';

            return (
              <KineticCard
                key={req.id}
                scrollContainerRef={listRef}
                axis="y"
                index={idx}
                accent="emerald"
                layoutAnimate
                className="rounded-2xl"
              >
                <SwipeableCard
                  isOpen={isSwiped}
                  onOpenChange={(open) => setSwipedId(open ? req.id : null)}
                  trayWidth={168}
                  tray={
                    <>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedRequest(req);
                          setSwipedId(null);
                        }}
                        className="flex flex-col items-center justify-center gap-0.5 w-9 h-11 rounded-xl text-white/90 hover:bg-white/15 transition-colors"
                        title="Ver código de retirada"
                      >
                        <QrCode size={13} className="text-emerald-400" />
                        <span className="text-[8px] font-semibold">Código</span>
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setChatRequest(req);
                          setSwipedId(null);
                        }}
                        className="relative flex flex-col items-center justify-center gap-0.5 w-9 h-11 rounded-xl text-white/90 hover:bg-white/15 transition-colors"
                        title="Chat com gráfica"
                      >
                        <MessageCircle size={13} className="text-sky-300" />
                        <span className="text-[8px] font-semibold">Chat</span>
                        {unreadCounts[req.id] > 0 && (
                          <span className="absolute top-1 right-1 w-3.5 h-3.5 bg-rose-500 text-white text-[8px] font-bold rounded-full flex items-center justify-center">
                            {unreadCounts[req.id]}
                          </span>
                        )}
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDownloadReceipt(req);
                          setSwipedId(null);
                        }}
                        className="flex flex-col items-center justify-center gap-0.5 w-9 h-11 rounded-xl text-white/90 hover:bg-white/15 transition-colors"
                        title="Baixar comprovante PDF"
                      >
                        <Download size={13} className="text-white" />
                        <span className="text-[8px] font-semibold">PDF</span>
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleArchive(req.id, !!req.archived);
                        }}
                        className="flex flex-col items-center justify-center gap-0.5 w-9 h-11 rounded-xl text-white/90 hover:bg-white/15 transition-colors"
                        title={req.archived ? 'Restaurar' : 'Arquivar'}
                      >
                        <Archive size={13} className="text-amber-300" />
                        <span className="text-[8px] font-semibold">{req.archived ? 'Rest.' : 'Arq.'}</span>
                      </button>
                    </>
                  }
                >
                  <div
                    onClick={() => {
                      if (isSwiped) {
                        setSwipedId(null);
                        return;
                      }
                      setSelectedRequest(req);
                    }}
                    className={`thoth-card-surface relative p-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-white/[0.1] hover:border-slate-300 dark:hover:border-white/20 transition-colors group/card cursor-pointer ${req.archived ? 'grayscale-[0.4]' : ''}`}
                  >
                    <div className="flex items-start gap-2.5">
                      <div
                        className="w-8 h-8 rounded-xl bg-slate-100/90 dark:bg-white/[0.06] border border-slate-200/60 dark:border-white/[0.08] flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer group-hover/card:bg-[#006c55]/10 group-hover/card:text-[#006c55] dark:group-hover/card:text-emerald-400 group-hover/card:border-[#006c55]/25 transition-all duration-300 flex-shrink-0"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedRequest(req);
                        }}
                      >
                        <FileText size={15} strokeWidth={1.9} />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <h4
                            className="text-[12.5px] font-semibold tracking-[-0.015em] text-slate-900 dark:text-white truncate cursor-pointer group-hover/card:text-[#006c55] dark:group-hover/card:text-emerald-400 transition-colors"
                          >
                            {req.fileName}
                          </h4>
                          <span className="text-[12px] font-semibold tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                            R$ {req.totalPrice.toFixed(2)}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-1 mt-0.5">
                          <p className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 truncate">
                            {req.printerName} · {req.pages}
                          </p>

                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setSwipedId(isSwiped ? null : req.id);
                            }}
                            className={`w-5 h-5 rounded-full flex items-center justify-center transition-colors flex-shrink-0 ${isSwiped ? 'bg-[#006c55] text-white' : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'}`}
                            title="Abrir ações rápidas"
                          >
                            <MoreHorizontal size={13} />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Rodapé estilo recibo minimalista */}
                    <div className="mt-2 pt-1.5 border-t border-dashed border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-1.5 overflow-hidden">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-100/90 dark:bg-white/[0.06] text-[10px] font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap">
                          <span className={`w-1.5 h-1.5 rounded-full ${statusDot}`} />
                          {config.text}
                          {req.status === 'pending' && (
                            <span className="text-slate-500 dark:text-slate-400 tabular-nums">· {getQueuePosition(req)}º</span>
                          )}
                        </span>

                        {req.priority === 'urgent' && (
                          <span className="text-[9.5px] font-semibold bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-1.5 py-0.5 rounded-full whitespace-nowrap">
                            Urgente
                          </span>
                        )}
                      </div>

                      <span className={`text-[10px] font-medium whitespace-nowrap ${req.paymentMethod === 'paid' ? 'text-[#006c55] dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}`}>
                        {req.paymentMethod === 'paid' ? 'Pago' : 'Balcão'}
                      </span>
                    </div>
                  </div>
                </SwipeableCard>
              </KineticCard>
            );
          })
        )}
      </div>

      {/* Modais de Impressão */}
      <AnimatePresence>
        {isNewModalOpen && (
          <motion.div
            key="print-new-modal"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            className="absolute inset-0 z-[60] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl p-3.5 flex flex-col"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b border-slate-200/70 dark:border-white/10">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-400/25 text-[#006c55] dark:text-emerald-400 flex items-center justify-center flex-shrink-0">
                  <Printer size={13} />
                </div>
                <div className="flex flex-col min-w-0">
                  <h4 className="text-[14.5px] font-bold text-slate-900 dark:text-white tracking-[-0.015em] leading-tight truncate">
                    {newModalStep === 'config' ? 'Nova Impressão' : 'Pagamento'}
                  </h4>
                  <span className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-[#006c55] dark:text-emerald-400">
                    {newPaymentMethod === 'paid' && !isAdmin
                      ? (newModalStep === 'config' ? 'etapa 1 de 2' : 'etapa 2 de 2')
                      : 'configurar pedido'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (newModalStep === 'payment') setNewModalStep('config');
                  else setIsNewModalOpen(false);
                }}
                className="w-7 h-7 rounded-full bg-slate-100/90 dark:bg-white/10 text-slate-500 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/15 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition-all active:scale-95 flex-shrink-0"
                title={newModalStep === 'payment' ? 'Voltar para configurações' : 'Fechar'}
              >
                {newModalStep === 'payment' ? <RotateCcw size={13} /> : <X size={15} />}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto no-scrollbar space-y-2.5 pb-1">
              {newModalStep === 'config' ? (
                <>
                  {/* Seletor de Arquivo */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400 ml-0.5">
                      Documento
                    </label>
                    <div className="relative">
                      <input
                        type="file"
                        onChange={(e) => setNewFile(e.target.files?.[0] || null)}
                        className="hidden"
                        id="print-upload"
                        accept=".pdf,.doc,.docx"
                      />
                      <label
                        htmlFor="print-upload"
                        className={`w-full h-11 px-3 rounded-xl border border-dashed flex items-center justify-between gap-2 cursor-pointer transition-all group/drop ${
                          newFile
                            ? 'bg-emerald-50/60 dark:bg-emerald-500/10 border-[#006c55]/50 dark:border-emerald-400/40'
                            : 'bg-slate-50/90 dark:bg-slate-800/60 border-slate-300 dark:border-white/15 hover:border-[#006c55] dark:hover:border-emerald-400 hover:bg-emerald-50/30 dark:hover:bg-emerald-500/10'
                        }`}
                      >
                        {newFile ? (
                          <>
                            <div className="flex items-center gap-2 min-w-0">
                              <FileText size={15} className="text-[#006c55] dark:text-emerald-400 flex-shrink-0" />
                              <span className="text-[12px] font-semibold text-slate-800 dark:text-slate-100 truncate">
                                {newFile.name}
                              </span>
                            </div>
                            <span className="text-[10px] font-semibold text-[#006c55] dark:text-emerald-300 bg-white/90 dark:bg-slate-900/70 border border-emerald-200/70 dark:border-emerald-400/25 px-1.5 py-0.5 rounded-full flex-shrink-0 tabular-nums">
                              {isDetectingPages ? '...' : `${totalDetectedPages || 1}p`}
                            </span>
                          </>
                        ) : (
                          <div className="w-full flex items-center justify-center gap-2">
                            <Upload size={14} className="text-slate-400 dark:text-slate-400 group-hover/drop:text-[#006c55] dark:group-hover/drop:text-emerald-400 transition-colors" />
                            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-300 group-hover/drop:text-[#006c55] dark:group-hover/drop:text-emerald-400 transition-colors">
                              Selecionar PDF ou DOCX
                            </span>
                          </div>
                        )}
                      </label>
                    </div>
                  </div>

                  {/* Gráfica & Páginas */}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400 ml-0.5">
                        Gráfica
                      </label>
                      <select
                        className="w-full h-9 px-2.5 bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200/80 dark:border-white/10 rounded-xl text-[12px] font-semibold text-slate-800 dark:text-slate-100 outline-none focus:bg-white dark:focus:bg-slate-800 focus:border-[#006c55] dark:focus:border-emerald-400 transition-all"
                        value={selectedStationId}
                        onChange={(e) => setSelectedStationId(e.target.value)}
                      >
                        <option value="">Selecione...</option>
                        {stations.map(s => (
                          <option key={s.id} value={s.stationId}>
                            {s.name} {!s.isOpen && '(Fechada)'}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400 ml-0.5">
                        Páginas
                      </label>
                      <input
                        type="text"
                        placeholder="Todas ou 1-5"
                        className="w-full h-9 px-2.5 bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200/80 dark:border-white/10 rounded-xl text-[12px] font-semibold text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:bg-white dark:focus:bg-slate-800 focus:border-[#006c55] dark:focus:border-emerald-400 transition-all"
                        value={newPages}
                        onChange={(e) => setNewPages(e.target.value)}
                      />
                    </div>
                  </div>

                  {/* Pagamento & Prioridade */}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400 ml-0.5">
                        Pagamento
                      </label>
                      <select
                        className="w-full h-9 px-2.5 bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200/80 dark:border-white/10 rounded-xl text-[12px] font-semibold text-slate-800 dark:text-slate-100 outline-none focus:bg-white dark:focus:bg-slate-800 focus:border-[#006c55] dark:focus:border-emerald-400 transition-all"
                        value={newPaymentMethod}
                        onChange={(e) => setNewPaymentMethod(e.target.value as any)}
                      >
                        <option value="paid">Pagar Agora</option>
                        <option value="on_pickup">Na Retirada</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400 ml-0.5">
                        Prioridade
                      </label>
                      <select
                        className="w-full h-9 px-2.5 bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200/80 dark:border-white/10 rounded-xl text-[12px] font-semibold text-slate-800 dark:text-slate-100 outline-none focus:bg-white dark:focus:bg-slate-800 focus:border-[#006c55] dark:focus:border-emerald-400 transition-all"
                        value={newPriority}
                        onChange={(e) => setNewPriority(e.target.value as any)}
                      >
                        <option value="normal">Normal</option>
                        <option value="urgent">Urgente (+R$ 2)</option>
                      </select>
                    </div>
                  </div>

                  {/* Acabamento: pills explícitas */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400 ml-0.5">
                      Acabamento
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setNewIsColor(!newIsColor)}
                        className={`h-8 px-2.5 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-95 ${
                          newIsColor
                            ? 'bg-blue-50 dark:bg-blue-500/20 border-blue-500/60 dark:border-blue-400/50 text-blue-700 dark:text-blue-300'
                            : 'bg-slate-50/90 dark:bg-slate-800/70 border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
                        }`}
                      >
                        <Settings2 size={12} />
                        <span>{newIsColor ? 'Colorido' : 'Preto e Branco'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setNewIsDuplex(!newIsDuplex)}
                        className={`h-8 px-2.5 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-95 ${
                          newIsDuplex
                            ? 'bg-emerald-50 dark:bg-emerald-500/20 border-[#006c55]/60 dark:border-emerald-400/50 text-[#006c55] dark:text-emerald-300'
                            : 'bg-slate-50/90 dark:bg-slate-800/70 border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
                        }`}
                      >
                        <RotateCcw size={12} className="rotate-90" />
                        <span>{newIsDuplex ? 'Frente/Verso -5%' : 'Apenas Frente'}</span>
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="space-y-2.5">
                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400 ml-0.5">
                      Método de Pagamento
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPaymentSubMethod('pix')}
                        className={`h-9 rounded-xl text-[11.5px] font-semibold transition-all flex items-center justify-center gap-1.5 border active:scale-95 ${
                          paymentSubMethod === 'pix'
                            ? 'bg-[#006c55] dark:bg-emerald-500 border-[#006c55] dark:border-emerald-500 text-white dark:text-slate-950 shadow-sm'
                            : 'bg-slate-50/90 dark:bg-slate-800/70 border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <QrCode size={14} /> Pix
                      </button>
                      <button
                        type="button"
                        onClick={() => setPaymentSubMethod('card')}
                        className={`h-9 rounded-xl text-[11.5px] font-semibold transition-all flex items-center justify-center gap-1.5 border active:scale-95 ${
                          paymentSubMethod === 'card'
                            ? 'bg-[#006c55] dark:bg-emerald-500 border-[#006c55] dark:border-emerald-500 text-white dark:text-slate-950 shadow-sm'
                            : 'bg-slate-50/90 dark:bg-slate-800/70 border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <FileText size={14} /> Cartão
                      </button>
                    </div>
                  </div>

                  {paymentSubMethod === 'pix' && (
                    <div className="p-3 bg-slate-50/90 dark:bg-slate-800/60 rounded-2xl border border-slate-200/70 dark:border-white/10 flex flex-col items-center">
                      <div className="w-28 h-28 bg-white p-1.5 rounded-xl border border-slate-200/70 shadow-sm mb-2 flex items-center justify-center">
                        <QrCode size={102} className="text-slate-900" />
                      </div>
                      <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                        Escaneie ou copie o código Pix
                      </p>
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText('00020126580014br.gov.bcb.pix013689f0a2d4-1234-5678-90ab-cdef12345678');
                          toast.success('Código Pix copiado!');
                        }}
                        className="w-full bg-white dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-[10px] font-mono text-slate-600 dark:text-slate-300 hover:border-[#006c55] dark:hover:border-emerald-400 transition-colors"
                      >
                        <span className="truncate">00020126580014br.gov.bcb.pix013689f0a2d4...</span>
                        <Copy size={12} className="text-[#006c55] dark:text-emerald-400 flex-shrink-0" />
                      </button>
                    </div>
                  )}

                  {paymentSubMethod === 'card' && (
                    <div className="p-3 bg-slate-50/90 dark:bg-slate-800/60 rounded-2xl border border-slate-200/70 dark:border-white/10">
                      <p className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 text-center">
                        Integração com cartão em breve
                      </p>
                      <div className="mt-2.5 space-y-2 opacity-50 pointer-events-none">
                        <div className="h-8 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-white/10" />
                        <div className="grid grid-cols-2 gap-2">
                          <div className="h-8 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-white/10" />
                          <div className="h-8 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-white/10" />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Resumo de Custos estilo recibo */}
              <div className="p-2.5 bg-slate-50/90 dark:bg-slate-800/50 border border-dashed border-slate-300/80 dark:border-white/15 rounded-xl">
                <div className="flex items-center gap-1.5 mb-1.5">
                  <Calculator size={12} className="text-[#006c55] dark:text-emerald-400" />
                  <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#006c55] dark:text-emerald-400">
                    Resumo de Custos
                  </span>
                </div>
                <div className="space-y-1 tabular-nums">
                  <div className="flex justify-between text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    <span>Subtotal ({isDetectingPages ? 'Calculando...' : `${currentPricing.pageCount} pág.`})</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                      {isDetectingPages ? '--' : `R$ ${currentPricing.subtotal.toFixed(2)}`}
                    </span>
                  </div>
                  {currentPricing.discount > 0 && (
                    <div className="flex justify-between text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                      <span>Desconto Frente/Verso (5%)</span>
                      <span>- R$ {currentPricing.discount.toFixed(2)}</span>
                    </div>
                  )}
                  {currentPricing.surcharge > 0 && (
                    <div className="flex justify-between text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                      <span>Taxa Prioridade Urgente</span>
                      <span>+ R$ {currentPricing.surcharge.toFixed(2)}</span>
                    </div>
                  )}
                  {isAdmin && (
                    <div className="pt-1 mt-1 border-t border-slate-200/80 dark:border-white/10 flex justify-between text-[11px] font-semibold text-[#006c55] dark:text-emerald-400">
                      <span>Isenção Administrativa</span>
                      <span>100% OFF</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Footer Total & CTA */}
            <div className="mt-2 pt-2.5 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-3">
              <div className="flex flex-col">
                <span className="text-[9.5px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-[0.12em]">
                  Total
                </span>
                <span className="text-[15px] font-bold text-slate-900 dark:text-white tabular-nums leading-tight">
                  R$ {currentPricing.total.toFixed(2)}
                </span>
              </div>

              {newModalStep === 'config' && newPaymentMethod === 'paid' && !isAdmin ? (
                <button
                  type="button"
                  onClick={() => setNewModalStep('payment')}
                  disabled={!newFile || !selectedStation}
                  className="flex-1 h-9 bg-[#006c55] hover:bg-[#005a46] dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 rounded-xl text-[12px] font-semibold shadow-md shadow-[#006c55]/20 dark:shadow-emerald-500/20 transition-all active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
                >
                  Continuar para Pix
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleAddRequest}
                  disabled={!newFile || !selectedStation || isUploading}
                  className="flex-1 h-9 bg-[#006c55] hover:bg-[#005a46] dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 rounded-xl text-[12px] font-semibold shadow-md shadow-[#006c55]/20 dark:shadow-emerald-500/20 transition-all active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
                >
                  {isUploading ? <Loader2 size={14} className="animate-spin" /> : 'Confirmar Pedido'}
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal: Checkout de Retirada */}
      <AnimatePresence>
        {selectedRequest && (
          <motion.div
            key="print-checkout-modal"
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            className="absolute inset-0 z-[65] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl p-3.5 flex flex-col"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b border-slate-200/70 dark:border-white/10">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#006c55] dark:text-emerald-400 truncate">
                  Retirada
                </span>
                {(() => {
                  const statusCfg = getStatusConfig(selectedRequest.status);
                  const dotClass =
                    selectedRequest.status === 'ready'
                      ? 'bg-emerald-500'
                      : selectedRequest.status === 'printing'
                        ? 'bg-blue-500 animate-pulse'
                        : selectedRequest.status === 'cancelled'
                          ? 'bg-rose-500'
                          : 'bg-amber-500';
                  return (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100/90 dark:bg-white/10 border border-slate-200/70 dark:border-white/10 text-[10px] font-semibold text-slate-700 dark:text-slate-200">
                      <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
                      <span>{statusCfg.label}</span>
                    </span>
                  );
                })()}
              </div>
              <button
                type="button"
                onClick={() => setSelectedRequest(null)}
                className="w-7 h-7 rounded-full bg-slate-100/90 dark:bg-white/10 text-slate-500 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/15 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition-all active:scale-95 flex-shrink-0"
                title="Fechar"
              >
                <X size={15} />
              </button>
            </div>

            {/* Pickup Code Hero */}
            <div className="flex flex-col items-center text-center mb-3">
              <div className="w-full py-2.5 px-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-[#006c55]/25 dark:border-emerald-400/25 flex flex-col items-center justify-center">
                <span className="text-[9.5px] font-semibold uppercase tracking-[0.22em] text-[#006c55]/80 dark:text-emerald-300/80 mb-0.5">
                  Código de Retirada
                </span>
                <div className="text-[28px] font-bold font-mono text-[#006c55] dark:text-emerald-300 tracking-[0.26em] pl-[0.26em] leading-none">
                  {selectedRequest.pickupCode || '----'}
                </div>
              </div>
            </div>

            {/* Receipt Details */}
            <div className="space-y-1.5 flex-1 overflow-y-auto no-scrollbar">
              {[
                { label: 'Arquivo', value: selectedRequest.fileName },
                { label: 'Gráfica', value: selectedRequest.printerName || 'Unidade Parceira' },
                {
                  label: 'Especificações',
                  value: `${selectedRequest.isColor ? 'Colorido' : 'P&B'} · ${selectedRequest.isDuplex ? 'Frente/Verso' : 'Simples'}`
                },
                {
                  label: 'Data/Hora',
                  value: new Date(selectedRequest.timestamp).toLocaleString('pt-BR', {
                    day: '2-digit',
                    month: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit'
                  })
                },
                { label: 'Valor', value: `R$ ${selectedRequest.totalPrice.toFixed(2)}`, success: true }
              ].map((item, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between gap-2 text-[11.5px] border-b border-dashed border-slate-200/80 dark:border-white/10 pb-1.5 last:border-b-0"
                >
                  <span className="font-medium text-slate-500 dark:text-slate-400 flex-shrink-0">{item.label}</span>
                  <span
                    className={`font-semibold truncate text-right tabular-nums ${
                      item.success
                        ? 'text-[#006c55] dark:text-emerald-400'
                        : 'text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    {item.value}
                  </span>
                </div>
              ))}
            </div>

            {/* Action Strip */}
            <div className="flex items-center gap-1.5 pt-2.5 mt-1 border-t border-slate-200/70 dark:border-white/10">
              <button
                type="button"
                onClick={() => handleDownloadReceipt(selectedRequest)}
                className="flex-1 h-8 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[10.5px] font-semibold flex items-center justify-center gap-1 hover:opacity-90 transition-all active:scale-95"
                title="Baixar comprovante em PDF"
              >
                <Download size={11} /> PDF
              </button>
              {selectedRequest.pickupCode && (
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(selectedRequest.pickupCode || '');
                    toast.success('Código copiado!');
                  }}
                  className="flex-1 h-8 rounded-xl bg-slate-100/90 dark:bg-white/10 text-slate-700 dark:text-slate-200 text-[10.5px] font-semibold flex items-center justify-center gap-1 hover:bg-slate-200 dark:hover:bg-white/15 transition-all active:scale-95"
                >
                  <Copy size={11} /> Copiar
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSelectedStationId(selectedRequest.stationId);
                  setNewIsColor(selectedRequest.isColor);
                  setNewIsDuplex(selectedRequest.isDuplex);
                  setNewPages(selectedRequest.pages);
                  setSelectedRequest(null);
                  setIsNewModalOpen(true);
                }}
                className="flex-1 h-8 rounded-xl bg-emerald-50/90 dark:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-400/25 text-[#006c55] dark:text-emerald-300 text-[10.5px] font-semibold flex items-center justify-center gap-1 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 transition-all active:scale-95"
              >
                <RotateCcw size={11} /> Repetir
              </button>
              {selectedRequest.status === 'pending' && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await PrintService.updateStatus(selectedRequest.id, 'cancelled');
                      setSelectedRequest(null);
                    } catch (error) {
                      console.error('Erro ao cancelar pedido:', error);
                    }
                  }}
                  className="flex-1 h-8 rounded-xl bg-rose-50/90 dark:bg-rose-500/15 border border-rose-200/70 dark:border-rose-400/25 text-rose-600 dark:text-rose-400 text-[10.5px] font-semibold flex items-center justify-center gap-1 hover:bg-rose-100 dark:hover:bg-rose-500/25 transition-all active:scale-95"
                >
                  <X size={11} /> Cancelar
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal de Chat */}
      <AnimatePresence>
        {chatRequest && (
          <motion.div
            key="print-chat-modal"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            className="absolute inset-0 z-[70] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl p-3.5 flex flex-col"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-200/70 dark:border-white/10">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-400/25 text-[#006c55] dark:text-emerald-400 flex items-center justify-center flex-shrink-0">
                  <MessageCircle size={13} />
                </div>
                <div className="flex flex-col min-w-0">
                  <h4 className="text-[13.5px] font-bold text-slate-900 dark:text-white tracking-[-0.015em] leading-tight truncate">
                    {chatRequest.printerName}
                  </h4>
                  <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    {chatRequest.fileName}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setChatRequest(null)}
                className="w-7 h-7 rounded-full bg-slate-100/90 dark:bg-white/10 text-slate-500 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/15 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition-all active:scale-95 flex-shrink-0"
                title="Fechar chat"
              >
                <X size={15} />
              </button>
            </div>

            {/* Área de Mensagens */}
            <div className="flex-1 overflow-y-auto no-scrollbar space-y-2 mb-2.5 bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/70 dark:border-white/10 rounded-2xl p-2.5">
              {chatMessages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 text-center px-4">
                  <MessageCircle size={22} className="mb-1.5 opacity-60" />
                  <span className="text-[11px] font-semibold">Nenhuma mensagem ainda</span>
                  <span className="text-[10px] opacity-80 mt-0.5">Envie uma dúvida para a gráfica</span>
                </div>
              ) : (
                chatMessages.map((msg) => {
                  const isCustomer = msg.senderRole === 'customer';
                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isCustomer ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[80%] px-3 py-2 ${
                          isCustomer
                            ? 'bg-[#006c55] dark:bg-emerald-500 text-white dark:text-slate-950 rounded-2xl rounded-br-sm'
                            : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200/80 dark:border-white/10 rounded-2xl rounded-bl-sm'
                        }`}
                      >
                        <p className="text-[12px] font-medium leading-snug break-words">{msg.text}</p>
                        <span
                          className={`text-[9px] font-medium mt-1 block tabular-nums ${
                            isCustomer
                              ? 'text-emerald-100 dark:text-slate-900/70 text-right'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {new Date(msg.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={chatMessagesEndRef} />
            </div>

            {/* Input de Mensagem */}
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
                placeholder="Escreva uma mensagem..."
                className="flex-1 h-9 px-3 bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200/80 dark:border-white/10 rounded-xl text-[12px] font-medium text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:bg-white dark:focus:bg-slate-800 focus:border-[#006c55] dark:focus:border-emerald-400 transition-all"
              />
              <button
                type="button"
                onClick={handleSendMessage}
                disabled={!chatInput.trim()}
                className="w-9 h-9 bg-[#006c55] hover:bg-[#005a46] dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 rounded-xl flex items-center justify-center transition-all active:scale-95 disabled:opacity-45 disabled:cursor-not-allowed flex-shrink-0"
                title="Enviar"
              >
                <Send size={14} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <style jsx="true">{`
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>
    </div >
  );
};

export default PrintHistoryBox;