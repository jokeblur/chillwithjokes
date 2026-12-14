import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    Check,
    LogOut,
    Luggage,
    Pencil,
    Plus,
    TentTree,
    Trash2,
    X,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
    TripLogo,
    TripNavigation,
    tripBrand,
} from '@/components/trip-navigation';
import { UserRankBadge } from '@/components/user-rank-badge';
import { useTripLive } from '@/hooks/use-trip-live';
import { dashboard, login, logout } from '@/routes';
import { edit as profile } from '@/routes/profile';
import '../../css/trip-dashboard.css';
import '../../css/rundown.css';
import '../../css/packing.css';

type Item = {
    id: number;
    name: string;
    checked: boolean;
    changedBy: string | null;
    changedAt: string | null;
};
type Category = { id: number; name: string; items: Item[] };
type Trip = {
    id: number;
    name: string;
    canCheck: boolean;
    categories: Category[];
};

function ItemForm({
    categories,
    item,
    categoryId,
    onClose,
}: {
    categories: Category[];
    item: Item | null;
    categoryId: number;
    onClose: () => void;
}) {
    const [error, setError] = useState('');
    const form = useForm({
        name: item?.name ?? '',
        packing_category_id: String(categoryId),
    });
    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setError('');
        const options = {
            preserveScroll: true,
            onSuccess: onClose,
            onNetworkError: () => {
                setError('Koneksi terputus. Barang belum dapat disimpan.');
                return false;
            },
        };
        if (item) form.put(`/admin/packing/${item.id}`, options);
        else form.post('/admin/packing', options);
    }

    return (
        <section className="trip-card packing-form-card">
            <div className="trip-section-heading">
                <div>
                    <p className="trip-overline">KELOLA PACKING</p>
                    <h2>{item ? 'Edit barang' : 'Tambah barang'}</h2>
                </div>
                <button
                    type="button"
                    className="packing-icon-button"
                    onClick={onClose}
                    aria-label="Tutup form"
                >
                    <X size={18} />
                </button>
            </div>
            <form className="packing-form" onSubmit={submit}>
                <label htmlFor="packing-name">Nama barang</label>
                <input
                    id="packing-name"
                    value={form.data.name}
                    onChange={(event) =>
                        form.setData('name', event.target.value)
                    }
                    maxLength={255}
                    required
                />
                {form.errors.name && <p role="alert">{form.errors.name}</p>}
                <label htmlFor="packing-category">Kategori</label>
                <select
                    id="packing-category"
                    value={form.data.packing_category_id}
                    onChange={(event) =>
                        form.setData('packing_category_id', event.target.value)
                    }
                    required
                >
                    {categories.map((category) => (
                        <option value={category.id} key={category.id}>
                            {category.name}
                        </option>
                    ))}
                </select>
                {form.errors.packing_category_id && (
                    <p role="alert">{form.errors.packing_category_id}</p>
                )}
                {error && <p role="alert">{error}</p>}
                <div className="packing-form-buttons">
                    <button
                        type="submit"
                        className="rundown-primary"
                        disabled={form.processing}
                    >
                        Simpan barang
                    </button>
                    <button
                        type="button"
                        className="rundown-secondary"
                        onClick={onClose}
                    >
                        Batal
                    </button>
                </div>
            </form>
        </section>
    );
}

