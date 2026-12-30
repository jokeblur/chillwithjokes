import { Link, usePage } from '@inertiajs/react';
import {
    CalendarDays,
    ChartNoAxesCombined,
    Gamepad2,
    Home,
    Images,
    Luggage,
    UserRound,
    UsersRound,
} from 'lucide-react';
import { dashboard, login } from '@/routes';
import { edit as profile } from '@/routes/profile';

export const tripBrand = 'Family Gathering Klinik PEC dan Optik Melati';

export function TripLogo() {
    return (
        <div className="trip-logo">
            <span className="trip-logo-icon">
                <img src="/family-gathering-logo.png" alt="" />
            </span>
            <span>
                <strong>{tripBrand}</strong>
                <small>AWAL TAHUN 2027</small>
            </span>
        </div>
    );
}

export function TripNavigation({
    mobile = false,
    hasTrip,
    current,
}: {
    mobile?: boolean;
    hasTrip: boolean;
    current:
        | 'dashboard'
        | 'game'
        | 'rundown'
        | 'packing'
        | 'info'
        | 'gallery'
        | 'participants'
        | 'activity'
        | 'profile';
}) {
    const { auth } = usePage().props;
    return (
        <nav
            className={mobile ? 'trip-mobile-nav' : 'trip-side-nav'}
            aria-label="Navigasi perjalanan"
        >
            <Link
                href={dashboard()}
                className={current === 'dashboard' ? 'trip-nav-active' : ''}
                aria-current={current === 'dashboard' ? 'page' : undefined}
            >
                <Home size={19} />
                <span>Beranda</span>
            </Link>
            {hasTrip && (
                <Link
                    href="/galeri"
                    className={current === 'gallery' ? 'trip-nav-active' : ''}
                    aria-current={current === 'gallery' ? 'page' : undefined}
                >
                    <Images size={19} />
                    <span>Galeri</span>
                </Link>
            )}
            {hasTrip && auth.user?.is_approved && !mobile && (
                <Link
                    href="/head-breaker"
                    className={current === 'game' ? 'trip-nav-active' : ''}
                    aria-current={current === 'game' ? 'page' : undefined}
                >
                    <Gamepad2 size={19} />
                    <span>Kapalo Batu</span>
                </Link>
            )}
            {hasTrip && (
                <Link
                    href="/rundown"
                    className={current === 'rundown' ? 'trip-nav-active' : ''}
                    aria-current={current === 'rundown' ? 'page' : undefined}
                >
                    <CalendarDays size={19} />
                    <span>Rundown</span>
                </Link>
            )}
            {auth.user?.role === 'admin' && (
                <Link
                    href="/admin/laporan-aktivitas"
                    className={current === 'activity' ? 'trip-nav-active' : ''}
                    aria-current={current === 'activity' ? 'page' : undefined}
                >
                    <ChartNoAxesCombined size={19} />
                    <span>Laporan aktivitas</span>
                </Link>
            )}
            {auth.user?.role === 'admin' && (
                <Link
                    href="/admin/peserta"
                    className={
                        current === 'participants' ? 'trip-nav-active' : ''
                    }
                    aria-current={
                        current === 'participants' ? 'page' : undefined
                    }
                    aria-label="Kelola peserta"
                >
                    <UsersRound size={19} />
                    <span>Peserta</span>
                </Link>
            )}
            {hasTrip && (
                <Link
                    href={
                        auth.user?.role === 'peserta'
                            ? '/packing-pribadi'
                            : '/packing'
                    }
                    className={current === 'packing' ? 'trip-nav-active' : ''}
                    aria-current={current === 'packing' ? 'page' : undefined}
                >
                    <Luggage size={19} />
                    <span>Packing</span>
                </Link>
            )}
            {hasTrip && (
                <Link
                    href="/info-trip"
                    className={current === 'info' ? 'trip-nav-active' : ''}
                    aria-current={current === 'info' ? 'page' : undefined}
                >
                    <UsersRound size={19} />
                    <span>Info trip</span>
                </Link>
            )}
            <Link
                href={auth.user ? profile() : login()}
                className={current === 'profile' ? 'trip-nav-active' : ''}
                aria-current={current === 'profile' ? 'page' : undefined}
            >
                <UserRound size={19} />
                <span>{auth.user ? 'Profil' : 'Masuk'}</span>
            </Link>
        </nav>
    );
}
