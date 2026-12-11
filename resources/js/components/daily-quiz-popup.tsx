import { router, usePage } from '@inertiajs/react';
import { Trophy } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import '../../css/public-trip.css';
import '../../css/trip-quiz.css';

type QuizState = {
    date: string;
    question: { id: number; question: string } | null;
    attempt: { isCorrect: boolean; score: number } | null;
    leaderboard: { rank: number; name: string; score: number }[];
};

function isQuizState(value: unknown): value is QuizState {
    if (typeof value !== 'object' || value === null) return false;
    if (
        !('date' in value) ||
        typeof value.date !== 'string' ||
        !('question' in value) ||
        !('attempt' in value) ||
        !('leaderboard' in value) ||
        !Array.isArray(value.leaderboard)
    ) {
        return false;
    }

    const validQuestion =
        value.question === null ||
        (typeof value.question === 'object' &&
            value.question !== null &&
            'id' in value.question &&
            typeof value.question.id === 'number' &&
            'question' in value.question &&
            typeof value.question.question === 'string');
    const validAttempt =
        value.attempt === null ||
        (typeof value.attempt === 'object' &&
            value.attempt !== null &&
            'isCorrect' in value.attempt &&
            typeof value.attempt.isCorrect === 'boolean' &&
            'score' in value.attempt &&
            typeof value.attempt.score === 'number');
    const validLeaderboard = value.leaderboard.every(
        (entry) =>
            typeof entry === 'object' &&
            entry !== null &&
            'rank' in entry &&
            typeof entry.rank === 'number' &&
            'name' in entry &&
            typeof entry.name === 'string' &&
            'score' in entry &&
            typeof entry.score === 'number',
    );

    return validQuestion && validAttempt && validLeaderboard;
}

function isAuthenticated(auth: unknown): boolean {
    return (
        typeof auth === 'object' &&
        auth !== null &&
        'user' in auth &&
        typeof auth.user === 'object' &&
        auth.user !== null
    );
}

