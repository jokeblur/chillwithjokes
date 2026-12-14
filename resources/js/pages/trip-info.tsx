import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    ChevronLeft,
    ChevronRight,
    LogOut,
    Pencil,
    Plus,
    TentTree,
    Trash2,
    Trophy,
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
import '../../css/trip-info.css';

type Person = { id: number; name: string };
type Result = {
    id: number;
    participant_id: number;
    name: string;
    rank: number;
    prize: string | null;
    notes: string | null;
};
type Item = {
    id: number;
    name: string;
    phone?: string | null;
    vehicle?: string | null;
    notes?: string | null;
    photo_url?: string | null;
    participant_id?: number | null;
    user_id?: number | null;
    linked_account?: { name: string; email: string } | null;
    responsibility?: string;
    description?: string | null;
    address?: string | null;
    check_in?: string | null;
    check_out?: string | null;
    booking_info?: string | null;
    price?: string | null;
    scheduled_date?: string | null;
    scheduled_time?: string | null;
    participants?: Person[];
    results?: Result[];
    quantity?: string | null;
    unit?: string | null;
    responsible?: string | null;
    status?: string;
};
type Kind =
    | 'participants'
    | 'pics'
    | 'accommodations'
    | 'competitions'
    | 'supplies';
type Trip = {
    id: number;
    responsibilities: string[];
    accounts: { id: number; name: string; email: string }[];
} & Record<Kind, Item[]>;
type Field = {
    key: string;
    label: string;
    type?:
        | 'text'
        | 'textarea'
        | 'date'
        | 'time'
        | 'number'
        | 'select'
        | 'people'
        | 'file'
        | 'checkbox';
    required?: boolean;
    options?: { value: string; label: string }[];
};
type Edit = {
    kind: Kind | 'results';
    item?: Item | Result;
    competition?: Item;
};
type FormValues = Record<string, string | string[] | File | null | boolean>;

const labels: Record<Kind, string> = {
    participants: 'Peserta',
    pics: 'Penanggung jawab',
    accommodations: 'Penginapan',
    competitions: 'Perlombaan',
    supplies: 'Bakar-bakaran',
};
const text = (key: string, label: string, required = false): Field => ({
    key,
    label,
    required,
});
const notes: Field = { key: 'notes', label: 'Catatan', type: 'textarea' };

