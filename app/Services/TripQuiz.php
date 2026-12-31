<?php

namespace App\Services;

use App\Models\Trip;
use App\Models\TripQuizAttempt;
use App\Models\TripQuizQuestion;
use App\Models\TripQuizUserDailyQuestion;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

/**
 * @phpstan-type QuizSnapshot array{
 *     date: string,
 *     question: array{id: int<0, max>, question: string, type: string, difficulty: string, points: int, options: array<string, string>|null}|null,
 *     attempt: array{isCorrect: bool, score: int<0, max>}|null,
 *     questionNumber: int|null,
 *     answeredCount: int,
 *     totalQuestions: int,
 *     releasedQuestionCount: int,
 *     nextReleaseLabel: string|null,
 *     nextReleaseAt: string|null,
 *     ready: bool,
 *     completed: bool,
 *     myScore: int,
 *     myRank: int|null,
 *     todayCorrectCount: int,
 *     todayWrongCount: int,
 *     todayScore: int,
 *     totalCorrectCount: int,
 *     totalWrongCount: int,
 *     totalScore: int,
 *     leaderboard: list<array{rank: int, name: string, score: int}>
 * }
 */
class TripQuiz
{
    public const DAILY_QUESTION_COUNT = 14;

    private const RELEASE_HOURS = [7, 9, 11, 13, 15, 17, 19];

    private const QUESTIONS_PER_RELEASE = 2;

    public const MIN_ACTIVE_QUESTION_POOL = 50;

    /**
     * @return QuizSnapshot
     */
    public function snapshot(Trip $trip, User $user): array
    {
        $now = CarbonImmutable::now('Asia/Jakarta');
        $date = $this->quizDate($now);
        if (
            ! $this->isQuizActive($trip, $now->toDateString())
            || ! $this->isQuizActive($trip, $date)
        ) {
            return $this->formatState($trip, $user, $date, null, null, null, 0, false, false);
        }

        $assignments = $this->dailyQuestions($trip, $user, $date);
        $attempts = $this->attemptsForAssignments($trip, $user, $date, $assignments);
        $ready = $assignments->count() === self::DAILY_QUESTION_COUNT;
        $releasedCount = $ready ? $this->releasedQuestionCount($now) : 0;
        $current = $assignments
            ->filter(fn (TripQuizUserDailyQuestion $assignment): bool => (int) $assignment->position <= $releasedCount
                && ! $attempts->has($assignment->question_id))
            ->first();
        $answeredCount = $attempts->count();
        $completed = $ready && $answeredCount === self::DAILY_QUESTION_COUNT;

        return $this->formatState(
            $trip,
            $user,
            $date,
            $current?->question,
            null,
            $current ? (int) $current->position : null,
            $answeredCount,
            $ready,
            $completed,
        );
    }

    /**
     * @return list<array{rank: int, name: string, score: int}>
     */
    public function leaderboard(Trip $trip): array
    {
        $now = CarbonImmutable::now('Asia/Jakarta');
        if (! $this->isQuizActive($trip, $now->toDateString())) {
            return [];
        }

        return $this->formatLeaderboard($this->ranking($trip));
    }

