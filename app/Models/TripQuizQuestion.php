<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * @property int<0, max> $id
 * @property string $question
 * @property string $answer_hash
 * @property string|null $correct_answer
 * @property string $type
 * @property array<string, string>|null $options
 * @property bool $is_active
 * @property string $difficulty
 * @property int|null $submitted_by_user_id
 * @property string $answer_hash_format
 */
#[Fillable(['trip_id', 'question', 'answer_hash', 'correct_answer', 'is_active', 'type', 'options', 'difficulty', 'submitted_by_user_id', 'answer_hash_format'])]
#[Hidden(['answer_hash', 'correct_answer', 'submitted_by_user_id', 'answer_hash_format'])]
class TripQuizQuestion extends Model
{
    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
            'options' => 'array',
            'correct_answer' => 'encrypted',
        ];
    }

    /** @return BelongsTo<Trip, $this> */
    public function trip(): BelongsTo
    {
        return $this->belongsTo(Trip::class);
    }

    /** @return BelongsTo<User, $this> */
    public function submitter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'submitted_by_user_id');
    }

    /** @return HasMany<TripQuizDailyQuestion, $this> */
    public function dailyAssignments(): HasMany
    {
        return $this->hasMany(TripQuizDailyQuestion::class, 'question_id');
    }

    /** @return HasMany<TripQuizUserDailyQuestion, $this> */
    public function userDailyAssignments(): HasMany
    {
        return $this->hasMany(TripQuizUserDailyQuestion::class, 'question_id');
    }

    /** @return HasMany<TripQuizAttempt, $this> */
    public function attempts(): HasMany
    {
        return $this->hasMany(TripQuizAttempt::class, 'question_id');
    }
}