function fields(edit: Edit, trip: Trip): Field[] {
    const people = trip.participants.map((person) => ({
        value: String(person.id),
        label: person.name,
    }));
    switch (edit.kind) {
        case 'participants':
            return [
                text('name', 'Nama', true),
                {
                    key: 'user_id',
                    label: 'Akun aplikasi (opsional)',
                    type: 'select',
                    options: trip.accounts.map((account) => ({
                        value: String(account.id),
                        label: `${account.name} (${account.email})`,
                    })),
                },
                {
                    key: 'photo',
                    label: 'Foto sertifikat (JPG, PNG, WebP; maks. 5 MB)',
                    type: 'file',
                },
                ...(edit.item && 'photo_url' in edit.item && edit.item.photo_url
                    ? [
                          {
                              key: 'remove_photo',
                              label: 'Hapus foto sertifikat yang tersimpan',
                              type: 'checkbox' as const,
                          },
                      ]
                    : []),
                text('phone', 'Nomor HP'),
                text('vehicle', 'Kendaraan'),
                notes,
            ];
        case 'pics':
            return [
                {
                    key: 'participant_id',
                    label: 'Peserta',
                    type: 'select',
                    required: true,
                    options: people,
                },
                {
                    key: 'responsibility',
                    label: 'Bagian / tanggung jawab',
                    type: 'select',
                    required: true,
                    options: trip.responsibilities.map((value) => ({
                        value,
                        label: value,
                    })),
                },
                {
                    key: 'description',
                    label: 'Deskripsi tugas',
                    type: 'textarea',
                },
            ];
        case 'accommodations':
            return [
                text('name', 'Nama penginapan', true),
                {
                    key: 'photo',
                    label: 'Foto penginapan (JPG, PNG, WebP; maks. 5 MB)',
                    type: 'file',
                },
                text('address', 'Alamat'),
                text('phone', 'Nomor telepon'),
                { key: 'check_in', label: 'Tanggal check-in', type: 'date' },
                { key: 'check_out', label: 'Tanggal check-out', type: 'date' },
                {
                    key: 'booking_info',
                    label: 'Informasi booking',
                    type: 'textarea',
                },
                { key: 'price', label: 'Harga (Rp)', type: 'number' },
                notes,
            ];
        case 'competitions':
            return [
                text('name', 'Nama perlombaan', true),
                { key: 'description', label: 'Deskripsi', type: 'textarea' },
                { key: 'scheduled_date', label: 'Tanggal', type: 'date' },
                { key: 'scheduled_time', label: 'Jam (WIB)', type: 'time' },
                {
                    key: 'participants',
                    label: 'Peserta lomba',
                    type: 'people',
                    options: people,
                },
                notes,
            ];
        case 'supplies':
            return [
                text('name', 'Nama kebutuhan', true),
                { key: 'quantity', label: 'Jumlah', type: 'number' },
                text('unit', 'Satuan'),
                {
                    key: 'participant_id',
                    label: 'Penanggung jawab',
                    type: 'select',
                    options: people,
                },
                {
                    key: 'status',
                    label: 'Status pembelian',
                    type: 'select',
                    required: true,
                    options: [
                        { value: 'belum', label: 'Belum dibeli' },
                        { value: 'dibeli', label: 'Sudah dibeli' },
                    ],
                },
                notes,
            ];
        case 'results':
            return [
                {
                    key: 'participant_id',
                    label: 'Pemenang',
                    type: 'select',
                    required: true,
                    options: (edit.competition?.participants ?? []).map(
                        (person) => ({
                            value: String(person.id),
                            label: person.name,
                        }),
                    ),
                },
                {
                    key: 'rank',
                    label: 'Peringkat',
                    type: 'number',
                    required: true,
                },
                text('prize', 'Hadiah'),
                notes,
            ];
    }
}

