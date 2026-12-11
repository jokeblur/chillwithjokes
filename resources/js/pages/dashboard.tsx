import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
    ArrowDown,
    ArrowUpRight,
    CalendarDays,
    ChevronLeft,
    ChevronRight,
    Check,
    Clock3,
    Compass,
    Hotel,
    LogOut,
    MapPin,
    Mountain,
    Route,
    TentTree,
    Trophy,
    UsersRound,
    X,
} from 'lucide-react';
import { dashboard, login, logout } from '@/routes';
import { edit as profile } from '@/routes/profile';
import {
    TripLogo,
    TripNavigation,
    tripBrand,
} from '@/components/trip-navigation';
import { useTripLive } from '@/hooks/use-trip-live';
import '../../css/trip-quiz.css';
import '../../css/trip-dashboard.css';
import '../../css/public-trip.css';

type Activity = {
    id: number;
    name: string;
    date: string;
    startTime: string | null;
    location: string | null;
    status: 'belum' | 'berlangsung' | 'selesai';
};

type Trip = {
    id: number;
    name: string;
    startDate: string;
    endDate: string;
    route: string | null;
    durationDays: number;
    countdownDays: number | null;
    period: 'upcoming' | 'ongoing' | 'finished';
    participantsCount: number;
    activitiesCount: number;
    completedCount: number;
    remainingCount: number;
    progress: number;
    awardWinners: Record<string, string[]> | null;
    days: { number: number; date: string; location: string | null }[];
    upcoming: Activity[];
    accommodations: {
        id: number;
        name: string;
        photoUrl: string | null;
    }[];
    pics: {
        id: number;
        name: string;
        responsibility: string;
        phone: string | null;
    }[];
};

function formatDate(date: string, options: Intl.DateTimeFormatOptions): string {
    return new Intl.DateTimeFormat('id-ID', {
        ...options,
        timeZone: 'UTC',
    }).format(new Date(`${date}T00:00:00Z`));
}

type PeekQuestion = { id: number; question: string };
type QuizQuestion = { id: number; question: string; is_active: boolean };
type LeaderboardEntry = { rank: number; name: string; score: number };

function isLeaderboard(value: unknown): value is LeaderboardEntry[] {
    return (
        Array.isArray(value) &&
        value.every(
            (entry) =>
                typeof entry === 'object' &&
                entry !== null &&
                'rank' in entry &&
                typeof entry.rank === 'number' &&
                'name' in entry &&
                typeof entry.name === 'string' &&
                'score' in entry &&
                typeof entry.score === 'number',
        )
    );
}

function QuizLeaderboard({
    initialLeaderboard,
}: {
    initialLeaderboard: LeaderboardEntry[];
}) {
    const [leaderboard, setLeaderboard] = useState(initialLeaderboard);
    const [refreshError, setRefreshError] = useState('');

    useEffect(() => {
        let controller: AbortController | null = null;

        async function refresh() {
            controller?.abort();
            const request = new AbortController();
            controller = request;
            try {
                const response = await fetch('/leaderboard/kuis', {
                    headers: { Accept: 'application/json' },
                    cache: 'no-store',
                    signal: request.signal,
                });
                if (!response.ok) {
                    throw new Error('Peringkat belum dapat diperbarui.');
                }
                const result: unknown = await response.json();
                if (!isLeaderboard(result)) {
                    throw new Error('Data leaderboard tidak valid.');
                }
                if (request.signal.aborted) return;
                setLeaderboard(result);
                setRefreshError('');
            } catch (error) {
                if (request.signal.aborted) return;
                console.error('Pembaruan leaderboard gagal:', error);
                setRefreshError(
                    'Peringkat gagal diperbarui. Periksa koneksi internet.',
                );
            }
        }

        const timer = window.setInterval(() => void refresh(), 10_000);
        return () => {
            controller?.abort();
            window.clearInterval(timer);
        };
    }, []);

    return (
        <section
            className="trip-card quiz-leaderboard dashboard-quiz-leaderboard"
            id="quiz-leaderboard"
            aria-labelledby="quiz-leaderboard-heading"
        >
            <div className="trip-section-heading">
                <div>
                    <p className="trip-overline">TOTAL POIN KUIS</p>
                    <h2 id="quiz-leaderboard-heading">Leaderboard</h2>
                </div>
                <span className="trip-round-icon">
                    <Trophy size={19} />
                </span>
            </div>
            {leaderboard.length ? (
                <ol className="quiz-ranking">
                    {leaderboard.map((player) => (
                        <li key={`${player.rank}-${player.name}`}>
                            <span className="quiz-rank">
                                {player.rank <= 3
                                    ? ['🥇', '🥈', '🥉'][player.rank - 1]
                                    : `#${player.rank}`}
                            </span>
                            <span className="quiz-player-name">
                                {player.name}
                            </span>
                            <strong>{player.score} poin</strong>
                        </li>
                    ))}
                </ol>
            ) : (
                <p className="quiz-empty">
                    Belum ada skor. Jadilah yang pertama ikut kuis!
                </p>
            )}
            <p className="quiz-note">Peringkat diperbarui otomatis.</p>
            {refreshError && (
                <p className="quiz-feedback" role="status">
                    {refreshError}
                </p>
            )}
        </section>
    );
}

