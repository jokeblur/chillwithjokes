import { Frown, PartyPopper, Trophy } from 'lucide-react';
import type { FormEvent } from 'react';
import '../../css/trip-quiz.css';

export type QuizState = {
    date: string;
    question: {
        id: number;
        question: string;
        type: 'essay' | 'multiple_choice';
        difficulty: 'easy' | 'medium' | 'hard';
        points: number;
        options: Record<string, string> | null;
    } | null;
    attempt: { isCorrect: boolean; score: number } | null;
    questionNumber: number | null;
    answeredCount: number;
    totalQuestions: number;
    releasedQuestionCount: number;
    nextReleaseLabel: string | null;
    nextReleaseAt: string | null;
    ready: boolean;
    completed: boolean;
    myScore: number;
    myRank: number | null;
    todayCorrectCount: number;
    todayWrongCount: number;
    todayScore: number;
    leaderboard: { rank: number; name: string; score: number }[];
};

export type QuizAnswerResult = {
    isCorrect: boolean;
    score: number;
    alreadyAnswered: boolean;
    correctAnswer: string | null;
    answerIsPrivate: boolean;
};

export function isQuizAnswerResult(value: unknown): value is QuizAnswerResult {
    return (
        typeof value === 'object' &&
        value !== null &&
        'isCorrect' in value &&
        typeof value.isCorrect === 'boolean' &&
        'score' in value &&
        typeof value.score === 'number' &&
        'alreadyAnswered' in value &&
        typeof value.alreadyAnswered === 'boolean' &&
        'correctAnswer' in value &&
        (value.correctAnswer === null ||
            typeof value.correctAnswer === 'string') &&
        'answerIsPrivate' in value &&
        typeof value.answerIsPrivate === 'boolean'
    );
}

