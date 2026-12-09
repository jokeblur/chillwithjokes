<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property bool $is_checked
 * @property Carbon|null $changed_at
 */
#[Fillable(['is_checked', 'changed_by', 'changed_at'])]
class PackingChecklist extends Model
{
    protected function casts(): array
    {
        return ['is_checked' => 'boolean', 'changed_at' => 'datetime'];
    }

    /** @return BelongsTo<PackingItem, $this> */
    public function item(): BelongsTo
    {
        return $this->belongsTo(PackingItem::class, 'packing_item_id');
    }

    /** @return BelongsTo<User, $this> */
    public function changedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'changed_by');
    }
}