export default function Packing({ trip }: { trip: Trip }) {
    const { auth } = usePage().props;
    const liveStatus = useTripLive(trip.id, !auth.user, 'packing.changed');
    const [editing, setEditing] = useState<{
        item: Item;
        categoryId: number;
    } | null>(null);
    const [showForm, setShowForm] = useState(false);
    const [pendingId, setPendingId] = useState<number | null>(null);
    const [message, setMessage] = useState('');
    const allItems = trip.categories.flatMap((category) => category.items);
    const completed = allItems.filter((item) => item.checked).length;
    const progress = allItems.length
        ? Math.round((completed / allItems.length) * 100)
        : 0;
    const isAdmin = auth.user?.role === 'admin';

    async function setChecked(item: Item, checked: boolean) {
        setPendingId(item.id);
        setMessage('');
        try {
            const token = document.querySelector<HTMLMetaElement>(
                'meta[name="csrf-token"]',
            )?.content;
            if (!token)
                throw new Error(
                    'Token keamanan tidak tersedia. Muat ulang halaman.',
                );
            const response = await fetch(`/packing/${item.id}/checklist`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-CSRF-TOKEN': token,
                },
                body: JSON.stringify({ is_checked: checked }),
            });
            if (!response.ok) {
                if (response.status === 401 || response.status === 419)
                    throw new Error('Sesi berakhir. Silakan masuk kembali.');
                const data: {
                    message?: string;
                    errors?: { is_checked?: string[] };
                } = await response.json();
                throw new Error(
                    data.errors?.is_checked?.[0] ??
                        data.message ??
                        'Checklist gagal disimpan.',
                );
            }
            router.reload({
                only: ['trip'],
                onNetworkError: () => {
                    setMessage(
                        'Checklist tersimpan, tetapi pembaruan gagal. Muat ulang halaman.',
                    );
                    return false;
                },
                onFinish: () => setPendingId(null),
            });
        } catch (error) {
            setPendingId(null);
            setMessage(
                error instanceof Error
                    ? error.message
                    : 'Checklist gagal disimpan. Coba lagi.',
            );
        }
    }

    function remove(item: Item) {
        if (!window.confirm(`Hapus barang "${item.name}" dari daftar bersama?`))
            return;
        setMessage('');
        router.delete(`/admin/packing/${item.id}`, {
            preserveScroll: true,
            onSuccess: () => setMessage('Barang berhasil dihapus.'),
            onError: () => setMessage('Barang gagal dihapus. Coba lagi.'),
            onNetworkError: () => {
                setMessage('Koneksi terputus. Barang belum dapat dihapus.');
                return false;
            },
        });
    }

    return (
        <div className="trip-dashboard">
            <Head title="Packing list" />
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
                        <span>{tripBrand} 2027</span>
                        <strong>
                            Persiapan perjalanan{' '}
                            <span aria-hidden="true">✦</span>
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
                            {auth.user?.name.charAt(0).toUpperCase() ?? 'T'}
                        </span>
                        <span className="trip-profile-details">
                            <strong>{auth.user?.name ?? 'Tamu'}</strong>
                            <small>
                                {isAdmin
                                    ? 'Admin'
                                    : auth.user
                                      ? 'Peserta'
                                      : 'Masuk'}
                            </small>
                            {auth.user?.rank && (
                                <UserRankBadge rank={auth.user.rank} />
                            )}
                        </span>
                    </Link>
                </header>
                <div className="trip-content rundown-content">
                    <p className="trip-live-status" role="status">
                        {liveStatus}
                    </p>
                    <section className="rundown-intro">
                        <div>
                            <p className="trip-overline">
                                SIAP UNTUK BERANGKAT
                            </p>
                            <h1>
                                Packing bersama<span>.</span>
                            </h1>
                            <p>
                                Satu daftar untuk semua. Centang barang yang
                                sudah disiapkan.
                            </p>
                        </div>
                        {isAdmin && trip.categories.length > 0 && (
                            <button
                                className="rundown-primary"
                                type="button"
                                onClick={() => {
                                    setEditing(null);
                                    setShowForm(true);
                                }}
                            >
                                <Plus size={17} /> Tambah barang
                            </button>
                        )}
                    </section>
                    {auth.user && (
                        <section className="trip-card packing-summary">
                            <h2>Packing pribadi untuk penghargaan</h2>
                            <p className="trip-empty">
                                Siapkan daftar milikmu sendiri tanpa mengubah
                                checklist bersama.
                            </p>
                            <Link
                                href="/packing-pribadi"
                                className="trip-rundown-link"
                            >
                                Buka packing pribadi
                            </Link>
                        </section>
                    )}
                    {!trip.canCheck && (
                        <p className="rundown-readonly">
                            Anda dapat melihat daftar ini. Masuk sebagai peserta
                            atau admin untuk mencentang barang.
                        </p>
                    )}
                    <section className="trip-card packing-summary">
                        <div className="trip-section-heading">
                            <div>
                                <p className="trip-overline">PERSIAPAN KITA</p>
                                <h2>Progres packing</h2>
                            </div>
                            <span className="trip-round-icon">
                                <Luggage size={19} />
                            </span>
                        </div>
                        <div className="trip-progress-label">
                            <span>
                                {completed} dari {allItems.length} barang siap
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
                    {showForm && trip.categories.length > 0 && (
                        <ItemForm
                            key={editing?.item.id ?? 'new'}
                            categories={trip.categories}
                            item={editing?.item ?? null}
                            categoryId={
                                editing?.categoryId ?? trip.categories[0].id
                            }
                            onClose={() => setShowForm(false)}
                        />
                    )}
                    {message && (
                        <p className="rundown-message" role="alert">
                            {message}
                        </p>
                    )}
                    {trip.categories.length === 0 ? (
                        <section className="trip-card">
                            <p className="trip-empty">
                                Kategori packing belum tersedia. Hubungi admin.
                            </p>
                        </section>
                    ) : (
                        <div className="packing-categories">
                            {trip.categories.map((category) => {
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
                                            <div className="packing-items">
                                                {category.items.map((item) => (
                                                    <article
                                                        className={`packing-item ${item.checked ? 'is-completed' : ''}`}
                                                        key={item.id}
                                                    >
                                                        <label
                                                            className={`rundown-check ${trip.canCheck ? '' : 'is-readonly'}`}
                                                        >
                                                            <input
                                                                type="checkbox"
                                                                checked={
                                                                    item.checked
                                                                }
                                                                disabled={
                                                                    !trip.canCheck ||
                                                                    pendingId !==
                                                                        null
                                                                }
                                                                onChange={(
                                                                    event,
                                                                ) =>
                                                                    void setChecked(
                                                                        item,
                                                                        event
                                                                            .target
                                                                            .checked,
                                                                    )
                                                                }
                                                                aria-label={`Tandai ${item.name} siap`}
                                                            />
                                                            <span>
                                                                <Check
                                                                    size={16}
                                                                />
                                                            </span>
                                                        </label>
                                                        <div className="packing-item-body">
                                                            <h3>{item.name}</h3>
                                                            {item.changedAt && (
                                                                <p>
                                                                    {item.checked
                                                                        ? 'Ditandai siap'
                                                                        : 'Dibatalkan'}{' '}
                                                                    oleh{' '}
                                                                    {item.changedBy ??
                                                                        'akun yang dihapus'}{' '}
                                                                    ·{' '}
                                                                    {new Intl.DateTimeFormat(
                                                                        'id-ID',
                                                                        {
                                                                            dateStyle:
                                                                                'medium',
                                                                            timeStyle:
                                                                                'short',
                                                                            timeZone:
                                                                                'Asia/Jakarta',
                                                                        },
                                                                    ).format(
                                                                        new Date(
                                                                            item.changedAt,
                                                                        ),
                                                                    )}{' '}
                                                                    WIB
                                                                </p>
                                                            )}
                                                        </div>
                                                        {isAdmin && (
                                                            <div className="packing-item-actions">
                                                                <button
                                                                    className="packing-icon-button"
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setEditing(
                                                                            {
                                                                                item,
                                                                                categoryId:
                                                                                    category.id,
                                                                            },
                                                                        );
                                                                        setShowForm(
                                                                            true,
                                                                        );
                                                                    }}
                                                                    aria-label={`Edit ${item.name}`}
                                                                >
                                                                    <Pencil
                                                                        size={
                                                                            16
                                                                        }
                                                                    />
                                                                </button>
                                                                <button
                                                                    className="packing-icon-button"
                                                                    type="button"
                                                                    onClick={() =>
                                                                        remove(
                                                                            item,
                                                                        )
                                                                    }
                                                                    aria-label={`Hapus ${item.name}`}
                                                                >
                                                                    <Trash2
                                                                        size={
                                                                            16
                                                                        }
                                                                    />
                                                                </button>
                                                            </div>
                                                        )}
                                                    </article>
                                                ))}
                                            </div>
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
