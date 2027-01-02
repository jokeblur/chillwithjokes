export const MAX_GALLERY_PHOTO_BYTES = 5 * 1024 * 1024;

// Normalize camera photos above 1 MB into a crisp <= 2048px, <= 1.6 MB file.
// Keeps iOS Safari canvas RAM low, strips Apple MPO/HDR containers, speeds up
// mobile uploads, and stays below even default 2M PHP upload limits.
const AUTO_OPTIMIZE_THRESHOLD_BYTES = 1_000_000;
const TARGET_COMPRESSED_BYTES = 1_600_000;
const MAX_CANVAS_EDGE = 2048;
const MAX_CANVAS_PIXELS = 4_200_000;
const COMPRESSION_QUALITIES = [0.9, 0.84, 0.78, 0.7, 0.62, 0.54];
const FALLBACK_MAX_EDGES = [1600, 1280, 1024];

const ACCEPTED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const HEIC_MIME_TYPES = new Set([
    'image/heic',
    'image/heif',
    'image/heic-sequence',
    'image/heif-sequence',
]);
const HEIC_EXTENSIONS = new Set(['heic', 'heif']);
const HEIC_FTYP_BRANDS = new Set([
    'heic',
    'heix',
    'hevc',
    'hevx',
    'heim',
    'heis',
    'hevm',
    'hevs',
    'mif1',
    'msf1',
]);

type HeaderFormat = 'jpeg' | 'png' | 'webp' | 'heic' | 'other';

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
    const safeBase = baseName.replace(/[^\w.-]+/g, '_') || 'foto';
    return `${safeBase}.${extension}`;
}

export function isHeicFile(file: File): boolean {
    const mime = file.type.toLowerCase();
    const extension = getFileExtension(file.name);
    return HEIC_MIME_TYPES.has(mime) || HEIC_EXTENSIONS.has(extension);
}

export function needsGalleryPhotoProcessing(file: File): boolean {
    if (file.size === 0 || file.size > AUTO_OPTIMIZE_THRESHOLD_BYTES) {
        return true;
    }

    if (isHeicFile(file)) {
        return true;
    }

    return !ACCEPTED_MIME_TYPES.has(file.type.toLowerCase());
}

async function detectHeaderFormat(file: File): Promise<HeaderFormat> {
    try {
        const buffer = await file.slice(0, 16).arrayBuffer();
        const bytes = new Uint8Array(buffer);

        if (
            bytes.length >= 3 &&
            bytes[0] === 0xff &&
            bytes[1] === 0xd8 &&
            bytes[2] === 0xff
        ) {
            return 'jpeg';
        }

        if (
            bytes.length >= 8 &&
            bytes[0] === 0x89 &&
            bytes[1] === 0x50 &&
            bytes[2] === 0x4e &&
            bytes[3] === 0x47 &&
            bytes[4] === 0x0d &&
            bytes[5] === 0x0a &&
            bytes[6] === 0x1a &&
            bytes[7] === 0x0a
        ) {
            return 'png';
        }

        if (
            bytes.length >= 12 &&
            String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) ===
                'RIFF' &&
            String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]) ===
                'WEBP'
        ) {
            return 'webp';
        }

        if (
            bytes.length >= 12 &&
            String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]) ===
                'ftyp'
        ) {
            const brand = String.fromCharCode(
                bytes[8],
                bytes[9],
                bytes[10],
                bytes[11],
            ).toLowerCase();
            if (HEIC_FTYP_BRANDS.has(brand)) {
                return 'heic';
            }
        }
    } catch {
        // Fall back to MIME/extension checks when header read fails.
    }

    return 'other';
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

function loadHtmlImage(blob: Blob): Promise<DecodedPhoto> {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(blob);
        const image = new Image();
        let revoked = false;
        const revoke = () => {
            if (!revoked) {
                revoked = true;
                URL.revokeObjectURL(url);
            }
        };

        image.onload = () => {
            const finish = () => {
                const width = image.naturalWidth;
                const height = image.naturalHeight;

                if (width <= 0 || height <= 0) {
                    revoke();
                    reject(new Error('Dimensi foto tidak valid.'));
                    return;
                }

                resolve({
                    source: image,
                    width,
                    height,
                    cleanup: () => {
                        image.src = '';
                        revoke();
                    },
                });
            };

            if (typeof image.decode === 'function') {
                void image.decode().then(finish, finish);
            } else {
                finish();
            }
        };

        image.onerror = () => {
            revoke();
            reject(new Error('Gambar gagal dimuat.'));
        };

        image.src = url;
    });
}

async function decodeNative(blob: Blob): Promise<DecodedPhoto> {
    try {
        return await loadHtmlImage(blob);
    } catch {
        if (typeof createImageBitmap === 'function') {
            const bitmap = await createImageBitmap(blob);
            if (bitmap.width > 0 && bitmap.height > 0) {
                return {
                    source: bitmap,
                    width: bitmap.width,
                    height: bitmap.height,
                    cleanup: () => bitmap.close(),
                };
            }
            bitmap.close();
        }
    }

    throw new Error('Gambar gagal didekode oleh browser.');
}

async function convertHeicViaWasm(file: File): Promise<Blob> {
    const { heicTo } = await import('heic-to/csp');
    return heicTo({
        blob: file,
        type: 'image/jpeg',
        quality: 0.9,
    });
}

async function decodePhoto(
    file: File,
    detectedHeic: boolean,
): Promise<DecodedPhoto> {
    if (detectedHeic) {
        try {
            const jpegBlob = await convertHeicViaWasm(file);
            return await decodeNative(jpegBlob);
        } catch {
            try {
                return await decodeNative(file);
            } catch {
                throw new Error(
                    `Foto "${file.name}" berformat HEIC gagal dikonversi. Coba pilih foto lain atau ubah pengaturan kamera iPhone ke "Paling Kompatibel" (JPG).`,
                );
            }
        }
    }

    try {
        return await decodeNative(file);
    } catch {
        try {
            const jpegBlob = await convertHeicViaWasm(file);
            return await decodeNative(jpegBlob);
        } catch {
            throw new Error(
                `Foto "${file.name}" tidak bisa dibaca browser. Pastikan file berupa gambar JPG, PNG, atau WebP.`,
            );
        }
    }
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

    const headerFormat = await detectHeaderFormat(file);
    const detectedHeic = headerFormat === 'heic' || isHeicFile(file);
    const headerWebSafe =
        headerFormat === 'jpeg' ||
        headerFormat === 'png' ||
        headerFormat === 'webp';

    if (!detectedHeic && headerWebSafe && !needsGalleryPhotoProcessing(file)) {
        return {
            file,
            processed: false,
            formatLabel: null,
            resized: false,
        };
    }

    const decoded = await decodePhoto(file, detectedHeic);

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
