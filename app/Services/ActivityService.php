<?php

namespace App\Services;

use App\Events\TripActivitiesChanged;
use App\Models\Activity;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

class ActivityService
{
    public function isDue(Activity $activity): bool
    {
        $deadlineTime = $activity->end_time;

        if ($deadlineTime === null && $activity->start_time !== null) {
            $deadlineTime = $activity->tripDay->activities()
                ->whereNotNull('start_time')
                ->where('start_time', '>', $activity->start_time)
                ->orderBy('start_time')
                ->orderBy('sort_order')
                ->orderBy('id')
                ->value('start_time');
        }

        if ($deadlineTime === null) {
            return false;
        }

        $deadline = CarbonImmutable::parse(
            $activity->tripDay->date->format('Y-m-d').' '.$deadlineTime,
            'Asia/Jakarta',
        );

        return $deadline->lessThanOrEqualTo(CarbonImmutable::now('Asia/Jakarta'));
    }

    public function setChecked(Activity $activity, bool $checked, User $user): void
    {
        DB::transaction(function () use ($activity, $checked, $user) {
            $user = User::whereKey($user->id)->lockForUpdate()->firstOrFail();
            Gate::forUser($user)->authorize('check-activities');
            $activity = Activity::whereKey($activity->id)->lockForUpdate()->firstOrFail();
            $activity->load('tripDay');

            if (! $checked && $this->isDue($activity)) {
                throw ValidationException::withMessages([
                    'is_checked' => 'Batas waktu kegiatan sudah terlewat sehingga otomatis tetap selesai. Admin dapat mengubah jadwalnya.',
                ]);
            }

            if (($activity->status === 'selesai') === $checked) {
                return;
            }

            $this->changeStatus($activity, $checked ? 'selesai' : 'belum', $user, 'user');
            TripActivitiesChanged::dispatch($activity->tripDay->trip_id);
        });
    }

    public function completeIfDue(int $activityId): bool
    {
        return DB::transaction(function () use ($activityId) {
            $activity = Activity::whereKey($activityId)->lockForUpdate()->first();

            if ($activity === null || $activity->status === 'selesai') {
                return false;
            }

            $activity->load('tripDay');

            if (! $this->isDue($activity)) {
                return false;
            }

            $this->changeStatus($activity, 'selesai', null, 'system');
            TripActivitiesChanged::dispatch($activity->tripDay->trip_id);

            return true;
        });
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public function save(?Activity $existing, array $data, User $user): Activity
    {
        return DB::transaction(function () use ($existing, $data, $user) {
            $activity = $existing === null
                ? new Activity
                : Activity::whereKey($existing->id)->lockForUpdate()->firstOrFail();
            $oldStatus = $activity->exists ? $activity->status : 'belum';
            $oldTripId = $activity->exists ? $activity->tripDay->trip_id : null;
            $activity->fill($data);
            $activity->unsetRelation('tripDay');
            $activity->load('tripDay');
            $due = $activity->status !== 'selesai' && $this->isDue($activity);
            if ($oldStatus === 'selesai' && $due) {
                throw ValidationException::withMessages([
                    'status' => 'Batas waktu kegiatan sudah terlewat sehingga otomatis tetap selesai. Ubah jadwalnya terlebih dahulu.',
                ]);
            }
            $newStatus = $due ? 'selesai' : $activity->status;
            $activity->status = $newStatus;
            $activity->save();

            if ($newStatus !== $oldStatus) {
                $this->recordChecklist($activity, $newStatus === 'selesai', $due ? null : $user, $due ? 'system' : 'user');
            }

            TripActivitiesChanged::dispatch($activity->tripDay->trip_id);
            if ($oldTripId !== null && $oldTripId !== $activity->tripDay->trip_id) {
                TripActivitiesChanged::dispatch($oldTripId);
            }

            return $activity;
        });
    }

    public function delete(Activity $activity): void
    {
        DB::transaction(function () use ($activity) {
            $activity = Activity::whereKey($activity->id)->lockForUpdate()->firstOrFail();
            $tripId = $activity->tripDay->trip_id;
            $activity->delete();
            TripActivitiesChanged::dispatch($tripId);
        });
    }

    private function changeStatus(Activity $activity, string $status, ?User $user, string $source): void
    {
        $activity->update(['status' => $status]);
        $this->recordChecklist($activity, $status === 'selesai', $user, $source);
    }

    private function recordChecklist(Activity $activity, bool $checked, ?User $user, string $source): void
    {
        $activity->checklist()->updateOrCreate([], [
            'is_checked' => $checked,
            'changed_by' => $user?->id,
            'changed_at' => now(),
            'change_source' => $source,
        ]);
    }
}
