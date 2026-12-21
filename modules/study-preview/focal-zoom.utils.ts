/**
 * Motor matemático puro e determinístico de Zoom Focal e Pan (P01, P02).
 * Garante que o ponto do documento sob o ponto médio dos dois dedos permaneça
 * exatamente sob os dedos após a mudança de escala, com limites de zoom,
 * limites de pan, overscroll controlado e bloqueio de rotação acidental.
 */

export const MIN_STUDY_ZOOM = 0.6;
export const MAX_STUDY_ZOOM = 3.0;
export const MAX_OVERSCROLL_PX = 24;

export interface Point2D {
  x: number;
  y: number;
}

export interface ViewportRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface FocalZoomInput {
  startZoom: number;
  targetZoom: number;
  /** Ponto médio do gesto relativo ao viewport (stage) */
  focalViewport: Point2D;
  /** Scroll atual do viewport antes do commit */
  scrollLeft: number;
  scrollTop: number;
  /** Dimensões do conteúdo em escala 1.0 (base) */
  contentBaseWidth: number;
  contentBaseHeight: number;
  viewportWidth: number;
  viewportHeight: number;
}

export interface FocalZoomResult {
  zoom: number;
  ratio: number;
  scrollLeft: number;
  scrollTop: number;
  /** Coordenada exata no espaço do conteúdo (em pixels na escala base) */
  contentPoint: Point2D;
  /** Origem CSS para preview fluido durante o gesto */
  transformOrigin: string;
}

export function clampZoom(zoom: number, min = MIN_STUDY_ZOOM, max = MAX_STUDY_ZOOM): number {
  if (!Number.isFinite(zoom)) return 1;
  return Math.max(min, Math.min(max, +zoom.toFixed(3)));
}

export function computeMidpoint(p1: Point2D, p2: Point2D): Point2D {
  return {
    x: (p1.x + p2.x) / 2,
    y: (p1.y + p2.y) / 2,
  };
}

export function computeDistance(p1: Point2D, p2: Point2D): number {
  return Math.max(1, Math.hypot(p1.x - p2.x, p1.y - p2.y));
}

/**
 * Converte um ponto do viewport (relativo ao elemento de scroll) para coordenadas do conteúdo na escala base.
 */
export function viewportToContentPoint(
  focalViewport: Point2D,
  scrollLeft: number,
  scrollTop: number,
  currentZoom: number
): Point2D {
  const safeZoom = Math.max(0.01, currentZoom);
  return {
    x: (scrollLeft + focalViewport.x) / safeZoom,
    y: (scrollTop + focalViewport.y) / safeZoom,
  };
}

/**
 * Limita o pan dentro das dimensões reais do conteúdo escalado (com overscroll opcional controlado).
 */
export function clampPanScroll(
  scrollLeft: number,
  scrollTop: number,
  scaledContentWidth: number,
  scaledContentHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  allowOverscroll = false
): { scrollLeft: number; scrollTop: number } {
  const maxLeft = Math.max(0, scaledContentWidth - viewportWidth);
  const maxTop = Math.max(0, scaledContentHeight - viewportHeight);
  const pad = allowOverscroll ? MAX_OVERSCROLL_PX : 0;

  return {
    scrollLeft: Math.max(-pad, Math.min(maxLeft + pad, Math.round(scrollLeft))) || 0,
    scrollTop: Math.max(-pad, Math.min(maxTop + pad, Math.round(scrollTop))) || 0,
  };
}

/**
 * Calcula novo zoom e novo scroll mantendo `contentPoint` exatamente sob `focalViewport`.
 */
export function computeFocalZoomTransform(input: FocalZoomInput): FocalZoomResult {
  const startZoom = clampZoom(input.startZoom);
  const nextZoom = clampZoom(input.targetZoom);
  const ratio = nextZoom / Math.max(0.01, startZoom);

  // Garante que dedos iniciados fora do viewport sejam clampados às bordas válidas
  const clampedFocalX = Math.max(0, Math.min(input.viewportWidth, input.focalViewport.x));
  const clampedFocalY = Math.max(0, Math.min(input.viewportHeight, input.focalViewport.y));

  const contentPoint = viewportToContentPoint(
    { x: clampedFocalX, y: clampedFocalY },
    input.scrollLeft,
    input.scrollTop,
    startZoom
  );

  // Novo scroll para que contentPoint * nextZoom - nextScroll === clampedFocal
  const rawScrollLeft = contentPoint.x * nextZoom - clampedFocalX;
  const rawScrollTop = contentPoint.y * nextZoom - clampedFocalY;

  const scaledW = Math.max(input.viewportWidth, input.contentBaseWidth * nextZoom);
  const scaledH = Math.max(input.viewportHeight, input.contentBaseHeight * nextZoom);

  const clampedScroll = clampPanScroll(
    rawScrollLeft,
    rawScrollTop,
    scaledW,
    scaledH,
    input.viewportWidth,
    input.viewportHeight,
    false
  );

  return {
    zoom: nextZoom,
    ratio,
    scrollLeft: clampedScroll.scrollLeft,
    scrollTop: clampedScroll.scrollTop,
    contentPoint,
    transformOrigin: `${Math.round(input.scrollLeft + clampedFocalX)}px ${Math.round(
      input.scrollTop + clampedFocalY
    )}px`,
  };
}

/**
 * Rotação por gesto de 2 dedos é explicitamente bloqueada (sempre 0°) para evitar rotação acidental.
 * A rotação do documento ocorre apenas por ação explícita do botão "Girar 90°".
 */
export function getGestureRotationDegrees(): 0 {
  return 0;
}
