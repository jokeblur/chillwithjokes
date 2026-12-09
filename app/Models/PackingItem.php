<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

/** @property-read PackingChecklist|null $checklist */
#[Fillable(['packing_category_id', 'name', 'seed_key', 'sort_order'])]
class PackingItem extends Model
{
    /** @return BelongsTo<PackingCategory, $this> */
    public function category(): BelongsTo
    {
        return $this->belongsTo(PackingCategory::class, 'packing_category_id');
    }

    /** @return HasOne<PackingChecklist, $this> */
    public function checklist(): HasOne
    {
        return $this->hasOne(PackingChecklist::class);
    }
}
