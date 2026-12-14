import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    Car,
    ChevronLeft,
    ChevronRight,
    Download,
    Fish,
    Flame,
    Heart,
    Images,
    LogOut,
    MessageCircle,
    Mountain,
    Plus,
    Send,
    Sun,
    TentTree,
    Trash2,
    Umbrella,
    X,
    Waves,
    Wheat,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
    TripLogo,
    TripNavigation,
    tripBrand,
} from '@/components/trip-navigation';
import { UserRankBadge } from '@/components/user-rank-badge';
import { login, logout } from '@/routes';
import { edit as profile } from '@/routes/profile';
import type { UserRank } from '@/types';
import '../../css/trip-dashboard.css';
import '../../css/rundown.css';
import '../../css/packing.css';
import '../../css/gallery.css';

type Day = { id: number; number: number; label: string; date: string };
type Post = {
    id: number;
    images: string[];
    caption: string | null;
    day: number;
    dayLabel: string;
    uploader: string;
    uploaderRank: UserRank | null;
    uploadedAt: string | null;
    likesCount: number;
    commentsCount: number;
    liked: boolean;
};
type Photos = {
    data: Post[];
    current_page: number;
    last_page: number;
    prev_page_url: string | null;
    next_page_url: string | null;
};
type GalleryStats = {
    posts: number;
    registeredParticipants: number;
    activeUsers: number;
};
type Comment = {
    id: number;
    author: string;
    body: string;
    createdAt: string | null;
    canDelete: boolean;
};
type CommentsPage = {
    data: Comment[];
    current_page: number;
    last_page: number;
};

const maxPhotoBytes = 5 * 1024 * 1024;
const webpQualities = [0.92, 0.88, 0.84, 0.8];

function loadImage(file: File): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const image = new Image();
        image.onload = () => {
            URL.revokeObjectURL(url);
            resolve(image);
        };
        image.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error(`Foto "${file.name}" tidak bisa dibaca browser.`));
        };
        image.src = url;
    });
}

function encodeWebp(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
    return new Promise((resolve, reject) => {
        canvas.toBlob(
            (blob) => {
                if (!blob || blob.type !== 'image/webp') {
                    reject(new Error('Browser tidak mendukung kompresi WebP.'));
                    return;
                }

                resolve(blob);
            },
            'image/webp',
            quality,
        );
    });
}

async function compressPhoto(file: File): Promise<File> {
    if (file.size <= maxPhotoBytes) return file;

    const image = await loadImage(file);
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');

    if (!context) {
        throw new Error(`Foto "${file.name}" tidak bisa diproses browser.`);
    }

    context.drawImage(image, 0, 0, width, height);

    let compressed: Blob | null = null;
    try {
        for (const quality of webpQualities) {
            const result = await encodeWebp(canvas, quality);
            if (result.size <= maxPhotoBytes) {
                compressed = result;
                break;
            }
        }
    } finally {
        canvas.width = 0;
        canvas.height = 0;
    }

    if (!compressed) {
        throw new Error(
            `Foto "${file.name}" masih lebih dari 5 MB setelah dikompres. Resolusi tidak diubah; pilih foto lain atau kompres manual.`,
        );
    }

    const extension = file.name.lastIndexOf('.');
    const baseName = extension > 0 ? file.name.slice(0, extension) : file.name;

    return new File([compressed], `${baseName}.webp`, {
        type: 'image/webp',
        lastModified: file.lastModified,
    });
}

function dateLabel(date: string | null): string {
    return date
        ? new Intl.DateTimeFormat('id-ID', {
              dateStyle: 'medium',
              timeZone: 'Asia/Jakarta',
          }).format(new Date(date))
        : '';
}

