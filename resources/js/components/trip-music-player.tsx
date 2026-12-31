import { Link, usePage } from '@inertiajs/react';
import { Gamepad2, Play, SkipForward, Square } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { QuizQuestionSubmissionButton } from '@/components/quiz-question-submission-button';
import '../../css/trip-music-player.css';

type MusicTrack = {
    id: number | string;
    title: string;
    artist: string | null;
    url: string;
};

const defaultTrack: MusicTrack = {
    id: 'theme',
    title: 'Musik perjalanan',
    artist: null,
    url: '/trip-music',
};

function isPlaylist(value: unknown): value is MusicTrack[] {
    return (
        Array.isArray(value) &&
        value.length > 0 &&
        value.every(
            (track) =>
                typeof track === 'object' &&
                track !== null &&
                'id' in track &&
                (typeof track.id === 'number' ||
                    typeof track.id === 'string') &&
                'title' in track &&
                typeof track.title === 'string' &&
                'artist' in track &&
                (typeof track.artist === 'string' || track.artist === null) &&
                'url' in track &&
                typeof track.url === 'string',
        )
    );
}

export function TripMusicPlayer() {
    const page = usePage();
    const { auth, canHearTripMusic } = page.props;
    const isHeadBreakerPage = page.url.split('?')[0] === '/head-breaker';
    const audioRef = useRef<HTMLAudioElement>(null);
    const playlistReadyRef = useRef(false);
    const pendingAutoplayRef = useRef(false);
    const currentTrackRef = useRef(defaultTrack);
    const trackInfoTimeoutRef = useRef<number | null>(null);
    const [tracks, setTracks] = useState<MusicTrack[]>([defaultTrack]);
    const [currentTrackIndex, setCurrentTrackIndex] = useState(0);
    const [playlistReady, setPlaylistReady] = useState(false);
    const [isPlaying, setIsPlaying] = useState(false);
    const [trackInfo, setTrackInfo] = useState<MusicTrack | null>(null);

    function showTrackInfo(track: MusicTrack) {
        setTrackInfo(track);
        if (trackInfoTimeoutRef.current !== null) {
            window.clearTimeout(trackInfoTimeoutRef.current);
        }
        trackInfoTimeoutRef.current = window.setTimeout(
            () => setTrackInfo(null),
            2600,
        );
    }

    async function tryAutoplay() {
        const audio = audioRef.current;
        if (!canHearTripMusic || !audio) return;
        if (window.sessionStorage.getItem('trip-music-autoplay') !== '1') {
            return;
        }
        if (!playlistReadyRef.current) {
            pendingAutoplayRef.current = true;
            return;
        }

        try {
            await audio.play();
            showTrackInfo(currentTrackRef.current);
            window.sessionStorage.removeItem('trip-music-autoplay');
        } catch (error) {
            if (
                !(
                    error instanceof DOMException &&
                    error.name === 'NotAllowedError'
                )
            ) {
                console.error('Gagal memutar musik perjalanan:', error);
            }
        }
    }

    useEffect(() => {
        const audio = audioRef.current;
        if (!canHearTripMusic || !audio) return;
        const controller = new AbortController();
        let mounted = true;

        async function loadPlaylist() {
            if (!audio) return;
            try {
                const response = await fetch('/trip-music/playlist', {
                    headers: { Accept: 'application/json' },
                    cache: 'no-store',
                    signal: controller.signal,
                });
                if (!response.ok) {
                    throw new Error('Daftar lagu belum dapat dimuat.');
                }
                const playlist: unknown = await response.json();
                if (!isPlaylist(playlist)) {
                    throw new Error('Daftar lagu tidak valid.');
                }
                if (!mounted) return;

                const activeTrackId = currentTrackRef.current.id;
                const existingIndex = playlist.findIndex(
                    (track) => track.id === activeTrackId,
                );
                const nextIndex = existingIndex < 0 ? 0 : existingIndex;
                const nextTrack = playlist[nextIndex];
                const sourceChanged =
                    audio.src !==
                    new URL(nextTrack.url, window.location.href).href;
                const wasPlaying = !audio.paused;

                if (sourceChanged) {
                    audio.pause();
                    audio.src = nextTrack.url;
                    audio.load();
                    if (wasPlaying) {
                        void audio
                            .play()
                            .then(() => showTrackInfo(nextTrack))
                            .catch((error: unknown) => {
                                console.error(
                                    'Gagal melanjutkan musik perjalanan:',
                                    error,
                                );
                            });
                    }
                }
                currentTrackRef.current = nextTrack;
                setTracks(playlist);
                setCurrentTrackIndex(nextIndex);
                playlistReadyRef.current = true;
                setPlaylistReady(true);
            } catch (error) {
                if (!mounted) return;
                console.error('Daftar musik perjalanan gagal dimuat:', error);
                playlistReadyRef.current = true;
                setPlaylistReady(true);
            }
        }

        const onAutoplayRequested = () => {
            void tryAutoplay();
        };
        const onPlaylistUpdated = () => {
            void loadPlaylist();
        };
        window.addEventListener(
            'trip-music-autoplay-requested',
            onAutoplayRequested,
        );
        window.addEventListener(
            'trip-music-playlist-updated',
            onPlaylistUpdated,
        );
        void loadPlaylist();

        return () => {
            mounted = false;
            controller.abort();
            window.removeEventListener(
                'trip-music-autoplay-requested',
                onAutoplayRequested,
            );
            window.removeEventListener(
                'trip-music-playlist-updated',
                onPlaylistUpdated,
            );
            audio.pause();
            if (trackInfoTimeoutRef.current !== null) {
                window.clearTimeout(trackInfoTimeoutRef.current);
            }
        };
    }, [canHearTripMusic]);

    useEffect(() => {
        if (!playlistReady || !pendingAutoplayRef.current) return;
        pendingAutoplayRef.current = false;
        void tryAutoplay();
    }, [playlistReady, currentTrackIndex, tracks]);

    async function play() {
        const audio = audioRef.current;
        if (!audio) return;

        try {
            await audio.play();
            showTrackInfo(currentTrackRef.current);
        } catch (error) {
            if (
                !(
                    error instanceof DOMException &&
                    error.name === 'NotAllowedError'
                )
            ) {
                console.error('Gagal memutar musik perjalanan:', error);
            }
        }
    }

    function stop() {
        const audio = audioRef.current;
        if (!audio) return;
        audio.pause();
        audio.currentTime = 0;
    }

    async function playTrack(index: number) {
        const audio = audioRef.current;
        const nextTrack = tracks[index];
        if (!audio || !nextTrack) return;

        audio.pause();
        audio.src = nextTrack.url;
        audio.load();
        currentTrackRef.current = nextTrack;
        setCurrentTrackIndex(index);
        try {
            await audio.play();
            showTrackInfo(nextTrack);
        } catch (error) {
            if (
                !(
                    error instanceof DOMException &&
                    error.name === 'NotAllowedError'
                )
            ) {
                console.error('Gagal memutar lagu berikutnya:', error);
            }
        }
    }

    function nextTrack() {
        if (tracks.length < 2) return;
        void playTrack((currentTrackIndex + 1) % tracks.length);
    }

    if (!canHearTripMusic || isHeadBreakerPage) return null;

    return (
        <aside
            className="trip-music-player"
            aria-label="Pemutar musik perjalanan"
        >
            <audio
                ref={audioRef}
                src={defaultTrack.url}
                preload="none"
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onEnded={() => {
                    if (tracks.length > 1) nextTrack();
                    else {
                        const audio = audioRef.current;
                        if (audio) audio.currentTime = 0;
                        void play();
                    }
                }}
                onError={() => {
                    console.error('File musik perjalanan gagal dimuat.');
                }}
            />
            <div className="trip-music-actions">
                <div className="trip-music-controls">
                    <button
                        className="trip-music-toggle"
                        type="button"
                        disabled={!playlistReady}
                        onClick={() => {
                            if (isPlaying) stop();
                            else void play();
                        }}
                        aria-label={
                            isPlaying
                                ? 'Hentikan musik perjalanan'
                                : 'Putar musik perjalanan'
                        }
                    >
                        {isPlaying ? (
                            <Square
                                size={18}
                                fill="currentColor"
                                aria-hidden="true"
                            />
                        ) : (
                            <Play
                                size={19}
                                fill="currentColor"
                                aria-hidden="true"
                            />
                        )}
                    </button>
                    <button
                        className="trip-music-next"
                        type="button"
                        onClick={nextTrack}
                        disabled={tracks.length < 2 || !playlistReady}
                        aria-label="Putar lagu berikutnya"
                    >
                        <SkipForward
                            size={17}
                            fill="currentColor"
                            aria-hidden="true"
                        />
                    </button>
                    <QuizQuestionSubmissionButton />
                </div>
                {auth.user?.is_approved && (
                    <Link
                        href="/head-breaker"
                        className="trip-music-game-link"
                        aria-label="Buka game Head Breaker"
                        title="Head Breaker"
                    >
                        <Gamepad2 size={18} aria-hidden="true" />
                    </Link>
                )}
            </div>
            {trackInfo && (
                <div
                    key={`${trackInfo.id}-${currentTrackIndex}`}
                    className="trip-music-track-info"
                    aria-live="polite"
                >
                    <strong>{trackInfo.title}</strong>
                    {trackInfo.artist && <span>{trackInfo.artist}</span>}
                </div>
            )}
        </aside>
    );
}