function Editor({
    edit,
    trip,
    close,
}: {
    edit: Edit;
    trip: Trip;
    close: () => void;
}) {
    const definitions = fields(edit, trip);
    const initial: FormValues = {};
    for (const field of definitions) {
        if (field.type === 'file') {
            initial[field.key] = null;
        } else if (field.type === 'checkbox') {
            initial[field.key] = false;
        } else if (field.type === 'people') {
            initial[field.key] =
                edit.item && 'participants' in edit.item
                    ? (edit.item.participants ?? []).map((p) => String(p.id))
                    : [];
        } else {
            const value = edit.item
                ? Object.entries(edit.item).find(
                      ([key]) => key === field.key,
                  )?.[1]
                : null;
            initial[field.key] =
                typeof value === 'string' || typeof value === 'number'
                    ? String(value)
                    : field.key === 'status'
                      ? 'belum'
                      : '';
        }
    }
    const form = useForm(initial);
    const [networkError, setNetworkError] = useState('');
    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setNetworkError('');
        const base =
            edit.kind === 'results'
                ? `/admin/competitions/${edit.competition?.id}/results`
                : `/admin/trip-details/${edit.kind}`;
        const options = {
            preserveScroll: true,
            onSuccess: close,
            onNetworkError: () => {
                setNetworkError('Koneksi terputus. Data belum dapat disimpan.');
                return false;
            },
        };
        if (edit.item) form.put(`${base}/${edit.item.id}`, options);
        else form.post(base, options);
    }
    return (
        <section className="trip-card packing-form-card">
            <div className="trip-section-heading">
                <div>
                    <p className="trip-overline">KELOLA DATA</p>
                    <h2>
                        {edit.item ? 'Ubah' : 'Tambah'}{' '}
                        {edit.kind === 'results'
                            ? 'hasil lomba'
                            : labels[edit.kind]}
                    </h2>
                </div>
                <button
                    type="button"
                    className="packing-icon-button"
                    onClick={close}
                    aria-label="Tutup form"
                >
                    <X size={18} />
                </button>
            </div>
            <form className="packing-form" onSubmit={submit}>
                {definitions.map((field) => {
                    const value = form.data[field.key];
                    return (
                        <div className="info-field" key={field.key}>
                            <label htmlFor={`info-${field.key}`}>
                                {field.label}
                            </label>
                            {field.type === 'people' ? (
                                <div className="info-people">
                                    {field.options?.length ? (
                                        field.options.map((person) => (
                                            <label key={person.value}>
                                                <input
                                                    type="checkbox"
                                                    checked={
                                                        Array.isArray(value) &&
                                                        value.includes(
                                                            person.value,
                                                        )
                                                    }
                                                    onChange={(event) => {
                                                        const selected =
                                                            Array.isArray(value)
                                                                ? value
                                                                : [];
                                                        form.setData(
                                                            field.key,
                                                            event.target.checked
                                                                ? [
                                                                      ...selected,
                                                                      person.value,
                                                                  ]
                                                                : selected.filter(
                                                                      (id) =>
                                                                          id !==
                                                                          person.value,
                                                                  ),
                                                        );
                                                    }}
                                                />{' '}
                                                {person.label}
                                            </label>
                                        ))
                                    ) : (
                                        <span>
                                            Tambahkan peserta terlebih dahulu.
                                        </span>
                                    )}
                                </div>
                            ) : field.type === 'select' ? (
                                <select
                                    id={`info-${field.key}`}
                                    value={
                                        typeof value === 'string' ? value : ''
                                    }
                                    required={field.required}
                                    onChange={(event) =>
                                        form.setData(
                                            field.key,
                                            event.target.value,
                                        )
                                    }
                                >
                                    <option value="">
                                        Pilih {field.label.toLowerCase()}
                                    </option>
                                    {field.options?.map((option) => (
                                        <option
                                            value={option.value}
                                            key={option.value}
                                        >
                                            {option.label}
                                        </option>
                                    ))}
                                </select>
                            ) : field.type === 'textarea' ? (
                                <textarea
                                    id={`info-${field.key}`}
                                    value={
                                        typeof value === 'string' ? value : ''
                                    }
                                    maxLength={5000}
                                    onChange={(event) =>
                                        form.setData(
                                            field.key,
                                            event.target.value,
                                        )
                                    }
                                />
                            ) : field.type === 'file' ? (
                                <div className="info-photo-input">
                                    {edit.item &&
                                        'photo_url' in edit.item &&
                                        edit.item.photo_url && (
                                            <img
                                                className={
                                                    edit.kind === 'participants'
                                                        ? 'info-certificate-photo-preview'
                                                        : 'info-photo-preview'
                                                }
                                                src={edit.item.photo_url}
                                                alt={`Foto ${edit.item.name} pada sertifikat`}
                                            />
                                        )}
                                    <input
                                        id={`info-${field.key}`}
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp"
                                        onChange={(event) =>
                                            form.setData(
                                                field.key,
                                                event.target.files?.[0] ?? null,
                                            )
                                        }
                                    />
                                </div>
                            ) : field.type === 'checkbox' ? (
                                <input
                                    id={`info-${field.key}`}
                                    type="checkbox"
                                    checked={value === true}
                                    onChange={(event) =>
                                        form.setData(
                                            field.key,
                                            event.target.checked,
                                        )
                                    }
                                />
                            ) : (
                                <input
                                    id={`info-${field.key}`}
                                    type={field.type ?? 'text'}
                                    value={
                                        typeof value === 'string' ? value : ''
                                    }
                                    required={field.required}
                                    min={
                                        field.type === 'number'
                                            ? field.key === 'rank'
                                                ? '1'
                                                : '0'
                                            : undefined
                                    }
                                    step={
                                        field.type === 'number'
                                            ? field.key === 'rank'
                                                ? '1'
                                                : '0.01'
                                            : undefined
                                    }
                                    onChange={(event) =>
                                        form.setData(
                                            field.key,
                                            event.target.value,
                                        )
                                    }
                                />
                            )}
                        </div>
                    );
                })}
                {Object.values(form.errors).map((error, index) => (
                    <p role="alert" key={index}>
                        {error}
                    </p>
                ))}
                {networkError && <p role="alert">{networkError}</p>}
                <div className="packing-form-buttons">
                    <button
                        className="rundown-primary"
                        disabled={form.processing}
                    >
                        Simpan
                    </button>
                    <button
                        type="button"
                        className="rundown-secondary"
                        onClick={close}
                    >
                        Batal
                    </button>
                </div>
            </form>
        </section>
    );
}

