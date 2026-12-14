<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('user_trip_rank_progress', function (Blueprint $table) {
            $table->timestamp('jenius_unlocked_at')->nullable()->after('packing_ready_at');
        });
    }

    public function down(): void
    {
        Schema::table('user_trip_rank_progress', function (Blueprint $table) {
            $table->dropColumn('jenius_unlocked_at');
        });
    }
};