    /**
     * @return array{
     *     result: array{isCorrect: bool, score: int, alreadyAnswered: bool, correctAnswer: string|null, answerIsPrivate: bool},
     *     quiz: QuizSnapshot
     * }
     */
    public function answer(Trip $trip, User $user, int $questionId, string $answer): array
    {
        $now = CarbonImmutable::now('Asia/Jakarta');
        $calendarDate = $now->toDateString();
        $date = $this->quizDate($now);
        if (! $this->hasStarted($trip, $calendarDate)) {
            abort(409, 'Kuis belum dimulai sampai hari pertama perjalanan.');
        }
        if ($this->hasEnded($trip, $calendarDate)) {
            abort(409, 'Kuis sudah berakhir karena perjalanan telah selesai.');
        }
        if (! $this->isQuizActive($trip, $date)) {
            abort(409, 'Kuis baru tersedia mulai pukul 07.00 pada hari pertama perjalanan.');
        }

        $assignments = $this->dailyQuestions($trip, $user, $date);
        if ($assignments->count() !== self::DAILY_QUESTION_COUNT) {
            abort(409, 'Kuis hari ini belum tersedia. Admin perlu menambahkan 50 pertanyaan aktif.');
        }

        $assignment = $assignments->first(
            fn (TripQuizUserDailyQuestion $entry): bool => $entry->question_id === $questionId,
        );
        if ($assignment === null) {
            abort(409, 'Pertanyaan ini bukan bagian dari kuis harianmu.');
        }

        $attempts = $this->attemptsForAssignments($trip, $user, $date, $assignments);
        $releasedCount = $this->releasedQuestionCount($now);
        $existingAttempt = $attempts->get($questionId);
        if ($existingAttempt instanceof TripQuizAttempt) {
            $next = $assignments
                ->filter(fn (TripQuizUserDailyQuestion $entry): bool => (int) $entry->position <= $releasedCount
                    && ! $attempts->has($entry->question_id))
                ->first();

            return [
                'result' => [
                    'isCorrect' => $existingAttempt->is_correct,
                    'score' => $existingAttempt->score,
                    'alreadyAnswered' => true,
                    'correctAnswer' => $existingAttempt->is_correct
                        ? null
                        : $this->correctAnswerFor($assignment->question),
                    'answerIsPrivate' => $assignment->question->submitted_by_user_id !== null,
                ],
                'quiz' => $this->formatState(
                    $trip,
                    $user,
                    $date,
                    $next?->question,
                    null,
                    $next ? (int) $next->position : null,
                    $attempts->count(),
                    true,
                    $attempts->count() === self::DAILY_QUESTION_COUNT,
                ),
            ];
        }

        $current = $assignments
            ->filter(fn (TripQuizUserDailyQuestion $entry): bool => (int) $entry->position <= $releasedCount
                && ! $attempts->has($entry->question_id))
            ->first();
        if ($current === null || $current->question_id !== $questionId) {
            abort(409, 'Jawab pertanyaan yang sedang ditampilkan terlebih dahulu.');
        }

        $question = $assignment->question;
        $normalized = $question->answer_hash_format === 'legacy-participant'
            ? $this->normalizeLegacyParticipantAnswer($answer)
            : $this->normalizeAnswer($answer);
        $isCorrect = Hash::check($normalized, $question->answer_hash);
        $score = $isCorrect ? $this->pointsForDifficulty($question->difficulty) : 0;
        $inserted = DB::table('trip_quiz_attempts')->insertOrIgnore([
            'trip_id' => $trip->id,
            'question_id' => $question->id,
            'user_id' => $user->id,
            'quiz_date' => $date,
            'is_correct' => $isCorrect,
            'score' => $score,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        $attempt = TripQuizAttempt::query()
            ->where('trip_id', $trip->id)
            ->where('user_id', $user->id)
            ->where('quiz_date', $date)
            ->where('question_id', $questionId)
            ->firstOrFail();
        $attempts = $this->attemptsForAssignments($trip, $user, $date, $assignments);
        $answeredCount = $attempts->count();
        $next = $assignments
            ->filter(fn (TripQuizUserDailyQuestion $entry): bool => (int) $entry->position <= $releasedCount
                && ! $attempts->has($entry->question_id))
            ->first();

        return [
            'result' => [
                'isCorrect' => $attempt->is_correct,
                'score' => $attempt->score,
                'alreadyAnswered' => $inserted === 0,
                'correctAnswer' => $attempt->is_correct
                    ? null
                    : $this->correctAnswerFor($question),
                'answerIsPrivate' => $question->submitted_by_user_id !== null,
            ],
            'quiz' => $this->formatState(
                $trip,
                $user,
                $date,
                $next?->question,
                null,
                $next ? (int) $next->position : null,
                $answeredCount,
                true,
                $answeredCount === self::DAILY_QUESTION_COUNT,
            ),
        ];
    }

    /**
     * @return Collection<int, TripQuizUserDailyQuestion>
     */
    private function dailyQuestions(Trip $trip, User $user, string $date): Collection
    {
        return DB::transaction(function () use ($trip, $user, $date): Collection {
            User::query()->whereKey($user->id)->lockForUpdate()->firstOrFail();

            $query = fn () => TripQuizUserDailyQuestion::query()
                ->where('trip_id', $trip->id)
                ->where('user_id', $user->id)
                ->where('quiz_date', $date)
                ->with('question')
                ->orderBy('position');

            $assignments = $query()->get();
            $ownQuestionAssignments = $assignments->filter(
                fn (TripQuizUserDailyQuestion $assignment): bool => $assignment->question?->submitted_by_user_id === $user->id,
            );
            if ($ownQuestionAssignments->isNotEmpty()) {
                TripQuizUserDailyQuestion::query()
                    ->whereIn('id', $ownQuestionAssignments->modelKeys())
                    ->delete();
                $assignments = $query()->get();
            }

            if ($assignments->count() === self::DAILY_QUESTION_COUNT) {
                return $assignments;
            }

            $activeQuestions = TripQuizQuestion::query()
                ->where('trip_id', $trip->id)
                ->where('is_active', true);
            if ($activeQuestions->count() < self::MIN_ACTIVE_QUESTION_POOL) {
                return collect();
            }

            if ($assignments->isEmpty()) {
                $legacyAttempt = TripQuizAttempt::query()
                    ->where('trip_id', $trip->id)
                    ->where('user_id', $user->id)
                    ->where('quiz_date', $date)
                    ->orderBy('id')
                    ->first();

                if ($legacyAttempt !== null) {
                    TripQuizUserDailyQuestion::query()->create([
                        'trip_id' => $trip->id,
                        'user_id' => $user->id,
                        'question_id' => $legacyAttempt->question_id,
                        'quiz_date' => $date,
                        'position' => 1,
                    ]);
                    $assignments = $query()->get();
                }
            }

            $usedQuestionIds = $assignments->pluck('question_id')->all();
            $usedPositions = $assignments->pluck('position')->map(fn ($position): int => (int) $position)->all();
            $missingPositions = array_values(array_diff(
                range(1, self::DAILY_QUESTION_COUNT),
                $usedPositions,
            ));

            if ($missingPositions !== []) {
                $questionIds = $this->selectDailyQuestionIds(
                    $trip,
                    $user,
                    $usedQuestionIds,
                    count($missingPositions),
                );
                if (count($questionIds) !== count($missingPositions)) {
                    return collect();
                }

                foreach ($missingPositions as $index => $position) {
                    TripQuizUserDailyQuestion::query()->create([
                        'trip_id' => $trip->id,
                        'user_id' => $user->id,
                        'question_id' => $questionIds[$index],
                        'quiz_date' => $date,
                        'position' => $position,
                    ]);
                }
            }

            return $query()->get();
        });
    }

    /**
     * @param  list<int>  $usedQuestionIds
     * @return list<int>
     */
    private function selectDailyQuestionIds(Trip $trip, User $user, array $usedQuestionIds, int $count): array
    {
        $participantIds = TripQuizQuestion::query()
            ->where('trip_id', $trip->id)
            ->where('is_active', true)
            ->whereNotNull('submitted_by_user_id')
            ->where('submitted_by_user_id', '!=', $user->id)
            ->whereNotIn('id', $usedQuestionIds)
            ->inRandomOrder()
            ->limit($count)
            ->pluck('id')
            ->map(fn ($id): int => (int) $id)
            ->all();
        $adminIds = TripQuizQuestion::query()
            ->where('trip_id', $trip->id)
            ->where('is_active', true)
            ->whereNull('submitted_by_user_id')
            ->whereNotIn('id', $usedQuestionIds)
            ->inRandomOrder()
            ->limit($count)
            ->pluck('id')
            ->map(fn ($id): int => (int) $id)
            ->all();

        $participantQuota = intdiv($count + 1, 2);
        $adminQuota = intdiv($count, 2);
        $participantPriority = array_slice($participantIds, 0, $participantQuota);
        $adminPriority = array_slice($adminIds, 0, $adminQuota);
        $selected = [];

        for ($index = 0; $index < max(count($participantPriority), count($adminPriority)); $index++) {
            if (isset($participantPriority[$index])) {
                $selected[] = $participantPriority[$index];
            }
            if (isset($adminPriority[$index])) {
                $selected[] = $adminPriority[$index];
            }
        }

        $additional = array_merge(
            array_slice($participantIds, count($participantPriority)),
            array_slice($adminIds, count($adminPriority)),
        );

        return array_merge($selected, array_slice($additional, 0, $count - count($selected)));
    }

    /**
     * @param  Collection<int, TripQuizUserDailyQuestion>  $assignments
     * @return Collection<int, TripQuizAttempt>
     */
    private function attemptsForAssignments(Trip $trip, User $user, string $date, Collection $assignments): Collection
    {
        if ($assignments->isEmpty()) {
            return collect();
        }

        return TripQuizAttempt::query()
            ->where('trip_id', $trip->id)
            ->where('user_id', $user->id)
            ->where('quiz_date', $date)
            ->whereIn('question_id', $assignments->pluck('question_id'))
            ->get()
            ->keyBy('question_id');
    }

    /**
     * @return QuizSnapshot
     */
    private function formatState(
        Trip $trip,
        User $user,
        string $date,
        ?TripQuizQuestion $question,
        ?TripQuizAttempt $attempt,
        ?int $questionNumber,
        int $answeredCount,
        bool $ready,
        bool $completed,
    ): array {
        $now = CarbonImmutable::now('Asia/Jakarta');
        $quizStarted = $this->isQuizActive($trip, $now->toDateString())
            && $this->isQuizActive($trip, $date);
        $nextReleaseAt = $this->nextReleaseAt($trip, $now);
        $ranking = $this->ranking($trip);
        $userRank = $quizStarted
            ? $ranking->search(fn (array $row): bool => $row['user_id'] === $user->id)
            : false;
        $quizStats = DB::table('trip_quiz_attempts')
            ->where('trip_id', $trip->id)
            ->where('user_id', $user->id)
            ->whereBetween('quiz_date', [
                $trip->start_date->toDateString(),
                $date,
            ])
            ->selectRaw('COUNT(*) as answered_count')
            ->selectRaw('SUM(CASE WHEN quiz_date = ? AND is_correct = 1 THEN 1 ELSE 0 END) as today_correct_count', [$date])
            ->selectRaw('SUM(CASE WHEN quiz_date = ? AND is_correct = 0 THEN 1 ELSE 0 END) as today_wrong_count', [$date])
            ->selectRaw('COALESCE(SUM(CASE WHEN quiz_date = ? THEN score ELSE 0 END), 0) as today_score', [$date])
            ->selectRaw('SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END) as total_correct_count')
            ->selectRaw('SUM(CASE WHEN is_correct = 0 THEN 1 ELSE 0 END) as total_wrong_count')
            ->selectRaw('COALESCE(SUM(score), 0) as total_score')
            ->first();

        return [
            'date' => $date,
            'question' => $question ? [
                'id' => $question->id,
                'question' => $question->question,
                'type' => $question->type,
                'difficulty' => $question->difficulty,
                'points' => $this->pointsForDifficulty($question->difficulty),
                'options' => $question->options,
            ] : null,
            'attempt' => $attempt ? [
                'isCorrect' => $attempt->is_correct,
                'score' => $attempt->score,
            ] : null,
            'questionNumber' => $questionNumber,
            'answeredCount' => $answeredCount,
            'totalQuestions' => self::DAILY_QUESTION_COUNT,
            'releasedQuestionCount' => $quizStarted ? $this->releasedQuestionCount($now) : 0,
            'nextReleaseLabel' => $this->nextReleaseLabel($nextReleaseAt, $now),
            'nextReleaseAt' => $nextReleaseAt?->toIso8601String(),
            'ready' => $ready,
            'completed' => $completed,
            'myScore' => $userRank === false ? 0 : $ranking[$userRank]['score'],
            'myRank' => $userRank === false ? null : $userRank + 1,
            'todayCorrectCount' => (int) ($quizStats->today_correct_count ?? 0),
            'todayWrongCount' => (int) ($quizStats->today_wrong_count ?? 0),
            'todayScore' => (int) ($quizStats->today_score ?? 0),
            'totalCorrectCount' => (int) ($quizStats->total_correct_count ?? 0),
            'totalWrongCount' => (int) ($quizStats->total_wrong_count ?? 0),
            'totalScore' => (int) ($quizStats->total_score ?? 0),
            'leaderboard' => $quizStarted ? $this->formatLeaderboard($ranking) : [],
        ];
    }

    /**
     * @return Collection<int, array{user_id: int, name: string, score: int}>
     */
    private function ranking(Trip $trip): Collection
    {
        return DB::table('trip_quiz_attempts')
            ->join('users', 'users.id', '=', 'trip_quiz_attempts.user_id')
            ->where('trip_quiz_attempts.trip_id', $trip->id)
            ->where('users.is_active', true)
            ->whereNull('users.deleted_at')
            ->selectRaw('users.id as user_id, users.name, SUM(trip_quiz_attempts.score) as score')
            ->groupBy('users.id', 'users.name')
            ->orderByDesc('score')
            ->orderBy('users.name')
            ->get()
            ->map(fn (object $row): array => [
                'user_id' => (int) $row->user_id,
                'name' => (string) $row->name,
                'score' => (int) $row->score,
            ]);
    }

    /**
     * @param  Collection<int, array{user_id: int, name: string, score: int}>  $ranking
     * @return list<array{rank: int, name: string, score: int}>
     */
    private function formatLeaderboard(Collection $ranking): array
    {
        return array_values($ranking->take(10)->map(
            fn (array $row, int $index): array => [
                'rank' => $index + 1,
                'name' => $row['name'],
                'score' => $row['score'],
            ],
        )->all());
    }

    private function correctAnswerFor(TripQuizQuestion $question): ?string
    {
        if ($question->submitted_by_user_id !== null) {
            return null;
        }

        if ($question->correct_answer !== null) {
            if ($question->type !== 'multiple_choice') {
                return $question->correct_answer;
            }

            $key = strtoupper($question->correct_answer);
            $option = $question->options[$key] ?? null;

            return is_string($option) ? "{$key}. {$option}" : $key;
        }

        if ($question->type !== 'multiple_choice') {
            return null;
        }

        foreach ($question->options ?? [] as $key => $option) {
            if (
                Hash::check($this->normalizeAnswer((string) $key), $question->answer_hash)
            ) {
                return strtoupper((string) $key).'. '.$option;
            }
        }

        return null;
    }

    private function normalizeAnswer(string $answer): string
    {
        $normalized = preg_replace('/[\s\p{Z}]+/u', '', mb_strtolower($answer));
        if ($normalized === null) {
            throw new \InvalidArgumentException('Jawaban harus berupa teks UTF-8 yang valid.');
        }

        return hash('sha256', $normalized);
    }

    private function normalizeLegacyParticipantAnswer(string $answer): string
    {
        $normalized = preg_replace('/\s+/u', ' ', trim($answer));
        if ($normalized === null) {
            throw new \InvalidArgumentException('Jawaban harus berupa teks UTF-8 yang valid.');
        }

        return mb_strtolower($normalized);
    }

    private function pointsForDifficulty(string $difficulty): int
    {
        return match ($difficulty) {
            'medium' => 100,
            'hard' => 150,
            default => 50,
        };
    }

    private function hasStarted(Trip $trip, string $date): bool
    {
        return $date >= $trip->start_date->toDateString();
    }

    private function hasEnded(Trip $trip, string $date): bool
    {
        return $date > $trip->end_date->toDateString();
    }

    private function isQuizActive(Trip $trip, string $date): bool
    {
        return $this->hasStarted($trip, $date) && ! $this->hasEnded($trip, $date);
    }

    private function releasedQuestionCount(CarbonImmutable $now): int
    {
        if ($now->hour < self::RELEASE_HOURS[0]) {
            return self::DAILY_QUESTION_COUNT;
        }

        $released = 0;

        foreach (self::RELEASE_HOURS as $hour) {
            if ($now->hour >= $hour) {
                $released += self::QUESTIONS_PER_RELEASE;
            }
        }

        return $released;
    }

    private function nextReleaseAt(Trip $trip, CarbonImmutable $now): ?CarbonImmutable
    {
        $date = $now->toDateString() < $trip->start_date->toDateString()
            ? $trip->start_date->toDateString()
            : $now->toDateString();
        $lastDate = $trip->end_date->toDateString();

        while ($date <= $lastDate) {
            foreach (self::RELEASE_HOURS as $hour) {
                $release = CarbonImmutable::parse($date, 'Asia/Jakarta')->setTime($hour, 0);
                if ($release->greaterThan($now)) {
                    return $release;
                }
            }

            $date = CarbonImmutable::parse($date, 'Asia/Jakarta')->addDay()->toDateString();
        }

        return null;
    }

    private function nextReleaseLabel(?CarbonImmutable $nextReleaseAt, CarbonImmutable $now): ?string
    {
        if ($nextReleaseAt === null) {
            return null;
        }

        $daysAway = (int) $now->startOfDay()->diffInDays($nextReleaseAt->startOfDay());
        $prefix = match ($daysAway) {
            0 => '',
            1 => 'Besok, ',
            default => $nextReleaseAt->format('d/m').' ',
        };

        return $prefix.$nextReleaseAt->format('H.i').' WIB';
    }

    private function quizDate(CarbonImmutable $now): string
    {
        return $now->hour < self::RELEASE_HOURS[0]
            ? $now->subDay()->toDateString()
            : $now->toDateString();
    }
}
