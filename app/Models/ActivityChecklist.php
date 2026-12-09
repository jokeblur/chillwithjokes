<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** @property \Carbon\CarbonInterface|null $changed_at */
#[Fillable(['activity_id', 'is_checked', 'changed_by', 'changed_at', 'change_source'])]
class ActivityChecklist extends Model
{
    protected function casts(): array
    {
        return ['is_checked' => 'boolean', 'changed_at' => 'datetime'];
    }

    /** @return BelongsTo<Activity, $this> */
    public function activity(): BelongsTo
    {
        return $this->belongsTo(Activity::class);
    }

    /** @return BelongsTo<User, $this> */
    public function changedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'changed_by');
    }
}
