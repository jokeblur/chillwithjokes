<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('trip_quiz_questions', function (Blueprint $table) {
            $table->text('correct_answer')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('trip_quiz_questions', function (Blueprint $table) {
            $table->dropColumn('correct_answer');
        });
    }
};
