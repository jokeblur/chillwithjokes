<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->boolean('can_submit_quiz_questions')->default(false);
        });

        Schema::create('participant_quiz_questions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('trip_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('question');
            $table->string('answer_hash');
            $table->timestamps();
            $table->index(['trip_id', 'user_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('participant_quiz_questions');

        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('can_submit_quiz_questions');
        });
    }
};
