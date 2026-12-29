<?php

namespace App\Services;

use App\Models\Trip;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

class UserRank
{
    /**
     * @return array{titles: list<string>, stars: int}
     */
    public function for(User $user): array
    {
        return $this->forUsers([$user])[$user->id] ?? $this->ordinaryRank();
    }

    /**
     * @param  iterable<User>  $users
     * @return array<int, array{titles: list<string>, stars: int}>
     */
    public function forUsers(iterable $users): array
    {
        $userIds = collect($users)
            ->map(fn (User $user): int => (int) $user->id)
            ->unique()
            ->values()
            ->all();

        if ($userIds === []) {
            return [];
        }

        $trip = Trip::query()->where('slug', 'trip-awal-tahun-2027')->first();
        if ($trip === null) {
            return array_fill_keys($userIds, $this->ordinaryRank());
        }

        $now = CarbonImmutable::now('Asia/Jakarta');
        $today = $now->toDateString();
        $quizDate = $now->hour < 7 ? $now->subDay()->toDateString() : $today;
        $tripStart = $trip->start_date->toDateString();
        $tripEnd = $trip->end_date->toDateString();
        $activityRows = DB::table('user_activity_days')
            ->whereIn('user_id', $userIds)
            ->selectRaw(
                'user_id, MAX(last_activity_at) AS last_activity_at,
                SUM(CASE WHEN active_date BETWEEN ? AND ? THEN 1 ELSE 0 END) AS active_days,
                MAX(CASE WHEN active_date < ? THEN 1 ELSE 0 END) AS active_before_trip,
                MAX(CASE WHEN active_date BETWEEN ? AND ? THEN 1 ELSE 0 END) AS active_during_trip',
                [$now->subDays(6)->toDateString(), $today, $tripStart, $tripStart, $tripEnd],
            )
            ->groupBy('user_id')
            ->get()
            ->keyBy('user_id');
        $rankProgress = DB::table('user_trip_rank_progress')
                ->where('trip_id', $trip->id)
                ->whereIn('user_id', $userIds)
                ->get(['user_id', 'packing_ready_at', 'jenius_unlocked_at'])
                ->keyBy('user_id');
        $photoCounts = $this->recentPhotoCounts($userIds, $trip, $now);
        $quizResults = $today >= $tripStart && $quizDate <= $tripEnd
            ? $this->dailyQuizResults($userIds, $trip, $quizDate)
            : [];
        $recentCutoff = $now->utc()->subHours(24);
        $ranks = [];
        $jeniusUnlocks = [];

        foreach ($userIds as $userId) {
            $activity = $activityRows->get($userId);
            $lastActivity = $activity !== null && $activity->last_activity_at !== null
                ? CarbonImmutable::parse($activity->last_activity_at, 'UTC')
                : null;
            $isActiveNow = $lastActivity !== null && $lastActivity->greaterThan($recentCutoff);
            $activeDays = $activity === null ? 0 : (int) $activity->active_days;
            $progress = $rankProgress->get($userId);
            $packingReady = $progress !== null && $progress->packing_ready_at !== null;
            $jeniusUnlocked = $progress !== null && $progress->jenius_unlocked_at !== null;
            $photoCount = $photoCounts[$userId] ?? 0;
            $quizResult = $quizResults[$userId] ?? null;
            $completedQuiz = $quizResult !== null
                && $quizResult['assigned_count'] === TripQuiz::DAILY_QUESTION_COUNT
                && $quizResult['answered_count'] === TripQuiz::DAILY_QUESTION_COUNT;
            $hasThreeStarTitle = ($packingReady && $isActiveNow) || $photoCount >= 4;

            if ($hasThreeStarTitle && ! $jeniusUnlocked) {
                $timestamp = $now->utc()->toDateTimeString();
                $jeniusUnlocks[] = [
                    'user_id' => $userId,
                    'trip_id' => $trip->id,
                    'jenius_unlocked_at' => $timestamp,
                    'created_at' => $timestamp,
                    'updated_at' => $timestamp,
                ];
            }

            if ($activeDays >= 6 && $packingReady && $photoCount >= 5) {
                $ranks[$userId] = ['titles' => ['Panglima Tempur'], 'stars' => 5];

                continue;
            }

            if ($completedQuiz && $jeniusUnlocked) {
                $ranks[$userId] = ['titles' => ['Si Paling Jenius'], 'stars' => 4];

                continue;
            }

            $titles = [];
            if ($packingReady && $isActiveNow) {
                $titles[] = 'Si Paling Aktif';
            }
            if ($photoCount >= 4) {
                $titles[] = 'Si Paling Eksis';
            }
            if ($titles !== []) {
                $ranks[$userId] = ['titles' => $titles, 'stars' => 3];

                continue;
            }

            if ($activity !== null
                && (int) $activity->active_before_trip > 0
                && (int) $activity->active_during_trip > 0) {
                $ranks[$userId] = ['titles' => ['Si Paling Mengerti'], 'stars' => 2];

                continue;
            }

            $ranks[$userId] = $this->ordinaryRank();
        }

        if ($jeniusUnlocks !== []) {
            DB::table('user_trip_rank_progress')->upsert(
                $jeniusUnlocks,
                ['user_id', 'trip_id'],
                ['jenius_unlocked_at', 'updated_at'],
            );
        }

        return $ranks;
    }

