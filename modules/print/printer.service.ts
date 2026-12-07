import {
    collection,
    addDoc,
    updateDoc,
    doc,
    deleteDoc,
    query,
    where,
    getDocs,
    getDoc,
    onSnapshot,
    Unsubscribe,
    serverTimestamp
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../../firebase';

export type ServiceCategory =
    | 'impressao'
    | 'encadernacao'
    | 'papelaria'
    | 'grande_formato'
    | 'fotografia'
    | 'personalizados';

export interface ServiceItem {
    id: string;
    name: string;
    description: string;
    basePrice: number;
    pricePerPage: number;
    colorPrice: number;
    type: 'document' | 'photo' | 'poster' | 'banner' | 'other';
    category?: ServiceCategory;
    imageUrl?: string;
    popular?: boolean;
    specifications?: string[];
    minPages: number;
    maxPages: number;
    minCopies?: number;
    turnaroundTime: number; // hours
    isActive: boolean;
    supportsColor?: boolean;
    supportsDuplex?: boolean;
    supportsFileUpload?: boolean;
    unitLabel?: string;
}

export interface ShopReview {
    id: string;
    authorName: string;
    authorAvatar?: string;
    rating: number;
    comment: string;
    serviceName?: string;
    createdAt: number;
}

export interface WorkingHoursSchedule {
    monday: string;
    tuesday: string;
    wednesday: string;
    thursday: string;
    friday: string;
    saturday: string;
    sunday: string;
}

export interface FinishingPrices {
    spiral: number;
    thermal: number;
    hardcover: number;
    stapled: number;
    punched: number;
    laminating: number;
    urgentFee: number;
}

export type PaymentOptionId = 'pix' | 'credit' | 'debit' | 'cash' | 'boleto';
export type DeliveryOptionId = 'pickup' | 'delivery' | 'express';

export interface PrinterStation {
    id: string;
    name: string;
    stationId: string;
    accessCode: string;
    ownerEmail: string;
    commissionRate: number;
    phoneNumber: string;
    address: string;
    managerName: string;
    status: 'active' | 'inactive';
    isOpen: boolean; // Status de aberta/fechada
    prices: { pb: number; color: number }; // Preços por página
    services?: ServiceItem[];
    workingHours: string; // Resumo: Ex: "08:00 - 18:00"
    discounts: {
        active: boolean;
        percentage: number;
        label?: string;
        couponCode?: string;
    };
    // Campos da Vitrine Pública / CRM da Gráfica
    slogan?: string;
    description?: string;
    logoUrl?: string;
    coverImageUrl?: string;
    whatsapp?: string;
    publicEmail?: string;
    website?: string;
    announcement?: string;
    averageResponseTime?: string;
    socialMedia?: {
        instagram?: string;
        facebook?: string;
        linkedin?: string;
        tiktok?: string;
    };
    schedule?: WorkingHoursSchedule;
    paymentMethods?: PaymentOptionId[];
    pixKey?: string;
    deliveryOptions?: DeliveryOptionId[];
    features?: string[];
    finishingPrices?: FinishingPrices;
    rating?: number;
    reviewsCount?: number;
    reviews?: ShopReview[];
    followersCount?: number;
    lastSeen?: any;
    createdAt: any;
    updatedAt?: any;
}

export const DEFAULT_SCHEDULE: WorkingHoursSchedule = {
    monday: '08:00 - 18:00',
    tuesday: '08:00 - 18:00',
    wednesday: '08:00 - 18:00',
    thursday: '08:00 - 18:00',
    friday: '08:00 - 18:00',
    saturday: '09:00 - 13:00',
    sunday: 'Fechado',
};

export const DEFAULT_FINISHING_PRICES: FinishingPrices = {
    spiral: 5.0,
    thermal: 12.0,
    hardcover: 25.0,
    stapled: 0.5,
    punched: 0.2,
    laminating: 3.5,
    urgentFee: 2.0,
};

export const DEFAULT_PAYMENT_METHODS: PaymentOptionId[] = ['pix', 'credit', 'debit', 'cash'];
export const DEFAULT_DELIVERY_OPTIONS: DeliveryOptionId[] = ['pickup', 'express'];

export function createDefaultServices(prices?: { pb?: number; color?: number }): ServiceItem[] {
    const pb = prices?.pb ?? 0.25;
    const color = prices?.color ?? 1.0;

    return [
        {
            id: 'svc-impressao-rapida',
            name: 'Impressão Acadêmica A4',
            description: 'Impressões rápidas para apostilas, artigos, listas de exercícios e provas em papel sulfite 75g.',
            basePrice: pb,
            pricePerPage: pb,
            colorPrice: color,
            type: 'document',
            category: 'impressao',
            imageUrl: 'https://images.unsplash.com/photo-1586281380349-632531db7ed4?w=800&q=80',
            popular: true,
            specifications: ['Papel Sulfite 75g/m²', 'Preto & Branco ou Colorido', 'Opção Frente e Verso (5% OFF)', 'Retirada rápida sem filas'],
            minPages: 1,
            maxPages: 500,
            minCopies: 1,
            turnaroundTime: 1,
            isActive: true,
            supportsColor: true,
            supportsDuplex: true,
            supportsFileUpload: true,
            unitLabel: 'por página',
        },
        {
            id: 'svc-encadernacao-tcc',
            name: 'Encadernação & Apostilas',
            description: 'Acabamento profissional em espiral, térmica ou capa dura para TCCs, relatórios e apostilas completas.',
            basePrice: 5.0,
            pricePerPage: pb,
            colorPrice: color,
            type: 'document',
            category: 'encadernacao',
            imageUrl: 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=800&q=80',
            popular: true,
            specifications: ['Espiral transparente ou preta', 'Capa acetato + contracapa rígida', 'Opção Capa Dura para TCC', 'Furação precisa'],
            minPages: 1,
            maxPages: 400,
            minCopies: 1,
            turnaroundTime: 2,
            isActive: true,
            supportsColor: true,
            supportsDuplex: true,
            supportsFileUpload: true,
            unitLabel: 'acabamento + pgs',
        },
        {
            id: 'svc-banner-poster',
            name: 'Pôsteres & Banners Acadêmicos',
            description: 'Impressão em alta definição para congressos, iniciação científica, eventos e apresentações.',
            basePrice: 35.0,
            pricePerPage: 0,
            colorPrice: 0,
            type: 'poster',
            category: 'grande_formato',
            imageUrl: 'https://images.unsplash.com/photo-1561070791-2526d30994b5?w=800&q=80',
            popular: false,
            specifications: ['Alta resolução fotográfica', 'Lona fosca ou Papel Couchê', 'Acabamento com bastão e cordinha', 'Ideal para congressos'],
            minPages: 1,
            maxPages: 10,
            minCopies: 1,
            turnaroundTime: 6,
            isActive: true,
            supportsColor: true,
            supportsDuplex: false,
            supportsFileUpload: true,
            unitLabel: 'por unidade',
        },
        {
            id: 'svc-cartoes-papelaria',
            name: 'Cartões, Panfletos & Certificados',
            description: 'Materiais em papel couchê de alta gramatura para ligas acadêmicas, empresas juniores e eventos.',
            basePrice: 1.5,
            pricePerPage: 0,
            colorPrice: 0,
            type: 'other',
            category: 'papelaria',
            imageUrl: 'https://images.unsplash.com/photo-1589829085413-56de8ae18c73?w=800&q=80',
            popular: false,
            specifications: ['Papel Couchê 250g / 300g', 'Cores vivas de alta nitidez', 'Corte reto profissional', 'Frente ou frente e verso'],
            minPages: 1,
            maxPages: 200,
            minCopies: 10,
            turnaroundTime: 4,
            isActive: true,
            supportsColor: true,
            supportsDuplex: true,
            supportsFileUpload: true,
            unitLabel: 'por unidade',
        },
    ];
}

export class PrinterService {
    private static collectionName = 'printerStations';

    static async registerStation(
        data: Omit<PrinterStation, 'id' | 'createdAt' | 'status' | 'isOpen' | 'prices' | 'workingHours' | 'discounts'>
    ) {
        const defaultPrices = { pb: 0.15, color: 1.0 };
        return addDoc(collection(db, this.collectionName), {
            ...data,
            ownerEmail: data.ownerEmail.trim().toLowerCase(),
            commissionRate: Number(data.commissionRate) || 0,
            status: 'active',
            isOpen: true,
            prices: defaultPrices,
            workingHours: '08:00 - 18:00',
            schedule: DEFAULT_SCHEDULE,
            finishingPrices: DEFAULT_FINISHING_PRICES,
            paymentMethods: DEFAULT_PAYMENT_METHODS,
            deliveryOptions: DEFAULT_DELIVERY_OPTIONS,
            services: createDefaultServices(defaultPrices),
            discounts: { active: false, percentage: 0, label: 'Desconto Especial' },
            slogan: 'Impressão rápida e acabamento profissional para sua rotina acadêmica.',
            description: 'Atendimento ágil com envio online de arquivos, acompanhamento em tempo real e retirada sem filas.',
            averageResponseTime: '~10 min',
            features: ['Impressão Digital', 'Envio Online sem Filas', 'Acabamento Profissional', 'Retirada Expressa'],
            rating: 5.0,
            reviewsCount: 0,
            reviews: [],
            followersCount: 0,
            createdAt: serverTimestamp()
        });
    }

    static async updateStation(id: string, data: Partial<PrinterStation>) {
        // Strip undefined keys recursively so Firestore never throws on undefined fields
        const cleanData = JSON.parse(JSON.stringify(data));
        return updateDoc(doc(db, this.collectionName, id), {
            ...cleanData,
            updatedAt: serverTimestamp()
        });
    }

    static async deleteStation(id: string) {
        return deleteDoc(doc(db, this.collectionName, id));
    }

    static async uploadStationAsset(
        stationId: string,
        folder: 'logo' | 'cover' | 'services',
        file: File
    ): Promise<string> {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const assetRef = ref(storage, `printer-stations/${stationId}/${folder}/${Date.now()}_${safeName}`);
        const snapshot = await uploadBytes(assetRef, file);
        return getDownloadURL(snapshot.ref);
    }

    static async addReview(
        stationDocId: string,
        reviewInput: Omit<ShopReview, 'id' | 'createdAt'>
    ): Promise<ShopReview> {
        const stationRef = doc(db, this.collectionName, stationDocId);
        const snap = await getDoc(stationRef);
        const existingData = snap.exists() ? (snap.data() as PrinterStation) : null;
        const currentReviews: ShopReview[] = Array.isArray(existingData?.reviews) ? existingData.reviews : [];

        const newReview: ShopReview = {
            id: `rev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            authorName: reviewInput.authorName.trim() || 'Cliente',
            authorAvatar: reviewInput.authorAvatar,
            rating: Math.min(5, Math.max(1, Math.round(reviewInput.rating))),
            comment: reviewInput.comment.trim(),
            serviceName: reviewInput.serviceName,
            createdAt: Date.now(),
        };

        const updatedReviews = [newReview, ...currentReviews].slice(0, 100);
        const avgRating =
            updatedReviews.reduce((acc, item) => acc + item.rating, 0) / updatedReviews.length;

        const cleanReviews = JSON.parse(JSON.stringify(updatedReviews));

        await updateDoc(stationRef, {
            reviews: cleanReviews,
            reviewsCount: updatedReviews.length,
            rating: Number(avgRating.toFixed(1)),
        });

        return newReview;
    }

    static async incrementFollowers(stationDocId: string, currentCount: number, delta: 1 | -1) {
        const nextCount = Math.max(0, (currentCount || 0) + delta);
        await updateDoc(doc(db, this.collectionName, stationDocId), {
            followersCount: nextCount,
        });
    }

    /**
     * Verifica se o usuário tem alguma impressora vinculada pelo email.
     */
    static async checkUserPrinterAccess(email: string): Promise<boolean> {
        if (!email) return false;
        const q = query(
            collection(db, this.collectionName),
            where('ownerEmail', '==', email.trim().toLowerCase()),
            where('status', '==', 'active')
        );
        const snap = await getDocs(q);
        return !snap.empty;
    }

    static subscribeToStations(callback: (stations: PrinterStation[]) => void): Unsubscribe {
        const q = query(collection(db, this.collectionName), where('status', '==', 'active'));
        return onSnapshot(q, (snapshot) => {
            const stations = snapshot.docs.map(docSnap => ({
                id: docSnap.id,
                ...docSnap.data()
            } as PrinterStation));
            callback(stations);
        });
    }

    /**
     * Assina em tempo real uma gráfica específica pelo stationId público (ex: /pd/CAMPUS-01)
     * Também aceita fallback por document ID direto caso a URL use o doc.id.
     */
    static subscribeToStationByExternalId(
        stationId: string,
        callback: (station: PrinterStation | null) => void,
        onError?: (error: Error) => void
    ): Unsubscribe {
        const cleanId = stationId.trim();
        const q = query(
            collection(db, this.collectionName),
            where('stationId', '==', cleanId)
        );

        return onSnapshot(
            q,
            async (snapshot) => {
                if (!snapshot.empty) {
                    const first = snapshot.docs[0];
                    const data = { id: first.id, ...first.data() } as PrinterStation;
                    callback(data.status === 'inactive' ? null : data);
                    return;
                }

                // Fallback: tentar buscar pelo ID do documento caso a rota use doc.id
                try {
                    const directSnap = await getDoc(doc(db, this.collectionName, cleanId));
                    if (directSnap.exists()) {
                        const data = { id: directSnap.id, ...directSnap.data() } as PrinterStation;
                        callback(data.status === 'inactive' ? null : data);
                        return;
                    }
                } catch {
                    // ignore fallback error
                }

                callback(null);
            },
            (error) => {
                console.error('[PrinterService] Erro ao assinar estação:', error);
                onError?.(error);
            }
        );
    }

    static async validateCredentials(stationId: string, accessCode: string): Promise<PrinterStation | null> {
        const q = query(
            collection(db, this.collectionName),
            where('stationId', '==', stationId.trim()),
            where('accessCode', '==', accessCode.trim()),
            where('status', '==', 'active')
        );

        const querySnapshot = await getDocs(q);
        if (!querySnapshot.empty) {
            const docSnap = querySnapshot.docs[0];
            return { id: docSnap.id, ...docSnap.data() } as PrinterStation;
        }
        return null;
    }

    static async getStationByExternalId(stationId: string): Promise<PrinterStation | null> {
        const cleanId = stationId.trim();
        const q = query(
            collection(db, this.collectionName),
            where('stationId', '==', cleanId),
            where('status', '==', 'active')
        );
        const querySnapshot = await getDocs(q);
        if (!querySnapshot.empty) {
            const docSnap = querySnapshot.docs[0];
            return { id: docSnap.id, ...docSnap.data() } as PrinterStation;
        }
        const directSnap = await getDoc(doc(db, this.collectionName, cleanId));
        if (directSnap.exists()) {
            const data = { id: directSnap.id, ...directSnap.data() } as PrinterStation;
            return data.status === 'active' ? data : null;
        }
        return null;
    }

    static async getStationByOwnerEmail(email: string): Promise<PrinterStation | null> {
        if (!email) return null;
        const q = query(
            collection(db, this.collectionName),
            where('ownerEmail', '==', email.trim().toLowerCase()),
            where('status', '==', 'active')
        );
        const querySnapshot = await getDocs(q);
        if (!querySnapshot.empty) {
            const docSnap = querySnapshot.docs[0];
            return { id: docSnap.id, ...docSnap.data() } as PrinterStation;
        }
        return null;
    }
}
