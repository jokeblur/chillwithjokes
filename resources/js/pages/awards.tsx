import { Head, Link, usePage } from '@inertiajs/react';
import { TripLogo } from '@/components/trip-navigation';
import '../../css/trip-dashboard.css';
import '../../css/awards.css';

type Certificate = { id: number; name: string; awards: string[] };
type Announcement = { tripName: string; startDate: string; endDate: string };

export default function Awards({
    announcement,
    certificates,
    deadline,
}: {
    announcement: Announcement | null;
    certificates: Certificate[];
    deadline: string | null;
}) {
    const { auth } = usePage().props;
    return (
        <div className="trip-dashboard awards-page">
            <Head title="Penghargaan perjalanan" />
            <header className="awards-header">
                <Link href="/dashboard">
                    <TripLogo />
                </Link>
                <Link href="/dashboard">Kembali</Link>
            </header>
            <main className="awards-content">
                <p className="trip-overline">KENANGAN BERSAMA</p>
                <h1>Penghargaan perjalanan.</h1>
                {announcement ? (
                    <>
                        <p>
                            Selamat untuk semua peserta! Pilih nama untuk
                            melihat dan mencetak sertifikat.
                        </p>
                        <section
                            className="awards-grid"
                            aria-label="Sertifikat peserta"
                        >
                            {certificates.map((certificate) => (
                                <article
                                    className="trip-card awards-card"
                                    key={certificate.id}
                                >
                                    <h2>{certificate.name}</h2>
                                    <p>
                                        {certificate.awards.length
                                            ? certificate.awards.join(' · ')
                                            : 'Peserta Family Gathering'}
                                    </p>
                                    <Link
                                        className="awards-button"
                                        href={`/penghargaan/sertifikat/${certificate.id}`}
                                    >
                                        Lihat sertifikat
                                    </Link>
                                </article>
                            ))}
                        </section>
                        {certificates.length === 0 && (
                            <p>Belum ada peserta pada saat pengumuman.</p>
                        )}
                    </>
                ) : (
                    <section className="trip-card awards-card">
                        <h2>Belum diumumkan</h2>
                        <p>
                            Penghargaan diumumkan otomatis saat jam mulai
                            kegiatan Berangkat pulang di hari terakhir.
                        </p>
                        {deadline ? (
                            <p>
                                Jadwal:{' '}
                                {new Intl.DateTimeFormat('id-ID', {
                                    dateStyle: 'full',
                                    timeStyle: 'short',
                                    timeZone: 'Asia/Jakarta',
                                }).format(new Date(deadline))}{' '}
                                WIB
                            </p>
                        ) : (
                            auth.user?.role === 'admin' && (
                                <p>
                                    Admin: pastikan ada tepat satu kegiatan
                                    bernama “Berangkat pulang” pada hari
                                    terakhir dan isi jam mulainya.
                                </p>
                            )
                        )}
                    </section>
                )}
            </main>
        </div>
    );
}
