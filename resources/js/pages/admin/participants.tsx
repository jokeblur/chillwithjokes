import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    KeyRound,
    LogOut,
    TentTree,
    Trash2,
    UserCheck,
    UserX,
} from 'lucide-react';
import { useState } from 'react';
import {
    TripLogo,
    TripNavigation,
    tripBrand,
} from '@/components/trip-navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { dashboard, logout } from '@/routes';
import { edit as profile } from '@/routes/profile';
import '../../../css/trip-dashboard.css';

type Participant = {
    id: number;
    name: string;
    email: string;
    isApproved: boolean;
    isActive: boolean;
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
        <div className="trip-dashboard">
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
                            Kelola akun peserta,
                            <br />
                            <strong>jaga perjalanan bersama.</strong>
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
                        <span>{tripBrand} 2027</span>
                        <strong>Kelola peserta</strong>
                    </div>
                    <Link
                        href={profile()}
                        className="trip-profile"
                        aria-label="Buka pengaturan profil"
                    >
                        <span className="trip-profile-avatar">
                            {auth.user?.name?.charAt(0).toUpperCase()}
                        </span>
                    </Link>
                </header>
                <div className="trip-content space-y-5">
                    <section className="trip-card space-y-4">
                        <div>
                            <p className="trip-overline">ADMINISTRASI TRIP</p>
                            <h1 className="text-2xl font-bold">
                                Kelola akun peserta
                            </h1>
                            <p className="mt-2 text-sm text-muted-foreground">
                                Atur akses akun, kirim tautan reset password,
                                atau hapus akun tanpa menghilangkan riwayat
                                trip.
                            </p>
                        </div>

                        {participantStatus && (
                            <p
                                className={`rounded-lg px-4 py-3 text-sm ${
                                    participantStatus.type === 'success'
                                        ? 'bg-emerald-50 text-emerald-800'
                                        : 'bg-red-50 text-red-800'
                                }`}
                                role="status"
                            >
                                {participantStatus.message}
                            </p>
                        )}

                        <form
                            action="/admin/peserta"
                            method="get"
                            className="flex flex-col gap-2 sm:flex-row"
                        >
                            <Input
                                type="search"
                                name="search"
                                defaultValue={filters.search}
                                placeholder="Cari nama atau email peserta"
                                aria-label="Cari nama atau email peserta"
                            />
                            <Button type="submit" variant="outline">
                                Cari
                            </Button>
                        </form>

                        <p className="text-sm text-muted-foreground">
                            Menampilkan {participants.from ?? 0}–
                            {participants.to ?? 0} dari {participants.total}{' '}
                            peserta.
                        </p>

                        <div className="grid gap-3">
                            {participants.data.length === 0 ? (
                                <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                                    Tidak ada peserta yang cocok dengan
                                    pencarian.
                                </p>
                            ) : (
                                participants.data.map((participant) => (
                                    <article
                                        key={participant.id}
                                        className="flex flex-col gap-4 rounded-xl border border-border p-4 md:flex-row md:items-center md:justify-between"
                                    >
                                        <div className="min-w-0 space-y-2">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <h2 className="font-semibold">
                                                    {participant.name}
                                                </h2>
                                                <span
                                                    className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                                                        participant.isActive
                                                            ? 'bg-emerald-100 text-emerald-800'
                                                            : 'bg-slate-100 text-slate-700'
                                                    }`}
                                                >
                                                    {participant.isActive
                                                        ? 'Akun aktif'
                                                        : 'Dinonaktifkan'}
                                                </span>
                                                <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">
                                                    {participant.isApproved
                                                        ? 'Disetujui'
                                                        : 'Menunggu persetujuan'}
                                                </span>
                                            </div>
                                            <p className="text-sm break-all text-muted-foreground">
                                                {participant.email}
                                            </p>
                                            <p className="text-xs text-muted-foreground">
                                                Terdaftar{' '}
                                                {participant.createdAt ?? '—'}
                                            </p>
                                        </div>
                                        <div className="flex flex-wrap gap-2">
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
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
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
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
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="destructive"
                                                size="sm"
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
                                            </Button>
                                        </div>
                                    </article>
                                ))
                            )}
                        </div>

                        {participants.last_page > 1 && (
                            <div className="flex items-center justify-between gap-4 pt-2">
                                {participants.prev_page_url ? (
                                    <Link
                                        href={participants.prev_page_url}
                                        preserveScroll
                                        className="text-sm font-semibold text-primary"
                                    >
                                        Sebelumnya
                                    </Link>
                                ) : (
                                    <span />
                                )}
                                <span className="text-sm text-muted-foreground">
                                    Halaman {participants.current_page} dari{' '}
                                    {participants.last_page}
                                </span>
                                {participants.next_page_url ? (
                                    <Link
                                        href={participants.next_page_url}
                                        preserveScroll
                                        className="text-sm font-semibold text-primary"
                                    >
                                        Berikutnya
                                    </Link>
                                ) : (
                                    <span />
                                )}
                            </div>
                        )}
                    </section>
                </div>
            </main>
            <TripNavigation mobile hasTrip current="participants" />
        </div>
    );
}