    public function recordPackingProgress(User $user, ?CarbonImmutable $now = null): void
    {
        $now ??= CarbonImmutable::now('Asia/Jakarta');
        $trip = Trip::query()->where('slug', 'trip-awal-tahun-2027')->first();
        if ($trip === null || $now->startOfDay()->greaterThanOrEqualTo(
            CarbonImmutable::parse($trip->start_date->toDateString(), 'Asia/Jakarta'),
        )) {
            return;
        }

        $alreadyReady = DB::table('user_trip_rank_progress')
            ->where('user_id', $user->id)
            ->where('trip_id', $trip->id)
            ->whereNotNull('packing_ready_at')
            ->exists();
        if ($alreadyReady) {
            return;
        }

        $totalItems = DB::table('packing_items')
            ->join('packing_categories', 'packing_categories.id', '=', 'packing_items.packing_category_id')
            ->where('packing_categories.trip_id', $trip->id)
            ->count();
        if ($totalItems === 0) {
            return;
        }

        $checkedItems = DB::table('personal_packing_checks')
            ->join('packing_items', 'packing_items.id', '=', 'personal_packing_checks.packing_item_id')
            ->join('packing_categories', 'packing_categories.id', '=', 'packing_items.packing_category_id')
            ->where('packing_categories.trip_id', $trip->id)
            ->where('personal_packing_checks.user_id', $user->id)
            ->where('personal_packing_checks.is_checked', true)
            ->count();
        if ($checkedItems * 100 < $totalItems * 80) {
            return;
        }

        $timestamp = $now->utc()->toDateTimeString();
        DB::table('user_trip_rank_progress')->upsert(
            [[
                'user_id' => $user->id,
                'trip_id' => $trip->id,
                'packing_ready_at' => $timestamp,
                'created_at' => $timestamp,
                'updated_at' => $timestamp,
            ]],
            ['user_id', 'trip_id'],
            ['packing_ready_at', 'updated_at'],
        );
    }

    /**
     * @param  array<int, int>  $userIds
     * @return array<int, int>
     */
    private function recentPhotoCounts(array $userIds, Trip $trip, CarbonImmutable $now): array
    {
        $cutoff = $now->utc()->subDays(30)->toDateTimeString();
        $counts = [];
        $posts = DB::table('galleries')
            ->join('trip_days', 'trip_days.id', '=', 'galleries.trip_day_id')
            ->where('trip_days.trip_id', $trip->id)
            ->whereIn('galleries.user_id', $userIds)
            ->where('galleries.created_at', '>=', $cutoff)
            ->groupBy('galleries.user_id')
            ->selectRaw('galleries.user_id, COUNT(*) AS photo_count')
            ->get();
        foreach ($posts as $row) {
            $counts[(int) $row->user_id] = (int) $row->photo_count;
        }

        $additionalImages = DB::table('gallery_images')
            ->join('galleries', 'galleries.id', '=', 'gallery_images.gallery_id')
            ->join('trip_days', 'trip_days.id', '=', 'galleries.trip_day_id')
            ->where('trip_days.trip_id', $trip->id)
            ->whereIn('galleries.user_id', $userIds)
            ->where('galleries.created_at', '>=', $cutoff)
            ->groupBy('galleries.user_id')
            ->selectRaw('galleries.user_id, COUNT(*) AS photo_count')
            ->get();
        foreach ($additionalImages as $row) {
            $userId = (int) $row->user_id;
            $counts[$userId] = ($counts[$userId] ?? 0) + (int) $row->photo_count;
        }

        return $counts;
    }

    /**
     * @param  array<int, int>  $userIds
     * @return array<int, array{assigned_count: int, answered_count: int}>
     */
    private function dailyQuizResults(array $userIds, Trip $trip, string $today): array
    {
        $rows = DB::table('trip_quiz_user_daily_questions as daily')
            ->leftJoin('trip_quiz_attempts as attempts', function ($join) {
                $join->on('attempts.trip_id', '=', 'daily.trip_id')
                    ->on('attempts.user_id', '=', 'daily.user_id')
                    ->on('attempts.question_id', '=', 'daily.question_id')
                    ->on('attempts.quiz_date', '=', 'daily.quiz_date');
            })
            ->where('daily.trip_id', $trip->id)
            ->where('daily.quiz_date', $today)
            ->whereIn('daily.user_id', $userIds)
            ->groupBy('daily.user_id')
            ->selectRaw('daily.user_id, COUNT(*) AS assigned_count, COUNT(attempts.id) AS answered_count')
            ->get();
        $results = [];
        foreach ($rows as $row) {
            $results[(int) $row->user_id] = [
                'assigned_count' => (int) $row->assigned_count,
                'answered_count' => (int) $row->answered_count,
            ];
        }

        return $results;
    }

    /**
     * @return array{titles: list<string>, stars: int}
     */
    private function ordinaryRank(): array
    {
        return ['titles' => ['Si Paling Jalan Jalan'], 'stars' => 1];
    }
}
