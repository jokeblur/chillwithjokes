<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * @property int<0, max> $id
 * @property int $trip_id
 * @property string $title
 * @property string|null $artist
 * @property string $path
 * @property string $mime_type
 */
#[Fillable(['trip_id', 'title', 'artist', 'path', 'mime_type'])]
class TripMusicTrack extends Model
{
    /** @return BelongsTo<Trip, $this> */
    public function trip(): BelongsTo
    {
        return $this->belongsTo(Trip::class);
    }
}
