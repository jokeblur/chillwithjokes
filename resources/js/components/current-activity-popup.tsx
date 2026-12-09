import { router } from '@inertiajs/react';
import { Clock3, MapPin } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import '../../css/public-trip.css';

type CurrentActivity = {
    id: number;
    name: string;
    startTime: string;
    endTime: string | null;
    location: string | null;
};

function isParticipant(auth: unknown): boolean {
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

export function CurrentActivityPopup() {
    const [activities, setActivities] = useState<CurrentActivity[]>([]);
    const [open, setOpen] = useState(false);

    useEffect(() => {
        let eligible = document.body.dataset.approvedParticipant === '1';
        let request: AbortController | null = null;

        async function refresh() {
            if (!eligible || document.visibilityState !== 'visible') return;
            request?.abort();
            const controller = new AbortController();
            request = controller;
            try {
                const response = await fetch('/kegiatan-saat-ini', {
                    headers: { Accept: 'application/json' },
                    cache: 'no-store',
                    signal: controller.signal,
                });
                if (!response.ok) throw new Error('Gagal memuat kegiatan.');
                const result: unknown = await response.json();
                if (!Array.isArray(result))
                    throw new Error('Data kegiatan tidak valid.');
                if (controller.signal.aborted) return;
                setActivities(result);
                setOpen(result.length > 0);
            } catch (error) {
                if (controller.signal.aborted) return;
                console.error('Kegiatan saat ini gagal diperbarui:', error);
                toast.error(
                    'Kegiatan saat ini belum dapat diperbarui. Periksa koneksi atau masuk kembali.',
                );
            }
        }

        function onVisibilityChange() {
            if (document.visibilityState === 'visible') {
                void refresh();
            } else {
                request?.abort();
                setOpen(false);
            }
        }

        function onPageShow(event: PageTransitionEvent) {
            if (event.persisted) void refresh();
        }

        const removeNavigateListener = router.on('navigate', (event) => {
            const nextEligible = isParticipant(event.detail.page.props.auth);
            if (!nextEligible) {
                request?.abort();
                setOpen(false);
            } else if (!eligible) {
                eligible = true;
                void refresh();
            }
            eligible = nextEligible;
        });

        document.addEventListener('visibilitychange', onVisibilityChange);
        window.addEventListener('pageshow', onPageShow);
        void refresh();
        return () => {
            request?.abort();
            removeNavigateListener();
            document.removeEventListener(
                'visibilitychange',
                onVisibilityChange,
            );
            window.removeEventListener('pageshow', onPageShow);
        };
    }, []);

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent className="current-activity-modal">
                <p className="trip-overline">SAAT INI · WIB</p>
                <DialogTitle className="current-activity-title">
                    Acara sedang berlangsung
                </DialogTitle>
                <DialogDescription className="current-activity-description">
                    Berikut kegiatan sesuai jadwal saat ini.
                </DialogDescription>
                <div className="current-activity-list">
                    {activities.map((activity) => (
                        <article
                            key={activity.id}
                            className="current-activity-item"
                        >
                            <span>
                                <Clock3 size={15} /> {activity.startTime}
                                {activity.endTime
                                    ? ` – ${activity.endTime}`
                                    : ''}{' '}
                                WIB
                            </span>
                            <h3>{activity.name}</h3>
                            {activity.location && (
                                <p>
                                    <MapPin size={14} /> {activity.location}
                                </p>
                            )}
                        </article>
                    ))}
                </div>
                <div className="current-activity-actions">
                    <button
                        className="peek-primary"
                        type="button"
                        onClick={() => {
                            setOpen(false);
                            router.visit('/rundown');
                        }}
                    >
                        Lihat rundown
                    </button>
                    <DialogClose className="peek-secondary">Tutup</DialogClose>
                </div>
            </DialogContent>
        </Dialog>
    );
}
