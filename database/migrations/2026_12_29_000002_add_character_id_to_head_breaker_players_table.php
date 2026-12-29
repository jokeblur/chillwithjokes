<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('head_breaker_players', function (Blueprint $table) {
            $table->unsignedTinyInteger('character_id')->nullable()->after('best_score');
            $table->foreign('character_id')
                ->references('id')
                ->on('head_breaker_characters')
                ->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('head_breaker_players', function (Blueprint $table) {
            $table->dropForeign(['character_id']);
            $table->dropColumn('character_id');
        });
    }
};
