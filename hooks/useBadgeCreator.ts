import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import { BadgeService } from '../modules/badges/badge.service';
import {
    OccupiedBadgeRect,
    findFirstFreeBadgeSlot,
    validateBadgeDraft,
} from '../modules/badges/badge.utils';
import { isUserAdmin } from '../modules/admin/admin.utils';
import { StorageService } from '../modules/storage/storage.service';
import {
    AnimatedMediaType,
    detectMediaTypeFromFile,
    validateAnimatedMediaFile,
    validateShortVideoDuration,
} from '../modules/media/media.utils';
import { toast } from 'sonner';
import { jsPDF } from 'jspdf';
import { getCroppedBlob } from '../utils/canvasUtils';

export const useBadgeCreator = () => {
    const navigate = useNavigate();
    const { user, userProfile } = useAuth();
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [step, setStep] = useState(1);
    const [isProcessing, setIsProcessing] = useState(false);
    const [isSuccess, setIsSuccess] = useState(false);
    const [isFirstBadge, setIsFirstBadge] = useState(false);
    const [existingSlots, setExistingSlots] = useState<OccupiedBadgeRect[]>([]);

    // Form State
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [category, setCategory] = useState('Acadêmico');
    const [visibility, setVisibility] = useState('Público');
    const [imageUrl, setImageUrl] = useState('');
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [mediaType, setMediaType] = useState<AnimatedMediaType>('image');
    const [width, setWidth] = useState(1);
    const [height, setHeight] = useState(1);

    // Payment State
    const [cardNumber, setCardNumber] = useState('');
    const [cardHolder, setCardHolder] = useState('');
    const [cpf, setCpf] = useState('');
    const [expiry, setExpiry] = useState('');
    const [cvv, setCvv] = useState('');

    const isAdmin = isUserAdmin(userProfile) || Boolean((userProfile as any)?.isAdmin);

    // Crop State
    const [crop, setCrop] = useState({ x: 0, y: 0 });
    const [zoom, setZoom] = useState(1);
    const [rotation, setRotation] = useState(0);
    const [croppedAreaPixels, setCroppedAreaPixels] = useState<any>(null);

    useEffect(() => {
        const checkHistory = async () => {
            if (!user) return;
            try {
                const q = query(collection(db, 'badges'), where('creatorId', '==', user.uid));
                const snap = await getDocs(q);
                setIsFirstBadge(snap.empty);
                setExistingSlots(
                    snap.docs.map((d) => {
                        const data = d.data();
                        return {
                            x: Number(data.x) || 0,
                            y: Number(data.y) || 0,
                            width: Number(data.width) || 1,
                            height: Number(data.height) || 1,
                        };
                    })
                );
            } catch (e) { console.error(e); }
        };
        checkHistory();
    }, [user]);

    const basePrice = 4.90;
    const platformFee = 1.50;
    const subtotal = useMemo(() => (width * height * basePrice), [width, height]);

    // Pricing Logic: Free if Admin OR First Badge
    const isFree = isAdmin || isFirstBadge;
    const totalPrice = useMemo(() => isFree ? 0 : subtotal + platformFee, [subtotal, platformFee, isFree]);

    const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const fileCheck = validateAnimatedMediaFile(file);
        if (!fileCheck.ok) {
            toast.error(fileCheck.error);
            e.target.value = '';
            return;
        }

        const durationCheck = await validateShortVideoDuration(file);
        if (!durationCheck.ok) {
            toast.error(durationCheck.error || 'Vídeo muito longo.');
            e.target.value = '';
            return;
        }

        const detectedType = detectMediaTypeFromFile(file);
        setSelectedFile(file);
        setMediaType(detectedType);
        setCrop({ x: 0, y: 0 });
        setZoom(1);
        setRotation(0);

        if (detectedType === 'video' || detectedType === 'gif') {
            if (imageUrl.startsWith('blob:')) {
                URL.revokeObjectURL(imageUrl);
            }
            const objectUrl = URL.createObjectURL(file);
            setImageUrl(objectUrl);
            return;
        }

        const reader = new FileReader();
        reader.onloadend = () => {
            const result = reader.result as string;
            setImageUrl(result);
        };
        reader.readAsDataURL(file);
    };

    const onCropComplete = useCallback((croppedArea: any, croppedAreaPixels: any) => {
        setCroppedAreaPixels(croppedAreaPixels);
    }, []);

    const submitBadge = async () => {
        if (isProcessing) return;

        const draftCheck = validateBadgeDraft({
            name,
            width,
            height,
            hasMedia: Boolean(imageUrl || selectedFile),
            creatorId: user?.uid,
        });
        if (!draftCheck.ok) {
            toast.error(draftCheck.error);
            return;
        }

        if (!user) {
            toast.error('Sessão expirada. Faça login novamente para criar um emblema.');
            return;
        }

        setIsProcessing(true);

        try {
            let finalImage = '';
            const timestamp = Date.now();

            if ((mediaType === 'video' || mediaType === 'gif') && selectedFile) {
                const safeName = selectedFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
                finalImage = await StorageService.uploadFile(
                    `users/${user.uid}/badges/${timestamp}_${safeName}`,
                    selectedFile
                );
            } else {
                const croppedBlob = await getCroppedBlob(
                    imageUrl,
                    croppedAreaPixels,
                    rotation,
                    { horizontal: false, vertical: false },
                    width / height
                );

                if (croppedBlob) {
                    const ext = croppedBlob.type === 'image/png' ? 'png' : 'webp';
                    const croppedFile = new File([croppedBlob], `badge_${timestamp}.${ext}`, {
                        type: croppedBlob.type || 'image/webp',
                    });
                    finalImage = await StorageService.uploadFile(
                        `users/${user.uid}/badges/${timestamp}_badge.${ext}`,
                        croppedFile
                    );
                } else if (selectedFile) {
                    const safeName = selectedFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
                    finalImage = await StorageService.uploadFile(
                        `users/${user.uid}/badges/${timestamp}_${safeName}`,
                        selectedFile
                    );
                } else {
                    throw new Error('Não foi possível processar a imagem do emblema.');
                }
            }

            const freePos = findFirstFreeBadgeSlot(existingSlots, width, height);

            // Update state to show the final version in the Success screen
            setImageUrl(finalImage);

            await BadgeService.createBadge({
                name: name.trim(),
                description: description.trim(),
                category,
                visibility,
                imageUrl: finalImage,
                mediaType,
                width,
                height,
                x: freePos.x,
                y: freePos.y,
                creatorId: user.uid,
                creatorName: userProfile?.fullName || userProfile?.name || user.displayName || 'Usuário',
                creatorAvatar: userProfile?.photoURL || user.photoURL || '',
                isPublic: visibility === 'Público',
                totalPaid: totalPrice,
                paymentInfo: isAdmin ? 'Admin Grant' : (isFirstBadge ? 'First Badge Free' : 'Credit Card')
            });
            toast.success('Emblema criado e publicado no seu mural!');
            setIsSuccess(true);
        } catch (err: any) {
            console.error('[useBadgeCreator] Erro ao salvar emblema:', err);
            const reason = err?.code === 'permission-denied' || err?.code === 'storage/unauthorized'
                ? 'Sem permissão no servidor para salvar este arquivo. Recarregue a página e tente novamente.'
                : (err?.message || 'Erro inesperado ao salvar emblema.');
            toast.error(reason);
        } finally {
            setIsProcessing(false);
        }
    };

    const downloadReceipt = () => {
        const doc = new jsPDF();
        const transId = Math.random().toString(36).substring(2, 15).toUpperCase();
        const date = new Date().toLocaleDateString();
        const time = new Date().toLocaleTimeString();

        // Estilização do PDF
        doc.setFillColor(0, 108, 85); // Thoth Primary
        doc.rect(0, 0, 210, 40, 'F');

        doc.setTextColor(255, 255, 255);
        doc.setFontSize(24);
        doc.text("CERTIFICADO DE ATIVO DIGITAL", 105, 25, { align: 'center' });

        doc.setTextColor(50, 50, 50);
        doc.setFontSize(10);
        doc.text(`ID DA TRANSACAO: ${transId}`, 20, 50);
        doc.text(`DATA: ${date} AS ${time}`, 20, 55);
        doc.text(`STATUS: ${totalPrice === 0 ? 'GRATUITO' : 'PAGO'}`, 20, 60);

        doc.setDrawColor(0, 108, 85);
        doc.setLineWidth(1);
        doc.line(20, 65, 190, 65);

        doc.setFontSize(16);
        doc.text("DETALHES DO EMBLEMA", 20, 80);
        doc.setFontSize(12);
        doc.text(`NOME: ${name}`, 20, 95);
        doc.text(`CATEGORIA: ${category}`, 20, 105);
        doc.text(`VISIBILIDADE: ${visibility}`, 20, 115);
        doc.text(`DIMENSOES NO MURAL: ${width}x${height} BLOCOS`, 20, 125);
        doc.text(`PROPRIETARIO: ${user?.displayName || 'USUARIO THOTH'}`, 20, 135);

        doc.setFontSize(10);
        doc.setTextColor(150, 150, 150);
        const footerText = "Este documento comprova a posse e o registro do ativo digital no Mural Thoth Creative Suite. O ativo e vitalicio e irrevogavel dentro das normas da plataforma.";
        doc.text(doc.splitTextToSize(footerText, 170), 20, 260);

        doc.save(`thoth-cert-${name.toLowerCase().replace(/\s+/g, '-')}.pdf`);
    };

    return {
        navigate,
        fileInputRef,
        step,
        setStep,
        isProcessing,
        isSuccess,
        isFirstBadge,
        isAdmin,
        name, setName,
        description, setDescription,
        category, setCategory,
        visibility, setVisibility,
        imageUrl, setImageUrl,
        mediaType,
        width, setWidth,
        height, setHeight,
        cardNumber, setCardNumber,
        cardHolder, setCardHolder,
        cpf, setCpf,
        expiry, setExpiry,
        cvv, setCvv,
        subtotal,
        platformFee,
        totalPrice,
        isFree,
        crop, setCrop,
        zoom, setZoom,
        rotation, setRotation,
        onCropComplete,
        handleImageUpload,
        submitBadge,
        downloadReceipt
    };
};
