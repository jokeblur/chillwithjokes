import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    useCallback,
    useEffect,
    useRef,
    useState,
    type FormEvent,
} from 'react';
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
    Info,
    LogOut,
    MapPin,
    Mountain,
    Route,
    TentTree,
    Trophy,
    UsersRound,
    X,
} from 'lucide-react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { dashboard, login, logout } from '@/routes';
import { edit as profile } from '@/routes/profile';
import {
    TripLogo,
    TripNavigation,
    tripBrand,
} from '@/components/trip-navigation';
import { UserRankBadge } from '@/components/user-rank-badge';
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

function RankInfoDialog() {
    return (
        <Dialog>
            <DialogTrigger asChild>
                <button
                    className="trip-hero-link trip-rank-info-trigger"
                    type="button"
                >
                    <Info size={16} /> Info jabatan &amp; penghargaan
                </button>
            </DialogTrigger>
            <DialogContent className="trip-rank-info-dialog">
                <DialogTitle className="trip-rank-info-title">
                    Info Jabatan &amp; Peringkat
                </DialogTitle>
                <DialogDescription className="trip-rank-info-intro">
                    Jabatan dihitung otomatis dari aktivitas peserta di aplikasi
                    dan dapat berubah sesuai pencapaian.
                </DialogDescription>
                <div className="trip-rank-info-list">
                    <section>
                        <span className="trip-rank-info-stars">⭐</span>
                        <div>
                            <h3>Si Paling Jalan Jalan — 1 bintang</h3>
                            <p>Jabatan awal setelah peserta mendaftar.</p>
                        </div>
                    </section>
                    <section>
                        <span className="trip-rank-info-stars">⭐⭐</span>
                        <div>
                            <h3>Si Paling Mengerti — 2 bintang</h3>
                            <p>
                                Aktif menggunakan aplikasi minimal sekali
                                sebelum acara dan minimal sekali selama acara.
                            </p>
                        </div>
                    </section>
                    <section>
                        <span className="trip-rank-info-stars">⭐⭐⭐</span>
                        <div>
                            <h3>Si Paling Aktif — 3 bintang</h3>
                            <p>
                                Checklist packing pribadi mencapai minimal 80%
                                sebelum Hari H, serta aktif menggunakan aplikasi
                                dalam 24 jam terakhir.
                            </p>
                        </div>
                    </section>
                    <section>
                        <span className="trip-rank-info-stars">⭐⭐⭐</span>
                        <div>
                            <h3>Si Paling Eksis — 3 bintang</h3>
                            <p>
                                Mengunggah minimal 4 foto ke galeri dalam 30
                                hari terakhir.
                            </p>
                        </div>
                    </section>
                    <p className="trip-rank-info-note">
                        Jika syarat Si Paling Aktif dan Si Paling Eksis
                        terpenuhi bersamaan, kedua gelar akan tampil.
                    </p>
                    <section>
                        <span className="trip-rank-info-stars">⭐⭐⭐⭐</span>
                        <div>
                            <h3>Si Paling Jenius — 4 bintang</h3>
                            <p>
                                Harus pernah meraih Si Paling Aktif atau Si
                                Paling Eksis terlebih dahulu. Setelah terbuka,
                                akses Jenius tetap tersimpan. Gelar diberikan
                                jika semua soal aktif kuis hari itu dijawab.
                                Kuis dimulai pada Hari H; gelar dilepas pada
                                hari berikutnya jika semua soal hari itu tidak
                                dijawab.
                            </p>
                        </div>
                    </section>
                    <section>
                        <span className="trip-rank-info-stars">⭐⭐⭐⭐⭐</span>
                        <div>
                            <h3>Panglima Tempur — 5 bintang</h3>
                            <p>
                                Aktif minimal 6 dari 7 hari terakhir, checklist
                                packing pribadi mencapai minimal 80% sebelum
                                Hari H, dan mengunggah minimal 5 foto ke galeri
                                dalam 30 hari terakhir. Ini peringkat tertinggi.
                            </p>
                        </div>
                    </section>
                </div>
                <p className="trip-rank-info-footer">
                    Menjawab kuis saja belum cukup untuk membuka Si Paling
                    Jenius jika belum pernah memperoleh Si Paling Aktif atau Si
                    Paling Eksis.
                </p>
            </DialogContent>
        </Dialog>
    );
}

