<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('head_breaker_rescue_questions')) {
            Schema::create('head_breaker_rescue_questions', function (Blueprint $table) {
                $table->id();
                $table->string('question', 255);
                $table->string('answer_hash');
                $table->boolean('is_active')->default(true);
                $table->timestamps();
            });
        } elseif (! Schema::hasColumns('head_breaker_rescue_questions', [
            'id',
            'question',
            'answer_hash',
            'is_active',
            'created_at',
            'updated_at',
        ])) {
            throw new RuntimeException('Tabel head_breaker_rescue_questions sudah ada tetapi strukturnya tidak lengkap.');
        }

        if (! Schema::hasTable('head_breaker_rescue_attempts')) {
            Schema::create('head_breaker_rescue_attempts', function (Blueprint $table) {
                $table->id();
                $table->foreignId('user_id')->constrained()->cascadeOnDelete();
                $table->foreignId('question_id')->constrained('head_breaker_rescue_questions')->restrictOnDelete();
                $table->unsignedBigInteger('expires_at');
                $table->timestamp('answered_at')->nullable();
                $table->boolean('is_correct')->nullable();
                $table->timestamps();
                $table->index(
                    ['user_id', 'answered_at', 'expires_at'],
                    'head_breaker_rescue_attempts_lookup_idx',
                );
            });
        } elseif (! Schema::hasColumns('head_breaker_rescue_attempts', [
            'id',
            'user_id',
            'question_id',
            'expires_at',
            'answered_at',
            'is_correct',
            'created_at',
            'updated_at',
        ])) {
            throw new RuntimeException('Tabel head_breaker_rescue_attempts sudah ada tetapi strukturnya tidak lengkap.');
        }

        $hasAttemptIndex = collect(Schema::getIndexes('head_breaker_rescue_attempts'))
            ->contains(fn (array $index): bool => $index['columns'] === [
                'user_id',
                'answered_at',
                'expires_at',
            ]);
        if (! $hasAttemptIndex) {
            Schema::table('head_breaker_rescue_attempts', function (Blueprint $table) {
                $table->index(
                    ['user_id', 'answered_at', 'expires_at'],
                    'head_breaker_rescue_attempts_lookup_idx',
                );
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('head_breaker_rescue_attempts');
        Schema::dropIfExists('head_breaker_rescue_questions');
    }
};
