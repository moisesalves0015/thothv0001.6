export const createImage = (url: string): Promise<HTMLImageElement> =>
    new Promise((resolve, reject) => {
        const image = new Image()
        image.addEventListener('load', () => resolve(image))
        image.addEventListener('error', (error) => reject(error))
        if (!url.startsWith('data:') && !url.startsWith('blob:')) {
            image.setAttribute('crossOrigin', 'anonymous')
        }
        image.src = url
    })

export function getRadianAngle(degreeValue: number) {
    return (degreeValue * Math.PI) / 180
}

/**
 * Returns the new bounding area of a rotated rectangle.
 */
export function rotateSize(width: number, height: number, rotation: number) {
    const rotRad = getRadianAngle(rotation)

    return {
        width:
            Math.abs(Math.cos(rotRad) * width) + Math.abs(Math.sin(rotRad) * height),
        height:
            Math.abs(Math.sin(rotRad) * width) + Math.abs(Math.cos(rotRad) * height),
    }
}

export interface PixelCropArea {
    x: number;
    y: number;
    width: number;
    height: number;
}

const MAX_BADGE_OUTPUT_DIM = 1024;

async function renderCroppedCanvas(
    imageSrc: string,
    pixelCrop?: PixelCropArea | null,
    rotation = 0,
    flip = { horizontal: false, vertical: false },
    aspectRatio?: number
): Promise<HTMLCanvasElement | null> {
    const image = await createImage(imageSrc)
    const rotCanvas = document.createElement('canvas')
    const rotCtx = rotCanvas.getContext('2d')

    if (!rotCtx) {
        return null
    }

    const rotRad = getRadianAngle(rotation)
    const { width: bBoxWidth, height: bBoxHeight } = rotateSize(
        image.width,
        image.height,
        rotation
    )

    rotCanvas.width = Math.max(1, Math.round(bBoxWidth))
    rotCanvas.height = Math.max(1, Math.round(bBoxHeight))

    rotCtx.translate(rotCanvas.width / 2, rotCanvas.height / 2)
    rotCtx.rotate(rotRad)
    rotCtx.scale(flip.horizontal ? -1 : 1, flip.vertical ? -1 : 1)
    rotCtx.translate(-image.width / 2, -image.height / 2)
    rotCtx.drawImage(image, 0, 0)

    // Fallback seguro caso pixelCrop ainda não tenha sido emitido pelo Cropper
    let sx = 0
    let sy = 0
    let sw = rotCanvas.width
    let sh = rotCanvas.height

    if (pixelCrop && pixelCrop.width > 0 && pixelCrop.height > 0) {
        sx = Math.max(0, Math.min(rotCanvas.width - 1, Math.round(pixelCrop.x)))
        sy = Math.max(0, Math.min(rotCanvas.height - 1, Math.round(pixelCrop.y)))
        sw = Math.max(1, Math.min(rotCanvas.width - sx, Math.round(pixelCrop.width)))
        sh = Math.max(1, Math.min(rotCanvas.height - sy, Math.round(pixelCrop.height)))
    } else if (aspectRatio && aspectRatio > 0) {
        const currentRatio = rotCanvas.width / rotCanvas.height
        if (currentRatio > aspectRatio) {
            sh = rotCanvas.height
            sw = Math.round(sh * aspectRatio)
            sx = Math.round((rotCanvas.width - sw) / 2)
            sy = 0
        } else {
            sw = rotCanvas.width
            sh = Math.round(sw / aspectRatio)
            sx = 0
            sy = Math.round((rotCanvas.height - sh) / 2)
        }
    }

    // Redimensiona para no máximo MAX_BADGE_OUTPUT_DIM px para manter leveza e nitidez
    const scale = Math.min(1, MAX_BADGE_OUTPUT_DIM / Math.max(sw, sh))
    const outWidth = Math.max(1, Math.round(sw * scale))
    const outHeight = Math.max(1, Math.round(sh * scale))

    const outCanvas = document.createElement('canvas')
    outCanvas.width = outWidth
    outCanvas.height = outHeight
    const outCtx = outCanvas.getContext('2d')
    if (!outCtx) return null

    outCtx.imageSmoothingEnabled = true
    outCtx.imageSmoothingQuality = 'high'
    outCtx.drawImage(rotCanvas, sx, sy, sw, sh, 0, 0, outWidth, outHeight)

    return outCanvas
}

/**
 * Gera um Blob WebP (com fallback PNG) otimizado para upload no Firebase Storage.
 */
export async function getCroppedBlob(
    imageSrc: string,
    pixelCrop?: PixelCropArea | null,
    rotation = 0,
    flip = { horizontal: false, vertical: false },
    aspectRatio?: number
): Promise<Blob | null> {
    const outCanvas = await renderCroppedCanvas(imageSrc, pixelCrop, rotation, flip, aspectRatio)
    if (!outCanvas) return null

    const blob = await new Promise<Blob | null>((resolve) => {
        outCanvas.toBlob((b) => resolve(b), 'image/webp', 0.88)
    })
    if (blob) return blob

    // Fallback para navegadores sem suporte a toBlob('image/webp')
    return new Promise<Blob | null>((resolve) => {
        outCanvas.toBlob((b) => resolve(b), 'image/png')
    })
}

/**
 * Compatibilidade legada: retorna DataURL WebP já redimensionado e seguro.
 */
export async function getCroppedImg(
    imageSrc: string,
    pixelCrop?: PixelCropArea | null,
    rotation = 0,
    flip = { horizontal: false, vertical: false },
    aspectRatio?: number
): Promise<string | null> {
    const outCanvas = await renderCroppedCanvas(imageSrc, pixelCrop, rotation, flip, aspectRatio)
    if (!outCanvas) return null
    return outCanvas.toDataURL('image/webp', 0.85)
}
