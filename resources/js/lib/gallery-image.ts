export const MAX_GALLERY_PHOTO_BYTES = 5 * 1024 * 1024;

const TARGET_COMPRESSED_BYTES = 4_800_000;
const MAX_CANVAS_PIXELS = 16_000_000;
const MAX_CANVAS_EDGE = 4096;
const COMPRESSION_QUALITIES = [0.92, 0.86, 0.8, 0.72, 0.64, 0.56];
const FALLBACK_MAX_EDGES = [3600, 2880, 2160, 1600, 1280];

const ACCEPTED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const HEIC_MIME_TYPES = new Set([
    'image/heic',
    'image/heif',
    'image/heic-sequence',
    'image/heif-sequence',
]);
const HEIC_EXTENSIONS = new Set(['heic', 'heif']);

type OutputFormat = {
    mimeType: 'image/webp' | 'image/jpeg';
    extension: 'webp' | 'jpg';
    label: 'WebP' | 'JPEG';
};

const WEBP_FORMAT: OutputFormat = {
    mimeType: 'image/webp',
    extension: 'webp',
    label: 'WebP',
};

const JPEG_FORMAT: OutputFormat = {
    mimeType: 'image/jpeg',
    extension: 'jpg',
    label: 'JPEG',
};

export type PreparedGalleryPhoto = {
    file: File;
    processed: boolean;
    formatLabel: 'WebP' | 'JPEG' | null;
    resized: boolean;
};

type DecodedPhoto = {
    source: CanvasImageSource;
    width: number;
    height: number;
    cleanup: () => void;
};

type TargetDimensions = {
    width: number;
    height: number;
    resized: boolean;
};

let preferredFormatPromise: Promise<OutputFormat> | null = null;

function getFileExtension(name: string): string {
    const dot = name.lastIndexOf('.');
    return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
}

function replaceFileExtension(name: string, extension: string): string {
    const trimmed = name.trim();
    if (!trimmed) return `foto.${extension}`;
    const dot = trimmed.lastIndexOf('.');
    const baseName = dot > 0 ? trimmed.slice(0, dot) : trimmed;
    return `${baseName}.${extension}`;
}

export function isHeicFile(file: File): boolean {
    const mime = file.type.toLowerCase();
    const extension = getFileExtension(file.name);
    return HEIC_MIME_TYPES.has(mime) || HEIC_EXTENSIONS.has(extension);
}

export function needsGalleryPhotoProcessing(file: File): boolean {
    if (file.size === 0 || file.size > MAX_GALLERY_PHOTO_BYTES) {
        return true;
    }

    if (isHeicFile(file)) {
        return true;
    }

    return !ACCEPTED_MIME_TYPES.has(file.type.toLowerCase());
}

function canvasToBlob(
    canvas: HTMLCanvasElement,
    mimeType: string,
    quality: number,
): Promise<Blob | null> {
    return new Promise((resolve) => {
        try {
            canvas.toBlob((blob) => resolve(blob), mimeType, quality);
        } catch {
            resolve(null);
        }
    });
}

function detectPreferredFormat(): Promise<OutputFormat> {
    if (preferredFormatPromise) {
        return preferredFormatPromise;
    }

    preferredFormatPromise = (async () => {
        const canvas = document.createElement('canvas');
        canvas.width = 1;
        canvas.height = 1;

        try {
            const blob = await canvasToBlob(canvas, WEBP_FORMAT.mimeType, 0.8);
            if (blob && blob.type === WEBP_FORMAT.mimeType) {
                return WEBP_FORMAT;
            }
        } finally {
            canvas.width = 0;
            canvas.height = 0;
        }

        return JPEG_FORMAT;
    })();

    return preferredFormatPromise;
}

function loadHtmlImage(file: File): Promise<DecodedPhoto> {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const image = new Image();

        image.onload = () => {
            const width = image.naturalWidth;
            const height = image.naturalHeight;
            URL.revokeObjectURL(url);

            if (width <= 0 || height <= 0) {
                reject(new Error('Dimensi foto tidak valid.'));
                return;
            }

            resolve({
                source: image,
                width,
                height,
                cleanup: () => {
                    image.src = '';
                },
            });
        };

        image.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('Gambar gagal dimuat.'));
        };

        image.src = url;
    });
}