async function requestJson<T>(
    url: string,
    method = 'GET',
    body?: object,
): Promise<T> {
    const token = document.querySelector<HTMLMetaElement>(
        'meta[name="csrf-token"]',
    )?.content;
    if (method !== 'GET' && !token)
        throw new Error('Token keamanan tidak tersedia. Muat ulang halaman.');
    const response = await fetch(url, {
        method,
        headers: {
            Accept: 'application/json',
            ...(body ? { 'Content-Type': 'application/json' } : {}),
            ...(token ? { 'X-CSRF-TOKEN': token } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!response.ok) {
        if (response.status === 429)
            throw new Error('Terlalu banyak permintaan. Coba lagi sebentar.');
        if (response.status === 419)
            throw new Error('Sesi berakhir. Muat ulang halaman.');
        const data: { message?: string } = await response
            .json()
            .catch(() => ({}));
        throw new Error(data.message || 'Permintaan gagal. Coba lagi.');
    }
    return (await response.json()) as T;
}

function UploadForm({
    days,
    initialPhotos,
    onChoosePhotos,
    close,
    onSaved,
}: {
    days: Day[];
    initialPhotos: File[];
    onChoosePhotos: () => void;
    close: () => void;
    onSaved: () => void;
}) {
    const form = useForm<{
        photos: File[];
        trip_day_id: string;
        caption: string;
    }>({ photos: initialPhotos, trip_day_id: '', caption: '' });
    const [message, setMessage] = useState('');
    const [compressionStatus, setCompressionStatus] = useState('');
    const [compressing, setCompressing] = useState(false);
    const [photosReady, setPhotosReady] = useState(false);
    const [previews, setPreviews] = useState<string[]>([]);
    useEffect(() => {
        const urls = form.data.photos.map((file) => URL.createObjectURL(file));
        setPreviews(urls);
        return () => urls.forEach((url) => URL.revokeObjectURL(url));
    }, [form.data.photos]);
    useEffect(() => {
        void preparePhotos(initialPhotos);
    }, [initialPhotos]);
    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setMessage('');
        if (form.data.photos.length === 0 || form.data.photos.length > 10) {
            setMessage('Pilih 1 sampai 10 foto.');
            return;
        }
        if (form.data.photos.some((photo) => photo.size > maxPhotoBytes)) {
            setMessage('Ukuran setiap foto maksimal 5 MB.');
            return;
        }
        form.post('/galeri', {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: onSaved,
            onNetworkError: () => {
                setMessage('Koneksi terputus. Postingan belum dapat diunggah.');
                return false;
            },
            onHttpException: (response) => {
                if (response.status === 413) {
                    setMessage('Total unggahan terlalu besar untuk server.');
                    return false;
                }
            },
        });
    }

    async function preparePhotos(selected: File[]) {
        setMessage('');
        setCompressionStatus('');
        setPhotosReady(false);
        form.setData('photos', []);

        if (selected.length > 10) {
            setMessage('Pilih maksimal 10 foto.');
            return;
        }

        if (selected.length === 0) return;

        setCompressing(true);
        const prepared: File[] = [];
        let compressedCount = 0;

        try {
            for (const [index, photo] of selected.entries()) {
                setCompressionStatus(
                    photo.size > maxPhotoBytes
                        ? `Mengompres foto ${index + 1} dari ${selected.length} tanpa mengubah resolusi…`
                        : `Menyiapkan foto ${index + 1} dari ${selected.length}…`,
                );
                const result = await compressPhoto(photo);
                if (result !== photo) compressedCount++;
                prepared.push(result);
            }

            form.setData('photos', prepared);
            setPhotosReady(true);
            setCompressionStatus(
                compressedCount > 0
                    ? `${compressedCount} foto dikompres ke WebP kualitas tinggi; resolusi tetap.`
                    : '',
            );
        } catch (reason) {
            setCompressionStatus('');
            setMessage(
                reason instanceof Error
                    ? reason.message
                    : 'Foto gagal dikompres. Coba pilih foto lain.',
            );
        } finally {
            setCompressing(false);
        }
    }

    return (
        <section className="trip-card gallery-composer">
            <div className="gallery-composer-heading">
                <button
                    type="button"
                    className="gallery-icon"
                    onClick={close}
                    aria-label="Tutup form"
                >
                    <X size={20} />
                </button>
            </div>
            <form className="packing-form" onSubmit={submit}>
                {previews.length > 0 && (
                    <div className="gallery-preview-list">
                        {previews.map((url, index) => (
                            <div className="gallery-preview" key={url}>
                                <img
                                    src={url}
                                    alt={`Pratinjau foto ${index + 1}`}
                                />
                                <button
                                    type="button"
                                    aria-label={`Hapus foto ${index + 1} dari pilihan`}
                                    onClick={() =>
                                        form.setData(
                                            'photos',
                                            form.data.photos.filter(
                                                (_, position) =>
                                                    position !== index,
                                            ),
                                        )
                                    }
                                >
                                    <X size={15} />
                                </button>
                            </div>
                        ))}
                    </div>
                )}
                <button
                    type="button"
                    className="rundown-secondary"
                    onClick={onChoosePhotos}
                    disabled={compressing || form.processing}
                >
                    Pilih ulang foto
                </button>
                {compressionStatus && (
                    <p className="gallery-compression-status" role="status">
                        {compressionStatus}
                    </p>
                )}
                <label htmlFor="gallery-caption">Caption (opsional)</label>
                <textarea
                    id="gallery-caption"
                    maxLength={500}
                    placeholder="Ceritakan momen ini..."
                    value={form.data.caption}
                    onChange={(event) =>
                        form.setData('caption', event.target.value)
                    }
                />
                <label htmlFor="gallery-day">Hari perjalanan</label>
                <select
                    id="gallery-day"
                    required
                    value={form.data.trip_day_id}
                    onChange={(event) =>
                        form.setData('trip_day_id', event.target.value)
                    }
                >
                    <option value="">Pilih hari</option>
                    {days.map((day) => (
                        <option value={day.id} key={day.id}>
                            {day.label} — {day.date}
                        </option>
                    ))}
                </select>
                {Object.entries(form.errors).map(([field, error]) => (
                    <p role="alert" key={field}>
                        {error}
                    </p>
                ))}
                {message && <p role="alert">{message}</p>}
                <button
                    type="submit"
                    className="rundown-primary"
                    disabled={form.processing || compressing || !photosReady}
                >
                    <Send size={16} />{' '}
                    {compressing
                        ? 'Menyiapkan foto…'
                        : form.processing
                          ? 'Membagikan…'
                          : 'Bagikan postingan'}
                </button>
            </form>
        </section>
    );
}

function PostCard({
    post,
    isAdmin,
    onDelete,
}: {
    post: Post;
    isAdmin: boolean;
    onDelete: (post: Post) => void;
}) {
    const rail = useRef<HTMLDivElement>(null);
    const [slide, setSlide] = useState(0);
    const [liked, setLiked] = useState(post.liked);
    const [likes, setLikes] = useState(post.likesCount);
    const [commentCount, setCommentCount] = useState(post.commentsCount);
    const [comments, setComments] = useState<Comment[]>([]);
    const [page, setPage] = useState(0);
    const [lastPage, setLastPage] = useState(1);
    const [open, setOpen] = useState(false);
    const [body, setBody] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const base = `/galeri/${post.id}`;
    function goTo(index: number) {
        const element = rail.current;
        if (element)
            element.scrollTo({
                left: index * element.clientWidth,
                behavior: 'smooth',
            });
    }
    async function toggleLike() {
        setBusy(true);
        setError('');
        try {
            const result = await requestJson<{ liked: boolean; count: number }>(
                `${base}/like`,
                'POST',
            );
            setLiked(result.liked);
            setLikes(result.count);
        } catch (reason) {
            setError(
                reason instanceof Error
                    ? reason.message
                    : 'Like gagal disimpan.',
            );
        } finally {
            setBusy(false);
        }
    }
    async function loadComments(nextPage = 1) {
        setBusy(true);
        setError('');
        try {
            const result = await requestJson<CommentsPage>(
                `${base}/komentar?page=${nextPage}`,
            );
            setComments((previous) =>
                nextPage === 1 ? result.data : [...previous, ...result.data],
            );
            setPage(result.current_page);
            setLastPage(result.last_page);
            setOpen(true);
        } catch (reason) {
            setError(
                reason instanceof Error
                    ? reason.message
                    : 'Komentar gagal dimuat.',
            );
        } finally {
            setBusy(false);
        }
    }
    async function submitComment(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setBusy(true);
        setError('');
        let saved = false;
        try {
            await requestJson<Comment>(`${base}/komentar`, 'POST', { body });
            saved = true;
            setBody('');
            setCommentCount((count) => count + 1);
            const result = await requestJson<CommentsPage>(
                `${base}/komentar?page=1`,
            );
            setComments(result.data);
            setPage(result.current_page);
            setLastPage(result.last_page);
            setOpen(true);
        } catch (reason) {
            setError(
                saved
                    ? 'Komentar terkirim, tetapi daftar gagal dimuat. Coba buka kembali komentar.'
                    : reason instanceof Error
                      ? reason.message
                      : 'Komentar gagal dikirim.',
            );
        } finally {
            setBusy(false);
        }
    }
    async function deleteComment(comment: Comment) {
        if (!window.confirm('Hapus komentar ini?')) return;
        setBusy(true);
        setError('');
        try {
            await requestJson(`${base}/komentar/${comment.id}`, 'DELETE');
            setComments((previous) =>
                previous.filter((item) => item.id !== comment.id),
            );
            setCommentCount((count) => Math.max(0, count - 1));
        } catch (reason) {
            setError(
                reason instanceof Error
                    ? reason.message
                    : 'Komentar gagal dihapus.',
            );
        } finally {
            setBusy(false);
        }
    }
    return (
        <article className="trip-card gallery-post">
            <header className="gallery-post-header">
                <span className="gallery-avatar">
                    {post.uploader.charAt(0).toUpperCase()}
                </span>
                <div>
                    <strong>{post.uploader}</strong>
                    {post.uploaderRank && (
                        <UserRankBadge rank={post.uploaderRank} />
                    )}
                    <small>
                        {post.dayLabel} · {dateLabel(post.uploadedAt)}
                    </small>
                </div>
                {isAdmin && (
                    <button
                        className="gallery-icon gallery-delete"
                        type="button"
                        aria-label={`Hapus postingan ${post.id}`}
                        onClick={() => onDelete(post)}
                    >
                        <Trash2 size={18} />
                    </button>
                )}
            </header>
            <div className="gallery-carousel">
                <div
                    className="gallery-rail"
                    ref={rail}
                    onScroll={(event) =>
                        setSlide(
                            Math.round(
                                event.currentTarget.scrollLeft /
                                    event.currentTarget.clientWidth,
                            ),
                        )
                    }
                >
                    {post.images.map((image, index) => (
                        <a
                            href={image}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={`Buka foto ${index + 1} ukuran asli di tab baru`}
                            key={image}
                        >
                            <img
                                src={image}
                                alt={`${post.caption || `Dokumentasi ${post.dayLabel.toLowerCase()}`} — foto ${index + 1}`}
                                loading="lazy"
                                decoding="async"
                            />
                        </a>
                    ))}
                </div>
                {post.images.length > 1 && (
                    <>
                        <span className="gallery-counter">
                            {slide + 1}/{post.images.length}
                        </span>
                        {slide > 0 && (
                            <button
                                className="gallery-arrow previous"
                                type="button"
                                onClick={() => goTo(slide - 1)}
                                aria-label="Foto sebelumnya"
                            >
                                <ChevronLeft size={18} />
                            </button>
                        )}
                        {slide < post.images.length - 1 && (
                            <button
                                className="gallery-arrow next"
                                type="button"
                                onClick={() => goTo(slide + 1)}
                                aria-label="Foto berikutnya"
                            >
                                <ChevronRight size={18} />
                            </button>
                        )}
                    </>
                )}
            </div>
            <div className="gallery-post-body">
                <div className="gallery-post-actions">
                    <button
                        type="button"
                        className={`gallery-icon ${liked ? 'liked' : ''}`}
                        onClick={toggleLike}
                        disabled={busy}
                        aria-label={liked ? 'Batalkan suka' : 'Suka'}
                        aria-pressed={liked}
                    >
                        <Heart
                            size={25}
                            fill={liked ? 'currentColor' : 'none'}
                        />
                    </button>
                    <button
                        type="button"
                        className="gallery-icon"
                        onClick={() =>
                            open ? setOpen(false) : void loadComments()
                        }
                        disabled={busy}
                        aria-label="Tampilkan komentar"
                    >
                        <MessageCircle size={25} />
                    </button>
                    <a
                        className="gallery-icon"
                        href={`${post.images[slide]}?download=1`}
                        download
                        aria-label={`Unduh foto ${slide + 1}`}
                        title="Unduh foto"
                    >
                        <Download size={23} />
                    </a>
                    {post.images.length > 1 && (
                        <div
                            className="gallery-dots"
                            aria-label={`Foto ${slide + 1} dari ${post.images.length}`}
                        >
                            {post.images.map((image, index) => (
                                <span
                                    className={index === slide ? 'active' : ''}
                                    key={image}
                                />
                            ))}
                        </div>
                    )}
                </div>
                <strong className="gallery-likes">{likes} suka</strong>
                {post.caption && (
                    <p className="gallery-caption">
                        <strong>{post.uploader}</strong> {post.caption}
                    </p>
                )}
                <button
                    type="button"
                    className="gallery-comment-toggle"
                    onClick={() =>
                        open ? setOpen(false) : void loadComments()
                    }
                    disabled={busy}
                >
                    {open
                        ? 'Sembunyikan komentar'
                        : `Lihat komentar (${commentCount})`}
                </button>
                {open && (
                    <div className="gallery-comments">
                        {comments.length === 0 && <p>Belum ada komentar.</p>}
                        {comments.map((comment) => (
                            <div className="gallery-comment" key={comment.id}>
                                <p>
                                    <strong>{comment.author}</strong>{' '}
                                    {comment.body}
                                </p>
                                {comment.canDelete && (
                                    <button
                                        className="gallery-icon"
                                        type="button"
                                        aria-label={`Hapus komentar ${comment.id}`}
                                        disabled={busy}
                                        onClick={() =>
                                            void deleteComment(comment)
                                        }
                                    >
                                        <Trash2 size={15} />
                                    </button>
                                )}
                            </div>
                        ))}
                        {page < lastPage && (
                            <button
                                type="button"
                                className="gallery-comment-toggle"
                                disabled={busy}
                                onClick={() => void loadComments(page + 1)}
                            >
                                Muat komentar lainnya
                            </button>
                        )}
                    </div>
                )}
                <form
                    className="gallery-comment-form"
                    onSubmit={(event) => void submitComment(event)}
                >
                    <label className="sr-only" htmlFor={`comment-${post.id}`}>
                        Tulis komentar
                    </label>
                    <input
                        id={`comment-${post.id}`}
                        value={body}
                        onChange={(event) => setBody(event.target.value)}
                        maxLength={1000}
                        placeholder="Tambahkan komentar..."
                        required
                    />
                    <button type="submit" disabled={busy || !body.trim()}>
                        Kirim
                    </button>
                </form>
                {error && (
                    <p role="alert" className="gallery-error">
                        {error}
                    </p>
                )}
            </div>
        </article>
    );
}

export default function Gallery({
    days,
    photos,
    stats,
    selectedDay,
    canUpload,
    isAdmin,
    drive,
}: {
    days: Day[];
    photos: Photos;
    stats: GalleryStats;
    selectedDay: number | null;
    canUpload: boolean;
    isAdmin: boolean;
    drive: { configured: boolean; connected: boolean } | null;
}) {
    const { auth, errors } = usePage().props;
    const [message, setMessage] = useState('');
    const [showForm, setShowForm] = useState(false);
    const [initialPhotos, setInitialPhotos] = useState<File[]>([]);
    const photoPicker = useRef<HTMLInputElement>(null);
    const uploadDialog = useRef<HTMLDialogElement>(null);
    const [selectedPost, setSelectedPost] = useState<Post | null>(null);
    const [detailOpen, setDetailOpen] = useState(false);
    const detailDialog = useRef<HTMLDialogElement>(null);
    const detailCloseButton = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        const dialog = detailDialog.current;
        if (!dialog) return;

        if (detailOpen) {
            if (!dialog.open) dialog.showModal();
            detailCloseButton.current?.focus();
        } else if (dialog.open) {
            dialog.close();
        }
    }, [detailOpen]);

    useEffect(() => {
        const dialog = uploadDialog.current;
        if (!dialog) return;

        if (showForm) {
            if (!dialog.open) dialog.showModal();
        } else if (dialog.open) {
            dialog.close();
        }
    }, [showForm]);

    function remove(post: Post) {
        if (
            !window.confirm(
                'Hapus postingan beserta foto dan komentarnya secara permanen?',
            )
        )
            return;
        setMessage('');
        router.delete(`/admin/galeri/${post.id}`, {
            preserveScroll: true,
            onSuccess: () => {
                setMessage('Postingan berhasil dihapus.');
                if (selectedPost?.id === post.id) {
                    detailDialog.current?.close();
                    setSelectedPost(null);
                }
            },
            onError: (errors) =>
                setMessage(
                    Object.values(errors).join(' ') ||
                        'Postingan gagal dihapus.',
                ),
            onNetworkError: () => {
                setMessage('Koneksi terputus. Postingan belum dapat dihapus.');
                return false;
            },
        });
    }
    return (
        <div className="trip-dashboard">
            <Head title="Galeri perjalanan" />
            <aside className="trip-sidebar">
                <Link href="/" aria-label="Beranda perjalanan">
                    <TripLogo />
                </Link>
                <p className="trip-sidebar-label">MENU UTAMA</p>
                <TripNavigation hasTrip current="gallery" />
                <div className="trip-sidebar-bottom">
                    <div className="trip-sidebar-note">
                        <TentTree size={20} />
                        <span>
                            Jalan bersama,
                            <br />
                            <strong>cerita selamanya.</strong>
                        </span>
                    </div>
                    {auth.user ? (
                        <Link
                            href={logout()}
                            as="button"
                            className="trip-logout"
                            onClick={() => router.flushAll()}
                        >
                            <LogOut size={18} /> Keluar
                        </Link>
                    ) : (
                        <Link href={login()} className="trip-logout">
                            Masuk
                        </Link>
                    )}
                </div>
            </aside>
            <main className="trip-main">
                <header className="trip-topbar">
                    <div className="trip-mobile-logo">
                        <TripLogo />
                    </div>
                    <Link
                        href={auth.user ? profile() : login()}
                        className="trip-profile"
                        aria-label={
                            auth.user ? 'Buka pengaturan profil' : 'Masuk'
                        }
                    >
                        <span className="trip-profile-avatar">
                            {auth.user?.name.charAt(0).toUpperCase() ?? 'T'}
                        </span>
                        <span className="trip-profile-details">
                            <strong>{auth.user?.name ?? 'Tamu'}</strong>
                            {auth.user?.rank && (
                                <UserRankBadge rank={auth.user.rank} />
                            )}
                        </span>
                    </Link>
                </header>
                <div className="trip-content rundown-content gallery-content">
                    <section
                        className="gallery-profile"
                        aria-label="Profil galeri perjalanan"
                    >
                        <div className="gallery-profile-avatar">
                            <img src="/family-gathering-logo.png" alt="" />
                        </div>
                        <div className="gallery-profile-body">
                            <div className="gallery-profile-heading">
                                <div>
                                    <h1>{auth.user?.name ?? tripBrand}</h1>
                                    {auth.user?.rank && (
                                        <UserRankBadge rank={auth.user.rank} />
                                    )}
                                    <p className="gallery-profile-role">
                                        {auth.user
                                            ? auth.user.role === 'admin'
                                                ? 'Admin'
                                                : 'Peserta'
                                            : 'Galeri perjalanan'}
                                    </p>
                                </div>
                            </div>
                            <div
                                className="gallery-profile-stats"
                                aria-label="Statistik galeri"
                            >
                                <div>
                                    <strong>
                                        {stats.posts.toLocaleString('id-ID')}
                                    </strong>
                                    <span>Postingan</span>
                                </div>
                                <div>
                                    <strong>
                                        {stats.registeredParticipants.toLocaleString(
                                            'id-ID',
                                        )}
                                    </strong>
                                    <span>Peserta terdaftar</span>
                                </div>
                                <div>
                                    <strong>
                                        {stats.activeUsers.toLocaleString(
                                            'id-ID',
                                        )}
                                    </strong>
                                    <span>Akun aktif</span>
                                </div>
                            </div>
                        </div>
                    </section>
                    {canUpload && (
                        <input
                            ref={photoPicker}
                            className="gallery-photo-picker"
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            multiple
                            aria-label="Pilih foto untuk postingan galeri"
                            onChange={(event) => {
                                const files = Array.from(
                                    event.currentTarget.files ?? [],
                                );
                                event.currentTarget.value = '';
                                if (files.length === 0) return;
                                setInitialPhotos(files);
                                setShowForm(true);
                            }}
                        />
                    )}
                    {canUpload && !showForm && (
                        <button
                            type="button"
                            className="gallery-post-fab"
                            aria-label="Posting foto"
                            title="Posting foto"
                            onClick={() => photoPicker.current?.click()}
                        >
                            <Plus size={26} aria-hidden="true" />
                        </button>
                    )}
                    {!canUpload && (
                        <p className="rundown-readonly">
                            {auth.user ? (
                                <>
                                    Akunmu perlu disetujui admin sebelum dapat
                                    mengunggah foto.
                                </>
                            ) : (
                                <>
                                    Galeri terbuka untuk semua. Untuk
                                    mengunggah,{' '}
                                    <Link href={login()}>masuk</Link> dan tunggu
                                    persetujuan admin. Komentar tamu ditampilkan
                                    sebagai “Tamu”.
                                </>
                            )}
                        </p>
                    )}
                    {showForm && canUpload && (
                        <dialog
                            ref={uploadDialog}
                            className="gallery-lightbox gallery-upload-lightbox"
                            aria-label="Detail postingan galeri"
                            onClose={() => {
                                setShowForm(false);
                                setInitialPhotos([]);
                            }}
                            onClick={(event) => {
                                if (event.target === event.currentTarget) {
                                    uploadDialog.current?.close();
                                }
                            }}
                        >
                            <div className="gallery-dialog">
                                <UploadForm
                                    days={days}
                                    initialPhotos={initialPhotos}
                                    onChoosePhotos={() =>
                                        photoPicker.current?.click()
                                    }
                                    close={() => uploadDialog.current?.close()}
                                    onSaved={() => {
                                        setShowForm(false);
                                        setInitialPhotos([]);
                                        setMessage(
                                            'Postingan berhasil dibagikan.',
                                        );
                                    }}
                                />
                            </div>
                        </dialog>
                    )}
                    <nav className="gallery-filters" aria-label="Filter hari">
                        <Link
                            href="/galeri"
                            className={`gallery-day-filter ${selectedDay === null ? 'active' : ''}`}
                            aria-current={
                                selectedDay === null ? 'page' : undefined
                            }
                        >
                            <span className="gallery-day-circle">
                                <Images size={24} aria-hidden="true" />
                            </span>
                            <span className="gallery-day-label">Semua</span>
                        </Link>
                        {days.map((day) => (
                            <Link
                                key={day.id}
                                href={`/galeri?day=${day.id}`}
                                className={`gallery-day-filter ${selectedDay === day.id ? 'active' : ''}`}
                                aria-current={
                                    selectedDay === day.id ? 'page' : undefined
                                }
                            >
                                <span className="gallery-day-circle">
                                    {day.number === 0 ? (
                                        <TentTree
                                            size={22}
                                            aria-hidden="true"
                                        />
                                    ) : day.number === 1 ? (
                                        <span className="gallery-day-icons">
                                            <Umbrella
                                                size={18}
                                                aria-hidden="true"
                                            />
                                            <Waves
                                                size={20}
                                                aria-hidden="true"
                                            />
                                        </span>
                                    ) : day.number === 2 ? (
                                        <span className="gallery-day-icons">
                                            <Wheat
                                                size={15}
                                                aria-hidden="true"
                                            />
                                            <Flame
                                                size={15}
                                                aria-hidden="true"
                                            />
                                            <Fish
                                                size={15}
                                                aria-hidden="true"
                                            />
                                        </span>
                                    ) : day.number === 3 ? (
                                        <span className="gallery-day-icons">
                                            <Car size={19} aria-hidden="true" />
                                            <Mountain
                                                size={20}
                                                aria-hidden="true"
                                            />
                                        </span>
                                    ) : day.number === 4 ? (
                                        <span className="gallery-day-icons">
                                            <Mountain
                                                size={19}
                                                aria-hidden="true"
                                            />
                                            <Sun size={17} aria-hidden="true" />
                                        </span>
                                    ) : (
                                        <span>{day.number}</span>
                                    )}
                                </span>
                                <span className="gallery-day-label">
                                    {day.number === 0
                                        ? 'Persiapan'
                                        : `Hari ${day.number}`}
                                </span>
                            </Link>
                        ))}
                    </nav>
                    {message && (
                        <p role="status" className="rundown-message">
                            {message}
                        </p>
                    )}
                    {photos.data.length === 0 ? (
                        <section className="trip-card">
                            <p className="trip-empty">
                                Belum ada postingan untuk ditampilkan.
                            </p>
                        </section>
                    ) : (
                        <div className="gallery-grid">
                            {photos.data.map((post) => (
                                <button
                                    type="button"
                                    className="gallery-grid-tile"
                                    key={post.id}
                                    aria-label={`Buka postingan ${post.dayLabel} oleh ${post.uploader}${post.caption ? `: ${post.caption}` : ''}`}
                                    onClick={() => {
                                        setSelectedPost(post);
                                        setDetailOpen(true);
                                    }}
                                >
                                    <img
                                        src={post.images[0]}
                                        alt={`${post.caption || `Dokumentasi ${post.dayLabel.toLowerCase()}`} — foto 1`}
                                        loading="lazy"
                                        decoding="async"
                                        className="gallery-thumbnail-image"
                                        onLoad={(event) =>
                                            event.currentTarget.classList.add(
                                                'is-loaded',
                                            )
                                        }
                                    />
                                    <span className="gallery-grid-overlay">
                                        Buka postingan
                                    </span>
                                    <span className="gallery-grid-watermark">
                                        {post.uploader}
                                    </span>
                                    {post.images.length > 1 && (
                                        <span
                                            className="gallery-grid-count"
                                            aria-label={`${post.images.length} foto dalam postingan`}
                                        >
                                            <Images size={15} />
                                            {post.images.length}
                                        </span>
                                    )}
                                </button>
                            ))}
                        </div>
                    )}
                    {selectedPost && (
                        <dialog
                            ref={detailDialog}
                            className="gallery-lightbox"
                            aria-label="Detail postingan galeri"
                            onClose={() => setDetailOpen(false)}
                            onClick={(event) => {
                                if (event.target === event.currentTarget) {
                                    detailDialog.current?.close();
                                }
                            }}
                        >
                            <div className="gallery-dialog">
                                <button
                                    ref={detailCloseButton}
                                    type="button"
                                    className="gallery-modal-close"
                                    aria-label="Tutup detail postingan"
                                    onClick={() =>
                                        detailDialog.current?.close()
                                    }
                                >
                                    <X size={20} />
                                </button>
                                <PostCard
                                    post={selectedPost}
                                    key={selectedPost.id}
                                    isAdmin={isAdmin}
                                    onDelete={remove}
                                />
                            </div>
                        </dialog>
                    )}
                    {photos.last_page > 1 && (
                        <nav
                            className="gallery-pagination"
                            aria-label="Halaman galeri"
                        >
                            {photos.prev_page_url ? (
                                <Link href={photos.prev_page_url}>
                                    Sebelumnya
                                </Link>
                            ) : (
                                <span>Sebelumnya</span>
                            )}
                            <span>
                                Halaman {photos.current_page} dari{' '}
                                {photos.last_page}
                            </span>
                            {photos.next_page_url ? (
                                <Link href={photos.next_page_url}>
                                    Berikutnya
                                </Link>
                            ) : (
                                <span>Berikutnya</span>
                            )}
                        </nav>
                    )}
                    {drive && (
                        <section className="trip-card gallery-drive">
                            <strong>Google Drive</strong>
                            <p>
                                {drive.connected
                                    ? 'Terhubung. Unggahan baru disimpan di Drive; postingan yang dihapus tetap di Drive.'
                                    : 'Belum terhubung. Unggahan masih disimpan di server aplikasi.'}
                            </p>
                            {!drive.configured && (
                                <p>
                                    Lengkapi konfigurasi Google Drive di server
                                    terlebih dahulu.
                                </p>
                            )}
                            {errors.drive && (
                                <p role="alert" className="gallery-error">
                                    {errors.drive}
                                </p>
                            )}
                            {drive.configured && (
                                <a
                                    className="rundown-secondary"
                                    href="/admin/google-drive/connect"
                                >
                                    {drive.connected
                                        ? 'Hubungkan ulang'
                                        : 'Hubungkan Google Drive'}
                                </a>
                            )}
                        </section>
                    )}
                </div>
            </main>
            <TripNavigation mobile hasTrip current="gallery" />
        </div>
    );
}
