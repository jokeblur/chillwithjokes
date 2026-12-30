<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('head_breaker_reward_options', function (Blueprint $table) {
            $table->id();
            $table->unsignedTinyInteger('slot')->unique();
            $table->string('name', 60);
            $table->string('image_path')->nullable();
            $table->timestamps();
        });

        $now = now();
        DB::table('head_breaker_reward_options')->insert([
            ['slot' => 1, 'name' => 'Kopi Naka', 'created_at' => $now, 'updated_at' => $now],
            ['slot' => 2, 'name' => 'Jus Makaci', 'created_at' => $now, 'updated_at' => $now],
            ['slot' => 3, 'name' => 'Momoyo', 'created_at' => $now, 'updated_at' => $now],
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('head_breaker_reward_options');
    }
};
