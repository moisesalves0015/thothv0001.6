import React, { useEffect, useState } from 'react';
import {
  Award,
  Search,
  CheckCircle2,
  Send,
  X,
  User,
  Palette,
  Users,
  FileCheck2,
  Download,
  Loader2,
  AlertTriangle,
  Save,
  Ban,
  Upload,
  PenTool,
  Plus,
  Trash2,
  Image as ImageIcon,
  ArrowUp,
  ArrowDown,
  ZoomIn,
  ZoomOut,
  Eye,
  EyeOff,
  History,
} from 'lucide-react';
import { ThothEvent } from '../../../types';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage, auth } from '../../../firebase';
import { toast } from 'sonner';
import {
  CertificateLogoItem,
  CertificateLogoPosition,
  CertificateSignatory,
  CertificateTemplateConfig,
  DEFAULT_CERTIFICATE_TEMPLATE,
  ParticipantProfileForCert,
  buildCertificateVerificationCode,
  resolveCertificateName,
  validateEventAssetFile,
} from '../../../modules/events/event-certificate.utils';
import {
  generateCertificatePdfBlob,
  triggerPdfDownload,
} from '../../../modules/events/certificate.pdf';
import { processSignatureImageFile } from '../../../modules/events/signature-processor';
import ThothModalShell from '../../../components/shared/ThothModalShell';
import ChangeHistoryPanel from '../../../components/shared/ChangeHistoryPanel';
import { useAuth } from '../../../contexts/AuthContext';
import {
  ChangeHistoryEntry,
  appendChangeHistory,
  createChangeHistoryEntry,
} from '../../../modules/audit/change-history.utils';

interface CertificateIssuerProps {
  event: ThothEvent;
  isOpen: boolean;
  onClose: () => void;
}

interface HydratedParticipant extends ParticipantProfileForCert {
  printedName: string;
  nameSource: string;
  needsReview: boolean;
  existingCert?: {
    verificationCode: string;
    pdfUrl?: string;
    status: 'valid' | 'revoked';
    participantName: string;
  } | null;
}

