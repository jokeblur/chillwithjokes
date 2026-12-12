<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('trip_quiz_user_daily_questions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('trip_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('question_id')->constrained('trip_quiz_questions')->restrictOnDelete();
            $table->date('quiz_date');
            $table->unsignedTinyInteger('position');
            $table->timestamps();
            $table->unique(
                ['trip_id', 'user_id', 'quiz_date', 'position'],
                'quiz_user_daily_position_unique',
            );
            $table->unique(
                ['trip_id', 'user_id', 'quiz_date', 'question_id'],
                'quiz_user_daily_question_unique',
            );
        });

        Schema::table('trip_quiz_attempts', function (Blueprint $table) {
            $table->dropUnique('trip_quiz_attempts_trip_id_user_id_quiz_date_unique');
            $table->unique(
                ['trip_id', 'user_id', 'quiz_date', 'question_id'],
                'quiz_attempt_user_question_unique',
            );
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('trip_quiz_user_daily_questions');

        Schema::table('trip_quiz_attempts', function (Blueprint $table) {
            $table->dropUnique('quiz_attempt_user_question_unique');
            $table->unique(
                ['trip_id', 'user_id', 'quiz_date'],
                'trip_quiz_attempts_trip_id_user_id_quiz_date_unique',
            );
        });
    }
};
