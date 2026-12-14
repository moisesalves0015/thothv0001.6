import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../../firebase';
import type { AdCampaign } from './marketing.utils';

const CACHE_TTL_MS = 2 * 60 * 1000; // 2 minutos

let cachedCampaigns: AdCampaign[] | null = null;
let cachedAt = 0;
let inFlightPromise: Promise<AdCampaign[]> | null = null;

/**
 * Cache compartilhado em memória com deduplicação de requisições em voo:
 * Em vez de cada BoxOverlayAd e PlatformAdSlot disparar sua própria query ao Firestore
 * (competindo com o carregamento do Feed, Conexões, Impressões e Lembretes),
 * todos os slots compartilham uma única consulta leve e não bloqueante.
 */
export async function getActiveAdCampaignsCached(): Promise<AdCampaign[]> {
  const now = Date.now();
  if (cachedCampaigns && now - cachedAt < CACHE_TTL_MS) {
    return cachedCampaigns;
  }
  if (inFlightPromise) {
    return inFlightPromise;
  }

  inFlightPromise = getDocs(
    query(collection(db, 'adCampaigns'), where('status', '==', 'active'))
  )
    .then((snap) => {
      cachedCampaigns = snap.docs.map((d) => ({ id: d.id, ...d.data() } as AdCampaign));
      cachedAt = Date.now();
      return cachedCampaigns;
    })
    .catch(() => cachedCampaigns || [])
    .finally(() => {
      inFlightPromise = null;
    });

  return inFlightPromise;
}

export function invalidateActiveAdCampaignsCache(): void {
  cachedCampaigns = null;
  cachedAt = 0;
}