function shortDate(date: string): string {
    const [year, month, day] = date.split('-');
    return `${day}/${month}/${year.startsWith('20') ? year.slice(2) : year}`;
}

function isoDate(value: string): string | null {
    const match = /^(\d{2})\/?(\d{2})\/?(\d{2})$/.exec(value.trim());
    if (!match) return null;
    const iso = `20${match[3]}-${match[2]}-${match[1]}`;
    const parsed = new Date(`${iso}T00:00:00Z`);
    return Number.isNaN(parsed.getTime()) ||
        parsed.toISOString().slice(0, 10) !== iso
        ? null
        : iso;
}

function TripDateInput({
    id,
    label,
    value,
    error,
    onChange,
}: {
    id: string;
    label: string;
    value: string;
    error?: string;
    onChange: (value: string) => void;
}) {
    return (
        <>
            <label htmlFor={id}>{label}</label>
            <div className="trip-date-control">
                <input
                    id={id}
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="DD/MM/YY"
                    maxLength={10}
                    required
                    value={value}
                    aria-invalid={!!error}
                    aria-describedby={error ? `${id}-error` : undefined}
                    onChange={(event) => onChange(event.target.value)}
                    onBlur={() => {
                        const iso = isoDate(value);
                        if (iso) onChange(shortDate(iso));
                    }}
                />
                <span className="trip-date-calendar">
                    <CalendarDays size={19} aria-hidden="true" />
                    <input
                        type="date"
                        aria-label={`Pilih ${label.toLowerCase()} dari kalender`}
                        min="2000-01-01"
                        max="2099-12-31"
                        value={isoDate(value) ?? ''}
                        onClick={(event) => {
                            if (
                                typeof event.currentTarget.showPicker ===
                                'function'
                            ) {
                                event.preventDefault();
                                event.currentTarget.showPicker();
                            }
                        }}
                        onChange={(event) => {
                            if (event.target.value)
                                onChange(shortDate(event.target.value));
                        }}
                    />
                </span>
            </div>
            {error && (
                <p id={`${id}-error`} role="alert">
                    {error}
                </p>
            )}
        </>
    );
}

function TripNameSettings({ trip }: { trip: Trip }) {
    const [open, setOpen] = useState(false);
    const [message, setMessage] = useState('');
    const form = useForm({ name: trip.name });

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setMessage('');
        form.patch('/admin/trip-name', {
            preserveScroll: true,
            onSuccess: () => setMessage('Nama perjalanan berhasil disimpan.'),
            onNetworkError: () => {
                setMessage('Koneksi terputus. Nama belum dapat disimpan.');
                return false;
            },
        });
    }

    function toggle() {
        if (!open) {
            form.setData('name', trip.name);
            form.clearErrors();
            setMessage('');
        }
        setOpen(!open);
    }

    return (
        <section className="trip-card peek-settings">
            <div className="trip-section-heading">
                <div>
                    <p className="trip-overline">PENGATURAN PERJALANAN</p>
                    <h2>Nama perjalanan</h2>
                </div>
                <button
                    type="button"
                    className="peek-secondary"
                    onClick={toggle}
                    aria-expanded={open}
                    aria-controls="trip-name-settings"
                >
                    {open ? 'Tutup' : 'Atur'}
                </button>
            </div>
            {open && (
                <div id="trip-name-settings">
                    <p className="peek-message">
                        Nama ini tampil di hero dan semua sertifikat, termasuk
                        sertifikat yang sudah diterbitkan.
                    </p>
                    <form className="peek-form" onSubmit={submit}>
                        <label htmlFor="trip-name">Nama perjalanan</label>
                        <input
                            id="trip-name"
                            type="text"
                            required
                            maxLength={255}
                            value={form.data.name}
                            aria-invalid={!!form.errors.name}
                            aria-describedby={
                                form.errors.name ? 'trip-name-error' : undefined
                            }
                            onChange={(event) => {
                                form.setData('name', event.target.value);
                                form.clearErrors('name');
                            }}
                        />
                        {form.errors.name && (
                            <p id="trip-name-error" role="alert">
                                {form.errors.name}
                            </p>
                        )}
                        <button
                            className="peek-primary"
                            type="submit"
                            disabled={form.processing}
                        >
                            Simpan nama
                        </button>
                    </form>
                </div>
            )}
            {message && (
                <p className="peek-message" role="status">
                    {message}
                </p>
            )}
        </section>
    );
}

