<?php

namespace App\Services;

use App\Models\Trip;
use App\Models\TripQuizAttempt;
use App\Models\TripQuizDailyQuestion;
use App\Models\TripQuizQuestion;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class TripQuiz
{
    /**
     * @return array{
     *     date: string,
     *     question: array{id: int<0, max>, question: string}|null,
     *     attempt: array{isCorrect: bool, score: int<0, max>}|null,
     *     myScore: int,
     *     myRank: int|null,
     *     leaderboard: list<array{rank: int, name: string, score: int}>
     * }
     */
    public function snapshot(Trip $trip, User $user): array
    {
        $date = CarbonImmutable::now('Asia/Jakarta')->toDateString();
        $question = $this->dailyQuestion($trip, $date);
        $attempt = TripQuizAttempt::query()
            ->where('trip_id', $trip->id)
            ->where('user_id', $user->id)
            ->whereDate('quiz_date', $date)
            ->first();
        $ranking = $this->ranking($trip);
        $userRank = $ranking->search(fn (array $row): bool => $row['user_id'] === $user->id);

        return [
            'date' => $date,
            'question' => $question ? [
                'id' => $question->id,
                'question' => $question->question,
            ] : null,
            'attempt' => $attempt ? [
                'isCorrect' => $attempt->is_correct,
                'score' => $attempt->score,
            ] : null,
            'myScore' => $userRank === false ? 0 : $ranking[$userRank]['score'],
            'myRank' => $userRank === false ? null : $userRank + 1,
            'leaderboard' => $this->formatLeaderboard($ranking),
        ];
    }

    /**
     * @return list<array{rank: int, name: string, score: int}>
     */
    public function leaderboard(Trip $trip): array
    {
        return $this->formatLeaderboard($this->ranking($trip));
    }

    /** @return array{isCorrect: bool, score: int, alreadyAnswered: bool} */
    public function answer(Trip $trip, User $user, string $answer): array
    {
        $date = CarbonImmutable::now('Asia/Jakarta')->toDateString();
        $question = $this->dailyQuestion($trip, $date);
        if ($question === null) {
            abort(409, 'Kuis hari ini belum tersedia.');
        }

        $normalized = $this->normalizeAnswer($answer);
        $isCorrect = Hash::check($normalized, $question->answer_hash);
        $score = $isCorrect ? 10 : 0;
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
            ->whereDate('quiz_date', $date)
            ->firstOrFail();

        return [
            'isCorrect' => $attempt->is_correct,
            'score' => $attempt->score,
            'alreadyAnswered' => $inserted === 0,
        ];
    }

    private function dailyQuestion(Trip $trip, string $date): ?TripQuizQuestion
    {
        $assignment = TripQuizDailyQuestion::query()
            ->where('trip_id', $trip->id)
            ->whereDate('quiz_date', $date)
            ->first();
        if ($assignment !== null) {
            return $assignment->question;
        }

        $questionId = TripQuizQuestion::query()
            ->where('trip_id', $trip->id)
            ->where('is_active', true)
            ->inRandomOrder()
            ->value('id');
        if ($questionId === null) {
            return null;
        }

        DB::table('trip_quiz_daily_questions')->insertOrIgnore([
            'trip_id' => $trip->id,
            'question_id' => $questionId,
            'quiz_date' => $date,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return TripQuizDailyQuestion::query()
            ->where('trip_id', $trip->id)
            ->whereDate('quiz_date', $date)
            ->firstOrFail()
            ->question;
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

    private function normalizeAnswer(string $answer): string
    {
        $normalized = preg_replace('/[\s\p{Z}]+/u', '', mb_strtolower($answer));
        if ($normalized === null) {
            throw new \InvalidArgumentException('Jawaban harus berupa teks UTF-8 yang valid.');
        }

        return hash('sha256', $normalized);
    }
}
