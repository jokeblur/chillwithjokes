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
            $table->timestamp('reached_level_three_at')->nullable()->after('best_score');
            $table->timestamp('ranked_first_at')->nullable()->after('reached_level_three_at');
        });

        $completions = DB::table('head_breaker_game_completions')
            ->whereNotNull('user_id')
            ->get(['user_id', 'completed_at']);

        foreach ($completions as $completion) {
            DB::table('head_breaker_players')
                ->where('user_id', $completion->user_id)
                ->whereNull('reached_level_three_at')
                ->update(['reached_level_three_at' => $completion->completed_at]);
        }

        $currentLeaderId = DB::table('head_breaker_players as players')
            ->join('users', 'users.id', '=', 'players.user_id')
            ->where('players.best_score', '>', 0)
            ->where('users.is_approved', true)
            ->where('users.is_active', true)
            ->where('users.role', 'peserta')
            ->whereNull('users.deleted_at')
            ->orderByDesc('players.best_score')
            ->orderBy('users.name')
            ->orderBy('users.id')
            ->value('players.user_id');

        if ($currentLeaderId !== null) {
            DB::table('head_breaker_players')
                ->where('user_id', $currentLeaderId)
                ->whereNull('ranked_first_at')
                ->update(['ranked_first_at' => now()]);
        }
    }

    public function down(): void
    {
        Schema::table('head_breaker_players', function (Blueprint $table) {
            $table->dropColumn(['reached_level_three_at', 'ranked_first_at']);
        });
    }
};
