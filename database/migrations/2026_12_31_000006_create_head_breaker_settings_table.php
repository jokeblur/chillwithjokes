<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('head_breaker_settings', function (Blueprint $table) {
            $table->id();
            $table->boolean('cheat_enabled')->default(true);
            $table->timestamps();
        });

        DB::table('head_breaker_settings')->insert([
            'id' => 1,
            'cheat_enabled' => true,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('head_breaker_settings');
    }
};
