import { useState } from 'react';
import { Head, Link } from '@inertiajs/react';
import { Award } from 'lucide-react';
import { tripBrand } from '@/components/trip-navigation';
import '../../css/trip-dashboard.css';
import '../../css/awards.css';

type Certificate = {
    name: string;
    awards: string[];
    tripName: string;
    startDate: string;
    endDate: string;
    shareUrl: string;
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
    const [shareStatus, setShareStatus] = useState('');

    const copyShareUrl = async () => {
        try {
            await navigator.clipboard.writeText(certificate.shareUrl);
            setShareStatus(
                'Link disalin. Tambahkan lewat stiker Tautan di Instagram Story.',
            );
        } catch {
            setShareStatus(
                'Link belum bisa disalin otomatis. Salin link pada kolom di bawah.',
            );
        }
    };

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
            <section
                className="certificate-share"
                aria-label="Bagikan sertifikat"
            >
                <div>
                    <h2>Bagikan ke Instagram Story</h2>
                    <p>
                        Salin link sertifikat ini, lalu tempelkan melalui stiker
                        Tautan di Instagram Story.
                    </p>
                </div>
                <div className="certificate-share-link">
                    <input
                        aria-label="Link sertifikat untuk Instagram Story"
                        readOnly
                        value={certificate.shareUrl}
                        onFocus={(event) => event.currentTarget.select()}
                    />
                    <button
                        className="awards-button"
                        type="button"
                        onClick={copyShareUrl}
                    >
                        Salin link
                    </button>
                </div>
                <p className="certificate-share-status" aria-live="polite">
                    {shareStatus}
                </p>
            </section>
            <main className="certificate">
                <span className="certificate-corner certificate-corner-top-left" />
                <span className="certificate-corner certificate-corner-top-right" />
                <span className="certificate-corner certificate-corner-bottom-left" />
                <span className="certificate-corner certificate-corner-bottom-right" />
                <header className="certificate-header">
                    <span className="certificate-emblem">
                        <img src="/family-gathering-logo.png" alt="" />
                    </span>
                    <p className="certificate-brand">{tripBrand}</p>
                    <span className="certificate-rule" aria-hidden="true">
                        <i />
                        <Award size={17} />
                        <i />
                    </span>
                    <p className="certificate-kicker">PENGHARGAAN RESMI</p>
                </header>
                <h1>Sertifikat Penghargaan</h1>
                <p className="certificate-recipient-label">
                    Diberikan dengan bangga kepada
                </p>
                <h2>{certificate.name}</h2>
                <span className="certificate-name-rule" aria-hidden="true" />
                <p className="certificate-description">
                    Atas partisipasi, kebersamaan, dan kenangan yang telah
                    diberikan dalam acara
                </p>
                <strong className="certificate-trip-name">
                    {certificate.tripName}
                </strong>
                <p className="certificate-date">
                    {dateLabel(certificate.startDate)} –{' '}
                    {dateLabel(certificate.endDate)}
                </p>
                <div className="certificate-awards">
                    <span className="certificate-awards-label">
                        Jabatan Anda di perjalanan kali ini
                    </span>
                    <strong>
                        {certificate.awards.length
                            ? certificate.awards.join('  ·  ')
                            : 'Peserta Family Gathering'}
                    </strong>
                </div>
                <footer className="certificate-footer">
                    <span />
                    <p>Jalan bersama, cerita selamanya.</p>
                    <span />
                </footer>
            </main>
        </div>
    );
}
