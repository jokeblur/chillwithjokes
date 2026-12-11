import { Form, Head, Link } from '@inertiajs/react';
import InputError from '@/components/input-error';
import PasskeyVerify from '@/components/passkey-verify';
import PasswordInput from '@/components/password-input';
import TripAuthLayout, { type TripDates } from '@/components/trip-auth-layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { register } from '@/routes';
import { store } from '@/routes/login';
import { request } from '@/routes/password';

type Props = {
    status?: string;
    canResetPassword: boolean;
    tripDates: TripDates;
};

export default function Login({ status, canResetPassword, tripDates }: Props) {
    return (
        <TripAuthLayout tripDates={tripDates}>
            <Head title="Masuk" />
            <section
                className="account-card account-login-card"
                aria-labelledby="login-title"
            >
                <p className="trip-overline">SELAMAT DATANG KEMBALI</p>
                <h1 id="login-title">Masuk ke akun</h1>
                <p className="account-description">
                    Masuk untuk melanjutkan perjalanan bersama.
                </p>

                {status && (
                    <p className="account-status" role="status">
                        {status}
                    </p>
                )}
                <div className="account-passkey">
                    <PasskeyVerify
                        label="Masuk dengan passkey"
                        loadingLabel="Memverifikasi..."
                        separator="Atau masuk dengan email"
                    />
                </div>
                <Form
                    {...store.form()}
                    resetOnSuccess={['password']}
                    className="account-form"
                    onSuccess={() =>
                        window.sessionStorage.setItem(
                            'trip-music-autoplay',
                            '1',
                        )
                    }
                >
                    {({ processing, errors }) => (
                        <>
                            <div className="account-field">
                                <Label htmlFor="email">Email</Label>
                                <Input
                                    id="email"
                                    type="email"
                                    name="email"
                                    required
                                    autoComplete="email"
                                    placeholder="email@example.com"
                                />
                                <InputError message={errors.email} />
                            </div>
                            <div className="account-field">
                                <div className="account-field-heading">
                                    <Label htmlFor="password">Kata sandi</Label>
                                    {canResetPassword && (
                                        <Link
                                            href={request()}
                                            className="account-link"
                                        >
                                            Lupa kata sandi?
                                        </Link>
                                    )}
                                </div>
                                <PasswordInput
                                    id="password"
                                    name="password"
                                    required
                                    autoComplete="current-password"
                                    placeholder="Kata sandi"
                                />
                                <InputError message={errors.password} />
                            </div>
                            <p className="account-description">
                                Akun tetap masuk di perangkat ini. Keluar jika
                                menggunakan perangkat bersama.
                            </p>
                            <Button
                                type="submit"
                                className="account-submit"
                                disabled={processing}
                                data-test="login-button"
                            >
                                {processing && <Spinner />}
                                Masuk
                            </Button>
                            <p className="account-register">
                                Belum punya akun?{' '}
                                <Link
                                    href={register()}
                                    className="account-link"
                                >
                                    Daftar
                                </Link>
                            </p>
                        </>
                    )}
                </Form>
            </section>
        </TripAuthLayout>
    );
}
