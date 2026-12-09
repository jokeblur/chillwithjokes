<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('accommodations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('trip_id')->constrained()->cascadeOnDelete();
            $table->string('seed_key')->nullable();
            $table->string('name');
            $table->string('address')->nullable();
            $table->string('phone', 40)->nullable();
            $table->date('check_in')->nullable();
            $table->date('check_out')->nullable();
            $table->text('booking_info')->nullable();
            $table->decimal('price', 14, 2)->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->unique(['trip_id', 'seed_key']);
        });

        Schema::create('competitions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('trip_id')->constrained()->cascadeOnDelete();
            $table->string('name');
            $table->text('description')->nullable();
            $table->date('scheduled_date')->nullable();
            $table->time('scheduled_time')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->index(['trip_id', 'scheduled_date']);
        });

        Schema::create('competition_participants', function (Blueprint $table) {
            $table->id();
            $table->foreignId('competition_id')->constrained()->cascadeOnDelete();
            $table->foreignId('participant_id')->constrained()->cascadeOnDelete();
            $table->timestamps();
            $table->unique(['competition_id', 'participant_id']);
        });

        Schema::create('competition_results', function (Blueprint $table) {
            $table->id();
            $table->foreignId('competition_id');
            $table->foreignId('participant_id');
            $table->unsignedSmallInteger('rank');
            $table->string('prize')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->foreign(['competition_id', 'participant_id'])->references(['competition_id', 'participant_id'])->on('competition_participants')->cascadeOnDelete();
            $table->unique(['competition_id', 'rank']);
            $table->unique(['competition_id', 'participant_id']);
        });

        Schema::create('supplies', function (Blueprint $table) {
            $table->id();
            $table->foreignId('trip_id')->constrained()->cascadeOnDelete();
            $table->foreignId('participant_id')->nullable()->constrained()->nullOnDelete();
            $table->string('seed_key')->nullable();
            $table->string('name');
            $table->decimal('quantity', 10, 2)->nullable();
            $table->string('unit', 50)->nullable();
            $table->enum('status', ['belum', 'dibeli'])->default('belum');
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->unique(['trip_id', 'seed_key']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('supplies');
        Schema::dropIfExists('competition_results');
        Schema::dropIfExists('competition_participants');
        Schema::dropIfExists('competitions');
        Schema::dropIfExists('accommodations');
    }
};
