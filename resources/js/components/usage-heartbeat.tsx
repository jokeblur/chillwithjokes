import { router } from '@inertiajs/react';
import { useEffect } from 'react';

const HEARTBEAT_INTERVAL_MS = 15_000;

function isApprovedParticipant(auth: unknown): boolean {
    if (typeof auth !== 'object' || auth === null || !('user' in auth))
        return false;
    const user = auth.user;
    return (
        typeof user === 'object' &&
        user !== null &&
        'role' in user &&
        user.role === 'peserta' &&
        'is_approved' in user &&
        user.is_approved === true
    );
}

export function UsageHeartbeat() {
    useEffect(() => {
        let isParticipant = document.body.dataset.approvedParticipant === '1';

        async function sendHeartbeat(keepalive = false) {
            if (!isParticipant) return;
            const token = document.querySelector<HTMLMetaElement>(
                'meta[name="csrf-token"]',
            )?.content;
            if (!token) {
                console.error(
                    'Token keamanan tidak tersedia; aktivitas peserta belum tercatat.',
                );
                return;
            }

            try {
                const response = await fetch('/aktivitas/heartbeat', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Accept: 'application/json',
                        'X-CSRF-TOKEN': token,
                    },
                    body: JSON.stringify({
                        is_visible: document.visibilityState === 'visible',
                        is_playing_game:
                            document.visibilityState === 'visible' &&
                            document.body.dataset.headBreakerPlaying === '1',
                    }),
                    keepalive,
                });
                if (!response.ok) {
                    throw new Error(
                        `Heartbeat gagal dikirim (HTTP ${response.status}).`,
                    );
                }
            } catch (error) {
                console.error('Aktivitas peserta gagal dicatat:', error);
            }
        }

        const interval = window.setInterval(() => {
            if (document.visibilityState === 'visible') void sendHeartbeat();
        }, HEARTBEAT_INTERVAL_MS);
        const onVisibilityChange = () => void sendHeartbeat();
        const onPageHide = () => void sendHeartbeat(true);
        const removeNavigateListener = router.on('navigate', (event) => {
            isParticipant = isApprovedParticipant(event.detail.page.props.auth);
            if (isParticipant) window.setTimeout(() => void sendHeartbeat(), 0);
        });

        document.addEventListener('visibilitychange', onVisibilityChange);
        window.addEventListener('pagehide', onPageHide);
        void sendHeartbeat();

        return () => {
            window.clearInterval(interval);
            removeNavigateListener();
            document.removeEventListener(
                'visibilitychange',
                onVisibilityChange,
            );
            window.removeEventListener('pagehide', onPageHide);
        };
    }, []);

    return null;
}
