import { usePage } from '@inertiajs/react';
import { Play, Square } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import '../../css/trip-music-player.css';

export function TripMusicPlayer() {
    const { canHearTripMusic } = usePage().props;
    const audioRef = useRef<HTMLAudioElement>(null);
    const [isPlaying, setIsPlaying] = useState(false);
    const [message, setMessage] = useState('');

    async function tryAutoplay() {
        const audio = audioRef.current;
        if (!canHearTripMusic || !audio) return;
        if (
            window.sessionStorage.getItem('trip-music-autoplay') !== '1'
        ) {
            return;
        }

        try {
            await audio.play();
            window.sessionStorage.removeItem('trip-music-autoplay');
        } catch (error) {
            if (
                error instanceof DOMException &&
                error.name === 'NotAllowedError'
            ) {
                setMessage('Tekan Putar untuk mulai mendengarkan.');
                return;
            }
            console.error('Gagal memutar musik perjalanan:', error);
            setMessage('Musik belum dapat diputar. Coba tekan Putar.');
        }
    }

    useEffect(() => {
        const audio = audioRef.current;
        if (!canHearTripMusic || !audio) return;

        const onAutoplayRequested = () => {
            void tryAutoplay();
        };
        window.addEventListener(
            'trip-music-autoplay-requested',
            onAutoplayRequested,
        );
        void tryAutoplay();

        return () => {
            window.removeEventListener(
                'trip-music-autoplay-requested',
                onAutoplayRequested,
            );
            audio.pause();
        };
    }, [canHearTripMusic]);

    async function play() {
        const audio = audioRef.current;
        if (!audio) return;

        try {
            await audio.play();
            setMessage('');
        } catch (error) {
            if (
                error instanceof DOMException &&
                error.name === 'NotAllowedError'
            ) {
                setMessage('Pemutaran diblokir browser. Tekan Putar kembali.');
                return;
            }
            console.error('Gagal memutar musik perjalanan:', error);
            setMessage('Musik belum dapat diputar. Coba lagi.');
        }
    }

    function stop() {
        const audio = audioRef.current;
        if (!audio) return;
        audio.pause();
        audio.currentTime = 0;
        setMessage('Musik dihentikan.');
    }

    if (!canHearTripMusic) return null;

    function togglePlayback() {
        if (isPlaying) {
            stop();
        } else {
            void play();
        }
    }

    return (
        <aside
            className="trip-music-player"
            aria-label="Pemutar musik perjalanan"
        >
            <audio
                ref={audioRef}
                src="/trip-music"
                preload="none"
                loop
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onError={() => {
                    console.error('File musik perjalanan gagal dimuat.');
                    setMessage('Musik tidak dapat dimuat.');
                }}
            />
            <button
                className="trip-music-toggle"
                type="button"
                onClick={togglePlayback}
                aria-label={
                    isPlaying
                        ? 'Hentikan musik perjalanan'
                        : 'Putar musik perjalanan'
                }
                title={isPlaying ? 'Stop musik' : 'Putar musik'}
            >
                {isPlaying ? (
                    <Square size={18} fill="currentColor" aria-hidden="true" />
                ) : (
                    <Play size={19} fill="currentColor" aria-hidden="true" />
                )}
            </button>
            {message && (
                <span className="trip-music-status" aria-live="polite">
                    {message}
                </span>
            )}
        </aside>
    );
}
