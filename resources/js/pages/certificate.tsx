import { useState } from 'react';
import { Head, Link } from '@inertiajs/react';
import { Award, UserRound } from 'lucide-react';
import '@fontsource/dancing-script/700.css';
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
    photoUrl: string | null;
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
    preview = false,
}: {
    certificate: Certificate;
    preview?: boolean;
}) {
    const [shareStatus, setShareStatus] = useState('');
    const initials = certificate.name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part.charAt(0).toUpperCase())
        .join('');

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
            <Head
                title={
                    preview
                        ? 'Preview sertifikat family gathering'
                        : `Sertifikat ${certificate.name}`
                }
            />
            <div className="certificate-actions">
                <Link href={preview ? '/dashboard' : '/penghargaan'}>
                    {preview ? 'Kembali ke dashboard' : 'Kembali'}
                </Link>
                <button
                    className="awards-button"
                    type="button"
                    onClick={() => window.print()}
                >
                    Cetak / Simpan PDF
                </button>
            </div>
            {preview && (
                <p className="certificate-preview-note">
                    Preview default — nama dan penghargaan ini hanya contoh.
                </p>
            )}
            {!preview && (
                <section
                    className="certificate-share"
                    aria-label="Bagikan sertifikat"
                >
                    <div>
                        <h2>Bagikan ke Instagram Story</h2>
                        <p>
                            Salin link sertifikat ini, lalu tempelkan melalui
                            stiker Tautan di Instagram Story.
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
            )}
            <main className="certificate">
                <section className="certificate-panel">
                    <div className="certificate-brand-lockup">
                        <span className="certificate-emblem">
                            <img src="/family-gathering-logo.png" alt="" />
                        </span>
                        <span>
                            <strong>Family Gathering</strong>
                            <small>Klinik PEC &amp; Optik Melati</small>
                        </span>
                    </div>
                    <div className="certificate-panel-title">
                        <span className="certificate-panel-kicker">
                            KENANGAN BERSAMA
                        </span>
                        <h1>Sertifikat</h1>
                        <span className="certificate-panel-rule">
                            <i />
                            <i />
                            <i />
                        </span>
                        <p>Penghargaan</p>
                        <span className="certificate-panel-description">
                            Perjalanan, kebersamaan, dan cerita yang akan selalu
                            kita kenang.
                        </span>
                    </div>
                    <span className="certificate-panel-year">
                        AWAL TAHUN 2027
                    </span>
                </section>
                <section className="certificate-paper">
                    <div className="certificate-paper-frame">
                        <header className="certificate-header">
                            <p className="certificate-kicker">
                                {tripBrand.toUpperCase()}
                            </p>
                            <span
                                className="certificate-rule"
                                aria-hidden="true"
                            >
                                <i />
                                <Award size={18} />
                                <i />
                            </span>
                        </header>
                        <div
                            className={`certificate-recipient ${
                                certificate.photoUrl || preview
                                    ? 'has-photo'
                                    : ''
                            }`}
                        >
                            <div className="certificate-recipient-copy">
                                <p className="certificate-recipient-label">
                                    Diberikan dengan bangga kepada
                                </p>
                                <h2>{certificate.name}</h2>
                                <span
                                    className="certificate-name-rule"
                                    aria-hidden="true"
                                />
                            </div>
                            {(certificate.photoUrl || preview) && (
                                <div className="certificate-photo-frame">
                                    {certificate.photoUrl ? (
                                        <img
                                            src={certificate.photoUrl}
                                            alt={`Foto ${certificate.name}`}
                                        />
                                    ) : (
                                        <span className="certificate-photo-placeholder">
                                            <UserRound
                                                size={32}
                                                aria-hidden="true"
                                            />
                                            <strong>{initials}</strong>
                                        </span>
                                    )}
                                </div>
                            )}
                        </div>
                        <p className="certificate-description">
                            Atas partisipasi, semangat, dan kebersamaan dalam
                            kegiatan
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
                                PENGHARGAAN
                            </span>
                            <strong>
                                {certificate.awards.length
                                    ? certificate.awards.join('  ·  ')
                                    : 'Peserta Family Gathering'}
                            </strong>
                        </div>
                        <footer className="certificate-footer">
                            <div className="certificate-signature">
                                <span />
                                <strong>Panitia Family Gathering</strong>
                                <small>Penyelenggara</small>
                            </div>
                            <span
                                className="certificate-seal"
                                aria-label="Segel family gathering"
                            >
                                <Award size={32} />
                            </span>
                            <div className="certificate-signature">
                                <span />
                                <strong>
                                    {dateLabel(certificate.endDate)}
                                </strong>
                                <small>Tanggal</small>
                            </div>
                        </footer>
                        <p className="certificate-motto">
                            Jalan bersama, cerita selamanya.
                        </p>
                    </div>
                </section>
            </main>
        </div>
    );
}
