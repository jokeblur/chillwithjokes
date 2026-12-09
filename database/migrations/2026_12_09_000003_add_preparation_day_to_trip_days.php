<?php

use Carbon\CarbonImmutable;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $trip = DB::table('trips')->where('slug', 'trip-awal-tahun-2027')->first();
        if (! $trip) {
            return;
        }

        DB::table('trip_days')->insertOrIgnore([
            'trip_id' => $trip->id,
            'day_number' => 0,
            'date' => CarbonImmutable::parse($trip->start_date)->subDay()->toDateString(),
            'location' => 'Persiapan',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    public function down(): void
    {
        $trip = DB::table('trips')->where('slug', 'trip-awal-tahun-2027')->first();
        if ($trip) {
            DB::table('trip_days')->where('trip_id', $trip->id)->where('day_number', 0)->delete();
        }
    }
};
