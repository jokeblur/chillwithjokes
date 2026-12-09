import { Head, Link } from '@inertiajs/react';
import { home, logout } from '@/routes';

export default function ApprovalPending() {
    return (
        <>
            <Head title="Menunggu persetujuan" />
            <div className="space-y-4 text-center text-sm">
                <p>Hubungi admin perjalanan untuk menyetujui akunmu.</p>
                <p>
                    Setelah disetujui, buka kembali dashboard untuk melanjutkan.
                </p>
                <div className="flex justify-center gap-4">
                    <Link href={home()} className="underline">
                        Halaman publik
                    </Link>
                    <Link href={logout()} as="button" className="underline">
                        Keluar
                    </Link>
                </div>
            </div>
        </>
    );
}

ApprovalPending.layout = {
    title: 'Menunggu persetujuan admin',
    description: 'Akun baru perlu disetujui sebelum mengakses informasi trip.',
};
