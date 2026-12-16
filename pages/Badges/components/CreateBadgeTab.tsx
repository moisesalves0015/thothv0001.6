import React, { useState, useRef } from 'react';
import { collection, addDoc, getDocs, query, where, serverTimestamp } from 'firebase/firestore';
import { db } from '../../../firebase';
import { useAuth } from '../../../contexts/AuthContext';
import { Upload, Image as ImageIcon, Loader2, Check } from 'lucide-react';
import { toast } from 'sonner';
import { StorageService } from '../../../modules/storage/storage.service';
import { findFirstFreeBadgeSlot, validateBadgeDraft } from '../../../modules/badges/badge.utils';
import {
    ACCEPTED_ANIMATED_MEDIA_ATTR,
    AnimatedMediaType,
    MAX_ANIMATED_MEDIA_MB,
    MAX_SHORT_VIDEO_SECONDS,
    detectMediaTypeFromFile,
    validateAnimatedMediaFile,
    validateShortVideoDuration,
} from '../../../modules/media/media.utils';

const CreateBadgeTab: React.FC = () => {
    const { user } = useAuth();
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [name, setName] = useState('');
    const [width, setWidth] = useState(2);
    const [height, setHeight] = useState(2);
    const [isPublic, setIsPublic] = useState(true);
    const [imageFile, setImageFile] = useState<File | null>(null);
    const [imagePreview, setImagePreview] = useState<string>('');
    const [mediaType, setMediaType] = useState<AnimatedMediaType>('image');
    const [uploading, setUploading] = useState(false);
    const [success, setSuccess] = useState(false);

    const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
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
        setImageFile(file);
        setMediaType(detectedType);

        if (imagePreview.startsWith('blob:')) {
            URL.revokeObjectURL(imagePreview);
        }

        if (detectedType === 'video' || detectedType === 'gif') {
            setImagePreview(URL.createObjectURL(file));
            return;
        }

        const reader = new FileReader();
        reader.onloadend = () => {
            setImagePreview(reader.result as string);
        };
        reader.readAsDataURL(file);
    };

    const handleCreate = async () => {
        const draftCheck = validateBadgeDraft({
            name,
            width,
            height,
            hasMedia: Boolean(imageFile),
            creatorId: user?.uid,
        });
        if (!draftCheck.ok || !user || !imageFile) {
            toast.error(draftCheck.ok ? 'Por favor, selecione uma mídia.' : draftCheck.error);
            return;
        }

        setUploading(true);

        try {
            const safeName = imageFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
            const imageUrl = await StorageService.uploadFile(
                `users/${user.uid}/badges/${Date.now()}_${safeName}`,
                imageFile
            );

            const existingSnap = await getDocs(
                query(collection(db, 'badges'), where('creatorId', '==', user.uid))
            );
            const occupied = existingSnap.docs.map((d) => {
                const data = d.data();
                return {
                    x: Number(data.x) || 0,
                    y: Number(data.y) || 0,
                    width: Number(data.width) || 1,
                    height: Number(data.height) || 1,
                };
            });
            const freePos = findFirstFreeBadgeSlot(occupied, width, height);

            // Create badge document
            await addDoc(collection(db, 'badges'), {
                name: name.trim(),
                imageUrl,
                mediaType,
                width,
                height,
                x: freePos.x,
                y: freePos.y,
                creatorId: user.uid,
                ownerId: user.uid,
                creatorName: user.displayName || 'Usuário',
                creatorAvatar: user.photoURL || '',
                createdAt: serverTimestamp(),
                isPublic,
                usageCount: 0,
                tags: []
            });

            // Success!
            setSuccess(true);
            toast.success('Emblema criado com sucesso!');
            setTimeout(() => {
                if (imagePreview.startsWith('blob:')) {
                    URL.revokeObjectURL(imagePreview);
                }
                setName('');
                setWidth(2);
                setHeight(2);
                setIsPublic(true);
                setImageFile(null);
                setImagePreview('');
                setMediaType('image');
                setSuccess(false);
            }, 2000);
        } catch (error) {
            console.error('[CreateBadgeTab] Error creating badge:', error);
            toast.error('Erro ao criar emblema. Tente novamente.');
        } finally {
            setUploading(false);
        }
    };

    const sizes = [1, 2, 3, 4];

    return (
        <div className="max-w-4xl mx-auto">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-white/5 overflow-hidden">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 p-8">
                    {/* Form */}
                    <div className="space-y-6">
                        <div>
                            <h2 className="text-xl font-black text-slate-900 dark:text-white mb-2">
                                Criar Novo Emblema
                            </h2>
                            <p className="text-sm text-slate-500 dark:text-slate-400">
                                Personalize seu perfil com emblemas únicos
                            </p>
                        </div>

                        {/* Name */}
                        <div>
                            <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">
                                Nome do Emblema
                            </label>
                            <input
                                type="text"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="Ex: Campeão de Matemática"
                                maxLength={30}
                                className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/5 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#006c55] dark:focus:ring-emerald-400 transition-all"
                            />
                            <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
                                {name.length}/30 caracteres
                            </p>
                        </div>

                        {/* Image / GIF / Video Upload */}
                        <div>
                            <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">
                                Mídia do Emblema (Imagem, GIF ou Vídeo Curto)
                            </label>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept={ACCEPTED_ANIMATED_MEDIA_ATTR}
                                onChange={handleImageSelect}
                                className="hidden"
                            />
                            <button
                                onClick={() => fileInputRef.current?.click()}
                                className="w-full px-4 py-8 bg-slate-50 dark:bg-slate-800 border-2 border-dashed border-slate-300 dark:border-white/10 rounded-xl hover:border-[#006c55] dark:hover:border-emerald-400 transition-all flex flex-col items-center justify-center gap-3"
                            >
                                {imagePreview ? (
                                    <>
                                        {mediaType === 'video' ? (
                                            <video
                                                src={imagePreview}
                                                autoPlay
                                                loop
                                                muted
                                                playsInline
                                                className="w-24 h-24 object-cover rounded-xl"
                                            />
                                        ) : (
                                            <img src={imagePreview} alt="Preview" className="w-24 h-24 object-cover rounded-xl" />
                                        )}
                                        <p className="text-sm font-bold text-[#006c55] dark:text-emerald-400">
                                            Clique para trocar
                                        </p>
                                    </>
                                ) : (
                                    <>
                                        <Upload size={32} className="text-slate-400 dark:text-slate-500" />
                                        <div className="text-center">
                                            <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                                                Clique para fazer upload
                                            </p>
                                            <p className="text-xs text-slate-400 dark:text-slate-500">
                                                PNG, JPG, GIF ou Vídeo Curto (até {MAX_SHORT_VIDEO_SECONDS}s / {MAX_ANIMATED_MEDIA_MB}MB)
                                            </p>
                                        </div>
                                    </>
                                )}
                            </button>
                        </div>

                        {/* Size */}
                        <div>
                            <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-3">
                                Tamanho
                            </label>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs text-slate-500 dark:text-slate-400 mb-2">
                                        Largura
                                    </label>
                                    <div className="flex items-center gap-2">
                                        {sizes.map((size) => (
                                            <button
                                                key={`w-${size}`}
                                                onClick={() => setWidth(size)}
                                                className={`
                          flex-1 px-3 py-2 rounded-lg font-bold text-sm transition-all
                          ${width === size
                                                        ? 'bg-[#006c55] dark:bg-emerald-500 text-white'
                                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                                                    }
                        `}
                                            >
                                                {size}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-xs text-slate-500 dark:text-slate-400 mb-2">
                                        Altura
                                    </label>
                                    <div className="flex items-center gap-2">
                                        {sizes.map((size) => (
                                            <button
                                                key={`h-${size}`}
                                                onClick={() => setHeight(size)}
                                                className={`
                          flex-1 px-3 py-2 rounded-lg font-bold text-sm transition-all
                          ${height === size
                                                        ? 'bg-[#006c55] dark:bg-emerald-500 text-white'
                                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                                                    }
                        `}
                                            >
                                                {size}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Public Toggle */}
                        <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-800 rounded-xl">
                            <div>
                                <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                                    Emblema Público
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Outros usuários podem salvar e usar
                                </p>
                            </div>
                            <button
                                onClick={() => setIsPublic(!isPublic)}
                                className={`
                  relative w-14 h-8 rounded-full transition-all
                  ${isPublic ? 'bg-[#006c55] dark:bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'}
                `}
                            >
                                <div
                                    className={`
                    absolute top-1 w-6 h-6 bg-white rounded-full transition-all
                    ${isPublic ? 'left-7' : 'left-1'}
                  `}
                                />
                            </button>
                        </div>

                        {/* Submit Button */}
                        <button
                            onClick={handleCreate}
                            disabled={uploading || !imageFile || !name.trim()}
                            className={`
                w-full flex items-center justify-center gap-2 px-6 py-4 rounded-xl font-bold text-sm transition-all
                ${uploading || !imageFile || !name.trim()
                                    ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                                    : success
                                        ? 'bg-emerald-500 text-white'
                                        : 'bg-gradient-to-r from-[#006c55] to-[#00876a] dark:from-emerald-500 dark:to-emerald-600 text-white hover:from-[#005a46] hover:to-[#007a62] dark:hover:from-emerald-600 dark:hover:to-emerald-700 active:scale-95'
                                }
              `}
                        >
                            {uploading ? (
                                <>
                                    <Loader2 size={20} className="animate-spin" />
                                    Criando...
                                </>
                            ) : success ? (
                                <>
                                    <Check size={20} />
                                    Emblema Criado!
                                </>
                            ) : (
                                <>
                                    <ImageIcon size={20} />
                                    Criar Emblema
                                </>
                            )}
                        </button>
                    </div>

                    {/* Preview */}
                    <div className="flex flex-col items-center justify-center">
                        <div className="w-full max-w-sm">
                            <h3 className="text-lg font-black text-slate-900 dark:text-white mb-4 text-center">
                                Preview
                            </h3>
                            <div className="bg-slate-50 dark:bg-slate-800 rounded-2xl p-6">
                                <div
                                    className="relative grid gap-2 mx-auto"
                                    style={{
                                        gridTemplateColumns: `repeat(4, 1fr)`,
                                        gridTemplateRows: `repeat(4, 1fr)`,
                                        width: '240px',
                                        height: '240px'
                                    }}
                                >
                                    {/* Grid cells */}
                                    {Array.from({ length: 16 }).map((_, i) => {
                                        const col = i % 4;
                                        const row = Math.floor(i / 4);
                                        const isInBadge = col < width && row < height;

                                        return (
                                            <div
                                                key={i}
                                                className={`
                          rounded-lg transition-all
                          ${isInBadge
                                                        ? 'bg-gradient-to-br from-[#006c55] to-[#00876a] dark:from-emerald-500 dark:to-emerald-600'
                                                        : 'bg-slate-200 dark:bg-slate-700'
                                                    }
                        `}
                                            />
                                        );
                                    })}

                                    {/* Unified animated/image badge overlay */}
                                    {imagePreview && (
                                        <div
                                            className="absolute top-0 left-0 rounded-lg overflow-hidden shadow-md pointer-events-none"
                                            style={{
                                                width: `calc(${(width / 4) * 100}% - ${width < 4 ? 4 : 0}px)`,
                                                height: `calc(${(height / 4) * 100}% - ${height < 4 ? 4 : 0}px)`,
                                            }}
                                        >
                                            {mediaType === 'video' ? (
                                                <video
                                                    src={imagePreview}
                                                    autoPlay
                                                    loop
                                                    muted
                                                    playsInline
                                                    className="w-full h-full object-cover"
                                                />
                                            ) : (
                                                <img
                                                    src={imagePreview}
                                                    alt="Prévia do emblema"
                                                    className="w-full h-full object-cover"
                                                />
                                            )}
                                        </div>
                                    )}
                                </div>
                                <div className="mt-4 text-center">
                                    <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                                        {name || 'Nome do Emblema'}
                                    </p>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Tamanho: {width}x{height}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default CreateBadgeTab;