function TripDateSettings({ trip }: { trip: Trip }) {
    const [open, setOpen] = useState(false);
    const [message, setMessage] = useState('');
    const form = useForm({
        start_date: shortDate(trip.startDate),
        end_date: shortDate(trip.endDate),
    });

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setMessage('');
        form.clearErrors();
        const start = isoDate(form.data.start_date);
        const end = isoDate(form.data.end_date);
        if (!start || !end) {
            if (!start)
                form.setError(
                    'start_date',
                    'Masukkan tanggal yang valid dalam format DD/MM/YY (tahun 2000–2099).',
                );
            if (!end)
                form.setError(
                    'end_date',
                    'Masukkan tanggal yang valid dalam format DD/MM/YY (tahun 2000–2099).',
                );
            return;
        }
        form.transform(() => ({ start_date: start, end_date: end }));
        form.patch('/admin/trip-dates', {
            preserveScroll: true,
            onSuccess: () =>
                setMessage('Tanggal perjalanan berhasil disimpan.'),
            onNetworkError: () => {
                setMessage('Koneksi terputus. Tanggal belum dapat disimpan.');
                return false;
            },
        });
    }

    function toggle() {
        if (!open) {
            form.setData({
                start_date: shortDate(trip.startDate),
                end_date: shortDate(trip.endDate),
            });
            form.clearErrors();
            setMessage('');
        }
        setOpen(!open);
    }

    return (
        <section className="trip-card peek-settings">
            <div className="trip-section-heading">
                <div>
                    <p className="trip-overline">PENGATURAN PERJALANAN</p>
                    <h2>Tanggal pelaksanaan</h2>
                </div>
                <button
                    type="button"
                    className="peek-secondary"
                    onClick={toggle}
                    aria-expanded={open}
                    aria-controls="trip-date-settings"
                >
                    {open ? 'Tutup' : 'Atur'}
                </button>
            </div>
            {open && (
                <div id="trip-date-settings">
                    <p className="peek-message">
                        Maksimal 7 hari. Gunakan format DD/MM/YY (tahun
                        2000–2099). Tanggal rundown bergeser mengikuti tanggal
                        mulai; tanggal penginapan dan lomba diatur terpisah.
                    </p>
                    <form className="peek-form" onSubmit={submit}>
                        <TripDateInput
                            id="trip-start-date"
                            label="Tanggal mulai"
                            value={form.data.start_date}
                            error={form.errors.start_date}
                            onChange={(value) => {
                                form.setData('start_date', value);
                                form.clearErrors('start_date');
                            }}
                        />
                        <TripDateInput
                            id="trip-end-date"
                            label="Tanggal selesai"
                            value={form.data.end_date}
                            error={form.errors.end_date}
                            onChange={(value) => {
                                form.setData('end_date', value);
                                form.clearErrors('end_date');
                            }}
                        />
                        <button
                            className="peek-primary"
                            type="submit"
                            disabled={form.processing}
                        >
                            Simpan tanggal
                        </button>
                    </form>
                </div>
            )}
            {message && (
                <p className="peek-message" role="status">
                    {message}
                </p>
            )}
        </section>
    );
}

