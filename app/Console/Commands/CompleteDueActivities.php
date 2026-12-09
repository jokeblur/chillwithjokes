<?php

namespace App\Console\Commands;

use App\Models\Activity;
use App\Services\ActivityService;
use Carbon\CarbonImmutable;
use Illuminate\Console\Command;
use Illuminate\Database\Eloquent\Builder;

class CompleteDueActivities extends Command
{
    protected $signature = 'trip:complete-due';

    protected $description = 'Tandai kegiatan yang sudah melewati batas waktu sebagai selesai';

    public function handle(ActivityService $activities): int
    {
        $today = CarbonImmutable::now('Asia/Jakarta')->toDateString();
        $completed = 0;

        Activity::query()
            ->where(function (Builder $query) {
                $query->whereNotNull('end_time')->orWhereNotNull('start_time');
            })
            ->where('status', '!=', 'selesai')
            ->whereHas('tripDay', fn (Builder $query) => $query->whereDate('date', '<=', $today))
            ->orderBy('id')
            ->chunkById(100, function ($items) use ($activities, &$completed) {
                foreach ($items as $activity) {
                    if ($activities->completeIfDue($activity->id)) {
                        $completed++;
                    }
                }
            });

        $this->info("{$completed} kegiatan diselesaikan otomatis.");

        return self::SUCCESS;
    }
}
