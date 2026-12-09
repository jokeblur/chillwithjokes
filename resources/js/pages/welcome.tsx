import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Head, Link, useForm, usePage } from '@inertiajs/react';
import {
    CalendarDays,
    Check,
    ChevronLeft,
    ChevronRight,
    Clock3,
    Compass,
    MapPin,
    UsersRound,
    X,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { TripLogo, tripBrand } from '@/components/trip-navigation';
import { InstallApp } from '@/components/install-app';
import {
    Dialog,
    DialogClose,
    DialogDescription,
    DialogOverlay,
    DialogPortal,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { dashboard, login } from '@/routes';
import '../../css/trip-dashboard.css';
import '../../css/public-trip.css';

type PublicTrip = {
    name: string;
    startDate: string;
    endDate: string;
    durationDays: number;
    countdownDays: number | null;
    period: 'upcoming' | 'ongoing' | 'finished';
    participantsCount: number;
    activitiesCount: number;
    completedCount: number;
    remainingCount: number;
    route: string | null;
    pics: { id: number; name: string; responsibility: string }[];
};

function dateLabel(date: string): string {
    return new Intl.DateTimeFormat('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
    }).format(new Date(`${date}T00:00:00Z`));
}

export default function Welcome({ trip }: { trip: PublicTrip | null }) {
    const { auth } = usePage().props;
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [question, setQuestion] = useState<string | null>(null);
    const [error, setError] = useState('');
    const [picPage, setPicPage] = useState(1);
    const requestRef = useRef<AbortController | null>(null);
    const form = useForm({ answer: '', challenge: '' });
    const picPageSize = 5;
    const picPageCount = Math.ceil((trip?.pics.length ?? 0) / picPageSize);
    const currentPicPage = Math.min(picPage, Math.max(picPageCount, 1));
    const visiblePics =
        trip?.pics.slice(
            (currentPicPage - 1) * picPageSize,
            currentPicPage * picPageSize,
        ) ?? [];

    useEffect(() => () => requestRef.current?.abort(), []);

    async function handleOpenChange(nextOpen: boolean) {
        requestRef.current?.abort();
        if (!nextOpen) {
            setOpen(false);
            setLoading(false);
            return;
        }
        const controller = new AbortController();
        requestRef.current = controller;
        setOpen(true);
        setLoading(true);
        setError('');
        setQuestion(null);
        form.clearErrors();
        form.setData({ answer: '', challenge: '' });
        try {
            const response = await fetch('/intip/pertanyaan', {
                headers: { Accept: 'application/json' },
                cache: 'no-store',
                signal: controller.signal,
            });
            if (!response.ok) {
                throw new Error(
                    response.status === 429
                        ? 'Terlalu banyak permintaan. Coba lagi dalam satu menit.'
                        : 'Pertanyaan belum dapat dimuat. Coba lagi.',
                );
            }
            const data: unknown = await response.json();
            if (
                typeof data !== 'object' ||
                data === null ||
                !('question' in data) ||
                !('challenge' in data) ||
                !(
                    (data.question === null && data.challenge === null) ||
                    (typeof data.question === 'string' &&
                        typeof data.challenge === 'string')
                )
            ) {
                throw new Error('Jawaban server tidak valid. Coba lagi.');
            }
            setQuestion(data.question);
            form.setData({ answer: '', challenge: data.challenge ?? '' });
        } catch (issue) {
            if (controller.signal.aborted) return;
            setError(
                issue instanceof Error
                    ? issue.message
                    : 'Pertanyaan belum dapat dimuat. Coba lagi.',
            );
        } finally {
            if (!controller.signal.aborted) {
                setLoading(false);
                requestRef.current = null;
            }
        }
    }

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setError('');
        form.post('/intip', {
            preserveScroll: true,
            onHttpException: (response) => {
                if (response.status === 429) {
                    setError(
                        'Terlalu banyak percobaan. Coba lagi dalam satu menit.',
                    );
                    return false;
                }
            },
            onNetworkError: () => {
                setError('Koneksi terputus. Coba lagi.');
                return false;
            },
        });
    }

    return (
        <div className="trip-dashboard public-trip">
            <Head title={`${tripBrand} 2027`} />
            <header className="public-header">
                <Link href="/" aria-label="Beranda perjalanan">
                    <TripLogo />
                </Link>
                <Link
                    href={auth.user ? dashboard() : login()}
                    className="peek-secondary"
                >
                    {auth.user ? 'Dashboard' : 'Masuk'}
                </Link>
                <Link href="/galeri" className="peek-secondary">
                    Galeri
                </Link>
            </header>
            <InstallApp />
            {trip ? (
                <main className="public-content">
                    <Dialog open={open} onOpenChange={handleOpenChange}>
                        <section className="trip-hero trip-hero-artwork public-hero">
                            <div className="trip-hero-content">
                                <span className="trip-eyebrow">
                                    <span /> COLLAB KLINIK MATA PEC DAN OPTIK
                                    MELATI
                                </span>
                                <p className="trip-hero-kicker">
                                    Waktu untuk menjelajah bersama.
                                </p>
                                <h1>{trip.name}</h1>
                                <p className="trip-hero-date">
                                    <CalendarDays size={16} />{' '}
                                    {dateLabel(trip.startDate)} –{' '}
                                    {dateLabel(trip.endDate)} <span>•</span>{' '}
                                    {trip.durationDays} hari{' '}
                                    {Math.max(trip.durationDays - 1, 0)} malam
                                </p>
                                <DialogTrigger asChild>
                                    <button
                                        className="public-intip"
                                        type="button"
                                    >
                                        Intip perjalanan{' '}
                                        <span aria-hidden="true">→</span>
                                    </button>
                                </DialogTrigger>
                            </div>
                        </section>
                        <DialogPortal>
                            <DialogOverlay className="peek-modal-overlay" />
                            <DialogPrimitive.Content
                                className="peek-modal"
                                id="peek-question-panel"
                            >
                                <DialogClose asChild>
                                    <button
                                        type="button"
                                        className="peek-modal-close"
                                        aria-label="Tutup pertanyaan"
                                    >
                                        <X size={20} aria-hidden="true" />
                                    </button>
                                </DialogClose>
                                <p className="trip-overline">
                                    SATU TEBAKAN DULU
                                </p>
                                <DialogTitle className="peek-modal-title">
                                    Tebak-tebakan dulu, ya!
                                </DialogTitle>
                                <DialogDescription className="peek-modal-description">
                                    Jawab dulu untuk melihat dashboard dan
                                    rundown perjalanan.
                                </DialogDescription>
                                {loading ? (
                                    <p
                                        className="peek-modal-status"
                                        role="status"
                                    >
                                        Menyiapkan pertanyaan...
                                    </p>
                                ) : error && !question ? (
                                    <p className="peek-error" role="alert">
                                        {error} Tutup dan buka kembali Intip.
                                    </p>
                                ) : question ? (
                                    <>
                                        <h3 className="peek-modal-question">
                                            {question}
                                        </h3>
                                        <form
                                            className="peek-form"
                                            onSubmit={submit}
                                        >
                                            <label htmlFor="peek-answer">
                                                Jawaban kamu
                                            </label>
                                            <input
                                                id="peek-answer"
                                                value={form.data.answer}
                                                onChange={(e) =>
                                                    form.setData(
                                                        'answer',
                                                        e.target.value,
                                                    )
                                                }
                                                maxLength={200}
                                                required
                                                autoComplete="off"
                                            />
                                            {(form.errors.answer ||
                                                form.errors.challenge ||
                                                error) && (
                                                <p
                                                    className="peek-error"
                                                    role="alert"
                                                >
                                                    {form.errors.answer ||
                                                        form.errors.challenge ||
                                                        error}
                                                </p>
                                            )}
                                            <button
                                                className="peek-primary"
                                                disabled={form.processing}
                                            >
                                                Lihat perjalanan
                                            </button>
                                        </form>
                                    </>
                                ) : (
                                    <p className="peek-modal-status">
                                        Pertanyaan belum diatur. Silakan hubungi
                                        admin.
                                    </p>
                                )}
                            </DialogPrimitive.Content>
                        </DialogPortal>
                    </Dialog>
                    <section className="trip-intro">
                        <div>
                            <p className="trip-overline">PETUALANGAN KITA</p>
                            <h2>
                                {trip.period === 'upcoming'
                                    ? 'PETUALANGAN AKAN DIMULAI'
                                    : 'PETUALANGAN DIMULAI !!'}
                            </h2>
                            <p>
                                Hitung mundur dan ikuti cerita perjalanan kita.
                            </p>
                        </div>
                        <div className="trip-countdown">
                            <span className="trip-countdown-icon">
                                <Compass size={21} />
                            </span>
                            <div>
                                <strong>
                                    {trip.period === 'upcoming' ? (
                                        <>
                                            {trip.countdownDays}{' '}
                                            <small>hari lagi</small>
                                        </>
                                    ) : trip.period === 'ongoing' ? (
                                        'Sedang berlangsung'
                                    ) : (
                                        'Perjalanan selesai'
                                    )}
                                </strong>
                                <span>
                                    {trip.period === 'upcoming'
                                        ? 'Menuju keberangkatan'
                                        : trip.period === 'ongoing'
                                          ? 'Selamat menikmati perjalanan!'
                                          : 'Sampai jumpa di perjalanan berikutnya.'}
                                </span>
                            </div>
                        </div>
                    </section>
                    <section
                        className="trip-stats"
                        aria-label="Ringkasan perjalanan"
                    >
                        <div className="trip-stat">
                            <span className="trip-stat-icon sage">
                                <UsersRound size={19} />
                            </span>
                            <div>
                                <span>Peserta</span>
                                <strong>{trip.participantsCount}</strong>
                                <small>orang ikut serta</small>
                            </div>
                        </div>
                        <div className="trip-stat">
                            <span className="trip-stat-icon sand">
                                <CalendarDays size={19} />
                            </span>
                            <div>
                                <span>Total kegiatan</span>
                                <strong>{trip.activitiesCount}</strong>
                                <small>rencana perjalanan</small>
                            </div>
                        </div>
                        <div className="trip-stat">
                            <span className="trip-stat-icon green">
                                <Check size={19} />
                            </span>
                            <div>
                                <span>Selesai</span>
                                <strong>{trip.completedCount}</strong>
                                <small>kegiatan selesai</small>
                            </div>
                        </div>
                        <div className="trip-stat">
                            <span className="trip-stat-icon orange">
                                <Clock3 size={19} />
                            </span>
                            <div>
                                <span>Belum selesai</span>
                                <strong>{trip.remainingCount}</strong>
                                <small>termasuk berlangsung</small>
                            </div>
                        </div>
                    </section>
                    <div className="public-info">
                        <section className="trip-card trip-route-card">
                            <div className="trip-section-heading">
                                <div>
                                    <p className="trip-overline">ON THE ROAD</p>
                                    <h2>Rute perjalanan</h2>
                                </div>
                                <span className="trip-round-icon">
                                    <MapPin size={19} />
                                </span>
                            </div>
                            <p>{trip.route || 'Rute belum ditentukan.'}</p>
                        </section>
                        <section className="trip-card trip-info-card">
                            <div className="trip-section-heading">
                                <div>
                                    <p className="trip-overline">
                                        ORANG DI BALIK ACARA
                                    </p>
                                    <h2>Penanggung jawab</h2>
                                </div>
                                <span className="trip-round-icon">
                                    <UsersRound size={19} />
                                </span>
                            </div>
                            {trip.pics.length ? (
                                <>
                                    <div className="trip-pic-list">
                                        {visiblePics.map((pic) => (
                                            <div
                                                className="trip-pic"
                                                key={pic.id}
                                            >
                                                <span className="trip-pic-avatar">
                                                    {pic.name
                                                        .charAt(0)
                                                        .toUpperCase()}
                                                </span>
                                                <div>
                                                    <strong>{pic.name}</strong>
                                                    <span>
                                                        {pic.responsibility}
                                                    </span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                    {picPageCount > 1 && (
                                        <nav
                                            className="trip-pic-pagination"
                                            aria-label="Halaman penanggung jawab"
                                        >
                                            <button
                                                type="button"
                                                disabled={currentPicPage === 1}
                                                onClick={() =>
                                                    setPicPage(
                                                        currentPicPage - 1,
                                                    )
                                                }
                                            >
                                                <ChevronLeft size={14} />
                                                Sebelumnya
                                            </button>
                                            <span aria-live="polite">
                                                Halaman {
                                                    currentPicPage
                                                } dari{' '}
                                                {picPageCount}
                                            </span>
                                            <button
                                                type="button"
                                                disabled={
                                                    currentPicPage ===
                                                    picPageCount
                                                }
                                                onClick={() =>
                                                    setPicPage(
                                                        currentPicPage + 1,
                                                    )
                                                }
                                            >
                                                Berikutnya
                                                <ChevronRight size={14} />
                                            </button>
                                        </nav>
                                    )}
                                </>
                            ) : (
                                <p className="trip-empty">
                                    PIC belum ditambahkan.
                                </p>
                            )}
                        </section>
                    </div>
                    <footer className="trip-footer">
                        DIBUAT UNTUK KEBERSAMAAN BY JOKE"D"BLUR
                        <span>✦</span> {tripBrand} 2027
                    </footer>
                </main>
            ) : (
                <main className="public-content">
                    <section className="trip-card">
                        <h1>Perjalanan belum tersedia</h1>
                        <p>Hubungi admin untuk informasi lebih lanjut.</p>
                    </section>
                </main>
            )}
        </div>
    );
}
