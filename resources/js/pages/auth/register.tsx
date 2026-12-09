import { Form, Head, Link } from '@inertiajs/react';
import InputError from '@/components/input-error';
import PasswordInput from '@/components/password-input';
import TripAuthLayout, { type TripDates } from '@/components/trip-auth-layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { login } from '@/routes';
import { store } from '@/routes/register';

type Props = {
    passwordRules: string;
    tripDates: TripDates;
};

export default function Register({ passwordRules, tripDates }: Props) {
    return (
        <TripAuthLayout tripDates={tripDates}>
            <Head title="Daftar" />
            <section
                className="account-card account-login-card"
                aria-labelledby="register-title"
            >
                <p className="trip-overline">MULAI PERJALANAN BERSAMA</p>
                <h1 id="register-title">Buat akun</h1>
                <p className="account-description">
                    Daftar untuk ikut merencanakan perjalanan bersama. Akun akan
                    tetap masuk di perangkat ini.
                </p>

                <Form
                    {...store.form()}
                    resetOnSuccess={['password', 'password_confirmation']}
                    disableWhileProcessing
                    className="account-form account-register-form"
                >
                    {({ processing, errors }) => (
                        <>
                            <div className="account-field">
                                <Label htmlFor="name">Nama lengkap</Label>
                                <Input
                                    id="name"
                                    type="text"
                                    required
                                    autoFocus
                                    autoComplete="name"
                                    name="name"
                                    placeholder="Nama lengkap"
                                />
                                <InputError message={errors.name} />
                            </div>
                            <div className="account-field">
                                <Label htmlFor="email">Email</Label>
                                <Input
                                    id="email"
                                    type="email"
                                    required
                                    autoComplete="email"
                                    name="email"
                                    placeholder="email@example.com"
                                />
                                <InputError message={errors.email} />
                            </div>
                            <div className="account-field">
                                <Label htmlFor="password">Kata sandi</Label>
                                <PasswordInput
                                    id="password"
                                    required
                                    autoComplete="new-password"
                                    name="password"
                                    placeholder="Kata sandi"
                                    passwordrules={passwordRules}
                                />
                                <InputError message={errors.password} />
                            </div>
                            <div className="account-field">
                                <Label htmlFor="password_confirmation">
                                    Konfirmasi kata sandi
                                </Label>
                                <PasswordInput
                                    id="password_confirmation"
                                    required
                                    autoComplete="new-password"
                                    name="password_confirmation"
                                    placeholder="Ulangi kata sandi"
                                    passwordrules={passwordRules}
                                />
                                <InputError
                                    message={errors.password_confirmation}
                                />
                            </div>
                            <Button
                                type="submit"
                                className="account-submit"
                                disabled={processing}
                                data-test="register-user-button"
                            >
                                {processing && <Spinner />}
                                Daftar
                            </Button>
                            <p className="account-register">
                                Sudah punya akun?{' '}
                                <Link href={login()} className="account-link">
                                    Masuk
                                </Link>
                            </p>
                        </>
                    )}
                </Form>
            </section>
        </TripAuthLayout>
    );
}
