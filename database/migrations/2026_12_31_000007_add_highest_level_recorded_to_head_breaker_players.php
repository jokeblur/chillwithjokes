<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('head_breaker_players', function (Blueprint $table) {
            $table->boolean('highest_level_recorded')->default(false)->after('highest_level');
        });

        DB::table('head_breaker_players')
            ->whereNotNull('reached_level_three_at')
            ->update(['highest_level_recorded' => true]);

        $completedUserIds = DB::table('head_breaker_game_completions')
            ->whereNotNull('user_id')
            ->pluck('user_id');

        DB::table('head_breaker_players')
            ->whereIn('user_id', $completedUserIds)
            ->update([
                'highest_level' => 3,
                'highest_level_recorded' => true,
            ]);
    }

    public function down(): void
    {
        Schema::table('head_breaker_players', function (Blueprint $table) {
            $table->dropColumn('highest_level_recorded');
        });
    }
};
