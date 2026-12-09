<?php

use App\Models\Trip;
use App\Services\TripAwards;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::command('trip:complete-due')->everyMinute()->withoutOverlapping();

Schedule::call(function () {
    $trip = Trip::where('slug', 'trip-awal-tahun-2027')->first();
    if ($trip) {
        app(TripAwards::class)->publishIfDue($trip);
    }
})->name('trip-publish-awards')->everyMinute()->withoutOverlapping();
