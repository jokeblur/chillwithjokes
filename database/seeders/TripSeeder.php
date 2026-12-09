<?php

namespace Database\Seeders;

use App\Models\Trip;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class TripSeeder extends Seeder
{
    public function run(): void
    {
        DB::transaction(function () {
            $trip = Trip::firstOrCreate(
                ['slug' => 'trip-awal-tahun-2027'],
                [
                    'name' => 'TRIP AWAL TAHUN 2027',
                    'start_date' => '2027-01-01',
                    'end_date' => '2027-01-04',
                    'route' => 'Teluk Kuantan → Solok → Singkarak → Pariaman → Payakumbuh → Harau → Kapalo Banda → Bukittinggi → Pulang',
                ],
            );

            $days = [
                [
                    'date' => '2027-01-01',
                    'location' => 'Solok, Singkarak, Pariaman',
                    'outfit_theme' => 'Cream / Coksu',
                    'activities' => [
                        ['name' => 'Berkumpul di rumah Bapak Iwan', 'start_time' => '06:00:00', 'location' => 'Rumah Bapak Iwan'],
                        ['name' => 'Pengecekan peserta dan barang bawaan'],
                        ['name' => 'Berangkat menuju Sumatera Barat'],
                        ['name' => 'Sarapan bersama: Sate'],
                        ['name' => 'Melanjutkan perjalanan menuju Solok'],
                        ['name' => 'Salat Jumat di Solok', 'location' => 'Solok'],
                        ['name' => 'Membungkus makan siang'],
                        ['name' => 'Makan siang di kawasan Danau Singkarak', 'location' => 'Danau Singkarak'],
                        ['name' => 'Melanjutkan perjalanan ke Pariaman'],
                        ['name' => 'Tiba di Pariaman dan check-in penginapan', 'location' => 'Pariaman'],
                        ['name' => 'Bersih-bersih dan ganti outfit'],
                        ['name' => 'Jalan-jalan ke pantai'],
                        ['name' => 'Acara santai dan makan masing-masing'],
                        ['name' => 'Malam kumpul bersama'],
                        ['name' => 'Briefing dan membahas acara bakar-bakar di Harau'],
                    ],
                ],
                [
                    'date' => '2027-01-02',
                    'location' => 'Payakumbuh dan Harau',
                    'activities' => [
                        ['name' => 'Sarapan pagi'],
                        ['name' => 'Check-out penginapan Pariaman', 'location' => 'Pariaman'],
                        ['name' => 'Berangkat menuju Payakumbuh'],
                        ['name' => 'Mencari dan makan siang'],
                        ['name' => 'Menuju penginapan/villa kawasan Harau'],
                        ['name' => 'Check-in dan istirahat'],
                        ['name' => 'Persiapan perlombaan'],
                        ['name' => 'Pelaksanaan lomba sampai sore'],
                        ['name' => 'Magrib dan persiapan acara malam'],
                        ['name' => 'Persiapan bakar-bakaran'],
                        ['name' => 'Makan malam bersama'],
                        ['name' => 'Games dan hiburan malam'],
                        ['name' => 'Acara bebas dan istirahat'],
                    ],
                ],
                [
                    'date' => '2027-01-03',
                    'location' => 'Kapalo Banda dan Bukittinggi',
                    'activities' => [
                        ['name' => 'Sarapan pagi di villa'],
                        ['name' => 'Persiapan perlengkapan off-road'],
                        ['name' => 'Berangkat menuju Kapalo Banda'],
                        ['name' => 'Kegiatan off-road', 'start_time' => '08:00:00', 'end_time' => '12:00:00', 'location' => 'Kapalo Banda'],
                        ['name' => 'Kembali ke villa'],
                        ['name' => 'Bersih-bersih dan mandi'],
                        ['name' => 'Packing barang'],
                        ['name' => 'Check-out villa'],
                        ['name' => 'Berangkat menuju Bukittinggi'],
                        ['name' => 'Tiba di Bukittinggi dan check-in penginapan', 'location' => 'Bukittinggi'],
                        ['name' => 'Bersih-bersih dan istirahat'],
                        ['name' => 'Acara bebas'],
                        ['name' => 'Makan malam'],
                        ['name' => 'Istirahat'],
                    ],
                ],
                [
                    'date' => '2027-01-04',
                    'location' => 'Bukittinggi dan perjalanan pulang',
                    'activities' => [
                        ['name' => 'Sarapan pagi di penginapan'],
                        ['name' => 'Packing dan persiapan check-out'],
                        ['name' => 'Menuju Panorama Baru'],
                        ['name' => 'Foto-foto dan menikmati pemandangan'],
                        ['name' => 'Belanja oleh-oleh di kawasan Pasar Atas', 'location' => 'Pasar Atas'],
                        ['name' => 'Makan siang bersama'],
                        ['name' => 'Persiapan perjalanan pulang'],
                        ['name' => 'Pengecekan seluruh peserta dan barang bawaan'],
                        ['name' => 'Berangkat pulang'],
                    ],
                ],
            ];

            $trip->days()->firstOrCreate(
                ['day_number' => 0],
                [
                    'date' => $trip->start_date->copy()->subDay()->toDateString(),
                    'location' => 'Persiapan',
                ],
            );

            foreach ($days as $index => $data) {
                if ($index >= $trip->start_date->diffInDays($trip->end_date) + 1) {
                    continue;
                }
                $day = $trip->days()->firstOrCreate(
                    ['day_number' => $index + 1],
                    [
                        'date' => $trip->start_date->copy()->addDays($index)->toDateString(),
                        'location' => $data['location'],
                        'outfit_theme' => $data['outfit_theme'] ?? null,
                    ],
                );

                foreach ($data['activities'] as $order => $activity) {
                    $day->activities()->firstOrCreate(
                        ['seed_key' => 'initial-'.($order + 1)],
                        array_merge($activity, ['sort_order' => $order + 1]),
                    );
                }
            }
        });
    }
}
