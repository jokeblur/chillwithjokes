import { Link } from '@inertiajs/react';
import { ArrowLeft, CalendarDays } from 'lucide-react';
import type { ReactNode } from 'react';
import { TripLogo } from '@/components/trip-navigation';
import { home } from '@/routes';
import '../../css/trip-dashboard.css';
import '../../css/trip-account.css';

export type TripDates = { start: string; end: string } | null;

export default function TripAuthLayout({
    children,
    tripDates,
}: {
    children: ReactNode;
    tripDates: TripDates;
}) {
    const formatDate = (date: string) =>
        new Intl.DateTimeFormat('id-ID', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
            timeZone: 'UTC',
        }).format(new Date(`${date}T00:00:00Z`));

    return (
        <div className="trip-dashboard trip-account">
            <header className="account-header">
                <Link href={home()} aria-label="Beranda perjalanan">
                    <TripLogo />
                </Link>
                <Link href={home()} className="account-back">
                    <ArrowLeft size={16} /> Kembali
                </Link>
            </header>
            <main className="account-login-layout">
                <section className="trip-hero account-login-hero">
                    <div className="trip-hero-content">
                        <span className="trip-eyebrow">
                            <span /> COLLAB KLINIK MATA PEC DAN OPTIK MELATI
                        </span>
                        <p className="trip-hero-kicker">
                            Petualangan dimulai di sini.
                        </p>
                        <p className="account-hero-title">
                            Jalan bersama, cerita selamanya.
                        </p>
                        {tripDates && (
                            <p className="trip-hero-date">
                                <CalendarDays size={16} />{' '}
                                {formatDate(tripDates.start)} –{' '}
                                {formatDate(tripDates.end)}
                            </p>
                        )}
                    </div>
                </section>
                {children}
            </main>
        </div>
    );
}
