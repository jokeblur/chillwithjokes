<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

#[Fillable(['trip_day_id', 'pic_assignment_id', 'seed_key', 'sort_order', 'name', 'start_time', 'end_time', 'location', 'description', 'status', 'notes'])]
class Activity extends Model
{
    /** @return BelongsTo<TripDay, $this> */
    public function tripDay(): BelongsTo
    {
        return $this->belongsTo(TripDay::class);
    }

    /** @return BelongsTo<PicAssignment, $this> */
    public function picAssignment(): BelongsTo
    {
        return $this->belongsTo(PicAssignment::class);
    }

    /** @return HasOne<ActivityChecklist, $this> */
    public function checklist(): HasOne
    {
        return $this->hasOne(ActivityChecklist::class);
    }
}
