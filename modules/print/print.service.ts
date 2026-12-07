
import {
  collection,
  addDoc,
  updateDoc,
  doc,
  deleteDoc,
  query,
  orderBy,
  limit,
  onSnapshot,
  Unsubscribe,
  where
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, auth, storage } from '../../firebase';
import { PrintRequest } from '../../types';

export class PrintService {
  private static collectionName = 'printRequests';

  static async uploadFile(file: File): Promise<string> {
    const fileRef = ref(storage, `print-files/${Date.now()}_${file.name}`);
    const snapshot = await uploadBytes(fileRef, file);
    return getDownloadURL(snapshot.ref);
  }

  static async createRequest(data: Partial<PrintRequest>) {
    const payload = {
      ...data,
      customerName: data.customerName?.trim() || auth.currentUser?.displayName || 'Cliente Visitante',
      customerId: data.customerId || auth.currentUser?.uid || 'guest',
      timestamp: Date.now(),
      status: 'pending' as const,
      archived: false,
      pickupCode: data.pickupCode || Math.floor(1000 + Math.random() * 9000).toString()
    };
    
    // Deep strip any invalid Firestore types (undefined, NaN, Proxy, Functions) before network call
    const cleanPayload = JSON.parse(JSON.stringify(payload));
    
    console.log('[PrintService] Sending clean payload to Firestore:', cleanPayload);
    
    return addDoc(collection(db, this.collectionName), cleanPayload);
  }

  /**
   * Assina um único pedido pelo ID (útil para visitantes sem login acompanharem pedidos feitos na vitrine)
   */
  static subscribeToOrderById(orderId: string, callback: (order: PrintRequest | null) => void): Unsubscribe {
    return onSnapshot(
      doc(db, this.collectionName, orderId),
      (snap) => {
        if (!snap.exists()) {
          callback(null);
          return;
        }
        callback({ id: snap.id, ...snap.data() } as PrintRequest);
      },
      (error) => {
        console.warn(`[PrintService] Error subscribing to order ${orderId}:`, error);
        callback(null);
      }
    );
  }

  /**
   * Assina os pedidos de uma gráfica específica (para o Dashboard)
   */
  static subscribeToShopOrders(stationId: string, ownerEmail: string, isAdmin: boolean, callback: (requests: PrintRequest[]) => void): Unsubscribe {
    const constraints: any[] = [
      where('stationId', '==', stationId),
      // orderBy('timestamp', 'desc'), // Removido temporariamente para depuração de índice
      limit(100)
    ];

    // Se NÃO for admin, aplica o filtro de email do proprietário
    if (!isAdmin) {
      constraints.push(where('stationOwnerEmail', '==', ownerEmail.trim().toLowerCase()));
    }

    const q = query(collection(db, this.collectionName), ...constraints);

    return onSnapshot(q, (snapshot) => {
      const requests = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as PrintRequest));
      callback(requests);
    });
  }

  static subscribeToRequests(callback: (requests: PrintRequest[]) => void): Unsubscribe {
    const q = query(
      collection(db, this.collectionName),
      orderBy('timestamp', 'desc'),
      limit(100)
    );
    return onSnapshot(q, (snapshot) => {
      const requests = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as PrintRequest));
      callback(requests);
    });
  }

  static subscribeToUserRequests(userId: string, callback: (requests: PrintRequest[]) => void): Unsubscribe {
    const q = query(
      collection(db, this.collectionName),
      where('customerId', '==', userId),
      orderBy('timestamp', 'desc')
    );
    return onSnapshot(q, (snapshot) => {
      const requests = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as PrintRequest));
      callback(requests);
    });
  }

  static async updateStatus(id: string, status: PrintRequest['status']) {
    return updateDoc(doc(db, this.collectionName, id), { status });
  }

  static async updateRequest(id: string, data: Partial<PrintRequest>) {
    return updateDoc(doc(db, this.collectionName, id), data);
  }

  static async toggleArchive(id: string, archived: boolean) {
    return updateDoc(doc(db, this.collectionName, id), { archived });
  }

  static async deleteRequest(id: string) {
    return deleteDoc(doc(db, this.collectionName, id));
  }

  /**
   * Calcula a posição de um pedido na fila de uma gráfica específica
   */
  static calculateQueuePosition(requests: PrintRequest[], currentRequest: PrintRequest): number {
    const queueRequests = requests
      .filter(r =>
        r.stationId === currentRequest.stationId &&
        r.status === 'pending' &&
        !r.archived
      )
      .sort((a, b) => {
        // Urgent orders come first
        if (a.priority === 'urgent' && b.priority !== 'urgent') return -1;
        if (a.priority !== 'urgent' && b.priority === 'urgent') return 1;
        // Within same priority, sort by timestamp (oldest first)
        return a.timestamp - b.timestamp;
      });

    console.log(`[PrintService] Calculating queue for order ${currentRequest.id}:`, {
      stationId: currentRequest.stationId,
      totalRequests: requests.length,
      filteredRequests: queueRequests.length,
      currentStatus: currentRequest.status,
      currentArchived: currentRequest.archived,
      currentPriority: currentRequest.priority,
      queueDetails: queueRequests.map(r => ({
        id: r.id,
        timestamp: r.timestamp,
        date: new Date(r.timestamp).toLocaleString('pt-BR'),
        customerId: r.customerId,
        customerName: r.customerName,
        fileName: r.fileName,
        status: r.status,
        archived: r.archived,
        priority: r.priority
      }))
    });

    const position = queueRequests.findIndex(r => r.id === currentRequest.id);
    return position >= 0 ? position + 1 : 0;
  }

  /**
   * Assina todos os pedidos pendentes de uma gráfica específica (para calcular posição na fila)
   * Filtra status/archived e ordena por timestamp no cliente para evitar dependência de índice composto.
   */
  static subscribeToStationPendingRequests(stationId: string, callback: (requests: PrintRequest[]) => void): Unsubscribe {
    const q = query(
      collection(db, this.collectionName),
      where('stationId', '==', stationId)
    );

    return onSnapshot(
      q,
      { includeMetadataChanges: true },
      (snapshot) => {
        if (snapshot.metadata.fromCache) return;

        const requests = snapshot.docs
          .map(doc => ({
            id: doc.id,
            ...doc.data()
          } as PrintRequest))
          .filter(req => req.status === 'pending' && req.archived === false)
          .sort((a, b) => (Number(a.timestamp) || 0) - (Number(b.timestamp) || 0));

        callback(requests);
      },
      (error) => {
        console.warn(`[PrintService] Error subscribing to station ${stationId} queue:`, error);
        callback([]);
      }
    );
  }
}
