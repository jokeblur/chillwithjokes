import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Download, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
    Dialog,
    DialogClose,
    DialogDescription,
    DialogOverlay,
    DialogPortal,
    DialogTitle,
} from '@/components/ui/dialog';
import { subscribeToInstall, takeInstallPrompt } from '@/lib/pwa-install';

export function InstallApp() {
    const [open, setOpen] = useState(false);
    const [error, setError] = useState('');
    const [installed, setInstalled] = useState(false);
    const standalone =
        window.matchMedia('(display-mode: standalone)').matches ||
        ('standalone' in navigator && navigator.standalone === true);
    const isApple =
        /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

    useEffect(() => {
        const onInstalled = () => setInstalled(true);
        window.addEventListener('appinstalled', onInstalled);
        const unsubscribe = subscribeToInstall(() => {
            if (window.matchMedia('(display-mode: standalone)').matches)
                setInstalled(true);
        });
        return () => {
            window.removeEventListener('appinstalled', onInstalled);
            unsubscribe();
        };
    }, []);

    async function install() {
        setError('');
        const prompt = takeInstallPrompt();
        if (!prompt) {
            setOpen(true);
            return;
        }
        try {
            await prompt.prompt();
            await prompt.userChoice;
        } catch {
            setError(
                'Instalasi belum dapat dibuka. Gunakan petunjuk di bawah.',
            );
            setOpen(true);
        }
    }

    if (standalone || installed) return null;

    return (
        <div className="pwa-install">
            <button
                type="button"
                className="pwa-install-button"
                onClick={() => void install()}
            >
                <Download size={14} aria-hidden="true" /> Instal aplikasi
            </button>
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogPortal>
                    <DialogOverlay className="peek-modal-overlay" />
                    <DialogPrimitive.Content className="peek-modal">
                        <DialogClose asChild>
                            <button
                                type="button"
                                className="peek-modal-close"
                                aria-label="Tutup petunjuk"
                            >
                                <X size={20} />
                            </button>
                        </DialogClose>
                        <p className="trip-overline">PASANG DI HP</p>
                        <DialogTitle className="peek-modal-title">
                            Instal aplikasi
                        </DialogTitle>
                        <DialogDescription className="peek-modal-description">
                            {!window.isSecureContext
                                ? 'Instalasi memerlukan alamat HTTPS. Buka aplikasi melalui alamat HTTPS terlebih dahulu.'
                                : isApple
                                  ? 'Buka halaman ini di Safari, ketuk Bagikan, lalu pilih Tambah ke Layar Utama.'
                                  : 'Buka menu browser, lalu pilih Instal aplikasi atau Tambahkan ke layar utama.'}
                        </DialogDescription>
                        {error && (
                            <p className="peek-error" role="alert">
                                {error}
                            </p>
                        )}
                    </DialogPrimitive.Content>
                </DialogPortal>
            </Dialog>
        </div>
    );
}
