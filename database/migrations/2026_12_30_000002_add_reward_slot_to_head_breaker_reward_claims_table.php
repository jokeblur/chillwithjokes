<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('head_breaker_reward_claims', function (Blueprint $table) {
            $table->unsignedTinyInteger('reward_slot')->nullable()->after('reward')->index();
        });

        foreach ([
            'Kopi Naka' => 1,
            'Jus Makaci' => 2,
            'Momoyo' => 3,
        ] as $reward => $slot) {
            DB::table('head_breaker_reward_claims')
                ->where('reward', $reward)
                ->update(['reward_slot' => $slot]);
        }
    }

    public function down(): void
    {
        Schema::table('head_breaker_reward_claims', function (Blueprint $table) {
            $table->dropIndex(['reward_slot']);
            $table->dropColumn('reward_slot');
        });
    }
};