function isApprovedParticipant(auth: unknown): boolean {
    if (typeof auth !== 'object' || auth === null || !('user' in auth)) {
        return false;
    }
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

export function DailyQuizPopup() {
    const { auth } = usePage().props;
    const initialAuthRef = useRef({
        eligible: isAuthenticated(auth),
        approvedParticipant: isApprovedParticipant(auth),
    });
    const [quiz, setQuiz] = useState<QuizState | null>(null);
    const [answer, setAnswer] = useState('');
    const [open, setOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [message, setMessage] = useState('');
    const requestRef = useRef<AbortController | null>(null);
    const dismissedRef = useRef(false);
    const presentedRef = useRef(false);

    useEffect(() => {
        let eligible = initialAuthRef.current.eligible;
        let activityReady = !initialAuthRef.current.approvedParticipant;
        let activityOpen = false;
        let pendingQuiz: QuizState | null = null;

        function maybeOpen() {
            if (
                !eligible ||
                !activityReady ||
                activityOpen ||
                !pendingQuiz ||
                dismissedRef.current ||
                document.visibilityState !== 'visible'
            ) {
                return;
            }
            setQuiz(pendingQuiz);
            presentedRef.current = true;
            setOpen(true);
        }

        async function loadQuiz() {
            requestRef.current?.abort();
            const controller = new AbortController();
            requestRef.current = controller;
            try {
                const response = await fetch('/kuis/data', {
                    headers: { Accept: 'application/json' },
                    cache: 'no-store',
                    signal: controller.signal,
                });
                if (!response.ok) {
                    throw new Error('Kuis hari ini belum dapat dimuat.');
                }
                const result: unknown = await response.json();
                if (!isQuizState(result)) {
                    throw new Error('Data kuis hari ini tidak valid.');
                }
                if (controller.signal.aborted) return;
                pendingQuiz =
                    result.question && !result.attempt ? result : null;
                if (pendingQuiz) maybeOpen();
            } catch (error) {
                if (controller.signal.aborted) return;
                console.error('Kuis harian gagal dimuat:', error);
                toast.error(
                    'Kuis harian gagal dimuat. Periksa koneksi internet.',
                );
            }
        }

        function onActivityPopupState(event: Event) {
            if (
                !(event instanceof CustomEvent) ||
                typeof event.detail !== 'boolean'
            ) {
                return;
            }
            activityReady = true;
            activityOpen = event.detail;
            if (activityOpen && !dismissedRef.current) {
                setOpen(false);
            } else {
                maybeOpen();
            }
        }

        function onVisibilityChange() {
            if (document.visibilityState === 'visible') maybeOpen();
        }

        const removeNavigateListener = router.on('navigate', (event) => {
            const nextAuth = event.detail.page.props.auth;
            const nextEligible = isAuthenticated(nextAuth);
            const wasEligible = eligible;
            if (!nextEligible) {
                eligible = false;
                requestRef.current?.abort();
                pendingQuiz = null;
                setOpen(false);
                dismissedRef.current = false;
                return;
            }

            if (wasEligible && presentedRef.current) {
                dismissedRef.current = true;
                setOpen(false);
            }

            if (!eligible) {
                eligible = true;
                activityReady = !isApprovedParticipant(nextAuth);
                activityOpen = false;
                dismissedRef.current = false;
                void loadQuiz();
            }
        });

        window.addEventListener(
            'trip-current-activity-popup-state',
            onActivityPopupState,
        );
        document.addEventListener('visibilitychange', onVisibilityChange);
        if (eligible) void loadQuiz();

        return () => {
            requestRef.current?.abort();
            removeNavigateListener();
            window.removeEventListener(
                'trip-current-activity-popup-state',
                onActivityPopupState,
            );
            document.removeEventListener(
                'visibilitychange',
                onVisibilityChange,
            );
        };
    }, []);

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setSubmitting(true);
        setMessage('');
        try {
            const token = document.querySelector<HTMLMetaElement>(
                'meta[name="csrf-token"]',
            )?.content;
            if (!token) {
                throw new Error(
                    'Token keamanan tidak tersedia. Muat ulang halaman.',
                );
            }
            const response = await fetch('/kuis/jawab', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-CSRF-TOKEN': token,
                },
                body: JSON.stringify({ answer }),
            });
            const payload: unknown = await response.json();
            if (!response.ok) {
                if (
                    typeof payload === 'object' &&
                    payload !== null &&
                    'errors' in payload &&
                    typeof payload.errors === 'object' &&
                    payload.errors !== null &&
                    'answer' in payload.errors &&
                    Array.isArray(payload.errors.answer)
                ) {
                    throw new Error(String(payload.errors.answer[0]));
                }
                if (
                    typeof payload === 'object' &&
                    payload !== null &&
                    'message' in payload &&
                    typeof payload.message === 'string'
                ) {
                    throw new Error(payload.message);
                }
                throw new Error('Jawaban gagal dikirim. Coba lagi.');
            }
            if (
                typeof payload !== 'object' ||
                payload === null ||
                !('quiz' in payload) ||
                !isQuizState(payload.quiz)
            ) {
                throw new Error('Data kuis tidak valid.');
            }

            setQuiz(payload.quiz);
            setAnswer('');
            setMessage(
                payload.quiz.attempt?.isCorrect
                    ? 'Mantap! Jawaban benar, kamu mendapat 10 poin.'
                    : 'Jawaban belum tepat. Kesempatan hari ini sudah digunakan.',
            );
        } catch (error) {
            setMessage(
                error instanceof Error
                    ? error.message
                    : 'Jawaban gagal dikirim. Coba lagi.',
            );
        } finally {
            setSubmitting(false);
        }
    }

    function handleOpenChange(nextOpen: boolean) {
        setOpen(nextOpen);
        if (!nextOpen && presentedRef.current) {
            dismissedRef.current = true;
        }
    }

    if (!quiz?.question) return null;

    return (
        <Dialog open={open} onOpenChange={handleOpenChange}>
            <DialogContent className="quiz-popup">
                <p className="trip-overline">TANTANGAN HARIAN · 10 POIN</p>
                <DialogTitle className="quiz-popup-title">
                    Kuis perjalanan hari ini
                </DialogTitle>
                <DialogDescription className="quiz-popup-description">
                    Jawab satu pertanyaan untuk menambah poin di leaderboard.
                </DialogDescription>
                <h3 className="quiz-popup-question">
                    {quiz.question.question}
                </h3>
                {quiz.attempt ? (
                    <p
                        className={`quiz-result ${quiz.attempt.isCorrect ? 'quiz-result-correct' : 'quiz-result-incorrect'}`}
                        role="status"
                    >
                        {quiz.attempt.isCorrect
                            ? `Jawabanmu benar! +${quiz.attempt.score} poin.`
                            : 'Jawabanmu belum tepat. Coba lagi besok!'}
                    </p>
                ) : (
                    <form className="quiz-answer-form" onSubmit={submit}>
                        <label htmlFor="daily-quiz-popup-answer">
                            Jawaban kamu
                        </label>
                        <input
                            id="daily-quiz-popup-answer"
                            value={answer}
                            onChange={(event) => setAnswer(event.target.value)}
                            maxLength={200}
                            autoComplete="off"
                            required
                        />
                        <button className="quiz-submit" disabled={submitting}>
                            {submitting ? 'Mengirim…' : 'Kirim jawaban'}
                        </button>
                    </form>
                )}
                {message && (
                    <p className="quiz-feedback" role="status">
                        {message}
                    </p>
                )}
                <div className="quiz-popup-leaderboard">
                    <div className="quiz-popup-leaderboard-title">
                        <Trophy size={16} aria-hidden="true" />
                        <span>Peringkat teratas</span>
                    </div>
                    {quiz.leaderboard.length ? (
                        <ol>
                            {quiz.leaderboard.slice(0, 3).map((player) => (
                                <li key={`${player.rank}-${player.name}`}>
                                    <span>
                                        #{player.rank} {player.name}
                                    </span>
                                    <strong>{player.score} poin</strong>
                                </li>
                            ))}
                        </ol>
                    ) : (
                        <p>Belum ada skor. Jadilah yang pertama ikut!</p>
                    )}
                </div>
                <button
                    className="quiz-popup-link"
                    type="button"
                    onClick={() => {
                        dismissedRef.current = true;
                        setOpen(false);
                        router.visit('/dashboard#quiz-leaderboard');
                    }}
                >
                    Lihat leaderboard di dashboard
                </button>
            </DialogContent>
        </Dialog>
    );
}
