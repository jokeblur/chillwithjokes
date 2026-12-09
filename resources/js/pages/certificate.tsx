import { Head, Link } from '@inertiajs/react';
import { tripBrand } from '@/components/trip-navigation';
import '../../css/trip-dashboard.css';
import '../../css/awards.css';

type Certificate = {
    name: string;
    awards: string[];
    tripName: string;
    startDate: string;
    endDate: string;
};
const dateLabel = (value: string) =>
    new Intl.DateTimeFormat('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
    }).format(new Date(`${value}T00:00:00Z`));

export default function CertificatePage({
    certificate,
}: {
    certificate: Certificate;
}) {
    return (
        <div className="trip-dashboard certificate-page">
            <Head title={`Sertifikat ${certificate.name}`} />
            <div className="certificate-actions">
                <Link href="/penghargaan">Kembali</Link>
                <button
                    className="awards-button"
                    type="button"
                    onClick={() => window.print()}
                >
                    Cetak / Simpan PDF
                </button>
            </div>
            <main className="certificate">
                <img src="/family-gathering-logo.png" alt="" />
                <p className="trip-overline">{tripBrand}</p>
                <h1>Sertifikat Perjalanan</h1>
                <p>Diberikan kepada</p>
                <h2>{certificate.name}</h2>
                <p>Atas kebersamaan dan partisipasi dalam</p>
                <strong>{certificate.tripName}</strong>
                <p>
                    {dateLabel(certificate.startDate)} –{' '}
                    {dateLabel(certificate.endDate)}
                </p>
                <div className="certificate-awards">
                    <span className="certificate-awards-label">
                        JABATAN ANDA DI FAMILY GATHERING KALI INI :
                    </span>
                    {certificate.awards.length
                        ? certificate.awards.join(' · ')
                        : 'Peserta Family Gathering'}
                </div>
                <p>Jalan bersama, cerita selamanya.</p>
            </main>
        </div>
    );
}
