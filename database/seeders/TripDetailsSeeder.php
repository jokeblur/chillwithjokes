<?php

namespace Database\Seeders;

use App\Models\Trip;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class TripDetailsSeeder extends Seeder
{
    public function run(): void
    {
        DB::transaction(function () {
            $trip = Trip::where('slug', 'trip-awal-tahun-2027')->firstOrFail();
            foreach (['pariaman' => 'Penginapan Pariaman', 'harau' => 'Villa Harau', 'bukittinggi' => 'Penginapan Bukittinggi'] as $key => $name) {
                $trip->accommodations()->firstOrCreate(['seed_key' => $key], ['name' => $name]);
            }
            foreach (['Ayam', 'Sosis', 'Jagung', 'Bumbu', 'Kecap', 'Saus', 'Sambal', 'Arang', 'Alat bakar', 'Piring', 'Gelas', 'Sendok', 'Tisu'] as $index => $name) {
                $trip->supplies()->firstOrCreate(['seed_key' => 'initial-'.($index + 1)], ['name' => $name]);
            }
        });
    }
}