function Details({
    item,
    kind,
    isAdmin,
}: {
    item: Item;
    kind: Kind;
    isAdmin: boolean;
}) {
    const rows: [string, string | number | null | undefined][] =
        kind === 'participants'
            ? [
                  ['Nomor HP', item.phone],
                  ['Kendaraan', item.vehicle],
                  ['Catatan', item.notes],
                  ...(isAdmin
                      ? [
                            [
                                'Akun aplikasi',
                                item.linked_account
                                    ? `Tertaut: ${item.linked_account.name} (${item.linked_account.email})`
                                    : 'Belum tertaut',
                            ] as [string, string],
                        ]
                      : []),
              ]
            : kind === 'pics'
              ? [
                    ['Tanggung jawab', item.responsibility],
                    ['Nomor HP', item.phone],
                    ['Deskripsi tugas', item.description],
                ]
              : kind === 'accommodations'
                ? [
                      ['Alamat', item.address],
                      ['Telepon', item.phone],
                      ['Check-in', item.check_in],
                      ['Check-out', item.check_out],
                      ['Booking', item.booking_info],
                      ['Harga (Rp)', item.price],
                      ['Catatan', item.notes],
                  ]
                : kind === 'competitions'
                  ? [
                        ['Deskripsi', item.description],
                        ['Tanggal', item.scheduled_date],
                        ['Jam (WIB)', item.scheduled_time],
                        [
                            'Peserta',
                            item.participants?.map((p) => p.name).join(', '),
                        ],
                        ['Catatan', item.notes],
                    ]
                  : [
                        [
                            'Jumlah',
                            [item.quantity, item.unit]
                                .filter(Boolean)
                                .join(' '),
                        ],
                        ['Penanggung jawab', item.responsible],
                        [
                            'Status',
                            item.status === 'dibeli'
                                ? 'Sudah dibeli'
                                : 'Belum dibeli',
                        ],
                        ['Catatan', item.notes],
                    ];
    return (
        <dl className="info-details">
            {rows
                .filter(
                    ([, value]) =>
                        value !== null && value !== undefined && value !== '',
                )
                .map(([label, value]) => (
                    <div key={label}>
                        <dt>{label}</dt>
                        <dd>{value}</dd>
                    </div>
                ))}
        </dl>
    );
}