async function decodePhoto(file: File): Promise<DecodedPhoto> {
    try {
        return await loadHtmlImage(file);
    } catch {
        if (typeof createImageBitmap === 'function') {
            try {
                const bitmap = await createImageBitmap(file);
                if (bitmap.width > 0 && bitmap.height > 0) {
                    return {
                        source: bitmap,
                        width: bitmap.width,
                        height: bitmap.height,
                        cleanup: () => bitmap.close(),
                    };
                }
                bitmap.close();
            } catch {
                // Fall through to user-friendly error below.
            }
        }
    }

    if (isHeicFile(file)) {
        throw new Error(
            `Foto "${file.name}" berformat HEIC dan belum bisa dikonversi di browser ini. Pilih foto langsung dari Perpustakaan Foto (Photo Library) atau gunakan format JPG/PNG.`,
        );
    }

    throw new Error(
        `Foto "${file.name}" tidak bisa dibaca browser. Pastikan file berupa gambar JPG, PNG, atau WebP.`,
    );
}

function fitDimensions(
    width: number,
    height: number,
    maxEdge = MAX_CANVAS_EDGE,
    maxPixels = MAX_CANVAS_PIXELS,
): TargetDimensions {
    const longestEdge = Math.max(width, height);
    const edgeScale = longestEdge > maxEdge ? maxEdge / longestEdge : 1;
    const pixels = width * height;
    const pixelScale = pixels > maxPixels ? Math.sqrt(maxPixels / pixels) : 1;
    const scale = Math.min(1, edgeScale, pixelScale);

    return {
        width: Math.max(1, Math.round(width * scale)),
        height: Math.max(1, Math.round(height * scale)),
        resized: scale < 1,
    };
}

async function encodeAtDimensions(
    source: CanvasImageSource,
    dimensions: TargetDimensions,
    format: OutputFormat,
    maxBytes: number,
): Promise<Blob | null> {
    const canvas = document.createElement('canvas');
    canvas.width = dimensions.width;
    canvas.height = dimensions.height;

    try {
        const context = canvas.getContext('2d', {
            alpha: format.mimeType !== 'image/jpeg',
        });

        if (!context) {
            return null;
        }

        if (format.mimeType === 'image/jpeg') {
            context.fillStyle = '#ffffff';
            context.fillRect(0, 0, dimensions.width, dimensions.height);
        }

        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = 'high';
        context.drawImage(source, 0, 0, dimensions.width, dimensions.height);

        for (const quality of COMPRESSION_QUALITIES) {
            const blob = await canvasToBlob(canvas, format.mimeType, quality);
            if (!blob || blob.type !== format.mimeType || blob.size === 0) {
                return null;
            }
            if (blob.size <= maxBytes) {
                return blob;
            }
        }

        return null;
    } finally {
        canvas.width = 0;
        canvas.height = 0;
    }
}

export async function prepareGalleryPhoto(
    file: File,
): Promise<PreparedGalleryPhoto> {
    if (file.size === 0) {
        throw new Error(`Foto "${file.name}" kosong dan tidak dapat diunggah.`);
    }

    if (!needsGalleryPhotoProcessing(file)) {
        return {
            file,
            processed: false,
            formatLabel: null,
            resized: false,
        };
    }

    const decoded = await decodePhoto(file);

    try {
        const preferred = await detectPreferredFormat();
        const formats: OutputFormat[] =
            preferred.mimeType === WEBP_FORMAT.mimeType
                ? [WEBP_FORMAT, JPEG_FORMAT]
                : [JPEG_FORMAT];

        const initial = fitDimensions(decoded.width, decoded.height);
        const initialLongestEdge = Math.max(initial.width, initial.height);
        const dimensionAttempts: TargetDimensions[] = [initial];

        for (const maxEdge of FALLBACK_MAX_EDGES) {
            if (maxEdge < initialLongestEdge) {
                dimensionAttempts.push(
                    fitDimensions(decoded.width, decoded.height, maxEdge),
                );
            }
        }

        for (const format of formats) {
            for (const [index, attempt] of dimensionAttempts.entries()) {
                const isLastAttempt = index === dimensionAttempts.length - 1;
                const limit = isLastAttempt
                    ? MAX_GALLERY_PHOTO_BYTES
                    : TARGET_COMPRESSED_BYTES;
                const blob = await encodeAtDimensions(
                    decoded.source,
                    attempt,
                    format,
                    limit,
                );

                if (blob) {
                    const convertedFile = new File(
                        [blob],
                        replaceFileExtension(file.name, format.extension),
                        {
                            type: format.mimeType,
                            lastModified: file.lastModified || Date.now(),
                        },
                    );

                    return {
                        file: convertedFile,
                        processed: true,
                        formatLabel: format.label,
                        resized: attempt.resized,
                    };
                }
            }
        }
    } finally {
        decoded.cleanup();
    }

    throw new Error(
        `Foto "${file.name}" gagal dikompres di bawah 5 MB. Coba pilih foto lain atau kecilkan ukuran foto terlebih dahulu.`,
    );
}
