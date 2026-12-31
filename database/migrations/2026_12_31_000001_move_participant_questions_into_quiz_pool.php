<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('trip_quiz_questions', 'submitted_by_user_id')) {
            Schema::table('trip_quiz_questions', function (Blueprint $table) {
                $table->foreignId('submitted_by_user_id')
                    ->nullable()
                    ->constrained('users')
                    ->nullOnDelete();
            });
        }

        if (! Schema::hasColumn('trip_quiz_questions', 'answer_hash_format')) {
            Schema::table('trip_quiz_questions', function (Blueprint $table) {
                $table->string('answer_hash_format')->default('quiz');
            });
        }

        if (Schema::hasTable('participant_quiz_questions')) {
            DB::transaction(function (): void {
                DB::table('participant_quiz_questions')
                    ->orderBy('id')
                    ->chunkById(100, function ($submissions): void {
                        foreach ($submissions as $submission) {
                            DB::table('trip_quiz_questions')->insert([
                                'trip_id' => $submission->trip_id,
                                'submitted_by_user_id' => $submission->user_id,
                                'question' => $submission->question,
                                'answer_hash' => $submission->answer_hash,
                                'answer_hash_format' => 'legacy-participant',
                                'type' => 'essay',
                                'options' => null,
                                'difficulty' => 'easy',
                                'is_active' => true,
                                'correct_answer' => null,
                                'created_at' => $submission->created_at,
                                'updated_at' => $submission->updated_at,
                            ]);
                        }
                    });
            });
        }
    }

    public function down(): void
    {
        Schema::table('trip_quiz_questions', function (Blueprint $table) {
            $table->dropConstrainedForeignId('submitted_by_user_id');
            $table->dropColumn('answer_hash_format');
        });
    }
};
