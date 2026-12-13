<?php

namespace App\Http\Controllers;

use App\Events\TripDetailsChanged;
use App\Models\Gallery;
use App\Models\Trip;
use App\Services\GalleryRemoval;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

class TripDatesController extends Controller
{
    public function __invoke(Request $request, GalleryRemoval $galleryRemoval): RedirectResponse
    {
        Gate::authorize('manage-trip');

        $data = $request->validate([
            'start_date' => ['required', 'date_format:Y-m-d', 'after_or_equal:2000-01-01'],
            'end_date' => ['required', 'date_format:Y-m-d', 'after_or_equal:start_date', 'before_or_equal:2099-12-31'],
        ]);
        $start = CarbonImmutable::createFromFormat('!Y-m-d', $data['start_date']);
        $end = CarbonImmutable::createFromFormat('!Y-m-d', $data['end_date']);
        $duration = (int) $start->diffInDays($end) + 1;
        if ($duration > 7) {
            throw ValidationException::withMessages(['end_date' => 'Durasi perjalanan maksimal 7 hari.']);
        }

        DB::transaction(function () use ($start, $end, $duration, $galleryRemoval) {
            $trip = Trip::where('slug', 'trip-awal-tahun-2027')->lockForUpdate()->firstOrFail();
            $dateChanged = $trip->start_date->toDateString() !== $start->toDateString()
                || $trip->end_date->toDateString() !== $end->toDateString();
            $days = $trip->days()->orderBy('day_number')->lockForUpdate()->get();
            $removed = $days->filter(fn ($day) => $day->day_number > $duration);
            if ($removed->isNotEmpty()) {
                $removedIds = $removed->pluck('id');
                foreach (Gallery::query()->whereIn('trip_day_id', $removedIds)->get() as $gallery) {
                    $galleryRemoval->delete($gallery, deleteDriveFiles: true);
                }
                $trip->days()->where('day_number', '>', $duration)->delete();
            }

            if ($dateChanged) {
                DB::table('trip_award_announcements')->where('trip_id', $trip->id)->delete();
                DB::table('trip_active_days')->where('trip_id', $trip->id)->delete();
                DB::table('personal_packing_checks')
                    ->whereIn('packing_item_id', DB::table('packing_items')
                        ->join('packing_categories', 'packing_categories.id', '=', 'packing_items.packing_category_id')
                        ->where('packing_categories.trip_id', $trip->id)
                        ->select('packing_items.id'))
                    ->delete();

                DB::table('trip_quiz_attempts')->where('trip_id', $trip->id)->delete();
                DB::table('trip_quiz_user_daily_questions')->where('trip_id', $trip->id)->delete();
                DB::table('trip_quiz_daily_questions')->where('trip_id', $trip->id)->delete();
            }

            $remaining = $days->filter(fn ($day) => $day->day_number <= $duration);
            if ($start->toDateString() > $trip->start_date->toDateString()) {
                $remaining = $remaining->reverse();
            }
            foreach ($remaining as $day) {
                $day->update(['date' => $start->addDays($day->day_number - 1)->toDateString()]);
            }
            for ($number = 1; $number <= $duration; $number++) {
                if (! $remaining->contains('day_number', $number)) {
                    $trip->days()->create([
                        'day_number' => $number,
                        'date' => $start->addDays($number - 1)->toDateString(),
                    ]);
                }
            }
            $trip->update(['start_date' => $start->toDateString(), 'end_date' => $end->toDateString()]);
            TripDetailsChanged::dispatch($trip->id);
        });

        return to_route('dashboard');
    }
}
