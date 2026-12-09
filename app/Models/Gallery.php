<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** @property-read bool $liked */
#[Fillable(['trip_day_id', 'user_id', 'uploader_name', 'path', 'caption'])]
class Gallery extends Model
{
    /** @return BelongsTo<TripDay, $this> */
    public function tripDay(): BelongsTo
    {
        return $this->belongsTo(TripDay::class);
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** @return HasMany<GalleryImage, $this> */
    public function images(): HasMany
    {
        return $this->hasMany(GalleryImage::class)->orderBy('position');
    }

    /** @return HasMany<GalleryLike, $this> */
    public function likes(): HasMany
    {
        return $this->hasMany(GalleryLike::class);
    }

    /** @return HasMany<GalleryComment, $this> */
    public function comments(): HasMany
    {
        return $this->hasMany(GalleryComment::class);
    }
}