export default function TripInfo({ trip }: { trip: Trip }) {
    const { auth } = usePage().props;
    const isAdmin = auth.user?.role === 'admin';
    const live = useTripLive(trip.id, !auth.user, 'trip.details.changed');
    const [kind, setKind] = useState<Kind>('participants');
    const [picPage, setPicPage] = useState(1);
    const [editing, setEditing] = useState<Edit | null>(null);
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(false);
    const picPageSize = 5;
    const picPageCount = Math.ceil(trip.pics.length / picPageSize);
    const currentPicPage = Math.min(picPage, Math.max(picPageCount, 1));
    const items = trip[kind];
    const visibleItems =
        kind === 'pics'
            ? trip.pics.slice(
                  (currentPicPage - 1) * picPageSize,
                  currentPicPage * picPageSize,
              )
            : items;

    function remove(edit: Edit) {
        if (
            !edit.item ||
            !window.confirm(
                'Hapus data ini? Tindakan ini tidak dapat dibatalkan.',
            )
        )
            return;
        const base =
            edit.kind === 'results'
                ? `/admin/competitions/${edit.competition?.id}/results`
                : `/admin/trip-details/${edit.kind}`;
        setMessage('');
        setBusy(true);
        router.delete(`${base}/${edit.item.id}`, {
            preserveScroll: true,
            onSuccess: () => setMessage('Data berhasil dihapus.'),
            onError: (errors) =>
                setMessage(
                    Object.values(errors).join(' ') || 'Data gagal dihapus.',
                ),
            onNetworkError: () => {
                setMessage('Koneksi terputus. Data belum dapat dihapus.');
                return false;
            },
            onFinish: () => setBusy(false),
        });
    }
    return (
        <div className="trip-dashboard">
            <Head title="Info trip" />
            <aside className="trip-sidebar">
                <Link href={dashboard()} aria-label="Beranda trip">
                    <TripLogo />
                </Link>
                <p className="trip-sidebar-label">MENU UTAMA</p>
                <TripNavigation hasTrip current="info" />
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
                        <strong>Semua tentang perjalanan</strong>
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
                        {live}
                    </p>
                    <section className="rundown-intro">
                        <div>
                            <p className="trip-overline">
                                KENALI PERJALANAN KITA
                            </p>
                            <h1>
                                Info trip<span>.</span>
                            </h1>
                            <p>
                                Peserta, tempat menginap, lomba, dan persiapan
                                makan bersama.
                            </p>
                        </div>
                        {isAdmin && (
                            <button
                                className="rundown-primary"
                                type="button"
                                onClick={() => setEditing({ kind })}
                            >
                                <Plus size={17} /> Tambah {labels[kind]}
                            </button>
                        )}
                    </section>
                    {!auth.user && (
                        <p className="rundown-readonly">
                            Informasi pribadi dan catatan tersedia setelah
                            masuk.
                        </p>
                    )}
                    <nav
                        className="info-tabs"
                        aria-label="Kategori info perjalanan"
                    >
                        {(Object.keys(labels) as Kind[]).map((key) => (
                            <button
                                type="button"
                                key={key}
                                className={kind === key ? 'active' : ''}
                                aria-current={kind === key ? 'page' : undefined}
                                onClick={() => {
                                    setKind(key);
                                    setPicPage(1);
                                    setEditing(null);
                                    setMessage('');
                                }}
                            >
                                {labels[key]} <span>{trip[key].length}</span>
                            </button>
                        ))}
                    </nav>
                    {editing && (
                        <Editor
                            key={`${editing.kind}-${editing.competition?.id ?? ''}-${editing.item?.id ?? 'new'}`}
                            edit={editing}
                            trip={trip}
                            close={() => setEditing(null)}
                        />
                    )}
                    {message && (
                        <p className="rundown-message" role="status">
                            {message}
                        </p>
                    )}
                    <div className="info-grid">
                        {items.length === 0 ? (
                            <section className="trip-card">
                                <p className="trip-empty">
                                    Belum ada data {labels[kind].toLowerCase()}.
                                </p>
                            </section>
                        ) : (
                            visibleItems.map((item) => (
                                <article
                                    className="trip-card info-card"
                                    key={item.id}
                                >
                                    <div className="trip-section-heading">
                                        <div>
                                            <p className="trip-overline">
                                                {labels[kind].toUpperCase()}
                                            </p>
                                            <h2>{item.name}</h2>
                                        </div>
                                        {isAdmin && (
                                            <div className="info-actions">
                                                <button
                                                    type="button"
                                                    className="packing-icon-button"
                                                    aria-label={`Ubah ${item.name}`}
                                                    onClick={() =>
                                                        setEditing({
                                                            kind,
                                                            item,
                                                        })
                                                    }
                                                >
                                                    <Pencil size={17} />
                                                </button>
                                                <button
                                                    type="button"
                                                    className="packing-icon-button"
                                                    disabled={busy}
                                                    aria-label={`Hapus ${item.name}`}
                                                    onClick={() =>
                                                        remove({ kind, item })
                                                    }
                                                >
                                                    <Trash2 size={17} />
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                    {kind === 'accommodations' &&
                                        item.photo_url && (
                                            <img
                                                className="info-accommodation-photo"
                                                src={item.photo_url}
                                                alt={`Foto ${item.name}`}
                                                loading="lazy"
                                            />
                                        )}
                                    <Details
                                        item={item}
                                        kind={kind}
                                        isAdmin={isAdmin}
                                    />
                                    {kind === 'competitions' && (
                                        <div className="info-results">
                                            <div className="info-results-heading">
                                                <strong>
                                                    <Trophy size={16} /> Hasil
                                                    lomba
                                                </strong>
                                                {isAdmin && (
                                                    <button
                                                        type="button"
                                                        className="rundown-secondary"
                                                        onClick={() =>
                                                            setEditing({
                                                                kind: 'results',
                                                                competition:
                                                                    item,
                                                            })
                                                        }
                                                    >
                                                        <Plus size={15} />{' '}
                                                        Tambah hasil
                                                    </button>
                                                )}
                                            </div>
                                            {item.results?.length ? (
                                                item.results.map((result) => (
                                                    <div
                                                        className="info-result"
                                                        key={result.id}
                                                    >
                                                        <div>
                                                            <strong>
                                                                Juara{' '}
                                                                {result.rank}:{' '}
                                                                {result.name}
                                                            </strong>
                                                            {result.prize && (
                                                                <p>
                                                                    Hadiah:{' '}
                                                                    {
                                                                        result.prize
                                                                    }
                                                                </p>
                                                            )}
                                                            {result.notes && (
                                                                <p>
                                                                    Catatan:{' '}
                                                                    {
                                                                        result.notes
                                                                    }
                                                                </p>
                                                            )}
                                                        </div>
                                                        {isAdmin && (
                                                            <div className="info-actions">
                                                                <button
                                                                    type="button"
                                                                    className="packing-icon-button"
                                                                    aria-label={`Ubah juara ${result.rank}`}
                                                                    onClick={() =>
                                                                        setEditing(
                                                                            {
                                                                                kind: 'results',
                                                                                competition:
                                                                                    item,
                                                                                item: result,
                                                                            },
                                                                        )
                                                                    }
                                                                >
                                                                    <Pencil
                                                                        size={
                                                                            16
                                                                        }
                                                                    />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    className="packing-icon-button"
                                                                    disabled={
                                                                        busy
                                                                    }
                                                                    aria-label={`Hapus juara ${result.rank}`}
                                                                    onClick={() =>
                                                                        remove({
                                                                            kind: 'results',
                                                                            competition:
                                                                                item,
                                                                            item: result,
                                                                        })
                                                                    }
                                                                >
                                                                    <Trash2
                                                                        size={
                                                                            16
                                                                        }
                                                                    />
                                                                </button>
                                                            </div>
                                                        )}
                                                    </div>
                                                ))
                                            ) : (
                                                <p className="trip-empty">
                                                    Hasil belum dicatat.
                                                </p>
                                            )}
                                        </div>
                                    )}
                                </article>
                            ))
                        )}
                    </div>
                    {kind === 'pics' && picPageCount > 1 && (
                        <nav
                            className="info-pagination"
                            aria-label="Halaman penanggung jawab"
                        >
                            <button
                                type="button"
                                className="rundown-secondary"
                                disabled={currentPicPage === 1}
                                onClick={() => setPicPage(currentPicPage - 1)}
                            >
                                <ChevronLeft size={16} />
                                Sebelumnya
                            </button>
                            <span aria-live="polite">
                                Halaman {currentPicPage} dari {picPageCount}
                            </span>
                            <button
                                type="button"
                                className="rundown-secondary"
                                disabled={currentPicPage === picPageCount}
                                onClick={() => setPicPage(currentPicPage + 1)}
                            >
                                Berikutnya
                                <ChevronRight size={16} />
                            </button>
                        </nav>
                    )}
                </div>
            </main>
            <TripNavigation mobile hasTrip current="info" />
        </div>
    );
}
