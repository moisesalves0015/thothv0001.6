/**
 * Utilitários puros para validação, posicionamento e normalização de Emblemas.
 */

export const BADGE_GRID_COLS = 20;
export const BADGE_GRID_ROWS = 8;
export const BADGE_MOBILE_SPLIT_COL = 10;

export interface OccupiedBadgeRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BadgeDraftInput {
  name: string;
  width: number;
  height: number;
  hasMedia: boolean;
  creatorId?: string | null;
}

/**
 * Valida os dados mínimos antes de iniciar upload/criação de um emblema.
 */
export function validateBadgeDraft(input: BadgeDraftInput): { ok: true } | { ok: false; error: string } {
  if (!input.creatorId || input.creatorId === 'anonymous') {
    return { ok: false, error: 'Faça login novamente para criar um emblema.' };
  }
  const trimmedName = String(input.name || '').trim();
  if (trimmedName.length < 2 || trimmedName.length > 40) {
    return { ok: false, error: 'O nome do emblema deve ter entre 2 e 40 caracteres.' };
  }
  if (!input.hasMedia) {
    return { ok: false, error: 'Selecione uma imagem, GIF ou vídeo curto para o emblema.' };
  }
  if (input.width < 1 || input.width > 4 || input.height < 1 || input.height > 4) {
    return { ok: false, error: 'Dimensões do emblema devem estar entre 1x1 e 4x4 blocos.' };
  }
  return { ok: true };
}

/**
 * Verifica se um retângulo (x, y, width, height) é válido no mural 20x8
 * respeitando o limite central (x = 10) para compatibilidade mobile e sem colisões.
 */
export function isBadgePositionAvailable(
  x: number,
  y: number,
  width: number,
  height: number,
  occupied: OccupiedBadgeRect[]
): boolean {
  if (x < 0 || y < 0 || x + width > BADGE_GRID_COLS || y + height > BADGE_GRID_ROWS) {
    return false;
  }

  // Não pode cruzar a fronteira x = 10 (bloco superior/inferior no mobile)
  const startBlock = x < BADGE_MOBILE_SPLIT_COL ? 1 : 2;
  const endBlock = x + width - 1 < BADGE_MOBILE_SPLIT_COL ? 1 : 2;
  if (startBlock !== endBlock) return false;

  return !occupied.some((slot) => {
    const sw = Number(slot.width) || 1;
    const sh = Number(slot.height) || 1;
    const sx = Number(slot.x) || 0;
    const sy = Number(slot.y) || 0;
    return !(x + width <= sx || sx + sw <= x || y + height <= sy || sy + sh <= y);
  });
}

/**
 * Encontra a primeira posição livre no mural 20x8 para o novo emblema.
 * Se o mural estiver completamente cheio, faz fallback seguro para (0, 0).
 */
export function findFirstFreeBadgeSlot(
  occupied: OccupiedBadgeRect[],
  width: number,
  height: number
): { x: number; y: number } {
  for (let y = 0; y <= BADGE_GRID_ROWS - height; y++) {
    for (let x = 0; x <= BADGE_GRID_COLS - width; x++) {
      if (isBadgePositionAvailable(x, y, width, height, occupied)) {
        return { x, y };
      }
    }
  }
  return { x: 0, y: 0 };
}

/**
 * Garante que a imagem/mídia salva no Firestore nunca seja um data:URL gigante (> 1MB).
 */
export function isSafeBadgeMediaUrl(url: string): boolean {
  const clean = String(url || '').trim();
  if (!clean) return false;
  if (clean.startsWith('blob:')) return false;
  if (clean.startsWith('data:')) {
    // Firestore tem limite de 1MB por documento; nunca aceitar data URLs grandes
    return clean.length < 300_000;
  }
  return /^https?:\/\//i.test(clean);
}
