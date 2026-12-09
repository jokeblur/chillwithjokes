<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->enum('role', ['admin', 'peserta'])->default('peserta');
        });

        Schema::create('trips', function (Blueprint $table) {
            $table->id();
            $table->string('slug')->unique();
            $table->string('name');
            $table->date('start_date');
            $table->date('end_date');
            $table->text('route')->nullable();
            $table->timestamps();
        });

        Schema::create('trip_days', function (Blueprint $table) {
            $table->id();
            $table->foreignId('trip_id')->constrained()->cascadeOnDelete();
            $table->unsignedSmallInteger('day_number');
            $table->date('date');
            $table->string('location')->nullable();
            $table->string('outfit_theme')->nullable();
            $table->timestamps();
            $table->unique(['trip_id', 'day_number']);
            $table->unique(['trip_id', 'date']);
        });

        Schema::create('participants', function (Blueprint $table) {
            $table->id();
            $table->foreignId('trip_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('name');
            $table->string('phone')->nullable();
            $table->string('vehicle')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->unique(['trip_id', 'user_id']);
        });

        Schema::create('pic_assignments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('trip_id')->constrained()->cascadeOnDelete();
            $table->foreignId('participant_id')->constrained()->cascadeOnDelete();
            $table->string('responsibility');
            $table->text('description')->nullable();
            $table->timestamps();
            $table->index(['trip_id', 'responsibility']);
        });

        Schema::create('activities', function (Blueprint $table) {
            $table->id();
            $table->foreignId('trip_day_id')->constrained()->cascadeOnDelete();
            $table->foreignId('pic_assignment_id')->nullable()->constrained()->nullOnDelete();
            $table->string('seed_key')->nullable();
            $table->unsignedSmallInteger('sort_order');
            $table->string('name');
            $table->time('start_time')->nullable();
            $table->time('end_time')->nullable();
            $table->string('location')->nullable();
            $table->text('description')->nullable();
            $table->enum('status', ['belum', 'berlangsung', 'selesai'])->default('belum');
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->unique(['trip_day_id', 'seed_key']);
            $table->index(['trip_day_id', 'sort_order']);
            $table->index('status');
        });

        Schema::create('activity_checklists', function (Blueprint $table) {
            $table->id();
            $table->foreignId('activity_id')->unique()->constrained()->cascadeOnDelete();
            $table->boolean('is_checked')->default(false);
            $table->foreignId('changed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('changed_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('activity_checklists');
        Schema::dropIfExists('activities');
        Schema::dropIfExists('pic_assignments');
        Schema::dropIfExists('participants');
        Schema::dropIfExists('trip_days');
        Schema::dropIfExists('trips');

        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('role');
        });
    }
};
