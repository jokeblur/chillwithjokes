import { Head, Link, router, usePage } from '@inertiajs/react';
import { Check, LogOut, Luggage, TentTree } from 'lucide-react';
import { useState } from 'react';
import {
    TripLogo,
    TripNavigation,
    tripBrand,
} from '@/components/trip-navigation';
import { UserRankBadge } from '@/components/user-rank-badge';
import { dashboard, logout } from '@/routes';
import { edit as profile } from '@/routes/profile';
import '../../css/trip-dashboard.css';
import '../../css/rundown.css';
import '../../css/packing.css';

type Category = {
    id: number;
    name: string;
    items: { id: number; name: string; checked: boolean }[];
};

export default function PersonalPacking({
    categories,
}: {
    categories: Category[];
}) {
    const [busy, setBusy] = useState<number | null>(null);
    const [error, setError] = useState('');
    const { auth } = usePage().props;
    const items = categories.flatMap((category) => category.items);
    const completed = items.filter((item) => item.checked).length;
    const progress = items.length
        ? Math.round((completed / items.length) * 100)
        : 0;
    async function toggle(id: number, checked: boolean) {
        setBusy(id);
        setError('');
        try {
            const token = document.querySelector<HTMLMetaElement>(
                'meta[name="csrf-token"]',
            )?.content;
            if (!token)
                throw new Error(
                    'Token keamanan tidak tersedia. Muat ulang halaman.',
                );
            const response = await fetch(`/packing-pribadi/${id}`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-CSRF-TOKEN': token,
                },
                body: JSON.stringify({ is_checked: checked }),
            });
            if (!response.ok)
                throw new Error(
                    `Packing belum tersimpan (${response.status}). Silakan coba lagi.`,
                );
            router.reload({
                only: ['categories'],
                onNetworkError: () => {
                    setError(
                        'Tersimpan, tetapi pembaruan gagal. Muat ulang halaman.',
                    );
                    return false;
                },
                onFinish: () => setBusy(null),
            });
        } catch (problem) {
            setBusy(null);
            setError(
                problem instanceof Error
                    ? problem.message
                    : 'Packing belum tersimpan.',
            );
        }
    }
    return (
        <div className="trip-dashboard">
            <Head title="Packing pribadi" />
            <aside className="trip-sidebar">
                <Link href={dashboard()} aria-label="Beranda trip">
                    <TripLogo />
                </Link>
                <p className="trip-sidebar-label">MENU UTAMA</p>
                <TripNavigation hasTrip current="packing" />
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
                        <TripLogo />
                    </div>
                    <div className="trip-topbar-greeting">
                        <span>{tripBrand} 2027</span>
                        <strong>
                            Persiapan perjalanan{' '}
                            <span aria-hidden="true">✦</span>
                        </strong>
                    </div>
                    <Link
                        href={profile()}
                        className="trip-profile"
                        aria-label="Buka pengaturan profil"
                    >
                        <span className="trip-profile-avatar">
                            {auth.user?.name.charAt(0).toUpperCase()}
                        </span>
                        <span className="trip-profile-details">
                            <strong>{auth.user?.name}</strong>
                            <small>
                                {auth.user?.role === 'admin'
                                    ? 'Admin'
                                    : 'Peserta'}
                            </small>
                            {auth.user?.rank && (
                                <UserRankBadge rank={auth.user.rank} />
                            )}
                        </span>
                    </Link>
                </header>
                <div className="trip-content rundown-content">
                    <section className="rundown-intro">
                        <div>
                            <p className="trip-overline">
                                SIAP UNTUK BERANGKAT
                            </p>
                            <h1>
                                Packing saya<span>.</span>
                            </h1>
                            <p>
                                Daftar pribadi untuk persiapan perjalanan dan
                                penilaian penghargaan.
                            </p>
                        </div>
                        {auth.user?.role === 'admin' && (
                            <Link href="/packing" className="rundown-secondary">
                                Packing bersama
                            </Link>
                        )}
                    </section>
                    <section className="trip-card packing-summary">
                        <div className="trip-section-heading">
                            <div>
                                <p className="trip-overline">
                                    PERSIAPAN PRIBADI
                                </p>
                                <h2>Progres packing</h2>
                            </div>
                            <span className="trip-round-icon">
                                <Luggage size={19} />
                            </span>
                        </div>
                        <div className="trip-progress-label">
                            <span>
                                {completed} dari {items.length} barang siap
                            </span>
                            <strong>{progress}%</strong>
                        </div>
                        <div
                            className="trip-progress-track"
                            role="progressbar"
                            aria-label="Progres packing"
                            aria-valuenow={progress}
                            aria-valuemin={0}
                            aria-valuemax={100}
                        >
                            <span style={{ width: `${progress}%` }} />
                        </div>
                    </section>
                    {error && (
                        <p role="alert" className="rundown-message">
                            {error}
                        </p>
                    )}
                    {categories.length === 0 ? (
                        <section className="trip-card">
                            <p className="trip-empty">
                                Kategori packing belum tersedia. Hubungi admin.
                            </p>
                        </section>
                    ) : (
                        <div className="packing-categories">
                            {categories.map((category) => {
                                const done = category.items.filter(
                                    (item) => item.checked,
                                ).length;
                                const percentage = category.items.length
                                    ? Math.round(
                                          (done / category.items.length) * 100,
                                      )
                                    : 0;
                                return (
                                    <section
                                        className="trip-card packing-category"
                                        key={category.id}
                                    >
                                        <div className="packing-category-heading">
                                            <div>
                                                <p className="trip-overline">
                                                    PACKING LIST
                                                </p>
                                                <h2>{category.name}</h2>
                                            </div>
                                            <span>
                                                {done}/{category.items.length}{' '}
                                                siap
                                            </span>
                                        </div>
                                        <div
                                            className="trip-progress-track packing-category-progress"
                                            role="progressbar"
                                            aria-label={`Progres ${category.name}`}
                                            aria-valuenow={percentage}
                                            aria-valuemin={0}
                                            aria-valuemax={100}
                                        >
                                            <span
                                                style={{
                                                    width: `${percentage}%`,
                                                }}
                                            />
                                        </div>
                                        {category.items.length === 0 ? (
                                            <p className="trip-empty">
                                                Belum ada barang dalam kategori
                                                ini.
                                            </p>
                                        ) : (
                                            category.items.map((item) => (
                                                <label
                                                    className={`packing-item personal-packing-row ${item.checked ? 'is-completed' : ''}`}
                                                    key={item.id}
                                                >
                                                    <span className="rundown-check">
                                                        <input
                                                            type="checkbox"
                                                            checked={
                                                                item.checked
                                                            }
                                                            disabled={
                                                                busy !== null
                                                            }
                                                            onChange={(event) =>
                                                                void toggle(
                                                                    item.id,
                                                                    event.target
                                                                        .checked,
                                                                )
                                                            }
                                                        />
                                                        <span>
                                                            <Check size={16} />
                                                        </span>
                                                    </span>
                                                    <span className="packing-item-body personal-packing-name">
                                                        {item.name}
                                                    </span>
                                                </label>
                                            ))
                                        )}
                                    </section>
                                );
                            })}
                        </div>
                    )}
                    <footer className="trip-footer">
                        SIAP BERANGKAT BERSAMA <span>✦</span> {tripBrand} 2027
                    </footer>
                </div>
            </main>
            <TripNavigation mobile hasTrip current="packing" />
        </div>
    );
}
