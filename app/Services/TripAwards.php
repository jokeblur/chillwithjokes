<?php

namespace App\Services;

use App\Models\Activity;
use App\Models\Trip;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

class TripAwards
{
    public function deadline(Trip $trip): ?CarbonImmutable
    {
        $activities = Activity::query()->whereHas('tripDay', fn ($query) => $query
            ->where('trip_id', $trip->id)->whereDate('date', $trip->end_date->toDateString()))
            ->get()->filter(fn ($activity) => $activity->name === 'Berangkat pulang');
        if ($activities->count() !== 1 || $activities->first()->start_time === null) {
            return null;
        }

        return CarbonImmutable::parse($trip->end_date->toDateString().' '.$activities->first()->start_time, 'Asia/Jakarta');
    }

    public function publishIfDue(Trip $trip): void
    {
        DB::transaction(function () use ($trip) {
            $trip = Trip::whereKey($trip->id)->lockForUpdate()->firstOrFail();
            if (DB::table('trip_award_announcements')->where('trip_id', $trip->id)->exists()) {
                return;
            }
            $deadline = $this->deadline($trip);
            if ($deadline === null || CarbonImmutable::now('Asia/Jakarta')->lt($deadline)) {
                return;
            }

            $participants = $trip->participants()->with('user')->orderBy('name')->orderBy('id')->get();
            $scores = [];
            foreach ($participants as $participant) {
                $user = $participant->user;
                $days = 0;
                $packing = 0;
                $gallery = 0;
                if ($user && $user->is_approved) {
                    $days = DB::table('trip_active_days')->where('trip_id', $trip->id)
                        ->where('user_id', $user->id)->where('created_at', '<', $deadline->utc())
                        ->count();
                    $packing = DB::table('personal_packing_checks')
                        ->join('packing_items', 'packing_items.id', '=', 'personal_packing_checks.packing_item_id')
                        ->join('packing_categories', 'packing_categories.id', '=', 'packing_items.packing_category_id')
                        ->where('packing_categories.trip_id', $trip->id)->where('personal_packing_checks.user_id', $user->id)
                        ->where('personal_packing_checks.is_checked', true)
                        ->where('personal_packing_checks.updated_at', '<', $deadline->utc())->count();
                    $posts = DB::table('galleries')->join('trip_days', 'trip_days.id', '=', 'galleries.trip_day_id')
                        ->where('trip_days.trip_id', $trip->id)->where('galleries.user_id', $user->id)
                        ->where('galleries.created_at', '<', $deadline->utc())->pluck('galleries.created_at');
                    $perDay = [];
                    foreach ($posts as $createdAt) {
                        $date = CarbonImmutable::parse($createdAt, config('app.timezone'))->setTimezone('Asia/Jakarta')->toDateString();
                        $perDay[$date] = ($perDay[$date] ?? 0) + 1;
                    }
                    $gallery = array_sum(array_map(fn ($count) => min(3, $count), $perDay));
                }
                $scores[] = [
                    'participant_id' => $participant->id,
                    'photo_path' => $participant->photo_path,
                    'name' => $participant->name,
                    'active' => $days + $packing + $gallery,
                    'packing' => $packing,
                    'gallery' => $gallery,
                ];
            }
            $maximum = [
                'active' => max([0, ...array_column($scores, 'active')]),
                'packing' => max([0, ...array_column($scores, 'packing')]),
                'gallery' => max([0, ...array_column($scores, 'gallery')]),
            ];
            $id = DB::table('trip_award_announcements')->insertGetId([
                'trip_id' => $trip->id, 'trip_name' => $trip->name,
                'start_date' => $trip->start_date->toDateString(), 'end_date' => $trip->end_date->toDateString(),
                'announced_at' => $deadline->utc(), 'created_at' => now(), 'updated_at' => now(),
            ]);
            foreach ($scores as $score) {
                $awards = [];
                foreach (['active' => 'Si Paling Aktif', 'packing' => 'Si Paling Siap', 'gallery' => 'Si Paling Eksis'] as $key => $title) {
                    if ($score[$key] > 0 && $score[$key] === $maximum[$key]) {
                        $awards[] = $title;
                    }
                }
                if ($score['active'] === 0) {
                    $awards[] = 'Si Paling Biasa';
                }
                DB::table('trip_award_certificates')->insert([
                    'announcement_id' => $id,
                    'participant_id' => $score['participant_id'],
                    'participant_name' => $score['name'],
                    'photo_path' => $score['photo_path'],
                    'awards' => json_encode($awards, JSON_THROW_ON_ERROR),
                    'active_score' => $score['active'], 'packing_score' => $score['packing'], 'gallery_score' => $score['gallery'],
                    'created_at' => now(), 'updated_at' => now(),
                ]);
            }
        });
    }

    public function recordActiveDay(Trip $trip, User $user): void
    {
        if (! $user->is_approved || DB::table('trip_award_announcements')->where('trip_id', $trip->id)->exists()) {
            return;
        }
        $now = CarbonImmutable::now('Asia/Jakarta');
        $deadline = $this->deadline($trip);
        if ($deadline && $now->greaterThanOrEqualTo($deadline)) {
            return;
        }
        DB::table('trip_active_days')->insertOrIgnore([
            'trip_id' => $trip->id, 'user_id' => $user->id, 'active_date' => $now->toDateString(),
            'created_at' => now(), 'updated_at' => now(),
        ]);
    }
}
