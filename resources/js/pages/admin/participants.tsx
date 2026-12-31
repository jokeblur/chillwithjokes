import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    ArrowUpRight,
    FileQuestion,
    KeyRound,
    LogOut,
    Search,
    TentTree,
    Trash2,
    UserCheck,
    UserX,
    UsersRound,
} from 'lucide-react';
import { useState } from 'react';
import {
    TripLogo,
    TripNavigation,
    tripBrand,
} from '@/components/trip-navigation';
import { UserRankBadge } from '@/components/user-rank-badge';
import { dashboard, logout } from '@/routes';
import { edit as profile } from '@/routes/profile';
import '../../../css/trip-dashboard.css';
import '../../../css/participants.css';

type Participant = {
    id: number;
    name: string;
    email: string;
    isApproved: boolean;
    isActive: boolean;
    canSubmitQuizQuestions: boolean;
    createdAt: string | null;
};

type Props = {
    participants: {
        data: Participant[];
        current_page: number;
        last_page: number;
        from: number | null;
        to: number | null;
        total: number;
        prev_page_url: string | null;
        next_page_url: string | null;
    };
    filters: { search: string };
    participantStatus: { type: 'success' | 'error'; message: string } | null;
};

export default function Participants({
    participants,
    filters,
    participantStatus,
}: Props) {
    const { auth } = usePage().props;
    const firstName = auth.user?.name.trim().split(/\s+/)[0] ?? 'Tamu';
    const [processingId, setProcessingId] = useState<number | null>(null);

    function sendPasswordReset(participant: Participant) {
        setProcessingId(participant.id);
        router.post(
            `/admin/peserta/${participant.id}/reset-password`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setProcessingId(null),
            },
        );
    }

    function toggleActive(participant: Participant) {
        setProcessingId(participant.id);
        router.patch(
            `/admin/peserta/${participant.id}/status`,
            { is_active: !participant.isActive },
            {
                preserveScroll: true,
                onFinish: () => setProcessingId(null),
            },
        );
    }

    function toggleQuizQuestionAccess(participant: Participant) {
        setProcessingId(participant.id);
        router.patch(
            `/admin/peserta/${participant.id}/akses-pertanyaan-kuis`,
            { can_submit_quiz_questions: !participant.canSubmitQuizQuestions },
            {
                preserveScroll: true,
                onFinish: () => setProcessingId(null),
            },
        );
    }

    function deleteParticipant(participant: Participant) {
        if (
            !window.confirm(
                `Hapus akun ${participant.name}? Konten dan riwayat trip tetap dipertahankan.`,
            )
        ) {
            return;
        }

        setProcessingId(participant.id);
        router.delete(`/admin/peserta/${participant.id}`, {
            preserveScroll: true,
            onFinish: () => setProcessingId(null),
        });
    }

    return (
        <div className="trip-dashboard participants-page">
            <Head title="Kelola peserta" />
            <aside className="trip-sidebar">
                <Link href={dashboard()} aria-label="Beranda trip">
                    <TripLogo />
                </Link>
                <p className="trip-sidebar-label">MENU UTAMA</p>
                <TripNavigation hasTrip current="participants" />
                <div className="trip-sidebar-bottom">
                    <div className="trip-sidebar-note">
                        <TentTree size={20} />
                        <span>
                            Jalan bersama,
                            <br />
                            <strong>cerita selamanya.</strong>
                        </span>
                    </div>
                    <Link
                        href={logout()}
                        as="button"
                        className="trip-logout"
                        onClick={() => router.flushAll()}
                    >
                        <LogOut size={18} /> Keluar
                    </Link>
                </div>
            </aside>
            <main className="trip-main">
                <header className="trip-topbar">
                    <div className="trip-mobile-logo">
                        <Link href={dashboard()} aria-label="Beranda trip">
                            <TripLogo />
                        </Link>
                    </div>
                    <div className="trip-topbar-greeting">
                        <span>SELAMAT DATANG DI {tripBrand}</span>
                        <strong>
                            Halo, {firstName} <span aria-hidden="true">✦</span>
                        </strong>
                    </div>
                    <Link
                        href={profile()}
                        className="trip-profile"
                        aria-label="Buka pengaturan profil"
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
                <div className="trip-content participants-content">
                    <section className="participants-intro">
                        <span className="participants-intro-icon">
                            <UsersRound size={23} />
                        </span>
                        <div className="participants-intro-copy">
                            <p className="trip-overline">ADMINISTRASI TRIP</p>
                            <h1>Kelola peserta</h1>
                            <p>
                                Atur akses akun, kirim tautan reset password,
                                atau hapus akun tanpa menghilangkan riwayat
                                trip.
                            </p>
                        </div>
                        <span className="participants-total">
                            <UsersRound size={16} />
                            {participants.total} peserta
                        </span>
                    </section>

                    <section
                        className="trip-card participants-panel"
                        aria-label="Daftar peserta"
                    >
                        {participantStatus && (
                            <p
                                className={`participants-notice ${
                                    participantStatus.type === 'success'
                                        ? 'is-success'
                                        : 'is-error'
                                }`}
                                role="status"
                            >
                                {participantStatus.message}
                            </p>
                        )}

                        <form
                            action="/admin/peserta"
                            method="get"
                            className="participants-toolbar"
                        >
                            <label
                                className="sr-only"
                                htmlFor="participant-search"
                            >
                                Cari nama atau email peserta
                            </label>
                            <input
                                id="participant-search"
                                type="search"
                                name="search"
                                defaultValue={filters.search}
                                placeholder="Cari nama atau email peserta"
                                aria-label="Cari nama atau email peserta"
                            />
                            <button
                                type="submit"
                                className="participants-search-button"
                            >
                                <Search size={17} />
                                Cari
                            </button>
                        </form>

                        <p className="participants-result-count">
                            Menampilkan {participants.from ?? 0}–
                            {participants.to ?? 0} dari {participants.total}{' '}
                            peserta.
                        </p>

                        <div className="participants-list">
                            {participants.data.length === 0 ? (
                                <div className="participants-empty">
                                    <UsersRound size={25} />
                                    <p>
                                        Tidak ada peserta yang cocok dengan
                                        pencarian.
                                    </p>
                                </div>
                            ) : (
                                participants.data.map((participant) => (
                                    <article
                                        key={participant.id}
                                        className="participant-card"
                                    >
                                        <span className="participant-avatar">
                                            {participant.name
                                                .charAt(0)
                                                .toUpperCase()}
                                        </span>
                                        <div className="participant-details">
                                            <div className="participant-heading">
                                                <h2>{participant.name}</h2>
                                                <span
                                                    className={`participant-badge ${
                                                        participant.isActive
                                                            ? 'is-active'
                                                            : 'is-inactive'
                                                    }`}
                                                >
                                                    {participant.isActive
                                                        ? 'Akun aktif'
                                                        : 'Dinonaktifkan'}
                                                </span>
                                                <span
                                                    className={`participant-badge ${
                                                        participant.isApproved
                                                            ? 'is-approved'
                                                            : 'is-pending'
                                                    }`}
                                                >
                                                    {participant.isApproved
                                                        ? 'Disetujui'
                                                        : 'Menunggu persetujuan'}
                                                </span>
                                            </div>
                                            <p className="participant-email">
                                                {participant.email}
                                            </p>
                                            <p className="participant-joined">
                                                Terdaftar{' '}
                                                {participant.createdAt ?? '—'}
                                            </p>
                                        </div>
                                        <div className="participant-actions">
                                            <button
                                                type="button"
                                                className="participant-action-button is-reset"
                                                disabled={
                                                    processingId ===
                                                    participant.id
                                                }
                                                onClick={() =>
                                                    sendPasswordReset(
                                                        participant,
                                                    )
                                                }
                                            >
                                                <KeyRound />
                                                Kirim link reset
                                            </button>
                                            <button
                                                type="button"
                                                className="participant-action-button is-toggle"
                                                disabled={
                                                    processingId ===
                                                    participant.id
                                                }
                                                onClick={() =>
                                                    toggleActive(participant)
                                                }
                                            >
                                                {participant.isActive ? (
                                                    <UserX />
                                                ) : (
                                                    <UserCheck />
                                                )}
                                                {participant.isActive
                                                    ? 'Nonaktifkan'
                                                    : 'Aktifkan'}
                                            </button>
                                            <button
                                                type="button"
                                                className="participant-action-button is-quiz-access"
                                                disabled={
                                                    processingId ===
                                                    participant.id
                                                }
                                                onClick={() =>
                                                    toggleQuizQuestionAccess(
                                                        participant,
                                                    )
                                                }
                                            >
                                                <FileQuestion />
                                                {participant.canSubmitQuizQuestions
                                                    ? 'Cabut akses kuis'
                                                    : 'Izinkan pertanyaan kuis'}
                                            </button>
                                            <button
                                                type="button"
                                                className="participant-action-button is-delete"
                                                disabled={
                                                    processingId ===
                                                    participant.id
                                                }
                                                onClick={() =>
                                                    deleteParticipant(
                                                        participant,
                                                    )
                                                }
                                            >
                                                <Trash2 />
                                                Hapus
                                            </button>
                                        </div>
                                    </article>
                                ))
                            )}
                        </div>

                        {participants.last_page > 1 && (
                            <nav
                                className="participants-pagination"
                                aria-label="Navigasi halaman peserta"
                            >
                                {participants.prev_page_url ? (
                                    <Link
                                        href={participants.prev_page_url}
                                        preserveScroll
                                        className="participants-page-link"
                                    >
                                        Sebelumnya
                                    </Link>
                                ) : (
                                    <span className="participants-page-placeholder" />
                                )}
                                <span className="participants-page-label">
                                    Halaman {participants.current_page} dari{' '}
                                    {participants.last_page}
                                </span>
                                {participants.next_page_url ? (
                                    <Link
                                        href={participants.next_page_url}
                                        preserveScroll
                                        className="participants-page-link"
                                    >
                                        Berikutnya
                                    </Link>
                                ) : (
                                    <span className="participants-page-placeholder" />
                                )}
                            </nav>
                        )}
                    </section>
                </div>
            </main>
            <TripNavigation mobile hasTrip current="participants" />
        </div>
    );
}
