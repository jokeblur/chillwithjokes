<?php

namespace Database\Seeders;

use App\Models\PackingItem;
use App\Models\Trip;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class PackingSeeder extends Seeder
{
    public function run(): void
    {
        DB::transaction(function () {
            $trip = Trip::where('slug', 'trip-awal-tahun-2027')->firstOrFail();
            $categories = [
                'pakaian' => ['Pakaian', [
                    'Outfit cream/coksu hari pertama', 'Outfit jalan-jalan Pariaman', 'Pakaian lomba',
                    'Pakaian bakar-bakaran', 'Pakaian off-road', 'Baju santai dan tidur',
                    'Baju perjalanan pulang', 'Pakaian dalam dan kaus kaki',
                ]],
                'pribadi' => ['Perlengkapan pribadi', [
                    'Perlengkapan mandi', 'Handuk', 'Skincare dan sunscreen', 'Obat-obatan pribadi',
                    'Sandal dan sepatu', 'Charger dan power bank', 'Dompet dan identitas diri',
                ]],
                'dokumentasi' => ['Dokumentasi', [
                    'Kamera', 'Baterai cadangan', 'HP dan charger', 'Tripod', 'Mic wireless', 'Memory card',
                ]],
            ];
            $order = 0;
            foreach ($categories as $key => [$name, $items]) {
                $category = $trip->packingCategories()->firstOrCreate(
                    ['seed_key' => $key],
                    ['name' => $name, 'sort_order' => ++$order],
                );
                foreach ($items as $index => $item) {
                    $seedKey = $key.'-'.($index + 1);
                    $existing = PackingItem::where('seed_key', $seedKey)
                        ->whereHas('category', fn (Builder $query) => $query->where('trip_id', $trip->id))
                        ->exists();
                    if (! $existing) {
                        $category->items()->create(['name' => $item, 'seed_key' => $seedKey, 'sort_order' => $index + 1]);
                    }
                }
            }
        });
    }
}
