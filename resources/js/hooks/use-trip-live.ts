import { router, usePage } from '@inertiajs/react';
import Echo from 'laravel-echo';
import Pusher from 'pusher-js';
import { useEffect, useState } from 'react';

export function useTripLive(
    tripId: number | null,
    guest = false,
    eventName = 'activity.changed',
    poll = false,
): string {
    const { realtime } = usePage().props;
    const [status, setStatus] = useState('Menghubungkan pembaruan langsung…');
    const { enabled, key, host, port, scheme } = realtime;

    useEffect(() => {
        if (!tripId || (!guest && !poll)) return;
        const timer = setInterval(
            () => router.reload({ only: ['trip'] }),
            30000,
        );
        return () => clearInterval(timer);
    }, [tripId, guest, poll]);

    useEffect(() => {
        if (!tripId) return;
        if (guest) {
            setStatus('Pembaruan berkala setiap 30 detik.');
            return;
        }
        if (!enabled || !key) {
            setStatus(
                poll
                    ? 'Pembaruan berkala setiap 30 detik.'
                    : 'Pembaruan langsung belum dikonfigurasi. Muat ulang untuk melihat perubahan.',
            );
            return;
        }

        const echo = new Echo({
            broadcaster: 'reverb',
            Pusher,
            key,
            wsHost: host || window.location.hostname,
            wsPort: port,
            wssPort: port,
            forceTLS: scheme === 'https',
            enabledTransports: ['ws', 'wss'],
        });
        const unsubscribe = echo.connector.onConnectionChange((connection) => {
            if (connection !== 'connected') {
                setStatus('Koneksi terputus. Mencoba menghubungkan kembali…');
            }
        });
        const channel = echo.private(`trip.${tripId}`);
        channel.listen(`.${eventName}`, () =>
            router.reload({ only: ['trip'] }),
        );
        if (eventName === 'activity.changed') {
            channel.listen('.trip.details.changed', () =>
                router.reload({ only: ['trip'] }),
            );
        }
        channel
            .subscribed(() => {
                setStatus('Pembaruan langsung aktif');
                router.reload({ only: ['trip'] });
            })
            .error(() =>
                setStatus(
                    'Pembaruan langsung gagal diotorisasi. Muat ulang halaman.',
                ),
            );

        return () => {
            unsubscribe();
            echo.leave(`trip.${tripId}`);
            echo.disconnect();
        };
    }, [tripId, guest, eventName, enabled, key, host, port, scheme, poll]);

    return status;
}
