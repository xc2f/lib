export const LIGHTBOX_MIN_ZOOM = 0.5
export const LIGHTBOX_MAX_ZOOM = 6
export const LIGHTBOX_MAX_INITIAL_RASTER_UPSCALE = 2.5

const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6] as const

export interface LightboxBaseSizeParams {
  naturalWidth: number
  naturalHeight: number
  viewportWidth: number
  viewportHeight: number
  isSvg: boolean
  hasCaption?: boolean
}

export interface LightboxBaseSize {
  width: number
  height: number
  initialScale: number
}

/**
 * Computes the initial fitted display dimensions for an image inside the lightbox.
 * - Large images shrink to fit within the viewport.
 * - SVGs scale crisply to fill the viewport with no artificial pixel cap.
 * - Small/wide raster diagrams (e.g. narrow flowcharts) upscale up to
 *   `LIGHTBOX_MAX_INITIAL_RASTER_UPSCALE` so labels are immediately legible
 *   without blowing up tiny icons across ultra-wide displays.
 */
export function computeLightboxBaseSize({
  naturalWidth,
  naturalHeight,
  viewportWidth,
  viewportHeight,
  isSvg,
  hasCaption = false,
}: LightboxBaseSizeParams): LightboxBaseSize | null {
  if (
    !Number.isFinite(naturalWidth) ||
    !Number.isFinite(naturalHeight) ||
    !Number.isFinite(viewportWidth) ||
    !Number.isFinite(viewportHeight) ||
    naturalWidth <= 0 ||
    naturalHeight <= 0 ||
    viewportWidth <= 0 ||
    viewportHeight <= 0
  ) {
    return null
  }

  const availWidth = Math.max(160, viewportWidth * 0.92)
  const availHeight = Math.max(160, viewportHeight * (hasCaption ? 0.76 : 0.84))
  const fitScale = Math.min(availWidth / naturalWidth, availHeight / naturalHeight)
  const initialScale = isSvg
    ? fitScale
    : Math.min(fitScale, LIGHTBOX_MAX_INITIAL_RASTER_UPSCALE)

  return {
    width: Math.max(1, Math.round(naturalWidth * initialScale)),
    height: Math.max(1, Math.round(naturalHeight * initialScale)),
    initialScale,
  }
}

export function clampLightboxZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1
  const clamped = Math.min(LIGHTBOX_MAX_ZOOM, Math.max(LIGHTBOX_MIN_ZOOM, zoom))
  return Math.round(clamped * 1000) / 1000
}

export function getNextLightboxZoom(
  currentZoom: number,
  direction: 'in' | 'out',
): number {
  if (direction === 'in') {
    for (const step of ZOOM_STEPS) {
      if (step > currentZoom + 0.01) return step
    }
    return LIGHTBOX_MAX_ZOOM
  }

  for (let i = ZOOM_STEPS.length - 1; i >= 0; i -= 1) {
    const step = ZOOM_STEPS[i]
    if (step < currentZoom - 0.01) return step
  }
  return LIGHTBOX_MIN_ZOOM
}

export function getDoubleTapZoom(baseHeight: number): number {
  if (!Number.isFinite(baseHeight) || baseHeight <= 0) return 2
  const target = Math.max(2, Math.min(4, 200 / baseHeight))
  return Math.round(target * 100) / 100
}

export function clampLightboxPan({
  panX,
  panY,
  renderedWidth,
  renderedHeight,
  stageWidth,
  stageHeight,
  overscrollMargin = 48,
}: {
  panX: number
  panY: number
  renderedWidth: number
  renderedHeight: number
  stageWidth: number
  stageHeight: number
  overscrollMargin?: number
}): { x: number; y: number } {
  const maxPanX =
    renderedWidth > stageWidth
      ? (renderedWidth - stageWidth) / 2 + overscrollMargin
      : 0
  const maxPanY =
    renderedHeight > stageHeight
      ? (renderedHeight - stageHeight) / 2 + overscrollMargin
      : 0

  return {
    x: maxPanX === 0 ? 0 : Math.min(maxPanX, Math.max(-maxPanX, panX)),
    y: maxPanY === 0 ? 0 : Math.min(maxPanY, Math.max(-maxPanY, panY)),
  }
}

export function zoomLightboxAtPoint({
  currentZoom,
  nextZoom,
  panX,
  panY,
  focalOffsetX,
  focalOffsetY,
  baseWidth,
  baseHeight,
  stageWidth,
  stageHeight,
}: {
  currentZoom: number
  nextZoom: number
  panX: number
  panY: number
  focalOffsetX: number
  focalOffsetY: number
  baseWidth: number
  baseHeight: number
  stageWidth: number
  stageHeight: number
}): { zoom: number; x: number; y: number } {
  const clampedZoom = clampLightboxZoom(nextZoom)
  const safeCurrentZoom = currentZoom > 0 ? currentZoom : 1
  const ratio = clampedZoom / safeCurrentZoom
  const rawPanX = focalOffsetX - ratio * (focalOffsetX - panX)
  const rawPanY = focalOffsetY - ratio * (focalOffsetY - panY)
  const clamped = clampLightboxPan({
    panX: rawPanX,
    panY: rawPanY,
    renderedWidth: baseWidth * clampedZoom,
    renderedHeight: baseHeight * clampedZoom,
    stageWidth,
    stageHeight,
  })
  return { zoom: clampedZoom, x: clamped.x, y: clamped.y }
}
