export type MoodType = 'happy' | 'neutral' | 'unmotivated' | 'frustrated';

export interface MoodVoteRecord {
  userId: string;
  mood: MoodType;
  updatedAt?: number;
}

export interface MoodStatItem {
  type: MoodType;
  count: number;
  percentage: number;
}

export interface MoodDistribution {
  total: number;
  items: Record<MoodType, MoodStatItem>;
}

/**
 * Calcula a distribuição percentual e absoluta das respostas do Termômetro Semanal
 * para exibição analítica na visão do professor.
 */
export function calculateMoodDistribution(votes: MoodVoteRecord[]): MoodDistribution {
  const counts: Record<MoodType, number> = {
    happy: 0,
    neutral: 0,
    unmotivated: 0,
    frustrated: 0,
  };

  for (const v of votes) {
    if (v && Object.prototype.hasOwnProperty.call(counts, v.mood)) {
      counts[v.mood] += 1;
    }
  }

  const total = counts.happy + counts.neutral + counts.unmotivated + counts.frustrated;
  const pct = (n: number) => (total === 0 ? 0 : Math.round((n / total) * 100));

  return {
    total,
    items: {
      happy: { type: 'happy', count: counts.happy, percentage: pct(counts.happy) },
      neutral: { type: 'neutral', count: counts.neutral, percentage: pct(counts.neutral) },
      unmotivated: { type: 'unmotivated', count: counts.unmotivated, percentage: pct(counts.unmotivated) },
      frustrated: { type: 'frustrated', count: counts.frustrated, percentage: pct(counts.frustrated) },
    },
  };
}

export interface InteractiveFAQItem {
  id: string;
  question: string;
  answer: string;
  isPublic?: boolean;
  status?: 'answered' | 'pending';
  askedByUid?: string;
  askedByName?: string;
}

/**
 * Filtra as perguntas do FAQ conforme o papel:
 * - Professor/Admin vê todas (públicas, privadas e pendentes para responder).
 * - Aluno vê todas as públicas (ou legadas sem `isPublic`) + suas próprias perguntas enviadas.
 */
export function filterVisibleFaqs<T extends InteractiveFAQItem>(
  faqs: T[],
  userId: string | undefined,
  isTeacher: boolean
): T[] {
  if (isTeacher) return faqs;
  return faqs.filter((item) => {
    const isLegacyOrPublic = item.isPublic !== false && item.status !== 'pending';
    const isOwnQuestion = Boolean(userId && item.askedByUid === userId);
    return isLegacyOrPublic || isOwnQuestion;
  });
}
