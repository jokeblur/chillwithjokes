import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    Activity,
    ArrowUpRight,
    Clock3,
    Gamepad2,
    LogOut,
    RefreshCw,
    TentTree,
    UsersRound,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
    TripLogo,
    TripNavigation,
    tripBrand,
} from '@/components/trip-navigation';
import { dashboard, logout } from '@/routes';
import { edit as profile } from '@/routes/profile';
import '../../../css/trip-dashboard.css';
import '../../../css/activity-report.css';

type ParticipantUsage = {
    id: number;
    name: string;
    totalActiveSeconds: number;
};

type ActivityReportData = {
    onlineCount: number;
    playingCount: number;
    onlineWindowSeconds: number;
    longestUsers: ParticipantUsage[];
    updatedAt: string;
};

type Props = {
    report: ActivityReportData;
};

function isActivityReport(value: unknown): value is ActivityReportData {
    return (
        typeof value === 'object' &&
        value !== null &&
        'onlineCount' in value &&
        typeof value.onlineCount === 'number' &&
        'playingCount' in value &&
        typeof value.playingCount === 'number' &&
        'onlineWindowSeconds' in value &&
        typeof value.onlineWindowSeconds === 'number' &&
        'updatedAt' in value &&
        typeof value.updatedAt === 'string' &&
        'longestUsers' in value &&
        Array.isArray(value.longestUsers) &&
        value.longestUsers.every(
            (user) =>
                typeof user === 'object' &&
                user !== null &&
                'id' in user &&
                typeof user.id === 'number' &&
                'name' in user &&
                typeof user.name === 'string' &&
                'totalActiveSeconds' in user &&
                typeof user.totalActiveSeconds === 'number',
        )
    );
}

function formatDuration(totalSeconds: number): string {
    const days = Math.floor(totalSeconds / 86_400);
    const hours = Math.floor((totalSeconds % 86_400) / 3_600);
    const minutes = Math.floor((totalSeconds % 3_600) / 60);
    if (days > 0) return `${days} hari ${hours} jam`;
    if (hours > 0) return `${hours} jam ${minutes} menit`;
    if (minutes > 0) return `${minutes} menit`;
    return `${totalSeconds} detik`;
}

export default function ActivityReport({ report: initialReport }: Props) {
    const { auth } = usePage().props;
    const [report, setReport] = useState(initialReport);
    const [error, setError] = useState('');
    const firstName = auth.user?.name.trim().split(/\s+/)[0] ?? 'Admin';

    useEffect(() => {
        let request: AbortController | null = null;

        async function refreshReport() {
            if (document.visibilityState !== 'visible') return;
            request?.abort();
            const controller = new AbortController();
            request = controller;
            try {
                const response = await fetch('/admin/laporan-aktivitas/data', {
                    headers: { Accept: 'application/json' },
                    cache: 'no-store',
                    signal: controller.signal,
                });
                if (!response.ok)
                    throw new Error(
                        `Laporan gagal diperbarui (HTTP ${response.status}).`,
                    );
                const result: unknown = await response.json();
                if (!isActivityReport(result))
                    throw new Error('Data laporan aktivitas tidak valid.');
                setReport(result);
                setError('');
            } catch (refreshError) {
                if (controller.signal.aborted) return;
                setError(
                    refreshError instanceof Error
                        ? refreshError.message
                        : 'Laporan aktivitas gagal diperbarui.',
                );
                console.error(
                    'Laporan aktivitas gagal diperbarui:',
                    refreshError,
                );
            }
        }

        const interval = window.setInterval(() => {
            void refreshReport();
        }, 15_000);
        const onVisibilityChange = () => {
            if (document.visibilityState === 'visible') void refreshReport();
        };
        document.addEventListener('visibilitychange', onVisibilityChange);
        void refreshReport();

        return () => {
            window.clearInterval(interval);
            request?.abort();
            document.removeEventListener(
                'visibilitychange',
                onVisibilityChange,
            );
        };
    }, []);

    const updatedAt = new Intl.DateTimeFormat('id-ID', {
        timeZone: 'Asia/Jakarta',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
    }).format(new Date(report.updatedAt));

    return (
        <div className="trip-dashboard activity-report-page">
            <Head title="Laporan aktivitas peserta" />
            <aside className="trip-sidebar">
                <Link href={dashboard()} aria-label="Beranda trip">
                    <TripLogo />
                </Link>
                <p className="trip-sidebar-label">MENU UTAMA</p>
                <TripNavigation hasTrip current="activity" />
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
                            <strong>{auth.user?.name ?? 'Admin'}</strong>
                            <small>Admin</small>
                        </span>
                        <ArrowUpRight size={16} />
                    </Link>
                </header>
                <div className="trip-content activity-report-content">
                    <section className="activity-report-intro">
                        <span className="activity-report-icon">
                            <Activity size={23} />
                        </span>
                        <div>
                            <p className="trip-overline">ANALISIS PESERTA</p>
                            <h1>Laporan aktivitas</h1>
                            <p>
                                Pantau peserta yang sedang online, bermain
                                Kapalo Batu, dan durasi penggunaan aplikasi.
                            </p>
                        </div>
                    </section>

                    {error && (
                        <p className="activity-report-error" role="status">
                            {error}
                        </p>
                    )}

                    <section
                        className="activity-report-metrics"
                        aria-label="Aktivitas peserta saat ini"
                    >
                        <article className="activity-report-card">
                            <span className="activity-report-card-icon">
                                <UsersRound size={20} />
                            </span>
                            <div>
                                <p>Peserta online</p>
                                <strong>{report.onlineCount}</strong>
                                <small>
                                    Aktif dalam {report.onlineWindowSeconds}{' '}
                                    detik terakhir
                                </small>
                            </div>
                        </article>
                        <article className="activity-report-card">
                            <span className="activity-report-card-icon is-game">
                                <Gamepad2 size={20} />
                            </span>
                            <div>
                                <p>Sedang bermain</p>
                                <strong>{report.playingCount}</strong>
                                <small>Kapalo Batu sedang berjalan</small>
                            </div>
                        </article>
                    </section>

                    <section
                        className="trip-card activity-report-ranking"
                        aria-label="Peserta dengan durasi penggunaan terlama"
                    >
                        <div className="activity-report-ranking-header">
                            <div>
                                <p className="trip-overline">SEPANJANG WAKTU</p>
                                <h2>Pemain paling lama menggunakan aplikasi</h2>
                            </div>
                            <span className="activity-report-updated">
                                <RefreshCw size={14} /> Diperbarui {updatedAt}
                            </span>
                        </div>
                        <p className="activity-report-note">
                            Durasi dihitung saat aplikasi terbuka dan tab
                            terlihat. Pencatatan dimulai setelah laporan
                            aktivitas diaktifkan; riwayat sebelumnya belum
                            tersedia.
                        </p>
                        {report.longestUsers.length > 0 ? (
                            <ol className="activity-report-list">
                                {report.longestUsers.map((user, index) => (
                                    <li key={user.id}>
                                        <span className="activity-report-rank">
                                            {index + 1}
                                        </span>
                                        <span className="activity-report-name">
                                            {user.name}
                                        </span>
                                        <span className="activity-report-time">
                                            <Clock3 size={15} />
                                            {formatDuration(
                                                user.totalActiveSeconds,
                                            )}
                                        </span>
                                    </li>
                                ))}
                            </ol>
                        ) : (
                            <p className="activity-report-empty">
                                Belum ada durasi penggunaan yang tercatat.
                            </p>
                        )}
                    </section>
                </div>
            </main>
            <TripNavigation mobile hasTrip current="activity" />
        </div>
    );
}
