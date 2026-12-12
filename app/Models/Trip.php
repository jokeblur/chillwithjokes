<?php

namespace App\Models;

use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * @property int $id
 * @property string|null $peek_question
 * @property string|null $peek_answer_hash
 * @property int $peek_version
 * @property CarbonInterface $start_date
 * @property CarbonInterface $end_date
 */
#[Fillable(['slug', 'name', 'start_date', 'end_date', 'route'])]
class Trip extends Model
{
    protected function casts(): array
    {
        return ['start_date' => 'date', 'end_date' => 'date'];
    }

    /** @return HasMany<TripDay, $this> */
    public function days(): HasMany
    {
        return $this->hasMany(TripDay::class);
    }

    /** @return HasMany<PeekQuestion, $this> */
    public function peekQuestions(): HasMany
    {
        return $this->hasMany(PeekQuestion::class);
    }

    /** @return HasMany<TripQuizQuestion, $this> */
    public function quizQuestions(): HasMany
    {
        return $this->hasMany(TripQuizQuestion::class);
    }

    /** @return HasMany<TripMusicTrack, $this> */
    public function musicTracks(): HasMany
    {
        return $this->hasMany(TripMusicTrack::class);
    }

    /** @return HasMany<Participant, $this> */
    public function participants(): HasMany
    {
        return $this->hasMany(Participant::class);
    }

    /** @return HasMany<PicAssignment, $this> */
    public function picAssignments(): HasMany
    {
        return $this->hasMany(PicAssignment::class);
    }

    /** @return HasMany<PackingCategory, $this> */
    public function packingCategories(): HasMany
    {
        return $this->hasMany(PackingCategory::class);
    }

    /** @return HasMany<Accommodation, $this> */
    public function accommodations(): HasMany
    {
        return $this->hasMany(Accommodation::class);
    }

    /** @return HasMany<Competition, $this> */
    public function competitions(): HasMany
    {
        return $this->hasMany(Competition::class);
    }

    /** @return HasMany<Supply, $this> */
    public function supplies(): HasMany
    {
        return $this->hasMany(Supply::class);
    }
}
