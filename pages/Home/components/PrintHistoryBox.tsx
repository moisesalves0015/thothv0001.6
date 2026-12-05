import React, { useState, useMemo, useEffect, useRef } from 'react';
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
import KineticCard from '../../../components/shared/KineticCard';
import SwipeableCard from '../../../components/shared/SwipeableCard';
import * as pdfjsLib from 'pdfjs-dist';
import { jsPDF } from 'jspdf';
import { PDFDocument, rgb } from 'pdf-lib';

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
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const [swipedId, setSwipedId] = useState<string | null>(null);
  const [viewTab, setViewTab] = useState<'active' | 'archived'>('active');

  const [stations, setStations] = useState<PrinterStation[]>([]);
  const [selectedStationId, setSelectedStationId] = useState<string>('');
  const [paymentSubMethod, setPaymentSubMethod] = useState<'pix' | 'card'>('pix');
  const [isDetectingPages, setIsDetectingPages] = useState(false);

  const handleDownloadReceipt = async (req: PrintRequest, isCover = false) => {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4'
    });

    // Brand Colors
    const thothGreen = [0, 108, 85]; // #006c55
    const lightGreen = [236, 253, 245]; // emerald-50
    const darkText = [30, 41, 59]; // slate-800
    const labelColor = [71, 85, 105]; // slate-600

    // --- Header Background with Curve ---
    doc.setFillColor(thothGreen[0], thothGreen[1], thothGreen[2]);
    // Draw a big green rect at top
    doc.rect(0, 0, 210, 50, 'F');

    // Simulating a curve (simple method: white circle over bottom part or just a straight bar for cleanliness)
    // Going for a clean modern straight bar as jsPDF curves are complex without SVG

    // --- Logo (Text Only as requested) ---
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(48);
    doc.text('thoth', 105, 32, { align: 'center', charSpace: 1 });

    // --- Title ---
    doc.setTextColor(thothGreen[0], thothGreen[1], thothGreen[2]);
    doc.setFontSize(24);
    doc.text('Pedido de Impressão', 105, 70, { align: 'center' });

    // --- Main Details Box (Rounded) ---
    const boxTop = 85;
    const boxHeight = 75; // Increased depth to fit all items
    const boxWidth = 160;
    const boxX = (210 - boxWidth) / 2;

    doc.setDrawColor(thothGreen[0], thothGreen[1], thothGreen[2]);
    doc.setLineWidth(0.5);
    doc.setFillColor(250, 250, 250);
    doc.roundedRect(boxX, boxTop, boxWidth, boxHeight, 3, 3, 'FD');

    // Content inside Box
    const startX = boxX + 15;
    const valueX = boxX + 50;
    let currentY = boxTop + 15;
    const lineHeight = 10;

    // Helper to draw row
    const drawRow = (label: string, value: string) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(thothGreen[0], thothGreen[1], thothGreen[2]);
      doc.text(label, startX, currentY);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(darkText[0], darkText[1], darkText[2]);
      doc.text(value, valueX, currentY);

      // Underline
      doc.setDrawColor(200, 200, 200);
      doc.setLineWidth(0.1);
      doc.line(startX, currentY + 2, boxX + boxWidth - 15, currentY + 2);

      currentY += lineHeight;
    };

    const userName = user?.displayName || 'Estudante';

    drawRow('Nome:', userName);
    drawRow('Arquivo:', req.fileName.length > 30 ? req.fileName.substring(0, 28) + '...' : req.fileName);
    drawRow('Gráfica:', req.printerName);
    drawRow('Valor:', `R$ ${req.totalPrice.toFixed(2)}`);
    drawRow('Data:', new Date(req.timestamp).toLocaleDateString('pt-BR'));
    drawRow('Status:', req.paymentMethod === 'paid' ? 'Pago Online' : 'Pagamento na Retirada');


    // --- Interaction / Footer Box ---
    // Pushing it to the bottom of the page
    const footerBoxTop = 200;
    const footerBoxHeight = 55;

    doc.setFillColor(241, 245, 249); // slate-100
    doc.setDrawColor(200, 200, 200);
    doc.roundedRect(boxX, footerBoxTop, boxWidth, footerBoxHeight, 3, 3, 'FD');

    // QR Code Placeholder
    const qrSize = 35;
    doc.setFillColor(255, 255, 255);
    doc.rect(boxX + 10, footerBoxTop + 10, qrSize, qrSize, 'F');
    // Draw simple pattern to look like QR
    doc.setFillColor(0, 0, 0);
    doc.rect(boxX + 13, footerBoxTop + 13, 8, 8, 'F');
    doc.rect(boxX + 34, footerBoxTop + 13, 8, 8, 'F');
    doc.rect(boxX + 13, footerBoxTop + 34, 8, 8, 'F');
    doc.rect(boxX + 25, footerBoxTop + 25, 4, 4, 'F');

    // Footer Text
    const textStartX = boxX + qrSize + 20;
    doc.setTextColor(thothGreen[0], thothGreen[1], thothGreen[2]);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('Retire seu pedido no ponto de', textStartX, footerBoxTop + 15);
    doc.text('impressão do Thoth.', textStartX, footerBoxTop + 20);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(labelColor[0], labelColor[1], labelColor[2]);
    doc.text('Em caso de dúvida, apresente este comprovante.', textStartX, footerBoxTop + 32);

    doc.text('www.plataformathoth.com.br', textStartX, footerBoxTop + 42);


    // --- Bottom Logo ---
    doc.setFillColor(thothGreen[0], thothGreen[1], thothGreen[2]);
    // Small bottom bar decoration
    doc.rect(0, 280, 210, 17, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text('thoth', 105, 292, { align: 'center', charSpace: 1 });

    if (isCover) {
      return doc.output('arraybuffer');
    } else {
      doc.save(`comprovante_thoth_${req.id.slice(-5)}.pdf`);
    }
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

      // Se for PDF, anexamos a capa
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
            stationId: selectedStation.stationId,
            stationOwnerEmail: selectedStation.ownerEmail,
            customerId: user.uid
          }, true);

          if (coverArrayBuffer instanceof ArrayBuffer) {
            const pdfDoc = await PDFDocument.create();
            const coverDoc = await PDFDocument.load(coverArrayBuffer);
            const userDoc = await PDFDocument.load(await newFile.arrayBuffer());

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
        totalPrice: currentPricing.total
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
      setActiveMenu(null);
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

  return (
    <div className={`w-full lg:w-[315px] liquid-glass rounded-[24px] flex flex-col shadow-lg relative overflow-hidden border border-white/40 dark:border-white/10 group ${className || 'h-auto lg:h-[345px]'}`}>
      {/* Header Padronizado */}
      <div className="flex flex-col px-3 pt-3 pb-1.5 flex-shrink-0 z-10">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col">
            <h3 className="text-lg font-black text-slate-900 dark:text-white tracking-tight leading-none">Impressões</h3>
            <span className="text-[10px] uppercase tracking-[0.2em] font-black text-[#006c55] dark:text-emerald-400 mt-0.5">
              gestão de arquivos
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setIsNewModalOpen(true)}
              className="w-8 h-8 rounded-full bg-white/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:text-[#006c55] dark:hover:text-emerald-400 hover:bg-white dark:hover:bg-slate-700 transition-all border border-slate-200/80 dark:border-white/15 shadow-sm active:scale-95 flex items-center justify-center"
              title="Nova Impressão"
            >
              <Plus size={16} strokeWidth={3} />
            </button>
          </div>
        </div>

        {/* Tabs Control - Atualizado para Ícones */}
        <div className="flex items-center gap-4 mt-1.5 pb-0.5 border-b border-slate-200/70 dark:border-white/10">
          <button
            onClick={() => setViewTab('active')}
            className={`flex items-center gap-1 pb-1 transition-all ${viewTab === 'active' ? 'text-[#006c55] dark:text-emerald-400 border-b-2 border-[#006c55] dark:border-emerald-400' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'}`}
          >
            <Inbox size={13} />
            <span className="text-[11px] font-bold tracking-wider tabular-nums">({requests.filter(r => !r.archived).length})</span>
          </button>
          <button
            onClick={() => setViewTab('archived')}
            className={`flex items-center gap-1 pb-1 transition-all ${viewTab === 'archived' ? 'text-[#006c55] dark:text-emerald-400 border-b-2 border-[#006c55] dark:border-emerald-400' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'}`}
          >
            <Archive size={13} />
            <span className="text-[11px] font-bold tracking-wider tabular-nums">({requests.filter(r => r.archived).length})</span>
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
            const isMenuActive = activeMenu === req.id;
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
                elevated={isMenuActive}
                layoutAnimate
                className="rounded-2xl"
              >
                <SwipeableCard
                  isOpen={isSwiped}
                  onOpenChange={(open) => {
                    setSwipedId(open ? req.id : null);
                    if (open) setActiveMenu(null);
                  }}
                  disabled={isMenuActive}
                  allowOverflow={isMenuActive}
                  tray={
                    <>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedRequest(req);
                          setSwipedId(null);
                        }}
                        className="flex flex-col items-center justify-center gap-0.5 w-10 h-11 rounded-xl text-white/90 hover:bg-white/15 transition-colors"
                        title="Ver código de retirada"
                      >
                        <QrCode size={14} className="text-emerald-400" />
                        <span className="text-[8.5px] font-semibold">Código</span>
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setChatRequest(req);
                          setSwipedId(null);
                        }}
                        className="flex flex-col items-center justify-center gap-0.5 w-10 h-11 rounded-xl text-white/90 hover:bg-white/15 transition-colors"
                        title="Chat com gráfica"
                      >
                        <MessageCircle size={14} className="text-sky-300" />
                        <span className="text-[8.5px] font-semibold">Chat</span>
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleArchive(req.id, !!req.archived);
                          setSwipedId(null);
                        }}
                        className="flex flex-col items-center justify-center gap-0.5 w-10 h-11 rounded-xl text-white/90 hover:bg-white/15 transition-colors"
                        title={req.archived ? 'Restaurar' : 'Arquivar'}
                      >
                        <Archive size={14} className="text-amber-300" />
                        <span className="text-[8.5px] font-semibold">{req.archived ? 'Rest.' : 'Arq.'}</span>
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
                              setSwipedId(null);
                              setActiveMenu(activeMenu === req.id ? null : req.id);
                            }}
                            className="w-5 h-5 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors flex-shrink-0"
                            title="Mais opções"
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

                    {isMenuActive && (
                      <>
                        <div className="fixed inset-0 z-[40]" onClick={(e) => { e.stopPropagation(); setActiveMenu(null); }} />
                        <div className="absolute right-2 top-9 w-44 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl rounded-xl shadow-[0_12px_36px_rgba(0,0,0,0.2)] border border-slate-200/80 dark:border-white/15 z-[51] py-1 animate-in fade-in zoom-in-95 duration-200" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedRequest(req);
                              setActiveMenu(null);
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors"
                          >
                            <QrCode size={12} /> Ver código de retirada
                          </button>
                          {req.pickupCode && (
                            <button
                              onClick={async (e) => {
                                e.stopPropagation();
                                await navigator.clipboard.writeText(req.pickupCode || '');
                                toast.success('Código copiado!');
                                setActiveMenu(null);
                              }}
                              className="w-full flex items-center gap-2 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors"
                            >
                              <Copy size={12} /> Copiar código
                            </button>
                          )}
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setChatRequest(req);
                              setActiveMenu(null);
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors relative"
                          >
                            <MessageCircle size={12} /> Chat com Gráfica
                            {unreadCounts[req.id] > 0 && (
                              <span className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 bg-rose-500 text-white text-[9px] font-semibold rounded-full flex items-center justify-center">
                                {unreadCounts[req.id]}
                              </span>
                            )}
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDownloadReceipt(req);
                              setActiveMenu(null);
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors"
                          >
                            <Download size={12} /> Comprovante PDF
                          </button>
                          <button
                            onClick={() => {
                              setSelectedStationId(req.stationId);
                              setNewIsColor(req.isColor);
                              setNewIsDuplex(req.isDuplex);
                              setNewPages(req.pages);
                              setIsNewModalOpen(true);
                              setActiveMenu(null);
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors"
                          >
                            <RotateCcw size={12} /> Repetir Pedido
                          </button>
                          <div className="h-px bg-slate-100 dark:bg-white/10 my-1 mx-2" />
                          <button
                            onClick={() => toggleArchive(req.id, !!req.archived)}
                            className="w-full flex items-center gap-2 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors"
                          >
                            <Archive size={12} /> {req.archived ? 'Restaurar' : 'Arquivar'}
                          </button>
                          {req.status === 'pending' && (
                            <button
                              onClick={async () => {
                                try {
                                  await PrintService.updateStatus(req.id, 'cancelled');
                                  setActiveMenu(null);
                                } catch (error) {
                                  console.error("Erro ao cancelar pedido:", error);
                                }
                              }}
                              className="w-full flex items-center gap-2 px-2.5 py-1.5 text-[11px] font-medium text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20 transition-colors"
                            >
                              <X size={12} /> Cancelar Fila
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </SwipeableCard>
              </KineticCard>
            );
          })
        )}
      </div>

      {/* Modais de Impressão */}
      {
        isNewModalOpen && (
          <div className="absolute inset-0 z-[60] bg-white/95 dark:bg-slate-900/95 backdrop-blur-md p-3.5 flex flex-col animate-in fade-in slide-in-from-bottom-4 duration-300">
            <div className="flex items-center justify-between mb-2.5">
              <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                <Printer size={15} className="text-[#006c55]" />
                {newModalStep === 'config' ? 'Configurações' : 'Pagamento'}
              </h4>
              <button
                onClick={() => {
                  if (newModalStep === 'payment') setNewModalStep('config');
                  else setIsNewModalOpen(false);
                }}
                className="text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                {newModalStep === 'payment' ? <RotateCcw size={16} /> : <X size={18} />}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto no-scrollbar space-y-2.5">
              {newModalStep === 'config' ? (
                <>
                  {/* Seletor de Arquivo */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Documento</label>
                    <div className="relative group">
                      <input
                        type="file"
                        onChange={(e) => setNewFile(e.target.files?.[0] || null)}
                        className="hidden"
                        id="print-upload"
                        accept=".pdf,.doc,.docx"
                      />
                      <label
                        htmlFor="print-upload"
                        className="w-full h-11 bg-white dark:bg-slate-800 border border-dashed border-slate-300 dark:border-slate-600 rounded-xl flex items-center justify-center gap-2 cursor-pointer hover:border-[#006c55] hover:bg-emerald-50/30 dark:hover:bg-emerald-900/30 transition-all group"
                      >
                        {newFile ? (
                          <div className="flex items-center gap-2">
                            <FileText size={15} className="text-[#006c55]" />
                            <span className="text-xs font-bold text-slate-700 truncate max-w-[150px]">{newFile.name}</span>
                          </div>
                        ) : (
                          <>
                            <Upload size={15} className="text-slate-400 group-hover:text-[#006c55]" />
                            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 group-hover:text-[#006c55]">Selecionar PDF</span>
                          </>
                        )}
                      </label>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Gráfica Parceira</label>
                      <select
                        className="w-full h-9 px-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold dark:text-slate-200 outline-none"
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
                      <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Páginas</label>
                      <input
                        type="text"
                        placeholder="Ex: 1-5, 7"
                        className="w-full h-9 px-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold dark:text-slate-200 outline-none"
                        value={newPages}
                        onChange={(e) => setNewPages(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Pagamento</label>
                      <select
                        className="w-full h-9 px-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold dark:text-slate-200 outline-none"
                        value={newPaymentMethod}
                        onChange={(e) => setNewPaymentMethod(e.target.value as any)}
                      >
                        <option value="paid">Pagar Agora</option>
                        <option value="on_pickup">Pagar na Retirada</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Prioridade</label>
                      <select
                        className="w-full h-9 px-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold dark:text-slate-200 outline-none"
                        value={newPriority}
                        onChange={(e) => setNewPriority(e.target.value as any)}
                      >
                        <option value="normal">Normal</option>
                        <option value="urgent">Urgente (+R$ 2.00)</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-white/5">
                    <div className="flex flex-col">
                      <span className="text-[10px] font-black text-slate-900 dark:text-white uppercase">Acabamento</span>
                      <span className="text-[9px] text-slate-400 dark:text-slate-500">{newIsColor ? 'Colorido' : 'P&B'} • {newIsDuplex ? 'Frente/Verso' : 'Simples'}</span>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => setNewIsColor(!newIsColor)}
                        className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${newIsColor ? 'bg-blue-600 text-white' : 'bg-white dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700'}`}
                      >
                        <Settings2 size={14} />
                      </button>
                      <button
                        onClick={() => setNewIsDuplex(!newIsDuplex)}
                        className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${newIsDuplex ? 'bg-[#006c55] text-white' : 'bg-white dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700'}`}
                      >
                        <RotateCcw size={14} className="rotate-90" />
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="space-y-2.5 animate-in slide-in-from-right-4 duration-300">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Método de Pagamento</label>
                    <div className="grid grid-cols-2 gap-2 h-10">
                      <button
                        onClick={() => setPaymentSubMethod('pix')}
                        className={`flex-1 rounded-xl text-[10px] font-black uppercase transition-all flex items-center justify-center gap-1.5 ${paymentSubMethod === 'pix' ? 'bg-[#006c55] text-white shadow-lg shadow-[#006c55]/20' : 'bg-white dark:bg-slate-800 text-slate-400 border border-slate-200 dark:border-slate-700'}`}
                      >
                        <QrCode size={15} /> Pix
                      </button>
                      <button
                        onClick={() => setPaymentSubMethod('card')}
                        className={`flex-1 rounded-xl text-[10px] font-black uppercase transition-all flex items-center justify-center gap-1.5 ${paymentSubMethod === 'card' ? 'bg-[#006c55] text-white shadow-lg shadow-[#006c55]/20' : 'bg-white dark:bg-slate-800 text-slate-400 border border-slate-200 dark:border-slate-700'}`}
                      >
                        <FileText size={15} /> Cartão
                      </button>
                    </div>
                  </div>

                  {paymentSubMethod === 'pix' && (
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-100 dark:border-white/5 flex flex-col items-center">
                      <div className="w-32 h-32 bg-white p-1.5 rounded-xl mb-2">
                        <QrCode size={116} className="text-slate-900" />
                      </div>
                      <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1.5">Escaneie ou copie o código</p>
                      <div className="w-full bg-slate-100 dark:bg-slate-800 p-1.5 rounded-lg text-center truncate text-[9px] font-mono text-slate-500">
                        00020126580014br.gov.bcb.pix013689f0a2d4-1234-5678-90ab-cdef12345678
                      </div>
                    </div>
                  )}

                  {paymentSubMethod === 'card' && (
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-100 dark:border-white/5">
                      <p className="text-[10px] font-bold text-slate-500 text-center uppercase tracking-widest">Integração com Stripe (Futuro)</p>
                      <div className="mt-2.5 space-y-2 opacity-50 pointer-events-none">
                        <div className="h-9 bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700" />
                        <div className="grid grid-cols-2 gap-2">
                          <div className="h-9 bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700" />
                          <div className="h-9 bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700" />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="p-2.5 bg-[#006c55]/5 dark:bg-[#006c55]/10 border border-[#006c55]/10 dark:border-[#006c55]/20 rounded-xl">
                <div className="flex items-center gap-1.5 mb-1.5">
                  <Calculator size={12} className="text-[#006c55] dark:text-emerald-400" />
                  <span className="text-[10px] font-black uppercase text-[#006c55] dark:text-emerald-400">Detalhamento de Custos</span>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-[10px] font-bold text-slate-500 dark:text-slate-400">
                    <span>Subtotal ({isDetectingPages ? 'Calculando...' : `${currentPricing.pageCount} pág.`})</span>
                    <span>{isDetectingPages ? '--' : `R$ ${currentPricing.subtotal.toFixed(2)}`}</span>
                  </div>
                  {currentPricing.discount > 0 && (
                    <div className="flex justify-between text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                      <span>Desconto Frente/Verso (5%)</span>
                      <span>- R$ {currentPricing.discount.toFixed(2)}</span>
                    </div>
                  )}
                  {currentPricing.surcharge > 0 && (
                    <div className="flex justify-between text-[10px] font-bold text-amber-600 dark:text-amber-400">
                      <span>Taxa Prioridade Urgente</span>
                      <span>+ R$ {currentPricing.surcharge.toFixed(2)}</span>
                    </div>
                  )}
                  {isAdmin && (
                    <div className="pt-1 mt-1 border-t border-[#006c55]/20 flex justify-between text-[10px] font-black text-[#006c55] dark:text-emerald-400">
                      <span>Isenção Administrativa</span>
                      <span>100% OFF</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-white/10 flex items-center justify-between gap-3">
              <div className="flex flex-col">
                <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-tighter">Total Estimado</span>
                <span className="text-sm font-black text-slate-900 dark:text-white">R$ {currentPricing.total.toFixed(2)}</span>
              </div>

              {newModalStep === 'config' && newPaymentMethod === 'paid' && !isAdmin ? (
                <button
                  onClick={() => setNewModalStep('payment')}
                  disabled={!newFile || !selectedStation}
                  className="flex-1 h-10 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-xl text-[11px] font-black uppercase tracking-[0.2em] hover:bg-black dark:hover:bg-white transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  Pagar Agora
                </button>
              ) : (
                <button
                  onClick={handleAddRequest}
                  disabled={!newFile || !selectedStation || isUploading}
                  className="flex-1 h-10 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-xl text-[11px] font-black uppercase tracking-[0.2em] hover:bg-black dark:hover:bg-white transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isUploading ? <Loader2 size={15} className="animate-spin" /> : 'Confirmar Pedido'}
                </button>
              )}
            </div>
          </div>
        )
      }

      {
        selectedRequest && (
          <div className="absolute inset-0 z-[65] bg-white/95 dark:bg-slate-900/95 backdrop-blur-md p-3.5 flex flex-col animate-in fade-in zoom-in-95 duration-300">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-[#006c55]">Checkout de Retirada</span>
              <button onClick={() => setSelectedRequest(null)} className="text-slate-400 hover:text-slate-900 dark:hover:text-white"><X size={18} /></button>
            </div>

            <div className="flex flex-col items-center text-center">
              <div className="mb-2.5 mt-1">
                <div className="text-[30px] font-black text-[#006c55] dark:text-emerald-400 tracking-[0.2em] bg-white dark:bg-slate-800 px-5 py-3 rounded-2xl border-2 border-slate-100 dark:border-slate-700 shadow-xl flex items-center justify-center min-w-[150px]">
                  {selectedRequest.pickupCode || '----'}
                </div>
                <p className="text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-[0.3em] mt-2">Código de Retirada</p>
              </div>
            </div>

            <div className="space-y-1.5 flex-1 pt-1.5">
              {[
                { label: 'Arquivo', value: selectedRequest.fileName },
                { label: 'Data/Hora', value: new Date(selectedRequest.timestamp).toLocaleString() },
                { label: 'Valor', value: `R$ ${selectedRequest.totalPrice.toFixed(2)}`, success: true }
              ].map((item, i) => (
                <div key={i} className="flex justify-between text-[12px] border-b border-slate-50 dark:border-slate-800/60 pb-1.5">
                  <span className="font-bold text-slate-400 dark:text-slate-500">{item.label}</span>
                  <span className={`font-black truncate max-w-[150px] ${item.success ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-800 dark:text-slate-200'}`}>{item.value}</span>
                </div>
              ))}
            </div>
          </div>
        )
      }

      {/* Modal de Chat */}
      {
        chatRequest && (
          <div className="absolute inset-0 z-[70] bg-white/95 dark:bg-slate-900/95 backdrop-blur-md p-3.5 flex flex-col animate-in fade-in slide-in-from-bottom-4 duration-300">
            <div className="flex items-center justify-between mb-2.5">
              <div className="flex flex-col">
                <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  <MessageCircle size={15} className="text-[#006c55]" />
                  Chat - {chatRequest.printerName}
                </h4>
                <span className="text-[10px] text-slate-400 dark:text-slate-500">Pedido: {chatRequest.fileName}</span>
              </div>
              <button
                onClick={() => setChatRequest(null)}
                className="text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            {/* Área de Mensagens */}
            <div className="flex-1 overflow-y-auto no-scrollbar space-y-2 mb-2.5 bg-slate-50/50 dark:bg-slate-800/30 rounded-xl p-2.5">
              {chatMessages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center opacity-30">
                  <MessageCircle size={28} />
                  <span className="text-[10px] font-black uppercase tracking-widest mt-1.5">Nenhuma mensagem</span>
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
                        className={`max-w-[75%] rounded-xl p-2 ${isCustomer
                          ? 'bg-[#006c55] text-white'
                          : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700'
                          }`}
                      >
                        <p className="text-xs font-bold break-words">{msg.text}</p>
                        <span className={`text-[9px] font-bold mt-0.5 block ${isCustomer ? 'text-emerald-100' : 'text-slate-400 dark:text-slate-500'
                          }`}>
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
            <div className="flex gap-1.5">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
                placeholder="Digite sua mensagem..."
                className="flex-1 h-10 px-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold dark:text-slate-200 outline-none focus:border-[#006c55] transition-colors"
              />
              <button
                onClick={handleSendMessage}
                disabled={!chatInput.trim()}
                className="w-10 h-10 bg-[#006c55] text-white rounded-xl flex items-center justify-center hover:bg-[#005544] transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Send size={16} />
              </button>
            </div>
          </div>
        )
      }

      <style jsx="true">{`
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>
    </div >
  );
};

export default PrintHistoryBox;