function PeekSettings({ questions }: { questions: PeekQuestion[] }) {
    const [open, setOpen] = useState(false);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [message, setMessage] = useState('');
    const form = useForm({ question: '', answer: '' });

    function resetForm() {
        setEditingId(null);
        form.reset();
        form.clearErrors();
    }

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setMessage('');
        const options = {
            preserveScroll: true,
            onSuccess: () => {
                resetForm();
                setMessage('Pertanyaan berhasil disimpan.');
            },
            onNetworkError: () => {
                setMessage(
                    'Koneksi terputus. Pengaturan belum dapat disimpan.',
                );
                return false;
            },
        };
        if (editingId === null) form.post('/admin/peek-questions', options);
        else form.put(`/admin/peek-questions/${editingId}`, options);
    }

    function remove(question: PeekQuestion) {
        if (!window.confirm(`Hapus pertanyaan "${question.question}"?`)) return;
        setMessage('');
        router.delete(`/admin/peek-questions/${question.id}`, {
            preserveScroll: true,
            onSuccess: () => {
                if (editingId === question.id) resetForm();
                setMessage('Pertanyaan berhasil dihapus.');
            },
            onError: () => setMessage('Pertanyaan gagal dihapus.'),
            onNetworkError: () => {
                setMessage('Koneksi terputus. Pertanyaan belum dihapus.');
                return false;
            },
        });
    }

    return (
        <section className="trip-card peek-settings">
            <div className="trip-section-heading">
                <div>
                    <p className="trip-overline">AKSES PENGUNJUNG</p>
                    <h2>Pertanyaan untuk intip</h2>
                </div>
                <button
                    type="button"
                    className="peek-secondary"
                    onClick={() => setOpen(!open)}
                    aria-expanded={open}
                    aria-controls="peek-settings-panel"
                >
                    {open ? 'Tutup' : 'Atur'}
                </button>
            </div>
            {open && (
                <div id="peek-settings-panel">
                    <p className="peek-message">
                        Pertanyaan diacak setiap kali Intip dibuka. Mengubah
                        daftar meminta pengunjung menjawab lagi.
                    </p>
                    {questions.length === 0 ? (
                        <p className="peek-message">
                            Belum ada pertanyaan. Tambahkan satu untuk membuka
                            akses Intip.
                        </p>
                    ) : (
                        <ul className="peek-question-list">
                            {questions.map((question) => (
                                <li
                                    key={question.id}
                                    className="peek-question-row"
                                >
                                    <span>{question.question}</span>
                                    <div>
                                        <button
                                            type="button"
                                            className="peek-secondary"
                                            onClick={() => {
                                                setEditingId(question.id);
                                                form.setData({
                                                    question: question.question,
                                                    answer: '',
                                                });
                                                form.clearErrors();
                                                setMessage('');
                                            }}
                                        >
                                            Ubah
                                        </button>
                                        <button
                                            type="button"
                                            className="peek-secondary"
                                            onClick={() => remove(question)}
                                        >
                                            Hapus
                                        </button>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                    <form className="peek-form" onSubmit={submit}>
                        <strong>
                            {editingId === null
                                ? 'Tambah pertanyaan'
                                : 'Ubah pertanyaan'}
                        </strong>
                        <label htmlFor="peek-question">Pertanyaan</label>
                        <input
                            id="peek-question"
                            value={form.data.question}
                            onChange={(e) =>
                                form.setData('question', e.target.value)
                            }
                            maxLength={255}
                            required
                        />
                        {form.errors.question && (
                            <p role="alert">{form.errors.question}</p>
                        )}
                        <label htmlFor="peek-admin-answer">Jawaban benar</label>
                        <input
                            id="peek-admin-answer"
                            type="password"
                            value={form.data.answer}
                            onChange={(e) =>
                                form.setData('answer', e.target.value)
                            }
                            maxLength={200}
                            required={editingId === null}
                            autoComplete="new-password"
                        />
                        {form.errors.answer && (
                            <p role="alert">{form.errors.answer}</p>
                        )}
                        <small>
                            {editingId === null
                                ? 'Jawaban disimpan dengan aman dan tidak ditampilkan kembali.'
                                : 'Kosongkan jawaban untuk mempertahankan jawaban lama.'}
                        </small>
                        <button
                            className="peek-primary"
                            disabled={form.processing}
                        >
                            {editingId === null
                                ? 'Tambah pertanyaan'
                                : 'Simpan perubahan'}
                        </button>
                        {editingId !== null && (
                            <button
                                type="button"
                                className="peek-secondary"
                                onClick={resetForm}
                            >
                                Batal mengubah
                            </button>
                        )}
                    </form>
                </div>
            )}
            {message && (
                <p className="peek-message" role="status">
                    {message}
                </p>
            )}
        </section>
    );
}

function QuizSettings({ questions }: { questions: QuizQuestion[] }) {
    const [open, setOpen] = useState(false);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [message, setMessage] = useState('');
    const form = useForm({
        question: '',
        answer: '',
        is_active: true,
    });

    function resetForm() {
        setEditingId(null);
        form.reset();
        form.clearErrors();
    }

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setMessage('');
        const options = {
            preserveScroll: true,
            onSuccess: () => {
                resetForm();
                setMessage('Pertanyaan kuis berhasil disimpan.');
            },
            onError: (errors: Record<string, string>) =>
                setMessage(
                    Object.values(errors)[0] ?? 'Pertanyaan gagal disimpan.',
                ),
            onNetworkError: () => {
                setMessage('Koneksi terputus. Pertanyaan belum disimpan.');
                return false;
            },
        };
        if (editingId === null) {
            form.post('/admin/kuis/pertanyaan', options);
        } else {
            form.put(`/admin/kuis/pertanyaan/${editingId}`, options);
        }
    }

    function toggleActive(question: QuizQuestion) {
        router.put(
            `/admin/kuis/pertanyaan/${question.id}`,
            {
                question: question.question,
                is_active: !question.is_active,
            },
            {
                preserveScroll: true,
                onSuccess: () =>
                    setMessage(
                        question.is_active
                            ? 'Pertanyaan dinonaktifkan.'
                            : 'Pertanyaan diaktifkan.',
                    ),
                onError: () =>
                    setMessage('Status pertanyaan gagal diperbarui.'),
                onNetworkError: () => {
                    setMessage('Koneksi terputus. Status belum diperbarui.');
                    return false;
                },
            },
        );
    }

    return (
        <section className="trip-card peek-settings">
            <div className="trip-section-heading">
                <div>
                    <p className="trip-overline">PERMAINAN HARIAN</p>
                    <h2>Pertanyaan kuis</h2>
                </div>
                <button
                    type="button"
                    className="peek-secondary"
                    onClick={() => setOpen(!open)}
                    aria-expanded={open}
                    aria-controls="quiz-settings-panel"
                >
                    {open ? 'Tutup' : 'Atur'}
                </button>
            </div>
            {open && (
                <div id="quiz-settings-panel">
                    <p className="peek-message">
                        Satu pertanyaan aktif dipilih untuk semua pemain setiap
                        hari. Setiap akun mendapat satu kesempatan, jawaban
                        benar bernilai 10 poin.
                    </p>
                    {questions.length === 0 ? (
                        <p className="peek-message">
                            Belum ada pertanyaan kuis. Tambahkan pertanyaan
                            untuk memulai.
                        </p>
                    ) : (
                        <ul className="peek-question-list">
                            {questions.map((question) => (
                                <li
                                    key={question.id}
                                    className="peek-question-row"
                                >
                                    <span>
                                        {question.question}
                                        <small>
                                            {question.is_active
                                                ? 'Aktif'
                                                : 'Nonaktif'}
                                        </small>
                                    </span>
                                    <div>
                                        <button
                                            type="button"
                                            className="peek-secondary"
                                            onClick={() => {
                                                setEditingId(question.id);
                                                form.setData({
                                                    question: question.question,
                                                    answer: '',
                                                    is_active:
                                                        question.is_active,
                                                });
                                                form.clearErrors();
                                                setMessage('');
                                            }}
                                        >
                                            Ubah
                                        </button>
                                        <button
                                            type="button"
                                            className="peek-secondary"
                                            onClick={() =>
                                                toggleActive(question)
                                            }
                                        >
                                            {question.is_active
                                                ? 'Nonaktifkan'
                                                : 'Aktifkan'}
                                        </button>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                    <form className="peek-form" onSubmit={submit}>
                        <strong>
                            {editingId === null
                                ? 'Tambah pertanyaan'
                                : 'Ubah pertanyaan'}
                        </strong>
                        <label htmlFor="quiz-question">Pertanyaan</label>
                        <input
                            id="quiz-question"
                            value={form.data.question}
                            onChange={(event) =>
                                form.setData('question', event.target.value)
                            }
                            maxLength={255}
                            required
                        />
                        {form.errors.question && (
                            <p role="alert">{form.errors.question}</p>
                        )}
                        <label htmlFor="quiz-answer">Jawaban benar</label>
                        <input
                            id="quiz-answer"
                            type="password"
                            value={form.data.answer}
                            onChange={(event) =>
                                form.setData('answer', event.target.value)
                            }
                            maxLength={200}
                            required={editingId === null}
                            autoComplete="new-password"
                        />
                        {form.errors.answer && (
                            <p role="alert">{form.errors.answer}</p>
                        )}
                        <small>
                            Jawaban disimpan dengan hash dan tidak pernah
                            dikirim ke pemain.
                        </small>
                        <button
                            className="peek-primary"
                            disabled={form.processing}
                        >
                            {editingId === null
                                ? 'Tambah pertanyaan'
                                : 'Simpan perubahan'}
                        </button>
                        {editingId !== null && (
                            <button
                                type="button"
                                className="peek-secondary"
                                onClick={resetForm}
                            >
                                Batal mengubah
                            </button>
                        )}
                    </form>
                </div>
            )}
            {message && (
                <p className="peek-message" role="status">
                    {message}
                </p>
            )}
        </section>
    );
}

function PeekCelebration({ onClose }: { onClose: () => void }) {
    useEffect(() => {
        const timer = window.setTimeout(onClose, 5000);
        return () => window.clearTimeout(timer);
    }, [onClose]);

    return (
        <div className="peek-celebration" role="status" aria-live="polite">
            <div className="peek-confetti" aria-hidden="true">
                {Array.from({ length: 24 }, (_, index) => (
                    <span
                        key={index}
                        style={{
                            left: `${(index + 1) * 4}%`,
                            animationDelay: `${(index % 6) * 120}ms`,
                        }}
                    />
                ))}
            </div>
            <div className="peek-celebration-card">
                <span className="peek-celebration-icon" aria-hidden="true">
                    <Check size={26} />
                </span>
                <div>
                    <strong>Yeay, jawaban benar!</strong>
                    <p>Selamat menikmati perjalanan kita.</p>
                </div>
                <button
                    type="button"
                    aria-label="Tutup perayaan"
                    onClick={onClose}
                >
                    <X size={18} />
                </button>
            </div>
        </div>
    );
}

export default function Dashboard({
    trip,
    peekQuestions,
    quizQuestions,
    quizLeaderboard,
    peekCelebration,
}: {
    trip: Trip | null;
    peekQuestions: PeekQuestion[];
    quizQuestions: QuizQuestion[];
    quizLeaderboard: LeaderboardEntry[];
    peekCelebration: boolean;
}) {
    const { auth } = usePage().props;
    const [celebrating, setCelebrating] = useState(peekCelebration);
    const [picPage, setPicPage] = useState(1);
    const closeCelebration = useCallback(() => setCelebrating(false), []);
    const firstName = auth.user?.name.trim().split(/\s+/)[0] ?? 'Tamu';
    const picPageSize = 5;
    const picPageCount = Math.ceil((trip?.pics.length ?? 0) / picPageSize);
    const currentPicPage = Math.min(picPage, Math.max(picPageCount, 1));
    const visiblePics =
        trip?.pics.slice(
            (currentPicPage - 1) * picPageSize,
            currentPicPage * picPageSize,
        ) ?? [];
    useTripLive(trip?.id ?? null, !auth.user, 'activity.changed', true);

    return (
        <div className="trip-dashboard" id="beranda">
            <Head title="Beranda perjalanan" />
            {celebrating && <PeekCelebration onClose={closeCelebration} />}
            <aside className="trip-sidebar">
                <Link href={dashboard()} aria-label="Beranda trip">
                    <TripLogo />
                </Link>
                <p className="trip-sidebar-label">MENU UTAMA</p>
                <TripNavigation hasTrip={trip !== null} current="dashboard" />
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
                    <div className="trip-topbar-greeting">
                        <span>SELAMAT DATANG DI {tripBrand}</span>
                        <strong>
                            Halo, {firstName} <span aria-hidden="true">✦</span>
                        </strong>
                    </div>
                    <Link
                        href={auth.user ? profile() : login()}
                        className="trip-profile"
                        aria-label={
                            auth.user ? 'Buka pengaturan profil' : 'Masuk'
                        }
                    >
                        <span className="trip-profile-avatar">
                            {firstName.charAt(0).toUpperCase()}
                        </span>
                        <span className="trip-profile-details">
                            <strong>{auth.user?.name ?? 'Tamu'}</strong>
                            <small>
                                {auth.user?.role === 'admin'
                                    ? 'Admin'
                                    : auth.user
                                      ? 'Peserta'
                                      : 'Masuk'}
                            </small>
                        </span>
                        <ArrowUpRight size={16} />
                    </Link>
                </header>

                {trip === null ? (
                    <section className="trip-empty-page">
                        <Compass size={32} />
                        <h1>Perjalanan belum tersedia</h1>
                        <p>
                            Data perjalanan belum disiapkan. Hubungi admin untuk
                            informasi lebih lanjut.
                        </p>
                    </section>
                ) : (
                    <div className="trip-content">
                        <section
                            className="trip-hero trip-hero-artwork"
                            aria-labelledby="trip-title"
                        >
                            <div className="trip-hero-content">
                                <span className="trip-eyebrow">
                                    <span /> COLLAB KLINIK MATA PEC DAN OPTIK
                                    MELATI
                                </span>
                                <p className="trip-hero-kicker">
                                    Waktu untuk menjelajah bersama.
                                </p>
                                <h1 id="trip-title">{trip.name}</h1>
                                <p className="trip-hero-date">
                                    <CalendarDays size={16} />{' '}
                                    {formatDate(trip.startDate, {
                                        day: 'numeric',
                                        month: 'long',
                                        ...(trip.startDate.slice(0, 4) !==
                                        trip.endDate.slice(0, 4)
                                            ? { year: 'numeric' as const }
                                            : {}),
                                    })}{' '}
                                    –{' '}
                                    {formatDate(trip.endDate, {
                                        day: 'numeric',
                                        month: 'long',
                                        year: 'numeric',
                                    })}{' '}
                                    <span>•</span> {trip.durationDays} hari{' '}
                                    {Math.max(trip.durationDays - 1, 0)} malam
                                </p>
                                <a className="trip-hero-link" href="#agenda">
                                    Lihat agenda <ArrowDown size={16} />
                                </a>
                            </div>
                            <div className="trip-hero-stamp">
                                <Compass size={23} />
                                <span>
                                    PERGI BERSAMA
                                    <br />
                                    <strong>PULANG BERCERITA</strong>
                                </span>
                            </div>
                        </section>

                        <section className="trip-intro">
                            <div>
                                <p className="trip-overline">
                                    PETUALANGAN AWAK ISUAK KOLAM
                                </p>
                                <h2>
                                    {trip.period === 'upcoming'
                                        ? 'PETUALANGAN AKAN DIMULAI'
                                        : 'PETUALANGAN DIMULAI !!'}
                                </h2>
                                <p>
                                    Hitung mundur, lihat rencana, dan nikmati
                                    setiap momennya.
                                </p>
                            </div>
                            <div className="trip-countdown">
                                <span className="trip-countdown-icon">
                                    <Compass size={21} />
                                </span>
                                {trip.period === 'upcoming' ? (
                                    <div>
                                        <strong>
                                            {trip.countdownDays}{' '}
                                            <small>hari lagi</small>
                                        </strong>
                                        <span>Menuju keberangkatan</span>
                                    </div>
                                ) : (
                                    <div>
                                        <strong>
                                            {trip.period === 'ongoing'
                                                ? 'Sedang berlangsung'
                                                : 'Perjalanan selesai'}
                                        </strong>
                                        <span>
                                            {trip.period === 'ongoing'
                                                ? 'Selamat menikmati perjalanan!'
                                                : 'Sampai jumpa di perjalanan berikutnya.'}
                                        </span>
                                    </div>
                                )}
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
                        <section className="trip-card peek-settings">
                            <div className="trip-section-heading">
                                <div>
                                    <p className="trip-overline">
                                        KENANGAN PERJALANAN
                                    </p>
                                    <h2>Penghargaan &amp; sertifikat</h2>
                                    {trip.awardWinners ? (
                                        <div className="award-winners">
                                            {Object.entries(
                                                trip.awardWinners,
                                            ).map(([title, names]) => (
                                                <p key={title}>
                                                    <strong>{title}:</strong>{' '}
                                                    {names.length
                                                        ? names.join(', ')
                                                        : 'Belum ada pemenang'}
                                                </p>
                                            ))}
                                        </div>
                                    ) : (
                                        <p className="peek-message">
                                            Hasil diumumkan saat jadwal
                                            Berangkat pulang dimulai.
                                        </p>
                                    )}
                                </div>
                                <Link
                                    href="/penghargaan"
                                    className="peek-secondary"
                                >
                                    Lihat
                                </Link>
                            </div>
                        </section>
                        {auth.user?.role === 'admin' && (
                            <>
                                <TripNameSettings trip={trip} />
                                <TripDateSettings trip={trip} />
                                <PeekSettings questions={peekQuestions} />
                                <QuizSettings questions={quizQuestions} />
                            </>
                        )}

                        <div className="trip-grid">
                            <div className="trip-grid-main">
                                <QuizLeaderboard
                                    initialLeaderboard={quizLeaderboard}
                                />
                                <section
                                    className="trip-card trip-progress-card"
                                    aria-labelledby="progress-heading"
                                >
                                    <div className="trip-section-heading">
                                        <div>
                                            <p className="trip-overline">
                                                SEDIKIT DEMI SEDIKIT
                                            </p>
                                            <h2 id="progress-heading">
                                                Progres perjalanan
                                            </h2>
                                        </div>
                                        <span className="trip-round-icon">
                                            <Route size={19} />
                                        </span>
                                    </div>
                                    <div className="trip-progress-label">
                                        <span>
                                            {trip.completedCount} dari{' '}
                                            {trip.activitiesCount} kegiatan
                                            selesai
                                        </span>
                                        <strong>{trip.progress}%</strong>
                                    </div>
                                    <div
                                        className="trip-progress-track"
                                        role="progressbar"
                                        aria-label="Progres kegiatan"
                                        aria-valuenow={trip.progress}
                                        aria-valuemin={0}
                                        aria-valuemax={100}
                                    >
                                        <span
                                            style={{
                                                width: `${trip.progress}%`,
                                            }}
                                        />
                                    </div>
                                    <p className="trip-card-caption">
                                        Setiap momen jadi bagian dari cerita
                                        kita.
                                    </p>
                                </section>

                                <section
                                    className="trip-card trip-agenda"
                                    id="agenda"
                                    aria-labelledby="agenda-heading"
                                >
                                    <div className="trip-section-heading">
                                        <div>
                                            <p className="trip-overline">
                                                SAVE THE DATE
                                            </p>
                                            <h2 id="agenda-heading">
                                                Agenda terdekat
                                            </h2>
                                        </div>
                                        <span className="trip-round-icon">
                                            <CalendarDays size={19} />
                                        </span>
                                    </div>
                                    <div className="trip-day-strip">
                                        {trip.days.map((day) => (
                                            <div
                                                className="trip-day"
                                                key={day.number}
                                            >
                                                <span>HARI {day.number}</span>
                                                <strong>
                                                    {formatDate(day.date, {
                                                        day: 'numeric',
                                                        month: 'short',
                                                    })}
                                                </strong>
                                            </div>
                                        ))}
                                    </div>
                                    {trip.upcoming.length ? (
                                        <div className="trip-agenda-list">
                                            {trip.upcoming.map((activity) => (
                                                <div
                                                    className={`trip-agenda-item${activity.status === 'selesai' ? ' is-completed' : ''}`}
                                                    key={activity.id}
                                                >
                                                    <div className="trip-agenda-time">
                                                        <strong>
                                                            {activity.startTime ??
                                                                '--:--'}
                                                        </strong>
                                                        <span>
                                                            {formatDate(
                                                                activity.date,
                                                                {
                                                                    day: 'numeric',
                                                                    month: 'short',
                                                                },
                                                            )}
                                                        </span>
                                                    </div>
                                                    {activity.status ===
                                                    'selesai' ? (
                                                        <span
                                                            className="trip-agenda-check"
                                                            aria-hidden="true"
                                                        >
                                                            <Check size={12} />
                                                        </span>
                                                    ) : (
                                                        <span
                                                            className="trip-agenda-dot"
                                                            aria-hidden="true"
                                                        />
                                                    )}
                                                    <div className="trip-agenda-detail">
                                                        <strong>
                                                            {activity.name}
                                                        </strong>
                                                        {activity.status ===
                                                            'selesai' && (
                                                            <span className="trip-agenda-completed-label">
                                                                Selesai
                                                            </span>
                                                        )}
                                                        <span>
                                                            {activity.location ||
                                                                (activity.status ===
                                                                'berlangsung'
                                                                    ? 'Sedang berlangsung'
                                                                    : 'Lokasi belum ditentukan')}
                                                        </span>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <p className="trip-empty">
                                            Belum ada kegiatan untuk hari ini.
                                        </p>
                                    )}
                                    <p className="trip-card-caption">
                                        Kegiatan otomatis selesai setelah jam
                                        selesai terlewat. Tanpa jam selesai,
                                        tandai secara manual.
                                    </p>
                                    <Link
                                        className="trip-rundown-link"
                                        href="/rundown"
                                    >
                                        Lihat rundown lengkap{' '}
                                        <ArrowUpRight size={15} />
                                    </Link>
                                </section>
                            </div>

                            <div className="trip-grid-side" id="info">
                                <section className="trip-card trip-route-card">
                                    <div className="trip-section-heading">
                                        <div>
                                            <p className="trip-overline">
                                                ON THE ROAD
                                            </p>
                                            <h2>Rute perjalanan</h2>
                                        </div>
                                        <span className="trip-round-icon">
                                            <MapPin size={19} />
                                        </span>
                                    </div>
                                    <p>
                                        {trip.route || 'Rute belum ditentukan.'}
                                    </p>
                                    <div className="trip-route-footer">
                                        <Mountain size={17} /> Satu perjalanan,
                                        banyak cerita.
                                    </div>
                                </section>
                                <section className="trip-card trip-info-card">
                                    <div className="trip-section-heading">
                                        <div>
                                            <p className="trip-overline">
                                                TEMPAT SINGGAH
                                            </p>
                                            <h2>Penginapan</h2>
                                        </div>
                                        <span className="trip-round-icon">
                                            <Hotel size={19} />
                                        </span>
                                    </div>
                                    {trip.accommodations.length ? (
                                        <div className="trip-pic-list">
                                            {trip.accommodations.map((stay) => (
                                                <div
                                                    className="trip-pic trip-stay"
                                                    key={stay.id}
                                                >
                                                    {stay.photoUrl && (
                                                        <img
                                                            className="trip-stay-photo"
                                                            src={stay.photoUrl}
                                                            alt={`Foto ${stay.name}`}
                                                            loading="lazy"
                                                        />
                                                    )}
                                                    <strong>{stay.name}</strong>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <p className="trip-empty">
                                            Informasi penginapan belum tersedia.
                                        </p>
                                    )}
                                    <Link
                                        className="trip-rundown-link"
                                        href="/info-trip"
                                    >
                                        Lihat info perjalanan{' '}
                                        <ArrowUpRight size={15} />
                                    </Link>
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
                                                            <strong>
                                                                {pic.name}
                                                            </strong>
                                                            <span>
                                                                {
                                                                    pic.responsibility
                                                                }
                                                                {pic.phone
                                                                    ? ` · ${pic.phone}`
                                                                    : ''}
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
                                                        disabled={
                                                            currentPicPage === 1
                                                        }
                                                        onClick={() =>
                                                            setPicPage(
                                                                currentPicPage -
                                                                    1,
                                                            )
                                                        }
                                                    >
                                                        <ChevronLeft
                                                            size={14}
                                                        />
                                                        Sebelumnya
                                                    </button>
                                                    <span aria-live="polite">
                                                        Halaman {currentPicPage}{' '}
                                                        dari {picPageCount}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        disabled={
                                                            currentPicPage ===
                                                            picPageCount
                                                        }
                                                        onClick={() =>
                                                            setPicPage(
                                                                currentPicPage +
                                                                    1,
                                                            )
                                                        }
                                                    >
                                                        Berikutnya
                                                        <ChevronRight
                                                            size={14}
                                                        />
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
                        </div>
                        <footer className="trip-footer">
                            DIBUAT UNTUK KEBERSAMAAN BY JOKE"D"BLUR
                            <span>✦</span> {tripBrand} 2027
                        </footer>
                    </div>
                )}
            </main>
            <TripNavigation
                mobile
                hasTrip={trip !== null}
                current="dashboard"
            />
        </div>
    );
}