type PeekQuestion = { id: number; question: string };
type QuizOptions = { A: string; B: string; C: string };
type QuizQuestion = {
    id: number;
    question: string;
    type: 'essay' | 'multiple_choice';
    difficulty: 'easy' | 'medium' | 'hard';
    options: QuizOptions | null;
    is_active: boolean;
    correctAnswer: string | null;
    hasCorrectAnswer: boolean;
};
type ParticipantQuizQuestion = {
    id: number;
    question: string;
    submitterName: string | null;
};
type MusicTrack = { id: number; title: string; artist: string | null };
type LeaderboardEntry = { rank: number; name: string; score: number };
type QuizReport = {
    answeredCount: number;
    totalQuestions: number;
    completed: boolean;
    myScore: number;
    myRank: number | null;
    totalCorrectCount: number;
    totalWrongCount: number;
    totalScore: number;
};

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
    report,
}: {
    initialLeaderboard: LeaderboardEntry[];
    report: QuizReport | null;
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
            {report && (
                <div
                    className="quiz-personal-report"
                    aria-label="Rapor kuis peserta"
                >
                    <div className="quiz-personal-report-title">
                        Rapor kuis · {report.completed ? 'Selesai' : 'Berjalan'}
                    </div>
                    <div className="quiz-personal-report-grid">
                        <span>
                            <strong>{report.totalCorrectCount}</strong>Benar
                        </span>
                        <span>
                            <strong>{report.totalWrongCount}</strong>Salah
                        </span>
                        <span>
                            <strong>{report.totalScore}</strong>Poin total
                        </span>
                        <span>
                            <strong>{report.myRank ?? '-'}</strong>Peringkat
                        </span>
                    </div>
                </div>
            )}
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
        const datesChanged = start !== trip.startDate || end !== trip.endDate;
        if (
            datesChanged &&
            !window.confirm(
                'Mengubah tanggal akan menghapus sertifikat/pengumuman, skor kuis, catatan hari aktif, dan checklist packing. Jika durasi dipendekkan, kegiatan serta foto di hari yang terpotong (termasuk komentar dan suka) juga akan dihapus permanen. Lanjutkan?',
            )
        ) {
            return;
        }
        form.transform(() => ({ start_date: start, end_date: end }));
        form.patch('/admin/trip-dates', {
            preserveScroll: true,
            onSuccess: () =>
                setMessage(
                    datesChanged
                        ? 'Tanggal disimpan. Sertifikat dan peringkat kuis direset; kegiatan dan foto pada hari yang terpotong dihapus.'
                        : 'Tanggal perjalanan berhasil disimpan.',
                ),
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
                        Mengubah tanggal mereset sertifikat, hasil kuis, catatan
                        hari aktif, dan checklist packing. Kegiatan serta foto
                        pada hari yang dipangkas dihapus permanen; konten pada
                        hari yang tersisa tetap ada dan fotonya masih dapat
                        dihitung ke sertifikat baru. Sertifikat terbit kembali
                        setelah kegiatan "Berangkat pulang" memiliki waktu pada
                        hari terakhir.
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

function QuizSettings({
    questions,
    importMessage,
    dailyQuestionCount,
    minimumActiveQuestions,
    activeQuestionCount,
    participantQuestions,
}: {
    questions: QuizQuestion[];
    participantQuestions: ParticipantQuizQuestion[];
    importMessage: string | null;
    dailyQuestionCount: number;
    minimumActiveQuestions: number;
    activeQuestionCount: number;
}) {
    const [open, setOpen] = useState(false);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [editingType, setEditingType] = useState<QuizQuestion['type'] | null>(
        null,
    );
    const [message, setMessage] = useState('');
    const form = useForm({
        question: '',
        answer: '',
        type: 'essay' as 'essay' | 'multiple_choice',
        difficulty: 'easy' as 'easy' | 'medium' | 'hard',
        options: { A: '', B: '', C: '' },
        is_active: true,
    });
    const importForm = useForm<{ file: File | null }>({ file: null });
    const [importMessageText, setImportMessageText] = useState(
        importMessage ?? '',
    );
    const editingQuestion = questions.find(
        (question) => question.id === editingId,
    );

    function resetForm() {
        setEditingId(null);
        setEditingType(null);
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

    function importQuestions(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setImportMessageText('');
        importForm.post('/admin/kuis/pertanyaan/import', {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                importForm.reset();
                setImportMessageText('Import pertanyaan berhasil.');
            },
            onError: (errors: Record<string, string>) =>
                setImportMessageText(
                    Object.values(errors)[0] ?? 'Import pertanyaan gagal.',
                ),
            onNetworkError: () => {
                setImportMessageText('Koneksi terputus. File belum diimpor.');
                return false;
            },
        });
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

    function removeQuestion(question: Pick<QuizQuestion, 'id' | 'question'>) {
        if (!window.confirm(`Hapus pertanyaan "${question.question}"?`)) {
            return;
        }
        setMessage('');
        router.delete(`/admin/kuis/pertanyaan/${question.id}`, {
            preserveScroll: true,
            onSuccess: () => {
                if (editingId === question.id) resetForm();
                setMessage('Pertanyaan berhasil dihapus.');
            },
            onError: (errors: Record<string, string>) =>
                setMessage(
                    Object.values(errors)[0] ?? 'Pertanyaan gagal dihapus.',
                ),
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
            <p className="peek-message">
                {activeQuestionCount} / {minimumActiveQuestions} pertanyaan
                aktif. Setiap peserta mendapat {dailyQuestionCount} soal acak
                per hari; diperlukan minimal {minimumActiveQuestions} soal
                aktif.
            </p>
            <div className="participant-quiz-submissions">
                <strong>
                    Pertanyaan dari peserta ({participantQuestions.length})
                </strong>
                {participantQuestions.length === 0 ? (
                    <p className="peek-message">
                        Belum ada pertanyaan dari peserta.
                    </p>
                ) : (
                    <ul className="peek-question-list">
                        {participantQuestions.map((question) => (
                            <li key={question.id} className="peek-question-row">
                                <span>
                                    {question.question}
                                    <br />
                                    <small>
                                        Diajukan oleh{' '}
                                        {question.submitterName ??
                                            'akun peserta yang sudah tidak tersedia'}
                                    </small>
                                </span>
                                <div>
                                    <button
                                        type="button"
                                        className="peek-secondary"
                                        onClick={() => removeQuestion(question)}
                                    >
                                        Hapus
                                    </button>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
            {questions.length === 0 ? (
                <p className="peek-message">
                    Belum ada pertanyaan kuis. Tambahkan pertanyaan atau impor
                    file Excel untuk memulai.
                </p>
            ) : (
                <>
                    <p className="peek-message">
                        {questions.length} pertanyaan tersimpan.
                    </p>
                    <ul className="peek-question-list">
                        {questions.map((question) => (
                            <li key={question.id} className="peek-question-row">
                                <span>
                                    {question.question}
                                    <small>
                                        {question.type === 'multiple_choice'
                                            ? 'Pilihan ganda'
                                            : 'Esai'}{' '}
                                        ·{' '}
                                        {question.difficulty === 'easy'
                                            ? 'Gampang · 50 poin'
                                            : question.difficulty === 'medium'
                                              ? 'Sedang · 100 poin'
                                              : 'Sulit · 150 poin'}{' '}
                                        ·{' '}
                                        {question.is_active
                                            ? 'Aktif'
                                            : 'Nonaktif'}
                                        {question.correctAnswer
                                            ? ` · Jawaban: ${
                                                  question.type ===
                                                  'multiple_choice'
                                                      ? `${question.correctAnswer}${
                                                            question.options?.[
                                                                question.correctAnswer as
                                                                    | 'A'
                                                                    | 'B'
                                                                    | 'C'
                                                            ]
                                                                ? ` — ${
                                                                      question
                                                                          .options[
                                                                          question.correctAnswer as
                                                                              | 'A'
                                                                              | 'B'
                                                                              | 'C'
                                                                      ]
                                                                  }`
                                                                : ''
                                                        }`
                                                      : question.correctAnswer
                                              }`
                                            : ''}
                                    </small>
                                </span>
                                <div>
                                    <button
                                        type="button"
                                        className="peek-secondary"
                                        onClick={() => {
                                            setOpen(true);
                                            setEditingId(question.id);
                                            setEditingType(question.type);
                                            form.setData({
                                                question: question.question,
                                                answer: '',
                                                type: question.type,
                                                difficulty: question.difficulty,
                                                options: question.options ?? {
                                                    A: '',
                                                    B: '',
                                                    C: '',
                                                },
                                                is_active: question.is_active,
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
                                        onClick={() => toggleActive(question)}
                                    >
                                        {question.is_active
                                            ? 'Nonaktifkan'
                                            : 'Aktifkan'}
                                    </button>
                                    <button
                                        type="button"
                                        className="peek-secondary"
                                        onClick={() => removeQuestion(question)}
                                    >
                                        Hapus
                                    </button>
                                </div>
                            </li>
                        ))}
                    </ul>
                </>
            )}
            <div id="quiz-settings-panel">
                {open && (
                    <>
                        <p className="peek-message">
                            {dailyQuestionCount} soal acak dipilih khusus untuk
                            setiap peserta setiap hari. Dua soal baru muncul
                            pukul 07.00, 09.00, 11.00, 13.00, 15.00, 17.00, dan
                            19.00. Soal belum dijawab tetap menumpuk sebagai
                            jatah aktif, lalu hangus pada pukul 07.00 hari
                            berikutnya. Poin: Gampang 50, Sedang 100, Sulit 150.
                            Kuis berhenti setelah perjalanan selesai. yang sudah
                            dipakai tidak bisa dihapus agar riwayat dan skor
                            tetap aman; nonaktifkan soal tersebut.
                        </p>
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
                            <label htmlFor="quiz-type">Jenis pertanyaan</label>
                            <select
                                id="quiz-type"
                                value={form.data.type}
                                onChange={(event) =>
                                    form.setData(
                                        'type',
                                        event.target.value as
                                            | 'essay'
                                            | 'multiple_choice',
                                    )
                                }
                            >
                                <option value="essay">Esai</option>
                                <option value="multiple_choice">
                                    Pilihan ganda (A, B, C)
                                </option>
                            </select>
                            <label htmlFor="quiz-difficulty">
                                Tingkat kesulitan
                            </label>
                            <select
                                id="quiz-difficulty"
                                value={form.data.difficulty}
                                onChange={(event) =>
                                    form.setData(
                                        'difficulty',
                                        event.target.value as
                                            | 'easy'
                                            | 'medium'
                                            | 'hard',
                                    )
                                }
                            >
                                <option value="easy">Gampang — 50 poin</option>
                                <option value="medium">
                                    Sedang — 100 poin
                                </option>
                                <option value="hard">Sulit — 150 poin</option>
                            </select>
                            {form.data.type === 'multiple_choice' &&
                                (['A', 'B', 'C'] as const).map((key) => (
                                    <div key={key}>
                                        <label htmlFor={`quiz-option-${key}`}>
                                            Pilihan {key}
                                        </label>
                                        <input
                                            id={`quiz-option-${key}`}
                                            value={form.data.options[key]}
                                            onChange={(event) =>
                                                form.setData('options', {
                                                    ...form.data.options,
                                                    [key]: event.target.value,
                                                })
                                            }
                                            maxLength={200}
                                            required
                                        />
                                    </div>
                                ))}
                            <label htmlFor="quiz-answer">Jawaban benar</label>
                            {form.data.type === 'multiple_choice' ? (
                                <select
                                    id="quiz-answer"
                                    value={form.data.answer}
                                    onChange={(event) =>
                                        form.setData(
                                            'answer',
                                            event.target.value,
                                        )
                                    }
                                    required
                                >
                                    <option value="">
                                        Pilih jawaban benar
                                    </option>
                                    {(['A', 'B', 'C'] as const).map((key) => (
                                        <option key={key} value={key}>
                                            {key} —{' '}
                                            {form.data.options[key] ||
                                                '(kosong)'}
                                        </option>
                                    ))}
                                </select>
                            ) : (
                                <input
                                    id="quiz-answer"
                                    type="text"
                                    value={form.data.answer}
                                    onChange={(event) =>
                                        form.setData(
                                            'answer',
                                            event.target.value,
                                        )
                                    }
                                    maxLength={200}
                                    required={
                                        editingId === null ||
                                        form.data.type !== editingType ||
                                        editingQuestion?.hasCorrectAnswer ===
                                            false
                                    }
                                    autoComplete="new-password"
                                />
                            )}
                            {form.errors.answer && (
                                <p role="alert">{form.errors.answer}</p>
                            )}
                            <small>
                                {editingId !== null &&
                                editingQuestion?.hasCorrectAnswer === false
                                    ? 'Soal lama belum memiliki jawaban yang bisa ditampilkan ketika salah. Masukkan ulang jawaban benar.'
                                    : 'Jawaban benar disimpan terenkripsi dan hanya ditampilkan setelah peserta menjawab salah.'}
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
                        <form className="peek-form" onSubmit={importQuestions}>
                            <strong>Import dari Excel</strong>
                            <a
                                className="peek-secondary"
                                href="/admin/kuis/pertanyaan/template"
                                download
                            >
                                Unduh template Excel
                            </a>
                            <p className="peek-message">
                                Baris pertama wajib berisi Pertanyaan dan
                                Jawaban. Untuk pilihan ganda tambahkan Jenis, A,
                                B, dan C; isi Jenis dengan Esai atau Pilihan
                                Ganda, dan Jawaban dengan teks jawaban esai atau
                                huruf A/B/C. Opsional: kolom Tingkat Kesulitan
                                berisi Gampang, Sedang, atau Sulit.
                            </p>
                            <label htmlFor="quiz-import-file">
                                File Excel (.xlsx, .xls, atau .csv)
                            </label>
                            <input
                                id="quiz-import-file"
                                type="file"
                                accept=".xlsx,.xls,.csv"
                                onChange={(event) =>
                                    importForm.setData(
                                        'file',
                                        event.target.files?.[0] ?? null,
                                    )
                                }
                                required
                            />
                            {importForm.errors.file && (
                                <p role="alert">{importForm.errors.file}</p>
                            )}
                            <button
                                className="peek-primary"
                                disabled={importForm.processing}
                            >
                                {importForm.processing
                                    ? 'Mengimpor…'
                                    : 'Import pertanyaan'}
                            </button>
                        </form>
                    </>
                )}
            </div>
            {(message || importMessageText) && (
                <p className="peek-message" role="status">
                    {message || importMessageText}
                </p>
            )}
        </section>
    );
}

function MusicSettings({
    tracks,
    initialMessage,
}: {
    tracks: MusicTrack[];
    initialMessage: string | null;
}) {
    const form = useForm<{
        title: string;
        artist: string;
        file: File | null;
    }>({
        title: '',
        artist: '',
        file: null,
    });
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [message, setMessage] = useState(initialMessage ?? '');

    function upload(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setMessage('');
        form.post('/admin/trip-music/tracks', {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                form.reset();
                if (fileInputRef.current) fileInputRef.current.value = '';
                setMessage('Lagu berhasil diunggah.');
                window.dispatchEvent(new Event('trip-music-playlist-updated'));
            },
            onError: (errors: Record<string, string>) =>
                setMessage(Object.values(errors)[0] ?? 'Lagu gagal diunggah.'),
            onNetworkError: () => {
                setMessage('Koneksi terputus. Lagu belum diunggah.');
                return false;
            },
        });
    }

    function remove(track: MusicTrack) {
        if (!window.confirm(`Hapus lagu "${track.title}" dari playlist?`)) {
            return;
        }
        setMessage('');
        router.delete(`/admin/trip-music/tracks/${track.id}`, {
            preserveScroll: true,
            onSuccess: () => {
                setMessage('Lagu berhasil dihapus.');
                window.dispatchEvent(new Event('trip-music-playlist-updated'));
            },
            onError: () => setMessage('Lagu gagal dihapus.'),
            onNetworkError: () => {
                setMessage('Koneksi terputus. Lagu belum dihapus.');
                return false;
            },
        });
    }

    return (
        <section className="trip-card peek-settings">
            <div className="trip-section-heading">
                <div>
                    <p className="trip-overline">PEMUTAR MUSIK</p>
                    <h2>Playlist perjalanan</h2>
                </div>
            </div>
            <p className="peek-message">
                Lagu di playlist tersedia untuk peserta yang disetujui. Format
                MP3, M4A, OGG, atau WAV, maksimal 20 MB per lagu.
            </p>
            {tracks.length > 0 ? (
                <ul className="peek-question-list">
                    {tracks.map((track) => (
                        <li key={track.id} className="peek-question-row">
                            <span>
                                {track.title}
                                {track.artist && <small>{track.artist}</small>}
                            </span>
                            <button
                                type="button"
                                className="peek-secondary"
                                onClick={() => remove(track)}
                            >
                                Hapus
                            </button>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="peek-message">
                    Belum ada lagu yang diunggah. Player memakai musik bawaan
                    sampai lagu ditambahkan.
                </p>
            )}
            <form className="peek-form" onSubmit={upload}>
                <strong>Unggah lagu</strong>
                <label htmlFor="trip-music-title">Judul lagu (opsional)</label>
                <input
                    id="trip-music-title"
                    value={form.data.title}
                    onChange={(event) =>
                        form.setData('title', event.target.value)
                    }
                    maxLength={255}
                />
                <label htmlFor="trip-music-artist">Penyanyi (opsional)</label>
                <input
                    id="trip-music-artist"
                    value={form.data.artist}
                    onChange={(event) =>
                        form.setData('artist', event.target.value)
                    }
                    maxLength={255}
                />
                <label htmlFor="trip-music-file">File lagu</label>
                <input
                    ref={fileInputRef}
                    id="trip-music-file"
                    type="file"
                    accept=".mp3,.m4a,.ogg,.wav,audio/mpeg,audio/mp4,audio/ogg,audio/wav"
                    onChange={(event) =>
                        form.setData('file', event.target.files?.[0] ?? null)
                    }
                    required
                />
                {form.errors.title && <p role="alert">{form.errors.title}</p>}
                {form.errors.artist && <p role="alert">{form.errors.artist}</p>}
                {form.errors.file && <p role="alert">{form.errors.file}</p>}
                <button className="peek-primary" disabled={form.processing}>
                    {form.processing ? 'Mengunggah…' : 'Unggah lagu'}
                </button>
            </form>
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
    participantQuizQuestions,
    quizDailyQuestionCount,
    quizMinimumActiveQuestions,
    quizActiveQuestionCount,
    quizImportMessage,
    musicTracks,
    musicMessage,
    quizLeaderboard,
    quizReport,
    peekCelebration,
}: {
    trip: Trip | null;
    peekQuestions: PeekQuestion[];
    quizQuestions: QuizQuestion[];
    participantQuizQuestions: ParticipantQuizQuestion[];
    quizDailyQuestionCount: number;
    quizMinimumActiveQuestions: number;
    quizActiveQuestionCount: number;
    quizImportMessage: string | null;
    musicTracks: MusicTrack[];
    musicMessage: string | null;
    quizLeaderboard: LeaderboardEntry[];
    quizReport: QuizReport | null;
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
                            {auth.user?.rank && (
                                <UserRankBadge rank={auth.user.rank} />
                            )}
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
                                <div className="trip-hero-actions">
                                    <a
                                        className="trip-hero-link"
                                        href="#agenda"
                                    >
                                        Lihat agenda <ArrowDown size={16} />
                                    </a>
                                    <RankInfoDialog />
                                </div>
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
                                <div className="award-actions">
                                    <Link
                                        href="/penghargaan"
                                        className="peek-secondary"
                                    >
                                        Lihat
                                    </Link>
                                    {auth.user?.role === 'admin' && (
                                        <Link
                                            href="/admin/sertifikat/contoh"
                                            className="peek-secondary"
                                        >
                                            Preview sertifikat
                                        </Link>
                                    )}
                                </div>
                            </div>
                        </section>
                        {auth.user?.role === 'admin' && (
                            <>
                                <TripNameSettings trip={trip} />
                                <TripDateSettings trip={trip} />
                                <PeekSettings questions={peekQuestions} />
                                <QuizSettings
                                    questions={quizQuestions}
                                    participantQuestions={
                                        participantQuizQuestions
                                    }
                                    importMessage={quizImportMessage}
                                    dailyQuestionCount={quizDailyQuestionCount}
                                    minimumActiveQuestions={
                                        quizMinimumActiveQuestions
                                    }
                                    activeQuestionCount={
                                        quizActiveQuestionCount
                                    }
                                />
                                <MusicSettings
                                    tracks={musicTracks}
                                    initialMessage={musicMessage}
                                />
                            </>
                        )}

                        <div className="trip-grid">
                            <div className="trip-grid-main">
                                <QuizLeaderboard
                                    initialLeaderboard={quizLeaderboard}
                                    report={quizReport}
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