const CertificateIssuer: React.FC<CertificateIssuerProps> = ({ event, isOpen, onClose }) => {
  const { user: authUser, userProfile } = useAuth();
  const [activeTab, setActiveTab] = useState<'participants' | 'editor' | 'issued' | 'history'>('participants');
  const [loadingProfiles, setLoadingProfiles] = useState(false);
  const [issuing, setIssuing] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [eventHistory, setEventHistory] = useState<ChangeHistoryEntry[]>(
    Array.isArray((event as any).changeHistory) ? (event as any).changeHistory : []
  );

  const [participants, setParticipants] = useState<HydratedParticipant[]>([]);
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  const evAny = event as any;
  const initialOrganizers = Array.isArray(evAny.organizersList) ? evAny.organizersList : [];
  const initialSpeakers = Array.isArray(evAny.speakersList) ? evAny.speakersList : [];

  const buildDefaultSignatories = (): CertificateSignatory[] => {
    if (Array.isArray(evAny.certificateTemplate?.signatories) && evAny.certificateTemplate.signatories.length > 0) {
      return evAny.certificateTemplate.signatories;
    }
    if (initialOrganizers.length > 0) {
      return initialOrganizers.slice(0, 3).map((o: any) => ({
        id: o.id || `sig_${Math.random().toString(36).slice(2, 6)}`,
        name: o.name,
        role: o.role || 'Coordenador(a)',
        area: o.area || '',
        enabled: true,
      }));
    }
    return [
      {
        id: 'sig_primary',
        name: evAny.organizerName || auth.currentUser?.displayName || '',
        role: 'Coordenador(a)',
        area: '',
        enabled: true,
      },
    ];
  };

  const [template, setTemplate] = useState<CertificateTemplateConfig>({
    ...DEFAULT_CERTIFICATE_TEMPLATE,
    signerName: '',
    signerRole: '',
    organizerName: evAny.organizerName || DEFAULT_CERTIFICATE_TEMPLATE.organizerName,
    workloadHours:
      typeof evAny.workloadHours === 'number'
        ? evAny.workloadHours
        : DEFAULT_CERTIFICATE_TEMPLATE.workloadHours,
    speakersList: initialSpeakers,
    organizersList: initialOrganizers,
    showSpeakers: true,
    showOrganizers: true,
    showMemberPhotos: true,
    showParticipantName: true,
    showParticipantPhoto: false,
    showPlatformLink: true,
    marginMm: 14,
    logos: [],
    visualStyle: 'thoth_vibrant',
    platformLink:
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://thothv0001-6.vercel.app',
    ...(evAny.certificateTemplate || {}),
    signatories: buildDefaultSignatories(),
  });
  const [initialTemplateSnapshot, setInitialTemplateSnapshot] = useState<string>('');
  const [processingSigId, setProcessingSigId] = useState<string | null>(null);
  const [showMarginGuides, setShowMarginGuides] = useState(true);
  const [previewExpanded, setPreviewExpanded] = useState(false);

  useEffect(() => {
    if (isOpen && !initialTemplateSnapshot) {
      setInitialTemplateSnapshot(JSON.stringify(template));
    }
    if (!isOpen) {
      setInitialTemplateSnapshot('');
    }
  }, [isOpen]);

  const isTemplateDirty =
    isOpen && initialTemplateSnapshot !== '' && JSON.stringify(template) !== initialTemplateSnapshot;

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const err = validateEventAssetFile(file, 3 * 1024 * 1024);
    if (err) {
      toast.error(err);
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      const newLogo: CertificateLogoItem = {
        id: `logo_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        label: file.name.replace(/\.[^.]+$/, '').slice(0, 32) || 'Logo',
        dataUrl,
        position: (template.logos || []).length === 0 ? 'top-left' : 'top-center',
        scale: 1,
        visible: true,
      };
      setTemplate((prev) => ({
        ...prev,
        logos: [...(prev.logos || []), newLogo],
      }));
      toast.success('Logo adicionado ao modelo do certificado!');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleMoveLogo = (index: number, direction: -1 | 1) => {
    setTemplate((prev) => {
      const list = [...(prev.logos || [])];
      const target = index + direction;
      if (target < 0 || target >= list.length) return prev;
      [list[index], list[target]] = [list[target], list[index]];
      return { ...prev, logos: list };
    });
  };

  const handleSignaturePhotoUpload = async (
    signatoryId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
      toast.error('Envie uma foto da assinatura em PNG, JPG ou WEBP.');
      e.target.value = '';
      return;
    }
    setProcessingSigId(signatoryId);
    try {
      const processed = await processSignatureImageFile(file, template.textColor || '#0f172a');
      setTemplate((prev) => ({
        ...prev,
        signatories: (prev.signatories || []).map((s) =>
          s.id === signatoryId ? { ...s, signatureDataUrl: processed.dataUrl } : s
        ),
      }));
      toast.success('Assinatura analisada: fundo removido e traço padronizado!');
    } catch (err) {
      console.error('[CertificateIssuer] Erro ao processar assinatura:', err);
      toast.error('Não foi possível processar a foto da assinatura.');
    } finally {
      setProcessingSigId(null);
      e.target.value = '';
    }
  };

  const handleAddSignatory = () => {
    const list = template.signatories || [];
    if (list.length >= 3) {
      toast.info('O layout comporta até 3 assinaturas lado a lado.');
      return;
    }
    setTemplate((prev) => ({
      ...prev,
      signatories: [
        ...(prev.signatories || []),
        {
          id: `sig_${Date.now()}`,
          name: '',
          role: 'Coordenador(a)',
          area: '',
          enabled: true,
        },
      ],
    }));
  };

  const formattedEventDate = event.date?.toDate
    ? event.date.toDate().toLocaleDateString('pt-BR')
    : new Date().toLocaleDateString('pt-BR');

  // Carrega perfis reais (nome do onboarding + avatar + status de emissão anterior)
  useEffect(() => {
    if (!isOpen) return;
    let mounted = true;
    const uids = Array.from(new Set(event.participants || []));

    const hydrate = async () => {
      setLoadingProfiles(true);
      try {
        const list = await Promise.all(
          uids.map(async (uid) => {
            let profileData: any = {};
            let existingCert: HydratedParticipant['existingCert'] = null;
            try {
              const [userSnap, certSnap] = await Promise.all([
                getDoc(doc(db, 'users', uid)),
                getDoc(doc(db, 'users', uid, 'certificates', event.id)),
              ]);
              if (userSnap.exists()) profileData = userSnap.data();
              if (certSnap.exists()) {
                const c = certSnap.data() as any;
                existingCert = {
                  verificationCode: c.verificationCode || certSnap.id,
                  pdfUrl: c.pdfUrl,
                  status: c.status === 'revoked' ? 'revoked' : 'valid',
                  participantName: c.participantName || '',
                };
              }
            } catch {
              // fallback silencioso por participante
            }

            const profile: ParticipantProfileForCert = {
              uid,
              certificateName: profileData.certificateName,
              fullName: profileData.fullName,
              name: profileData.name,
              displayName: profileData.displayName,
              username: profileData.username,
              course: profileData.course,
              university: profileData.university,
              photoURL: profileData.photoURL || profileData.avatar,
            };

            const resolved = resolveCertificateName(profile);
            return {
              ...profile,
              printedName: existingCert?.participantName || resolved.printedName,
              nameSource: resolved.source,
              needsReview: resolved.needsReview,
              existingCert,
            };
          })
        );

        if (mounted) {
          setParticipants(list);
        }
      } finally {
        if (mounted) setLoadingProfiles(false);
      }
    };

    hydrate();
    return () => {
      mounted = false;
    };
  }, [isOpen, event.id, event.participants]);

  if (!isOpen) return null;

  const toggleUser = (uid: string) => {
    setSelectedUsers((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const updatePrintedName = (uid: string, nextName: string) => {
    setParticipants((prev) =>
      prev.map((p) => (p.uid === uid ? { ...p, printedName: nextName, needsReview: false } : p))
    );
  };

  const recordEventHistory = async (action: string, summary: string, changes: Array<{ field: string; label: string; before: string; after: string }> = []) => {
    const entry = createChangeHistoryEntry({
      authUser: authUser || auth.currentUser,
      userProfile,
      action,
      summary,
      changes,
    });
    const nextHistory = appendChangeHistory(eventHistory, entry);
    setEventHistory(nextHistory);
    try {
      await updateDoc(doc(db, 'events', event.id), {
        changeHistory: nextHistory,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // silencioso para não bloquear operação principal
    }
  };

  const handleSaveTemplate = async () => {
    setSavingTemplate(true);
    try {
      const entry = createChangeHistoryEntry({
        authUser: authUser || auth.currentUser,
        userProfile,
        action: 'Atualizou modelo de certificado',
        summary: `Modelo visual salvo (${template.orientation === 'landscape' ? 'Paisagem' : 'Retrato'}, ${template.workloadHours}h, ${(template.logos || []).length} logo(s)).`,
        changes: [
          { field: 'orientation', label: 'Orientação', before: (evAny.certificateTemplate?.orientation || 'landscape'), after: template.orientation },
          { field: 'workloadHours', label: 'Carga Horária', before: `${evAny.workloadHours ?? 4}h`, after: `${template.workloadHours}h` },
        ].filter((c) => c.before !== c.after),
      });
      const nextHistory = appendChangeHistory(eventHistory, entry);
      await updateDoc(doc(db, 'events', event.id), {
        certificateTemplate: template,
        workloadHours: template.workloadHours,
        organizerName: template.organizerName,
        changeHistory: nextHistory,
        updatedAt: serverTimestamp(),
      });
      setEventHistory(nextHistory);
      setInitialTemplateSnapshot(JSON.stringify(template));
      toast.success('Modelo visual do certificado salvo no evento!');
    } catch {
      toast.error('Não foi possível salvar o modelo.');
    } finally {
      setSavingTemplate(false);
    }
  };

  const handlePreviewSamplePdf = () => {
    const sampleName = participants[0]?.printedName || 'Maria Clara Oliveira';
    const blob = generateCertificatePdfBlob({
      participantName: sampleName,
      eventTitle: event.title,
      eventDateFormatted: formattedEventDate,
      verificationCode: 'THOTH-AMOSTRA-0001',
      template,
    });
    triggerPdfDownload(blob, `amostra-certificado-${event.id.slice(0, 6)}.pdf`);
  };

  const handleIssue = async () => {
    if (selectedUsers.length === 0 || issuing) return;
    setIssuing(true);
    let successCount = 0;
    let errorCount = 0;

    try {
      for (const uid of selectedUsers) {
        const participant = participants.find((p) => p.uid === uid);
        if (!participant) continue;
        // Evita duplicar certificado já válido
        if (participant.existingCert && participant.existingCert.status === 'valid') continue;

        try {
          const code = buildCertificateVerificationCode(event.id, uid);
          const printedName = participant.printedName.trim() || 'Participante';

          const pdfBlob = generateCertificatePdfBlob({
            participantName: printedName,
            eventTitle: event.title,
            eventDateFormatted: formattedEventDate,
            verificationCode: code,
            template,
          });

          let pdfUrl = '';
          try {
            const pdfRef = storageRef(storage, `certificates/${event.id}/${uid}/${code}.pdf`);
            await uploadBytes(pdfRef, pdfBlob, { contentType: 'application/pdf' });
            pdfUrl = await getDownloadURL(pdfRef);
          } catch {
            // Caso Storage esteja restrito, o PDF ainda pode ser gerado on-the-fly pelo botão Baixar PDF
          }

          // Chave determinística (event.id) impede duplicatas no perfil do participante
          await setDoc(doc(db, 'users', uid, 'certificates', event.id), {
            eventId: event.id,
            eventTitle: event.title,
            participantName: printedName,
            verificationCode: code,
            workloadHours: template.workloadHours,
            pdfUrl,
            template,
            date: event.date,
            issuedAt: serverTimestamp(),
            issuerId: auth.currentUser?.uid || event.creatorId,
            type: event.type,
            status: 'valid',
          });

          // Registro público minimizado para validação de autenticidade (sem email/foto)
          await setDoc(doc(db, 'certificateVerifications', code), {
            verificationCode: code,
            eventId: event.id,
            eventTitle: event.title,
            participantName: printedName,
            workloadHours: template.workloadHours,
            status: 'valid',
            issuedAt: serverTimestamp(),
          });

          setParticipants((prev) =>
            prev.map((p) =>
              p.uid === uid
                ? {
                    ...p,
                    existingCert: {
                      verificationCode: code,
                      pdfUrl,
                      status: 'valid',
                      participantName: printedName,
                    },
                  }
                : p
            )
          );
          successCount++;
        } catch (err) {
          console.error(`Erro ao emitir certificado para ${uid}:`, err);
          errorCount++;
        }
      }

      if (successCount > 0) {
        await recordEventHistory(
          'Emitiu certificados',
          `Emitidos ${successCount} certificado(s) em PDF para participantes do evento.`
        );
        toast.success(`${successCount} certificado(s) em PDF emitido(s) com sucesso!`);
        setSelectedUsers([]);
      }
      if (errorCount > 0) {
        toast.error(`${errorCount} emissão(ões) falharam. Você pode tentar novamente.`);
      }
    } finally {
      setIssuing(false);
    }
  };

  const handleRevokeCertificate = async (p: HydratedParticipant) => {
    if (!p.existingCert) return;
    try {
      await setDoc(
        doc(db, 'users', p.uid, 'certificates', event.id),
        {
          status: 'revoked',
          revokedAt: serverTimestamp(),
          revokedBy: (authUser || auth.currentUser)?.uid || '',
        },
        { merge: true }
      );
      // Usa setDoc(..., { merge: true }) para suportar certificados legados sem doc prévio em certificateVerifications
      if (p.existingCert.verificationCode) {
        await setDoc(
          doc(db, 'certificateVerifications', p.existingCert.verificationCode),
          {
            verificationCode: p.existingCert.verificationCode,
            eventId: event.id,
            eventTitle: event.title,
            participantName: p.existingCert.participantName || p.printedName,
            status: 'revoked',
            revokedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }
      setParticipants((prev) =>
        prev.map((item) =>
          item.uid === p.uid && item.existingCert
            ? { ...item, existingCert: { ...item.existingCert, status: 'revoked' } }
            : item
        )
      );
      await recordEventHistory(
        'Revogou certificado',
        `Certificado de ${p.printedName} (${p.existingCert.verificationCode}) foi revogado e liberado para nova emissão.`,
        [
          {
            field: 'certificateStatus',
            label: `Certificado (${p.printedName})`,
            before: 'Válido',
            after: 'Revogado',
          },
        ]
      );
      toast.success(`Certificado de ${p.printedName} revogado! Agora você já pode emitir novamente na aba Participantes.`);
    } catch (err) {
      console.error('[CertificateIssuer] Erro ao revogar certificado:', err);
      toast.error('Erro ao revogar certificado. Verifique sua conexão e permissões.');
    }
  };

  const filteredParticipants = participants.filter((p) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return [p.printedName, p.username, p.course, p.university]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(q);
  });

  const eligibleForIssue = filteredParticipants.filter(
    (p) => !p.existingCert || p.existingCert.status === 'revoked'
  );
  const issuedList = participants.filter((p) => p.existingCert);

  return (
    <ThothModalShell
      isOpen={isOpen}
      onClose={onClose}
      title={`Central de Certificados · ${event.title}`}
      subtitle="Emissão de PDF real, editor visual A4 sem código, logos institucionais e verificação de autenticidade."
      icon={<Award size={20} />}
      isDirty={isTemplateDirty}
      discardConfirmTitle="Descartar alterações no modelo?"
      discardConfirmDescription="Você alterou o modelo visual do certificado sem salvar. Deseja fechar e perder essas alterações?"
      maxWidthClass="max-w-5xl"
      zIndexClass="z-[120]"
      activeTab={activeTab}
      onTabChange={(id) => setActiveTab(id as any)}
      tabs={[
        {
          id: 'participants',
          label: `Participantes`,
          shortLabel: 'Participantes',
          icon: <Users size={13} />,
          badgeCount: participants.length,
        },
        {
          id: 'editor',
          label: 'Editor Visual do Modelo',
          shortLabel: 'Editor A4',
          icon: <Palette size={13} />,
          hasWarning: isTemplateDirty,
        },
        {
          id: 'issued',
          label: 'Emitidos',
          shortLabel: 'Emitidos',
          icon: <FileCheck2 size={13} />,
          badgeCount: issuedList.length,
        },
        {
          id: 'history',
          label: 'Histórico',
          shortLabel: 'Histórico',
          icon: <History size={13} />,
          badgeCount: eventHistory.length || undefined,
        },
      ]}
      footer={
        activeTab === 'participants' ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <span className="text-xs text-slate-600 dark:text-slate-300">
              <strong>{selectedUsers.length}</strong> de <strong>{eligibleForIssue.length}</strong> elegível(is) selecionado(s)
            </span>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={handleIssue}
                disabled={selectedUsers.length === 0 || issuing}
                className="h-9 px-4 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-xs font-bold inline-flex items-center gap-2 shadow-sm disabled:opacity-45"
              >
                {issuing ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                <span>{issuing ? 'Gerando PDFs...' : 'Emitir Certificados em PDF'}</span>
              </button>
            </div>
          </div>
        ) : activeTab === 'editor' ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Folha A4 ({template.orientation === 'landscape' ? '297 × 210 mm · Paisagem' : '210 × 297 mm · Retrato'}) · Margem {template.marginMm ?? 14} mm
            </span>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={handlePreviewSamplePdf}
                className="h-9 px-3.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Download size={13} /> Baixar PDF Amostra
              </button>
              <button
                type="button"
                onClick={handleSaveTemplate}
                disabled={savingTemplate}
                className="h-9 px-4 rounded-xl bg-[#006c55] hover:bg-[#005845] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm disabled:opacity-50"
              >
                {savingTemplate ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                Salvar Modelo
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-slate-500">
              Total emitido: <strong>{issuedList.length}</strong> certificado(s)
            </span>
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              Fechar
            </button>
          </div>
        )
      }
    >
      {/* Body */}
      <div className="p-4 sm:p-6 space-y-4">
          {activeTab === 'participants' && (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="relative flex-1">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar participante por nome, curso ou @usuário..."
                    className="w-full h-9 pl-9 pr-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedUsers(
                      selectedUsers.length === eligibleForIssue.length
                        ? []
                        : eligibleForIssue.map((p) => p.uid)
                    )
                  }
                  className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-[#006c55] dark:text-emerald-400 whitespace-nowrap"
                >
                  {selectedUsers.length === eligibleForIssue.length && eligibleForIssue.length > 0
                    ? 'Desmarcar Elegíveis'
                    : `Selecionar Elegíveis (${eligibleForIssue.length})`}
                </button>
              </div>

              {loadingProfiles ? (
                <div className="py-12 flex justify-center text-slate-400">
                  <Loader2 size={22} className="animate-spin" />
                </div>
              ) : filteredParticipants.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  Nenhum participante inscrito encontrado.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredParticipants.map((p) => {
                    const alreadyValid = p.existingCert?.status === 'valid';
                    const isSelected = selectedUsers.includes(p.uid);
                    return (
                      <div
                        key={p.uid}
                        className={`p-3.5 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          isSelected
                            ? 'bg-emerald-50/70 dark:bg-emerald-500/10 border-[#006c55]'
                            : 'bg-white dark:bg-slate-950/60 border-slate-200/75 dark:border-slate-800'
                        }`}
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <button
                            type="button"
                            disabled={alreadyValid}
                            onClick={() => toggleUser(p.uid)}
                            className="mt-1 shrink-0 disabled:opacity-40"
                            aria-label={`Selecionar ${p.printedName}`}
                          >
                            <div
                              className={`w-5 h-5 rounded-md border flex items-center justify-center ${
                                alreadyValid || isSelected
                                  ? 'bg-[#006c55] border-[#006c55] text-white'
                                  : 'border-slate-300 dark:border-slate-600'
                              }`}
                            >
                              {(alreadyValid || isSelected) && <CheckCircle2 size={13} />}
                            </div>
                          </button>

                          {p.photoURL ? (
                            <img
                              src={p.photoURL}
                              alt={p.printedName}
                              className="w-9 h-9 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 shrink-0">
                              <User size={15} />
                            </div>
                          )}

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <input
                                type="text"
                                value={p.printedName}
                                disabled={alreadyValid}
                                onChange={(e) => updatePrintedName(p.uid, e.target.value)}
                                aria-label="Nome impresso no certificado"
                                className="h-7 px-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white w-full sm:w-64 disabled:opacity-70"
                              />
                              {p.needsReview && !alreadyValid && (
                                <span
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[9.5px] font-semibold"
                                  title="Nome obtido por fallback; revise antes de emitir"
                                >
                                  <AlertTriangle size={10} /> Revisar nome
                                </span>
                              )}
                            </div>
                            <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                              {p.username ? `@${p.username}` : 'Participante'}
                              {p.course ? ` · ${p.course}` : ''}
                            </p>
                          </div>
                        </div>

                        {alreadyValid && p.existingCert && (
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-[#006c55] dark:text-emerald-300 text-[10px] font-bold">
                              Emitido
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const blob = generateCertificatePdfBlob({
                                  participantName: p.existingCert!.participantName || p.printedName,
                                  eventTitle: event.title,
                                  eventDateFormatted: formattedEventDate,
                                  verificationCode: p.existingCert!.verificationCode,
                                  template,
                                });
                                triggerPdfDownload(blob, `certificado-${p.existingCert!.verificationCode}.pdf`);
                              }}
                              className="h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
                            >
                              <Download size={12} /> PDF
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {activeTab === 'editor' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Controles sem código */}
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                      Estilo / Textura
                    </label>
                    <select
                      value={template.visualStyle || 'thoth_vibrant'}
                      onChange={(e) =>
                        setTemplate({ ...template, visualStyle: e.target.value as any })
                      }
                      className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200"
                    >
                      <option value="thoth_vibrant">THOTH Vibrante 3D</option>
                      <option value="emerald_dark">Esmeralda Escuro 3D</option>
                      <option value="academic_classic">Acadêmico Clássico</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                      Orientação A4
                    </label>
                    <select
                      value={template.orientation}
                      onChange={(e) =>
                        setTemplate({ ...template, orientation: e.target.value as any })
                      }
                      className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200"
                    >
                      <option value="landscape">Paisagem (Horizontal)</option>
                      <option value="portrait">Retrato (Vertical)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                      Tipografia
                    </label>
                    <select
                      value={template.fontFamily}
                      onChange={(e) =>
                        setTemplate({ ...template, fontFamily: e.target.value as any })
                      }
                      className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200"
                    >
                      <option value="helvetica">Helvetica (Moderna)</option>
                      <option value="times">Times (Clássica)</option>
                      <option value="courier">Courier (Técnica)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: 'Fundo', key: 'backgroundColor' as const },
                    { label: 'Destaque', key: 'accentColor' as const },
                    { label: 'Texto', key: 'textColor' as const },
                  ].map((c) => (
                    <div key={c.key}>
                      <label className="text-[10px] font-semibold text-slate-500 block mb-1">
                        {c.label}
                      </label>
                      <input
                        type="color"
                        value={template[c.key]}
                        onChange={(e) => setTemplate({ ...template, [c.key]: e.target.value })}
                        className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                      />
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                      Instituição / Cabeçalho
                    </label>
                    <input
                      type="text"
                      value={template.institutionName}
                      onChange={(e) => setTemplate({ ...template, institutionName: e.target.value })}
                      className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10.5px] font-semibold text-slate-500 block mb-1">
                      Carga horária declarada (h)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={500}
                      value={template.workloadHours}
                      onChange={(e) =>
                        setTemplate({ ...template, workloadHours: Number(e.target.value) })
                      }
                      className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                {/* Assinantes Reais + Upload de Foto da Assinatura com Remoção de Fundo */}
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                      <PenTool size={12} className="text-[#006c55]" />
                      Assinantes &amp; Assinatura por Foto
                    </span>
                    <button
                      type="button"
                      onClick={handleAddSignatory}
                      className="h-7 px-2.5 rounded-lg bg-[#006c55]/10 hover:bg-[#006c55]/20 text-[#006c55] dark:text-emerald-300 text-[10.5px] font-semibold inline-flex items-center gap-1"
                    >
                      <Plus size={11} /> Adicionar
                    </button>
                  </div>

                  <div className="space-y-2">
                    {(template.signatories || []).map((sig) => (
                      <div
                        key={sig.id}
                        className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-2"
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={sig.enabled}
                            onChange={(e) =>
                              setTemplate((prev) => ({
                                ...prev,
                                signatories: (prev.signatories || []).map((s) =>
                                  s.id === sig.id ? { ...s, enabled: e.target.checked } : s
                                ),
                              }))
                            }
                            className="rounded accent-[#006c55]"
                            title="Incluir no certificado"
                          />
                          <input
                            type="text"
                            value={sig.name}
                            onChange={(e) =>
                              setTemplate((prev) => ({
                                ...prev,
                                signatories: (prev.signatories || []).map((s) =>
                                  s.id === sig.id ? { ...s, name: e.target.value } : s
                                ),
                              }))
                            }
                            placeholder="Nome do coordenador / assinante"
                            className="flex-1 h-8 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white"
                          />
                          {(template.signatories || []).length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setTemplate((prev) => ({
                                  ...prev,
                                  signatories: (prev.signatories || []).filter((s) => s.id !== sig.id),
                                }))
                              }
                              className="text-slate-400 hover:text-rose-500"
                              title="Remover assinante"
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={sig.role}
                            onChange={(e) =>
                              setTemplate((prev) => ({
                                ...prev,
                                signatories: (prev.signatories || []).map((s) =>
                                  s.id === sig.id ? { ...s, role: e.target.value } : s
                                ),
                              }))
                            }
                            placeholder="Cargo (ex: Coordenador do Projeto)"
                            className="h-8 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-800 dark:text-slate-200"
                          />
                          <label className="h-8 px-2.5 rounded-lg bg-[#006c55] hover:bg-[#005845] text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors">
                            {processingSigId === sig.id ? (
                              <Loader2 size={12} className="animate-spin" />
                            ) : (
                              <Upload size={12} />
                            )}
                            <span>
                              {processingSigId === sig.id
                                ? 'Limpando fundo...'
                                : sig.signatureDataUrl
                                ? 'Trocar assinatura'
                                : 'Foto da assinatura'}
                            </span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              onChange={(e) => handleSignaturePhotoUpload(sig.id, e)}
                              disabled={processingSigId === sig.id}
                              className="hidden"
                            />
                          </label>
                        </div>

                        {sig.signatureDataUrl && (
                          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-dashed border-slate-200 dark:border-slate-700">
                            <img
                              src={sig.signatureDataUrl}
                              alt={`Assinatura de ${sig.name}`}
                              className="h-8 max-w-[140px] object-contain"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setTemplate((prev) => ({
                                  ...prev,
                                  signatories: (prev.signatories || []).map((s) =>
                                    s.id === sig.id ? { ...s, signatureDataUrl: undefined } : s
                                  ),
                                }))
                              }
                              className="text-[10px] font-semibold text-rose-500 hover:underline"
                            >
                              Remover imagem
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Gestão de Logos Institucionais (upload, ordem, posição, tamanho e visibilidade) */}
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                      <ImageIcon size={12} className="text-[#006c55]" />
                      Logos Institucionais ({(template.logos || []).length})
                    </span>
                    <label className="h-7 px-2.5 rounded-lg bg-[#006c55] hover:bg-[#005845] text-white text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors">
                      <Upload size={11} />
                      <span>Adicionar Logo</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleLogoUpload}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {(template.logos || []).length === 0 ? (
                    <p className="text-[10.5px] text-slate-500">
                      Envie logos da universidade, liga ou apoiadores (PNG com fundo transparente recomendado).
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {(template.logos || []).map((logo, idx) => (
                        <div
                          key={logo.id}
                          className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <img
                                src={logo.dataUrl}
                                alt={logo.label}
                                className="h-7 w-12 object-contain rounded bg-slate-50 dark:bg-slate-800 p-0.5 border border-slate-200/70 dark:border-slate-700 shrink-0"
                              />
                              <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-100 truncate">
                                {logo.label}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleMoveLogo(idx, -1)}
                                disabled={idx === 0}
                                aria-label="Mover logo para cima"
                                className="w-6 h-6 rounded-md border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 disabled:opacity-35 inline-flex items-center justify-center"
                              >
                                <ArrowUp size={11} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleMoveLogo(idx, 1)}
                                disabled={idx === (template.logos || []).length - 1}
                                aria-label="Mover logo para baixo"
                                className="w-6 h-6 rounded-md border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 disabled:opacity-35 inline-flex items-center justify-center"
                              >
                                <ArrowDown size={11} />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setTemplate((prev) => ({
                                    ...prev,
                                    logos: (prev.logos || []).map((l) =>
                                      l.id === logo.id ? { ...l, visible: !l.visible } : l
                                    ),
                                  }))
                                }
                                aria-label={logo.visible ? 'Ocultar logo' : 'Mostrar logo'}
                                className="w-6 h-6 rounded-md border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-[#006c55] inline-flex items-center justify-center"
                              >
                                {logo.visible ? <Eye size={11} /> : <EyeOff size={11} />}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setTemplate((prev) => ({
                                    ...prev,
                                    logos: (prev.logos || []).filter((l) => l.id !== logo.id),
                                  }))
                                }
                                aria-label="Remover logo"
                                className="w-6 h-6 rounded-md border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-500 inline-flex items-center justify-center"
                              >
                                <Trash2 size={11} />
                              </button>
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <select
                              value={logo.position}
                              onChange={(e) =>
                                setTemplate((prev) => ({
                                  ...prev,
                                  logos: (prev.logos || []).map((l) =>
                                    l.id === logo.id
                                      ? { ...l, position: e.target.value as CertificateLogoPosition }
                                      : l
                                  ),
                                }))
                              }
                              className="h-7 px-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-[10.5px] font-semibold text-slate-700 dark:text-slate-200"
                            >
                              <option value="top-left">Topo Esquerdo</option>
                              <option value="top-center">Topo Centro</option>
                              <option value="top-right">Topo Direito</option>
                            </select>
                            <div className="flex items-center gap-1.5">
                              <span className="text-[10px] text-slate-500 shrink-0">
                                {Math.round((logo.scale || 1) * 100)}%
                              </span>
                              <input
                                type="range"
                                min={0.6}
                                max={1.5}
                                step={0.1}
                                value={logo.scale || 1}
                                onChange={(e) =>
                                  setTemplate((prev) => ({
                                    ...prev,
                                    logos: (prev.logos || []).map((l) =>
                                      l.id === logo.id
                                        ? { ...l, scale: Number(e.target.value) }
                                        : l
                                    ),
                                  }))
                                }
                                className="w-full accent-[#006c55]"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Controles independentes de nomes, fotos e margem segura */}
                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[10.5px] font-semibold text-slate-500">
                      Margem segura de impressão: <strong>{template.marginMm ?? 14} mm</strong>
                    </label>
                    <input
                      type="range"
                      min={10}
                      max={22}
                      step={1}
                      value={template.marginMm ?? 14}
                      onChange={(e) =>
                        setTemplate({ ...template, marginMm: Number(e.target.value) })
                      }
                      className="w-32 accent-[#006c55]"
                    />
                  </div>
                  <div className="flex flex-wrap gap-3">
                    {[
                      { key: 'showParticipantName' as const, label: 'Nome do participante' },
                      { key: 'showParticipantPhoto' as const, label: 'Foto do participante' },
                      { key: 'showOrganizers' as const, label: 'Organizadores' },
                      { key: 'showSpeakers' as const, label: 'Palestrantes' },
                      { key: 'showMemberPhotos' as const, label: 'Fotos da equipe' },
                      { key: 'showDate' as const, label: 'Data' },
                      { key: 'showWorkload' as const, label: 'Carga horária' },
                      { key: 'showPlatformLink' as const, label: 'Link THOTH' },
                      { key: 'showVerificationCode' as const, label: 'Código' },
                    ].map((opt) => {
                      const isChecked =
                        opt.key === 'showParticipantPhoto'
                          ? Boolean(template.showParticipantPhoto)
                          : template[opt.key] !== false;
                      return (
                        <label
                          key={opt.key}
                          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={(e) => setTemplate({ ...template, [opt.key]: e.target.checked })}
                            className="rounded accent-[#006c55]"
                          />
                          {opt.label}
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Prévia Visual A4 Proporcional (297x210mm / 210x297mm) Fiel ao PDF Real */}
              <div className="flex flex-col items-center justify-start bg-slate-100/80 dark:bg-slate-950/60 rounded-2xl p-3 sm:p-4 border border-slate-200/70 dark:border-slate-800 space-y-2.5">
                <div className="w-full flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Prévia A4 ({template.orientation === 'landscape' ? '297×210 mm' : '210×297 mm'})
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowMarginGuides((v) => !v)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-semibold border transition-colors ${
                        showMarginGuides
                          ? 'bg-[#006c55]/10 text-[#006c55] dark:text-emerald-300 border-[#006c55]/30'
                          : 'bg-white dark:bg-slate-900 text-slate-500 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      Guias de margem
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewExpanded((v) => !v)}
                      className="px-2 py-1 rounded-lg text-[10px] font-semibold bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1"
                    >
                      {previewExpanded ? <ZoomOut size={11} /> : <ZoomIn size={11} />}
                      {previewExpanded ? 'Ajustar' : 'Ampliar'}
                    </button>
                  </div>
                </div>

                <div className="w-full overflow-x-auto flex justify-center py-1">
                  <div
                    className={`relative rounded-xl shadow-xl p-5 flex flex-col justify-between text-center border-2 overflow-hidden transition-all shrink-0 ${
                      template.orientation === 'landscape'
                        ? previewExpanded
                          ? 'w-[560px] aspect-[297/210]'
                          : 'w-full aspect-[297/210]'
                        : previewExpanded
                        ? 'w-[360px] aspect-[210/297]'
                        : 'w-full max-w-[280px] aspect-[210/297]'
                    }`}
                    style={{
                      backgroundColor:
                        template.visualStyle === 'emerald_dark'
                          ? '#0a1c18'
                          : template.backgroundColor,
                      backgroundImage:
                        template.visualStyle === 'academic_classic'
                          ? 'radial-gradient(rgba(0,108,85,0.08) 1px, transparent 1px)'
                          : 'radial-gradient(rgba(0,108,85,0.14) 1px, transparent 1px)',
                      backgroundSize: '14px 14px',
                      borderColor: template.accentColor,
                      color:
                        template.visualStyle === 'emerald_dark' ? '#f1f5f9' : template.textColor,
                      fontFamily:
                        template.fontFamily === 'times'
                          ? 'Georgia, serif'
                          : template.fontFamily === 'courier'
                          ? 'monospace'
                          : 'Inter, sans-serif',
                    }}
                  >
                    {/* Guia visual da margem segura de impressão */}
                    {showMarginGuides && (
                      <div
                        className="pointer-events-none absolute border border-dashed border-amber-500/45 rounded-lg z-20"
                        style={{
                          inset: `${Math.round(((template.marginMm ?? 14) / 210) * 100)}%`,
                        }}
                      />
                    )}

                    {/* Faixa lateral dupla + Orbes 3D decorativos */}
                    <div
                      className="absolute inset-y-0 left-0 w-2"
                      style={{ backgroundColor: template.accentColor }}
                    />
                    <div className="absolute inset-y-0 left-2 w-0.5 bg-amber-400" />
                    {template.visualStyle !== 'academic_classic' && (
                      <>
                        <div className="pointer-events-none absolute -top-8 -left-6 w-24 h-24 rounded-full bg-emerald-400/20 blur-md" />
                        <div className="pointer-events-none absolute -bottom-10 -right-6 w-28 h-28 rounded-full bg-amber-400/20 blur-md" />
                      </>
                    )}

                    {/* Selo 3D oficial */}
                    <div
                      className="absolute top-3 right-3 w-9 h-9 rounded-full border-2 border-amber-400 flex flex-col items-center justify-center text-white shadow-md z-10"
                      style={{ backgroundColor: template.accentColor }}
                    >
                      <span className="text-[6.5px] font-black leading-none">THOTH</span>
                      <span className="text-[4.5px] opacity-85 uppercase">Oficial</span>
                    </div>

                    {/* Logos Institucionais na zona superior (espelho do PDF) */}
                    {((template.logos || []).filter((l) => l.visible !== false).length > 0) && (
                      <div className="relative z-10 flex items-center justify-between gap-2 px-3 pt-0.5 min-h-[22px]">
                        <div className="flex items-center gap-1.5">
                          {(template.logos || [])
                            .filter((l) => l.visible !== false && l.position === 'top-left')
                            .map((l) => (
                              <img
                                key={l.id}
                                src={l.dataUrl}
                                alt={l.label}
                                style={{ height: `${Math.round(18 * (l.scale || 1))}px` }}
                                className="object-contain max-w-[64px]"
                              />
                            ))}
                        </div>
                        <div className="flex items-center gap-1.5">
                          {(template.logos || [])
                            .filter((l) => l.visible !== false && l.position === 'top-center')
                            .map((l) => (
                              <img
                                key={l.id}
                                src={l.dataUrl}
                                alt={l.label}
                                style={{ height: `${Math.round(18 * (l.scale || 1))}px` }}
                                className="object-contain max-w-[64px]"
                              />
                            ))}
                        </div>
                        <div className="flex items-center gap-1.5 pr-9">
                          {(template.logos || [])
                            .filter((l) => l.visible !== false && l.position === 'top-right')
                            .map((l) => (
                              <img
                                key={l.id}
                                src={l.dataUrl}
                                alt={l.label}
                                style={{ height: `${Math.round(18 * (l.scale || 1))}px` }}
                                className="object-contain max-w-[64px]"
                              />
                            ))}
                        </div>
                      </div>
                    )}

                    <div className="relative z-10 space-y-0.5 pl-2">
                      <p
                        className="text-[8.5px] font-bold uppercase tracking-widest"
                        style={{
                          color:
                            template.visualStyle === 'emerald_dark'
                              ? '#6ee7b7'
                              : template.accentColor,
                        }}
                      >
                        {template.institutionName}
                      </p>
                      <p className="text-sm font-bold tracking-tight">{template.headerSubtitle}</p>
                      <div className="w-16 h-0.5 bg-amber-400 mx-auto rounded-full" />
                    </div>

                    <div className="relative z-10 space-y-1 my-1 pl-2">
                      <p className="text-[9.5px] opacity-70">{template.titleText}</p>
                      {template.showParticipantPhoto && (
                        <div className="flex justify-center py-0.5">
                          {participants[0]?.photoURL ? (
                            <img
                              src={participants[0].photoURL}
                              alt="Foto do participante"
                              className="w-9 h-9 rounded-full object-cover border-2 shadow-sm"
                              style={{ borderColor: template.accentColor }}
                            />
                          ) : (
                            <div
                              className="w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center border-2"
                              style={{ borderColor: template.accentColor }}
                            >
                              <User size={14} className="opacity-60" />
                            </div>
                          )}
                        </div>
                      )}
                      {template.showParticipantName !== false && (
                        <p
                          className="text-base font-bold leading-tight"
                          style={{
                            color:
                              template.visualStyle === 'emerald_dark'
                                ? '#34d399'
                                : template.accentColor,
                          }}
                        >
                          {participants[0]?.printedName || 'Maria Clara Oliveira'}
                        </p>
                      )}
                      <p className="text-[9.5px] leading-relaxed opacity-85 px-2">
                        {template.bodyPrefix} &ldquo;{event.title}&rdquo;
                        {template.showDate ? `, em ${formattedEventDate}` : ''}
                        {template.showWorkload && template.workloadHours > 0
                          ? `, com carga horária declarada de ${template.workloadHours}h`
                          : ''}
                        .
                      </p>
                    </div>

                    {/* Bloco Palestrantes / Organização com Fotos Opcionais */}
                    {((template.showSpeakers !== false && (template.speakersList || []).length > 0) ||
                      (template.showOrganizers !== false && (template.organizersList || []).length > 0)) && (
                      <div
                        className={`relative z-10 ml-2 px-2 py-1.5 rounded-lg border text-[8px] flex flex-wrap items-center justify-center gap-1.5 ${
                          template.visualStyle === 'emerald_dark'
                            ? 'bg-emerald-950/70 border-emerald-700/60 text-emerald-100'
                            : 'bg-emerald-50/85 border-emerald-200/80 text-slate-700'
                        }`}
                      >
                        {[
                          ...(template.showSpeakers !== false ? template.speakersList || [] : []),
                          ...(template.showOrganizers !== false ? template.organizersList || [] : []),
                        ]
                          .slice(0, 4)
                          .map((person) => (
                            <span
                              key={person.id}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-white/80 dark:bg-slate-900/70 text-slate-800 dark:text-slate-100 border border-slate-200/70"
                            >
                              {template.showMemberPhotos !== false && person.avatar && (
                                <img
                                  src={person.avatar}
                                  alt={person.name}
                                  className="w-3.5 h-3.5 rounded-full object-cover"
                                />
                              )}
                              <strong>{person.name}</strong>
                              {person.role && <span className="opacity-70">({person.role})</span>}
                            </span>
                          ))}
                      </div>
                    )}

                    {/* Assinaturas Reais + Link de Incentivo THOTH */}
                    <div className="relative z-10 space-y-1 pl-2">
                      <div className="flex items-end justify-center gap-4">
                        {(template.signatories || [])
                          .filter((s) => s.enabled && s.name.trim())
                          .slice(0, 3)
                          .map((sig) => (
                            <div key={sig.id} className="flex flex-col items-center min-w-[72px]">
                              {sig.signatureDataUrl && (
                                <img
                                  src={sig.signatureDataUrl}
                                  alt={sig.name}
                                  className="h-7 max-w-[82px] object-contain -mb-1"
                                />
                              )}
                              <div className="w-20 h-px bg-slate-400/70 mb-0.5" />
                              <p className="text-[8.5px] font-bold leading-tight">{sig.name}</p>
                              {sig.role && <p className="text-[7px] opacity-70 leading-tight">{sig.role}</p>}
                            </div>
                          ))}
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1 text-[7px] opacity-70">
                        {template.showVerificationCode ? (
                          <span className="font-mono">THOTH-AMOSTRA-0001</span>
                        ) : (
                          <span />
                        )}
                        {template.showPlatformLink !== false && (
                          <span
                            className="font-bold"
                            style={{
                              color:
                                template.visualStyle === 'emerald_dark'
                                  ? '#34d399'
                                  : template.accentColor,
                            }}
                          >
                            Participe do THOTH →
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'issued' && (
            <div className="space-y-2.5">
              {issuedList.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-400">
                  Nenhum certificado emitido para este evento ainda.
                </p>
              ) : (
                issuedList.map((p) => (
                  <div
                    key={p.uid}
                    className="p-3.5 rounded-2xl bg-white dark:bg-slate-950/60 border border-slate-200/75 dark:border-slate-800 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {p.existingCert?.participantName || p.printedName}
                      </p>
                      <p className="text-[10.5px] font-mono text-slate-500">
                        {p.existingCert?.verificationCode} ·{' '}
                        {p.existingCert?.status === 'revoked' ? 'Revogado' : 'Válido'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {p.existingCert?.status === 'valid' && (
                        <button
                          type="button"
                          onClick={() => handleRevokeCertificate(p)}
                          className="h-8 px-2.5 rounded-lg bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 text-[11px] font-semibold inline-flex items-center gap-1"
                        >
                          <Ban size={12} /> Revogar
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'history' && (
            <ChangeHistoryPanel
              entries={eventHistory}
              emptyMessage="Nenhuma alteração registrada para este evento/certificado ainda."
            />
          )}
        </div>
    </ThothModalShell>
  );
};

export default CertificateIssuer;
