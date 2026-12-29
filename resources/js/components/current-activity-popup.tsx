import { router } from '@inertiajs/react';
import { Clock3, MapPin } from 'lucide-react';
import {
    useCallback,
    useEffect,
    useRef,
    useState,
    type FormEvent,
} from 'react';
import { toast } from 'sonner';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    DailyQuizContent,
    isQuizAnswerResult,
    isQuizState,
    type QuizAnswerResult,
    type QuizState,
} from '@/components/daily-quiz-popup';
import '../../css/public-trip.css';
import '../../css/trip-quiz.css';

type CurrentActivity = {
    id: number;
    name: string;
    startTime: string;
    endTime: string | null;
    location: string | null;
};

function isCurrentActivity(value: unknown): value is CurrentActivity {
    return (
        typeof value === 'object' &&
        value !== null &&
        'id' in value &&
        typeof value.id === 'number' &&
        'name' in value &&
        typeof value.name === 'string' &&
        'startTime' in value &&
        typeof value.startTime === 'string' &&
        'endTime' in value &&
        (value.endTime === null || typeof value.endTime === 'string') &&
        'location' in value &&
        (value.location === null || typeof value.location === 'string')
    );
}

function isCurrentActivityList(value: unknown): value is CurrentActivity[] {
    return Array.isArray(value) && value.every(isCurrentActivity);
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

function isQuizAvailable(quiz: QuizState): boolean {
    return quiz.ready && !quiz.completed && quiz.question !== null;
}

function millisecondsUntilJakartaMidnight(): number {
    const now = new Date();
    const jakartaNow = new Date(
        now.toLocaleString('en-US', { timeZone: 'Asia/Jakarta' }),
    );
    const nextMidnight = new Date(jakartaNow);
    nextMidnight.setHours(24, 0, 0, 0);

    return nextMidnight.getTime() - jakartaNow.getTime() + 250;
}

export function CurrentActivityPopup() {
    const [activities, setActivities] = useState<CurrentActivity[]>([]);
    const [quiz, setQuiz] = useState<QuizState | null>(null);
    const [answer, setAnswer] = useState('');
    const [answerResult, setAnswerResult] = useState<QuizAnswerResult | null>(
        null,
    );
    const [message, setMessage] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [open, setOpen] = useState(false);
    const [autoClosePaused, setAutoClosePaused] = useState(false);
    const previousQuizDate = useRef<string | null>(null);
    const refreshingRank = useRef(false);
    const lastAutoOpenedKey = useRef<string | null>(null);

    const refreshRank = useCallback(() => {
        refreshingRank.current = true;
        router.reload({
            only: ['auth'],
            onFinish: () => {
                refreshingRank.current = false;
            },
        });
    }, []);

    useEffect(() => {
        if (!open || autoClosePaused) return;

        const timer = window.setTimeout(() => setOpen(false), 3000);
        return () => window.clearTimeout(timer);
    }, [autoClosePaused, open]);

    useEffect(() => {
        if (quiz?.completed) {
            setAutoClosePaused(false);
            setOpen(false);
        }
    }, [quiz?.completed]);

    useEffect(() => {
        let eligible = document.body.dataset.approvedParticipant === '1';
        let request: AbortController | null = null;
        let midnightTimer: number | null = null;
        let releaseTimer: number | null = null;

        function clearReleaseTimer() {
            if (releaseTimer !== null) {
                window.clearTimeout(releaseTimer);
                releaseTimer = null;
            }
        }

        function scheduleReleaseRefresh(nextReleaseAt: string | null) {
            clearReleaseTimer();
            if (nextReleaseAt === null) return;

            const releaseTime = Date.parse(nextReleaseAt);
            if (!Number.isFinite(releaseTime)) {
                console.error('Jadwal rilis kuis tidak valid:', nextReleaseAt);
                return;
            }

            releaseTimer = window.setTimeout(() => {
                releaseTimer = null;
                void refresh();
            }, Math.max(releaseTime - Date.now() + 150, 100));
        }

        function scheduleQuizRetry() {
            clearReleaseTimer();
            releaseTimer = window.setTimeout(() => {
                releaseTimer = null;
                void refresh();
            }, 30_000);
        }

        function scheduleMidnightRefresh() {
            midnightTimer = window.setTimeout(() => {
                midnightTimer = null;
                void refresh(false);
                refreshRank();
            }, millisecondsUntilJakartaMidnight());
        }

        async function refresh(refreshRankOnDateChange = true) {
            if (!eligible) {
                clearReleaseTimer();
                setActivities([]);
                setQuiz(null);
                setAnswerResult(null);
                setOpen(false);
                setAutoClosePaused(false);
                return;
            }
            if (midnightTimer === null) scheduleMidnightRefresh();
            if (document.visibilityState !== 'visible') return;

            clearReleaseTimer();
            request?.abort();
            const controller = new AbortController();
            request = controller;
            const activityRequest = fetch('/kegiatan-saat-ini', {
                headers: { Accept: 'application/json' },
                cache: 'no-store',
                signal: controller.signal,
            }).then(async (response) => {
                if (!response.ok) throw new Error('Gagal memuat kegiatan.');
                const result: unknown = await response.json();
                if (!isCurrentActivityList(result)) {
                    throw new Error('Data kegiatan tidak valid.');
                }
                return result;
            });
            const quizRequest = fetch('/kuis/data', {
                headers: { Accept: 'application/json' },
                cache: 'no-store',
                signal: controller.signal,
            }).then(async (response) => {
                if (!response.ok)
                    throw new Error('Kuis hari ini belum dapat dimuat.');
                const result: unknown = await response.json();
                if (!isQuizState(result))
                    throw new Error('Data kuis tidak valid.');
                return result;
            });

            const [activityResult, quizResult] = await Promise.allSettled([
                activityRequest,
                quizRequest,
            ]);
            if (controller.signal.aborted) return;

            let shouldOpen = false;
            let autoOpenKey: string | null = null;
            let quizDateChanged = false;
            if (activityResult.status === 'fulfilled') {
                setActivities(activityResult.value);
                shouldOpen = activityResult.value.length > 0;
                if (shouldOpen) {
                    autoOpenKey = `activities:${activityResult.value
                        .map((activity) => activity.id)
                        .join(',')}`;
                }
            } else {
                setActivities([]);
                console.error(
                    'Kegiatan saat ini gagal diperbarui:',
                    activityResult.reason,
                );
                toast.error(
                    'Kegiatan saat ini belum dapat diperbarui. Periksa koneksi atau masuk kembali.',
                );
            }

            if (quizResult.status === 'fulfilled') {
                quizDateChanged =
                    previousQuizDate.current !== null &&
                    previousQuizDate.current !== quizResult.value.date;
                previousQuizDate.current = quizResult.value.date;
                setQuiz(quizResult.value);
                setAnswer('');
                setAnswerResult(null);
                setMessage('');
                scheduleReleaseRefresh(quizResult.value.nextReleaseAt);
                if (isQuizAvailable(quizResult.value)) {
                    shouldOpen = true;
                    autoOpenKey = `quiz:${quizResult.value.date}:${quizResult.value.releasedQuestionCount}`;
                }
            } else {
                scheduleQuizRetry();
                setQuiz(null);
                setAnswerResult(null);
                console.error('Kuis harian gagal dimuat:', quizResult.reason);
                toast.error(
                    'Kuis harian gagal dimuat. Periksa koneksi internet.',
                );
            }

            if (!shouldOpen) {
                setOpen(false);
            } else if (
                autoOpenKey !== null &&
                lastAutoOpenedKey.current !== autoOpenKey
            ) {
                lastAutoOpenedKey.current = autoOpenKey;
                setAutoClosePaused(false);
                setOpen(true);
            }
            if (quizDateChanged && refreshRankOnDateChange) refreshRank();
        }

        function onVisibilityChange() {
            if (document.visibilityState === 'visible') {
                void refresh();
            } else {
                request?.abort();
                setOpen(false);
                setAutoClosePaused(false);
            }
        }

        function onPageShow(event: PageTransitionEvent) {
            if (event.persisted) void refresh();
        }

        const removeNavigateListener = router.on('navigate', (event) => {
            if (refreshingRank.current) return;

            const nextEligible = isParticipant(event.detail.page.props.auth);
            if (!nextEligible) {
                request?.abort();
                eligible = false;
                clearReleaseTimer();
                lastAutoOpenedKey.current = null;
                setActivities([]);
                setQuiz(null);
                setAnswerResult(null);
                setOpen(false);
                setAutoClosePaused(false);
            } else if (!eligible) {
                eligible = true;
                void refresh();
            } else {
                setOpen(false);
            }
        });

        document.addEventListener('visibilitychange', onVisibilityChange);
        window.addEventListener('pageshow', onPageShow);
        void refresh();
        return () => {
            request?.abort();
            if (midnightTimer !== null) window.clearTimeout(midnightTimer);
            clearReleaseTimer();
            removeNavigateListener();
            document.removeEventListener(
                'visibilitychange',
                onVisibilityChange,
            );
            window.removeEventListener('pageshow', onPageShow);
        };
    }, []);

    async function submitAnswer(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!quiz?.question) {
            setMessage('Pertanyaan kuis tidak tersedia. Muat ulang halaman.');
            return;
        }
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
                body: JSON.stringify({
                    question_id: quiz.question.id,
                    answer,
                }),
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
                !isQuizState(payload.quiz) ||
                !('result' in payload) ||
                !isQuizAnswerResult(payload.result)
            ) {
                throw new Error('Data kuis tidak valid.');
            }

            setQuiz(payload.quiz);
            setAnswerResult(payload.result);
            setAnswer('');
            setMessage('');
            window.setTimeout(() => setAnswerResult(null), 1200);
            if (payload.quiz.completed) {
                setAutoClosePaused(false);
                setOpen(false);
            }
            if (payload.quiz.completed) refreshRank();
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

    return (
        <>
        <Dialog
            open={open}
            onOpenChange={(nextOpen) => {
                setOpen(nextOpen);
                if (!nextOpen) setAutoClosePaused(false);
            }}
        >
            <DialogContent
                className="current-activity-modal quiz-popup"
                overlayClassName="!bg-transparent"
            >
                <p className="trip-overline">SAAT INI · WIB</p>
                <DialogTitle className="current-activity-title">
                    Acara sedang berlangsung
                </DialogTitle>
                <DialogDescription className="current-activity-description">
                    {activities.length
                        ? 'Berikut kegiatan sesuai jadwal saat ini.'
                        : 'Belum ada acara yang sedang berlangsung saat ini.'}
                </DialogDescription>
                {activities.length > 0 && (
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
                )}
                <div
                    className={
                        activities.length > 0
                            ? 'current-activity-quiz'
                            : undefined
                    }
                >
                    <DailyQuizContent
                        quiz={quiz}
                        answer={answer}
                        result={answerResult}
                        submitting={submitting}
                        message={message}
                        onAnswerChange={setAnswer}
                        onInteraction={() => setAutoClosePaused(true)}
                        onSubmit={submitAnswer}
                        onOpenLeaderboard={() => {
                            setOpen(false);
                            router.visit('/dashboard#quiz-leaderboard');
                        }}
                    />
                </div>
            </DialogContent>
        </Dialog>
        {!open &&
            quiz?.ready &&
            !quiz.completed &&
            quiz.question !== null && (
                <button
                    className="quiz-reopen-button"
                    type="button"
                    onClick={() => {
                        setAutoClosePaused(true);
                        setOpen(true);
                    }}
                >
                    Buka kuis · {quiz.answeredCount}/{quiz.totalQuestions}
                </button>
            )}
        </>
    );
}
