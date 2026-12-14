import { Form, Head, Link, router, usePage } from '@inertiajs/react';
import { LogOut, TentTree } from 'lucide-react';
import ProfileController from '@/actions/App/Http/Controllers/Settings/ProfileController';
import DeleteUser from '@/components/delete-user';
import InputError from '@/components/input-error';
import {
    TripLogo,
    TripNavigation,
    tripBrand,
} from '@/components/trip-navigation';
import { UserRankBadge } from '@/components/user-rank-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { dashboard, logout } from '@/routes';
import { edit as editAppearance } from '@/routes/appearance';
import { edit as editProfile } from '@/routes/profile';
import { edit as editSecurity } from '@/routes/security';
import type { Auth } from '@/types';
import '../../../css/trip-dashboard.css';
import '../../../css/trip-account.css';

type Props = {
    hasTrip: boolean;
};

export default function Profile({ hasTrip }: Props) {
    const { auth } = usePage<{ auth: Auth }>().props;
    const user = auth.user;

    return (
        <div className="trip-dashboard trip-account">
            <Head title="Profil" />
            <aside className="trip-sidebar">
                <Link href={dashboard()} aria-label="Beranda trip">
                    <TripLogo />
                </Link>
                <p className="trip-sidebar-label">MENU UTAMA</p>
                <TripNavigation hasTrip={hasTrip} current="profile" />
                <div className="trip-sidebar-bottom">
                    <div className="trip-sidebar-note">
                        <TentTree size={20} />
                        <span>
                            Jalan bersama,
                            <br />
                            <strong>cerita selamanya.</strong>
                        </span>
                    </div>
                </div>
            </aside>
            <main className="trip-main">
                <header className="trip-topbar">
                    <div className="trip-mobile-logo">
                        <Link href={dashboard()} aria-label="Beranda trip">
                            <TripLogo />
                        </Link>
                    </div>
                    <div className="trip-topbar-greeting">
                        <span>{tripBrand} 2027</span>
                        <strong>
                            Akun saya <span aria-hidden="true">✦</span>
                        </strong>
                    </div>
                    <div className="trip-profile">
                        <span className="trip-profile-avatar">
                            {user.name.charAt(0).toUpperCase()}
                        </span>
                        <span className="trip-profile-details">
                            <strong>{user.name}</strong>
                            <small>
                                {user.role === 'admin' ? 'Admin' : 'Peserta'}
                            </small>
                            <UserRankBadge rank={user.rank} />
                        </span>
                    </div>
                </header>

                <div className="account-profile-content">
                    <div className="account-profile-heading">
                        <p className="trip-overline">PENGATURAN AKUN</p>
                        <h1>
                            Profil saya<span>.</span>
                        </h1>
                        <p>Kelola informasi akun untuk perjalanan bersama.</p>
                    </div>
                    <nav
                        className="account-settings-nav"
                        aria-label="Pengaturan akun"
                    >
                        <Link href={editProfile()} aria-current="page">
                            Profil
                        </Link>
                        <Link href={editSecurity()}>Keamanan</Link>
                        <Link href={editAppearance()}>Tampilan</Link>
                    </nav>

                    <section
                        className="account-card account-profile-card"
                        aria-labelledby="profile-title"
                    >
                        <div className="account-card-heading">
                            <span className="account-avatar">
                                {user.name.charAt(0).toUpperCase()}
                            </span>
                            <div>
                                <h2 id="profile-title">Informasi profil</h2>
                                <p>Perbarui nama dan email akunmu.</p>
                            </div>
                        </div>
                        <Form
                            {...ProfileController.update.form()}
                            options={{ preserveScroll: true }}
                            className="account-form"
                        >
                            {({ processing, errors }) => (
                                <>
                                    <div className="account-field">
                                        <Label htmlFor="name">
                                            Nama lengkap
                                        </Label>
                                        <Input
                                            id="name"
                                            defaultValue={user.name}
                                            name="name"
                                            required
                                            autoComplete="name"
                                            placeholder="Nama lengkap"
                                        />
                                        <InputError message={errors.name} />
                                    </div>
                                    <div className="account-field">
                                        <Label htmlFor="email">Email</Label>
                                        <Input
                                            id="email"
                                            type="email"
                                            defaultValue={user.email}
                                            name="email"
                                            required
                                            autoComplete="username"
                                            placeholder="email@example.com"
                                        />
                                        <InputError message={errors.email} />
                                    </div>
                                    <Button
                                        className="account-submit"
                                        disabled={processing}
                                        data-test="update-profile-button"
                                    >
                                        Simpan perubahan
                                    </Button>
                                </>
                            )}
                        </Form>
                    </section>
                    <section
                        className="account-card account-profile-card"
                        aria-labelledby="logout-title"
                    >
                        <div className="account-card-heading">
                            <span className="account-avatar">
                                <LogOut size={20} />
                            </span>
                            <div>
                                <h2 id="logout-title">Keluar dari akun</h2>
                                <p>Akhiri sesi akunmu di perangkat ini.</p>
                            </div>
                        </div>
                        <Link
                            href={logout()}
                            as="button"
                            className="account-submit"
                            onClick={() => router.flushAll()}
                        >
                            <LogOut size={18} /> Keluar
                        </Link>
                    </section>
                    <section className="account-card account-profile-card">
                        <DeleteUser />
                    </section>
                </div>
            </main>
            <TripNavigation mobile hasTrip={hasTrip} current="profile" />
        </div>
    );
}
