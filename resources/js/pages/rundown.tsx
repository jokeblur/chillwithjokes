import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    Check,
    LogOut,
    MapPin,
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

type Activity = {
    id: number;
    name: string;
    startTime: string | null;
    endTime: string | null;
    location: string | null;
    description: string | null;
    notes: string | null;
    status: 'belum' | 'berlangsung' | 'selesai';
    sortOrder: number;
    picAssignmentId: number | null;
    picName: string | null;
    changedBy: string | null;
    changedAt: string | null;
    changeSource: string | null;
};
type Day = {
    id: number;
    number: number;
    date: string;
    location: string | null;
    outfitTheme: string | null;
    activities: Activity[];
};
type Trip = {
    id: number;
    name: string;
    busDriverView: boolean;
    canCheck: boolean;
    checklistUsers: {
        id: number;
        name: string;
        email: string;
        role: 'admin' | 'peserta';
        can_check_activities: boolean;
        is_approved: boolean;
    }[];
    days: Day[];
    pics: { id: number; name: string; responsibility: string }[];
};

function dateLabel(date: string, options: Intl.DateTimeFormatOptions): string {
    return new Intl.DateTimeFormat('id-ID', {
        ...options,
        timeZone: 'UTC',
    }).format(new Date(`${date}T00:00:00Z`));
}

function ActivityForm({
    trip,
    day,
    activity,
    onClose,
}: {
    trip: Trip;
    day: Day;
    activity: Activity | null;
    onClose: () => void;
}) {
    const form = useForm({
        trip_day_id: String(day.id),
        name: activity?.name ?? '',
        start_time: activity?.startTime ?? '',
        end_time: activity?.endTime ?? '',
        location: activity?.location ?? '',
        description: activity?.description ?? '',
        pic_assignment_id: activity?.picAssignmentId
            ? String(activity.picAssignmentId)
            : '',
        status: activity?.status ?? 'belum',
        notes: activity?.notes ?? '',
        sort_order: String(
            activity?.sortOrder ??
                Math.max(0, ...day.activities.map((item) => item.sortOrder)) +
                    1,
        ),
    });

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const options = { preserveScroll: true, onSuccess: onClose };
        if (activity) form.put(`/admin/rundown/${activity.id}`, options);
        else form.post('/admin/rundown', options);
    }

    return (
        <section
            className="trip-card rundown-form-card"
            aria-labelledby="activity-form-title"
        >
            <div className="trip-section-heading">
                <div>
                    <p className="trip-overline">KELOLA RUNDOWN</p>
                    <h2 id="activity-form-title">
                        {activity ? 'Edit kegiatan' : 'Tambah kegiatan'}
                    </h2>
                </div>
                <button
                    type="button"
                    className="rundown-icon-button"
                    onClick={onClose}
                    aria-label="Tutup formulir"
                >
                    <X size={19} />
                </button>
            </div>
            <form onSubmit={submit} className="rundown-form">
                {Object.keys(form.errors).length > 0 && (
                    <div className="rundown-error" role="alert">
                        {Object.values(form.errors).map((error) => (
                            <p key={error}>{error}</p>
                        ))}
                    </div>
                )}
                <label className="rundown-wide">
                    Nama kegiatan{' '}
                    <input
                        required
                        maxLength={255}
                        value={form.data.name}
                        onChange={(e) => form.setData('name', e.target.value)}
                    />
                </label>
                <label>
                    Hari dan tanggal{' '}
                    <select
                        value={form.data.trip_day_id}
                        onChange={(e) =>
                            form.setData('trip_day_id', e.target.value)
                        }
                    >
                        {trip.days.map((item) => (
                            <option value={item.id} key={item.id}>
                                Hari {item.number} ·{' '}
                                {dateLabel(item.date, {
                                    day: 'numeric',
                                    month: 'long',
                                })}
                            </option>
                        ))}
                    </select>
                </label>
                <label>
                    Urutan{' '}
                    <input
                        type="number"
                        min="1"
                        max="65535"
                        required
                        value={form.data.sort_order}
                        onChange={(e) =>
                            form.setData('sort_order', e.target.value)
                        }
                    />
                </label>
                <label>
                    Jam mulai{' '}
                    <input
                        type="time"
                        value={form.data.start_time}
                        onChange={(e) =>
                            form.setData('start_time', e.target.value)
                        }
                    />
                </label>
                <label>
                    Jam selesai{' '}
                    <input
                        type="time"
                        value={form.data.end_time}
                        onChange={(e) =>
                            form.setData('end_time', e.target.value)
                        }
                    />
                </label>
                <label className="rundown-wide">
                    Lokasi{' '}
                    <input
                        maxLength={255}
                        value={form.data.location}
                        onChange={(e) =>
                            form.setData('location', e.target.value)
                        }
                    />
                </label>
                <label>
                    PIC{' '}
                    <select
                        value={form.data.pic_assignment_id}
                        onChange={(e) =>
                            form.setData('pic_assignment_id', e.target.value)
                        }
                    >
                        <option value="">Belum ditentukan</option>
                        {trip.pics.map((pic) => (
                            <option key={pic.id} value={pic.id}>
                                {pic.name} · {pic.responsibility}
                            </option>
                        ))}
                    </select>
                </label>
                <label>
                    Status{' '}
                    <select
                        value={form.data.status}
                        onChange={(e) => {
                            const value = e.target.value;
                            if (
                                value === 'belum' ||
                                value === 'berlangsung' ||
                                value === 'selesai'
                            )
                                form.setData('status', value);
                        }}
                    >
                        <option value="belum">Belum</option>
                        <option value="berlangsung">Sedang berlangsung</option>
                        <option value="selesai">Selesai</option>
                    </select>
                </label>
                <label className="rundown-wide">
                    Deskripsi{' '}
                    <textarea
                        maxLength={5000}
                        rows={2}
                        value={form.data.description}
                        onChange={(e) =>
                            form.setData('description', e.target.value)
                        }
                    />
                </label>
                <label className="rundown-wide">
                    Catatan{' '}
                    <textarea
                        maxLength={5000}
                        rows={2}
                        value={form.data.notes}
                        onChange={(e) => form.setData('notes', e.target.value)}
                    />
                </label>
                <p className="rundown-form-hint rundown-wide">
                    Jam dalam WIB. Jika jam selesai terlewat, kegiatan otomatis
                    menjadi selesai. Kosongkan jika belum ditentukan.
                </p>
                <div className="rundown-form-actions rundown-wide">
                    <button
                        type="button"
                        className="rundown-secondary"
                        onClick={onClose}
                    >
                        Batal
                    </button>
                    <button
                        type="submit"
                        className="rundown-primary"
                        disabled={form.processing}
                    >
                        {form.processing ? 'Menyimpan…' : 'Simpan kegiatan'}
                    </button>
                </div>
            </form>
        </section>
    );
}

