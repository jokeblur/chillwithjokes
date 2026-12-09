<?php

namespace App\Models;

use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** @property CarbonInterface|null $scheduled_date */
#[Fillable(['trip_id', 'name', 'description', 'scheduled_date', 'scheduled_time', 'notes'])]
class Competition extends Model
{
    protected function casts(): array
    {
        return ['scheduled_date' => 'date'];
    }

    /** @return BelongsTo<Trip, $this> */
    public function trip(): BelongsTo
    {
        return $this->belongsTo(Trip::class);
    }

    /** @return BelongsToMany<Participant, $this> */
    public function participants(): BelongsToMany
    {
        return $this->belongsToMany(Participant::class, 'competition_participants')->withTimestamps();
    }

    /** @return HasMany<CompetitionResult, $this> */
    public function results(): HasMany
    {
        return $this->hasMany(CompetitionResult::class);
    }
}
