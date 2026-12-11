<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['trip_id', 'question', 'answer_hash', 'is_active'])]
#[Hidden(['answer_hash'])]
class TripQuizQuestion extends Model
{
    protected function casts(): array
    {
        return ['is_active' => 'boolean'];
    }

    /** @return BelongsTo<Trip, $this> */
    public function trip(): BelongsTo
    {
        return $this->belongsTo(Trip::class);
    }

    /** @return HasMany<TripQuizDailyQuestion, $this> */
    public function dailyAssignments(): HasMany
    {
        return $this->hasMany(TripQuizDailyQuestion::class, 'question_id');
    }
}
