<?php

namespace App\Models;

use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** @property CarbonInterface|null $check_in
 * @property CarbonInterface|null $check_out
 */
#[Fillable(['trip_id', 'seed_key', 'name', 'address', 'phone', 'check_in', 'check_out', 'booking_info', 'price', 'notes', 'photo_path'])]
class Accommodation extends Model
{
    protected function casts(): array
    {
        return ['check_in' => 'date', 'check_out' => 'date', 'price' => 'decimal:2'];
    }

    /** @return BelongsTo<Trip, $this> */
    public function trip(): BelongsTo
    {
        return $this->belongsTo(Trip::class);
    }
}
