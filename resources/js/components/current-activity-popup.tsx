import { router } from '@inertiajs/react';
import { Clock3, MapPin } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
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

const popupStateEvent = 'trip-current-activity-popup-state';

function notifyPopupState(open: boolean) {
    window.dispatchEvent(new CustomEvent(popupStateEvent, { detail: open }));
}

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

    const updateOpen = useCallback((nextOpen: boolean) => {
        setOpen(nextOpen);
        notifyPopupState(nextOpen);
    }, []);

    useEffect(() => {
        let eligible = document.body.dataset.approvedParticipant === '1';
        let request: AbortController | null = null;

        async function refresh() {
            if (!eligible) {
                notifyPopupState(false);
                return;
            }
            if (document.visibilityState !== 'visible') return;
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
                updateOpen(result.length > 0);
            } catch (error) {
                if (controller.signal.aborted) return;
                updateOpen(false);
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
                updateOpen(false);
            }
        }

        function onPageShow(event: PageTransitionEvent) {
            if (event.persisted) void refresh();
        }

        const removeNavigateListener = router.on('navigate', (event) => {
            const nextEligible = isParticipant(event.detail.page.props.auth);
            if (!nextEligible) {
                request?.abort();
                updateOpen(false);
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
    }, [updateOpen]);

    return (
        <Dialog open={open} onOpenChange={updateOpen}>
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
                            updateOpen(false);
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