export function isQuizState(value: unknown): value is QuizState {
    if (typeof value !== 'object' || value === null) return false;
    if (
        !('date' in value) ||
        typeof value.date !== 'string' ||
        !('question' in value) ||
        !('attempt' in value) ||
        !('questionNumber' in value) ||
        !(
            value.questionNumber === null ||
            typeof value.questionNumber === 'number'
        ) ||
        !('answeredCount' in value) ||
        typeof value.answeredCount !== 'number' ||
        !('totalQuestions' in value) ||
        typeof value.totalQuestions !== 'number' ||
        !('releasedQuestionCount' in value) ||
        typeof value.releasedQuestionCount !== 'number' ||
        !('nextReleaseLabel' in value) ||
        (value.nextReleaseLabel !== null &&
            typeof value.nextReleaseLabel !== 'string') ||
        !('nextReleaseAt' in value) ||
        (value.nextReleaseAt !== null &&
            (typeof value.nextReleaseAt !== 'string' ||
                !Number.isFinite(Date.parse(value.nextReleaseAt)))) ||
        !('ready' in value) ||
        typeof value.ready !== 'boolean' ||
        !('completed' in value) ||
        typeof value.completed !== 'boolean' ||
        !('myScore' in value) ||
        typeof value.myScore !== 'number' ||
        !('myRank' in value) ||
        (value.myRank !== null && typeof value.myRank !== 'number') ||
        !('todayCorrectCount' in value) ||
        typeof value.todayCorrectCount !== 'number' ||
        !('todayWrongCount' in value) ||
        typeof value.todayWrongCount !== 'number' ||
        !('todayScore' in value) ||
        typeof value.todayScore !== 'number' ||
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
            typeof value.question.question === 'string' &&
            'type' in value.question &&
            (value.question.type === 'essay' ||
                value.question.type === 'multiple_choice') &&
            'difficulty' in value.question &&
            (value.question.difficulty === 'easy' ||
                value.question.difficulty === 'medium' ||
                value.question.difficulty === 'hard') &&
            'points' in value.question &&
            typeof value.question.points === 'number' &&
            'options' in value.question &&
            (value.question.options === null ||
                (typeof value.question.options === 'object' &&
                    value.question.options !== null &&
                    Object.values(value.question.options).every(
                        (option) => typeof option === 'string',
                    ))));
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

export function DailyQuizContent({
    quiz,
    answer,
    result,
    submitting,
    message,
    onAnswerChange,
    onInteraction,
    onSubmit,
    onOpenLeaderboard,
}: {
    quiz: QuizState | null;
    answer: string;
    result: QuizAnswerResult | null;
    submitting: boolean;
    message: string;
    onAnswerChange: (answer: string) => void;
    onInteraction: () => void;
    onSubmit: (event: FormEvent<HTMLFormElement>) => void;
    onOpenLeaderboard: () => void;
}) {
    if (!quiz?.ready || (!quiz.question && !quiz.completed)) return null;

    return (
        <section
            className="daily-quiz-section"
            onFocusCapture={onInteraction}
            onPointerDownCapture={onInteraction}
        >
            <p className="trip-overline">
                {quiz.question
                    ? `SOAL ${quiz.questionNumber}/${quiz.totalQuestions} · ${quiz.question.points} POIN`
                    : 'TANTANGAN HARIAN SELESAI'}
            </p>
            <h2 className="quiz-popup-title">Kuis perjalanan hari ini</h2>
            <p className="quiz-popup-description">
                {quiz.question
                    ? 'Dua soal baru muncul setiap 2 jam mulai 07.00 sampai 19.00. Soal belum dijawab tetap menumpuk dan hangus pukul 07.00 hari berikutnya.'
                    : 'Pertanyaan harianmu hari ini sudah habis. Sampai besok!'}
            </p>
            <div
                className="quiz-quota-summary"
                aria-label="Ringkasan jatah kuis"
            >
                <p>
                    Kamu sudah menjawab{' '}
                    <strong>
                        {quiz.answeredCount}/{quiz.totalQuestions}
                    </strong>{' '}
                    pertanyaan.
                </p>
                <p>
                    Jatah pertanyaanmu:{' '}
                    <strong>
                        {Math.max(quiz.totalQuestions - quiz.answeredCount, 0)}
                    </strong>
                </p>
                <p>
                    Pertanyaan akan muncul pada:{' '}
                    <strong>
                        {quiz.nextReleaseLabel ?? 'Tidak ada jadwal berikutnya'}
                    </strong>
                </p>
            </div>
            <div
                className="quiz-personal-report"
                aria-label="Rapor kuis hari ini"
            >
                <div className="quiz-personal-report-title">
                    Rapor kuis hari ini
                </div>
                <div className="quiz-personal-report-grid">
                    <span>
                        <strong>{quiz.todayCorrectCount}</strong>Benar
                    </span>
                    <span>
                        <strong>{quiz.todayWrongCount}</strong>Salah
                    </span>
                    <span>
                        <strong>{quiz.todayScore}</strong>Poin hari ini
                    </span>
                    <span>
                        <strong>{quiz.myRank ?? '-'}</strong>Peringkat
                    </span>
                </div>
            </div>
            {quiz.question ? (
                <>
                    {!result && (
                        <h3 className="quiz-popup-question">
                            {quiz.question.question}
                        </h3>
                    )}
                    {result ? (
                        <div
                            className={`quiz-answer-feedback ${result.isCorrect ? 'quiz-answer-feedback-correct' : 'quiz-answer-feedback-incorrect'}`}
                            role="status"
                        >
                            <span
                                className="quiz-answer-result-icon"
                                aria-hidden="true"
                            >
                                {result.isCorrect ? (
                                    <PartyPopper size={22} />
                                ) : (
                                    <Frown size={22} />
                                )}
                            </span>
                            <div>
                                <h3>
                                    {result.isCorrect
                                        ? 'Hore, kamu berhasil menjawab dengan benar!'
                                        : 'Maaf, kamu salah.'}
                                </h3>
                                <p>
                                    {result.isCorrect
                                        ? `Kamu mendapatkan ${result.score} poin.`
                                        : result.answerIsPrivate
                                          ? 'Jawaban untuk soal ini tetap rahasia.'
                                          : `Jawaban yang benar adalah: ${result.correctAnswer ?? 'Belum tersedia untuk soal lama. Admin perlu memperbarui jawaban soal ini.'}`}
                                </p>
                            </div>
                            <div
                                className={
                                    result.isCorrect
                                        ? 'quiz-celebration-confetti'
                                        : 'quiz-sad-rain'
                                }
                                aria-hidden="true"
                            >
                                {result.isCorrect ? (
                                    <>
                                        <span>✦</span>
                                        <span>✧</span>
                                        <span>✦</span>
                                        <span>✧</span>
                                        <span>✦</span>
                                    </>
                                ) : (
                                    <>
                                        <span>·</span>
                                        <span>·</span>
                                        <span>·</span>
                                    </>
                                )}
                            </div>
                        </div>
                    ) : quiz.attempt ? (
                        <p
                            className={`quiz-result ${quiz.attempt.isCorrect ? 'quiz-result-correct' : 'quiz-result-incorrect'}`}
                            role="status"
                        >
                            {quiz.attempt.isCorrect
                                ? `Jawabanmu benar! +${quiz.attempt.score} poin.`
                                : 'Jawabanmu belum tepat. Kesempatan untuk soal ini sudah digunakan.'}
                        </p>
                    ) : (
                        <form className="quiz-answer-form" onSubmit={onSubmit}>
                            {quiz.question.type === 'essay' && (
                                <label htmlFor="daily-quiz-popup-answer">
                                    Jawaban kamu
                                </label>
                            )}
                            {quiz.question.type === 'multiple_choice' &&
                            quiz.question.options ? (
                                <fieldset className="quiz-choice-list">
                                    <legend>Pilih jawaban</legend>
                                    {Object.entries(quiz.question.options).map(
                                        ([key, option]) => (
                                            <label
                                                className={`quiz-choice ${answer === key ? 'quiz-choice-selected' : ''}`}
                                                key={key}
                                            >
                                                <input
                                                    type="radio"
                                                    name="daily-quiz-answer"
                                                    value={key}
                                                    checked={answer === key}
                                                    onChange={() =>
                                                        onAnswerChange(key)
                                                    }
                                                    required
                                                />
                                                <span>
                                                    <strong>{key}.</strong>{' '}
                                                    {option}
                                                </span>
                                            </label>
                                        ),
                                    )}
                                </fieldset>
                            ) : (
                                <input
                                    id="daily-quiz-popup-answer"
                                    value={answer}
                                    onChange={(event) =>
                                        onAnswerChange(event.target.value)
                                    }
                                    maxLength={200}
                                    autoComplete="off"
                                    required
                                />
                            )}
                            <button
                                className="quiz-submit"
                                disabled={submitting}
                            >
                                {submitting ? 'Mengirim…' : 'Kirim jawaban'}
                            </button>
                        </form>
                    )}
                </>
            ) : (
                <h3 className="quiz-popup-question">
                    Pertanyaan harianmu hari ini sudah habis. Terima kasih sudah
                    ikut!
                </h3>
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
                onClick={onOpenLeaderboard}
            >
                Lihat leaderboard di dashboard
            </button>
        </section>
    );
}
