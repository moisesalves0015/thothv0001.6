/**
 * Utilitários compartilhados de mídia (imagens, GIFs animados e vídeos curtos)
 * usados no Papel de Parede (Background) e no Mural de Emblemas.
 */

export type AnimatedMediaType = 'video' | 'gif' | 'image';

export const MAX_SHORT_VIDEO_SECONDS = 15;
export const MAX_ANIMATED_MEDIA_MB = 15;
export const ACCEPTED_ANIMATED_MEDIA_ATTR = 'image/*,video/mp4,video/webm,video/quicktime';

const VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v)(\?|$|#)/i;
const GIF_EXT_RE = /\.gif(\?|$|#)/i;

export function isVideoUrl(url?: string | null): boolean {
  const clean = String(url || '').trim();
  if (!clean) return false;
  if (/^data:video\//i.test(clean)) return true;
  if (VIDEO_EXT_RE.test(clean)) return true;
  if (/video%2F/i.test(clean) || clean.includes('#thoth-video')) return true;
  return false;
}

export function isGifUrl(url?: string | null): boolean {
  const clean = String(url || '').trim();
  if (!clean) return false;
  if (/^data:image\/gif/i.test(clean)) return true;
  if (GIF_EXT_RE.test(clean)) return true;
  if (/image%2Fgif/i.test(clean)) return true;
  return false;
}

export function detectMediaTypeFromFile(file: File): 'video' | 'gif' | 'image' {
  if (file.type.startsWith('video/') || VIDEO_EXT_RE.test(file.name)) return 'video';
  if (file.type === 'image/gif' || GIF_EXT_RE.test(file.name)) return 'gif';
  return 'image';
}

export function validateAnimatedMediaFile(
  file: File,
  maxMb = MAX_ANIMATED_MEDIA_MB
): { ok: true; mediaType: 'video' | 'gif' | 'image' } | { ok: false; error: string } {
  const mediaType = detectMediaTypeFromFile(file);
  const isImage = file.type.startsWith('image/');
  const isAllowedVideo =
    file.type === 'video/mp4' ||
    file.type === 'video/webm' ||
    file.type === 'video/quicktime' ||
    VIDEO_EXT_RE.test(file.name);

  if (!isImage && !isAllowedVideo) {
    return {
      ok: false,
      error: 'Formato não suportado. Envie uma imagem, GIF ou vídeo curto (MP4, WebM ou MOV).',
    };
  }

  if (file.size > maxMb * 1024 * 1024) {
    return {
      ok: false,
      error: `Arquivo muito grande. O limite máximo é de ${maxMb}MB.`,
    };
  }

  return { ok: true, mediaType };
}

/**
 * Valida duração de vídeos curtos no navegador (até maxSeconds, padrão 15s).
 */
export function validateShortVideoDuration(
  file: File,
  maxSeconds = MAX_SHORT_VIDEO_SECONDS
): Promise<{ ok: boolean; duration?: number; error?: string }> {
  if (detectMediaTypeFromFile(file) !== 'video') {
    return Promise.resolve({ ok: true });
  }
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return Promise.resolve({ ok: true });
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;

    const cleanup = () => {
      URL.revokeObjectURL(objectUrl);
      video.removeAttribute('src');
      video.load();
    };

    const timeoutId = window.setTimeout(() => {
      cleanup();
      resolve({ ok: true });
    }, 4000);

    video.onloadedmetadata = () => {
      window.clearTimeout(timeoutId);
      const duration = Number(video.duration) || 0;
      cleanup();
      if (duration > maxSeconds + 0.5) {
        resolve({
          ok: false,
          duration,
          error: `O vídeo tem ${Math.ceil(duration)}s. Envie um vídeo curto de até ${maxSeconds} segundos.`,
        });
      } else {
        resolve({ ok: true, duration });
      }
    };

    video.onerror = () => {
      window.clearTimeout(timeoutId);
      cleanup();
      resolve({ ok: false, error: 'Não foi possível ler o vídeo selecionado. Tente MP4 ou WebM.' });
    };

    video.src = objectUrl;
  });
}
