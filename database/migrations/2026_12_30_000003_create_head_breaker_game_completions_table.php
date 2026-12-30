<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('head_breaker_game_completions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->unique()->constrained()->nullOnDelete();
            $table->unsignedTinyInteger('winner_position')->nullable()->unique();
            $table->timestamp('completed_at');
        });

        $existingClaims = DB::table('head_breaker_reward_claims as claims')
            ->join('users', 'users.id', '=', 'claims.user_id')
            ->where('users.role', 'peserta')
            ->orderBy('claims.created_at')
            ->orderBy('claims.id')
            ->get(['claims.user_id', 'claims.created_at']);

        foreach ($existingClaims as $index => $claim) {
            DB::table('head_breaker_game_completions')->insert([
                'user_id' => $claim->user_id,
                'winner_position' => $index < 3 ? $index + 1 : null,
                'completed_at' => $claim->created_at,
            ]);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('head_breaker_game_completions');
    }
};