export default function Rundown({ trip }: { trip: Trip }) {
    const { auth } = usePage().props;
    const liveStatus = useTripLive(trip.id, !auth.user);
    const [dayId, setDayId] = useState(trip.days[0]?.id ?? 0);
    const [editing, setEditing] = useState<Activity | null>(null);
    const [showForm, setShowForm] = useState(false);
    const [pendingId, setPendingId] = useState<number | null>(null);
    const [message, setMessage] = useState('');
    const [showAccess, setShowAccess] = useState(false);
    const [pendingAccessId, setPendingAccessId] = useState<number | null>(null);
    const [accessMessage, setAccessMessage] = useState('');
    const day = trip.days.find((item) => item.id === dayId) ?? trip.days[0];
    const completed =
        day?.activities.filter((item) => item.status === 'selesai').length ?? 0;
    const total = day?.activities.length ?? 0;
    const progress = total ? Math.round((completed / total) * 100) : 0;

    async function setChecked(activity: Activity, checked: boolean) {
        setPendingId(activity.id);
        setMessage('');
        try {
            const token = document.querySelector<HTMLMetaElement>(
                'meta[name="csrf-token"]',
            )?.content;
            if (!token)
                throw new Error(
                    'Token keamanan tidak tersedia. Muat ulang halaman.',
                );
            const response = await fetch(`/rundown/${activity.id}/checklist`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-CSRF-TOKEN': token,
                },
                body: JSON.stringify({ is_checked: checked }),
            });
            if (!response.ok) {
                if (response.status === 403) {
                    throw new Error(
                        'Anda tidak memiliki izin mencentang kegiatan. Hubungi admin.',
                    );
                }
                const error: {
                    message?: string;
                    errors?: { is_checked?: string[] };
                } = await response.json();
                throw new Error(
                    error.errors?.is_checked?.[0] ??
                        error.message ??
                        'Checklist gagal disimpan.',
                );
            }
            router.reload({
                only: ['trip'],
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

    function setAccess(userId: number, allowed: boolean) {
        setPendingAccessId(userId);
        setAccessMessage('');
        router.patch(
            `/admin/checklist-access/${userId}`,
            { can_check_activities: allowed },
            {
                preserveScroll: true,
                onSuccess: () =>
                    setAccessMessage('Hak akses berhasil diperbarui.'),
                onError: (errors) =>
                    setAccessMessage(
                        Object.values(errors)[0] ??
                            'Hak akses gagal diperbarui.',
                    ),
                onNetworkError: () => {
                    setAccessMessage(
                        'Koneksi terputus. Hak akses belum dapat diperbarui.',
                    );
                    return false;
                },
                onFinish: () => setPendingAccessId(null),
            },
        );
    }

    function approveParticipant(userId: number) {
        setPendingAccessId(userId);
        setAccessMessage('');
        router.patch(
            `/admin/participant-approval/${userId}`,
            {},
            {
                preserveScroll: true,
                onSuccess: () => setAccessMessage('Akun peserta disetujui.'),
                onError: (errors) =>
                    setAccessMessage(
                        Object.values(errors)[0] ??
                            'Persetujuan akun gagal disimpan.',
                    ),
                onNetworkError: () => {
                    setAccessMessage(
                        'Koneksi terputus. Persetujuan belum dapat disimpan.',
                    );
                    return false;
                },
                onFinish: () => setPendingAccessId(null),
            },
        );
    }

    function remove(activity: Activity) {
        if (!window.confirm(`Hapus kegiatan "${activity.name}"?`)) return;
        router.delete(`/admin/rundown/${activity.id}`, {
            preserveScroll: true,
            onSuccess: () => setMessage('Kegiatan berhasil dihapus.'),
            onError: () =>
                setMessage('Kegiatan gagal dihapus. Silakan coba lagi.'),
        });
    }

    return (
        <div
            className={`trip-dashboard${trip.busDriverView ? ' bus-driver-view' : ''}`}
        >
            <Head title="Rundown perjalanan" />
            {!trip.busDriverView && <aside className="trip-sidebar">
                <Link href={dashboard()} aria-label="Beranda trip">
                    <TripLogo />
                </Link>
                <p className="trip-sidebar-label">MENU UTAMA</p>
                <TripNavigation hasTrip current="rundown" />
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
            </aside>}
            <main className="trip-main">
                <header className="trip-topbar">
                    {trip.busDriverView && (
                        <Link href="/" className="trip-mobile-logo" aria-label="Beranda perjalanan">
                            <TripLogo />
                        </Link>
                    )}
                    {!trip.busDriverView && (
                    <div className="trip-mobile-logo">
                        <TripLogo />
                    </div>
                    )}
                    <div className="trip-topbar-greeting">
                        <span>{tripBrand} 2027</span>
                        <strong>
                            Rencana perjalanan <span aria-hidden="true">✦</span>
                        </strong>
                    </div>
                    {!trip.busDriverView && <Link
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
                    </Link>}
                </header>
                <div className="trip-content rundown-content">
                    <p className="trip-live-status" role="status">
                        {liveStatus}
                    </p>
                    <section className="rundown-intro">
                        <div>
                            <p className="trip-overline">
                                SATU PERJALANAN, BANYAK CERITA
                            </p>
                            <h1>
                                Rundown perjalanan<span>.</span>
                            </h1>
                        </div>
                        {auth.user?.role === 'admin' && (
                            <div className="rundown-admin-buttons">
                                <button
                                    type="button"
                                    className="rundown-secondary"
                                    aria-expanded={showAccess}
                                    aria-controls="checklist-access"
                                    onClick={() => setShowAccess(!showAccess)}
                                >
                                    Atur akses peserta
                                </button>
                                {day && (
                                    <button
                                        className="rundown-primary"
                                        onClick={() => {
                                            setEditing(null);
                                            setShowForm(true);
                                        }}
                                    >
                                        <Plus size={17} /> Tambah kegiatan
                                    </button>
                                )}
                            </div>
                        )}
                    </section>
                    {auth.user?.role === 'admin' && showAccess && (
                        <section
                            className="trip-card checklist-access"
                            id="checklist-access"
                            aria-labelledby="access-heading"
                        >
                            <div className="trip-section-heading">
                                <div>
                                    <p className="trip-overline">
                                        IZIN PESERTA
                                    </p>
                                    <h2 id="access-heading">
                                        Persetujuan dan akses checklist
                                    </h2>
                                </div>
                            </div>
                            {accessMessage && (
                                <p
                                    className="checklist-access-message"
                                    role="status"
                                >
                                    {accessMessage}
                                </p>
                            )}
                            <div className="checklist-access-list">
                                {trip.checklistUsers.map((user) => (
                                    <div
                                        key={user.id}
                                        className="checklist-access-user"
                                    >
                                        <div>
                                            <strong>{user.name}</strong>
                                            <span>{user.email}</span>
                                        </div>
                                        {user.role === 'admin' ? (
                                            <span className="checklist-access-admin">
                                                Admin · selalu diizinkan
                                            </span>
                                        ) : !user.is_approved ? (
                                            <button
                                                type="button"
                                                className="rundown-secondary"
                                                disabled={
                                                    pendingAccessId !== null
                                                }
                                                onClick={() =>
                                                    approveParticipant(user.id)
                                                }
                                            >
                                                Setujui akun
                                            </button>
                                        ) : (
                                            <label className="checklist-access-toggle">
                                                <input
                                                    type="checkbox"
                                                    checked={
                                                        user.can_check_activities
                                                    }
                                                    disabled={
                                                        pendingAccessId !== null
                                                    }
                                                    onChange={(event) =>
                                                        setAccess(
                                                            user.id,
                                                            event.target
                                                                .checked,
                                                        )
                                                    }
                                                    aria-label={`Izinkan ${user.name} mencentang kegiatan`}
                                                />
                                                <span>
                                                    {user.can_check_activities
                                                        ? 'Diizinkan'
                                                        : 'Belum diizinkan'}
                                                </span>
                                            </label>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </section>
                    )}
                    {!trip.canCheck && (
                        <p className="rundown-readonly">
                            Anda dapat melihat rundown. Hanya admin dan peserta
                            yang diberi izin yang dapat mencentang kegiatan.
                        </p>
                    )}
                    {trip.days.length === 0 ? (
                        <section className="trip-card">
                            <p className="trip-empty">
                                Hari perjalanan belum tersedia.
                            </p>
                        </section>
                    ) : (
                        <>
                            <div
                                className="rundown-days"
                                aria-label="Pilih hari perjalanan"
                            >
                                {trip.days.map((item) => (
                                    <button
                                        key={item.id}
                                        type="button"
                                        className={
                                            day?.id === item.id
                                                ? 'selected'
                                                : ''
                                        }
                                        aria-pressed={day?.id === item.id}
                                        onClick={() => {
                                            setDayId(item.id);
                                            setShowForm(false);
                                        }}
                                    >
                                        <span>HARI {item.number}</span>
                                        <strong>
                                            {dateLabel(item.date, {
                                                day: 'numeric',
                                                month: 'short',
                                            })}
                                        </strong>
                                    </button>
                                ))}
                            </div>
                            {day && (
                                <>
                                    <section className="rundown-day-header">
                                        <div>
                                            <p className="trip-overline">
                                                HARI {day.number}
                                            </p>
                                            <h2>
                                                {dateLabel(day.date, {
                                                    weekday: 'long',
                                                    day: 'numeric',
                                                    month: 'long',
                                                    year: 'numeric',
                                                })}
                                            </h2>
                                            <p>
                                                <MapPin size={14} />{' '}
                                                {day.location ||
                                                    'Lokasi belum ditentukan'}
                                                {day.outfitTheme && (
                                                    <>
                                                        {' '}
                                                        <span>
                                                            ·
                                                        </span> Outfit:{' '}
                                                        {day.outfitTheme}
                                                    </>
                                                )}
                                            </p>
                                        </div>
                                        <div className="rundown-day-progress">
                                            <strong>{progress}%</strong>
                                            <span>
                                                {completed}/{total} selesai
                                            </span>
                                        </div>
                                        <div
                                            className="trip-progress-track rundown-progress"
                                            role="progressbar"
                                            aria-label="Progres hari ini"
                                            aria-valuenow={progress}
                                            aria-valuemin={0}
                                            aria-valuemax={100}
                                        >
                                            <span
                                                style={{
                                                    width: `${progress}%`,
                                                }}
                                            />
                                        </div>
                                    </section>
                                    {showForm && (
                                        <ActivityForm
                                            key={editing?.id ?? `new-${day.id}`}
                                            trip={trip}
                                            day={day}
                                            activity={editing}
                                            onClose={() => setShowForm(false)}
                                        />
                                    )}
                                    {message && (
                                        <p
                                            className="rundown-message"
                                            role="alert"
                                        >
                                            {message}
                                        </p>
                                    )}
                                    <section
                                        className="rundown-list"
                                        aria-label={`Kegiatan hari ${day.number}`}
                                    >
                                        {day.activities.length === 0 ? (
                                            <div className="trip-card">
                                                <p className="trip-empty">
                                                    Belum ada kegiatan untuk
                                                    hari ini.
                                                </p>
                                            </div>
                                        ) : (
                                            day.activities.map((activity) => (
                                                <article
                                                    className={`rundown-activity ${activity.status === 'selesai' ? 'is-completed' : ''}`}
                                                    key={activity.id}
                                                >
                                                    <label
                                                        className={`rundown-check ${trip.canCheck ? '' : 'is-readonly'}`}
                                                    >
                                                        <input
                                                            type="checkbox"
                                                            checked={
                                                                activity.status ===
                                                                'selesai'
                                                            }
                                                            disabled={
                                                                !trip.canCheck ||
                                                                pendingId !==
                                                                    null
                                                            }
                                                            onChange={(e) =>
                                                                void setChecked(
                                                                    activity,
                                                                    e.target
                                                                        .checked,
                                                                )
                                                            }
                                                            aria-label={`Tandai ${activity.name} selesai`}
                                                        />
                                                        <span>
                                                            <Check size={16} />
                                                        </span>
                                                    </label>
                                                    <div className="rundown-activity-body">
                                                        <div className="rundown-activity-top">
                                                            <span className="rundown-time">
                                                                {activity.startTime ??
                                                                    '--:--'}
                                                                {activity.endTime &&
                                                                    ` – ${activity.endTime}`}{' '}
                                                                WIB
                                                            </span>
                                                            <span
                                                                className={`rundown-status ${activity.status}`}
                                                            >
                                                                {activity.status ===
                                                                'selesai'
                                                                    ? 'Selesai'
                                                                    : activity.status ===
                                                                        'berlangsung'
                                                                      ? 'Sedang berlangsung'
                                                                      : 'Belum'}
                                                            </span>
                                                        </div>
                                                        <h3>{activity.name}</h3>
                                                        <p className="rundown-meta">
                                                            {activity.location ||
                                                                'Lokasi belum ditentukan'}
                                                            {activity.picName &&
                                                                ` · PIC: ${activity.picName}`}
                                                        </p>
                                                        {activity.description && (
                                                            <p className="rundown-description">
                                                                {
                                                                    activity.description
                                                                }
                                                            </p>
                                                        )}
                                                        {activity.notes && (
                                                            <p className="rundown-notes">
                                                                Catatan:{' '}
                                                                {activity.notes}
                                                            </p>
                                                        )}
                                                        {activity.changedAt && (
                                                            <p className="rundown-audit">
                                                                {activity.changeSource ===
                                                                'system'
                                                                    ? 'Otomatis oleh sistem'
                                                                    : activity.changedBy
                                                                      ? `Diubah oleh ${activity.changedBy}`
                                                                      : 'Pengubah tidak tersedia'}{' '}
                                                                ·{' '}
                                                                {new Intl.DateTimeFormat(
                                                                    'id-ID',
                                                                    {
                                                                        timeZone:
                                                                            'Asia/Jakarta',
                                                                        dateStyle:
                                                                            'medium',
                                                                        timeStyle:
                                                                            'short',
                                                                    },
                                                                ).format(
                                                                    new Date(
                                                                        activity.changedAt,
                                                                    ),
                                                                )}{' '}
                                                                WIB
                                                            </p>
                                                        )}
                                                    </div>
                                                    {auth.user?.role ===
                                                        'admin' && (
                                                        <div className="rundown-actions">
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setEditing(
                                                                        activity,
                                                                    );
                                                                    setShowForm(
                                                                        true,
                                                                    );
                                                                }}
                                                                aria-label={`Edit ${activity.name}`}
                                                            >
                                                                <Pencil
                                                                    size={16}
                                                                />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    remove(
                                                                        activity,
                                                                    )
                                                                }
                                                                aria-label={`Hapus ${activity.name}`}
                                                            >
                                                                <Trash2
                                                                    size={16}
                                                                />
                                                            </button>
                                                        </div>
                                                    )}
                                                </article>
                                            ))
                                        )}
                                    </section>
                                    <p className="rundown-footer-note">
                                        Kegiatan dengan jam selesai yang
                                        terlewat ditandai otomatis. Tanpa jam
                                        selesai, tandai secara manual.
                                    </p>
                                </>
                            )}
                        </>
                    )}
                </div>
            </main>
            {!trip.busDriverView && (
                <TripNavigation mobile hasTrip current="rundown" />
            )}
        </div>
    );
}
