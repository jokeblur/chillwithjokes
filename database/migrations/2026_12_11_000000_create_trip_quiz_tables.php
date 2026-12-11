<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('trip_quiz_questions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('trip_id')->constrained()->cascadeOnDelete();
            $table->string('question');
            $table->string('answer_hash');
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->index(['trip_id', 'is_active']);
        });

        Schema::create('trip_quiz_daily_questions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('trip_id')->constrained()->cascadeOnDelete();
            $table->foreignId('question_id')->constrained('trip_quiz_questions')->restrictOnDelete();
            $table->date('quiz_date');
            $table->timestamps();
            $table->unique(['trip_id', 'quiz_date']);
        });

        Schema::create('trip_quiz_attempts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('trip_id')->constrained()->cascadeOnDelete();
            $table->foreignId('question_id')->constrained('trip_quiz_questions')->restrictOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->date('quiz_date');
            $table->boolean('is_correct');
            $table->unsignedSmallInteger('score')->default(0);
            $table->timestamps();
            $table->unique(['trip_id', 'user_id', 'quiz_date']);
            $table->index(['trip_id', 'score']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('trip_quiz_attempts');
        Schema::dropIfExists('trip_quiz_daily_questions');
        Schema::dropIfExists('trip_quiz_questions');
    }
};
