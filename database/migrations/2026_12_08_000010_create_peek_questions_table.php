<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('trips', function (Blueprint $table) {
            $table->unsignedBigInteger('peek_version')->default(0);
        });

        Schema::create('peek_questions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('trip_id')->constrained()->cascadeOnDelete();
            $table->string('question');
            $table->string('answer_hash');
            $table->timestamps();
        });

        DB::table('trips')->whereNotNull('peek_question')->whereNotNull('peek_answer_hash')
            ->orderBy('id')->each(function ($trip) {
                DB::table('peek_questions')->insert([
                    'trip_id' => $trip->id,
                    'question' => $trip->peek_question,
                    'answer_hash' => $trip->peek_answer_hash,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            });
    }

    public function down(): void
    {
        Schema::dropIfExists('peek_questions');
        Schema::table('trips', function (Blueprint $table) {
            $table->dropColumn('peek_version');
        });
    }
};
