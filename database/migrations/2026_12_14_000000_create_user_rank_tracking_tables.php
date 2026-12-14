<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('user_activity_days', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->date('active_date');
            $table->timestamp('last_activity_at');
            $table->timestamps();
            $table->unique(['user_id', 'active_date']);
            $table->index(['user_id', 'last_activity_at']);
        });

        Schema::create('user_trip_rank_progress', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('trip_id')->constrained()->cascadeOnDelete();
            $table->timestamp('packing_ready_at')->nullable();
            $table->timestamps();
            $table->unique(['user_id', 'trip_id']);
        });

        DB::table('user_activity_days')->insertUsing(
            ['user_id', 'active_date', 'last_activity_at', 'created_at', 'updated_at'],
            DB::table('trip_active_days')
                ->join('trips', 'trips.id', '=', 'trip_active_days.trip_id')
                ->where('trips.slug', 'trip-awal-tahun-2027')
                ->select([
                    'trip_active_days.user_id',
                    'trip_active_days.active_date',
                    'trip_active_days.created_at',
                    'trip_active_days.created_at',
                    'trip_active_days.updated_at',
                ]),
        );
    }

    public function down(): void
    {
        Schema::dropIfExists('user_trip_rank_progress');
        Schema::dropIfExists('user_activity_days');
    }
};
